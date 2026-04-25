import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppNav from "../components/AppNav";
import { isInstructor } from "../utils/userRole";
import "./InstructorAssignmentSubmissionsPage.css";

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

const toCourseSlug = (courseCode, courseTitle) => {
  const codePart = String(courseCode || "").replace(/[^a-zA-Z0-9]/g, "");
  const titlePart = String(courseTitle || "")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return [codePart, titlePart].filter(Boolean).join("-");
};

function formatWhen(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}

export default function InstructorAssignmentSubmissionsPage() {
  const { courseSlug, deadlineId } = useParams();
  const navigate = useNavigate();

  const normalizedSlug = String(courseSlug || "").trim();
  const validSlug = normalizedSlug.length > 0;
  const deadlineIdNum = Number(deadlineId);
  const validDeadline = Number.isFinite(deadlineIdNum) && deadlineIdNum > 0;

  const [userEmail, setUserEmail] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [course, setCourse] = useState(null);
  const [deadline, setDeadline] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const instructorView = useMemo(
    () => isInstructor(userRole, userEmail),
    [userRole, userEmail],
  );

  const load = useCallback(async () => {
    if (!validSlug || !validDeadline) return;
    const base = getApiBase();
    const opts = { credentials: "include", cache: "no-store" };

    setLoading(true);
    setError(null);
    setRows([]);
    setDeadline(null);

    const [meRes, coursesRes] = await Promise.all([
      fetch(`${base}/me.php`, opts),
      fetch(`${base}/courses.php`, opts),
    ]);

    if (meRes.status === 401 || coursesRes.status === 401) {
      setError("You are no longer signed in. Please sign in again.");
      setLoading(false);
      return;
    }

    if (!meRes.ok) {
      setError("Could not load your account.");
      setLoading(false);
      return;
    }
    const meData = await meRes.json().catch(() => ({}));
    const u = meData?.success ? meData.user : null;
    if (!u?.email) {
      setError("Could not load your account.");
      setLoading(false);
      return;
    }
    setUserEmail(u.email);
    setUserRole(u.role || "student");
    if (!isInstructor(u.role, u.email)) {
      setError("Only instructors can view submissions.");
      setLoading(false);
      return;
    }

    if (!coursesRes.ok) {
      setError(`Failed to load courses (${coursesRes.status})`);
      setLoading(false);
      return;
    }
    const coursesData = await coursesRes.json().catch(() => ({}));
    const courses = coursesData?.success ? coursesData.courses || [] : [];
    const matched = courses.find(
      (c) =>
        toCourseSlug(c.code, c.title).toLowerCase() ===
        normalizedSlug.toLowerCase(),
    );
    if (!matched?.id) {
      setError("Course not found.");
      setLoading(false);
      return;
    }
    setCourse({ id: Number(matched.id), code: matched.code, title: matched.title });

    const subRes = await fetch(
      `${base}/instructor_submissions.php?course_id=${encodeURIComponent(
        matched.id,
      )}&deadline_id=${encodeURIComponent(deadlineIdNum)}`,
      opts,
    );
    if (subRes.status === 401) {
      setError("You are no longer signed in. Please sign in again.");
      setLoading(false);
      return;
    }
    const subData = await subRes.json().catch(() => ({}));
    if (!subRes.ok || !subData?.success) {
      setError(subData.message || `Could not load submissions (${subRes.status})`);
      setLoading(false);
      return;
    }
    setDeadline(subData.deadline || null);
    setRows(Array.isArray(subData.students) ? subData.students : []);
    setLoading(false);
  }, [deadlineIdNum, navigate, normalizedSlug, validDeadline, validSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!validSlug || !validDeadline) {
    return (
      <div className="ins-sub-root">
        <AppNav userEmail={userEmail} activePage="homepage" />
        <main className="ins-sub-container">
          <p className="ins-sub-error">Invalid link.</p>
        </main>
      </div>
    );
  }

  return (
    <div className="ins-sub-root">
      <AppNav userEmail={userEmail} activePage="homepage" brandMobileLabel={course?.code || "Submissions"} />
      <main className="ins-sub-container">
        <button
          type="button"
          className="ins-sub-back"
          onClick={() => navigate(`/course/${normalizedSlug}`)}
        >
          ← Back to course
        </button>

        <header className="ins-sub-header">
          <h1 className="ins-sub-title">Assignment submissions</h1>
          {deadline?.title && (
            <p className="ins-sub-subtitle">
              <strong>{deadline.title}</strong>
            </p>
          )}
        </header>

        {loading && <p className="ins-sub-muted">Loading…</p>}
        {!loading && error && (
          <div className="ins-sub-banner" role="alert">
            {error}
          </div>
        )}

        {!loading && !error && instructorView && (
          <section
            className="ins-sub-card"
            aria-label="Submissions list"
          >
            {rows.length === 0 ? (
              <p className="ins-sub-muted" role="status">
                No submissions are available yet.
              </p>
            ) : (
              <div className="ins-sub-table-wrap">
                <table className="ins-sub-table">
                  <thead>
                    <tr>
                      <th scope="col">Student</th>
                      <th scope="col">Submitted</th>
                      <th scope="col">Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const sid = Number(r.student_user_id);
                      const hasSubmission = Boolean(r.submitted_at);
                      const grade =
                        r.grade === null || r.grade === undefined ? null : Number(r.grade);
                      const maxGrade =
                        r.max_grade === null || r.max_grade === undefined ? 100 : Number(r.max_grade);
                      let pct = "";
                      if (grade !== null && maxGrade > 0) {
                        pct = `${Math.round((grade / maxGrade) * 100)}%`;
                      }
                      return (
                        <tr
                          key={sid}
                          className="ins-sub-row"
                          tabIndex={0}
                          role="button"
                          onClick={() =>
                            navigate(
                              `/course/${normalizedSlug}/assignment/${deadlineIdNum}/submission/${sid}`,
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              navigate(
                                `/course/${normalizedSlug}/assignment/${deadlineIdNum}/submission/${sid}`,
                              );
                            }
                          }}
                        >
                          <td>
                            <div className="ins-sub-student-name">{r.username || "—"}</div>
                            <div className="ins-sub-student-email">{r.email || "—"}</div>
                          </td>
                          <td>
                            <div className={hasSubmission ? "ins-sub-submitted" : "ins-sub-muted"}>
                              {hasSubmission ? formatWhen(r.submitted_at) : "Not submitted"}
                            </div>
                            {r.original_filename ? (
                              <div className="ins-sub-file">{r.original_filename}</div>
                            ) : null}
                          </td>
                          <td>
                            {grade === null ? (
                              <span className="ins-sub-muted">—</span>
                            ) : (
                              <span className="ins-sub-grade-pill">{grade} / {maxGrade} ({pct})</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

