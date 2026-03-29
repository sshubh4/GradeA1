import React, { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppNav from "../components/AppNav";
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

const STRESS_LABEL = {
  heavy: "Heavy",
  moderate: "Moderate",
  light: "Light",
};

const INSTRUCTOR_EMAILS = [
  "testinstructor@example.com",
  "instructor@example.com",
];
const isInstructor = (userRole, email) =>
  userRole === "instructor" ||
  (email && INSTRUCTOR_EMAILS.includes(email.toLowerCase()));

/** Shown when there are no upcoming reminders so the sidebar layout is easy to review */
const DUMMY_REMINDERS = [
  {
    id: "dummy-1",
    title: "Project proposal document",
    date_short: "Mar 8",
    event_kind: "assignment",
  },
  {
    id: "dummy-2",
    title: "Midterm exam",
    date_short: "Mar 15",
    event_kind: "exam",
  },
  {
    id: "dummy-3",
    title: "Unit testing module",
    date_short: "Mar 19",
    event_kind: "assignment",
  },
];

const CalendarIcon = ({ size = 14 }) => (
  <svg
    className="course-home-inline-icon"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <rect
      x="3"
      y="4"
      width="18"
      height="18"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M16 2v4M8 2v4M3 10h18"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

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
      d="M12 4v12m0 0l4-4m-4 4L8 12"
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

const ChevronDownIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M6 9l6 6 6-6"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** Small ring icon before status on mobile cards (Figma) */
const StatusDotIcon = () => (
  <svg
    className="course-home-status-dot-icon"
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden
  >
    <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

/** Long date for table: Feb 8, 2026 */
function formatDueLong(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Map API status + due date to UI pill (matches design: Overdue, In Progress, Upcoming, Completed)
 */
function getDisplayStatus(item) {
  const { status, due_date_iso: iso } = item;
  if (status === "overdue") return { label: "Overdue", variant: "overdue" };
  if (status === "completed")
    return { label: "Completed", variant: "completed" };
  const due = new Date(iso || 0).getTime();
  const now = Date.now();
  const days = (due - now) / (86400 * 1000);
  if (days >= 0 && days <= 7)
    return { label: "In Progress", variant: "in_progress" };
  return { label: "Upcoming", variant: "upcoming" };
}

function AssignmentCard({ item }) {
  const sw = item.stress_weight || "moderate";
  const st = getDisplayStatus(item);
  return (
    <article className="course-home-assignment-card">
      <h3 className="course-home-assignment-title">{item.title}</h3>
      <div className="course-home-assignment-meta">
        <div className="course-home-meta-row">
          <CalendarIcon />
          <span>{item.date_short || item.date}</span>
        </div>
        <div className="course-home-meta-row course-home-status-row">
          <StatusDotIcon />
          <span
            className={`course-home-status-pill course-home-status-${st.variant}`}
          >
            {st.label}
          </span>
        </div>
        <div className="course-home-meta-row course-home-stress-row">
          <span className="course-home-stress-prefix">Stress Weight:</span>
          <span className={`course-home-stress-pill course-home-stress-${sw}`}>
            {STRESS_LABEL[sw] || sw}
          </span>
        </div>
      </div>
    </article>
  );
}

function AssignmentsTable({ rows }) {
  return (
    <div className="course-home-table-wrap">
      <table className="course-home-table">
        <thead>
          <tr>
            <th scope="col">Assignment name</th>
            <th scope="col">Due date</th>
            <th scope="col">Status</th>
            <th scope="col">Stress weight</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => {
            const sw = item.stress_weight || "moderate";
            const st = getDisplayStatus(item);
            return (
              <tr key={item.id}>
                <td className="course-home-td-title">{item.title}</td>
                <td>
                  <span className="course-home-td-date">
                    <CalendarIcon size={14} />
                    {formatDueLong(item.due_date_iso)}
                  </span>
                </td>
                <td>
                  <span
                    className={`course-home-status-pill course-home-status-${st.variant}`}
                  >
                    {st.label}
                  </span>
                </td>
                <td>
                  <span
                    className={`course-home-stress-pill course-home-stress-${sw}`}
                  >
                    {STRESS_LABEL[sw] || sw}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function CourseHomePage() {
  const { courseSlug } = useParams();
  const navigate = useNavigate();
  const [course, setCourse] = useState(null);
  const [deadlines, setDeadlines] = useState([]);
  const [userEmail, setUserEmail] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [visibleCount, setVisibleCount] = useState(8);
  const [syllabusDownloading, setSyllabusDownloading] = useState(false);
  const [syllabusDownloadError, setSyllabusDownloadError] = useState(null);
  const [syllabusUploading, setSyllabusUploading] = useState(false);
  const [syllabusUploadError, setSyllabusUploadError] = useState(null);
  const [syllabusUploadSuccess, setSyllabusUploadSuccess] = useState(null);
  const syllabusFileInputRef = useRef(null);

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
    const opts = { credentials: "include" };
    setLoading(true);
    setError(null);

    fetch(`${base}/courses.php`, opts)
      .then(async (coursesRes) => {
        if (coursesRes.status === 401) {
          navigate("/login");
          return;
        }
        if (!coursesRes.ok) {
          setError(`Failed to load courses (${coursesRes.status})`);
          return;
        }
        const coursesData = await coursesRes.json();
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
          if (dd.success) {
            setDeadlines(dd.deadlines || []);
          }

          if (meRes.ok) {
            const meData = await meRes.json();
            if (meData.success && meData.user) {
              setUserEmail(meData.user.email);
              setUserRole(meData.user.role ?? "student");
            }
          }
        });
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [validSlug, normalizedSlug, navigate]);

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
    } catch (err) {
      setSyllabusUploadError(err?.message || "Upload failed.");
    } finally {
      setSyllabusUploading(false);
    }
  };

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
        setSyllabusDownloadError(`Syllabus download failed (${res.status}).`);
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

  const reminders = useMemo(() => {
    const upcoming = deadlines.filter((d) => d.status === "upcoming");
    return [...upcoming].sort((a, b) => {
      const ta = new Date(a.due_date_iso || 0).getTime();
      const tb = new Date(b.due_date_iso || 0).getTime();
      return ta - tb;
    });
  }, [deadlines]);

  const assignmentsSorted = useMemo(() => {
    return [...deadlines].sort((a, b) => {
      const ta = new Date(a.due_date_iso || 0).getTime();
      const tb = new Date(b.due_date_iso || 0).getTime();
      return ta - tb;
    });
  }, [deadlines]);

  const visibleAssignments = assignmentsSorted.slice(0, visibleCount);
  const hasMore = assignmentsSorted.length > visibleCount;

  const reminderRows = reminders.length > 0 ? reminders : DUMMY_REMINDERS;
  const remindersAreSample = reminders.length === 0;

  const termLabel = `Spring ${new Date().getFullYear()}`;
  const creditsDisplay = course?.credits != null ? course.credits : 4;
  const instructorDisplay = course?.instructor_name
    ? `Instructor: ${course.instructor_name}`
    : "Instructor: TBA";
  const termLine = `${termLabel} • ${assignmentsSorted.length} Assignments • Credits: ${creditsDisplay}`;
  const byLineMobile = course?.instructor_name
    ? `By ${course.instructor_name}`
    : "By TBA";
  const coursesLineMobile = course
    ? `${course.enrolled_course_count} ${course.enrolled_course_count === 1 ? "course" : "courses"}`
    : "";

  const showClasslistLink = isInstructor(userRole, userEmail);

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
                <div className="course-home-hero-actions">
                  {showClasslistLink && (
                    <button
                      type="button"
                      className="course-home-classlist-btn course-home-classlist-hero"
                      onClick={() =>
                        navigate(`/course/${normalizedSlug}/classlist`)
                      }
                    >
                      Classlist settings
                    </button>
                  )}
                  {showClasslistLink && (
                    <input
                      ref={syllabusFileInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      className="course-home-sr-only"
                      onChange={handleSyllabusFileChange}
                      tabIndex={-1}
                    />
                  )}
                  {showClasslistLink ? (
                    <button
                      type="button"
                      className="course-home-upload course-home-upload-hero"
                      onClick={() => {
                        setSyllabusUploadError(null);
                        setSyllabusUploadSuccess(null);
                        syllabusFileInputRef.current?.click();
                      }}
                      disabled={syllabusUploading}
                    >
                      <UploadIcon size={22} />
                      {syllabusUploading
                        ? "Uploading..."
                        : "Upload Syllabus"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="course-home-upload course-home-upload-hero"
                      onClick={handleDownloadSyllabus}
                      disabled={syllabusDownloading}
                    >
                      <UploadIcon size={22} />
                      {syllabusDownloading
                        ? "Downloading..."
                        : "Download Syllabus"}
                    </button>
                  )}
                </div>
              </div>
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

          <div className="course-home-body">
            <div className="course-home-container course-home-scroll">
              <div className="course-home-main-grid">
                <div className="course-home-col-assignments">
                  <section
                    className="course-home-section course-home-assignments-panel"
                    aria-labelledby="assignments-heading"
                  >
                    <h2 id="assignments-heading" className="course-home-h2">
                      Course Assignments
                    </h2>
                    <p className="course-home-section-desc">
                      Track your progress on course and term objectives.
                    </p>
                    {assignmentsSorted.length === 0 ? (
                      <p className="course-home-empty">
                        No assignments or exams listed yet.
                      </p>
                    ) : (
                      <>
                        <div className="course-home-table-desktop">
                          <AssignmentsTable rows={assignmentsSorted} />
                        </div>
                        <div className="course-home-assignments course-home-cards-mobile">
                          {visibleAssignments.map((item, index) => (
                            <Fragment key={item.id}>
                              <AssignmentCard item={item} />
                              {index === 2 && visibleAssignments.length > 3 && (
                                <div
                                  className="course-home-mobile-section-divider"
                                  aria-hidden
                                />
                              )}
                            </Fragment>
                          ))}
                        </div>
                        {hasMore && (
                          <button
                            type="button"
                            className="course-home-more course-home-more-mobile"
                            onClick={() => setVisibleCount((c) => c + 8)}
                          >
                            {(() => {
                              const n = assignmentsSorted.length - visibleCount;
                              return `${n} more assignment${n === 1 ? "" : "s"}`;
                            })()}
                            <ChevronDownIcon />
                          </button>
                        )}
                      </>
                    )}
                  </section>
                </div>

                <aside
                  className="course-home-col-reminders course-home-reminders-desktop-only"
                  aria-label="Reminders"
                >
                  <section
                    className="course-home-section course-home-reminders-sidebar"
                    aria-labelledby="reminders-heading"
                  >
                    <h2 id="reminders-heading" className="course-home-h2">
                      Reminders
                    </h2>
                    <p className="course-home-section-desc">
                      Upcoming deadlines and exams for this course.
                    </p>
                    <ul className="course-home-reminders">
                      {reminderRows.map((r) => (
                        <li key={r.id} className="course-home-reminder-row">
                          <span
                            className={`course-home-kind-badge ${r.event_kind === "exam" ? "course-home-kind-exam" : "course-home-kind-assign"}`}
                          >
                            {r.event_kind === "exam" ? "Exam" : "Due"}
                          </span>
                          <div className="course-home-reminder-body">
                            <span className="course-home-reminder-title">
                              {r.title}
                            </span>
                            <span className="course-home-reminder-date">
                              <CalendarIcon size={12} />
                              {r.date_short || r.date}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                </aside>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
