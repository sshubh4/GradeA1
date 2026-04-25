import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import AppNav from '../components/AppNav'
import { isInstructor } from '../utils/userRole'
import './MyPerformance.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

const DAILY_GOAL_MINUTES = 180

const EMPTY_WEEK_LOAD = () =>
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => ({
    day,
    load: 0,
    stress_level: 'Low',
  }))

function priorityForDeadline(d) {
  if (!d?.due_date_iso) return 'low'
  const days = (new Date(d.due_date_iso).getTime() - Date.now()) / 86400000
  if (days <= 1) return 'high'
  if (days <= 3) return 'medium'
  return 'low'
}

function activityBlockClass(label) {
  const s = (label || '').toLowerCase()
  if (s.includes('lecture')) return 'myperf-act-block--lecture'
  if (s.includes('project')) return 'myperf-act-block--project'
  if (s.includes('homework') || s.includes('assign')) return 'myperf-act-block--hw'
  return 'myperf-act-block--study'
}

/** Calendar pill type for reference stylesheet */
function calActivityType(label) {
  const s = (label || '').toLowerCase()
  if (s.includes('lecture') || s.includes('class')) return 'class'
  if (s.includes('assign') || s.includes('homework')) return 'assignment'
  if (s.includes('project')) return 'project'
  return 'study'
}

function logCategoryClass(label) {
  const s = (label || '').toLowerCase()
  if (s.includes('assign')) return 'myperf-log-tag--assign'
  if (s.includes('project')) return 'myperf-log-tag--project'
  return 'myperf-log-tag--study'
}

function priorityLabel(pr) {
  if (pr === 'high') return 'HIGH'
  if (pr === 'medium') return 'MED'
  return 'LOW'
}

function localMondayYmd(ref = new Date()) {
  const d = new Date(ref)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  const offset = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + offset)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const da = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${da}`
}

function addDaysToYmd(ymd, delta) {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + delta)
  const yy = dt.getFullYear()
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

function workloadBarWidth(level) {
  if (level === 'High') return 85
  if (level === 'Moderate') return 50
  return 15
}

function stressBarWidth(trend) {
  if (trend === 'Rising') return 85
  return 50
}

function filterDeadlinesWithinDays(deadlines, days) {
  const now = Date.now()
  const end = now + days * 86400000
  return deadlines
    .filter((x) => {
      if (x.status !== 'upcoming' || !x.due_date_iso) return false
      const t = new Date(x.due_date_iso).getTime()
      return t >= now && t <= end
    })
    .sort((a, b) => new Date(a.due_date_iso) - new Date(b.due_date_iso))
}

function todayYmdLocal() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const da = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${da}`
}

function formatCalDayHeader(ymd) {
  const [y, mo, da] = ymd.split('-').map(Number)
  const d = new Date(y, mo - 1, da)
  const wk = d.toLocaleDateString('en-US', { weekday: 'short' })
  const mon = d.toLocaleDateString('en-US', { month: 'short' })
  return { weekday: wk, rest: `${mon} ${da}` }
}

