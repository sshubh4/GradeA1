import React, { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, Link } from 'react-router-dom'
import './CreateCourse.css'

const DRAFT_STORAGE_KEY = 'create_course_draft'

const DEPARTMENTS = [
  'Computer Science',
  'Mathematics',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Psychology',
  'Biology',
  'Chemistry',
  'Physics',
  'Other'
]

const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const MINUTES = ['00', '15', '30', '45']
const PERIODS = ['AM', 'PM']

const formatTime12 = (hour, minute, period) => `${hour}:${minute} ${period}`

// Validation: Course Code - alphanumeric only (Test 5)
const isValidCourseCode = (val) => /^[A-Za-z0-9]*$/.test(val)
const getCourseCodeError = (val) =>
  val && !isValidCourseCode(val)
    ? 'Course Code contains invalid characters. Only alphanumeric characters allowed.'
    : null

// Validation: Course Name - no HTML/special chars (Test 7)
const hasHtmlOrSpecialChars = (val) => /[<>]/.test(val) || /<script/i.test(val) || !/^[A-Za-z0-9\s\-'.,]*$/.test(val)
const getCourseNameError = (val) =>
  val && hasHtmlOrSpecialChars(val)
    ? 'Special characters not allowed'
    : null

// Validation: Description - no HTML (Test 7)
const hasHtmlInDescription = (val) => /[<>]/.test(val) || /<script/i.test(val)
const getDescriptionError = (val) =>
  val && hasHtmlInDescription(val)
    ? 'Special characters not allowed'
    : null

const getApiBase = () =>
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000/backend/api'
    : '/CSE442/2026-Spring/cse-442b/backend/api'

export default function CreateCourse() {
  const navigate = useNavigate()
  const [courseName, setCourseName] = useState('')
  const [courseCode, setCourseCode] = useState('')
  const [department, setDepartment] = useState('')
  const [description, setDescription] = useState('')
  const [descLength, setDescLength] = useState(0)
  const [scheduleDays, setScheduleDays] = useState([])
  const [scheduleStartHour, setScheduleStartHour] = useState(10)
  const [scheduleStartMinute, setScheduleStartMinute] = useState('00')
  const [scheduleStartPeriod, setScheduleStartPeriod] = useState('AM')
  const [scheduleEndHour, setScheduleEndHour] = useState(11)
  const [scheduleEndMinute, setScheduleEndMinute] = useState('00')
  const [scheduleEndPeriod, setScheduleEndPeriod] = useState('AM')
  const [submitError, setSubmitError] = useState(null)
  const [courseNameError, setCourseNameError] = useState(null)
  const [courseCodeError, setCourseCodeError] = useState(null)
  const [descriptionError, setDescriptionError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [draftSavedMessage, setDraftSavedMessage] = useState(null)
  const [showCourseCreatedPopup, setShowCourseCreatedPopup] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [userEmail, setUserEmail] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const submitActionRef = useRef('continue')

  useEffect(() => {
    let navigated = false
    const base = getApiBase()
    fetch(`${base}/me.php`, { credentials: 'include' })
      .then((res) => {
        if (res.status === 401) {
          navigated = true
          navigate('/login')
          return null
        }
        return res.ok ? res.json() : null
      })
      .then((data) => {
        if (data?.success && data?.user?.email) setUserEmail(data.user.email)
      })
      .catch(() => {
        navigated = true
        navigate('/login')
      })
      .finally(() => {
        if (!navigated) setAuthChecked(true)
      })
  }, [navigate])

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY)
      if (saved) {
        const draft = JSON.parse(saved)
        if (draft.courseName !== undefined) setCourseName(draft.courseName)
        if (draft.courseCode !== undefined) setCourseCode(draft.courseCode)
        if (draft.department !== undefined) setDepartment(draft.department)
        if (draft.description !== undefined) {
          setDescription(draft.description)
          setDescLength(draft.description.length)
        }
        if (Array.isArray(draft.scheduleDays)) setScheduleDays(draft.scheduleDays)
        if (draft.scheduleStartHour !== undefined) setScheduleStartHour(draft.scheduleStartHour)
        if (draft.scheduleStartMinute !== undefined) setScheduleStartMinute(draft.scheduleStartMinute)
        if (draft.scheduleStartPeriod !== undefined) setScheduleStartPeriod(draft.scheduleStartPeriod)
        if (draft.scheduleEndHour !== undefined) setScheduleEndHour(draft.scheduleEndHour)
        if (draft.scheduleEndMinute !== undefined) setScheduleEndMinute(draft.scheduleEndMinute)
        if (draft.scheduleEndPeriod !== undefined) setScheduleEndPeriod(draft.scheduleEndPeriod)
      }
    } catch (_) {}
  }, [])

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [menuOpen])

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 900) setMenuOpen(false)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const toggleScheduleDay = (day) => {
    setScheduleDays((prev) => {
      const next = prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
      return next.sort((a, b) => DAYS_OF_WEEK.indexOf(a) - DAYS_OF_WEEK.indexOf(b))
    })
  }
  const handleLogout = () => {
    setMenuOpen(false)
    const base = getApiBase()
    const logoutUrl = base.replace(/\/api\/?$/, '') + '/logout_redirect.php'
    window.location.href = logoutUrl
  }

  const closeMenu = () => setMenuOpen(false)

  const handleDescriptionChange = (e) => {
    const val = e.target.value
    setDescription(val)
    setDescLength(val.length)
    if (descriptionError) setDescriptionError(getDescriptionError(val) || null)
  }

  const handleCourseCodePaste = (e) => {
    e.preventDefault()
    const plain = (e.clipboardData || window.clipboardData).getData('text/plain')
    const start = e.target.selectionStart
    const end = e.target.selectionEnd
    const next = courseCode.slice(0, start) + plain + courseCode.slice(end)
    setCourseCode(next)
  }

  const handleCancel = () => {
    navigate('/homepage')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const form = e.target
    if (submitActionRef.current === 'draft') {
      saveDraft()
      setDraftSavedMessage('Draft saved successfully')
      setTimeout(() => navigate('/homepage'), 1500)
      return
    }
    if (!form.checkValidity()) {
      form.reportValidity()
      return
    }
    // Validate Course Name (Test 7 - no HTML/special chars)
    const nameErr = getCourseNameError(courseName)
    setCourseNameError(nameErr)
    // Validate Course Code (Test 5 - alphanumeric only)
    const codeErr = getCourseCodeError(courseCode)
    setCourseCodeError(codeErr)
    // Validate Description (Test 7 - no HTML)
    const descErr = getDescriptionError(description)
    setDescriptionError(descErr)
    if (nameErr || codeErr || descErr) {
      setSubmitError(null)
      return
    }
    if (scheduleDays.length === 0) {
      setSubmitError('Please select at least one day for the weekly class schedule.')
      return
    }
    setSubmitError(null)
    setIsSubmitting(true)
    const base = getApiBase()
    const scheduleStart = formatTime12(scheduleStartHour, scheduleStartMinute, scheduleStartPeriod)
    const scheduleEnd = formatTime12(scheduleEndHour, scheduleEndMinute, scheduleEndPeriod)
    try {
      const res = await fetch(`${base}/create_course.php`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          course_name: courseName,
          course_code: courseCode,
          department,
          course_description: description,
          schedule_days: scheduleDays,
          schedule_start: scheduleStart,
          schedule_end: scheduleEnd
        })
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setSubmitError(data.message || `Failed to create course (${res.status})`)
        setIsSubmitting(false)
        return
      }
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY)
      } catch (_) {}
      setIsSubmitting(false)
      setShowCourseCreatedPopup(true)
      setTimeout(() => {
        setShowCourseCreatedPopup(false)
        navigate('/homepage')
      }, 1500)
    } catch (err) {
      setSubmitError(err.message || 'Network error')
      setIsSubmitting(false)
    }
  }

  const saveDraft = () => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
        courseName,
        courseCode,
        department,
        description,
        scheduleDays,
        scheduleStartHour,
        scheduleStartMinute,
        scheduleStartPeriod,
        scheduleEndHour,
        scheduleEndMinute,
        scheduleEndPeriod
      }))
    } catch (_) {}
  }

  const handleSaveDraftClick = () => {
    submitActionRef.current = 'draft'
  }

  const handleWellnessHubClick = (e) => {
    e.preventDefault()
    saveDraft()
    navigate('/homepage')
  }

  const handleContinueClick = () => {
    submitActionRef.current = 'continue'
  }

  if (!authChecked) {
    return (
      <div className="create-course-root">
        <p className="create-course-loading" style={{ padding: '2rem', textAlign: 'center' }}>Loading…</p>
      </div>
    )
  }

  return (
    <div className="create-course-root">
      <header className="topbar create-course-topbar">
        <button
          type="button"
          className="hamburger-btn"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
          </svg>
        </button>
        <div className="topbar-left create-course-topbar-left">
          <Link to="/homepage" className="brand create-course-brand create-course-brand-desktop create-course-brand-link" onClick={handleWellnessHubClick}>Wellness Hub</Link>
          <span className="brand create-course-brand create-course-brand-mobile">Create New Course</span>
          <nav className="navlinks create-course-navlinks">
            <button type="button" className="nav-btn create-course-nav-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M3 3v18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M7 12l4-4 4 4 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              My Performance
            </button>
            <button type="button" className="nav-btn create-course-nav-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2"/>
                <path d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              Settings
            </button>
            <a
              href="https://piazza.com"
              className="nav-btn create-course-nav-link"
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2"/>
                <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              Piazza
            </a>
            <button type="button" className="nav-btn create-course-nav-btn" onClick={() => navigate('/schedule_upload')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2"/>
                <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              Schedule Upload
            </button>
          </nav>
        </div>
        <button type="button" className="logout-btn desktop-logout" onClick={handleLogout}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M16 17l5-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Logout
        </button>
        <button type="button" className="mobile-logout-btn" onClick={handleLogout} aria-label="Logout">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
            <path d="M16 17l5-5-5-5"/>
            <path d="M21 12H9"/>
          </svg>
        </button>
      </header>

      {createPortal(
        <>
          {menuOpen && (
            <div className="menu-overlay" onClick={closeMenu} aria-hidden="true" />
          )}
          <aside className={`hamburger-menu ${menuOpen ? 'open' : ''}`}>
            <div className="menu-header">
              <div className="menu-header-top">
                <button type="button" className="menu-brand menu-brand-link" onClick={() => { closeMenu(); saveDraft(); navigate('/homepage'); }}>Wellness Hub</button>
                <button className="menu-close" onClick={closeMenu} aria-label="Close menu">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6L6 18M6 6l12 12"/>
                  </svg>
                </button>
              </div>
              {userEmail && (
                <span className="menu-user-email-text">{userEmail}</span>
              )}
            </div>
            <nav className="menu-nav">
              <button type="button" className="menu-nav-btn">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M3 3v18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M7 12l4-4 4 4 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                My Performance
              </button>
              <button type="button" className="menu-nav-btn">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2"/>
                  <path d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                Settings
              </button>
              <button type="button" className="menu-nav-btn" onClick={() => window.open('https://piazza.com', '_blank', 'noopener,noreferrer')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2"/>
                  <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                Piazza
              </button>
              <button type="button" className="menu-nav-btn" onClick={() => { closeMenu(); navigate('/schedule_upload'); }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2"/>
                  <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                Schedule Upload
              </button>
            </nav>
            <div className="menu-divider" />
            <button type="button" className="menu-logout" onClick={handleLogout}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                <path d="M16 17l5-5-5-5"/>
                <path d="M21 12H9"/>
              </svg>
              Logout
            </button>
          </aside>
        </>,
        document.body
      )}

      {showCourseCreatedPopup && (
        <div className="create-course-success-popup" role="alert">
          Course created
        </div>
      )}

      <main className="create-course-main">
        <div className="create-course-page-header">
          <h1 className="create-course-title">Create New Course</h1>
          <button type="button" className="create-course-save-draft-header" onClick={() => { submitActionRef.current = 'draft'; document.querySelector('.create-course-form')?.requestSubmit(); }}>
            + Save Draft
          </button>
        </div>

        <div className="create-course-mobile-section-header">
          <h2 className="create-course-mobile-section-title">Course Creation</h2>
          <button type="button" className="create-course-save-draft-header create-course-mobile-save-draft">
            + Save Draft
          </button>
        </div>

        <div className="create-course-layout">
          <div className="create-course-form-wrap">
            <section className="create-course-form-section">
              <h3 className="create-course-form-section-title">Course Information</h3>
              <p className="create-course-form-section-desc">
                Enter the details about your course. This information will be visible to students and administrators.
              </p>

              <form
                method="POST"
                onSubmit={handleSubmit}
                className="create-course-form"
                noValidate
              >
                <div className="create-course-field-row">
                  <div className="create-course-field">
                    <label htmlFor="course-name" className="create-course-label">
                      Course Name <span className="create-course-required">*</span>
                    </label>
                    {courseNameError && (
                      <p className="create-course-field-error" role="alert">{courseNameError}</p>
                    )}
                    <input
                      id="course-name"
                      type="text"
                      name="course_name"
                      className={`create-course-input ${courseNameError ? 'create-course-input-error' : ''}`}
                      placeholder="e.g., Introduction to Computer Science"
                      value={courseName}
                      onChange={(e) => { setCourseName(e.target.value); if (courseNameError) setCourseNameError(null) }}
                      required
                    />
                    <p className="create-course-field-subtext">The official name of the course</p>
                  </div>
                  <div className="create-course-field">
                    <label htmlFor="course-code" className="create-course-label">
                      Course Code <span className="create-course-required">*</span>
                    </label>
                    {courseCodeError && (
                      <p className="create-course-field-error" role="alert">{courseCodeError}</p>
                    )}
                    <input
                      id="course-code"
                      type="text"
                      name="course_code"
                      className={`create-course-input ${courseCodeError ? 'create-course-input-error' : ''}`}
                      placeholder="e.g., CS 101"
                      value={courseCode}
                      onChange={(e) => { setCourseCode(e.target.value); if (courseCodeError) setCourseCodeError(null) }}
                      onPaste={handleCourseCodePaste}
                      required
                    />
                    <p className="create-course-field-subtext">Unique identifier for the course</p>
                  </div>
                </div>

                <div className="create-course-field">
                  <label htmlFor="department" className="create-course-label">
                    Department <span className="create-course-required">*</span>
                  </label>
                  <select
                    id="department"
                    name="department"
                    className="create-course-select"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    required
                  >
                    <option value="">Select department</option>
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                  <p className="create-course-field-subtext">Choose the department this course belongs to</p>
                </div>

                <div className="create-course-field">
                  <label htmlFor="course-description" className="create-course-label">
                    Course Description <span className="create-course-required">*</span>
                  </label>
                  {descriptionError && (
                    <p className="create-course-field-error" role="alert">{descriptionError}</p>
                  )}
                  <textarea
                    id="course-description"
                    name="course_description"
                    className={`create-course-textarea ${descriptionError ? 'create-course-input-error' : ''}`}
                    placeholder="Provide a comprehensive description of the course content, learning objectives, prerequisites, and what students can expect to learn."
                    value={description}
                    onChange={handleDescriptionChange}
                    maxLength={1000}
                    required
                    rows={6}
                  />
                  <p className="create-course-field-subtext">This will be visible to students when browsing courses</p>
                  <p className="create-course-char-count" aria-live="polite">
                    {descLength} / 1000 characters
                  </p>
                </div>

                <div className="create-course-field create-course-schedule-section">
                  <label className="create-course-label">
                    Weekly Class Schedule <span className="create-course-required">*</span>
                  </label>
                  <p className="create-course-field-subtext">Select the days and times when this course meets each week</p>
                  <div className="create-course-schedule-days">
                    {DAYS_OF_WEEK.map((day) => (
                      <label key={day} className="create-course-schedule-day-label">
                        <input
                          type="checkbox"
                          checked={scheduleDays.includes(day)}
                          onChange={() => toggleScheduleDay(day)}
                          className="create-course-schedule-day-checkbox"
                        />
                        <span className="create-course-schedule-day-text">{day}</span>
                      </label>
                    ))}
                  </div>
                  <div className="create-course-schedule-times">
                    <div className="create-course-field">
                      <label className="create-course-schedule-time-label">Start time</label>
                      <div className="create-course-time-row">
                        <select
                          value={scheduleStartHour}
                          onChange={(e) => setScheduleStartHour(Number(e.target.value))}
                          className="create-course-input create-course-time-select"
                        >
                          {HOURS_12.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                        <span className="create-course-time-sep">:</span>
                        <select
                          value={scheduleStartMinute}
                          onChange={(e) => setScheduleStartMinute(e.target.value)}
                          className="create-course-input create-course-time-select"
                        >
                          {MINUTES.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                        <select
                          value={scheduleStartPeriod}
                          onChange={(e) => setScheduleStartPeriod(e.target.value)}
                          className="create-course-input create-course-time-select create-course-period-select"
                        >
                          {PERIODS.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="create-course-field">
                      <label className="create-course-schedule-time-label">End time</label>
                      <div className="create-course-time-row">
                        <select
                          value={scheduleEndHour}
                          onChange={(e) => setScheduleEndHour(Number(e.target.value))}
                          className="create-course-input create-course-time-select"
                        >
                          {HOURS_12.map((h) => (
                            <option key={h} value={h}>{h}</option>
                          ))}
                        </select>
                        <span className="create-course-time-sep">:</span>
                        <select
                          value={scheduleEndMinute}
                          onChange={(e) => setScheduleEndMinute(e.target.value)}
                          className="create-course-input create-course-time-select"
                        >
                          {MINUTES.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                        <select
                          value={scheduleEndPeriod}
                          onChange={(e) => setScheduleEndPeriod(e.target.value)}
                          className="create-course-input create-course-time-select create-course-period-select"
                        >
                          {PERIODS.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                  {scheduleDays.length > 0 && (
                    <p className="create-course-schedule-summary">
                      {scheduleDays.length} time{scheduleDays.length !== 1 ? 's' : ''} per week: {scheduleDays.join(', ')} at {formatTime12(scheduleStartHour, scheduleStartMinute, scheduleStartPeriod)} – {formatTime12(scheduleEndHour, scheduleEndMinute, scheduleEndPeriod)}
                    </p>
                  )}
                </div>

                {submitError && (
                  <p className="create-course-submit-error">{submitError}</p>
                )}
                {draftSavedMessage && (
                  <p className="create-course-draft-saved">{draftSavedMessage}</p>
                )}
                <div className="create-course-actions">
                  <button type="button" className="create-course-btn create-course-btn-cancel" onClick={handleCancel} disabled={isSubmitting || draftSavedMessage}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="create-course-btn create-course-btn-draft"
                    formNoValidate
                    onClick={handleSaveDraftClick}
                    disabled={isSubmitting || draftSavedMessage}
                  >
                    Save as Draft
                  </button>
                  <button
                    type="submit"
                    className="create-course-btn create-course-btn-continue"
                    onClick={handleContinueClick}
                    disabled={isSubmitting || draftSavedMessage}
                  >
                    {isSubmitting ? 'Submitting…' : 'Submit'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      </main>
    </div>
  )
}