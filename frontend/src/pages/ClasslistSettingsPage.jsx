import React, { useEffect, useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppNav from "../components/AppNav";
import "./ClasslistSettingsPage.css";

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

const INSTRUCTOR_EMAILS = ["testinstructor@example.com", "instructor@example.com"];
const isInstructor = (userRole, email) =>
  userRole === "instructor" ||
  (email && INSTRUCTOR_EMAILS.includes(email.toLowerCase()));

const toCourseSlug = (courseCode, courseTitle) => {
  const codePart = String(courseCode || "").replace(/[^a-zA-Z0-9]/g, "");
  const titlePart = String(courseTitle || "")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return [codePart, titlePart].filter(Boolean).join("-");
};

export default function ClasslistSettingsPage() {
  const { courseSlug } = useParams();
  const navigate = useNavigate();
  const normalizedSlug = String(courseSlug || "").trim();
  const validSlug = normalizedSlug.length > 0;

  const [userEmail, setUserEmail] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [course, setCourse] = useState(null);
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState(null);
  const [emailInput, setEmailInput] = useState("");
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadRoster = useCallback(async (courseId, base, opts) => {
    const res = await fetch(`${base}/course_roster.php?course_id=${courseId}`, opts);
    if (res.status === 401) {
      navigate("/login");
      return false;
    }
    if (res.status === 503) {
      const data = await res.json().catch(() => ({}));
      setPageError(
        data.message ||
          "Roster database table is missing. Run migrate_course_roster.sql.",
      );
      return false;
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setPageError(data.message || `Could not load roster (${res.status})`);
      return false;
    }
    const data = await res.json();
    if (data.success && Array.isArray(data.roster)) {
      setRoster(data.roster);
    }
    return true;
  }, [navigate]);

  useEffect(() => {
    if (!validSlug) {
      setLoading(false);
      setPageError("Invalid course link.");
      return;
    }

    const base = getApiBase();
    const opts = { credentials: "include" };
    let cancelled = false;

    (async () => {
      setLoading(true);
      setPageError(null);

      const [coursesRes, meRes] = await Promise.all([
        fetch(`${base}/courses.php`, opts),
        fetch(`${base}/me.php`, opts),
      ]);

      if (cancelled) return;

      if (coursesRes.status === 401 || meRes.status === 401) {
        navigate("/login");
        return;
      }

      if (!meRes.ok) {
        setPageError("Could not load your account.");
        setLoading(false);
        return;
      }

      const meData = await meRes.json();
      const u = meData.success && meData.user ? meData.user : null;
      if (!u) {
        setPageError("Could not load your account.");
        setLoading(false);
        return;
      }
      setUserEmail(u.email);
      setUserRole(u.role || "student");

      if (!isInstructor(u.role, u.email)) {
        setPageError("Only instructors can manage the classlist.");
        setLoading(false);
        return;
      }

      if (!coursesRes.ok) {
        setPageError(`Failed to load courses (${coursesRes.status})`);
        setLoading(false);
        return;
      }

      const coursesData = await coursesRes.json();
      const courses = coursesData?.success ? coursesData.courses || [] : [];
      const matched = courses.find(
        (c) =>
          toCourseSlug(c.code, c.title).toLowerCase() ===
          normalizedSlug.toLowerCase(),
      );

      if (!matched?.id) {
        setPageError("Course not found.");
        setLoading(false);
        return;
      }

      setCourse({
        id: matched.id,
        code: matched.code,
        title: matched.title,
      });

      await loadRoster(matched.id, base, opts);
      if (!cancelled) setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [validSlug, normalizedSlug, navigate, loadRoster]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setFormSuccess("");
    const trimmed = emailInput.trim();
    if (!trimmed) {
      setFormError("Enter a student email address.");
      return;
    }
    if (!course?.id) return;

    const base = getApiBase();
    setSubmitting(true);
    try {
      const res = await fetch(`${base}/course_roster.php`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ course_id: course.id, email: trimmed }),
      });

      if (res.status === 401) {
        navigate("/login");
        return;
      }

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFormError(data.message || `Request failed (${res.status})`);
        return;
      }

      if (data.roster) {
        setRoster(data.roster);
      } else {
        await loadRoster(course.id, base, { credentials: "include" });
      }
      setEmailInput("");
      setFormSuccess(
        data.message || `${data.student?.email || trimmed} added to the roster.`,
      );
    } catch (err) {
      setFormError(err?.message || "Network error.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!validSlug) {
    return (
      <div className="classlist-root">
        <AppNav userEmail={userEmail} activePage="homepage" />
        <p className="classlist-page-error">Invalid course link.</p>
      </div>
    );
  }

  return (
    <div className="classlist-root">
      <AppNav
        userEmail={userEmail}
        activePage="homepage"
        brandMobileLabel={course?.code || "Classlist"}
      />

      <section className="classlist-hero" aria-labelledby="classlist-title">
        <div className="classlist-hero-inner">
          <button
            type="button"
            className="classlist-back"
            onClick={() =>
              navigate(
                course
                  ? `/course/${normalizedSlug}`
                  : "/homepage",
              )
            }
          >
            ← Back to course
          </button>
          <h1 id="classlist-title" className="classlist-hero-title">
            Classlist settings
          </h1>
          {course && (
            <p className="classlist-hero-sub">
              {course.code}: {course.title}
            </p>
          )}
          <p className="classlist-hero-desc">
            Add students by the email they use to sign in. They appear in the
            roster below as soon as they are added.
          </p>
        </div>
      </section>

      <div className="classlist-body">
        <div className="classlist-container">
          {loading && <p className="classlist-muted">Loading…</p>}

          {!loading && pageError && (
            <div className="classlist-card classlist-card-error" role="alert">
              <p className="classlist-card-title">Something went wrong</p>
              <p>{pageError}</p>
              <button
                type="button"
                className="classlist-link-btn"
                onClick={() => navigate("/homepage")}
              >
                Back to dashboard
              </button>
            </div>
          )}

          {!loading && !pageError && course && (
            <>
              <div className="classlist-card">
                <h2 className="classlist-card-heading">Add student</h2>
                <form className="classlist-form" onSubmit={handleSubmit}>
                  <label className="classlist-label" htmlFor="student-email">
                    Student email
                  </label>
                  <div className="classlist-form-row">
                    <input
                      id="student-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      className="classlist-input"
                      placeholder="student@example.com"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      disabled={submitting}
                    />
                    <button
                      type="submit"
                      className="classlist-submit"
                      disabled={submitting}
                    >
                      {submitting ? "Adding…" : "Add to roster"}
                    </button>
                  </div>
                  {formError && (
                    <p className="classlist-form-error" role="alert">
                      {formError}
                    </p>
                  )}
                  {formSuccess && (
                    <p className="classlist-form-success" role="status">
                      {formSuccess}
                    </p>
                  )}
                </form>
              </div>

              <div className="classlist-card">
                <div className="classlist-roster-header">
                  <h2 className="classlist-card-heading">Active roster</h2>
                  <span className="classlist-count">
                    {roster.length}{" "}
                    {roster.length === 1 ? "student" : "students"}
                  </span>
                </div>
                {roster.length === 0 ? (
                  <p className="classlist-muted">
                    No students yet. Add one using the form above.
                  </p>
                ) : (
                  <div className="classlist-table-wrap">
                    <table className="classlist-table">
                      <thead>
                        <tr>
                          <th scope="col">Name</th>
                          <th scope="col">Email</th>
                          <th scope="col">Added</th>
                        </tr>
                      </thead>
                      <tbody>
                        {roster.map((row) => (
                          <tr key={row.student_user_id}>
                            <td>{row.username || "—"}</td>
                            <td>{row.email}</td>
                            <td className="classlist-cell-muted">
                              {row.added_at
                                ? new Date(row.added_at).toLocaleString()
                                : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
