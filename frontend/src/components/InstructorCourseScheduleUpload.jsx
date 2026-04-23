import React, { useState, useEffect, useRef, useCallback, useId } from 'react'
import './InstructorCourseScheduleUpload.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

const ACCEPT = '.csv,.json,.txt'

function isAllowedScheduleFile(file) {
  if (!file || !file.name) return false
  const n = file.name.toLowerCase()
  return n.endsWith('.csv') || n.endsWith('.json') || n.endsWith('.txt')
}

function UploadTrayIcon() {
  return (
    <svg
      className="instructor-schedule-upload-icon-lg"
      width="56"
      height="56"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <path
        d="M12 16V4m0 0l-4 4m4-4l4 4"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 20h16"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  )
}

function DocumentIconSmall() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="instructor-schedule-btn-doc-icon">
      <path
        d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/**
 * @param {object} props
 * @param {Array<{ id: number, code: string, title: string }>} [props.courses]
 * @param {number|string|null} [props.fixedCourseId]
 * @param {'dashboard'|'course'} [props.hintContext]
 * @param {(course: object) => void} [props.onScheduleUpdated]
 */
export default function InstructorCourseScheduleUpload({
  courses = [],
  fixedCourseId = null,
  hintContext = 'dashboard',
  onScheduleUpdated,
}) {
  const fileInputRef = useRef(null)
  const dragDepth = useRef(0)
  const reactId = useId()
  const fileInputId = `instructor-schedule-file-${reactId.replace(/:/g, '')}`

  const [courseId, setCourseId] = useState(
    fixedCourseId != null ? String(fixedCourseId) : '',
  )
  const [selectedFile, setSelectedFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [isDragging, setIsDragging] = useState(false)

  const singleCourse = fixedCourseId != null
  const isCoursePage = hintContext === 'course'

  useEffect(() => {
    if (singleCourse && fixedCourseId != null) {
      setCourseId(String(fixedCourseId))
      return
    }
    if (courses.length && !courseId) {
      setCourseId(String(courses[0].id))
    }
    if (courses.length && courseId && !courses.some((c) => String(c.id) === String(courseId))) {
      setCourseId(String(courses[0].id))
    }
  }, [courses, courseId, fixedCourseId, singleCourse])

  const pickFile = useCallback((file) => {
    if (!file) return
    if (!isAllowedScheduleFile(file)) {
      setError('Please use a CSV, JSON, or TXT file for your course meeting schedule.')
      setSuccess(null)
      return
    }
    setSelectedFile(file)
    setError(null)
    setSuccess(null)
  }, [])

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    pickFile(file)
    e.target.value = ''
  }

  const handleDrop = (e) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepth.current = 0
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    pickFile(file)
  }

  const handleDragEnter = (e) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepth.current += 1
    setIsDragging(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepth.current -= 1
    if (dragDepth.current <= 0) {
      dragDepth.current = 0
      setIsDragging(false)
    }
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleUpload = async () => {
    if (!courseId) {
      setError('Select a course.')
      return
    }
    if (!selectedFile) {
      setError('Choose a CSV, JSON, or TXT file for your course meeting schedule.')
      return
    }

    const base = getApiBase()
    const formData = new FormData()
    formData.append('course_id', courseId)
    formData.append('file', selectedFile)

    setUploading(true)
    setError(null)
    setSuccess(null)

    try {
      const res = await fetch(`${base}/course_schedule_upload.php`, {
        method: 'POST',
        body: formData,
        credentials: 'include'
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.message || `Upload failed (${res.status})`)
      }
      setSuccess(
        hintContext === 'course'
          ? 'Course meeting schedule updated. This tab will close; your dashboard weekly course meeting schedule will update.'
          : 'Course meeting schedule updated. The grid below reflects your upload.',
      )
      if (data.course && typeof onScheduleUpdated === 'function') {
        onScheduleUpdated({
          ...data.course,
          meeting_schedule_file_uploaded: true,
        })
      }
      setSelectedFile(null)
    } catch (err) {
      setError(err.message || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  if (!singleCourse && courses.length === 0) {
    return null
  }

  const rootClass =
    'instructor-course-schedule-upload' +
    (isCoursePage ? ' instructor-course-schedule-upload--course' : '')

  return (
    <section className={rootClass} aria-labelledby="instructor-schedule-upload-title">
      <div className="instructor-schedule-upload-header">
        <h2 id="instructor-schedule-upload-title" className="instructor-schedule-page-title">
          Upload Your Course Meeting Schedule
        </h2>
        <p className="instructor-schedule-page-subtitle">
          {isCoursePage
            ? 'Import your academic course meeting schedule from CSV, JSON, or TXT files'
            : 'Use a file with weekly meeting days and times. The weekly course meeting schedule below updates after a successful upload.'}
        </p>
      </div>

      {!singleCourse && (
        <div className="instructor-schedule-course-row">
          <label className="instructor-schedule-course-label" htmlFor="instructor-schedule-course">
            Course
          </label>
          <select
            id="instructor-schedule-course"
            className="instructor-schedule-course-select"
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            disabled={uploading}
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="instructor-schedule-card">
        <div
          className={`instructor-schedule-dropzone${isDragging ? ' instructor-schedule-dropzone--active' : ''}`}
          onDrop={handleDrop}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          role="presentation"
        >
          <label
            className="instructor-schedule-dropzone-inner"
            htmlFor={fileInputId}
          >
            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              accept={ACCEPT}
              className="instructor-schedule-sr-only"
              aria-label="Choose course meeting schedule file"
              onChange={handleFileChange}
              disabled={uploading}
            />
            <UploadTrayIcon />
            <span className="instructor-schedule-dropzone-heading">Upload Your Course Meeting Schedule</span>
            <span className="instructor-schedule-dropzone-line">
              Drag and drop your course meeting schedule file here, or click to browse
            </span>
            <span className="instructor-schedule-choose-btn">
              <DocumentIconSmall />
              Choose File
            </span>
            <span className="instructor-schedule-supported-line">Supported formats: CSV, JSON, TXT</span>
          </label>
        </div>
      </div>

      {selectedFile && (
        <div className="instructor-schedule-selected-row">
          <p className="instructor-schedule-selected-name">
            <span className="instructor-schedule-selected-label">Selected:</span> {selectedFile.name}
          </p>
          <button
            type="button"
            className="instructor-schedule-submit-btn"
            onClick={handleUpload}
            disabled={uploading}
          >
            {uploading ? 'Uploading…' : 'Upload course meeting schedule'}
          </button>
        </div>
      )}

      {error && <p className="instructor-schedule-alert instructor-schedule-alert--error" role="alert">{error}</p>}
      {success && (
        <p className="instructor-schedule-alert instructor-schedule-alert--success" role="status">
          {success}
        </p>
      )}

      <details className="instructor-schedule-format-details">
        <summary>Course meeting schedule file format reference</summary>
        <div className="instructor-schedule-format-body">
          <p className="instructor-schedule-format-intro">
            Use these column or key names in your <strong>course meeting schedule</strong> file (names match the upload API):
          </p>
          <p>
            <strong>CSV:</strong> columns <code>schedule_days</code>, <code>start</code>, <code>end</code> — e.g.{' '}
            <code>Mon,Wed</code>, <code>10:00 AM</code>, <code>11:15 AM</code>
          </p>
          <p>
            <strong>JSON:</strong> <code>schedule_days</code> (array or comma string), <code>schedule_start</code>,{' '}
            <code>schedule_end</code>
          </p>
        </div>
      </details>
    </section>
  )
}
