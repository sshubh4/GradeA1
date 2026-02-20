import React from 'react'
import { useNavigate } from 'react-router-dom'
import './HomePage.css'
import insightImage from '../assets/image.png'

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
  const navigate = useNavigate()

  const handleLogout = () => {
    navigate('/login')
  }

  return (
    <div className="homepage-root">
      <header className="topbar">
        <div className="brand">Wellness Hub</div>
        <nav className="navlinks">
          <button className="nav-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M3 3v18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M7 12l4-4 4 4 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            My Performance
          </button>
          <button className="nav-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2"/>
              <path d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
            Settings
          </button>
          <button className="nav-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2"/>
              <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
            Piazza
          </button>
          <button className="nav-btn">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2"/>
              <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
            Schedule Upload
          </button>
        </nav>
        <button className="logout-btn" onClick={handleLogout}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M16 17l5-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Logout
        </button>
      </header>

      <main className="container">
        <div className="page-inner">
          <section className="main-column">
          <button type="button" className="card stress-forecast clickable-tile">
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
              <div className="load-bar-wrapper">
                <div className="load-bar">
                  <div className="load-fill" />
                </div>
                <div className="load-labels">
                  <span className="load-low">Low</span>
                  <span className="load-high">High</span>
                </div>
              </div>
            </div>
          </button>

          <div className="section-header">
            <h3 className="section-title">Current Courses</h3>
            <button className="add-button" aria-label="Add">+</button>
          </div>
          <div className="courses">
            {courses.map((c) => (
              <button type="button" className="card course-card clickable-tile" key={c.id}>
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
                  <span className="view-btn">
                    <span>View</span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
                      <path d="M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M13 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </div>
              </button>
            ))}
          </div>

          <div className="card insight">
            <h4 className="insight-title">
              <img src={insightImage} alt="Daily Insight" className="insight-icon" />
              Daily Insight
            </h4>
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
                    <div className="deadline-course">{d.course}</div>
                    <div className="deadline-date">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="1.5"/>
                        <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                      <span>{d.date}</span>
                    </div>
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
