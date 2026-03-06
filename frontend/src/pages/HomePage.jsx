import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import AppNav from '../components/AppNav'
import './HomePage.css'
import insightImage from '../assets/image.png'

const getApiBase = () => {
  const host = window.location.hostname
  // UB production host uses the Aptitude base path
  if (host.includes('aptitude.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  // Any other host (localhost, 127.0.0.1, or a LAN IP) should use the local PHP backend
  return 'http://localhost:8000/backend/api'
}

// Fallback: emails that can create courses (for users without role column)
const INSTRUCTOR_EMAILS = ['testinstructor@example.com', 'instructor@example.com']

const isInstructor = (userRole, email) =>
  userRole === 'instructor' || (email && INSTRUCTOR_EMAILS.includes(email.toLowerCase()))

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

  useEffect(() => {
    const base = getApiBase()
    const opts = { credentials: 'include' }
    Promise.all([
      fetch(`${base}/courses.php`, opts),
      fetch(`${base}/deadlines.php`, opts)
    ])
      .then(async ([coursesRes, deadlinesRes]) => {
        // 401 = not logged in: redirect to login
        if (coursesRes.status === 401 || deadlinesRes.status === 401) {
          navigate('/login')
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
        if (meRes.ok) {
          const meData = await meRes.json()
          if (meData.success && meData.user) {
            setUserEmail(meData.user.email)
            setUserRole(meData.user.role || null)
          }
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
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
          <button type="button" className="card stress-forecast clickable-tile">
            <h2>Weekly Stress Forecast</h2>
            <div className="week-markers">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} className="marker">
                  <div className="dot" />
                  <div className="label">{d}</div>
                </div>
              ))}
            </div>
            <div className="load-row">
              <div className="load-label">Load:</div>
              <div className="load-bar-wrapper">
                <div className="load-bar">
                  <div className="load-fill" />
                </div>
                <div className="load-labels">
                  <span className="load-low">Low</span>
                  <span className="load-high">High</span>
                </div>
              </div>
            </div>
          </button>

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
            <p className="homepage-empty">{isInstructor(userRole, userEmail) ? 'No courses yet. Use + to add.' : 'No courses yet.'}</p>
          ) : (
          <div className="courses">
            {courses.map((c) => (
              <div className="card course-card course-card-with-actions" key={c.id}>
                {isInstructor(userRole, userEmail) && (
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
                )}
                <div className="course-left">
                  <div className="course-code">{c.code}</div>
                  <div className="course-title">{c.title}</div>
                  <div className="course-next">Next class: {c.next}</div>
                  {/* Course progress bar - temporarily commented out
                  <div className="course-progress">
                    <div className="progress-label">Course Progress</div>
                    <div className="progress-row">
                      <div className="progress-bar">
                        <div className="progress-fill" style={{ width: `${c.progress}%` }} />
                      </div>
                      <div className="progress-percent">{c.progress}%</div>
                    </div>
                  </div>
                  */}
                </div>
                {/* View button - temporarily commented out
                <div className="course-action">
                  <button
                    type="button"
                    className="view-btn"
                    onClick={(e) => { e.stopPropagation(); navigate('/my-performance'); }}
                    aria-label={`View ${c.title}`}
                  >
                    <span>View</span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                      <path d="M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M13 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
                */}
              </div>
            ))}
          </div>
          )}
        </section>

        <aside className="sidebar">
          <div className="sidebar-card">
            <h4>Upcoming Deadlines</h4>
            {!loading && (
            deadlines.length === 0 ? (
              <p className="homepage-empty">No upcoming deadlines.</p>
            ) : (
            <ul className="deadlines">
              {deadlines.map((d) => (
                <li key={d.id} className="deadline-item">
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
                </li>
              ))}
            </ul>
            )
            )}
          </div>
        </aside>

        <div className="card insight insight-card">
            <h4 className="insight-title">
              <img src={insightImage} alt="Daily Insight" className="insight-icon" />
              Daily Insight
            </h4>
            <blockquote>
              "Balance is not something you find, it's something you create. Take time today to focus on what truly matters."
            </blockquote>
            <div className="insight-date">Thursday, February 5, 2026</div>
          </div>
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
    </div>
  )
}
