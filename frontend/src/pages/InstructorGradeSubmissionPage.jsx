import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppNav from "../components/AppNav";
import { isInstructor } from "../utils/userRole";
import "./InstructorGradeSubmissionPage.css";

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

export default function InstructorGradeSubmissionPage() {
  const { courseSlug, deadlineId, studentUserId } = useParams();
  const navigate = useNavigate();

  const normalizedSlug = String(courseSlug || "").trim();
  const validSlug = normalizedSlug.length > 0;
  const deadlineIdNum = Number(deadlineId);
  const studentIdNum = Number(studentUserId);
  const validIds =
    Number.isFinite(deadlineIdNum) &&
    deadlineIdNum > 0 &&
    Number.isFinite(studentIdNum) &&
    studentIdNum > 0;

  const [userEmail, setUserEmail] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [student, setStudent] = useState(null);
  const [deadline, setDeadline] = useState(null);
  const [submission, setSubmission] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [downloadUrl, setDownloadUrl] = useState(null);

  const [gradeDraft, setGradeDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState(null);

  const instructorView = useMemo(
    () => isInstructor(userRole, userEmail),
    [userRole, userEmail],
  );

  const load = useCallback(async () => {
    if (!validSlug || !validIds) return;
    const base = getApiBase();
    const opts = { credentials: "include", cache: "no-store" };

    setLoading(true);
    setError(null);
    setSaveMsg(null);

    const [meRes, coursesRes] = await Promise.all([
      fetch(`${base}/me.php`, opts),
      fetch(`${base}/courses.php`, opts),
    ]);

    if (meRes.status === 401 || coursesRes.status === 401) {
      navigate("/login");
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
      setError("Only instructors can grade submissions.");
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

    const res = await fetch(
      `${base}/instructor_submission.php?course_id=${encodeURIComponent(
        matched.id,
      )}&deadline_id=${encodeURIComponent(
        deadlineIdNum,
      )}&student_user_id=${encodeURIComponent(studentIdNum)}`,
      opts,
    );
    if (res.status === 401) {
      navigate("/login");
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      setError(data.message || `Could not load submission (${res.status})`);
      setLoading(false);
      return;
    }

    setStudent(data.student || null);
    setDeadline(data.deadline || null);
    setSubmission(data.submission || null);
    setPreviewUrl(typeof data.preview_url === "string" ? data.preview_url : null);
    setDownloadUrl(typeof data.download_url === "string" ? data.download_url : null);
    setGradeDraft(
      data.grade === null || data.grade === undefined ? "" : String(data.grade),
    );
    setLoading(false);
  }, [
    deadlineIdNum,
    navigate,
    normalizedSlug,
    studentIdNum,
    validIds,
    validSlug,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveGrade = useCallback(async () => {
    if (!course?.id || saving) return;
    const trimmed = String(gradeDraft ?? "").trim();
    const gradeVal = trimmed === "" ? null : Number(trimmed);
    if (
      gradeVal !== null &&
      (Number.isNaN(gradeVal) || gradeVal < 0 || gradeVal > 100)
    ) {
      setSaveMsg("Grade must be 0–100 (or blank to clear).");
      return;
    }

    setSaving(true);
    setSaveMsg(null);
    try {
      const base = getApiBase();
      const res = await fetch(`${base}/instructor_grades.php`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          course_id: course.id,
          deadline_id: deadlineIdNum,
          student_user_id: studentIdNum,
          grade: gradeVal,
        }),
      });
      if (res.status === 401) {
        navigate("/login");
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setSaveMsg(data.message || `Save failed (${res.status})`);
        return;
      }
      setSaveMsg("Saved.");
      setGradeDraft(data.grade === null ? "" : String(data.grade));
    } catch (e) {
      setSaveMsg(e?.message || "Save failed.");
    } finally {
      setSaving(false);
    }
  }, [course?.id, deadlineIdNum, gradeDraft, navigate, saving, studentIdNum]);

  if (!validSlug || !validIds) {
    return (
      <div className="igr-root">
        <AppNav userEmail={userEmail} activePage="homepage" />
        <main className="igr-container">
          <p className="igr-error">Invalid link.</p>
        </main>
      </div>
    );
  }

  return (
    <div className="igr-root">
      <AppNav userEmail={userEmail} activePage="homepage" brandMobileLabel={course?.code || "Grading"} />
      <main className="igr-container">
        <button
          type="button"
          className="igr-back"
          onClick={() =>
            navigate(`/course/${normalizedSlug}/assignment/${deadlineIdNum}`)
          }
        >
          ← Back to submissions
        </button>

        <header className="igr-header">
          <h1 className="igr-title">Grade submission</h1>
          {deadline?.title && <p className="igr-subtitle">{deadline.title}</p>}
        </header>

        {loading && <p className="igr-muted">Loading…</p>}
        {!loading && error && (
          <div className="igr-banner" role="alert">
            {error}
          </div>
        )}

        {!loading && !error && instructorView && (
          <div className="igr-grid" data-testid="submission-details-container">
            <section className="igr-card igr-card--meta" aria-label="Selected submission">
              <h2 className="igr-card-title">Student</h2>
              <div className="igr-student">
                <div className="igr-student-name">{student?.username || "—"}</div>
                <div className="igr-student-email">{student?.email || "—"}</div>
              </div>

              <h2 className="igr-card-title igr-card-title--spaced">Submission</h2>
              {submission ? (
                <>
                  <div className="igr-sub-row">
                    <span className="igr-sub-label">Submitted</span>
                    <span className="igr-sub-val">{formatWhen(submission.submitted_at)}</span>
                  </div>
                  <div className="igr-sub-row">
                    <span className="igr-sub-label">File</span>
                    <span className="igr-sub-val">{submission.original_filename || "—"}</span>
                  </div>
                  {submission.comment ? (
                    <div className="igr-sub-comment">
                      <div className="igr-sub-label">Student note</div>
                      <div className="igr-sub-comment-text">{submission.comment}</div>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="igr-muted" role="status">
                  No submission is available for this student yet.
                </p>
              )}

              <div className="igr-actions">
                {downloadUrl && (
                  <a className="igr-download" href={downloadUrl}>
                    Download
                  </a>
                )}
              </div>

              <h2 className="igr-card-title igr-card-title--spaced">Grade</h2>
              <div className="igr-grade-row">
                <input
                  type="number"
                  min="0"
                  max="100"
                  inputMode="numeric"
                  className="igr-grade-input"
                  value={gradeDraft}
                  onChange={(e) => setGradeDraft(e.target.value)}
                  placeholder="—"
                  aria-label="Grade input"
                />
                <button
                  type="button"
                  className="igr-save"
                  disabled={saving}
                  onClick={saveGrade}
                >
                  {saving ? "Saving…" : "Save Grade"}
                </button>
              </div>
              {saveMsg && (
                <div
                  className={saveMsg === "Saved." ? "igr-save-ok" : "igr-save-err"}
                  role={saveMsg === "Saved." ? "status" : "alert"}
                >
                  {saveMsg}
                </div>
              )}
            </section>

            <section
              className="igr-card igr-card--preview"
              aria-label="PDF preview"
            >
              <h2 className="igr-card-title">Preview</h2>
              {previewUrl ? (
                <div className="igr-preview-frame-wrap" data-testid="pdf-preview-area">
                  <iframe
                    className="igr-preview-frame"
                    src={previewUrl}
                    title="Submission PDF preview"
                  />
                </div>
              ) : (
                <p className="igr-muted" role="status">
                  No PDF preview available.
                </p>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

