import React, { useState, useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate, useParams, Link } from 'react-router-dom'
import AppNav from '../components/AppNav'
import './DeadlineSubmissionPage.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

function formatDueDate(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function parseSubmissionError(res, data) {
  const raw = data?.message ?? data?.error ?? ''
  const msg = typeof raw === 'string' && raw.trim() ? raw.trim() : ''
  if (msg) return msg
  if (res.status === 403) {
    return 'You cannot submit to this assignment right now. The deadline may have passed, or this item may not accept uploads.'
  }
  if (res.status === 409) {
    return 'This assignment has already been submitted.'
  }
  if (res.status === 415) return 'Only PDF files are accepted.'
  if (res.status === 413) return 'The selected file is too large (maximum 25 MB).'
  if (res.status === 503) {
    return 'Submissions are not set up on the server yet (database migration).'
  }
  return `Something went wrong (${res.status}). Please try again.`
}

export default function DeadlineSubmissionPage() {
  const { deadlineId } = useParams()
  const navigate = useNavigate()
  const fileInputRef = useRef(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [deadline, setDeadline] = useState(null)
  const [submission, setSubmission] = useState(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [successModalOpen, setSuccessModalOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    const base = getApiBase()
    fetch(`${base}/me.php`, { credentials: 'include' })
      .then((res) => {
        if (res.status === 401) {
          navigate('/login')
          return null
        }
        return res.json()
      })
      .then(() => {
        if (!cancelled) setAuthChecked(true)
      })
      .catch(() => navigate('/login'))
    return () => {
      cancelled = true
    }
  }, [navigate])

  useEffect(() => {
    if (!authChecked || !deadlineId) return
    const base = getApiBase()
    setLoading(true)
    setError(null)
    fetch(`${base}/deadline_submission.php?deadline_id=${encodeURIComponent(deadlineId)}`, {
      credentials: 'include',
    })
      .then(async (res) => {
        if (res.status === 401) {
          navigate('/login')
          return null
        }
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          const msg = parseSubmissionError(res, data)
          setError(msg)
          setDeadline(null)
          setSubmission(null)
          return
        }
        if (data.success && data.deadline) {
          setDeadline(data.deadline)
          setSubmission(data.submission || null)
        } else {
          setError(data.message || 'Could not load assignment.')
        }
      })
      .catch((err) => setError(err.message || 'Network error'))
      .finally(() => setLoading(false))
  }, [authChecked, deadlineId, navigate])

  useEffect(() => {
    if (!successModalOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') setSuccessModalOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [successModalOpen])

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      if (!file.name.toLowerCase().endsWith('.pdf')) {
        setError('Please choose a PDF file (.pdf).')
        setSelectedFile(null)
      } else {
        setError(null)
        setSelectedFile(file)
      }
    }
    e.target.value = ''
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!selectedFile || !deadline) return
    flushSync(() => {
      setUploading(true)
      setError(null)
      setSuccessModalOpen(false)
    })
    const base = getApiBase()
    const fd = new FormData()
    fd.append('deadline_id', String(deadline.id))
    fd.append('file', selectedFile)
    if (submission) {
      fd.append('replace_submission', '1')
    }
    try {
      const res = await fetch(`${base}/deadline_submission.php`, {
        method: 'POST',
        credentials: 'include',
        body: fd,
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 401) {
        navigate('/login')
        return
      }
      if (!res.ok) {
        setError(parseSubmissionError(res, data))
        return
      }
      if (data.success) {
        const sub = data.submission
        setSubmission({
          original_filename: sub?.original_filename || selectedFile.name,
          file_size: sub?.file_size ?? selectedFile.size,
          submitted_at: sub?.submitted_at || new Date().toISOString(),
        })
        setSelectedFile(null)
        setSuccessModalOpen(true)
      }
    } catch (err) {
      setError(err.message || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const showUploadForm =
    deadline && !deadline.due_passed && !deadline.is_exam

  if (!authChecked) {
    return (
      <div className="deadline-submit-root">
        <AppNav />
        <div className="deadline-submit-main">
          <p className="deadline-submit-muted">Loading…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="deadline-submit-root">
      <AppNav />
      <div className="deadline-submit-main">
        <Link className="deadline-submit-back" to="/homepage">
          ← Back to home
        </Link>

        <h1 className="deadline-submit-title">Submit assignment</h1>

        {loading && <p className="deadline-submit-muted">Loading assignment…</p>}

        {!loading && error && (
          <div className="deadline-submit-banner deadline-submit-banner-error" role="alert">
            {error}
          </div>
        )}

        {!loading && deadline && (
          <>
            <div className="deadline-submit-card">
              <div className="deadline-submit-assignment-title">{deadline.title}</div>
              <div className="deadline-submit-meta">
                <span className="deadline-submit-course">{deadline.course_code}</span>
                <span className="deadline-submit-due">Due {formatDueDate(deadline.due_date)}</span>
              </div>
              {deadline.due_passed && (
                <p className="deadline-submit-closed">The due date has passed; new submissions are closed.</p>
              )}
              {deadline.is_exam && !deadline.due_passed && (
                <p className="deadline-submit-closed">
                  This item is an exam; file submissions are not accepted here.
                </p>
              )}
            </div>

            {submission && (
              <div className="deadline-submit-status">
                <strong>Current submission</strong>
                <span>
                  {submission.original_filename} · {formatBytes(submission.file_size)}
                </span>
                {submission.submitted_at && (
                  <span className="deadline-submit-muted">
                    Submitted {formatDueDate(submission.submitted_at)}
                  </span>
                )}
              </div>
            )}

            {showUploadForm && (
              <form className="deadline-submit-form" onSubmit={handleSubmit}>
                <label className="deadline-submit-label" htmlFor="submission-file">
                  Upload (PDF only, max 25 MB)
                </label>
                <input
                  id="submission-file"
                  ref={fileInputRef}
                  type="file"
                  className="deadline-submit-file"
                  accept=".pdf"
                  onChange={handleFileChange}
                  aria-label="Upload PDF assignment"
                />
                {selectedFile && (
                  <p className="deadline-submit-selected">
                    Selected: <strong>{selectedFile.name}</strong> ({formatBytes(selectedFile.size)})
                  </p>
                )}
                <button
                  type="submit"
                  className="deadline-submit-button"
                  disabled={!selectedFile || uploading}
                  aria-busy={uploading}
                >
                  {uploading ? 'Submitting…' : submission ? 'Replace submission' : 'Submit'}
                </button>
              </form>
            )}
          </>
        )}
      </div>

      {successModalOpen && deadline && (
        <div
          className="deadline-submit-modal-backdrop"
          role="presentation"
          onClick={() => setSuccessModalOpen(false)}
        >
          <div
            className="deadline-submit-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="deadline-success-title"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="deadline-submit-modal-icon" aria-hidden="true">
              <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                <circle cx="24" cy="24" r="24" fill="#DCFCE7" />
                <path
                  d="M14 24.5l7 7 13-13"
                  stroke="#166534"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <h2 id="deadline-success-title" className="deadline-submit-modal-title">
              Submission received
            </h2>
            <p className="deadline-submit-modal-body">
              Your PDF for <strong>{deadline.title}</strong> was uploaded successfully.
            </p>
            <button
              type="button"
              className="deadline-submit-modal-btn"
              onClick={() => setSuccessModalOpen(false)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
