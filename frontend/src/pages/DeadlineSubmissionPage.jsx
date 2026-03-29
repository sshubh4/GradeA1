import React, { useState, useEffect, useRef } from 'react'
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

const ACCEPT = '.pdf,.doc,.docx,.zip,.txt,.png,.jpg,.jpeg'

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
  const [uploadMessage, setUploadMessage] = useState(null)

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
          const msg =
            data.message ||
            (res.status === 503
              ? 'Submissions are not set up on the server yet (database migration).'
              : `Could not load assignment (${res.status})`)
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

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setUploadMessage(null)
    }
    e.target.value = ''
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!selectedFile || !deadline) return
    setUploading(true)
    setUploadMessage(null)
    setError(null)
    const base = getApiBase()
    const fd = new FormData()
    fd.append('deadline_id', String(deadline.id))
    fd.append('file', selectedFile)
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
        setError(data.message || `Upload failed (${res.status})`)
        return
      }
      if (data.success) {
        setUploadMessage(data.message || 'Submitted.')
        setSelectedFile(null)
        const sub = data.submission
        setSubmission({
          original_filename: sub?.original_filename || selectedFile.name,
          file_size: sub?.file_size ?? selectedFile.size,
          submitted_at: sub?.submitted_at || new Date().toISOString(),
        })
      }
    } catch (err) {
      setError(err.message || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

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

            {!deadline.due_passed && (
              <form className="deadline-submit-form" onSubmit={handleSubmit}>
                <label className="deadline-submit-label" htmlFor="submission-file">
                  Upload file (PDF, Word, ZIP, images, or TXT — max 25 MB)
                </label>
                <input
                  id="submission-file"
                  ref={fileInputRef}
                  type="file"
                  className="deadline-submit-file"
                  accept={ACCEPT}
                  onChange={handleFileChange}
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
                >
                  {uploading ? 'Uploading…' : submission ? 'Replace submission' : 'Submit'}
                </button>
              </form>
            )}

            {uploadMessage && (
              <div className="deadline-submit-banner deadline-submit-banner-success" role="status">
                {uploadMessage}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
