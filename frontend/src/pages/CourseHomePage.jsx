import React, {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppNav from "../components/AppNav";
import { isInstructor } from "../utils/userRole";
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

/** For <input type="datetime-local" /> */
function toDatetimeLocalValue(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function assignmentRowKey(item) {
  if (item.assignment_source === "instructor") return `ins-${item.id}`;
  return `me-${item.id}`;
}

/** Instructor roster feed first, then personal deadlines not already listed */
function mergeStudentCourseAssignments(fromInstructor, personal) {
  const keys = new Set();
  const keyOf = (r) =>
    `${String(r.title || "").trim()}\0${r.due_date_iso || ""}`;
  const out = [];
  for (const r of fromInstructor) {
    const k = keyOf(r);
    if (keys.has(k)) continue;
    keys.add(k);
    out.push(r);
  }
  for (const r of personal) {
    const k = keyOf(r);
    if (keys.has(k)) continue;
    keys.add(k);
    out.push(r);
  }
  return out.sort(
    (a, b) =>
      new Date(a.due_date_iso || 0).getTime() -
      new Date(b.due_date_iso || 0).getTime(),
  );
}

/**
 * Exam vs assignment for Reminders badges (matches backend when event_kind missing).
 */
function reminderRowIsExam(r) {
  const ek = String(r?.event_kind ?? "")
    .trim()
    .toLowerCase();
  if (ek === "exam") return true;
  const t = String(r?.title ?? "").toLowerCase();
  return (
    t.includes("exam") ||
    t.includes("midterm") ||
    t.includes("final exam")
  );
}

/** Hero line count: assignments only (exams excluded). Missing event_kind counts as assignment. */
function rowIsAssignmentKind(item) {
  return String(item?.event_kind ?? "assignment").trim().toLowerCase() !== "exam";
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

function AssignmentCard({
  item,
  onEditInstructor,
  onStudentOpenSubmission,
  onInstructorOpenGrading,
}) {
  const st = getDisplayStatus(item);
  const kindLabel = item.event_kind === "exam" ? "Exam" : "Assignment";
  const showActions = Boolean(onEditInstructor);
  const studentClickable = Boolean(onStudentOpenSubmission) && rowIsAssignmentKind(item);
  const instructorClickable = Boolean(onInstructorOpenGrading);
  const clickable = studentClickable || instructorClickable;
  return (
    <article
      className={`course-home-assignment-card${clickable ? " course-home-assignment-card--clickable" : ""}`}
      onClick={
        clickable
          ? () => {
              if (studentClickable) onStudentOpenSubmission(item);
              else onInstructorOpenGrading?.(item);
            }
          : undefined
      }
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (studentClickable) onStudentOpenSubmission(item);
                else onInstructorOpenGrading?.(item);
              }
            }
          : undefined
      }
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
    >
      <div className="course-home-assignment-card-head">
        <h3 className="course-home-assignment-title">{item.title}</h3>
        <span
          className={`course-home-kind-badge course-home-kind-inline ${item.event_kind === "exam" ? "course-home-kind-exam" : "course-home-kind-assign"}`}
        >
          {kindLabel}
        </span>
      </div>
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
      </div>
      {showActions && (
        <div className="course-home-assignment-actions">
          <button
            type="button"
            className="course-home-text-btn course-home-text-btn-small"
            onClick={(e) => {
              e.stopPropagation();
              onInstructorOpenGrading?.(item);
            }}
          >
            Grade
          </button>
          <button
            type="button"
            className="course-home-text-btn course-home-text-btn-small"
            onClick={(e) => {
              e.stopPropagation();
              onEditInstructor(item);
            }}
          >
            Edit
          </button>
        </div>
      )}
    </article>
  );
}

