import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import AppNav from '../components/AppNav'
import './MyPerformance.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

// Fallback when API returns no weekly_load
const WEEK_LOAD = { Mon: 1, Tue: 1, Wed: 1, Thu: 0.5, Fri: 0.15, Sat: 1, Sun: 1 }

const INSTRUCTOR_EMAILS = ['testinstructor@example.com', 'instructor@example.com']
const isInstructor = (role, email) =>
  role === 'instructor' || (email && INSTRUCTOR_EMAILS.includes(email.toLowerCase()))

// Map workload_level to bar width (0-100)
const workloadBarWidth = (level) => {
  if (level === 'High') return 85
  if (level === 'Moderate') return 50
  return 15
}

// Map stress_trend to bar width (0-100)
const stressBarWidth = (trend) => {
  if (trend === 'Rising') return 85
  return 50
}

export default function MyPerformance() {
  const navigate = useNavigate()
  const [userEmail, setUserEmail] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [performanceData, setPerformanceData] = useState(null)
  const [perfLoading, setPerfLoading] = useState(true)
  const [perfError, setPerfError] = useState(null)
  const [selectedDay, setSelectedDay] = useState(null)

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
        if (data?.success && data?.user) {
          setUserEmail(data.user.email)
          setUserRole(data.user.role ?? null)
        }
      })
      .catch(() => {
        if (!navigated) navigate('/login')
      })
      .finally(() => {
        if (!navigated) setAuthChecked(true)
      })
  }, [navigate])

  useEffect(() => {
    if (!authChecked) return
    const base = getApiBase()
    setPerfLoading(true)
    setPerfError(null)
    fetch(`${base}/student_performance.php`, { credentials: 'include' })
      .then((res) => {
        if (res.status === 401) {
          navigate('/login')
          return null
        }
        if (!res.ok) throw new Error('Failed to load performance data')
        return res.json()
      })
      .then((data) => {
        if (data?.success) setPerformanceData(data)
      })
      .catch((err) => setPerfError(err.message))
      .finally(() => setPerfLoading(false))
  }, [authChecked, navigate])

  if (!authChecked) {
    return (
      <div className="myperf-root">
        <p className="myperf-loading">Loading…</p>
      </div>
    )
  }

  const summary = performanceData?.summary ?? {}
  const weeklyLoad = performanceData?.weekly_load ?? []
  const loadByDay = weeklyLoad.length > 0
    ? Object.fromEntries(weeklyLoad.map((d) => [d.day, d.load ?? 0]))
    : WEEK_LOAD
  const stressByDay = weeklyLoad.length > 0
    ? Object.fromEntries(weeklyLoad.map((d) => [d.day, d.stress_level ?? 'Low']))
    : Object.fromEntries(
        ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
          const load = loadByDay[day] ?? 0
          const level = load >= 0.8 ? 'High' : load >= 0.3 ? 'Medium' : 'Low'
          return [day, level]
        })
      )
  const completionRate = summary.completion_rate ?? 0.82
  const workloadLevel = summary.workload_level ?? 'Moderate'
  const stressTrend = summary.stress_trend ?? 'Stable'

  return (
    <div className="myperf-root">
      <AppNav userEmail={userEmail} activePage="my-performance" />

      <main className="myperf-main">
        <p className="myperf-intro">
          {isInstructor(userRole, userEmail)
            ? 'A general overview of student workload trends across your courses. This page provides high-level insights, not detailed analytics.'
            : 'This is your progress. Track your workload trends and completion rates across your courses.'}
        </p>

        {perfLoading && (
          <p className="myperf-loading">Loading performance data…</p>
        )}
        {perfError && (
          <p className="myperf-error" role="alert">Failed to load performance data. {perfError}</p>
        )}
        {!perfLoading && !perfError && (
        <div className="myperf-grid">
          <div className="myperf-card">
            <h3 className="myperf-card-title">Weekly Workload Trend</h3>
            <p className="myperf-chart-hint">Click a day to view aggregated stress level</p>
            <div className="myperf-week-markers">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
                const load = loadByDay[day] ?? WEEK_LOAD[day] ?? 0
                const isSelected = selectedDay === day
                return (
                  <button
                    key={day}
                    type="button"
                    className={`myperf-marker myperf-marker-btn ${isSelected ? 'myperf-marker-selected' : ''}`}
                    onClick={() => setSelectedDay(selectedDay === day ? null : day)}
                    aria-pressed={isSelected}
                    aria-label={`${day} - click to view stress level`}
                  >
                    <div
                      className="myperf-week-dot"
                      style={{ transform: `scale(${0.4 + load * 0.6})`, opacity: 0.3 + load * 0.7 }}
                    />
                    <span className="myperf-marker-label">{day}</span>
                  </button>
                )
              })}
            </div>
            {selectedDay && (
              <div className="myperf-day-stress" role="status">
                <strong>{selectedDay}:</strong>{' '}
                {isInstructor(userRole, userEmail)
                  ? <>Aggregated stress level for your students is <strong>{stressByDay[selectedDay] ?? 'Low'}</strong></>
                  : <>Aggregated stress level across enrolled students is <strong>{stressByDay[selectedDay] ?? 'Low'}</strong></>
                }
              </div>
            )}
            <div className="myperf-load-row">
              <span className="myperf-load-label">Load:</span>
              <div className="myperf-load-bar-wrap">
                <div className="myperf-load-bar">
                  <div className="myperf-load-fill" style={{ width: `${Math.round(completionRate * 100)}%` }} />
                </div>
                <div className="myperf-load-labels">
                  <span>Low</span>
                  <span>High</span>
                </div>
              </div>
            </div>
          </div>

          <div className="myperf-card">
            <h3 className="myperf-card-title">Overall Status</h3>
            <div className="myperf-status-list">
              <div className="myperf-status-item">
                <span className="myperf-status-label">Overall Workload Level</span>
                <div className="myperf-status-bar-wrap">
                  <div className="myperf-status-bar">
                    <div className="myperf-status-fill" style={{ width: `${workloadBarWidth(workloadLevel)}%` }} />
                  </div>
                </div>
                <span className="myperf-status-value">{workloadLevel}</span>
              </div>
              <div className="myperf-status-item">
                <span className="myperf-status-label">Current Stress Trend</span>
                <div className="myperf-status-bar-wrap">
                  <div className="myperf-status-bar">
                    <div className="myperf-status-fill" style={{ width: `${stressBarWidth(stressTrend)}%` }} />
                  </div>
                </div>
                <span className="myperf-status-value">{stressTrend}</span>
              </div>
              <div className="myperf-status-item">
                <span className="myperf-status-label">Average Completion Rate</span>
                <div className="myperf-status-bar-wrap">
                  <div className="myperf-status-bar">
                    <div className="myperf-status-fill" style={{ width: `${Math.round(completionRate * 100)}%` }} />
                  </div>
                </div>
                <span className="myperf-status-value">{Math.round(completionRate * 100)}%</span>
              </div>
            </div>
          </div>

          <div className="myperf-card myperf-card-wide">
            <h3 className="myperf-card-title myperf-guide-title">
              <svg className="myperf-info-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
                <path d="M12 16v-4M12 8h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Interpretation Guide
            </h3>
            <div className="myperf-guide-content">
              {isInstructor(userRole, userEmail) ? (
                <>
                  <p>
                    This overview aggregates workload patterns across all students in your courses. Use these indicators to identify potential periods of high workload intensity.
                  </p>
                  <p>
                    <strong>{workloadLevel} workload</strong> suggests students are managing their coursework comfortably. Consider individual check-ins if trends shift significantly. The weekly trend visualization shows daily activity levels, where filled circles indicate higher engagement and empty circles suggest lighter workload days.
                  </p>
                  <p className="myperf-guide-note">
                    <em>Note:</em> These metrics are aggregated across all enrolled students and provide general guidance rather than individual student performance data.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    This overview shows your workload patterns and progress across your enrolled courses. Use these indicators to track your activity levels and completion rates.
                  </p>
                  <p>
                    <strong>{workloadLevel} workload</strong> suggests you are managing your coursework comfortably. The weekly trend visualization shows your daily activity levels, where filled circles indicate higher engagement and empty circles suggest lighter workload days.
                  </p>
                  <p className="myperf-guide-note">
                    <em>Note:</em> These metrics reflect your individual progress and provide guidance for managing your coursework.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
        )}
      </main>
    </div>
  )
}
