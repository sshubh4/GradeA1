import React, { useState, useEffect } from 'react'
import './InstructorCourseScheduleUpload.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

const ACCEPT = '.csv,.json,.txt'

/**
 * @param {object} props
 * @param {Array<{ id: number, code: string, title: string }>} props.courses
 * @param {(course: object) => void} props.onScheduleUpdated
 */
export default function InstructorCourseScheduleUpload({ courses = [], onScheduleUpdated }) {
  const [courseId, setCourseId] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)

  useEffect(() => {
    if (courses.length && !courseId) {
      setCourseId(String(courses[0].id))
    }
    if (courses.length && courseId && !courses.some((c) => String(c.id) === String(courseId))) {
      setCourseId(String(courses[0].id))
    }
  }, [courses, courseId])

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      setError(null)
      setSuccess(null)
    }
    e.target.value = ''
  }

  const handleUpload = async () => {
    if (!courseId) {
      setError('Select a course.')
      return
    }
    if (!selectedFile) {
      setError('Choose a CSV, JSON, or TXT file.')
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
      setSuccess('Schedule updated. The grid below reflects your upload.')
      if (data.course && typeof onScheduleUpdated === 'function') {
        onScheduleUpdated(data.course)
      }
      setSelectedFile(null)
    } catch (err) {
      setError(err.message || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  if (courses.length === 0) {
    return null
  }

  return (
    <section className="instructor-course-schedule-upload" aria-labelledby="instructor-schedule-upload-title">
      <h2 id="instructor-schedule-upload-title" className="instructor-course-schedule-upload-title">
        Upload course meeting schedule
      </h2>
      <p className="instructor-course-schedule-upload-hint">
        Use a file with weekly meeting days and times. The weekly schedule below updates as soon as the upload succeeds.
      </p>
      <div className="instructor-course-schedule-upload-row">
        <label className="instructor-course-schedule-upload-label" htmlFor="instructor-schedule-course">
          Course
        </label>
        <select
          id="instructor-schedule-course"
          className="instructor-course-schedule-upload-select"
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
      <div className="instructor-course-schedule-upload-row">
        <input
          type="file"
          accept={ACCEPT}
          className="instructor-course-schedule-upload-input"
          aria-label="Schedule file"
          onChange={handleFileChange}
          disabled={uploading}
        />
        <button
          type="button"
          className="instructor-course-schedule-upload-btn"
          onClick={handleUpload}
          disabled={uploading || !selectedFile}
        >
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
      </div>
      {selectedFile && (
        <p className="instructor-course-schedule-upload-file">Selected: {selectedFile.name}</p>
      )}
      {error && <p className="instructor-course-schedule-upload-error" role="alert">{error}</p>}
      {success && <p className="instructor-course-schedule-upload-success" role="status">{success}</p>}
      <p className="instructor-course-schedule-upload-formats">
        <strong>CSV:</strong> columns <code>schedule_days</code>, <code>start</code>, <code>end</code> — e.g.{' '}
        <code>Mon,Wed</code>, <code>10:00 AM</code>, <code>11:15 AM</code>
        <br />
        <strong>JSON:</strong> <code>schedule_days</code> (array or comma string), <code>schedule_start</code>,{' '}
        <code>schedule_end</code>
      </p>
    </section>
  )
}
