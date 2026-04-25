import React, { useMemo, useState, useEffect, useCallback } from 'react'
import './WorkScheduleCalendar.css'

const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const TAG_PALETTE = [
  '#0dadb8', '#6366f1', '#f59e0b', '#ef4444',
  '#8b5cf6', '#10b981', '#ec4899', '#3b82f6',
]

const COLOR_CHOICES = [
  '#0dadb8', '#06b6d4', '#14b8a6', '#10b981', '#059669', '#84cc16',
  '#f59e0b', '#f97316', '#ef4444', '#e11d48', '#ec4899', '#d946ef',
  '#8b5cf6', '#7c3aed', '#6366f1', '#3b82f6', '#64748b', '#1e293b',
]

function getTagColor(tagName, tagList, tagColors) {
  if (tagColors && tagColors[tagName]) return tagColors[tagName]
  const idx = tagList.indexOf(tagName)
  return TAG_PALETTE[(idx >= 0 ? idx : 0) % TAG_PALETTE.length]
}

const DAY_NAME_PREFIX = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+/i

function stripDayPrefix(label) {
  return label.replace(DAY_NAME_PREFIX, '')
}

function darkenHex(hex, amount = 0.15) {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgb(${Math.round(r * (1 - amount))},${Math.round(g * (1 - amount))},${Math.round(b * (1 - amount))})`
}

function startOfWeekMonday(ref = new Date()) {
  const d = new Date(ref)
  d.setHours(0, 0, 0, 0)
  const day = d.getDay()
  const offset = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + offset)
  return d
}

function formatWeekRange(weekMonday) {
  const mon = new Date(weekMonday)
  const sun = new Date(mon)
  sun.setDate(mon.getDate() + 6)
  if (mon.getMonth() === sun.getMonth()) {
    const month = mon.toLocaleDateString(undefined, { month: 'long' })
    return `${month} ${mon.getDate()} – ${sun.getDate()}, ${mon.getFullYear()}`
  }
  return `${mon.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })} – ${sun.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}`
}

function formatDayDate(weekMonday, dayIndex) {
  const d = new Date(weekMonday)
  d.setDate(weekMonday.getDate() + dayIndex)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function dateToKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatHm(minutes) {
  const h24 = Math.floor(minutes / 60)
  const m = minutes % 60
  const ampm = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${m === 0 ? '00' : String(m).padStart(2, '0')} ${ampm}`
}

const TIME_OPTIONS = (() => {
  const opts = []
  for (let m = 6 * 60; m <= 23 * 60 + 30; m += 30) opts.push(m)
  return opts
})()

// ---------------------------------------------------------------------------
// File-content parsers
// ---------------------------------------------------------------------------

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return null
  const t = timeStr.trim()
  const match12 = t.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (match12) {
    let h = parseInt(match12[1], 10)
    const m = parseInt(match12[2], 10)
    const ap = match12[3].toUpperCase()
    if (ap === 'PM' && h !== 12) h += 12
    if (ap === 'AM' && h === 12) h = 0
    return h * 60 + m
  }
  const match24 = t.match(/^(\d{1,2}):(\d{2})$/)
  if (match24) return parseInt(match24[1], 10) * 60 + parseInt(match24[2], 10)
  return null
}

function normalizeDate(dateStr) {
  if (!dateStr) return null
  const iso = dateStr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (iso) return `${iso[1]}-${String(iso[2]).padStart(2, '0')}-${String(iso[3]).padStart(2, '0')}`
  const us = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (us) return `${us[3]}-${String(us[1]).padStart(2, '0')}-${String(us[2]).padStart(2, '0')}`
  const d = new Date(dateStr)
  if (!isNaN(d.getTime())) return dateToKey(d)
  return null
}

function parseCSVLine(line) {
  const result = []
  let current = ''
  let inQ = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQ) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') { current += '"'; i++ }
        else inQ = false
      } else current += ch
    } else {
      if (ch === '"') inQ = true
      else if (ch === ',') { result.push(current); current = '' }
      else current += ch
    }
  }
  result.push(current)
  return result
}

