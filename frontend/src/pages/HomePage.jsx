import React from 'react'
import './HomePage.css'

const courses = [
  { id: 1, code: 'CSE 442', title: 'Database Systems', next: 'Tomorrow, 10:00 AM', progress: 68 },
  { id: 2, code: 'MTH 309', title: 'Linear Algebra', next: 'Friday, 2:00 PM', progress: 75 },
]

const deadlines = [
  { id: 1, title: 'Database Design Project', course: 'CSE 442', date: 'Feb 8 · 11:59 PM', color: 'red' },
  { id: 2, title: 'Linear Algebra Quiz', course: 'MTH 309', date: 'Feb 10 · 10:00 AM', color: 'yellow' },
  { id: 3, title: 'Lab Report Submission', course: 'CSE 442', date: 'Feb 12 · 11:59 PM', color: 'green' },
  { id: 4, title: 'Problem Set 4', course: 'MTH 309', date: 'Feb 15 · 11:59 PM', color: 'green' },
  { id: 5, title: 'Final Project Proposal', course: 'CSE 442', date: 'Feb 18 · 11:59 PM', color: 'red' },
  { id: 6, title: 'Midterm Exam', course: 'MTH 309', date: 'Feb 20 · 2:00 PM', color: 'red' },
]

export default function HomePage() {
  return (
    <div className="homepage-root">
      <header className="topbar">
        <div className="brand">Wellness Hub</div>
        <nav className="navlinks">
          <a>My Performance</a>
          <a>Settings</a>
          <a>Piazza</a>
          <a>Schedule Upload</a>
        </nav>
        <div className="logout">Logout</div>
      </header>

      <main className="container">
        <div className="page-inner">
          <section className="main-column">
          <div className="card stress-forecast">
            <h2>Weekly Stress Forecast</h2>
            <div className="week-markers">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <div key={d} className="marker">
                  <div className="dot" />
                  <div className="label">{d}</div>
                </div>
              ))}
            </div>
            <div className="load-row">
              <div className="load-label">Load:</div>
              <div className="load-bar">
                <div className="load-fill" />
              </div>
            </div>
          </div>

          <div className="section-header">
            <h3 className="section-title">Current Courses</h3>
            <button className="add-button" aria-label="Add">+</button>
          </div>
          <div className="courses">
            {courses.map((c) => (
              <div className="card course-card" key={c.id}>
                <div className="course-left">
                  <div className="course-code">{c.code}</div>
                  <div className="course-title">{c.title}</div>
                  <div className="course-next">Next class: {c.next}</div>
                  <div className="course-progress">
                    <div className="progress-label">Course Progress</div>
                    <div className="progress-row">
                      <div className="progress-bar">
                        <div className="progress-fill" style={{ width: `${c.progress}%` }} />
                      </div>
                      <div className="progress-percent">{c.progress}%</div>
                    </div>
                  </div>
                </div>
                <div className="course-action">
                  <button className="view-btn" aria-label={`View ${c.code}`}>
                    <span>View</span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                      <path d="M5 12h14" stroke="#e0e0ea" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M13 5l7 7-7 7" stroke="#e1e1eca7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="card insight">
            <h4>Daily Insight</h4>
            <blockquote>
              "Balance is not something you find, it's something you create. Take time today to focus on what truly matters."
            </blockquote>
            <div className="insight-date">Thursday, February 5, 2026</div>
          </div>
        </section>

        <aside className="sidebar">
          <div className="sidebar-card">
            <h4>Upcoming Deadlines</h4>
            <ul className="deadlines">
              {deadlines.map((d) => (
                <li key={d.id} className="deadline-item">
                  <span className={`dot ${d.color}`} />
                  <div className="deadline-info">
                    <div className="deadline-title">{d.title}</div>
                    <div className="deadline-meta">{d.course} · {d.date}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>
        </div>
      </main>
    </div>
  )
}
