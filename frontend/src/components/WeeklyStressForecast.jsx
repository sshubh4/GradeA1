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

/** Single calendar date label for one weekday column (Mon=0 … Sun=6) */
function formatDayDateLabel(weekMonday, dayIndex) {
  const d = new Date(weekMonday)
  d.setDate(d.getDate() + dayIndex)
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })
}

/** Raw stress points from API → display 0–100 (matches backend caps) */
function pointsToPercent(raw) {
  if (raw == null || Number.isNaN(Number(raw))) return 0
  return Math.min(100, Math.max(0, Math.round(Number(raw))))
}

function loadLabelFromPercent(p) {
  const n = Math.min(100, Math.max(0, Math.round(p)))
  if (n <= 30) return 'Low'
  if (n <= 55) return 'Moderate'
  if (n <= 75) return 'High'
  return 'Critical'
}

function loadBandFromPercent(p) {
  const n = Math.min(100, Math.max(0, Math.round(p)))
  if (n <= 30) return 'low'
  if (n <= 55) return 'moderate'
  if (n <= 75) return 'high'
  return 'critical'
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

/** Map backend daily stress points to dot scale 0.35–1 for bubble size */
function dailyDotScales(daily) {
  if (!Array.isArray(daily) || daily.length !== 7) return WEEKDAY_LABELS.map(() => 0.35)
  const max = Math.max(...daily, 1e-6)
  return daily.map((v) => 0.35 + (Math.min(v, max) / max) * 0.65)
}

/**
 * Same weights as backend forecast_load_points + forecast_workload_from_row
 * so UI scores match what we render from `deadlines` (avoids PHP vs browser TZ drift).
 */
function stressPointsFromDeadlineForForecast(item) {
  if (!item) return 0
  const ek = String(item.event_kind ?? '').toLowerCase()
  if (ek === 'exam') return 28
  const t = String(item.title || '').toLowerCase()
  const examish =
    t.includes('exam') || t.includes('midterm') || (t.includes('final') && t.includes('exam'))
  if (!item.event_kind || ek === 'assignment') {
    if (examish) return 28
  }
  const c = String(item.color || '').toLowerCase()
  if (c === 'green') return 9
  if (c === 'yellow') return 16
  return 28
}

function sumBucketStressPoints(items) {
  if (!Array.isArray(items) || items.length === 0) return 0
  return items.reduce((s, it) => s + stressPointsFromDeadlineForForecast(it), 0)
}

export default function WeeklyStressForecast({ deadlines = [] }) {
  const [open, setOpen] = useState(false)
  const [weekOffset, setWeekOffset] = useState(0)
  /** Mon=0 … Sun=6 — only for popup: which day’s score is shown (click column headers) */
  const [modalDayIndex, setModalDayIndex] = useState(0)
  const [tileDaily, setTileDaily] = useState(null)
  const [modalDaily, setModalDaily] = useState(null)

  /** Today’s weekday (Mon=0 … Sun=6); recomputed each render so the home bar tracks “today” */
  const todayIndex = weekdayIndexMondayFirst(new Date())

  // Homepage tile: this week’s per-day stress points; bar uses today’s index only
  useEffect(() => {
    const base = getApiBase()
    fetch(`${base}/forecast/week_load.php?week_offset=0`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success && Array.isArray(data.daily_load)) {
          setTileDaily(data.daily_load.map((x) => Number(x)))
        } else {
          setTileDaily(null)
        }
      })
      .catch(() => setTileDaily(null))
  }, [deadlines])

  // Modal: per-day points for the week being viewed (week arrows)
  useEffect(() => {
    if (!open) return
    const base = getApiBase()
    fetch(`${base}/forecast/week_load.php?week_offset=${weekOffset}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.success && Array.isArray(data.daily_load)) {
          setModalDaily(data.daily_load.map((x) => Number(x)))
        } else {
          setModalDaily(null)
        }
      })
      .catch(() => setModalDaily(null))
  }, [open, weekOffset])

  const viewedMonday = useMemo(() => mondayForOffset(weekOffset), [weekOffset])

  const weekRangeLabel = useMemo(() => formatWeekRangeLabel(viewedMonday), [viewedMonday])
  const weeklyDeadlineBuckets = useMemo(
    () => buildWeeklyDeadlineBuckets(deadlines, viewedMonday),
    [deadlines, viewedMonday]
  )

  const thisWeekStartId = (() => {
    const m = mondayForOffset(0)
    return `${m.getFullYear()}-${m.getMonth()}-${m.getDate()}`
  })()
  const thisWeekBuckets = useMemo(
    () => buildWeeklyDeadlineBuckets(deadlines, mondayForOffset(0)),
    [deadlines, thisWeekStartId]
  )
  const tileClientDaily = useMemo(
    () => thisWeekBuckets.map((items) => sumBucketStressPoints(items)),
    [thisWeekBuckets]
  )
  const tileMergedDaily = useMemo(() => {
    if (!tileDaily || tileDaily.length !== 7) return tileClientDaily
    return tileClientDaily.map((c, i) => Math.max(c, tileDaily[i] ?? 0))
  }, [tileDaily, tileClientDaily])

  // Homepage bar: merge API with same deadlines used for the calendar (fixes TZ / query drift)
  const tileDayPointsFromApi = tileDaily?.[todayIndex] ?? 0
  const tileDayPointsFromBuckets = tileClientDaily[todayIndex] ?? 0
  const tileDayPoints = Math.max(tileDayPointsFromApi, tileDayPointsFromBuckets)
  const tileDayPercent = pointsToPercent(tileDayPoints)
  const tileDayLabel = loadLabelFromPercent(tileDayPercent)
  const tileDayBand = loadBandFromPercent(tileDayPercent)

  useEffect(() => {
    if (open) {
      setModalDayIndex(weekdayIndexMondayFirst(new Date()))
    }
  }, [open])

  const modalBucketsClientDaily = useMemo(
    () => weeklyDeadlineBuckets.map((items) => sumBucketStressPoints(items)),
    [weeklyDeadlineBuckets]
  )

  const modalDayPointsFromApi = useMemo(() => {
    if (!open) return 0
    if (modalDaily != null) return modalDaily[modalDayIndex] ?? 0
    if (weekOffset === 0 && tileDaily != null) return tileDaily[modalDayIndex] ?? 0
    return 0
  }, [open, modalDaily, tileDaily, weekOffset, modalDayIndex])

  const modalDayPointsFromBuckets = modalBucketsClientDaily[modalDayIndex] ?? 0
  const modalDayPoints = Math.max(modalDayPointsFromApi, modalDayPointsFromBuckets)

  const modalDayPercent = pointsToPercent(modalDayPoints)
  const modalDayLabel = loadLabelFromPercent(modalDayPercent)
  const modalDayBand = loadBandFromPercent(modalDayPercent)
  const modalDayDateLabel = useMemo(
    () => formatDayDateLabel(viewedMonday, modalDayIndex),
    [viewedMonday, modalDayIndex]
  )
  const modalSummaryReady =
    !open ||
    modalDaily != null ||
    (weekOffset === 0 && tileDaily != null) ||
    modalDayPointsFromBuckets > 0

  const close = useCallback(() => setOpen(false), [])

  const handleOpenModal = useCallback(() => {
    setWeekOffset(0)
    setOpen(true)
  }, [])

  const tileScales = useMemo(() => dailyDotScales(tileMergedDaily), [tileMergedDaily])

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
        onClick={handleOpenModal}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="weekly-stress-forecast-dialog"
      >
        <h2>Weekly Stress Forecast</h2>
        <div className="week-markers" aria-label="Relative stress by weekday this week">
          {WEEKDAY_LABELS.map((d, i) => (
            <div key={d} className="marker">
              <div
                className="dot stress-forecast-day-dot"
                style={{
                  width: `${10 + tileScales[i] * 18}px`,
                  height: `${10 + tileScales[i] * 18}px`,
                  opacity: 0.55 + tileScales[i] * 0.45,
                }}
              />
              <div className="label">{d}</div>
            </div>
          ))}
        </div>
        <div className="load-row">
          <div className="load-label">Load (today):</div>
          <div className="load-bar-wrapper">
            <div
              className={`load-bar load-bar--${tileDayBand}`}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={tileDayPercent}
              aria-label={`Estimated workload for today (${WEEKDAY_LABELS[todayIndex]}): ${tileDayLabel} (${tileDayPercent} of 100)`}
            >
              <div
                className={`load-fill load-fill--${tileDayBand}`}
                style={{ width: `${tileDayPercent}%` }}
              />
            </div>
            <div className="load-bar-meta">
              <span className="load-stress-label">{tileDayLabel}</span>
              <span className="load-fraction">{tileDayPercent}/100</span>
            </div>
            <div className="load-labels">
              <span className="load-low">Low</span>
              <span className="load-high">High</span>
            </div>
          </div>
        </div>
        <span className="stress-forecast-widget-legend" role="note">
          Bubble sizes compare days this week. The bar shows <strong>today</strong> only and updates when your deadlines change. Open to pick another day in the calendar.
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
            <div className="stress-forecast-modal-summary" role="region" aria-label="Workload for selected day">
              <p className="stress-forecast-summary-line">
                <strong>Estimated workload</strong> for {modalDayDateLabel}:{' '}
                <span className={`stress-forecast-summary-em stress-forecast-summary--${modalDayBand}`}>
                  {!modalSummaryReady ? '…' : `${modalDayLabel} (${modalDayPercent}/100)`}
                </span>
              </p>
              <p className="stress-forecast-summary-hint">
                Click <strong>Mon–Sun</strong> below to see that day’s score. The home page bar always shows <strong>today</strong> only.
              </p>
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
                <div
                  key={label}
                  className={`stress-forecast-day-column${modalDayIndex === colIdx ? ' stress-forecast-day-column--selected' : ''}`}
                >
                  <button
                    type="button"
                    className={`stress-forecast-day-heading stress-forecast-day-heading-btn${modalDayIndex === colIdx ? ' stress-forecast-day-heading-btn--selected' : ''}`}
                    onClick={() => setModalDayIndex(colIdx)}
                    aria-pressed={modalDayIndex === colIdx}
                  >
                    {label}
                  </button>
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
