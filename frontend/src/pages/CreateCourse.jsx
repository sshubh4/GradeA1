import React, { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import './CreateCourse.css'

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
  const submitActionRef = useRef('continue')

  const handleLogout = () => {
    const base = getApiBase()
    const logoutUrl = base.replace(/\/api\/?$/, '') + '/logout_redirect.php'
    window.location.href = logoutUrl
  }

  const handleDescriptionChange = (e) => {
    const val = e.target.value
    setDescription(val)
    setDescLength(val.length)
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

  const handleSubmit = (e) => {
    e.preventDefault()
    const form = e.target
    if (submitActionRef.current === 'draft') {
      // Save as Draft: submit partial without validation
      // In a real app you'd POST to an API here
      navigate('/homepage')
      return
    }
    if (!form.checkValidity()) {
      form.reportValidity()
      return
    }
    // Continue to Schedule (Step 2) - for now just navigate; could go to step 2 route
    navigate('/homepage')
  }

  const handleSaveDraftClick = () => {
    submitActionRef.current = 'draft'
  }

  const handleContinueClick = () => {
    submitActionRef.current = 'continue'
  }

  return (
    <div className="create-course-root">
      <header className="create-course-topbar">
        <div className="create-course-topbar-left">
          <div className="create-course-brand">Wellness Hub</div>
          <nav className="create-course-navlinks">
            <button type="button" className="create-course-nav-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M3 3v18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M7 12l4-4 4 4 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              My Performance
            </button>
            <button type="button" className="create-course-nav-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2"/>
                <path d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              Settings
            </button>
            <a href="https://piazza.com" className="create-course-nav-link" target="_blank" rel="noopener noreferrer">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2"/>
                <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              Piazza
            </a>
            <button type="button" className="create-course-nav-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2"/>
                <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              Schedule Upload
            </button>
          </nav>
        </div>
        <button type="button" className="create-course-logout-btn" onClick={handleLogout}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M16 17l5-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Logout
        </button>
      </header>

      <main className="create-course-main">
        <div className="create-course-page-header">
          <h1 className="create-course-title">Create New Course</h1>
          <button type="button" className="create-course-save-draft-header">
            + Save Draft
          </button>
        </div>

        <div className="create-course-layout">
          <aside className="create-course-sidebar">
            <h2 className="create-course-sidebar-title">Course Creation</h2>
            <div className="create-course-progress-ring" aria-hidden="true">
              <svg
                className="create-course-progress-svg"
                viewBox="0 0 100 100"
                preserveAspectRatio="xMidYMid meet"
              >
                {/* Light grey full track */}
                <circle className="create-course-progress-track" cx="50" cy="50" r="42" fill="none" strokeWidth="8" />
                {/* Dark blue 25% as four segments (top, right, bottom, left), exact spacing */}
                <circle
                  className="create-course-progress-fill"
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray="16.49 49.48 16.49 49.48 16.49 49.48 16.49 49.48"
                  strokeDashoffset="8.245"
                />
              </svg>
              <span className="create-course-progress-value">
                <span className="create-course-progress-percent">25%</span>
                <span className="create-course-progress-word">Complete</span>
              </span>
            </div>
            <p className="create-course-step-label">Step 1 of 4</p>
            <ul className="create-course-steps" role="list">
              <li className="create-course-step create-course-step-active">
                <span className="create-course-step-num">1</span>
                <span className="create-course-step-text">
                  <span className="create-course-step-name">Basic Info</span>
                  <span className="create-course-step-status">In Progress</span>
                </span>
              </li>
              <li className="create-course-step create-course-step-pending" aria-disabled="true">
                <span className="create-course-step-num">2</span>
                <span className="create-course-step-text">
                  <span className="create-course-step-name">Schedule</span>
                  <span className="create-course-step-status">Pending</span>
                </span>
              </li>
              <li className="create-course-step create-course-step-pending" aria-disabled="true">
                <span className="create-course-step-num">3</span>
                <span className="create-course-step-text">
                  <span className="create-course-step-name">Settings</span>
                  <span className="create-course-step-status">Pending</span>
                </span>
              </li>
              <li className="create-course-step create-course-step-pending" aria-disabled="true">
                <span className="create-course-step-num">4</span>
                <span className="create-course-step-text">
                  <span className="create-course-step-name">Review</span>
                  <span className="create-course-step-status">Pending</span>
                </span>
              </li>
            </ul>
          </aside>

          <div className="create-course-form-wrap">
            <section className="create-course-form-section">
              <h3 className="create-course-form-section-title">Basic Course Information</h3>
              <p className="create-course-form-section-desc">
                Enter the fundamental details about your course. This information will be visible to students and administrators.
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
                    <input
                      id="course-name"
                      type="text"
                      name="course_name"
                      className="create-course-input"
                      placeholder="e.g., Introduction to Computer Science"
                      value={courseName}
                      onChange={(e) => setCourseName(e.target.value)}
                      required
                    />
                    <p className="create-course-field-subtext">The official name of the course</p>
                  </div>
                  <div className="create-course-field">
                    <label htmlFor="course-code" className="create-course-label">
                      Course Code <span className="create-course-required">*</span>
                    </label>
                    <input
                      id="course-code"
                      type="text"
                      name="course_code"
                      className="create-course-input"
                      placeholder="e.g., CS 101"
                      value={courseCode}
                      onChange={(e) => setCourseCode(e.target.value)}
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
                  <textarea
                    id="course-description"
                    name="course_description"
                    className="create-course-textarea"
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

                <div className="create-course-actions">
                  <button type="button" className="create-course-btn create-course-btn-cancel" onClick={handleCancel}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="create-course-btn create-course-btn-draft"
                    formNoValidate
                    onClick={handleSaveDraftClick}
                  >
                    Save as Draft
                  </button>
                  <button
                    type="submit"
                    className="create-course-btn create-course-btn-continue"
                    onClick={handleContinueClick}
                  >
                    Continue to Schedule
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
