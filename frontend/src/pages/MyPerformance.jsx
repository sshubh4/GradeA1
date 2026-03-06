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

// Weekly workload: Mon,Tue,Wed,Sat,Sun = high; Thu = medium; Fri = low
const WEEK_LOAD = { Mon: 1, Tue: 1, Wed: 1, Thu: 0.5, Fri: 0.15, Sat: 1, Sun: 1 }

const INSTRUCTOR_EMAILS = ['testinstructor@example.com', 'instructor@example.com']
const isInstructor = (role, email) =>
  role === 'instructor' || (email && INSTRUCTOR_EMAILS.includes(email.toLowerCase()))

export default function MyPerformance() {
  const navigate = useNavigate()
  const [userEmail, setUserEmail] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)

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

  if (!authChecked) {
    return (
      <div className="myperf-root">
        <p className="myperf-loading">Loading…</p>
      </div>
    )
  }

  return (
    <div className="myperf-root">
      <AppNav userEmail={userEmail} activePage="my-performance" />

      <main className="myperf-main">
        <p className="myperf-intro">
          {isInstructor(userRole, userEmail)
            ? 'A general overview of student workload trends across your courses. This page provides high-level insights, not detailed analytics.'
            : 'This is your progress. Track your workload trends and completion rates across your courses.'}
        </p>

        <div className="myperf-grid">
          <div className="myperf-card">
            <h3 className="myperf-card-title">Weekly Workload Trend</h3>
            <div className="myperf-week-markers">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                <div key={day} className="myperf-marker">
                  <div
                    className="myperf-week-dot"
                    style={{ transform: `scale(${0.4 + WEEK_LOAD[day] * 0.6})`, opacity: 0.3 + WEEK_LOAD[day] * 0.7 }}
                  />
                  <span className="myperf-marker-label">{day}</span>
                </div>
              ))}
            </div>
            <div className="myperf-load-row">
              <span className="myperf-load-label">Load:</span>
              <div className="myperf-load-bar-wrap">
                <div className="myperf-load-bar">
                  <div className="myperf-load-fill" style={{ width: '72%' }} />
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
                    <div className="myperf-status-fill" style={{ width: '62%' }} />
                  </div>
                </div>
                <span className="myperf-status-value">Moderate</span>
              </div>
              <div className="myperf-status-item">
                <span className="myperf-status-label">Current Stress Trend</span>
                <div className="myperf-status-bar-wrap">
                  <div className="myperf-status-bar">
                    <div className="myperf-status-fill" style={{ width: '82%' }} />
                  </div>
                </div>
                <span className="myperf-status-value">Stable</span>
              </div>
              <div className="myperf-status-item">
                <span className="myperf-status-label">Average Completion Rate</span>
                <div className="myperf-status-bar-wrap">
                  <div className="myperf-status-bar">
                    <div className="myperf-status-fill" style={{ width: '82%' }} />
                  </div>
                </div>
                <span className="myperf-status-value">82%</span>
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
                    <strong>Moderate workload</strong> suggests students are managing their coursework comfortably. Consider individual check-ins if trends shift significantly. The weekly trend visualization shows daily activity levels, where filled circles indicate higher engagement and empty circles suggest lighter workload days.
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
                    <strong>Moderate workload</strong> suggests you are managing your coursework comfortably. The weekly trend visualization shows your daily activity levels, where filled circles indicate higher engagement and empty circles suggest lighter workload days.
                  </p>
                  <p className="myperf-guide-note">
                    <em>Note:</em> These metrics reflect your individual progress and provide guidance for managing your coursework.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