function parseCsvSchedule(contents) {
  const lines = contents.split(/\r\n|\r|\n/).filter(l => l.trim())
  if (lines.length < 2) return []
  const headers = parseCSVLine(lines[0]).map(h => h.replace(/^\uFEFF/, '').trim().toLowerCase())
  const labelIdx = headers.findIndex(h => ['assignment', 'title', 'name', 'event', 'shift', 'summary', 'label'].includes(h))
  const dateIdx = headers.findIndex(h => ['date', 'day', 'datetime'].includes(h))
  const timeIdx = headers.findIndex(h => ['time', 'start', 'start_time'].includes(h))
  const endIdx = headers.findIndex(h => ['end_time', 'end', 'finish'].includes(h))
  const tagIdx = headers.findIndex(h => ['tag', 'category', 'type'].includes(h))
  if (dateIdx < 0) return []

  const events = []
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i])
    const dateKey = normalizeDate(cols[dateIdx]?.trim())
    if (!dateKey) continue
    const label = (labelIdx >= 0 ? cols[labelIdx]?.trim() : '') || 'Shift'
    const startMin = parseTimeToMinutes(timeIdx >= 0 ? cols[timeIdx] : null) ?? 9 * 60
    const endMin = endIdx >= 0 ? (parseTimeToMinutes(cols[endIdx]) ?? startMin + 120) : startMin + 120
    const tag = (tagIdx >= 0 ? cols[tagIdx]?.trim() : '') || undefined
    events.push({ label, date: dateKey, startMinutes: startMin, endMinutes: endMin, ...(tag && { tag }) })
  }
  return events
}

function mapJsonScheduleItem(item) {
  const label = item.label || item.assignment || item.title || item.name || item.event || item.shift || item.summary || 'Shift'
  const dateKey = normalizeDate(item.date || item.day || item.datetime || '')
  if (!dateKey) return null
  const tag = item.tag || undefined
  const tagColor = item.tagColor || undefined
  if (typeof item.startMinutes === 'number') {
    return { label, date: dateKey, startMinutes: item.startMinutes, endMinutes: typeof item.endMinutes === 'number' ? item.endMinutes : item.startMinutes + 120, ...(tag && { tag }), ...(tagColor && { tagColor }) }
  }
  const startMin = parseTimeToMinutes(item.time || item.start || item.start_time || '') ?? 9 * 60
  const endMin = item.end_time || item.end || item.finish
    ? (parseTimeToMinutes(item.end_time || item.end || item.finish) ?? startMin + 120)
    : startMin + 120
  return { label, date: dateKey, startMinutes: startMin, endMinutes: endMin, ...(tag && { tag }), ...(tagColor && { tagColor }) }
}

