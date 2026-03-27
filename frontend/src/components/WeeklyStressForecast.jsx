import React, { useState, useEffect, useMemo, useCallback } from 'react'
import './WeeklyStressForecast.css'

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

/** Monday 00:00:00 local */
function startOfWeekMonday(ref = new Date()) {
  const d = new Date(ref)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  const offset = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + offset)
  return d
}

/** Sunday 23:59:59.999 local for the week that starts on `monday` */
function endOfWeekSunday(monday) {
  const e = new Date(monday)
  e.setDate(e.getDate() + 6)
  e.setHours(23, 59, 59, 999)
  return e
}

/** 0 = Mon … 6 = Sun */
function weekdayIndexMondayFirst(isoOrDate) {
  const t = new Date(isoOrDate)
  const gd = t.getDay()
  return gd === 0 ? 6 : gd - 1
}

/** @param {Date} weekMonday  Any day in the target week; normalized to that week's Monday */
function buildWeeklyDeadlineBuckets(deadlines, weekMonday) {
  const monday = startOfWeekMonday(weekMonday)
  const sundayEnd = endOfWeekSunday(monday)
  const buckets = WEEKDAY_LABELS.map(() => [])
  for (const d of deadlines) {
    if (!d.due_date_iso) continue
    const due = new Date(d.due_date_iso)
    if (Number.isNaN(due.getTime())) continue
    if (due < monday || due > sundayEnd) continue
    const idx = weekdayIndexMondayFirst(due)
    buckets[idx].push(d)
  }
  for (const list of buckets) {
    list.sort((a, b) => new Date(a.due_date_iso) - new Date(b.due_date_iso))
  }
  return buckets
}

function mondayForOffset(offsetWeeks) {
  const monday = startOfWeekMonday(new Date())
  monday.setDate(monday.getDate() + offsetWeeks * 7)
  return monday
}

function formatWeekRangeLabel(monday) {
  const sunday = new Date(monday)
  sunday.setDate(sunday.getDate() + 6)
  const sameYear = monday.getFullYear() === sunday.getFullYear()
  const start = monday.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const end = sunday.toLocaleDateString(
    undefined,
    sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }
  )
  const yearSuffix = sameYear ? `, ${monday.getFullYear()}` : ''
  return `${start} – ${end}${yearSuffix}`
}

/**
 * Homepage "Weekly Stress Forecast" tile + in-page weekly calendar popup.
 * @param {{ deadlines: Array<{ id: number|string, title: string, course: string, due_date_iso?: string, event_kind?: string, color?: string }> }} props
 */
function stressDotClass(color) {
  const c = String(color || '').toLowerCase()
  if (c === 'red' || c === 'yellow' || c === 'green') return `stress-forecast-stress-dot stress-forecast-stress-dot-${c}`
  return 'stress-forecast-stress-dot stress-forecast-stress-dot-green'
}

