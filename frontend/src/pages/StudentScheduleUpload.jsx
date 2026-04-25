import React, { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import AppNav from '../components/AppNav'
import WorkScheduleCalendar, { parseScheduleStoragePayload } from '../components/WorkScheduleCalendar'
import './StudentScheduleUpload.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

const ACCEPT = '.csv,.json,.txt,.ics'

function saveEventsToBackend(events, tagPalette = { userTags: [], tagColors: {} }) {
  const base = getApiBase()
  return fetch(`${base}/save_student_schedule.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ events, tagPalette }),
  }).then(r => r.json()).catch(() => null)
}

export default function StudentScheduleUpload() {
  const navigate = useNavigate()
  const fileInputRef = useRef(null)
  const [userEmail, setUserEmail] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState(null)
  const [uploadMessage, setUploadMessage] = useState(null)
  const [scheduleEvents, setScheduleEvents] = useState([])
  const [tagPalette, setTagPalette] = useState({ userTags: [], tagColors: {} })
  const [scheduleFilename, setScheduleFilename] = useState(null)

  useEffect(() => {
    let navigated = false
    const base = getApiBase()
    fetch(`${base}/me.php`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success && data?.user) setUserEmail(data.user.email)
      })
      .catch(() => {
        /* Silent: the app never auto-redirects to /login. */
      })
      .finally(() => {
        if (!navigated) setAuthChecked(true)
      })
  }, [navigate])

  useEffect(() => {
    const base = getApiBase()
    fetch(`${base}/get_student_schedule.php`, { credentials: 'include' })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.success && data.schedule) {
          const { events, tagPalette: tp } = parseScheduleStoragePayload(
            data.schedule.file_contents,
            data.schedule.file_type,
          )
          setScheduleEvents(events)
          setTagPalette(tp)
          setScheduleFilename(data.schedule.original_filename)
        }
      })
      .catch(() => {})
  }, [])

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) { setSelectedFile(file); setUploadError(null); setUploadMessage(null) }
    e.target.value = ''
  }

  const handleUpload = async () => {
    if (!selectedFile) { setUploadError('Please choose a file first.'); return }

    const fileToRead = selectedFile
    const base = getApiBase()
    const formData = new FormData()
    formData.append('schedule_file', selectedFile)

    setUploading(true)
    setUploadError(null)
    setUploadMessage(null)

    try {
      const res = await fetch(`${base}/upload_student_schedule.php`, {
        method: 'POST',
        body: formData,
        credentials: 'include'
      })

      let data = null
      try { data = await res.json() } catch { /* handled below */ }

      if (!res.ok || !data || !data.success) {
        throw new Error((data && (data.message || data.error)) || `Upload failed (${res.status})`)
      }

      setUploadMessage('Schedule uploaded successfully.')
      setSelectedFile(null)

      const reader = new FileReader()
      reader.onload = (evt) => {
        const ext = fileToRead.name.split('.').pop().toLowerCase()
        const { events, tagPalette: tp } = parseScheduleStoragePayload(
          evt.target.result,
          ext,
        )
        setScheduleEvents(events)
        setTagPalette(tp)
        setScheduleFilename(fileToRead.name)
      }
      reader.readAsText(fileToRead)
    } catch (err) {
      setUploadError(err.message || 'Upload failed. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  const handleAddEvent = useCallback((newEvent) => {
    setScheduleEvents((prev) => {
      const next = [...prev, newEvent]
      setTagPalette((p) => {
        const nextP =
          newEvent.tag && newEvent.tagColor
            ? { ...p, tagColors: { ...p.tagColors, [newEvent.tag]: newEvent.tagColor } }
            : p
        saveEventsToBackend(next, nextP)
        return nextP
      })
      return next
    })
    setScheduleFilename((prev) => prev || 'calendar-edits.json')
    setUploadMessage(null)
  }, [])

  const handleDeleteEvent = useCallback((index) => {
    setScheduleEvents((prev) => {
      const next = prev.filter((_, i) => i !== index)
      setTagPalette((p) => {
        saveEventsToBackend(next, p)
        return p
      })
      return next
    })
    setUploadMessage(null)
  }, [])

  const handleRecolorTag = useCallback((tagName, color) => {
    setScheduleEvents((prev) => {
      const next = prev.map((e) =>
        (e.tag || 'Work') === tagName ? { ...e, tagColor: color } : e,
      )
      setTagPalette((p) => {
        const nextP = { ...p, tagColors: { ...p.tagColors, [tagName]: color } }
        saveEventsToBackend(next, nextP)
        return nextP
      })
      return next
    })
  }, [])

  const handleTagPaletteChange = useCallback((nextPalette) => {
    setTagPalette(nextPalette)
    setScheduleEvents((se) => {
      saveEventsToBackend(se, nextPalette)
      return se
    })
  }, [])

  const handleDeleteSchedule = useCallback(() => {
    if (!window.confirm('Delete your entire schedule? This cannot be undone.')) return
    setScheduleEvents([])
    setTagPalette({ userTags: [], tagColors: {} })
    setScheduleFilename(null)
    setSelectedFile(null)
    setUploadMessage('Schedule deleted.')
    setUploadError(null)
    saveEventsToBackend([], { userTags: [], tagColors: {} })
  }, [])

  if (!authChecked) {
    return (
      <div className="stu-sched-root">
        <p style={{ padding: '2rem', textAlign: 'center' }}>Loading…</p>
      </div>
    )
  }

  return (
    <div className="stu-sched-root">
      <AppNav userEmail={userEmail} activePage="student_schedule_upload" />

      <main className="stu-sched-main">
        <div className="stu-sched-top">
          <div className="stu-sched-top-text">
            <h1 className="stu-sched-title">Work Schedule</h1>
            <p className="stu-sched-subtitle">
              {scheduleFilename
                ? <>Current file: <strong>{scheduleFilename}</strong></>
                : 'Upload your work or personal schedule so instructors can see your availability'}
            </p>
          </div>

          <div className="stu-sched-upload-bar">
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPT}
              onChange={handleFileChange}
              className="stu-sched-file-input"
              aria-label="Choose schedule file"
            />

            <button
              type="button"
              className="stu-sched-choose-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <polyline points="17 8 12 3 7 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <line x1="12" y1="3" x2="12" y2="15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {scheduleFilename ? 'Replace Schedule' : 'Choose File'}
            </button>

            {selectedFile && (
              <>
                <span className="stu-sched-file-name">{selectedFile.name}</span>
                <button
                  type="button"
                  className="stu-sched-upload-btn"
                  onClick={handleUpload}
                  disabled={uploading}
                >
                  {uploading ? 'Uploading…' : 'Upload'}
                </button>
              </>
            )}

            {scheduleEvents.length > 0 && (
              <button
                type="button"
                className="stu-sched-delete-btn"
                onClick={handleDeleteSchedule}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                  <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Delete Schedule
              </button>
            )}

            {uploadError && <span className="stu-sched-status stu-sched-status--error">{uploadError}</span>}
            {uploadMessage && <span className="stu-sched-status stu-sched-status--ok">{uploadMessage}</span>}
          </div>
        </div>

        <WorkScheduleCalendar
          events={scheduleEvents}
          tagPalette={tagPalette}
          onTagPaletteChange={handleTagPaletteChange}
          onAddEvent={handleAddEvent}
          onDeleteEvent={handleDeleteEvent}
          onRecolorTag={handleRecolorTag}
        />
      </main>
    </div>
  )
}