function sanitizeTagPalette(raw) {
  const empty = { userTags: [], tagColors: {} }
  if (!raw || typeof raw !== 'object') return empty
  const userTags = Array.isArray(raw.userTags)
    ? [...new Set(raw.userTags.map((t) => String(t).trim()).filter(Boolean))].slice(0, 50).map((t) => t.slice(0, 48))
    : []
  const tagColors = {}
  if (raw.tagColors && typeof raw.tagColors === 'object') {
    for (const [k, v] of Object.entries(raw.tagColors)) {
      const key = String(k).trim().slice(0, 48)
      const val = String(v).trim()
      if (!key || !/^#[0-9A-Fa-f]{3,8}$/.test(val)) continue
      tagColors[key] = val
    }
  }
  return { userTags, tagColors }
}

function parseJsonSchedule(contents) {
  try {
    const data = JSON.parse(contents)
    if (Array.isArray(data)) {
      return data.map(mapJsonScheduleItem).filter(Boolean)
    }
    if (data && typeof data === 'object' && Array.isArray(data.events)) {
      return data.events.map(mapJsonScheduleItem).filter(Boolean)
    }
    return []
  } catch {
    return []
  }
}

function parseIcsSchedule(contents) {
  const events = []
  const blocks = contents.split(/BEGIN:VEVENT/)
  for (let i = 1; i < blocks.length; i++) {
    const end = blocks[i].indexOf('END:VEVENT')
    const body = end >= 0 ? blocks[i].substring(0, end) : blocks[i]
    const summaryM = body.match(/SUMMARY:(.+)/i)
    const label = summaryM ? summaryM[1].trim() : 'Event'
    const dtM = body.match(/DTSTART[^:]*:(\d{4})(\d{2})(\d{2})T?(\d{2})?(\d{2})?/i)
    if (!dtM) continue
    const dateKey = `${dtM[1]}-${dtM[2]}-${dtM[3]}`
    const startMin = parseInt(dtM[4] || '9', 10) * 60 + parseInt(dtM[5] || '0', 10)
    let endMin = startMin + 120
    const deM = body.match(/DTEND[^:]*:(\d{4})(\d{2})(\d{2})T?(\d{2})?(\d{2})?/i)
    if (deM) endMin = parseInt(deM[4] || '0', 10) * 60 + parseInt(deM[5] || '0', 10)
    const catM = body.match(/CATEGORIES:(.+)/i)
    const tag = catM ? catM[1].trim() : undefined
    events.push({ label, date: dateKey, startMinutes: startMin, endMinutes: endMin, ...(tag && { tag }) })
  }
  return events
}

/**
 * Full schedule payload: events plus optional tag registry (custom tags / colors)
 * so tags created without shifts survive reload (saved with calendar-edits.json).
 */
export function parseScheduleStoragePayload(contents, fileType) {
  const emptyPalette = { userTags: [], tagColors: {} }
  const ft = (fileType || '').toLowerCase()
  if (ft === 'json') {
    try {
      const data = JSON.parse(contents)
      if (data && typeof data === 'object' && !Array.isArray(data) && Array.isArray(data.events)) {
        const events = data.events.map(mapJsonScheduleItem).filter(Boolean)
        return { events, tagPalette: sanitizeTagPalette(data.tagPalette) }
      }
    } catch {
      /* fall through */
    }
  }
  const events = (() => {
    switch (ft) {
      case 'csv':
      case 'txt':
        return parseCsvSchedule(contents)
      case 'json':
        return parseJsonSchedule(contents)
      case 'ics':
        return parseIcsSchedule(contents)
      default:
        return []
    }
  })()
  return { events, tagPalette: emptyPalette }
}

export function parseScheduleFile(contents, fileType) {
  return parseScheduleStoragePayload(contents, fileType).events
}

// ---------------------------------------------------------------------------
// Calendar component
// ---------------------------------------------------------------------------

export default function WorkScheduleCalendar({
  events = [],
  tagPalette = { userTags: [], tagColors: {} },
  onTagPaletteChange,
  onAddEvent,
  onDeleteEvent,
  onRecolorTag,
}) {
  const [weekOffset, setWeekOffset] = useState(0)
  const hasEvents = events.length > 0

  const [addingForDate, setAddingForDate] = useState(null)
  const [addLabel, setAddLabel] = useState('Work Shift')
  const [addStart, setAddStart] = useState(9 * 60)
  const [addEnd, setAddEnd] = useState(11 * 60)
  const [addTag, setAddTag] = useState('Work')
  const [showCustomTag, setShowCustomTag] = useState(false)
  const [customTagInput, setCustomTagInput] = useState('')
  const [colorPickTag, setColorPickTag] = useState(null)

  const userTags = tagPalette.userTags || []
  const tagColors = tagPalette.tagColors || {}

  const allTags = useMemo(() => {
    const used = new Set(events.map(e => e.tag || 'Work'))
    userTags.forEach(t => used.add(t))
    if (!used.has('Work')) used.add('Work')
    return [...used].sort((a, b) => {
      if (a === 'Work') return -1
      if (b === 'Work') return 1
      return a.localeCompare(b)
    })
  }, [events, userTags])

  useEffect(() => {
    if (!hasEvents) return
    const today = dateToKey(new Date())
    const dates = [...new Set(events.map(e => e.date))].sort()
    const target = dates.find(d => d >= today) || dates[dates.length - 1]
    const targetDate = new Date(target + 'T00:00:00')
    const targetMon = startOfWeekMonday(targetDate)
    const curMon = startOfWeekMonday()
    const diff = Math.round((targetMon - curMon) / (7 * 864e5))
    setWeekOffset(diff)
  }, [events, hasEvents])

  const viewMonday = useMemo(() => {
    const base = startOfWeekMonday()
    base.setDate(base.getDate() + weekOffset * 7)
    return base
  }, [weekOffset])

  const weekDateKeys = useMemo(
    () => DAY_ORDER.map((_, i) => {
      const d = new Date(viewMonday)
      d.setDate(viewMonday.getDate() + i)
      return dateToKey(d)
    }),
    [viewMonday],
  )

  const weekEvents = useMemo(() => {
    const set = new Set(weekDateKeys)
    return events
      .map((e, i) => ({ ...e, _idx: i }))
      .filter(e => set.has(e.date))
  }, [events, weekDateKeys])

  const { minMin, maxMin, hourTicks } = useMemo(() => {
    const min = 6 * 60
    const max = 24 * 60
    const ticks = []
    for (let m = min; m <= max; m += 60) ticks.push(m)
    return { minMin: min, maxMin: max, hourTicks: ticks }
  }, [])

  const range = Math.max(maxMin - minMin, 60)
  const PAD = 0.04
  const pos = (m) => PAD + (1 - 2 * PAD) * ((m - minMin) / range)
  const weekLine = useMemo(() => formatWeekRange(viewMonday), [viewMonday])
  const GRID_PX = 580

  const handleColumnClick = useCallback((e, dayKey) => {
    if (!onAddEvent) return
    if (addingForDate) return
    if (e.target.closest('.work-cal-block')) return
    const rect = e.currentTarget.getBoundingClientRect()
    const yPct = (e.clientY - rect.top) / rect.height
    const rawMin = minMin + ((yPct - PAD) / (1 - 2 * PAD)) * range
    const snapped = Math.round(rawMin / 30) * 30
    const clamped = Math.max(6 * 60, Math.min(23 * 60, snapped))
    setAddingForDate(dayKey)
    setAddLabel('Work Shift')
    setAddStart(clamped)
    setAddEnd(Math.min(clamped + 120, 24 * 60))
    setAddTag('Work')
    setShowCustomTag(false)
    setCustomTagInput('')
  }, [onAddEvent, addingForDate, minMin, range])

  const handleAddSubmit = useCallback(() => {
    if (!addingForDate || !onAddEvent) return
    if (addEnd <= addStart) return
    const resolvedColor = tagColors[addTag] || null
    onAddEvent({
      label: addLabel.trim() || 'Work Shift',
      date: addingForDate,
      startMinutes: addStart,
      endMinutes: addEnd,
      tag: addTag,
      ...(resolvedColor && { tagColor: resolvedColor }),
    })
    setAddingForDate(null)
  }, [addingForDate, addLabel, addStart, addEnd, addTag, onAddEvent])

  const handleDelete = useCallback((globalIdx, e) => {
    e.stopPropagation()
    if (onDeleteEvent) onDeleteEvent(globalIdx)
  }, [onDeleteEvent])

  const commitCustomTag = useCallback(() => {
    const name = customTagInput.trim()
    if (!name || !onTagPaletteChange) return
    onTagPaletteChange({
      userTags: userTags.includes(name) ? userTags : [...userTags, name],
      tagColors,
    })
    setAddTag(name)
    setShowCustomTag(false)
    setCustomTagInput('')
  }, [customTagInput, onTagPaletteChange, userTags, tagColors])

  const handleColorPick = useCallback((color) => {
    if (!colorPickTag || !onTagPaletteChange) return
    const nextColors = { ...tagColors, [colorPickTag]: color }
    onTagPaletteChange({ userTags, tagColors: nextColors })
    if (onRecolorTag) onRecolorTag(colorPickTag, color)
    setColorPickTag(null)
  }, [colorPickTag, onRecolorTag, onTagPaletteChange, userTags, tagColors])

  const addDateLabel = addingForDate
    ? new Date(addingForDate + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
    : ''

  return (
    <section className="work-cal" aria-labelledby="work-cal-title">
      <div className="work-cal-header-row">
        <div className="work-cal-header-text">
          <h2 id="work-cal-title" className="work-cal-title">Weekly View</h2>
          <div className="work-cal-nav" role="group" aria-label="Week navigation">
            <button type="button" className="work-cal-nav-btn" onClick={() => setWeekOffset(w => w - 1)}>
              Previous
            </button>
            <span className="work-cal-nav-range">{weekLine}</span>
            <button type="button" className="work-cal-nav-btn" onClick={() => setWeekOffset(w => w + 1)}>
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Always-visible tag bar */}
      <div className="work-cal-tagbar">
        <span className="work-cal-tagbar-label">Tags</span>
        {allTags.map(t => (
          <span key={t} className="work-cal-tagbar-item" style={{ position: 'relative' }}>
            <span
              className="work-cal-tagbar-dot"
              style={{ background: getTagColor(t, allTags, tagColors) }}
              onClick={() => setColorPickTag(prev => prev === t ? null : t)}
              title="Change color"
            />
            <span className="work-cal-tagbar-name">{t}</span>

            {colorPickTag === t && (<>
              <div className="work-cal-color-backdrop" onClick={() => setColorPickTag(null)} />
              <div className="work-cal-color-picker" onClick={e => e.stopPropagation()}>
                <div className="work-cal-color-grid">
                  {COLOR_CHOICES.map(c => (
                    <button
                      key={c}
                      type="button"
                      className={`work-cal-color-swatch${getTagColor(t, allTags, tagColors) === c ? ' work-cal-color-swatch--active' : ''}`}
                      style={{ background: c }}
                      onClick={() => handleColorPick(c)}
                      aria-label={c}
                    />
                  ))}
                  <label className="work-cal-color-custom" title="Custom color">
                    <input
                      type="color"
                      value={getTagColor(t, allTags, tagColors)}
                      onChange={e => handleColorPick(e.target.value)}
                      className="work-cal-color-native"
                    />
                    <span className="work-cal-color-custom-icon">⋯</span>
                  </label>
                </div>
              </div>
            </>)}
          </span>
        ))}
        {!showCustomTag ? (
          <button
            type="button"
            className="work-cal-tagbar-add"
            onClick={() => { setShowCustomTag(true); setCustomTagInput('') }}
          >
            + New Tag
          </button>
        ) : (
          <span className="work-cal-custom-tag-wrap">
            <input
              className="work-cal-custom-tag-input"
              type="text"
              value={customTagInput}
              onChange={e => setCustomTagInput(e.target.value)}
              placeholder="Tag name"
              autoFocus
              onKeyDown={e => { if (e.key === 'Enter') commitCustomTag(); if (e.key === 'Escape') setShowCustomTag(false) }}
            />
            <button type="button" className="work-cal-custom-tag-ok" onClick={commitCustomTag}>OK</button>
          </span>
        )}
      </div>

      {addingForDate && (
        <div className="work-cal-add-form">
          <span className="work-cal-add-form-title">Add shift — {addDateLabel}</span>
          <div className="work-cal-add-form-fields">
            <input
              className="work-cal-add-input"
              type="text"
              value={addLabel}
              onChange={e => setAddLabel(e.target.value)}
              placeholder="Shift name"
              onKeyDown={e => { if (e.key === 'Enter') handleAddSubmit() }}
            />
            <div className="work-cal-add-tags">
              <span className="work-cal-add-tags-label">Tag:</span>
              {allTags.map(t => (
                <button
                  key={t}
                  type="button"
                  className={`work-cal-tag-pill${addTag === t ? ' work-cal-tag-pill--active' : ''}`}
                  style={{ '--pill-color': getTagColor(t, allTags, tagColors) }}
                  onClick={() => setAddTag(t)}
                >
                  <span className="work-cal-tag-dot" style={{ background: getTagColor(t, allTags, tagColors) }} />
                  {t}
                </button>
              ))}
            </div>
            <select className="work-cal-add-select" value={addStart} onChange={e => setAddStart(Number(e.target.value))}>
              {TIME_OPTIONS.map(m => <option key={m} value={m}>{formatHm(m)}</option>)}
            </select>
            <span className="work-cal-add-to">to</span>
            <select className="work-cal-add-select" value={addEnd} onChange={e => setAddEnd(Number(e.target.value))}>
              {TIME_OPTIONS.filter(m => m > addStart).map(m => <option key={m} value={m}>{formatHm(m)}</option>)}
            </select>
            <button type="button" className="work-cal-add-submit" onClick={handleAddSubmit}>Add</button>
            <button type="button" className="work-cal-add-cancel" onClick={() => setAddingForDate(null)}>Cancel</button>
          </div>
        </div>
      )}

      <div className="work-cal-panel">
        <div className="work-cal-table" role="img" aria-label="Weekly work schedule">
          <div className="work-cal-corner" aria-hidden="true" />
          {DAY_ORDER.map((d, i) => (
            <div key={`h-${d}`} className="work-cal-col-head">
              <span className="work-cal-col-day">{d}</span>
              <span className="work-cal-col-date">{formatDayDate(viewMonday, i)}</span>
            </div>
          ))}

          <div className="work-cal-y-labels" style={{ height: GRID_PX }}>
            {hourTicks.map(m => {
              const h24 = Math.floor(m / 60)
              const mm = m % 60
              const ampm = h24 >= 12 ? 'PM' : 'AM'
              const h12 = h24 % 12 === 0 ? 12 : h24 % 12
              return (
                <span key={m} className="work-cal-y-tick" style={{ top: `${pos(m) * 100}%` }}>
                  {h12}:{mm === 0 ? '00' : String(mm).padStart(2, '0')} {ampm}
                </span>
              )
            })}
          </div>

          {DAY_ORDER.map((d, di) => {
            const dayKey = weekDateKeys[di]
            const dayEvts = weekEvents.filter(e => e.date === dayKey)
            return (
              <div
                key={`b-${d}`}
                className={`work-cal-col-body${onAddEvent && !addingForDate ? ' work-cal-col-body--clickable' : ''}`}
                style={{ height: GRID_PX }}
                onClick={onAddEvent && !addingForDate ? (e) => handleColumnClick(e, dayKey) : undefined}
              >
                {hourTicks.map(m => (
                  <div key={m} className="work-cal-gridline" style={{ top: `${pos(m) * 100}%` }} />
                ))}
                {dayEvts.map((e) => {
                  const top = pos(e.startMinutes) * 100
                  const h = (1 - 2 * PAD) * ((e.endMinutes - e.startMinutes) / range) * 100
                  const tagName = e.tag || 'Work'
                  const baseColor = getTagColor(tagName, allTags, tagColors)
                  return (
                    <div
                      key={e._idx}
                      className="work-cal-block"
                      style={{
                        top: `${top}%`,
                        height: `${Math.max(h, 8)}%`,
                        background: `linear-gradient(160deg, ${baseColor} 0%, ${darkenHex(baseColor, 0.1)} 55%, ${darkenHex(baseColor, 0.22)} 100%)`,
                      }}
                      title={`${stripDayPrefix(e.label)} ${formatHm(e.startMinutes)} – ${formatHm(e.endMinutes)}`}
                    >
                      {onDeleteEvent && (
                        <button
                          type="button"
                          className="work-cal-block-delete"
                          onClick={(ev) => handleDelete(e._idx, ev)}
                          aria-label={`Delete ${stripDayPrefix(e.label)}`}
                        >
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden>
                            <path d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                          </svg>
                        </button>
                      )}
                      <span className="work-cal-block-main">{stripDayPrefix(e.label)}</span>
                      <span className="work-cal-block-time">
                        {formatHm(e.startMinutes)} – {formatHm(e.endMinutes)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>

      {!hasEvents && (
        <p className="work-cal-empty-msg">
          {onAddEvent
            ? 'No shifts yet. Click any day column above to add a shift, or upload a schedule file.'
            : 'No schedule uploaded yet. Use the button above to upload your work schedule — your shifts will appear here.'}
        </p>
      )}
      {hasEvents && weekEvents.length === 0 && (
        <p className="work-cal-empty-week">
          No shifts scheduled this week.{onAddEvent ? ' Click a day column to add one, or use navigation to browse other weeks.' : ' Use the navigation to browse other weeks.'}
        </p>
      )}
    </section>
  )
}
