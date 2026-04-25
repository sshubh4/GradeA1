import React, { useState, useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { useParams, useNavigate } from 'react-router-dom'
import AppNav from '../components/AppNav'
import './DeadlineSubmissionPage.css'

const COMMENT_MAX = 2000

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
  if (msg) {
    const hint = typeof data?.hint === 'string' && data.hint.trim() ? ` ${data.hint.trim()}` : ''
    return msg + hint
  }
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

const CalendarGlyph = () => (
  <svg className="deadline-submit-icon-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
    <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="1.5" />
    <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
)

const BackArrowGlyph = () => (
  <svg className="deadline-submit-back-icon-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M15 18l-6-6 6-6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

const FileGlyph = () => (
  <svg className="deadline-submit-icon-svg" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path d="M14 2v6h6M12 18v-6M9 15l3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export default function DeadlineSubmissionPage() {
  const { deadlineId } = useParams()
  const navigate = useNavigate()
  const fileInputRef = useRef(null)
  const submitLockRef = useRef(false)
  const [userEmail, setUserEmail] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [deadline, setDeadline] = useState(null)
  const [submission, setSubmission] = useState(null)
  const [attachments, setAttachments] = useState([])
  const [selectedFile, setSelectedFile] = useState(null)
  const [comment, setComment] = useState('')
  const [uploading, setUploading] = useState(false)
  const [successModalOpen, setSuccessModalOpen] = useState(false)
  const [submissionPreviewBlobUrl, setSubmissionPreviewBlobUrl] = useState(null)
  const [submissionPreviewError, setSubmissionPreviewError] = useState(null)
  const submissionPreviewBlobRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    const ac = new AbortController()
    const base = getApiBase()
    fetch(`${base}/me.php`, { credentials: 'include', signal: ac.signal })
      .then((res) => {
        if (cancelled) return null
        if (res.status === 401) return null
        return res.json()
      })
      .then((data) => {
        if (cancelled || data === null) return
        if (data?.success && data?.user?.email) setUserEmail(data.user.email)
        setAuthChecked(true)
      })
      .catch(() => {
        if (!cancelled) setAuthChecked(true)
      })
    return () => {
      cancelled = true
      ac.abort()
    }
  }, [])

  useEffect(() => {
    if (!authChecked || !deadlineId) return
    const base = getApiBase()
    const ac = new AbortController()
    setLoading(true)
    setError(null)
    setComment('')
    setSelectedFile(null)
    fetch(`${base}/deadline_submission.php?deadline_id=${encodeURIComponent(deadlineId)}`, {
      credentials: 'include',
      signal: ac.signal,
    })
      .then(async (res) => {
        if (ac.signal.aborted) return null
        if (res.status === 401) return null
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
          const sub = data.submission || null
          setSubmission(sub)
          setComment(typeof sub?.comment === 'string' ? sub.comment : '')
          setAttachments(Array.isArray(data.attachments) ? data.attachments : [])
        } else {
          setError(data.message || 'Could not load assignment.')
        }
      })
      .catch((err) => {
        if (ac.signal.aborted || err?.name === 'AbortError') return
        setError(err.message || 'Network error')
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false)
      })
    return () => ac.abort()
  }, [authChecked, deadlineId])

  useEffect(() => {
    if (!successModalOpen) return
    const onKey = (e) => {
      if (e.key === 'Escape') setSuccessModalOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [successModalOpen])

  useEffect(() => {
    if (!deadlineId || !submission) {
      if (submissionPreviewBlobRef.current) {
        URL.revokeObjectURL(submissionPreviewBlobRef.current)
        submissionPreviewBlobRef.current = null
      }
      setSubmissionPreviewBlobUrl(null)
      setSubmissionPreviewError(null)
      return undefined
    }
    const base = getApiBase()
    const url = `${base}/student_submission_file.php?deadline_id=${encodeURIComponent(deadlineId)}`
    let cancelled = false
    setSubmissionPreviewError(null)
    ;(async () => {
      try {
        const res = await fetch(url, { credentials: 'include', cache: 'no-store' })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const blob = await res.blob()
        if (cancelled) return
        if (submissionPreviewBlobRef.current) {
          URL.revokeObjectURL(submissionPreviewBlobRef.current)
        }
        const next = URL.createObjectURL(blob)
        submissionPreviewBlobRef.current = next
        setSubmissionPreviewBlobUrl(next)
      } catch {
        if (!cancelled) {
          setSubmissionPreviewBlobUrl(null)
          setSubmissionPreviewError('Could not load your submitted PDF for preview.')
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [deadlineId, submission])

  useEffect(() => {
    return () => {
      if (submissionPreviewBlobRef.current) {
        URL.revokeObjectURL(submissionPreviewBlobRef.current)
        submissionPreviewBlobRef.current = null
      }
    }
  }, [])

  const handleDownloadOwnSubmission = async () => {
    if (!deadlineId || !submission) return
    const base = getApiBase()
    const url = `${base}/student_submission_file.php?deadline_id=${encodeURIComponent(deadlineId)}&download=1`
    try {
      const res = await fetch(url, { credentials: 'include', cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const blob = await res.blob()
      const obj = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = obj
      a.download = submission.original_filename || 'submission.pdf'
      a.rel = 'noopener'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(obj)
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }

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
    if (submitLockRef.current || !selectedFile || !deadline) return
    submitLockRef.current = true
    flushSync(() => {
      setUploading(true)
      setError(null)
      setSuccessModalOpen(false)
    })
    const base = getApiBase()
    const fd = new FormData()
    fd.append('deadline_id', String(deadline.id))
    fd.append('file', selectedFile)
    fd.append('comment', comment.slice(0, COMMENT_MAX))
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
        setError('You are no longer signed in. Please sign in again to submit.')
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
          comment: typeof sub?.comment === 'string' ? sub.comment : comment.slice(0, COMMENT_MAX),
        })
        setSelectedFile(null)
        setComment(typeof sub?.comment === 'string' ? sub.comment : comment.slice(0, COMMENT_MAX))
        setSuccessModalOpen(true)
      }
    } catch (err) {
      setError(err.message || 'Upload failed')
    } finally {
      submitLockRef.current = false
      setUploading(false)
    }
  }

  const showUploadForm = deadline && !deadline.due_passed && !deadline.is_exam
  const commentRemaining = COMMENT_MAX - comment.length

  if (!authChecked) {
    return (
      <div className="deadline-submit-root">
        <AppNav userEmail={userEmail} activePage="homepage" />
        <main className="container deadline-submit-outer">
          <p className="deadline-submit-muted deadline-submit-center">Loading…</p>
        </main>
      </div>
    )
  }

  return (
    <div className="deadline-submit-root">
      <AppNav userEmail={userEmail} activePage="homepage" />
      <main className="container deadline-submit-outer">
        <div className="deadline-submit-inner">
          <button
            type="button"
            className="deadline-submit-back"
            onClick={() => navigate(-1)}
            aria-label="Back to previous page"
          >
            <BackArrowGlyph />
          </button>

          <header className="deadline-submit-header">
            <p className="deadline-submit-eyebrow">Assignment submission</p>
            <h1 className="deadline-submit-title">Turn in your work</h1>
            <p className="deadline-submit-lead">
              Upload a single PDF (max 25 MB). Optional notes are sent to your instructor with the file.
            </p>
          </header>

          {loading && (
            <div className="deadline-submit-skeleton" aria-busy="true" aria-label="Loading assignment">
              <div className="deadline-submit-skeleton-block deadline-submit-skeleton-block--lg" />
              <div className="deadline-submit-skeleton-row">
                <div className="deadline-submit-skeleton-block" />
                <div className="deadline-submit-skeleton-block" />
              </div>
            </div>
          )}

          {!loading && error && (
            <div className="deadline-submit-banner deadline-submit-banner-error" role="alert">
              {error}
            </div>
          )}

          {!loading && deadline && (
            <div className="deadline-submit-grid">
              <section className="deadline-submit-panel deadline-submit-panel--summary" aria-labelledby="deadline-summary-heading">
                <h2 id="deadline-summary-heading" className="deadline-submit-panel-title">
                  Assignment
                </h2>
                <div className="deadline-submit-card deadline-submit-card--hero">
                  <h3 className="deadline-submit-assignment-title">{deadline.title}</h3>
                  <div className="deadline-submit-meta">
                    <span className="deadline-submit-pill">{deadline.course_code}</span>
                    <span className="deadline-submit-due-line">
                      <CalendarGlyph />
                      Due {formatDueDate(deadline.due_date)}
                    </span>
                    {typeof deadline.points === 'number' && (
                      <span className="deadline-submit-pill deadline-submit-pill--points">
                        {deadline.points} pts
                      </span>
                    )}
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

                {(deadline.description ||
                  deadline.submission_params ||
                  deadline.grading_criteria ||
                  attachments.length > 0) && (
                  <div className="deadline-submit-details">
                    {deadline.description && (
                      <section className="deadline-submit-details-section">
                        <h4 className="deadline-submit-details-title">Description</h4>
                        <p className="deadline-submit-details-body">{deadline.description}</p>
                      </section>
                    )}
                    {deadline.submission_params && (
                      <section className="deadline-submit-details-section">
                        <h4 className="deadline-submit-details-title">Submission parameters</h4>
                        <p className="deadline-submit-details-body">{deadline.submission_params}</p>
                      </section>
                    )}
                    {deadline.grading_criteria && (
                      <section className="deadline-submit-details-section">
                        <h4 className="deadline-submit-details-title">Grading criteria</h4>
                        <p className="deadline-submit-details-body">{deadline.grading_criteria}</p>
                      </section>
                    )}
                    {attachments.length > 0 && (
                      <section className="deadline-submit-details-section">
                        <h4 className="deadline-submit-details-title">
                          Attachments from your instructor
                        </h4>
                        <ul className="deadline-submit-attachments">
                          {attachments.map((a) => (
                            <li key={a.id} className="deadline-submit-attachment">
                              <div className="deadline-submit-attachment-main">
                                <span className="deadline-submit-attachment-name">
                                  {a.original_filename}
                                </span>
                                <span className="deadline-submit-attachment-meta">
                                  {formatBytes(a.file_size)}
                                  {a.mime_type ? ` · ${a.mime_type}` : ''}
                                </span>
                              </div>
                              <div className="deadline-submit-attachment-actions">
                                <a
                                  className="deadline-submit-attachment-link"
                                  href={`${getApiBase()}/assignment_attachments.php?download=${encodeURIComponent(a.id)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  Open
                                </a>
                                <button
                                  type="button"
                                  className="deadline-submit-attachment-link deadline-submit-attachment-link--btn"
                                  onClick={() => {
                                    const href = `${getApiBase()}/assignment_attachments.php?download=${encodeURIComponent(a.id)}`
                                    void (async () => {
                                      try {
                                        const res = await fetch(href, { credentials: 'include', cache: 'no-store' })
                                        if (!res.ok) throw new Error('download failed')
                                        const blob = await res.blob()
                                        const u = URL.createObjectURL(blob)
                                        const link = document.createElement('a')
                                        link.href = u
                                        link.download = a.original_filename || 'attachment'
                                        document.body.appendChild(link)
                                        link.click()
                                        link.remove()
                                        URL.revokeObjectURL(u)
                                      } catch {
                                        window.open(href, '_blank', 'noopener,noreferrer')
                                      }
                                    })()
                                  }}
                                >
                                  Download
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </div>
                )}

                {submission && (
                  <div className="deadline-submit-status" role="region" aria-label="Current submission">
                    <div className="deadline-submit-status-head">
                      <FileGlyph />
                      <strong>Current submission</strong>
                    </div>
                    <p className="deadline-submit-status-file">
                      {submission.original_filename}{' '}
                      <span className="deadline-submit-muted">({formatBytes(submission.file_size)})</span>
                    </p>
                    {submission.submitted_at && (
                      <p className="deadline-submit-status-time deadline-submit-muted">
                        Submitted {formatDueDate(submission.submitted_at)}
                      </p>
                    )}
                    {submission.comment ? (
                      <div className="deadline-submit-status-comment">
                        <span className="deadline-submit-status-comment-label">Your note</span>
                        <p className="deadline-submit-status-comment-text">{submission.comment}</p>
                      </div>
                    ) : null}
                    <div className="deadline-submit-own-pdf-actions">
                      <button
                        type="button"
                        className="deadline-submit-attachment-link deadline-submit-attachment-link--btn"
                        onClick={() => void handleDownloadOwnSubmission()}
                      >
                        Download your PDF
                      </button>
                      <a
                        className="deadline-submit-attachment-link deadline-submit-attachment-link--secondary"
                        href={`${getApiBase()}/student_submission_file.php?deadline_id=${encodeURIComponent(deadlineId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open PDF in new tab
                      </a>
                    </div>
                    {submissionPreviewError && (
                      <p className="deadline-submit-banner deadline-submit-banner-error" role="alert" style={{ marginTop: 12 }}>
                        {submissionPreviewError}
                      </p>
                    )}
                    {submissionPreviewBlobUrl && (
                      <div className="deadline-submit-pdf-preview-wrap" aria-label="Your submitted PDF">
                        <iframe title="Your submitted PDF" className="deadline-submit-pdf-preview-frame" src={submissionPreviewBlobUrl} />
                      </div>
                    )}
                  </div>
                )}
              </section>

              {showUploadForm && (
                <section className="deadline-submit-panel deadline-submit-panel--form" aria-labelledby="deadline-form-heading">
                  <h2 id="deadline-form-heading" className="deadline-submit-panel-title">
                    Upload &amp; notes
                  </h2>
                  <form className="deadline-submit-form" onSubmit={handleSubmit}>
                    <div className="deadline-submit-field">
                      <span className="deadline-submit-label" id="file-label">
                        PDF file <span className="deadline-submit-required">*</span>
                      </span>
                      <input
                        id="submission-file"
                        ref={fileInputRef}
                        type="file"
                        className="deadline-submit-file-input"
                        accept=".pdf"
                        onChange={handleFileChange}
                        aria-labelledby="file-label"
                      />
                      <button
                        type="button"
                        className="deadline-submit-file-trigger"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <span className="deadline-submit-file-trigger-icon" aria-hidden>
                          <FileGlyph />
                        </span>
                        <span className="deadline-submit-file-trigger-text">
                          {selectedFile ? 'Change PDF' : 'Choose PDF'}
                        </span>
                        <span className="deadline-submit-file-trigger-hint">Max 25 MB · .pdf only</span>
                      </button>
                      {selectedFile && (
                        <p className="deadline-submit-selected" role="status">
                          Selected <strong>{selectedFile.name}</strong> · {formatBytes(selectedFile.size)}
                        </p>
                      )}
                    </div>

                    <div className="deadline-submit-field">
                      <label className="deadline-submit-label" htmlFor="submission-comment">
                        Comments for instructor <span className="deadline-submit-optional">(optional)</span>
                      </label>
                      <textarea
                        id="submission-comment"
                        className="deadline-submit-textarea"
                        rows={4}
                        maxLength={COMMENT_MAX}
                        value={comment}
                        onChange={(ev) => setComment(ev.target.value)}
                        placeholder="Add context, questions, or anything your instructor should know alongside this PDF."
                        spellCheck="true"
                      />
                      <div className="deadline-submit-char-count" aria-live="polite">
                        {commentRemaining} characters left
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="deadline-submit-button"
                      disabled={!selectedFile || uploading}
                      aria-busy={uploading}
                    >
                      {uploading ? 'Submitting…' : submission ? 'Replace submission' : 'Submit assignment'}
                    </button>
                  </form>
                </section>
              )}
            </div>
          )}
        </div>
      </main>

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
            <button type="button" className="deadline-submit-modal-btn" onClick={() => setSuccessModalOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
