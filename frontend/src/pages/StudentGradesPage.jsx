import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import AppNav from '../components/AppNav'
import { isInstructor } from '../utils/userRole'
import './StudentGradesPage.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

const toCourseSlug = (courseCode, courseTitle) => {
  const codePart = String(courseCode || '').replace(/[^a-zA-Z0-9]/g, '')
  const titlePart = String(courseTitle || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return [codePart, titlePart].filter(Boolean).join('-')
}

function formatScore(item) {
  if (typeof item?.grade !== 'number') return 'Not graded yet'
  const maxGrade = typeof item?.max_grade === 'number' && item.max_grade > 0 ? item.max_grade : 100
  return `${item.grade}/${maxGrade}`
}

function formatPercent(item) {
  if (typeof item?.grade !== 'number') return '—'
  const maxGrade = typeof item?.max_grade === 'number' && item.max_grade > 0 ? item.max_grade : 100
  return `${Math.round((item.grade / maxGrade) * 100)}%`
}

function itemTypeLabel(item) {
  return String(item?.event_kind || '').toLowerCase() === 'exam' ? 'Exam' : 'Assignment'
}

export default function StudentGradesPage() {
  const { courseSlug } = useParams()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [userEmail, setUserEmail] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [course, setCourse] = useState(null)
  const [rows, setRows] = useState([])

  useEffect(() => {
    const normalizedSlug = String(courseSlug || '').trim()
    if (!normalizedSlug) {
      setError('Invalid course.')
      setLoading(false)
      return
    }

    const base = getApiBase()
    const ac = new AbortController()
    const opts = { credentials: 'include', signal: ac.signal, cache: 'no-store' }

    setLoading(true)
    setError(null)
    Promise.all([fetch(`${base}/me.php`, opts), fetch(`${base}/courses.php`, opts)])
      .then(async ([meRes, coursesRes]) => {
        if (meRes.status === 401 || coursesRes.status === 401) {
          navigate('/login')
          return
        }

        const meData = meRes.ok ? await meRes.json().catch(() => null) : null
        if (meData?.success && meData?.user) {
          setUserEmail(meData.user.email ?? null)
          setUserRole(meData.user.role ?? null)
          if (isInstructor(meData.user.role, meData.user.email)) {
            navigate(`/course/${normalizedSlug}`)
            return
          }
        }

        if (!coursesRes.ok) {
          setError(`Failed to load courses (${coursesRes.status}).`)
          return
        }

        const coursesData = await coursesRes.json().catch(() => ({}))
        const courses = coursesData?.success ? coursesData.courses || [] : []
        const matchedCourse = courses.find(
          (c) => toCourseSlug(c.code, c.title).toLowerCase() === normalizedSlug.toLowerCase(),
        )
        if (!matchedCourse?.id) {
          setError('Course not found.')
          return
        }
        setCourse(matchedCourse)

        const deadlinesRes = await fetch(`${base}/deadlines.php?course_id=${matchedCourse.id}`, opts)
        if (deadlinesRes.status === 401) {
          navigate('/login')
          return
        }
        if (!deadlinesRes.ok) {
          setError(`Failed to load grades (${deadlinesRes.status}).`)
          return
        }
        const deadlinesData = await deadlinesRes.json().catch(() => ({}))
        const combined = [
          ...(Array.isArray(deadlinesData?.course_assignments) ? deadlinesData.course_assignments : []),
          ...(Array.isArray(deadlinesData?.deadlines) ? deadlinesData.deadlines : []),
        ]
        const seen = new Set()
        const deduped = combined.filter((item) => {
          const key = `${String(item?.title || '').trim()}\0${item?.due_date_iso || ''}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
        deduped.sort(
          (a, b) => new Date(a?.due_date_iso || 0).getTime() - new Date(b?.due_date_iso || 0).getTime(),
        )
        setRows(deduped)
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') setError(err?.message || 'Failed to load grades.')
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false)
      })

    return () => ac.abort()
  }, [courseSlug, navigate])

  return (
    <div className="student-grades-root">
      <AppNav userEmail={userEmail} activePage="homepage" brandMobileLabel={course?.code || 'Grades'} />
      <main className="student-grades-main">
        <button type="button" className="student-grades-back" onClick={() => navigate(`/course/${courseSlug}`)}>
          Back to Course
        </button>
        <h1 className="student-grades-title">Student Grades</h1>
        {course && (
          <p className="student-grades-subtitle">
            {course.code}: {course.title}
          </p>
        )}

        {loading && <p className="student-grades-status">Loading grades...</p>}
        {!loading && error && <p className="student-grades-error">{error}</p>}

        {!loading && !error && (
          <>
            {rows.length === 0 ? (
              <p className="student-grades-status">No assignments or exams found for this course.</p>
            ) : (
              <>
                <div className="student-grades-table-wrap">
                  <table className="student-grades-table">
                    <thead>
                      <tr>
                        <th>Title</th>
                        <th>Type</th>
                        <th>Due Date</th>
                        <th>Score</th>
                        <th>Percent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((item) => (
                        <tr key={`${item.id}-${item.due_date_iso || ''}-${item.title || ''}`}>
                          <td>{item.title || 'Untitled'}</td>
                          <td>{itemTypeLabel(item)}</td>
                          <td>{item.date || '—'}</td>
                          <td>{formatScore(item)}</td>
                          <td>{formatPercent(item)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="student-grades-mobile-list">
                  {rows.map((item) => (
                    <article
                      key={`mobile-${item.id}-${item.due_date_iso || ''}-${item.title || ''}`}
                      className="student-grades-mobile-card"
                    >
                      <h3 className="student-grades-mobile-title">{item.title || 'Untitled'}</h3>
                      <div className="student-grades-mobile-grid">
                        <p>
                          <span>Type</span>
                          <strong>{itemTypeLabel(item)}</strong>
                        </p>
                        <p>
                          <span>Due Date</span>
                          <strong>{item.date || '—'}</strong>
                        </p>
                        <p>
                          <span>Score</span>
                          <strong>{formatScore(item)}</strong>
                        </p>
                        <p>
                          <span>Percent</span>
                          <strong>{formatPercent(item)}</strong>
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </main>
    </div>
  )
}
