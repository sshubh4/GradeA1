import React, { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import AppNav from '../components/AppNav'
import WeeklyStressForecast from '../components/WeeklyStressForecast'
import InstructorTeachingSchedule from '../components/InstructorTeachingSchedule'
import DailyInsight from '../components/DailyInsight'
import { isInstructor } from '../utils/userRole'
import gearIcon from '../assets/gear.svg'
import './HomePage.css'

const getApiBase = () => {
  const host = window.location.hostname
  // UB servers (Aptitude/Cattle) use the base path
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  // Local dev uses the PHP backend on port 8000
  return 'http://localhost:8000/backend/api'
}

const toCourseSlug = (course) => {
  const codePart = (course?.code || '').replace(/[^a-zA-Z0-9]/g, '')
  const titlePart = (course?.title || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const slug = [codePart, titlePart].filter(Boolean).join('-')
  return slug || String(course?.id || '')
}

/** Integer 0–100 for bar width; null when API omitted progress (e.g. minimal overrides). */
function normalizedCourseProgress(course) {
  const v = course?.progress
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  if (!Number.isFinite(n)) return null
  return Math.min(100, Math.max(0, Math.round(n)))
}

function courseNextLabel(course) {
  const n = course?.next
  if (n == null) return '—'
  const s = String(n).trim()
  return s || '—'
}

export default function HomePage() {
  const navigate = useNavigate()
  const [courses, setCourses] = useState([])
  const [deadlines, setDeadlines] = useState([])
  const [userEmail, setUserEmail] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [deleteModalCourse, setDeleteModalCourse] = useState(null)
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('')
  const [deleteConfirmError, setDeleteConfirmError] = useState('')
  const [deleteSuccessMessage, setDeleteSuccessMessage] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [settingsSavedToast, setSettingsSavedToast] = useState(false)

  // Read flag once on mount (do not tie dismiss timer cleanup to this effect — Strict Mode would cancel it).
  useEffect(() => {
    try {
      if (sessionStorage.getItem('courseSettingsSavedToast')) {
        sessionStorage.removeItem('courseSettingsSavedToast')
        setSettingsSavedToast(true)
      }
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    if (!settingsSavedToast) return
    const id = setTimeout(() => setSettingsSavedToast(false), 2200)
    return () => clearTimeout(id)
  }, [settingsSavedToast])

  useEffect(() => {
    const base = getApiBase()
    /*
     * Aborting on unmount prevents two annoyances:
     *   1. A stale 401 response handler calling navigate('/login') after the
     *      user has already clicked through to a course page (the "click too
     *      fast and it logs you out" bug).
     *   2. setState on an unmounted HomePage.
     */
    const ac = new AbortController()
    const { signal } = ac
    const opts = { credentials: 'include', signal }
    Promise.all([
      fetch(`${base}/courses.php`, opts),
      fetch(`${base}/deadlines.php`, opts)
    ])
      .then(async ([coursesRes, deadlinesRes]) => {
        if (signal.aborted) return
        // Never auto-redirect to /login on a 401 from background fetches.
        // Sessions only end when the user clicks Logout; if they do, any
        // in-flight 401 here is harmless and we just skip rendering.
        if (coursesRes.status === 401 || deadlinesRes.status === 401) {
          return
        }
        let errorMsg = null

        // Handle courses response
        if (!coursesRes.ok) {
          const hint =
            coursesRes.status === 404
              ? ' (Backend not deployed?)'
              : coursesRes.status === 500
                ? ' (DB not set up? Run seed on server)'
                : ''
          errorMsg = `Failed to load courses (${coursesRes.status})${hint}`
        } else {
          const coursesData = await coursesRes.json()
          if (coursesData.success) {
            setCourses(coursesData.courses || [])
          }
        }

        // Handle deadlines response independently so Upcoming Deadlines still work
        if (!deadlinesRes.ok) {
          const hint =
            deadlinesRes.status === 404
              ? ' (Backend not deployed?)'
              : deadlinesRes.status === 500
                ? ' (DB not set up? Run seed on server)'
                : ''
          errorMsg = errorMsg
            ? `${errorMsg} | Failed to load deadlines (${deadlinesRes.status})${hint}`
            : `Failed to load deadlines (${deadlinesRes.status})${hint}`
        } else {
          const deadlinesData = await deadlinesRes.json()
          if (deadlinesData.success) {
            setDeadlines(deadlinesData.deadlines || [])
          }
        }

        if (errorMsg) {
          setError(errorMsg)
        }

        const meRes = await fetch(`${base}/me.php`, opts)
        if (signal.aborted) return
        if (meRes.ok) {
          const meData = await meRes.json()
          if (signal.aborted) return
          if (meData.success && meData.user) {
            setUserEmail(meData.user.email)
            setUserRole(meData.user.role || null)
          }
        }
      })
      .catch((err) => {
        /* Aborts are expected on unmount; ignore them silently. */
        if (signal.aborted || err?.name === 'AbortError') return
        setError(err.message)
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false)
      })
    return () => ac.abort()
  }, [navigate])

  const openDeleteModal = (course, e) => {
    if (e) e.stopPropagation()
    setDeleteModalCourse(course)
    setDeleteConfirmInput('')
    setDeleteConfirmError('')
  }

  const closeDeleteModal = () => {
    setDeleteModalCourse(null)
    setDeleteConfirmInput('')
    setDeleteConfirmError('')
  }

  const canSubmitDelete = deleteConfirmInput === 'CONFIRM' && !deleting

  const handleDeleteSubmit = async (e) => {
    e.preventDefault()
    if (!deleteModalCourse) return
    if (deleteConfirmInput === '') {
      setDeleteConfirmError('Please enter CONFIRM to delete.')
      return
    }
    if (deleteConfirmInput !== 'CONFIRM') {
      setDeleteConfirmError('Confirmation text must match exactly: CONFIRM')
      return
    }
    setDeleteConfirmError('')
    setDeleting(true)
    const base = getApiBase()
    try {
      const res = await fetch(`${base}/delete_course.php`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ course_id: deleteModalCourse.id })
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        setCourses((prev) => prev.filter((co) => co.id !== deleteModalCourse.id))
        setDeleteSuccessMessage(`${deleteModalCourse.title} Deleted`)
        closeDeleteModal()
        setTimeout(() => setDeleteSuccessMessage(null), 2500)
      } else {
        setDeleteConfirmError(data.message || 'Failed to delete course')
      }
    } catch {
      setDeleteConfirmError('Failed to delete course')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="homepage-root">
      <AppNav userEmail={userEmail} activePage="homepage" />

      <main className="container">
        <div className="page-inner">
          <section className="main-column">
          {!loading && !isInstructor(userRole, userEmail) && (
            <WeeklyStressForecast deadlines={deadlines} />
          )}
          {!loading && isInstructor(userRole, userEmail) && (
            <InstructorTeachingSchedule courses={courses} />
          )}

          <div className="section-header">
            <h3 className="section-title">Current Courses</h3>
            {isInstructor(userRole, userEmail) && (
              <button type="button" className="add-button" aria-label="Add course" onClick={() => navigate('/create_course')}>+</button>
            )}
          </div>
          {error && <p className="homepage-error">{error}</p>}
          {loading ? (
            <p className="homepage-loading">Loading…</p>
          ) : courses.length === 0 ? (
            <p className="homepage-empty">{isInstructor(userRole, userEmail) ? 'No current courses assigned.' : 'No courses yet.'}</p>
          ) : (
          <div className="courses">
            {courses.map((c) => {
              const progressPct = normalizedCourseProgress(c)
              return (
              <div
                className="card course-card course-card-with-actions course-card-clickable"
                key={c.id}
                tabIndex={0}
                aria-label={`Open ${c.code} course home`}
                onClick={() => navigate(`/course/${toCourseSlug(c)}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    navigate(`/course/${toCourseSlug(c)}`)
                  }
                }}
              >
                {isInstructor(userRole, userEmail) && (
                  <div className="course-instructor-actions">
                    <button
                      type="button"
                      className="course-settings-btn"
                      onClick={(e) => { e.stopPropagation(); navigate(`/course_settings?course_id=${c.id}`) }}
                      aria-label="Course settings"
                      title="Course settings"
                    >
                      <img className="course-settings-img" src={gearIcon} alt="" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="course-delete-btn"
                      onClick={(e) => openDeleteModal(c, e)}
                      aria-label="Delete course"
                      title="Delete course"
                    >
                      <svg className="course-delete-icon" viewBox="0 0 24 24" fill="none" stroke="#fb2c36" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6 v14 a 2 2 0 0 1 -2 2 H7 a 2 2 0 0 1 -2 -2 V6 M8 6 V4 a 2 2 0 0 1 2 -2 h4 a 2 2 0 0 1 2 2 v2" />
                        <line x1="10" y1="11" x2="10" y2="17" />
                        <line x1="14" y1="11" x2="14" y2="17" />
                      </svg>
                    </button>
                  </div>
                )}
                <div className="course-left">
                  <div className="course-code">{c.code}</div>
                  <div className="course-title">{c.title}</div>
                  <div className="course-next">Next class: {courseNextLabel(c)}</div>
                  <div className="course-progress">
                    <div className="progress-label">Course Progress</div>
                    <div className="progress-row">
                      <div className="progress-bar">
                        <div
                          className="progress-fill"
                          style={{ width: `${progressPct == null ? 0 : progressPct}%` }}
                        />
                      </div>
                      <div className="progress-percent">
                        {progressPct == null ? '—' : `${progressPct}%`}
                      </div>
                    </div>
                  </div>
                  {(c.grading_criteria || c.course_start_date || c.course_end_date) && (
                    <div className="course-settings-preview">
                      {c.grading_criteria && (
                        <div className="course-settings-line">
                          <span className="course-settings-label">Grading:</span> {c.grading_criteria}
                        </div>
                      )}
                      {(c.course_start_date || c.course_end_date) && (
                        <div className="course-settings-line">
                          <span className="course-settings-label">Dates:</span>{' '}
                          {c.course_start_date || '—'} to {c.course_end_date || '—'}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )})}
          </div>
          )}
        </section>

        <aside className="sidebar">
          <div className="sidebar-card">
            <h4>Upcoming Deadlines</h4>
            <p className="deadline-legend" role="note">
              <span className="deadline-legend-item">
                <span className="deadline-legend-dot green" aria-hidden="true" />
                Lighter expected stress
              </span>
              <span className="deadline-legend-item">
                <span className="deadline-legend-dot yellow" aria-hidden="true" />
                Moderate
              </span>
              <span className="deadline-legend-item">
                <span className="deadline-legend-dot red" aria-hidden="true" />
                Heavier expected stress
              </span>
            </p>
            {!loading && (
            deadlines.length === 0 ? (
              <p className="homepage-empty">No upcoming deadlines.</p>
            ) : (
            <ul className="deadlines">
              {deadlines.map((d) => {
                const isExam = String(d.event_kind ?? '').toLowerCase() === 'exam'
                const canSubmit = !isInstructor(userRole, userEmail) && !isExam
                const inner = (
                  <>
                    <span className={`dot ${d.color}`} />
                    <div className="deadline-info">
                      <div className="deadline-title">{d.title}</div>
                      <div className="deadline-course">{d.course}</div>
                      <div className="deadline-date">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="1.5"/>
                          <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        </svg>
                        <span>{d.date}</span>
                      </div>
                    </div>
                  </>
                )
                return (
                  <li key={d.id} className={`deadline-item${canSubmit ? ' deadline-item--actionable' : ''}`}>
                    {canSubmit ? (
                      <Link className="deadline-item-link" to={`/submit-deadline/${d.id}`}>
                        {inner}
                      </Link>
                    ) : (
                      inner
                    )}
                  </li>
                )
              })}
            </ul>
            )
            )}
          </div>
        </aside>

        <DailyInsight />
        </div>
      </main>

      {/* Delete course confirmation modal */}
      {deleteModalCourse && (
        <div className="delete-course-overlay" role="dialog" aria-modal="true" aria-labelledby="delete-course-title" onClick={closeDeleteModal}>
          <div className="delete-course-modal" onClick={(e) => e.stopPropagation()}>
            <div className="delete-course-modal-header">
              <h2 id="delete-course-title" className="delete-course-modal-title">Type CONFIRM to delete course</h2>
              <button type="button" className="delete-course-modal-close" onClick={closeDeleteModal} aria-label="Close">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleDeleteSubmit} className="delete-course-form">
              <input
                type="text"
                className="delete-course-input"
                value={deleteConfirmInput}
                onChange={(e) => { setDeleteConfirmInput(e.target.value); setDeleteConfirmError('') }}
                placeholder="Type CONFIRM"
                autoFocus
                aria-label="Confirmation text"
                aria-invalid={!!deleteConfirmError}
                aria-describedby={deleteConfirmError ? 'delete-confirm-error' : undefined}
              />
              {deleteConfirmError && (
                <p id="delete-confirm-error" className="delete-course-error" role="alert">{deleteConfirmError}</p>
              )}
              <div className="delete-course-actions">
                <button type="button" className="delete-course-cancel" onClick={closeDeleteModal}>Cancel</button>
                <button type="submit" className="delete-course-submit" disabled={!canSubmitDelete}>
                  {deleting ? 'Deleting…' : 'Submit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Success popup after delete */}
      {deleteSuccessMessage && (
        <div className="delete-success-popup" role="status">
          {deleteSuccessMessage}
        </div>
      )}

      {settingsSavedToast && (
        <div className="settings-saved-toast" role="status">
          Settings updated
        </div>
      )}
    </div>
  )
}
