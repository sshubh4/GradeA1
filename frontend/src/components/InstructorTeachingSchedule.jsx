import React, { useMemo, useState } from 'react'
import './InstructorTeachingSchedule.css'

const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']

/** Monday 00:00 of the week containing ref */
function startOfWeekMonday(ref = new Date()) {
  const d = new Date(ref)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  const offset = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + offset)
  return d
}

function formatWeekRangeLine(weekMonday) {
  const mon = new Date(weekMonday)
  const fri = new Date(mon)
  fri.setDate(mon.getDate() + 4)
  const y = mon.getFullYear()
  const sameMonth = mon.getMonth() === fri.getMonth()
  if (sameMonth) {
    const month = mon.toLocaleDateString(undefined, { month: 'long' })
    return `${month} ${mon.getDate()} – ${fri.getDate()}, ${y}`
  }
  return `${mon.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })} – ${fri.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}`
}

function formatDayDate(weekMonday, dayIndex) {
  const d = new Date(weekMonday)
  d.setDate(weekMonday.getDate() + dayIndex)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** Current weekday Mon–Fri name or null */
function todayWeekdayName() {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const n = days[new Date().getDay()]
  return DAY_ORDER.includes(n) ? n : null
}

function dayIndex(d) {
  return DAY_ORDER.indexOf(d)
}

function findNextBlockKey(list) {
  if (!list.length) return null
  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const today = todayWeekdayName()
  const ti = today ? dayIndex(today) : -1

  const sorted = [...list].sort((a, b) => {
    const di = dayIndex(a.day) - dayIndex(b.day)
    if (di !== 0) return di
    return a.start - b.start
  })

  if (ti >= 0) {
    for (const b of sorted) {
      const bi = dayIndex(b.day)
      if (bi > ti) return blockKey(b)
      if (bi === ti && b.end > nowMin) return blockKey(b)
    }
  }

  return blockKey(sorted[0])
}

function blockKey(b) {
  return `${b.day}-${b.start}-${b.end}-${b.label}`
}

function toMinutes(t) {
  if (!t || typeof t !== 'string') return null
  const p = t.trim().split(':')
  const h = parseInt(p[0], 10)
  const m = parseInt(p[1] ?? '0', 10)
  if (Number.isNaN(h)) return null
  return h * 60 + (Number.isNaN(m) ? 0 : m)
}

/**
 * @param {Array<{ id, code, title, schedule_days?, schedule_start?, schedule_end? }>} courses
 */
export default function InstructorTeachingSchedule({ courses = [] }) {
  const [weekOffset, setWeekOffset] = useState(0)

  const viewMonday = useMemo(() => {
    const base = startOfWeekMonday()
    base.setDate(base.getDate() + weekOffset * 7)
    return base
  }, [weekOffset])

  const isViewingCurrentWeek = useMemo(() => {
    const cur = startOfWeekMonday()
    return cur.getTime() === viewMonday.getTime()
  }, [viewMonday])

  const { minMin, maxMin, blocks, officeHint } = useMemo(() => {
    const raw = []
    let min = 8 * 60
    let max = 18 * 60

    courses.forEach((c) => {
      const daysStr = c.schedule_days
      const start = toMinutes(c.schedule_start)
      const end = toMinutes(c.schedule_end)
      if (!daysStr || start == null || end == null) return
      const days = daysStr.split(',').map((d) => d.trim()).filter(Boolean)
      days.forEach((d) => {
        if (!DAY_ORDER.includes(d)) return
        const endClamped = end > start ? end : start + 60
        raw.push({
          day: d,
          start,
          end: endClamped,
          label: c.code || 'Course',
          title: c.title || '',
          kind: 'inclass',
        })
        min = Math.min(min, start)
        max = Math.max(max, endClamped)
      })
    })

    if (raw.length) {
      min = Math.max(7 * 60, min - 30)
      max = Math.min(22 * 60, max + 30)
    }

    return {
      minMin: min,
      maxMin: max,
      blocks: raw,
      officeHint: raw.length === 0,
    }
  }, [courses])

  const nextKey = useMemo(() => {
    if (officeHint || !isViewingCurrentWeek) return null
    return findNextBlockKey(blocks)
  }, [blocks, officeHint, isViewingCurrentWeek])

  const range = Math.max(maxMin - minMin, 60)

  const CHART_PAD = 0.04
  const posInChart = (m) => CHART_PAD + (1 - 2 * CHART_PAD) * ((m - minMin) / range)

  const hourTicks = useMemo(() => {
    const ticks = []
    const startH = Math.floor(minMin / 60) * 60
    for (let m = startH; m <= maxMin; m += 60) {
      ticks.push(m)
    }
    return ticks
  }, [minMin, maxMin])

  const weekLine = useMemo(() => formatWeekRangeLine(viewMonday), [viewMonday])

  /** Taller grid so each hour row has more pixels — avoids clipped course names in event tiles. */
  const GRID_PX = 560

  return (
    <section className="instructor-schedule" aria-labelledby="instructor-schedule-title">
      <div className="instructor-schedule-header-row">
        <div className="instructor-schedule-header-text">
          <h2 id="instructor-schedule-title" className="instructor-schedule-title">
            Weekly Academic Schedule
          </h2>
          <div className="instructor-schedule-nav" role="group" aria-label="Week navigation">
            <button
              type="button"
              className="instructor-schedule-nav-btn"
              onClick={() => setWeekOffset((w) => w - 1)}
            >
              Previous
            </button>
            <span className="instructor-schedule-nav-range">{weekLine}</span>
            <button
              type="button"
              className="instructor-schedule-nav-btn"
              onClick={() => setWeekOffset((w) => w + 1)}
            >
              Next
            </button>
          </div>
          <p className="instructor-schedule-sub">
            Active teaching blocks and consultation windows for the week shown.
          </p>
        </div>
        <div className="instructor-schedule-legend" aria-hidden="true">
          <span className="instructor-schedule-legend-item">
            <span className="instructor-schedule-legend-swatch instructor-schedule-legend-swatch--inclass" />
            IN-CLASS
          </span>
          <span className="instructor-schedule-legend-item">
            <span className="instructor-schedule-legend-swatch instructor-schedule-legend-swatch--office" />
            OFFICE HOURS
          </span>
        </div>
      </div>

      {officeHint ? (
        <p className="instructor-schedule-empty">
          No class times on file yet. When you create a course, add meeting days and start/end times to see them here.
        </p>
      ) : (
        <div className="instructor-schedule-panel">
          <div className="instructor-schedule-table" role="img" aria-label="Weekly academic schedule">
            <div className="instructor-schedule-corner" aria-hidden="true" />
            {DAY_ORDER.map((d, i) => (
              <div key={`head-${d}`} className="instructor-schedule-col-head">
                <span className="instructor-schedule-col-day">{d}</span>
                <span className="instructor-schedule-col-date">{formatDayDate(viewMonday, i)}</span>
              </div>
            ))}
            <div className="instructor-schedule-y-labels" style={{ height: GRID_PX }}>
              {hourTicks.map((m) => {
                const h24 = Math.floor(m / 60)
                const mm = m % 60
                const ampm = h24 >= 12 ? 'PM' : 'AM'
                const h12 = h24 % 12 === 0 ? 12 : h24 % 12
                return (
                  <span
                    key={m}
                    className="instructor-schedule-y-tick"
                    style={{ top: `${posInChart(m) * 100}%` }}
                  >
                    {h12}:{mm === 0 ? '00' : String(mm).padStart(2, '0')} {ampm}
                  </span>
                )
              })}
            </div>
            {DAY_ORDER.map((d) => (
              <div
                key={`body-${d}`}
                className="instructor-schedule-col-body"
                style={{ height: GRID_PX }}
              >
                {hourTicks.map((m) => (
                  <div
                    key={m}
                    className="instructor-schedule-gridline"
                    style={{ top: `${posInChart(m) * 100}%` }}
                  />
                ))}
                {blocks
                  .filter((b) => b.day === d)
                  .map((b) => {
                    const top = (CHART_PAD + (1 - 2 * CHART_PAD) * ((b.start - minMin) / range)) * 100
                    const h = (1 - 2 * CHART_PAD) * ((b.end - b.start) / range) * 100
                    const k = blockKey(b)
                    const isNext = nextKey === k
                    // Do not clamp to a large min % — that makes blocks taller than their time slot and overlaps back-to-back classes.
                    const heightPct = Math.max(h, 0.35)
                    return (
                      <div
                        key={k}
                        className={`instructor-schedule-block instructor-schedule-block--inclass${isNext ? ' instructor-schedule-block--next' : ''}`}
                        style={{
                          top: `${top}%`,
                          height: `${heightPct}%`,
                        }}
                        title={`${b.label} ${formatHm(b.start)} – ${formatHm(b.end)}`}
                      >
                        {isNext && (
                          <span className="instructor-schedule-block-next-dot" aria-hidden />
                        )}
                        <span className="instructor-schedule-block-kind">Class</span>
                        <span className="instructor-schedule-block-main">{b.label}</span>
                        {b.title ? (
                          <span className="instructor-schedule-block-sub">{b.title}</span>
                        ) : null}
                        <span className="instructor-schedule-block-time">
                          {formatHm(b.start)} – {formatHm(b.end)}
                        </span>
                        {isNext && (
                          <span className="instructor-schedule-block-next-icon" aria-hidden>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                              <path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          </span>
                        )}
                      </div>
                    )
                  })}
              </div>
            ))}
          </div>
        </div>
      )}
      {!officeHint && (
        <p className="instructor-schedule-footnote">
          Office hours appear in teal when added to your course data; teaching sessions use navy to match Wellness Hub.
        </p>
      )}
    </section>
  )
}

function formatHm(minutes) {
  const h24 = Math.floor(minutes / 60)
  const m = minutes % 60
  const ampm = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${m === 0 ? '00' : String(m).padStart(2, '0')} ${ampm}`
}
