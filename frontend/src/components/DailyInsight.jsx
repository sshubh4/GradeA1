import React from 'react'
import insightImage from '../assets/image.png'
import './DailyInsight.css'

/** Seven wellness-themed quotes; one per calendar day via epoch-day rotation */
const INSIGHT_QUOTES = [
  'Balance is not something you find—it is something you create. Take time today to focus on what truly matters.',
  'Small steps toward rest and clarity count. Protect one block of time today that is only yours.',
  'Your energy is finite; spend it on work that aligns with what you value most this week.',
  'Notice tension without judgment. A short pause before the next task can change the whole day.',
  'Connection supports wellbeing. Reach out to one person today—even a brief check-in helps.',
  'Sleep and movement are foundations, not luxuries. Honor them like any other commitment.',
  'Progress beats perfection. Celebrate one thing you showed up for, however modest it seems.',
]

function quoteIndexForToday() {
  const epochDay = Math.floor(Date.now() / 86400000)
  return ((epochDay % 7) + 7) % 7
}

function formatInsightDate() {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function DailyInsight() {
  const quote = INSIGHT_QUOTES[quoteIndexForToday()]
  const dateLine = formatInsightDate()

  return (
    <div className="card insight insight-card daily-insight">
      <h4 className="insight-title">
        <img src={insightImage} alt="" className="insight-icon" />
        Daily Insight
      </h4>
      <blockquote>&ldquo;{quote}&rdquo;</blockquote>
      <div className="insight-date">{dateLine}</div>
    </div>
  )
}