function AssignmentsTable({
  rows,
  instructorMode,
  onEditInstructor,
  onStudentOpenSubmission,
  onInstructorOpenGrading,
}) {
  return (
    <div className="course-home-table-wrap">
      <table className="course-home-table">
        <thead>
          <tr>
            <th scope="col">Title</th>
            <th scope="col">Type</th>
            <th scope="col">Due date</th>
            <th scope="col">Status</th>
            {instructorMode && (
              <th scope="col" className="course-home-th-actions">
                Actions
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => {
            const st = getDisplayStatus(item);
            const kindLabel = item.event_kind === "exam" ? "Exam" : "Assignment";
            const studentRowClick =
              !instructorMode &&
              onStudentOpenSubmission &&
              rowIsAssignmentKind(item)
                ? () => onStudentOpenSubmission(item)
                : undefined;
            const instructorRowClick =
              instructorMode && onInstructorOpenGrading
                ? () => onInstructorOpenGrading(item)
                : undefined;
            const rowClick = instructorRowClick || studentRowClick;
            return (
              <tr
                key={assignmentRowKey(item)}
                className={rowClick ? "course-home-tr-clickable" : undefined}
                onClick={rowClick}
                onKeyDown={
                  rowClick
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          rowClick();
                        }
                      }
                    : undefined
                }
                tabIndex={rowClick ? 0 : undefined}
                role={rowClick ? "button" : undefined}
              >
                <td className="course-home-td-title">{item.title}</td>
                <td>
                  <span
                    className={`course-home-kind-badge ${item.event_kind === "exam" ? "course-home-kind-exam" : "course-home-kind-assign"}`}
                  >
                    {kindLabel}
                  </span>
                </td>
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
                {instructorMode && (
                  <td className="course-home-td-actions">
                    <div className="course-home-table-actions">
                      <button
                        type="button"
                        className="course-home-text-btn course-home-text-btn-small"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInstructorOpenGrading?.(item);
                        }}
                      >
                        Grade
                      </button>
                      <button
                        type="button"
                        className="course-home-text-btn course-home-text-btn-small"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditInstructor(item);
                        }}
                      >
                        Edit
                      </button>
                    </div>
                  </td>
                )}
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
  const [userUsername, setUserUsername] = useState(null);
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

  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [assignmentSaving, setAssignmentSaving] = useState(false);
  const [assignmentModalMode, setAssignmentModalMode] = useState("create");
  const [assignmentEditId, setAssignmentEditId] = useState(null);
  const [formTitle, setFormTitle] = useState("");
  const [formDueLocal, setFormDueLocal] = useState("");
  const [formEventKind, setFormEventKind] = useState("assignment");
  const [formError, setFormError] = useState(null);
  /** Instructor section deadlines when student is on course_roster (deadlines.php) */
  const [courseAssignmentsFromApi, setCourseAssignmentsFromApi] = useState([]);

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
    if (!assignmentModalOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setAssignmentModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [assignmentModalOpen]);


  const openCreateAssignmentModal = () => {
    setAssignmentModalMode("create");
    setAssignmentEditId(null);
    setFormTitle("");
    setFormDueLocal("");
    setFormEventKind("assignment");
    setFormError(null);
    setAssignmentModalOpen(true);
  };

  const openEditInstructorAssignment = (item) => {
    if (item.assignment_source === "instructor") {
      return;
    }
    setAssignmentModalMode("edit");
    setAssignmentEditId(item.id);
    setFormTitle(item.title);
    setFormDueLocal(toDatetimeLocalValue(item.due_date_iso));
    setFormEventKind(item.event_kind === "exam" ? "exam" : "assignment");
    setFormError(null);
    setAssignmentModalOpen(true);
  };

  const handleAssignmentModalSubmit = async (e) => {
    e.preventDefault();
    if (!course?.id) return;
    if (!formTitle.trim()) {
      setFormError("Please enter a title.");
      return;
    }
    const due = formDueLocal ? new Date(formDueLocal) : null;
    if (!due || Number.isNaN(due.getTime())) {
      setFormError("Please enter a valid due date and time.");
      return;
    }
    const duePayload = due.toISOString();
    setFormError(null);
    setAssignmentSaving(true);
    const base = getApiBase();
    try {
      if (assignmentModalMode === "edit" && assignmentEditId != null) {
        const res = await fetch(`${base}/course_assignments.php`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: assignmentEditId,
            title: formTitle.trim(),
            due_date: duePayload,
            event_kind: formEventKind,
          }),
        });
        if (res.status === 401) {
          navigate("/login");
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFormError(data.message || `Could not save (${res.status})`);
          return;
        }
      } else {
        const res = await fetch(`${base}/course_assignments.php`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            course_id: course.id,
            title: formTitle.trim(),
            due_date: duePayload,
            event_kind: formEventKind,
          }),
        });
        if (res.status === 401) {
          navigate("/login");
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFormError(data.message || `Could not save (${res.status})`);
          return;
        }
      }
      await reloadCourseDeadlines();
      setAssignmentModalOpen(false);
    } catch (err) {
      setFormError(err?.message || "Request failed.");
    } finally {
      setAssignmentSaving(false);
    }
  };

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

  const instructorView = isInstructor(userRole, userEmail);

  const openInstructorAssignmentSubmissions = useCallback(
    (item) => {
      if (!instructorView || !item?.id) return;
      navigate(`/course/${normalizedSlug}/assignment/${item.id}`);
    },
    [instructorView, navigate, normalizedSlug],
  );

  const openStudentSubmissionPortal = useCallback(
    (item) => {
      if (isInstructor(userRole, userEmail) || !rowIsAssignmentKind(item)) return;
      navigate(`/submit-deadline/${item.id}`);
    },
    [userRole, userEmail, navigate],
  );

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

  /** Students: only personal deadlines (not instructor course_assignments) */
  const reminders = useMemo(() => {
    const source = instructorView ? instructorPanelDeadlines : deadlines;
    const upcoming = source.filter((d) => d.status === "upcoming");
    return [...upcoming].sort((a, b) => {
      const ta = new Date(a.due_date_iso || 0).getTime();
      const tb = new Date(b.due_date_iso || 0).getTime();
      return ta - tb;
    });
  }, [instructorView, instructorPanelDeadlines, deadlines]);

  const assignmentsSorted = useMemo(() => {
    if (instructorView) {
      return [...instructorPanelDeadlines].sort((a, b) => {
        const ta = new Date(a.due_date_iso || 0).getTime();
        const tb = new Date(b.due_date_iso || 0).getTime();
        return ta - tb;
      });
    }
    return mergeStudentCourseAssignments(courseAssignmentsFromApi, deadlines);
  }, [
    instructorView,
    instructorPanelDeadlines,
    courseAssignmentsFromApi,
    deadlines,
  ]);

  const visibleAssignments = assignmentsSorted.slice(0, visibleCount);
  const hasMore = assignmentsSorted.length > visibleCount;

  const assignmentOnlyCount = useMemo(
    () => assignmentsSorted.filter(rowIsAssignmentKind).length,
    [assignmentsSorted],
  );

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
                <div className="course-home-hero-actions">
                  <button
                    type="button"
                    className="course-home-classlist-btn course-home-classlist-hero"
                    onClick={() => navigate(`/course/${normalizedSlug}/forum`)}
                  >
                    Open Forum
                  </button>
                  {!instructorView && (
                    <button
                      type="button"
                      className="course-home-classlist-btn course-home-classlist-hero"
                      onClick={() => navigate(`/course/${normalizedSlug}/grades`)}
                    >
                      View Grades
                    </button>
                  )}
                  {instructorView && (
                    <button
                      type="button"
                      className="course-home-classlist-btn course-home-classlist-hero"
                      onClick={() =>
                        navigate(`/course/${normalizedSlug}/classlist`)
                      }
                    >
                      Classlist
                    </button>
                  )}
                  <button
                    type="button"
                    className="course-home-upload course-home-upload-hero"
                    disabled={
                      instructorView
                        ? syllabusUploading
                        : syllabusDownloading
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
                          : "Download Syllabus"}
                      </>
                    )}
                  </button>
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
                    <div className="course-home-assignments-head">
                      <div>
                        <h2 id="assignments-heading" className="course-home-h2">
                          {instructorView
                            ? "Assignments and Exams"
                            : "Course Assignments"}
                        </h2>
                        <p className="course-home-section-desc">
                          {instructorView
                            ? "Create and edit assignments and exams for this section. Roster students see them in Course Assignments."
                            : "Track your progress on course and term objectives."}
                        </p>
                      </div>
                      {instructorView && (
                        <button
                          type="button"
                          className="course-home-add-assignment-btn"
                          onClick={openCreateAssignmentModal}
                        >
                          Add assignment or exam
                        </button>
                      )}
                    </div>
                    {assignmentsSorted.length === 0 ? (
                      <div className="course-home-empty-block">
                        <p className="course-home-empty">
                          No assignments or exams listed yet.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="course-home-table-desktop">
                          <AssignmentsTable
                            rows={assignmentsSorted}
                            instructorMode={instructorView}
                            onEditInstructor={openEditInstructorAssignment}
                            onInstructorOpenGrading={
                              instructorView
                                ? openInstructorAssignmentSubmissions
                                : undefined
                            }
                            onStudentOpenSubmission={
                              instructorView
                                ? undefined
                                : openStudentSubmissionPortal
                            }
                          />
                        </div>
                        <div className="course-home-assignments course-home-cards-mobile">
                          {visibleAssignments.map((item, index) => (
                            <Fragment key={assignmentRowKey(item)}>
                              <AssignmentCard
                                item={item}
                                onEditInstructor={
                                  instructorView
                                    ? openEditInstructorAssignment
                                    : undefined
                                }
                                onInstructorOpenGrading={
                                  instructorView
                                    ? openInstructorAssignmentSubmissions
                                    : undefined
                                }
                                onStudentOpenSubmission={
                                  instructorView
                                    ? undefined
                                    : openStudentSubmissionPortal
                                }
                              />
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
                              return `${n} more item${n === 1 ? "" : "s"}`;
                            })()}
                            <ChevronDownIcon />
                          </button>
                        )}
                      </>
                    )}
                  </section>
                </div>

                <aside
                  className="course-home-col-reminders"
                  aria-label="Reminders"
                >
                  <section
                    className="course-home-section course-home-reminders-sidebar"
                    aria-labelledby="reminders-heading"
                  >
                    <h2 id="reminders-heading" className="course-home-h2">
                      Reminders
                    </h2>
                    {reminders.length > 0 && (
                      <p className="course-home-section-desc">
                        Upcoming deadlines and exams for this course.
                      </p>
                    )}
                    {reminders.length > 0 ? (
                      <ul className="course-home-reminders">
                        {reminders.map((r) => {
                          const isExam = reminderRowIsExam(r);
                          return (
                            <li
                              key={r.id}
                              className="course-home-reminder-row"
                            >
                              <span
                                className={`course-home-kind-badge ${isExam ? "course-home-kind-exam" : "course-home-kind-assign"}`}
                              >
                                {isExam ? "Exam" : "Due"}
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
                          );
                        })}
                      </ul>
                    ) : (
                      <p
                        className="course-home-empty course-home-reminders-empty"
                        role="status"
                      >
                        No upcoming deadlines or exams for this course in your list yet.
                      </p>
                    )}
                  </section>
                </aside>
              </div>
            </div>
          </div>

          {assignmentModalOpen && (
            <div
              className="course-home-modal-backdrop"
              role="presentation"
              onClick={() => setAssignmentModalOpen(false)}
            >
              <div
                className="course-home-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="assignment-modal-title"
                onClick={(e) => e.stopPropagation()}
              >
                <h3
                  id="assignment-modal-title"
                  className="course-home-modal-title"
                >
                  {assignmentModalMode === "edit"
                    ? "Edit assignment or exam"
                    : "Add assignment or exam"}
                </h3>
                <p className="course-home-modal-sub">
                  Saved to the course so enrolled students see updates in their
                  assignment list.
                </p>
                <form
                  className="course-home-modal-form"
                  onSubmit={handleAssignmentModalSubmit}
                >
                  <label className="course-home-form-field">
                    <span className="course-home-form-label">Title</span>
                    <input
                      type="text"
                      className="course-home-form-input"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="e.g. Homework 3 — ER diagram"
                      autoComplete="off"
                      required
                    />
                  </label>
                  <label className="course-home-form-field">
                    <span className="course-home-form-label">
                      {formEventKind === "exam" ? "Exam date" : "Due"}
                    </span>
                    <input
                      type="datetime-local"
                      className="course-home-form-input"
                      value={formDueLocal}
                      onChange={(e) => setFormDueLocal(e.target.value)}
                      required
                    />
                  </label>
                  <label className="course-home-form-field">
                    <span className="course-home-form-label">Type</span>
                    <select
                      className="course-home-form-input"
                      value={formEventKind}
                      onChange={(e) => setFormEventKind(e.target.value)}
                    >
                      <option value="assignment">Assignment</option>
                      <option value="exam">Exam</option>
                    </select>
                  </label>
                  {formError && (
                    <p className="course-home-form-error" role="alert">
                      {formError}
                    </p>
                  )}
                  <div className="course-home-modal-actions">
                    <button
                      type="button"
                      className="course-home-modal-btn course-home-modal-btn-ghost"
                      onClick={() => setAssignmentModalOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="course-home-modal-btn course-home-modal-btn-primary"
                      disabled={assignmentSaving}
                    >
                      {assignmentSaving
                        ? "Saving…"
                        : assignmentModalMode === "edit"
                          ? "Save changes"
                          : "Add"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

        </>
      )}
    </div>
  );
}
