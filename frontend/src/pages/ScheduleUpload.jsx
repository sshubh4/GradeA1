import React, { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import './ScheduleUpload.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

const ACCEPT = '.csv,.json,.txt'

export default function ScheduleUpload() {
  const navigate = useNavigate()
  const fileInputRef = useRef(null)
  const [menuOpen, setMenuOpen] = useState(false)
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

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [menuOpen])

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 900) setMenuOpen(false)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const handleLogout = () => {
    setMenuOpen(false)
    const base = getApiBase()
    const logoutUrl = base.replace(/\/api\/?$/, '') + '/logout_redirect.php'
    window.location.href = logoutUrl
  }

  const closeMenu = () => setMenuOpen(false)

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
    if (['csv', 'json', 'txt'].includes(ext)) {
      setSelectedFile(file)
      setUploadError(null)
      setUploadMessage(null)
    } else {
      setUploadError('Unsupported file type. Please upload a CSV, JSON, or TXT file.')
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
        const msg =
          (data && (data.message || data.error)) ||
          `Upload failed (${res.status})`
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
      <header className="schedule-topbar">
        <button
          type="button"
          className="schedule-hamburger-btn"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
          </svg>
        </button>
        <div className="schedule-topbar-left">
          <button type="button" className="schedule-brand" onClick={() => navigate('/homepage')}>
            Wellness Hub
          </button>
          <nav className="schedule-navlinks">
            <button type="button" className="schedule-nav-btn" onClick={() => navigate('/my-performance')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M3 3v18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M7 12l4-4 4 4 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              My Performance
            </button>
            <span className="schedule-nav-btn schedule-nav-btn-static">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
                <path d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Settings
            </span>
            <span className="schedule-nav-btn schedule-nav-btn-static">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
                <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Piazza
            </span>
            <button type="button" className="schedule-nav-btn schedule-nav-btn-active" disabled>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
                <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Schedule Upload
            </button>
          </nav>
        </div>
        {userEmail && <span className="schedule-topbar-user-email">{userEmail}</span>}
        <button type="button" className="schedule-logout-btn schedule-desktop-logout" onClick={handleLogout}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M16 17l5-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Logout
        </button>
        <button type="button" className="schedule-mobile-logout-btn" onClick={handleLogout} aria-label="Logout">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <path d="M16 17l5-5-5-5" />
            <path d="M21 12H9" />
          </svg>
        </button>
      </header>

      {createPortal(
        <>
          {menuOpen && (
            <div className="schedule-menu-overlay" onClick={closeMenu} aria-hidden="true" />
          )}
          <aside className={`schedule-hamburger-menu ${menuOpen ? 'open' : ''}`}>
            <div className="schedule-menu-header">
              <div className="schedule-menu-header-top">
                <button type="button" className="schedule-menu-brand schedule-menu-brand-link" onClick={() => { closeMenu(); navigate('/homepage'); }}>Wellness Hub</button>
                <button type="button" className="schedule-menu-close" onClick={closeMenu} aria-label="Close menu">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
              {userEmail && <span className="schedule-menu-user-email-text">{userEmail}</span>}
            </div>
            <nav className="schedule-menu-nav">
              <button type="button" className="schedule-menu-nav-btn" onClick={() => { closeMenu(); navigate('/my-performance'); }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M3 3v18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M7 12l4-4 4 4 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                My Performance
              </button>
              <span className="schedule-menu-nav-btn schedule-menu-nav-btn-static">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
                  <path d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                Settings
              </span>
              <span className="schedule-menu-nav-btn schedule-menu-nav-btn-static">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
                  <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                Piazza
              </span>
              <button type="button" className="schedule-menu-nav-btn schedule-menu-nav-btn-active" disabled>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
                  <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                Schedule Upload
              </button>
            </nav>
            <div className="schedule-menu-divider" />
            <button type="button" className="schedule-menu-logout" onClick={handleLogout}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="M16 17l5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
              Logout
            </button>
          </aside>
        </>,
        document.body
      )}

      <main className="schedule-main">
        <h1 className="schedule-title">Upload Your Course Schedule</h1>
        <p className="schedule-subtitle">Import your academic schedule from CSV, JSON, or TXT files</p>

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
          <button type="button" className="schedule-choose-btn" onClick={(e) => { e.stopPropagation(); handleChooseFile(); }}>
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
          <p className="schedule-formats">Supported formats: CSV, JSON, TXT</p>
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