export default function WeeklyStressForecast({ deadlines = [] }) {
  const [open, setOpen] = useState(false)
  const [weekOffset, setWeekOffset] = useState(0)
  const [weekLoadPercent, setWeekLoadPercent] = useState(null)

  useEffect(() => {
    const base = getApiBase()
    fetch(`${base}/forecast/week_load.php?week_offset=0`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success && typeof data.load === 'number') {
          setWeekLoadPercent(Math.min(100, Math.max(0, data.load)))
        } else {
          setWeekLoadPercent(0)
        }
      })
      .catch(() => setWeekLoadPercent(0))
  }, [deadlines])

  const viewedMonday = useMemo(() => mondayForOffset(weekOffset), [weekOffset])
  const weekRangeLabel = useMemo(() => formatWeekRangeLabel(viewedMonday), [viewedMonday])
  const weeklyDeadlineBuckets = useMemo(
    () => buildWeeklyDeadlineBuckets(deadlines, viewedMonday),
    [deadlines, viewedMonday]
  )

  const close = useCallback(() => setOpen(false), [])

  const handleWidgetClick = (e) => {
    if (e.target.closest('.week-markers .marker')) return
    setWeekOffset(0)
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (ev) => {
      if (ev.key === 'Escape') setOpen(false)
      if (ev.key === 'ArrowLeft') {
        ev.preventDefault()
        setWeekOffset((o) => o - 1)
      }
      if (ev.key === 'ArrowRight') {
        ev.preventDefault()
        setWeekOffset((o) => o + 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button
        type="button"
        className="card stress-forecast clickable-tile"
        onClick={handleWidgetClick}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="weekly-stress-forecast-dialog"
      >
        <h2>Weekly Stress Forecast</h2>
        <div className="week-markers">
          {WEEKDAY_LABELS.map((d) => (
            <div key={d} className="marker">
              <div className="dot" />
              <div className="label">{d}</div>
            </div>
          ))}
        </div>
        <div className="load-row">
          <div className="load-label">Load:</div>
          <div className="load-bar-wrapper">
            <div
              className="load-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={weekLoadPercent ?? 0}
              aria-label="Estimated workload for this week"
            >
              <div
                className="load-fill"
                style={{ width: `${weekLoadPercent ?? 0}%` }}
              />
            </div>
            <div className="load-labels">
              <span className="load-low">Low</span>
              <span className="load-high">High</span>
            </div>
          </div>
        </div>
        <span className="stress-forecast-widget-legend" role="note">
          The bar shows estimated workload for this week (left = lower, right = higher). In the calendar popup, dot colors match the Upcoming Deadlines list: lighter, moderate, or heavier expected stress.
        </span>
      </button>

      {open && (
        <div className="stress-forecast-overlay" role="presentation" onClick={close}>
          <div
            id="weekly-stress-forecast-dialog"
            className="stress-forecast-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stress-forecast-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="stress-forecast-modal-header">
              <div className="stress-forecast-week-nav">
                <button
                  type="button"
                  className="stress-forecast-week-nav-btn"
                  onClick={() => setWeekOffset((o) => o - 1)}
                  aria-label="Previous week"
                >
                  ‹
                </button>
                <div className="stress-forecast-week-nav-center">
                  <h2 id="stress-forecast-modal-title" className="stress-forecast-modal-title">
                    {weekRangeLabel}
                  </h2>
                  {weekOffset === 0 && (
                    <span className="stress-forecast-this-week">This week</span>
                  )}
                </div>
                <button
                  type="button"
                  className="stress-forecast-week-nav-btn"
                  onClick={() => setWeekOffset((o) => o + 1)}
                  aria-label="Next week"
                >
                  ›
                </button>
              </div>
              <button
                type="button"
                className="stress-forecast-modal-close"
                onClick={close}
                aria-label="Close weekly calendar"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
            <p className="deadline-legend stress-forecast-popup-legend" role="note">
              <span className="deadline-legend-item">
                <span className="deadline-legend-dot green" aria-hidden="true" />
                Lighter expected stress
              </span>
              <span className="deadline-legend-item">
                <span className="deadline-legend-dot yellow" aria-hidden="true" />
                Moderate
              </span>
              <span className="deadline-legend-item">
                <span className="deadline-legend-dot red" aria-hidden="true" />
                Heavier expected stress
              </span>
            </p>
            <div className="stress-forecast-calendar" aria-label="Deadlines by weekday">
              {WEEKDAY_LABELS.map((label, colIdx) => (
                <div key={label} className="stress-forecast-day-column">
                  <div className="stress-forecast-day-heading">{label}</div>
                  <div className="stress-forecast-day-body">
                    {weeklyDeadlineBuckets[colIdx].length === 0 ? (
                      <p className="stress-forecast-empty">Nothing due</p>
                    ) : (
                      weeklyDeadlineBuckets[colIdx].map((item) => {
                        return (
                          <div key={item.id} className="stress-forecast-item">
                            <span className={stressDotClass(item.color)} aria-hidden />
                            <div className="stress-forecast-item-text">
                              <div className="stress-forecast-item-title">{item.title}</div>
                              <div className="stress-forecast-item-course">{item.course}</div>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
