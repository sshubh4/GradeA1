import React, { useMemo } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { isInstructor } from "../utils/userRole";
import "./CourseSubNav.css";

/** Third path segment after /course/:slug/… */
function tabFromPathname(pathname) {
  const parts = pathname.replace(/\/+$/, "").split("/").filter(Boolean);
  if (parts[0] !== "course" || parts.length < 3) return "assignments";
  const leaf = parts[2];
  if (leaf === "forum") return "forum";
  if (leaf === "grades") return "grades";
  if (leaf === "classlist") return "classlist";
  return "assignments";
}

/**
 * Course-area navigation as tabs (assignments, optional schedule upload, forum, grades/classlist).
 * Syllabus upload/download stays in the hero only.
 * Assignments / schedule use Link. Forum and classlist use buttons + navigate (same as prior behavior).
 */
export default function CourseSubNav({
  userRole,
  userEmail,
  showMeetingScheduleTab,
  courseHomePanel = "assignments",
}) {
  const { courseSlug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const slug = String(courseSlug || "").trim();
  const base = slug ? `/course/${slug}` : "/course";
  const instructorView = isInstructor(userRole, userEmail);

  const active = useMemo(
    () => tabFromPathname(location.pathname),
    [location.pathname],
  );

  const assignmentsTabActive =
    active === "assignments" &&
    (!instructorView ||
      !showMeetingScheduleTab ||
      courseHomePanel === "assignments");

  const scheduleTabActive =
    active === "assignments" &&
    instructorView &&
    showMeetingScheduleTab &&
    courseHomePanel === "schedule";

  if (!slug) {
    return null;
  }

  return (
    <div className="course-subnav-shell">
      <nav className="course-home-subnav" aria-label="Course sections">
        <Link
          className={`course-home-subnav-btn${assignmentsTabActive ? " course-home-subnav-btn--active" : ""}`}
          to={base}
          aria-current={assignmentsTabActive ? "page" : undefined}
        >
          Assignments &amp; exams
        </Link>
        {instructorView && showMeetingScheduleTab && (
          <Link
            className={`course-home-subnav-btn${scheduleTabActive ? " course-home-subnav-btn--active" : ""}`}
            to={{ pathname: base, search: "?view=schedule" }}
            aria-current={scheduleTabActive ? "page" : undefined}
          >
            Course meeting schedule upload
          </Link>
        )}
        <button
          type="button"
          className={`course-home-subnav-btn${active === "forum" ? " course-home-subnav-btn--active" : ""}`}
          onClick={() => navigate(`${base}/forum`)}
          aria-current={active === "forum" ? "page" : undefined}
        >
          Open Forum
        </button>
        {instructorView ? (
          <button
            type="button"
            className={`course-home-subnav-btn${active === "classlist" ? " course-home-subnav-btn--active" : ""}`}
            onClick={() => navigate(`${base}/classlist`)}
            aria-current={active === "classlist" ? "page" : undefined}
          >
            Classlist
          </button>
        ) : (
          <Link
            className={`course-home-subnav-btn${active === "grades" ? " course-home-subnav-btn--active" : ""}`}
            to={`${base}/grades`}
            aria-current={active === "grades" ? "page" : undefined}
          >
            View Grades
          </Link>
        )}
      </nav>
    </div>
  );
}
