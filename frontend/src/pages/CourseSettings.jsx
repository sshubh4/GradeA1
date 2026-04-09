import React, { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import AppNav from '../components/AppNav'
import { isInstructor } from '../utils/userRole'
import './CourseSettings.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

export default function CourseSettings() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const courseId = searchParams.get('course_id')

  const [userEmail, setUserEmail] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [loading, setLoading] = useState(true)
  const [accessError, setAccessError] = useState(null)
  const [loadWarning, setLoadWarning] = useState('')

  const [courseName, setCourseName] = useState('')
  const [courseCode, setCourseCode] = useState('')
  const [gradingCriteria, setGradingCriteria] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const [successMsg, setSuccessMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const base = getApiBase()
    const opts = { credentials: 'include' }

    const load = async () => {
      try {
        const meRes = await fetch(`${base}/me.php`, opts)
        if (meRes.status === 401) { navigate('/login'); return }
        const meData = meRes.ok ? await meRes.json() : {}
        const email = meData.success ? meData.user?.email : null
        const role = meData.success ? (meData.user?.role || null) : null
        setUserEmail(email)
        setUserRole(role)

        if (!isInstructor(role, email)) {
          setAccessError('You do not have instructor permissions to view this page.')
          setLoading(false)
          return
        }

        if (!courseId) {
          setAccessError('No course selected.')
          setLoading(false)
          return
        }

        const settingsUrl = `${base}/course_settings_get.php?course_id=${courseId}`
        const res = await fetch(settingsUrl, opts)
        if (res.status === 401) { navigate('/login'); return }
        if (res.status === 403) {
          setAccessError('You do not have instructor permissions to view this page.')
          setLoading(false)
          return
        }

        if (res.ok) {
          const data = await res.json().catch(() => ({}))
          if (!data.success || !data.course) {
            throw new Error(data.message || 'Invalid response')
          }
          const c = data.course
          setCourseName(c.title || '')
          setCourseCode(c.code || '')
          setGradingCriteria(c.grading_criteria || '')
          setStartDate(c.course_start_date || '')
          setEndDate(c.course_end_date || '')
          setLoadWarning('')
          return
        }

        // Frontend-only fallback (since you asked not to touch backend):
        // If the course settings endpoint is missing/unreachable, try to at least
        // load the course name/code from courses.php so the page isn't blank.
        let warning = `Could not load settings from ${settingsUrl} (HTTP ${res.status}).`
        if (res.status === 404) warning = `Course settings API not found at ${settingsUrl} (HTTP 404).`
        setLoadWarning(warning)

        const coursesRes = await fetch(`${base}/courses.php`, opts)
        if (coursesRes.status === 401) { navigate('/login'); return }
        if (coursesRes.ok) {
          const coursesData = await coursesRes.json().catch(() => ({}))
          const list = coursesData.courses || []
          const match = list.find((co) => String(co.id) === String(courseId))
          if (match) {
            setCourseName(match.title || '')
            setCourseCode(match.code || '')
            setGradingCriteria(match.grading_criteria || '')
            setStartDate(match.course_start_date || '')
            setEndDate(match.course_end_date || '')
          }
        }
      } catch (err) {
        const baseMsg = err instanceof Error ? err.message : 'Unknown error'
        setAccessError(`Failed to connect to server. ${baseMsg}`.trim())
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [courseId, navigate])

  const handleSave = async () => {
    setSuccessMsg('')
    setErrorMsg('')

    if (!gradingCriteria.trim()) {
      setErrorMsg('Grading criteria cannot be blank.')
      return
    }
    if (startDate && endDate && endDate < startDate) {
      setErrorMsg('Course end date cannot be before the start date.')
      return
    }

    setSaving(true)
    const base = getApiBase()
    try {
      const res = await fetch(`${base}/course_settings_save.php`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          course_id: Number(courseId),
          grading_criteria: gradingCriteria,
          course_start_date: startDate || null,
          course_end_date: endDate || null
        })
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        try {
          sessionStorage.setItem('courseSettingsSavedToast', '1')
        } catch {
          /* ignore */
        }
        navigate('/homepage')
        return
      } else {
        setErrorMsg(data.message || 'Failed to save settings.')
      }
    } catch {
      setErrorMsg('Failed to connect to server.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="course-settings-root">
        <AppNav userEmail={userEmail} />
        <main className="course-settings-main">
          <p className="course-settings-loading">Loading…</p>
        </main>
      </div>
    )
  }

  if (accessError) {
    return (
      <div className="course-settings-root">
        <AppNav userEmail={userEmail} />
        <main className="course-settings-main">
          <div className="course-settings-card">
            <p className="course-settings-access-error" role="alert">{accessError}</p>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="course-settings-root">
      <AppNav userEmail={userEmail} activePage="course-settings" />

      <main className="course-settings-main">
        <h1 className="course-settings-title">Course Settings</h1>

        <div className="course-settings-card">
          {loadWarning && <p className="course-settings-warning" role="status">{loadWarning}</p>}
          {successMsg && <p className="course-settings-success" role="status">{successMsg}</p>}
          {errorMsg && <p className="course-settings-error" role="alert">{errorMsg}</p>}

          <div className="course-settings-field">
            <label htmlFor="cs-name">Course Name</label>
            <input id="cs-name" type="text" value={courseName} readOnly className="course-settings-input course-settings-locked" />
          </div>

          <div className="course-settings-field">
            <label htmlFor="cs-code">Course Code</label>
            <input id="cs-code" type="text" value={courseCode} readOnly className="course-settings-input course-settings-locked" />
          </div>

          <div className="course-settings-row">
            <div className="course-settings-field">
              <label htmlFor="cs-start">Course Start Date</label>
              <input
                id="cs-start"
                type="date"
                value={startDate}
                onChange={(e) => { setStartDate(e.target.value); setSuccessMsg(''); setErrorMsg('') }}
                className="course-settings-input"
              />
            </div>
            <div className="course-settings-field">
              <label htmlFor="cs-end">Course End Date</label>
              <input
                id="cs-end"
                type="date"
                value={endDate}
                onChange={(e) => { setEndDate(e.target.value); setSuccessMsg(''); setErrorMsg('') }}
                className="course-settings-input"
              />
            </div>
          </div>

          <div className="course-settings-field">
            <label htmlFor="cs-grading">Grading Criteria</label>
            <textarea
              id="cs-grading"
              value={gradingCriteria}
              onChange={(e) => { setGradingCriteria(e.target.value); setSuccessMsg(''); setErrorMsg('') }}
              className="course-settings-textarea"
              rows={4}
            />
          </div>

          <button
            type="button"
            className="course-settings-save-btn"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </main>
    </div>
  )
}
