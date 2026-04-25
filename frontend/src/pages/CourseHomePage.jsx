import React, {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import InstructorCourseScheduleUpload from "../components/InstructorCourseScheduleUpload";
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

/** Split a stored ISO timestamp into the two pieces the picker uses. */
function toDatePartValue(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toTimePartValue(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** US-style display (MM/DD/YYYY) for the native date picker value (YYYY-MM-DD). */
function formatYmdUs(ymd) {
  if (!ymd || typeof ymd !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return "—";
  }
  const [y, m, da] = ymd.split("-").map(Number);
  const d = new Date(y, m - 1, da);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  });
}

function assignmentRowKey(item) {
  if (item.assignment_source === "instructor") return `ins-${item.id}`;
  return `me-${item.id}`;
}

/** Instructor roster feed first, then personal deadlines not already listed */
export function mergeStudentCourseAssignments(fromInstructor, personal) {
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
export function rowIsAssignmentKind(item) {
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

/** Matches deadlines.php / course_assignments stress_weight + color fallback */
function getStressWeightDisplay(item) {
  const sw = String(item?.stress_weight ?? "")
    .trim()
    .toLowerCase();
  if (sw === "heavy") return { label: "Heavy", variant: "heavy" };
  if (sw === "light") return { label: "Light", variant: "light" };
  if (sw === "moderate") return { label: "Moderate", variant: "moderate" };
  const c = String(item?.color ?? "")
    .trim()
    .toLowerCase();
  if (c === "red") return { label: "Heavy", variant: "heavy" };
  if (c === "green") return { label: "Light", variant: "light" };
  if (c === "yellow") return { label: "Moderate", variant: "moderate" };
  return { label: "Moderate", variant: "moderate" };
}

function AssignmentCard({
  item,
  onEditInstructor,
  onStudentOpenSubmission,
  onInstructorOpenGrading,
}) {
  const st = getDisplayStatus(item);
  const stress = getStressWeightDisplay(item);
  const kindLabel = item.event_kind === "exam" ? "Exam" : "Assignment";
  const showActions = Boolean(onEditInstructor);
  const studentClickable = Boolean(onStudentOpenSubmission);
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
        <div className="course-home-meta-row course-home-stress-row">
          <span
            className={`course-home-stress-pill course-home-stress-${stress.variant}`}
          >
            {stress.label}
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
            <th scope="col">Stress weight</th>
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
            const stress = getStressWeightDisplay(item);
            const kindLabel = item.event_kind === "exam" ? "Exam" : "Assignment";
            const studentRowClick =
              !instructorMode && onStudentOpenSubmission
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
                <td>
                  <span
                    className={`course-home-stress-pill course-home-stress-${stress.variant}`}
                  >
                    {stress.label}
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

/** Assignments / schedule panel: rendered inside CourseLayout via Outlet. */
export function CourseAssignmentsOutlet() {
  const ctx = useOutletContext();
  const navigate = useNavigate();

  const {
    course,
    deadlines,
    courseAssignmentsFromApi,
    userEmail,
    userRole,
    normalizedSlug,
    instructorView,
    reloadCourseDeadlines,
    showMeetingScheduleTab,
    instructorCourseSubView,
    handleMeetingScheduleUpdated,
  } = ctx || {};

  const [visibleCount, setVisibleCount] = useState(8);

  const [assignmentModalOpen, setAssignmentModalOpen] = useState(false);
  const [assignmentSaving, setAssignmentSaving] = useState(false);
  const [assignmentModalMode, setAssignmentModalMode] = useState("create");
  const [assignmentEditId, setAssignmentEditId] = useState(null);
  const [formTitle, setFormTitle] = useState("");
  const [formDueDate, setFormDueDate] = useState("");
  const [formDueTime, setFormDueTime] = useState("");
  const [formEventKind, setFormEventKind] = useState("assignment");
  const [formDescription, setFormDescription] = useState("");
  const [formPoints, setFormPoints] = useState("");
  const [formSubmissionParams, setFormSubmissionParams] = useState("");
  const [formError, setFormError] = useState(null);
  const [attachments, setAttachments] = useState([]);
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState([]);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [attachmentsLoading, setAttachmentsLoading] = useState(false);
  const [attachmentsError, setAttachmentsError] = useState(null);
  const attachmentInputRef = React.useRef(null);

  useEffect(() => {
    if (!assignmentModalOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setAssignmentModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [assignmentModalOpen]);

  const resetAssignmentForm = () => {
    setFormTitle("");
    setFormDueDate("");
    setFormDueTime("");
    setFormEventKind("assignment");
    setFormDescription("");
    setFormPoints("");
    setFormSubmissionParams("");
    setFormError(null);
    setAttachments([]);
    setRemovedAttachmentIds([]);
    setPendingFiles([]);
    setAttachmentsError(null);
  };

  const loadAssignmentDetails = useCallback(
    async (deadlineId) => {
      setAttachmentsLoading(true);
      setAttachmentsError(null);
      const base = getApiBase();
      try {
        const res = await fetch(
          `${base}/course_assignments.php?id=${encodeURIComponent(deadlineId)}`,
          { credentials: "include" },
        );
        if (res.status === 401) return;
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          setAttachmentsError(
            data.message || `Could not load details (${res.status})`,
          );
          return;
        }
        const d = data.deadline || {};
        setFormDescription(typeof d.description === "string" ? d.description : "");
        setFormPoints(
          d.points === null || d.points === undefined ? "" : String(d.points),
        );
        setFormSubmissionParams(
          typeof d.submission_params === "string" ? d.submission_params : "",
        );
        setAttachments(Array.isArray(data.attachments) ? data.attachments : []);
      } catch (err) {
        setAttachmentsError(err?.message || "Could not load details.");
      } finally {
        setAttachmentsLoading(false);
      }
    },
    [navigate],
  );

  const openCreateAssignmentModal = () => {
    setAssignmentModalMode("create");
    setAssignmentEditId(null);
    resetAssignmentForm();
    setAssignmentModalOpen(true);
  };

  const openEditInstructorAssignment = (item) => {
    if (item.assignment_source === "instructor") {
      return;
    }
    setAssignmentModalMode("edit");
    setAssignmentEditId(item.id);
    setFormTitle(item.title);
    setFormDueDate(toDatePartValue(item.due_date_iso));
    setFormDueTime(toTimePartValue(item.due_date_iso));
    setFormEventKind(item.event_kind === "exam" ? "exam" : "assignment");
    setFormDescription("");
    setFormPoints("");
    setFormSubmissionParams("");
    setFormError(null);
    setAttachments([]);
    setRemovedAttachmentIds([]);
    setPendingFiles([]);
    setAttachmentsError(null);
    setAssignmentModalOpen(true);
    loadAssignmentDetails(item.id);
  };

  const handleAttachmentSelected = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    const MAX_BYTES = 25 * 1024 * 1024;
    const tooBig = files.filter((f) => f.size > MAX_BYTES);
    const ok = files.filter((f) => f.size <= MAX_BYTES);
    if (tooBig.length > 0) {
      setAttachmentsError(
        `Skipped ${tooBig.length} file${tooBig.length === 1 ? "" : "s"} over 25 MB: ${tooBig
          .map((f) => f.name)
          .join(", ")}`,
      );
    } else {
      setAttachmentsError(null);
    }
    if (ok.length > 0) {
      setPendingFiles((prev) => [
        ...prev,
        ...ok.map((file) => ({
          key: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}-${file.name}`,
          file,
        })),
      ]);
    }
  };

  const handleRemovePendingFile = (key) => {
    setPendingFiles((prev) => prev.filter((p) => p.key !== key));
  };

  const handleMarkAttachmentRemoved = (attachmentId) => {
    setRemovedAttachmentIds((prev) =>
      prev.includes(attachmentId) ? prev : [...prev, attachmentId],
    );
  };

  const handleUndoRemoveAttachment = (attachmentId) => {
    setRemovedAttachmentIds((prev) => prev.filter((id) => id !== attachmentId));
  };

  const handleAssignmentModalSubmit = async (e) => {
    e.preventDefault();
    if (!course?.id) return;
    if (!formTitle.trim()) {
      setFormError("Please enter a title.");
      return;
    }
    if (!formDueDate || !formDueTime) {
      setFormError("Please enter a valid due date and time.");
      return;
    }
    const due = new Date(`${formDueDate}T${formDueTime}`);
    if (Number.isNaN(due.getTime())) {
      setFormError("Please enter a valid due date and time.");
      return;
    }
    const duePayload = due.toISOString();

    let pointsValue = null;
    const rawPoints = String(formPoints).trim();
    if (rawPoints !== "") {
      const n = Number(rawPoints);
      if (!Number.isFinite(n) || n < 0 || n > 100000) {
        setFormError("Points must be a whole number between 0 and 100000.");
        return;
      }
      pointsValue = Math.round(n);
    }

    const sharedFields = {
      title: formTitle.trim(),
      due_date: duePayload,
      event_kind: formEventKind,
      description: formDescription,
      points: pointsValue,
      submission_params: formSubmissionParams,
    };

    setFormError(null);
    setAssignmentSaving(true);
    const base = getApiBase();
    try {
      let deadlineId = assignmentEditId;

      if (assignmentModalMode === "edit" && assignmentEditId != null) {
        const res = await fetch(`${base}/course_assignments.php`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: assignmentEditId, ...sharedFields }),
        });
        if (res.status === 401) {
          setFormError("You are no longer signed in. Please sign in again.");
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
            ...sharedFields,
          }),
        });
        if (res.status === 401) {
          setFormError("You are no longer signed in. Please sign in again.");
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFormError(data.message || `Could not save (${res.status})`);
          return;
        }
        deadlineId = data?.deadline?.id;
      }

      const attachmentErrors = [];

      for (const attId of removedAttachmentIds) {
        try {
          const dres = await fetch(
            `${base}/assignment_attachments.php?id=${encodeURIComponent(attId)}`,
            { method: "DELETE", credentials: "include" },
          );
          if (dres.status === 401) {
            setFormError("You are no longer signed in. Please sign in again.");
            return;
          }
          if (!dres.ok) {
            const dd = await dres.json().catch(() => ({}));
            attachmentErrors.push(
              `Could not remove attachment #${attId}: ${dd.message || dres.status}`,
            );
          }
        } catch (err) {
          attachmentErrors.push(
            `Could not remove attachment #${attId}: ${err?.message || "network error"}`,
          );
        }
      }

      if (deadlineId) {
        for (const p of pendingFiles) {
          try {
            const fd = new FormData();
            fd.append("deadline_id", String(deadlineId));
            fd.append("file", p.file);
            const ures = await fetch(`${base}/assignment_attachments.php`, {
              method: "POST",
              credentials: "include",
              body: fd,
            });
            if (ures.status === 401) {
              setFormError("You are no longer signed in. Please sign in again.");
              return;
            }
            if (!ures.ok) {
              const udd = await ures.json().catch(() => ({}));
              attachmentErrors.push(
                `${p.file.name}: ${udd.message || `upload failed (${ures.status})`}`,
              );
            }
          } catch (err) {
            attachmentErrors.push(
              `${p.file.name}: ${err?.message || "upload failed"}`,
            );
          }
        }
      }

      await reloadCourseDeadlines();

      if (attachmentErrors.length > 0) {
        if (deadlineId) {
          setAssignmentModalMode("edit");
          setAssignmentEditId(deadlineId);
          await loadAssignmentDetails(deadlineId);
        }
        setPendingFiles([]);
        setRemovedAttachmentIds([]);
        setAttachmentsError(attachmentErrors.join("\n"));
      } else {
        setAssignmentModalOpen(false);
      }
    } catch (err) {
      setFormError(err?.message || "Request failed.");
    } finally {
      setAssignmentSaving(false);
    }
  };

  const openInstructorAssignmentSubmissions = useCallback(
    (item) => {
      if (!instructorView || !item?.id) return;
      navigate(`/course/${normalizedSlug}/assignment/${item.id}`);
    },
    [instructorView, navigate, normalizedSlug],
  );

  const openStudentSubmissionPortal = useCallback(
    (item) => {
      if (isInstructor(userRole, userEmail)) return;
      if (!normalizedSlug) return;
      navigate(`/course/${normalizedSlug}/submit/${item.id}`);
    },
    [userRole, userEmail, navigate, normalizedSlug],
  );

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

  if (!course?.id) {
    return null;
  }

  return (
    <>
          <div className="course-home-body">
            <div className="course-home-container course-home-scroll">
              {instructorView &&
              showMeetingScheduleTab &&
              instructorCourseSubView === "schedule" ? (
                <div className="course-home-schedule-full">
                  <InstructorCourseScheduleUpload
                    fixedCourseId={course.id}
                    hintContext="course"
                    onScheduleUpdated={handleMeetingScheduleUpdated}
                  />
                </div>
              ) : (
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
              )}
            </div>
          </div>

          {assignmentModalOpen && (
            <div
              className="course-home-modal-backdrop"
              role="presentation"
              onClick={() => setAssignmentModalOpen(false)}
            >
              <div
                className="course-home-modal course-home-modal--wide"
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
                  Saved to the course so enrolled students see updates, the
                  description, attachments, and grading info on their submission
                  page.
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
                  <div className="course-home-form-row">
                    <label className="course-home-form-field">
                      <span className="course-home-form-label">
                        {formEventKind === "exam" ? "Exam date" : "Due date"}
                      </span>
                      <input
                        type="date"
                        lang="en-US"
                        className="course-home-form-input course-home-form-input--date"
                        value={formDueDate}
                        onChange={(e) => setFormDueDate(e.target.value)}
                        required
                      />
                      <span className="course-home-form-hint">
                        <CalendarIcon size={12} /> Calendar picker · shown as{" "}
                        <strong>{formatYmdUs(formDueDate)}</strong> (MM/DD/YYYY)
                      </span>
                    </label>
                    <label className="course-home-form-field">
                      <span className="course-home-form-label">
                        {formEventKind === "exam" ? "Exam time" : "Due time"}
                      </span>
                      <input
                        type="time"
                        className="course-home-form-input course-home-form-input--time"
                        value={formDueTime}
                        onChange={(e) => setFormDueTime(e.target.value)}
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
                  </div>
                  <label className="course-home-form-field">
                    <span className="course-home-form-label">
                      Points / grade value
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      max="100000"
                      step="1"
                      className="course-home-form-input"
                      value={formPoints}
                      onChange={(e) => setFormPoints(e.target.value)}
                      placeholder="Total points possible (e.g. 100)"
                    />
                    <span className="course-home-form-hint">
                      Shown to students on their submission page. Leave blank if
                      this is not graded.
                    </span>
                  </label>
                  <label className="course-home-form-field">
                    <span className="course-home-form-label">Description</span>
                    <textarea
                      className="course-home-form-textarea"
                      value={formDescription}
                      onChange={(e) => setFormDescription(e.target.value)}
                      placeholder="Summary of the task, what to do, and learning objectives."
                      rows={4}
                    />
                    <span className="course-home-form-hint">
                      Students see this when they click the assignment.
                    </span>
                  </label>
                  <label className="course-home-form-field">
                    <span className="course-home-form-label">
                      Submission parameters
                    </span>
                    <textarea
                      className="course-home-form-textarea"
                      value={formSubmissionParams}
                      onChange={(e) =>
                        setFormSubmissionParams(e.target.value)
                      }
                      placeholder="File type (PDF, Word), naming convention, how to submit, page limits, etc."
                      rows={3}
                    />
                  </label>
                  <div className="course-home-attach-section">
                    <div className="course-home-attach-head">
                      <h4 className="course-home-attach-title">Attachments</h4>
                    </div>
                    <p className="course-home-attach-hint">
                      Add instructions, starter files, rubrics, or any supporting
                      material. Any file type, up to 25 MB each. Pick several at
                      once — nothing is uploaded until you click{" "}
                      <strong>Save changes</strong>.
                    </p>

                    {attachmentsLoading ? (
                      <p className="course-home-attach-empty">Loading…</p>
                    ) : attachments.length === 0 && pendingFiles.length === 0 ? (
                      <p className="course-home-attach-empty">
                        No attachments yet.
                      </p>
                    ) : (
                      <ul className="course-home-attach-list">
                        {attachments.map((a) => {
                          const sizeKb = Math.max(1, Math.round(a.file_size / 1024));
                          const downloadUrl = `${getApiBase()}/assignment_attachments.php?download=${encodeURIComponent(a.id)}`;
                          const isMarked = removedAttachmentIds.includes(a.id);
                          return (
                            <li
                              key={`server-${a.id}`}
                              className={`course-home-attach-item${isMarked ? " course-home-attach-item--removed" : ""}`}
                            >
                              <div className="course-home-attach-item-main">
                                <span className="course-home-attach-item-name">
                                  {a.original_filename}
                                  {isMarked && (
                                    <span className="course-home-attach-tag course-home-attach-tag--remove">
                                      Will be removed on save
                                    </span>
                                  )}
                                </span>
                                <span className="course-home-attach-item-meta">
                                  {sizeKb} KB
                                  {a.mime_type ? ` · ${a.mime_type}` : ""}
                                </span>
                              </div>
                              <div className="course-home-attach-item-actions">
                                {!isMarked && (
                                  <a
                                    href={downloadUrl}
                                    className="course-home-attach-link"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    Download
                                  </a>
                                )}
                                {isMarked ? (
                                  <button
                                    type="button"
                                    className="course-home-attach-link"
                                    onClick={() =>
                                      handleUndoRemoveAttachment(a.id)
                                    }
                                  >
                                    Undo
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="course-home-attach-danger"
                                    onClick={() =>
                                      handleMarkAttachmentRemoved(a.id)
                                    }
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                        {pendingFiles.map((p) => {
                          const sizeKb = Math.max(1, Math.round(p.file.size / 1024));
                          return (
                            <li
                              key={p.key}
                              className="course-home-attach-item course-home-attach-item--pending"
                            >
                              <div className="course-home-attach-item-main">
                                <span className="course-home-attach-item-name">
                                  {p.file.name}
                                  <span className="course-home-attach-tag course-home-attach-tag--new">
                                    New
                                  </span>
                                </span>
                                <span className="course-home-attach-item-meta">
                                  {sizeKb} KB
                                  {p.file.type ? ` · ${p.file.type}` : ""}
                                </span>
                              </div>
                              <div className="course-home-attach-item-actions">
                                <button
                                  type="button"
                                  className="course-home-attach-danger"
                                  onClick={() => handleRemovePendingFile(p.key)}
                                >
                                  Remove
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <div className="course-home-attach-upload">
                      <button
                        type="button"
                        className="course-home-attach-upload-btn"
                        onClick={() => attachmentInputRef.current?.click()}
                        disabled={assignmentSaving}
                      >
                        Add files
                      </button>
                      <span className="course-home-attach-upload-hint">
                        You can select multiple files.
                      </span>
                      <input
                        ref={attachmentInputRef}
                        type="file"
                        multiple
                        style={{ display: "none" }}
                        onChange={handleAttachmentSelected}
                      />
                    </div>

                    {attachmentsError && (
                      <p className="course-home-attach-error" role="alert">
                        {attachmentsError}
                      </p>
                    )}
                  </div>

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
                      {assignmentModalMode === "edit" ? "Close" : "Cancel"}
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
                          : "Save and add attachments"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

    </>
  );
}
