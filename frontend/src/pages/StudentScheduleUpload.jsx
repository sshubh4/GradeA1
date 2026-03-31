import React, { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import AppNav from '../components/AppNav'
import './ScheduleUpload.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

// Also allow calendar files for iCalendar events.
const ACCEPT = '.csv,.json,.txt,.ics'

export default function StudentScheduleUpload() {
  const navigate = useNavigate()
  const fileInputRef = useRef(null)
  const [userEmail, setUserEmail] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const [selectedFile, setSelectedFile] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState(null)
  const [uploadMessage, setUploadMessage] = useState(null)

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
        if (data?.success && data?.user) setUserEmail(data.user.email)
      })
      .catch(() => {
        navigated = true
        navigate('/login')
      })
      .finally(() => {
        if (!navigated) setAuthChecked(true)
      })
  }, [navigate])

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setUploadError(null)
      setUploadMessage(null)
    }
    e.target.value = ''
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)

    const file = e.dataTransfer?.files?.[0]
    if (!file) return

    const ext = file.name.split('.').pop()?.toLowerCase()
    if (['csv', 'json', 'txt', 'ics'].includes(ext)) {
      setSelectedFile(file)
      setUploadError(null)
      setUploadMessage(null)
    } else {
      setUploadError('Unsupported file type. Please upload a CSV, JSON, TXT, or ICS calendar file.')
      setUploadMessage(null)
    }
  }

  const handleChooseFile = () => {
    fileInputRef.current?.click()
  }

  const handleUpload = async () => {
    if (!selectedFile) {
      setUploadError('Please choose a file before uploading.')
      setUploadMessage(null)
      return
    }

    const base = getApiBase()
    const formData = new FormData()
    formData.append('file', selectedFile)

    setUploading(true)
    setUploadError(null)
    setUploadMessage(null)

    try {
      const res = await fetch(`${base}/schedule_upload.php`, {
        method: 'POST',
        body: formData,
        credentials: 'include'
      })

      let data = null
      try {
        data = await res.json()
      } catch {
        // ignore JSON parse errors; handled below
      }

      if (!res.ok || !data || !data.success) {
        const msg = (data && (data.message || data.error)) || `Upload failed (${res.status})`
        throw new Error(msg)
      }

      const count = typeof data.count === 'number' ? data.count : null
      const baseMessage = 'Schedule uploaded successfully. Visit the homepage to see your upcoming deadlines.'
      setUploadMessage(
        count !== null
          ? `Uploaded ${count} deadlines. Visit the homepage to see your upcoming deadlines.`
          : baseMessage
      )
      setSelectedFile(null)
    } catch (err) {
      setUploadError(err.message || 'Upload failed. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  if (!authChecked) {
    return (
      <div className="schedule-upload-root">
        <p className="schedule-upload-loading" style={{ padding: '2rem', textAlign: 'center' }}>Loading…</p>
      </div>
    )
  }

  return (
    <div className="schedule-upload-root">
      <AppNav userEmail={userEmail} activePage="student_schedule_upload" />

      <main className="schedule-main">
        <h1 className="schedule-title">Upload Your Work Schedule</h1>
        <p className="schedule-subtitle">Import your schedule from CSV, JSON, TXT, or ICS calendar files</p>

        <div
          className={`schedule-upload-card ${isDragging ? 'dragging' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={(e) => {
            if (!e.target.closest('.schedule-choose-btn')) fileInputRef.current?.click()
          }}
        >
          <div className="schedule-upload-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="17 8 12 3 7 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="12" y1="3" x2="12" y2="15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>

          <h2 className="schedule-upload-heading">Upload Your Schedule</h2>
          <p className="schedule-upload-hint">Drag and drop your schedule file here, or click to browse</p>

          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT}
            onChange={handleFileChange}
            className="schedule-file-input"
            aria-label="Choose schedule file"
          />

          <button
            type="button"
            className="schedule-choose-btn"
            onClick={(e) => { e.stopPropagation(); handleChooseFile() }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="14 2 14 8 20 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="12" y1="18" x2="12" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="9" y1="15" x2="15" y2="15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Choose File
          </button>

          {selectedFile && (
            <button
              type="button"
              className="schedule-upload-submit-btn"
              onClick={(e) => {
                e.stopPropagation()
                if (!uploading) handleUpload()
              }}
              disabled={uploading}
            >
              {uploading ? 'Uploading…' : 'Upload Schedule'}
            </button>
          )}

          {selectedFile && (
            <p className="schedule-selected-file">Selected: {selectedFile.name}</p>
          )}

          <p className="schedule-formats">Supported formats: CSV, JSON, TXT, ICS</p>

          {uploadError && (
            <p className="schedule-upload-error">{uploadError}</p>
          )}

          {uploadMessage && (
            <p className="schedule-upload-success">{uploadMessage}</p>
          )}
        </div>
      </main>
    </div>
  )
}