function formatLogRowDate(ymd) {
  const [y, mo, d] = ymd.split('-').map(Number)
  const dt = new Date(y, mo - 1, d)
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

function formatYmdReadable(ymd) {
  if (!ymd || typeof ymd !== 'string') return ''
  const [y, mo, d] = ymd.split('-').map(Number)
  if (!y || !mo || !d) return ymd
  return new Date(y, mo - 1, d).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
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

  const [deadlines, setDeadlines] = useState([])
  const [studentMainLoading, setStudentMainLoading] = useState(false)
  const [weekStart, setWeekStart] = useState(() => localMondayYmd())
  const [dailyCheckin, setDailyCheckin] = useState(null)
  const [dailyDraftScore, setDailyDraftScore] = useState(null)
  const [dailySaving, setDailySaving] = useState(false)
  const [trackingNote, setTrackingNote] = useState(null)

  const [activityEntries, setActivityEntries] = useState([])
  const [activityLoading, setActivityLoading] = useState(false)
  const [insights, setInsights] = useState(null)

  const [logForm, setLogForm] = useState({
    occurred_date: localMondayYmd(),
    duration_minutes: 30,
    course_code: '',
    deadline_id: '',
    label: 'Study',
    notes: '',
  })
  const [editingLogId, setEditingLogId] = useState(null)
  const [logSaving, setLogSaving] = useState(false)
  const [dailyMoodText, setDailyMoodText] = useState('')
  const [stressCheckinEditing, setStressCheckinEditing] = useState(false)
  const [coursesDropdown, setCoursesDropdown] = useState([])
  const [activityApiError, setActivityApiError] = useState(null)
  const logSectionRef = useRef(null)

  const instructor = isInstructor(userRole, userEmail)

  useEffect(() => {
    const ac = new AbortController()
    const base = getApiBase()
    fetch(`${base}/me.php`, { credentials: 'include', signal: ac.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (ac.signal.aborted) return
        if (data?.success && data?.user) {
          setUserEmail(data.user.email)
          setUserRole(data.user.role ?? null)
        }
      })
      .catch(() => {
        /* Silent: never auto-redirect to /login. The user leaves this page
           only by clicking Logout. */
      })
      .finally(() => {
        if (!ac.signal.aborted) setAuthChecked(true)
      })
    return () => ac.abort()
  }, [navigate])

  useEffect(() => {
    if (!authChecked) return
    const base = getApiBase()
    if (instructor) {
      setPerfLoading(true)
      setPerfError(null)
      fetch(`${base}/student_performance.php`, { credentials: 'include' })
        .then((res) => {
          if (res.status === 401) return null
          if (!res.ok) throw new Error('Failed to load performance data')
          return res.json()
        })
        .then((data) => {
          if (data?.success) setPerformanceData(data)
        })
        .catch((err) => setPerfError(err.message))
        .finally(() => setPerfLoading(false))
      return
    }

    setStudentMainLoading(true)
    setPerfError(null)
    const ac = new AbortController()
    const opts = { credentials: 'include', signal: ac.signal }
    Promise.all([
      fetch(`${base}/deadlines.php`, opts),
      fetch(`${base}/student_performance.php`, opts),
      fetch(`${base}/courses.php`, opts),
    ])
      .then(async ([dRes, pRes, cRes]) => {
        if (ac.signal.aborted) return
        if (dRes.status === 401 || pRes.status === 401 || cRes.status === 401) {
          return
        }
        const dJson = dRes.ok ? await dRes.json().catch(() => ({})) : {}
        const pJson = pRes.ok ? await pRes.json().catch(() => null) : null
        const cJson = cRes.ok ? await cRes.json().catch(() => ({})) : {}
        if (dJson?.success) setDeadlines(dJson.deadlines || [])
        else setDeadlines([])
        if (pJson?.success) setPerformanceData(pJson)
        else setPerformanceData(null)
        if (cJson?.success && Array.isArray(cJson.courses)) setCoursesDropdown(cJson.courses)
        else setCoursesDropdown([])
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setPerfError(err.message || 'Failed to load')
      })
      .finally(() => setStudentMainLoading(false))

    return () => ac.abort()
  }, [authChecked, instructor, navigate])

  const refreshInsightsAndActivity = useCallback(() => {
    if (!authChecked || instructor) return
    const base = getApiBase()
    const sun = addDaysToYmd(weekStart, 6)
    const opts = { credentials: 'include' }
    setActivityLoading(true)
    setActivityApiError(null)
    fetch(`${base}/activity_log.php?start=${encodeURIComponent(weekStart)}&end=${encodeURIComponent(sun)}`, opts)
      .then(async (r) => {
        if (r.status === 401) return null
        if (r.status === 503) {
          setActivityApiError(
            'Activity log is not enabled on this server yet. Your course team can turn this on when the database is ready.',
          )
          setActivityEntries([])
          return null
        }
        const data = await r.json().catch(() => ({}))
        if (!r.ok) {
          setActivityApiError(data?.message || `Could not load activities (${r.status}).`)
          setActivityEntries([])
          return null
        }
        if (data?.success) {
          setActivityEntries(data.entries || [])
        } else {
          setActivityApiError(data?.message || 'Could not load activities.')
          setActivityEntries([])
        }
        return data
      })
      .catch(() => {
        setActivityEntries([])
        setActivityApiError('Network error loading activities.')
      })
      .finally(() => setActivityLoading(false))

    fetch(`${base}/activity_insights.php?week_start=${encodeURIComponent(weekStart)}`, opts)
      .then((r) => r.json())
      .then((data) => {
        if (data?.success) setInsights(data)
      })
      .catch(() => setInsights(null))
  }, [authChecked, instructor, weekStart, navigate])

  const todayYmd = todayYmdLocal()

  useEffect(() => {
    if (!authChecked || instructor) return
    const base = getApiBase()
    const opts = { credentials: 'include' }
    setTrackingNote(null)
    fetch(`${base}/daily_stress.php?date=${encodeURIComponent(todayYmd)}`, opts)
      .then((r) => {
        if (r.status === 503) {
          setTrackingNote(
            'Personal check-in and activity logging are not enabled on this server yet. Your course team can turn this on when the database is updated.',
          )
          return null
        }
        return r.json()
      })
      .then((data) => {
        if (data?.success && data.checkin) {
          setDailyCheckin(data.checkin)
          setDailyDraftScore(data.checkin.score_1_5)
          setDailyMoodText(data.checkin.mood ? String(data.checkin.mood) : '')
          setStressCheckinEditing(false)
        } else {
          setDailyCheckin(null)
          setDailyDraftScore(null)
          setDailyMoodText('')
          setStressCheckinEditing(false)
        }
      })
      .catch(() => {})
  }, [authChecked, instructor, todayYmd])

  useEffect(() => {
    refreshInsightsAndActivity()
  }, [refreshInsightsAndActivity])

  useEffect(() => {
    if (editingLogId) return
    setLogForm((f) => ({ ...f, occurred_date: weekStart }))
  }, [weekStart, editingLogId])

  const upcomingSorted = useMemo(() => {
    const now = Date.now()
    return deadlines
      .filter((x) => x.status === 'upcoming' && x.due_date_iso)
      .sort((a, b) => new Date(a.due_date_iso) - new Date(b.due_date_iso))
      .filter((x) => new Date(x.due_date_iso).getTime() >= now)
  }, [deadlines])

  const nextDeadline = upcomingSorted[0]
  const due7 = useMemo(() => filterDeadlinesWithinDays(deadlines, 7), [deadlines])

  const threeActions = useMemo(() => upcomingSorted.slice(0, 3), [upcomingSorted])

  const riskMessage = useMemo(() => {
    if (insights?.insights?.length) return insights.insights[0]
    const summary = performanceData?.summary ?? {}
    if (summary.workload_level === 'High') return 'High workload: consider blocking focused time and trimming non-urgent tasks.'
    const soon = filterDeadlinesWithinDays(deadlines, 3).length
    if (soon >= 3) return 'Several deadlines in the next 3 days — plan concrete steps for each.'
    return 'Keep logging activity so insights stay accurate for your week.'
  }, [insights, performanceData, deadlines])

  const logCoursesOptions = useMemo(() => {
    const fromApi = coursesDropdown.length > 0 ? coursesDropdown : []
    const fromPerf = performanceData?.courses ?? []
    const raw = fromApi.length > 0 ? fromApi : fromPerf
    const seen = new Set()
    return raw.filter((c) => {
      const code = c?.code
      if (!code || seen.has(code)) return false
      seen.add(code)
      return true
    })
  }, [coursesDropdown, performanceData])

  const todayMinutes = useMemo(
    () =>
      activityEntries
        .filter((e) => e.occurred_date === todayYmd)
        .reduce((acc, e) => acc + (Number(e.duration_minutes) || 0), 0),
    [activityEntries, todayYmd],
  )

  const studyStreakDays = useMemo(() => {
    const dates = new Set(activityEntries.map((e) => e.occurred_date))
    let count = 0
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    for (;;) {
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const da = String(d.getDate()).padStart(2, '0')
      const ymd = `${y}-${m}-${da}`
      if (dates.has(ymd)) {
        count += 1
        d.setDate(d.getDate() - 1)
      } else break
    }
    return count
  }, [activityEntries])

  const weekStats = useMemo(() => {
    const sun = addDaysToYmd(weekStart, 6)
    let totalMin = 0
    let sessions = 0
    const byCourse = {}
    for (const e of activityEntries) {
      if (e.occurred_date < weekStart || e.occurred_date > sun) continue
      const mm = Number(e.duration_minutes) || 0
      totalMin += mm
      sessions += 1
      const c = e.course_code || 'Other'
      byCourse[c] = (byCourse[c] || 0) + mm
    }
    const maxM = Math.max(...Object.values(byCourse), 1)
    const courseKeys = Object.keys(byCourse)
    const avgMin = sessions > 0 ? Math.round(totalMin / sessions) : 0
    return { totalMin, sessions, byCourse, maxM, courseCount: courseKeys.length, avgMin }
  }, [activityEntries, weekStart])

  const weekLogRows = useMemo(() => {
    const sun = addDaysToYmd(weekStart, 6)
    return activityEntries
      .filter((e) => e.occurred_date >= weekStart && e.occurred_date <= sun)
      .sort((a, b) => String(b.occurred_date).localeCompare(String(a.occurred_date)) || Number(b.id) - Number(a.id))
  }, [activityEntries, weekStart])

  const saveDailyStress = () => {
    if (dailyDraftScore == null || dailyDraftScore < 1 || dailyDraftScore > 5) return
    const base = getApiBase()
    setDailySaving(true)
    setTrackingNote(null)
    fetch(`${base}/daily_stress.php`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        score_1_5: dailyDraftScore,
        mood: dailyMoodText.trim().slice(0, 32) || undefined,
        date: todayYmd,
      }),
    })
      .then(async (r) => {
        if (r.status === 503) {
          setTrackingNote(
            'Personal check-in and activity logging are not enabled on this server yet. Your course team can turn this on when the database is updated.',
          )
          return null
        }
        return r.json()
      })
      .then((data) => {
        if (data?.success && data.checkin) {
          setDailyCheckin(data.checkin)
          setStressCheckinEditing(false)
        }
      })
      .finally(() => setDailySaving(false))
  }

  const submitActivityLog = (e) => {
    e.preventDefault()
    const base = getApiBase()
    const body = {
      occurred_date: logForm.occurred_date,
      duration_minutes: Math.min(1440, Math.max(5, parseInt(logForm.duration_minutes, 10) || 30)),
      label: logForm.label.trim() || 'Study',
      notes: logForm.notes.trim() || undefined,
    }
    if (logForm.course_code) body.course_code = logForm.course_code
    const did = parseInt(logForm.deadline_id, 10)
    if (!Number.isNaN(did) && did > 0) body.deadline_id = did

    setLogSaving(true)
    const url = `${base}/activity_log.php`
    const method = editingLogId ? 'PUT' : 'POST'
    const payload = editingLogId ? { id: editingLogId, ...body } : body
    fetch(url, {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(async (r) => {
        if (r.status === 401) return null
        if (r.status === 503) {
          setTrackingNote(
            'Personal check-in and activity logging are not enabled on this server yet. Your course team can turn this on when the database is updated.',
          )
          return null
        }
        const data = await r.json().catch(() => ({}))
        if (!r.ok) {
          setActivityApiError(data?.message || `Could not save activity (${r.status}).`)
          return null
        }
        return data
      })
      .then((data) => {
        if (data?.success) {
          setActivityApiError(null)
          setEditingLogId(null)
          setLogForm({
            occurred_date: weekStart,
            duration_minutes: 30,
            course_code: '',
            deadline_id: '',
            label: 'Study',
            notes: '',
          })
          refreshInsightsAndActivity()
        } else if (data?.message) {
          setActivityApiError(data.message)
        }
      })
      .finally(() => setLogSaving(false))
  }

  const deleteActivityLog = (id) => {
    if (!id || !window.confirm('Delete this activity?')) return
    const base = getApiBase()
    fetch(`${base}/activity_log.php?id=${id}`, { method: 'DELETE', credentials: 'include' }).then(() => {
      setEditingLogId(null)
      refreshInsightsAndActivity()
    })
  }

  const startEditLog = (entry) => {
    setEditingLogId(entry.id)
    setLogForm({
      occurred_date: entry.occurred_date,
      duration_minutes: entry.duration_minutes,
      course_code: entry.course_code || '',
      deadline_id: entry.deadline_id != null ? String(entry.deadline_id) : '',
      label: entry.label || 'Study',
      notes: entry.notes || '',
    })
  }

  const entriesByDate = useMemo(() => {
    const m = {}
    for (const e of activityEntries) {
      if (!m[e.occurred_date]) m[e.occurred_date] = []
      m[e.occurred_date].push(e)
    }
    return m
  }, [activityEntries])

  if (!authChecked) {
    return (
      <div className="myperf-root">
        <p className="myperf-loading">Loading…</p>
      </div>
    )
  }

  const summary = performanceData?.summary ?? {}
  const weeklyLoad =
    Array.isArray(performanceData?.weekly_load) && performanceData.weekly_load.length > 0
      ? performanceData.weekly_load
      : EMPTY_WEEK_LOAD()
  const loadByDay = Object.fromEntries(weeklyLoad.map((d) => [d.day, d.load ?? 0]))
  const stressByDay = Object.fromEntries(weeklyLoad.map((d) => [d.day, d.stress_level ?? 'Low']))
  const completionRate =
    typeof summary.completion_rate === 'number' ? summary.completion_rate : 0
  const workloadLevel = summary.workload_level ?? 'Low'
  const stressTrend = summary.stress_trend ?? 'Stable'
  const workloadBarPct =
    typeof summary.workload_bar_percent === 'number'
      ? Math.min(100, Math.max(0, Math.round(summary.workload_bar_percent)))
      : workloadBarWidth(workloadLevel)
  const stressBarPct =
    typeof summary.stress_bar_percent === 'number'
      ? Math.min(100, Math.max(0, Math.round(summary.stress_bar_percent)))
      : stressBarWidth(stressTrend)

  const weekEnd = addDaysToYmd(weekStart, 6)
  const stressRecorded = !!dailyCheckin && String(dailyCheckin.checkin_date) === String(todayYmd)
  const stressUiLocked = stressRecorded && !stressCheckinEditing

  return (
    <div className="myperf-root myperf-root--ref">
      <AppNav userEmail={userEmail} activePage="my-performance" perfLayout />

      <main className="myperf-main">
        {instructor && (
          <p className="myperf-intro">
            A general overview of student workload trends across your courses. This page provides high-level insights, not
            detailed analytics.
          </p>
        )}

        {instructor && perfLoading && <p className="myperf-loading">Loading performance data…</p>}
        {instructor && perfError && (
          <p className="myperf-error" role="alert">
            Failed to load performance data. {perfError}
          </p>
        )}

        {!instructor && studentMainLoading && <p className="myperf-loading">Loading your dashboard…</p>}
        {!instructor && perfError && !studentMainLoading && (
          <p className="myperf-error" role="alert">
            {perfError}
          </p>
        )}

        {!instructor && !studentMainLoading && !perfError && (
          <>
            {trackingNote && (
              <p className="myperf-tracking-note" role="status">
                {trackingNote}
              </p>
            )}
            {activityApiError && (
              <p className="myperf-tracking-note myperf-tracking-note--warn" role="alert">
                {activityApiError}
              </p>
            )}

            <div className="myperf-app-shell">
            <header className="myperf-page-header myperf-page-header--ref">
              <h1 className="myperf-page-title-ref">My Performance</h1>
              <p className="myperf-page-subtitle-ref">
                Track your academic progress, manage stress, and optimize your study time
              </p>
            </header>

            <div className="myperf-hero-metrics">
              <div className="myperf-metric-card">
                <div className="myperf-metric-icon" aria-hidden>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v6l4 2" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="myperf-metric-body">
                  <span className="myperf-metric-label">Time Today</span>
                  <span className="myperf-metric-value">{(todayMinutes / 60).toFixed(1)} hrs</span>
                  <span className="myperf-metric-hint">Keep it up!</span>
                </div>
              </div>
              <div className="myperf-metric-card">
                <div className="myperf-metric-icon" aria-hidden>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="9" />
                    <circle cx="12" cy="12" r="4" />
                  </svg>
                </div>
                <div className="myperf-metric-body">
                  <span className="myperf-metric-label">Daily Goal</span>
                  <span className="myperf-metric-value">{(DAILY_GOAL_MINUTES / 60).toFixed(1)} hrs</span>
                  <div className="myperf-metric-bar">
                    <div
                      className="myperf-metric-bar-fill"
                      style={{ width: `${Math.min(100, (todayMinutes / DAILY_GOAL_MINUTES) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="myperf-metric-card">
                <div className="myperf-metric-icon" aria-hidden>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" strokeLinejoin="round" />
                  </svg>
                </div>
                <div className="myperf-metric-body">
                  <span className="myperf-metric-label">Study Streak</span>
                  <span className="myperf-metric-value">{studyStreakDays} days</span>
                  <span className="myperf-metric-hint">New record! 🥳</span>
                </div>
              </div>
            </div>

            <div className="myperf-card myperf-focus-risk-combo">
              <div className="myperf-focus-risk-grid">
                <div className="myperf-focus-col">
                  <div className="myperf-inline-section-title">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#0f2c59" strokeWidth="2" aria-hidden>
                      <circle cx="12" cy="12" r="9" />
                      <circle cx="12" cy="12" r="4" />
                    </svg>
                    <h2 className="myperf-h2-ref">Today&apos;s Focus</h2>
                  </div>
                  {nextDeadline ? (
                    <>
                      <div className="myperf-focus-highlight">
                        <h3 className="myperf-focus-h3">{nextDeadline.title}</h3>
                        <p className="myperf-focus-due">
                          Due {nextDeadline.date_short || nextDeadline.date} · {nextDeadline.course}
                        </p>
                      </div>
                      <p className="myperf-focus-rec-ref">
                        Recommended: Block focused time today to stay on track for this deadline.
                      </p>
                    </>
                  ) : (
                    <p className="myperf-empty-hint">No upcoming deadlines. Add one from Home or a course page.</p>
                  )}
                </div>
                <div className="myperf-risk-col-ref">
                  <div className="myperf-inline-section-title">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fb2c36" strokeWidth="2" aria-hidden>
                      <path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    </svg>
                    <h2 className="myperf-h2-ref">This Week&apos;s Risk</h2>
                  </div>
                  <p className="myperf-risk-copy-ref">{riskMessage}</p>
                  <div className="myperf-risk-actions-ref">
                    <button type="button" className="myperf-btn-ref-primary" onClick={() => navigate('/student_schedule_upload')}>
                      View Schedule
                    </button>
                    <button
                      type="button"
                      className="myperf-btn-ref-secondary"
                      onClick={() =>
                        window.alert('Contact your instructor or course staff if you need a deadline extension.')
                      }
                    >
                      Request Extension
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="myperf-weekly-status-row">
              <div className="myperf-card myperf-weekly-card">
                <h2 className="myperf-h2-ref myperf-card-title-spacing">Weekly Time Logged</h2>
                <div className="myperf-weekly-stats">
                  <div>
                    <span className="myperf-ws-val">{(weekStats.totalMin / 60).toFixed(1)}</span>
                    <span className="myperf-ws-lbl">Total Hours</span>
                  </div>
                  <div>
                    <span className="myperf-ws-val">{weekStats.sessions}</span>
                    <span className="myperf-ws-lbl">Sessions</span>
                  </div>
                  <div>
                    <span className="myperf-ws-val">{weekStats.courseCount}</span>
                    <span className="myperf-ws-lbl">Courses</span>
                  </div>
                  <div>
                    <span className="myperf-ws-val">{weekStats.avgMin}</span>
                    <span className="myperf-ws-lbl">Avg Min</span>
                  </div>
                </div>
                <p className="myperf-weekly-breakdown-title">Course breakdown</p>
                <div className="myperf-course-breakdown">
                  {Object.keys(weekStats.byCourse).length === 0 ? (
                    <p className="myperf-empty-hint">Log activities to see hours by course.</p>
                  ) : (
                    Object.entries(weekStats.byCourse).map(([code, mins], i) => {
                      const colors = ['#0f2c59', '#14a0b4', '#466e91', '#507898']
                      const pct = Math.round((mins / weekStats.maxM) * 100)
                      return (
                        <div key={code} className="myperf-cb-row">
                          <span className="myperf-cb-code">{code}</span>
                          <div className="myperf-cb-bar">
                            <div
                              className="myperf-cb-fill"
                              style={{ width: `${pct}%`, background: colors[i % colors.length] }}
                            />
                          </div>
                          <span className="myperf-cb-hrs">{((mins || 0) / 60).toFixed(1)}h</span>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
              <div className="myperf-card myperf-overall-ref">
                <h2 className="myperf-h2-ref myperf-card-title-spacing">Overall Status</h2>
                <div className="myperf-status-stack-ref">
                  <div>
                    <div className="myperf-status-row-labels">
                      <span>Workload Level</span>
                      <span className="myperf-status-val-em">{workloadLevel}</span>
                    </div>
                    <div className="myperf-status-track-ref">
                      <div
                        className="myperf-status-fill-gradient myperf-status-fill-wl"
                        style={{ width: `${workloadBarPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="myperf-status-row-labels">
                      <span>Stress Trend</span>
                      <span className="myperf-status-val-em">{stressTrend === 'Rising' ? 'Increasing' : stressTrend}</span>
                    </div>
                    <div className="myperf-status-track-ref">
                      <div
                        className="myperf-status-fill-gradient myperf-status-fill-st"
                        style={{ width: `${stressBarPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="myperf-status-row-labels">
                      <span>Completion Rate</span>
                      <span className="myperf-status-val-em">{Math.round(completionRate * 100)}%</span>
                    </div>
                    <div className="myperf-status-track-ref">
                      <div
                        className="myperf-status-fill-gradient myperf-status-fill-cr"
                        style={{ width: `${Math.round(completionRate * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="myperf-main-split">
            <div className="myperf-split-left">
            <div className="myperf-card myperf-card-wide myperf-card--activity myperf-card--figma-cal">
              <div className="myperf-cal-header-ref">
                <h2 className="myperf-h2-ref">Activity Calendar</h2>
                <div className="myperf-week-nav-ref">
                  <button type="button" className="myperf-cal-nav-btn" onClick={() => setWeekStart((w) => addDaysToYmd(w, -7))} aria-label="Previous week">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6a7282" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
                  </button>
                  <span className="myperf-week-pill">This Week</span>
                  <button type="button" className="myperf-cal-nav-btn" onClick={() => setWeekStart((w) => addDaysToYmd(w, 7))} aria-label="Next week">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6a7282" strokeWidth="2"><path d="M9 18l6-6-6-6" /></svg>
                  </button>
                </div>
              </div>
              {activityLoading ? (
                <p className="myperf-loading-inline">Loading activities…</p>
              ) : (
                <div className="myperf-cal-grid-ref">
                  {Array.from({ length: 7 }, (_, i) => addDaysToYmd(weekStart, i)).map((dayYmd) => {
                    const { weekday, rest } = formatCalDayHeader(dayYmd)
                    const isToday = dayYmd === todayYmd
                    const dayEntries = entriesByDate[dayYmd] || []
                    return (
                      <div key={dayYmd} className={`myperf-cal-cell-ref ${isToday ? 'myperf-cal-cell-ref--today' : ''}`}>
                        <div className="myperf-cal-cell-head-ref">
                          <div className="myperf-cal-dow">{weekday}</div>
                          <div className="myperf-cal-dom">{rest}</div>
                        </div>
                        <div className="myperf-cal-pills-ref">
                          {dayEntries.length === 0 ? (
                            <span className="myperf-cal-empty-ref">—</span>
                          ) : (
                            dayEntries.map((e) => (
                              <button
                                key={e.id}
                                type="button"
                                className={`myperf-cal-pill myperf-cal-pill--${calActivityType(e.label)}`}
                                onClick={() => startEditLog(e)}
                              >
                                <div className="myperf-cal-pill-t">{e.label}</div>
                                <div className="myperf-cal-pill-s truncate">
                                  {e.duration_minutes}m{e.course_code ? ` · ${e.course_code}` : ''}
                                </div>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="myperf-card myperf-activity-log-card">
              <div className="myperf-al-head-ref">
                <h2 className="myperf-h2-ref">Activity Log</h2>
                <button
                  type="button"
                  className="myperf-btn-ref-primary myperf-btn-with-icon"
                  onClick={() => logSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  Log Activity
                </button>
              </div>
              <div className="myperf-al-table" role="list">
                {weekLogRows.length === 0 ? (
                  <p className="myperf-empty-hint myperf-al-empty">No activities logged for this week yet.</p>
                ) : (
                  weekLogRows.map((e) => (
                    <div key={e.id} className="myperf-al-row-ref" role="listitem">
                      <div className="myperf-al-main-ref">
                        <span className="myperf-al-when">
                          {formatLogRowDate(e.occurred_date)} — {e.duration_minutes} min
                        </span>
                        <span className="myperf-al-course">{e.course_code || '—'}</span>
                        <span className={`myperf-al-tag ${logCategoryClass(e.label)}`}>{e.label || 'Study'}</span>
                        <span className="myperf-al-desc">{e.notes || e.label || '—'}</span>
                      </div>
                      <div className="myperf-al-actions">
                        <button type="button" className="myperf-icon-btn" aria-label="Edit activity" onClick={() => startEditLog(e)}>
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          className="myperf-icon-btn myperf-icon-btn--danger"
                          aria-label="Delete activity"
                          onClick={() => deleteActivityLog(e.id)}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M3 6h18M8 6V4h8v2M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <form ref={logSectionRef} id="log-activity" className="myperf-card myperf-log-form-card myperf-log-form-ref" onSubmit={submitActivityLog}>
              <h3 className="myperf-log-form-title-ref">{editingLogId ? 'Edit Activity' : 'New Activity'}</h3>
              <div className="myperf-log-grid">
                <label className="myperf-field">
                  Date
                  <input
                    type="date"
                    value={logForm.occurred_date}
                    onChange={(ev) => setLogForm((f) => ({ ...f, occurred_date: ev.target.value }))}
                    required
                  />
                </label>
                <label className="myperf-field">
                  Minutes
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    value={logForm.duration_minutes}
                    onChange={(ev) => setLogForm((f) => ({ ...f, duration_minutes: ev.target.value }))}
                  />
                </label>
                <label className="myperf-field">
                  Course (optional)
                  <select
                    value={logForm.course_code}
                    onChange={(ev) => setLogForm((f) => ({ ...f, course_code: ev.target.value }))}
                  >
                    <option value="">—</option>
                    {logCoursesOptions.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="myperf-field">
                  Link to deadline (optional)
                  <select
                    value={logForm.deadline_id}
                    onChange={(ev) => setLogForm((f) => ({ ...f, deadline_id: ev.target.value }))}
                  >
                    <option value="">—</option>
                    {upcomingSorted.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.title} ({d.course})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="myperf-field myperf-field-span2">
                  Label
                  <input value={logForm.label} onChange={(ev) => setLogForm((f) => ({ ...f, label: ev.target.value }))} />
                </label>
                <label className="myperf-field myperf-field-span2">
                  Notes
                  <input value={logForm.notes} onChange={(ev) => setLogForm((f) => ({ ...f, notes: ev.target.value }))} />
                </label>
              </div>
                <div className="myperf-log-actions">
                <button type="submit" className="myperf-btn-ref-primary" disabled={logSaving}>
                  {logSaving ? 'Saving…' : editingLogId ? 'Update' : 'Save activity'}
                </button>
                {editingLogId && (
                  <>
                    <button
                      type="button"
                      className="myperf-btn-ref-secondary"
                      onClick={() => {
                        setEditingLogId(null)
                        setLogForm({
                          occurred_date: weekStart,
                          duration_minutes: 30,
                          course_code: '',
                          deadline_id: '',
                          label: 'Study',
                          notes: '',
                        })
                      }}
                    >
                      Cancel
                    </button>
                    <button type="button" className="myperf-delete-btn" onClick={() => deleteActivityLog(editingLogId)}>
                      Delete
                    </button>
                  </>
                )}
              </div>
            </form>
            </div>

            <div className="myperf-split-right">
            <div className="myperf-card myperf-task-card-ref">
              <h2 className="myperf-h2-ref">Next 3 Actions</h2>
              <div className="myperf-task-stack-ref">
                {threeActions.length === 0 ? (
                  <p className="myperf-empty-hint">Nothing queued — you&apos;re all caught up.</p>
                ) : (
                  threeActions.map((d) => {
                    const pr = priorityForDeadline(d)
                    return (
                      <div key={d.id} className="myperf-task-item-ref">
                        <div className="myperf-task-radio" aria-hidden />
                        <div className="myperf-task-body-ref">
                          <p className="myperf-task-title-ref">{d.title}</p>
                          <p className="myperf-task-sub-ref">
                            {d.course} · {d.date_short}
                          </p>
                        </div>
                        <span className={`myperf-prio-text myperf-prio-text--${pr}`}>{priorityLabel(pr)}</span>
                      </div>
                    )
                  })
                )}
              </div>
            </div>

            <div className="myperf-card myperf-task-card-ref">
              <h2 className="myperf-h2-ref">Due in Next 7 Days</h2>
              <div className="myperf-task-stack-ref">
                {due7.length === 0 ? (
                  <p className="myperf-empty-hint">No deadlines in this window.</p>
                ) : (
                  due7.map((d) => {
                    const pr = priorityForDeadline(d)
                    return (
                      <div key={d.id} className="myperf-due-row-ref">
                        <div className="myperf-due-main-ref">
                          <h3 className="myperf-due-title-ref">{d.title}</h3>
                          <p className="myperf-due-meta-ref">
                            {d.course} · {d.date_short}
                          </p>
                        </div>
                        <span className={`myperf-prio-pill myperf-prio-pill--${pr}`}>{priorityLabel(pr)}</span>
                      </div>
                    )
                  })
                )}
              </div>
            </div>

            <div className="myperf-card myperf-stress-ref">
              <h2 className="myperf-h2-ref myperf-card-title-spacing">Daily Stress Check-in</h2>
              <p className="myperf-stress-lead">How are you feeling today?</p>
              {stressRecorded && !stressCheckinEditing && (
                <p className="myperf-stress-recorded-banner" role="status">
                  <strong>Recorded</strong> for {formatYmdReadable(dailyCheckin.checkin_date)}.
                </p>
              )}
              <div className="myperf-score-row-ref">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`myperf-score-pill ${dailyDraftScore === n ? 'myperf-score-pill--on' : ''}`}
                    disabled={stressUiLocked || dailySaving}
                    onClick={() => setDailyDraftScore(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="myperf-score-extremes-ref">
                <span>Relaxed</span>
                <span>Very Stressed</span>
              </div>
              <input
                type="text"
                className="myperf-mood-input-ref"
                placeholder="Optional: How are you feeling? (e.g., anxious, confident, tired)"
                value={dailyMoodText}
                disabled={stressUiLocked || dailySaving}
                onChange={(ev) => setDailyMoodText(ev.target.value.slice(0, 32))}
              />
              <div className="myperf-stress-actions-ref">
                {stressUiLocked ? (
                  <>
                    <button type="button" className="myperf-btn-ref-primary myperf-btn-save-checkin-ref" disabled>
                      Saved
                    </button>
                    <button
                      type="button"
                      className="myperf-btn-ref-secondary"
                      onClick={() => setStressCheckinEditing(true)}
                    >
                      Change answer
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="myperf-btn-ref-primary myperf-btn-save-checkin-ref"
                    disabled={dailySaving || dailyDraftScore == null || !dailyDraftScore}
                    onClick={saveDailyStress}
                  >
                    {dailySaving ? 'Saving…' : 'Save check-in'}
                  </button>
                )}
              </div>
            </div>
            </div>
            </div>

            <div className="myperf-card myperf-insights-merge-ref">
              <div className="myperf-insights-merge-head">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#0f2c59" strokeWidth="2" aria-hidden>
                  <path d="M12 3l1.9 5.8H20l-4.9 3.6 1.9 5.8L12 14.6l-4.9 3.6 1.9-5.8L4 8.8h6.1L12 3z" />
                </svg>
                <h2 className="myperf-h2-ref">Insights &amp; Tips</h2>
              </div>
              <div className="myperf-insights-two-col">
                <div>
                  <h3 className="myperf-h3-sub">This Week&apos;s Insights</h3>
                  {insights?.insights?.length > 0 ? (
                    <div className="myperf-insight-stack-ref">
                      {insights.insights.map((t, i) => (
                        <div key={i} className={`myperf-insight-slot myperf-insight-slot--${i % 3}`}>
                          <p className="myperf-insight-p">{t}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="myperf-empty-hint">Log activities to generate personalized insights.</p>
                  )}
                  {insights?.total_minutes_week > 0 && (
                    <p className="myperf-insights-stat-ref">
                      <strong>{Math.round(insights.total_minutes_week / 60)}h</strong> {insights.total_minutes_week % 60}m logged
                      this week
                    </p>
                  )}
                </div>
                <div>
                  <h3 className="myperf-h3-sub">Quick Tips</h3>
                  <div className="myperf-tips-ref">
                    <div className="myperf-tip-row-ref">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2" aria-hidden><path d="M20 6L9 17l-5-5" /></svg>
                      <div>
                        <h4 className="myperf-tip-h4">Use the Pomodoro Technique</h4>
                        <p className="myperf-tip-p">Try 25-minute focused study sessions with 5-minute breaks.</p>
                      </div>
                    </div>
                    <div className="myperf-tip-row-ref">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2" aria-hidden><path d="M20 6L9 17l-5-5" /></svg>
                      <div>
                        <h4 className="myperf-tip-h4">Start with the hardest task</h4>
                        <p className="myperf-tip-p">Tackle challenging work when your energy is highest.</p>
                      </div>
                    </div>
                    <div className="myperf-tip-row-ref">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2" aria-hidden><path d="M20 6L9 17l-5-5" /></svg>
                      <div>
                        <h4 className="myperf-tip-h4">Review before bed</h4>
                        <p className="myperf-tip-p">A quick 10-minute review before sleep helps retention.</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            </div>
          </>
        )}

        {!instructor ? null : !perfLoading && !perfError ? (
          <div className="myperf-grid">
            <div className="myperf-card">
              <h3 className="myperf-card-title">Weekly Workload Trend</h3>
              <p className="myperf-chart-hint">Click a day to view aggregated stress level</p>
              <div className="myperf-week-markers">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
                  const load = loadByDay[day] ?? 0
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
                  <strong>{selectedDay}:</strong> Aggregated stress level for your students is{' '}
                  <strong>{stressByDay[selectedDay] ?? 'Low'}</strong>
                </div>
              )}
              <div className="myperf-load-row">
                <span className="myperf-load-label">Load:</span>
                <div className="myperf-load-bar-wrap">
                  <div className="myperf-load-bar">
                    <div className="myperf-load-fill" style={{ width: `${workloadBarPct}%` }} />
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
                      <div className="myperf-status-fill" style={{ width: `${workloadBarPct}%` }} />
                    </div>
                  </div>
                  <span className="myperf-status-value">{workloadLevel}</span>
                </div>
                <div className="myperf-status-item">
                  <span className="myperf-status-label">Current Stress Trend</span>
                  <div className="myperf-status-bar-wrap">
                    <div className="myperf-status-bar">
                      <div className="myperf-status-fill" style={{ width: `${stressBarPct}%` }} />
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
                <p>
                  This overview aggregates workload patterns across all students in your courses. Use these indicators to
                  identify potential periods of high workload intensity.
                </p>
                <p>
                  <strong>{workloadLevel} workload</strong> suggests students are managing their coursework comfortably.
                  Consider individual check-ins if trends shift significantly.
                </p>
                <p className="myperf-guide-note">
                  <em>Note:</em> These metrics are aggregated across all enrolled students and provide general guidance rather
                  than individual student performance data.
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  )
}
