import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Outlet,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import AppNav from "../components/AppNav";
import CourseSubNav from "../components/CourseSubNav";
import { isInstructor } from "../utils/userRole";
import {
  CourseAssignmentsOutlet,
  mergeStudentCourseAssignments,
  rowIsAssignmentKind,
} from "./CourseHomePage";
import "./CourseHomePage.css";

const getApiBase = () => {
  const host = window.location.hostname;
  if (
    host.includes("aptitude.cse.buffalo.edu") ||
    host.includes("cattle.cse.buffalo.edu")
  ) {
    return "/CSE442/2026-Spring/cse-442b/backend/api";
  }
  return "http://localhost:8000/backend/api";
};

const BackIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M15 18l-6-6 6-6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const UploadIcon = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
    className="course-home-upload-icon"
  >
    <path
      d="M12 16V4m0 0l-4 4m4-4l4 4"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M4 20h16"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

const DownloadIcon = ({ size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
    className="course-home-upload-icon"
  >
    <path
      d="M12 3v12m0 0l4-4m-4 4L8 11"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Shell: global nav + course hero + tab bar persist; child routes swap main content only.
 */
export default function CourseLayout() {
  const { courseSlug } = useParams();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [deadlines, setDeadlines] = useState([]);
  const [userEmail, setUserEmail] = useState(null);
  const [userUsername, setUserUsername] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [syllabusDownloading, setSyllabusDownloading] = useState(false);
  const [syllabusDownloadError, setSyllabusDownloadError] = useState(null);
  const [syllabusAvailable, setSyllabusAvailable] = useState(null);
  const [syllabusStatusLoading, setSyllabusStatusLoading] = useState(false);
  const [syllabusUploading, setSyllabusUploading] = useState(false);
  const [syllabusUploadError, setSyllabusUploadError] = useState(null);
  const [syllabusUploadSuccess, setSyllabusUploadSuccess] = useState(null);
  const syllabusFileInputRef = useRef(null);
  const prevCourseSlugForNavRef = useRef(null);

  const [courseAssignmentsFromApi, setCourseAssignmentsFromApi] = useState(
    [],
  );
  const [instructorCourseSubView, setInstructorCourseSubView] = useState(
    "assignments",
  );
  const [searchParams, setSearchParams] = useSearchParams();

  const instructorView = useMemo(
    () => isInstructor(userRole, userEmail),
    [userRole, userEmail],
  );

  const showMeetingScheduleTab = useMemo(
    () =>
      instructorView &&
      course &&
      course.meeting_schedule_file_uploaded !== true,
    [instructorView, course],
  );

  useEffect(() => {
    if (!showMeetingScheduleTab) {
      setInstructorCourseSubView("assignments");
      if (searchParams.get("view") === "schedule") {
        setSearchParams({}, { replace: true });
      }
      return;
    }
    if (searchParams.get("view") === "schedule") {
      setInstructorCourseSubView("schedule");
    } else {
      setInstructorCourseSubView("assignments");
    }
  }, [searchParams, showMeetingScheduleTab, setSearchParams]);

  const normalizedSlug = String(courseSlug || "").trim();
  const validSlug = normalizedSlug.length > 0;

  const toCourseSlug = (courseCode, courseTitle) => {
    const codePart = String(courseCode || "").replace(/[^a-zA-Z0-9]/g, "");
    const titlePart = String(courseTitle || "")
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return [codePart, titlePart].filter(Boolean).join("-");
  };

  useEffect(() => {
    if (!validSlug) {
      setLoading(false);
      setError("Invalid course.");
      return;
    }
    const base = getApiBase();
    const ac = new AbortController();
    const { signal } = ac;
    const opts = { credentials: "include", cache: "no-store", signal };

    setLoading(true);
    setError(null);
    setCourseAssignmentsFromApi([]);

    fetch(`${base}/courses.php`, opts)
      .then(async (coursesRes) => {
        if (signal.aborted) return;
        if (coursesRes.status === 401) {
          navigate("/login");
          return;
        }
        if (!coursesRes.ok) {
          setError(`Failed to load courses (${coursesRes.status})`);
          return;
        }
        const coursesData = await coursesRes.json();
        if (signal.aborted) return;
        const courses = coursesData?.success ? coursesData.courses || [] : [];
        const matchedCourse = courses.find(
          (c) =>
            toCourseSlug(c.code, c.title).toLowerCase() ===
            normalizedSlug.toLowerCase(),
        );
        if (!matchedCourse || !matchedCourse.id) {
          setError("Course not found.");
          return;
        }
        const resolvedId = Number(matchedCourse.id);

        return Promise.all([
          fetch(`${base}/course.php?course_id=${resolvedId}`, opts),
          fetch(`${base}/deadlines.php?course_id=${resolvedId}`, opts),
          fetch(`${base}/me.php`, opts),
        ]).then(async ([courseRes, deadlinesRes, meRes]) => {
          if (signal.aborted) return;
          if (courseRes.status === 401 || deadlinesRes.status === 401) {
            navigate("/login");
            return;
          }
          if (!courseRes.ok) {
            const msg =
              courseRes.status === 404
                ? "Course not found."
                : `Failed to load course (${courseRes.status})`;
            setError(msg);
            return;
          }
          const courseData = await courseRes.json();
          if (signal.aborted) return;
          if (!courseData.success || !courseData.course) {
            setError("Course not found.");
            return;
          }
          setCourse(courseData.course);

          if (!deadlinesRes.ok) {
            setError(`Failed to load deadlines (${deadlinesRes.status})`);
            return;
          }
          const dd = await deadlinesRes.json();
          if (signal.aborted) return;
          if (dd.success) {
            setDeadlines(dd.deadlines || []);
            setCourseAssignmentsFromApi(
              Array.isArray(dd.course_assignments)
                ? dd.course_assignments
                : [],
            );
          }

          if (meRes.ok) {
            const meData = await meRes.json();
            if (signal.aborted) return;
            if (meData.success && meData.user) {
              setUserEmail(meData.user.email);
              setUserUsername(meData.user.username ?? null);
              setUserRole(meData.user.role ?? "student");
            }
          }
        });
      })
      .catch((err) => {
        if (err?.name === "AbortError" || signal.aborted) return;
        setError(err.message);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });

    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- navigate is stable
  }, [validSlug, normalizedSlug]);

  const reloadCourseDeadlines = useCallback(async () => {
    if (!course?.id) return;
    const base = getApiBase();
    const res = await fetch(`${base}/deadlines.php?course_id=${course.id}`, {
      credentials: "include",
    });
    if (res.status === 401) {
      navigate("/login");
      return;
    }
    if (!res.ok) return;
    const dd = await res.json().catch(() => ({}));
    if (dd.success) {
      setDeadlines(dd.deadlines || []);
      setCourseAssignmentsFromApi(
        Array.isArray(dd.course_assignments) ? dd.course_assignments : [],
      );
    }
  }, [course?.id, navigate]);

  useEffect(() => {
    if (
      prevCourseSlugForNavRef.current != null &&
      prevCourseSlugForNavRef.current !== normalizedSlug
    ) {
      setInstructorCourseSubView("assignments");
      setSearchParams({}, { replace: true });
    }
    prevCourseSlugForNavRef.current = normalizedSlug;
  }, [normalizedSlug, setSearchParams]);

  const handleMeetingScheduleUpdated = useCallback(
    (updated) => {
      setCourse((prev) =>
        prev
          ? {
              ...prev,
              ...updated,
              meeting_schedule_file_uploaded: true,
            }
          : null,
      );
      setInstructorCourseSubView("assignments");
      setSearchParams({}, { replace: true });
    },
    [setSearchParams],
  );

  const handleSyllabusFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !course?.id) return;

    const looksPdf =
      file.name.toLowerCase().endsWith(".pdf") ||
      file.type === "application/pdf";
    if (!looksPdf) {
      setSyllabusUploadError("Please choose a PDF file.");
      return;
    }

    setSyllabusUploadError(null);
    setSyllabusUploadSuccess(null);
    setSyllabusUploading(true);

    try {
      const base = getApiBase();
      const form = new FormData();
      form.append("course_id", String(course.id));
      form.append("file", file);
      const res = await fetch(`${base}/syllabus_upload.php`, {
        method: "POST",
        credentials: "include",
        body: form,
      });

      if (res.status === 401) {
        navigate("/login");
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSyllabusUploadError(
          data.message || `Upload failed (${res.status}).`,
        );
        return;
      }
      setSyllabusUploadSuccess(
        data.message || "Syllabus uploaded successfully.",
      );
      setSyllabusAvailable(true);
    } catch (err) {
      setSyllabusUploadError(err?.message || "Upload failed.");
    } finally {
      setSyllabusUploading(false);
    }
  };

  const refreshSyllabusAvailability = useCallback(
    async ({ silent = false } = {}) => {
      if (!course?.id || instructorView) return;
      if (!silent) {
        setSyllabusStatusLoading(true);
      }
      try {
        const base = getApiBase();
        const res = await fetch(`${base}/syllabus_status.php?course_id=${course.id}`, {
          credentials: "include",
          cache: "no-store",
        });

        if (res.status === 401) {
          navigate("/login");
          return;
        }
        if (!res.ok) {
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (typeof data?.available === "boolean") {
          setSyllabusAvailable(data.available);
        }
      } finally {
        if (!silent) {
          setSyllabusStatusLoading(false);
        }
      }
    },
    [course?.id, instructorView, navigate],
  );

  useEffect(() => {
    if (!course?.id || instructorView) {
      setSyllabusAvailable(null);
      setSyllabusStatusLoading(false);
      return;
    }
    void refreshSyllabusAvailability();

    const pollId = window.setInterval(() => {
      void refreshSyllabusAvailability({ silent: true });
    }, 30000);

    return () => window.clearInterval(pollId);
  }, [course?.id, instructorView, refreshSyllabusAvailability]);

  const handleDownloadSyllabus = async () => {
    setSyllabusDownloadError(null);
    if (!course?.id) return;

    const base = getApiBase();
    const url = `${base}/download_syllabus.php?course_id=${course.id}`;
    setSyllabusDownloading(true);

    try {
      const res = await fetch(url, {
        credentials: "include",
      });

      if (res.status === 401) {
        navigate("/login");
        return;
      }

      if (!res.ok) {
        let message = "";
        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        if (contentType.includes("application/json")) {
          const payload = await res.json().catch(() => ({}));
          if (payload?.message && typeof payload.message === "string") {
            message = payload.message;
          } else if (payload?.error && typeof payload.error === "string") {
            message = payload.error;
          }
        }
        if (!message && res.status === 404) {
          message = "Syllabus has not been uploaded by the instructor yet.";
        }
        setSyllabusDownloadError(message || `Syllabus download failed (${res.status}).`);
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("content-disposition") || "";
      const match =
        /filename\*=UTF-8''([^;]+)|filename="?([^"]+)"?/i.exec(disposition);
      const filename = decodeURIComponent(match?.[1] || match?.[2] || "");
      const downloadName =
        filename ||
        `${course.code.replace(/\s+/g, "")}-syllabus-${course.title}.pdf`;

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (e) {
      setSyllabusDownloadError(e?.message || "Syllabus download failed.");
    } finally {
      setSyllabusDownloading(false);
    }
  };

  const instructorLabelName = useMemo(() => {
    const n =
      course?.instructor_name != null
        ? String(course.instructor_name).trim()
        : "";
    if (n) return n;
    if (instructorView && userUsername?.trim()) return userUsername.trim();
    return null;
  }, [course?.instructor_name, instructorView, userUsername]);

  const instructorPanelDeadlines = useMemo(() => [...deadlines], [deadlines]);

  const assignmentOnlyCount = useMemo(() => {
    const sorted = instructorView
      ? [...instructorPanelDeadlines].sort(
          (a, b) =>
            new Date(a.due_date_iso || 0).getTime() -
            new Date(b.due_date_iso || 0).getTime(),
        )
      : mergeStudentCourseAssignments(courseAssignmentsFromApi, deadlines);
    return sorted.filter(rowIsAssignmentKind).length;
  }, [
    instructorView,
    instructorPanelDeadlines,
    courseAssignmentsFromApi,
    deadlines,
  ]);

  const termLabel = `Spring ${new Date().getFullYear()}`;
  const creditsDisplay = course?.credits != null ? course.credits : 4;
  const instructorDisplay = instructorLabelName
    ? `Instructor: ${instructorLabelName}`
    : "Instructor: TBA";
  const assignmentCountWord =
    assignmentOnlyCount === 1 ? "Assignment" : "Assignments";
  const termLine = `${termLabel} • ${assignmentOnlyCount} ${assignmentCountWord} • Credits: ${creditsDisplay}`;
  const byLineMobile = instructorLabelName
    ? `By ${instructorLabelName}`
    : "By TBA";
  const coursesLineMobile = course
    ? `${course.enrolled_course_count} ${course.enrolled_course_count === 1 ? "course" : "courses"}`
    : "";

  const outletContext = useMemo(
    () => ({
      course,
      setCourse,
      deadlines,
      setDeadlines,
      courseAssignmentsFromApi,
      setCourseAssignmentsFromApi,
      userEmail,
      userUsername,
      userRole,
      normalizedSlug,
      instructorView,
      reloadCourseDeadlines,
      navigate,
      showMeetingScheduleTab,
      instructorCourseSubView,
      handleMeetingScheduleUpdated,
    }),
    [
      course,
      deadlines,
      courseAssignmentsFromApi,
      userEmail,
      userUsername,
      userRole,
      normalizedSlug,
      instructorView,
      reloadCourseDeadlines,
      navigate,
      showMeetingScheduleTab,
      instructorCourseSubView,
      handleMeetingScheduleUpdated,
    ],
  );

  if (!validSlug) {
    return (
      <div className="course-home-root">
        <AppNav userEmail={userEmail} activePage="homepage" />
        <p className="course-home-error">Invalid course link.</p>
      </div>
    );
  }

  return (
    <div className="course-home-root">
      <AppNav
        userEmail={userEmail}
        activePage="homepage"
        brandMobileLabel={course?.code}
      />

      {loading && (
        <div className="course-home-container">
          <p className="course-home-loading">Loading…</p>
        </div>
      )}

      {!loading && error && (
        <div className="course-home-container">
          <p className="course-home-error">{error}</p>
          <button
            type="button"
            className="course-home-text-btn"
            onClick={() => navigate("/homepage")}
          >
            Back to Dashboard
          </button>
        </div>
      )}

      {!loading && !error && course && (
        <>
          <section
            className="course-home-hero"
            aria-labelledby="course-home-title"
          >
            <div className="course-home-hero-inner">
              <input
                ref={syllabusFileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="course-home-sr-only"
                onChange={handleSyllabusFileChange}
                aria-hidden
                tabIndex={-1}
              />
              <button
                type="button"
                className="course-home-back"
                onClick={() => navigate("/homepage")}
              >
                <BackIcon />
                Back to Dashboard
              </button>
              <div className="course-home-hero-row">
                <div className="course-home-hero-text">
                  <h1 id="course-home-title" className="course-home-hero-title">
                    <span className="course-home-sr-only">
                      {course.code}: {course.title}
                    </span>
                    <span
                      className="course-home-hero-title-visual"
                      aria-hidden="true"
                    >
                      <span className="course-home-hero-title-mobile">
                        <span className="course-home-hero-code-line">
                          {course.code}
                        </span>
                        <span className="course-home-hero-name-line">
                          {course.title}
                        </span>
                      </span>
                      <span className="course-home-hero-title-desktop">
                        {course.code}: {course.title}
                      </span>
                    </span>
                  </h1>
                  <p className="course-home-hero-instructor course-home-hero-instructor-desktop">
                    {instructorDisplay}
                  </p>
                  <p className="course-home-hero-meta-mobile">
                    <span className="course-home-hero-by-mobile">
                      {byLineMobile}
                    </span>
                    <span className="course-home-hero-courses-mobile">
                      {coursesLineMobile}
                    </span>
                  </p>
                  <p className="course-home-hero-details course-home-hero-details-desktop">
                    {termLine}
                  </p>
                </div>
                <div className="course-home-hero-actions course-home-hero-actions--syllabus-only">
                  <button
                    type="button"
                    className="course-home-upload course-home-upload-hero"
                    disabled={
                      instructorView
                        ? syllabusUploading
                        : syllabusDownloading ||
                          syllabusStatusLoading ||
                          syllabusAvailable === false
                    }
                    onClick={() => {
                      if (instructorView) {
                        syllabusFileInputRef.current?.click();
                      } else {
                        void handleDownloadSyllabus();
                      }
                    }}
                  >
                    {instructorView ? (
                      <>
                        <UploadIcon size={22} />
                        {syllabusUploading
                          ? "Uploading…"
                          : "Upload Syllabus"}
                      </>
                    ) : (
                      <>
                        <DownloadIcon size={22} />
                        {syllabusDownloading
                          ? "Downloading…"
                          : syllabusStatusLoading
                            ? "Checking…"
                            : syllabusAvailable === false
                              ? "Syllabus Not Available"
                              : "Download Syllabus"}
                      </>
                    )}
                  </button>
                </div>
              </div>
              {!instructorView && syllabusAvailable === false && (
                <p className="course-home-info" role="status">
                  Syllabus isn&apos;t available yet. Your instructor hasn&apos;t uploaded it.
                  Please check back later.
                </p>
              )}
              {(syllabusDownloadError || syllabusUploadError) && (
                <p className="course-home-error" role="alert">
                  {syllabusUploadError || syllabusDownloadError}
                </p>
              )}
              {syllabusUploadSuccess && (
                <p className="course-home-upload-success" role="status">
                  {syllabusUploadSuccess}
                </p>
              )}
            </div>
          </section>

          <CourseSubNav
            userRole={userRole}
            userEmail={userEmail}
            showMeetingScheduleTab={showMeetingScheduleTab}
            courseHomePanel={instructorCourseSubView}
          />

          <Outlet context={outletContext} />
        </>
      )}
    </div>
  );
}
