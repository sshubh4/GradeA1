import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { isInstructor } from '../utils/userRole'
import './AppNav.css'

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

/** Shown to students only; instructors see no course nav links */
const STUDENT_NAV_ITEMS = [
  { id: 'my-performance', label: 'My Performance', path: '/my-performance', icon: 'chart' },
  { id: 'student_schedule_upload', label: 'Work Schedule', path: '/student_schedule_upload', icon: 'calendar' },
]

const ChartIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M3 3v18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7 12l4-4 4 4 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const SettingsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2" />
    <path d="M12 1v6m0 6v6M5.64 5.64l4.24 4.24m4.24 4.24l4.24 4.24M1 12h6m6 0h6M5.64 18.36l4.24-4.24m4.24-4.24l4.24-4.24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
)

const PiazzaIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
    <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
)

const CalendarIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="3" y="4" width="18" height="18" rx="2" stroke="currentColor" strokeWidth="2" />
    <path d="M16 2v4M8 2v4M3 10h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
)

const LogoutIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M16 17l5-5-5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const CloseIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
)

const iconMap = { chart: ChartIcon, settings: SettingsIcon, piazza: PiazzaIcon, calendar: CalendarIcon }

export default function AppNav({
  userEmail,
  activePage,
  brandMobileLabel,
  onBrandClick,
  disableNavigation,
  /** When set, shows centered page title (e.g. My Performance dashboard) */
  pageBreadcrumb,
  /** My Performance reference layout: full-width bar, no centered breadcrumb */
  perfLayout,
}) {
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [userRole, setUserRole] = useState(null)
  const [meEmail, setMeEmail] = useState(null)

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [menuOpen])

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 900) setMenuOpen(false)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    const base = getApiBase()
    fetch(`${base}/me.php`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success && data?.user) {
          setUserRole(data.user.role ?? 'student')
          setMeEmail(data.user.email ?? null)
        }
      })
      .catch(() => {
        // ignore; nav still works without role
      })
  }, [])

  const handleLogout = () => {
    setMenuOpen(false)
    const base = getApiBase()
    const logoutUrl = base.replace(/\/api\/?$/, '') + '/logout_redirect.php'
    window.location.href = logoutUrl
  }

  const closeMenu = () => setMenuOpen(false)

  const handleBrandClick = () => {
    if (disableNavigation) return
    if (onBrandClick) {
      onBrandClick()
    } else {
      closeMenu()
      navigate('/homepage')
    }
  }

  const navItemClick = (item) => {
    if (disableNavigation || item.static) return
    closeMenu()
    navigate(item.path)
  }

  const renderNavItem = (item, isMobile = false) => {
    const Icon = iconMap[item.icon] || SettingsIcon
    const isActive = activePage === item.id
    const cn = isMobile ? 'appnav-menu-nav-btn' : 'appnav-nav-btn'
    const staticCn = isMobile ? 'appnav-menu-nav-btn-static' : 'appnav-nav-btn-static'
    const activeCn = isMobile ? 'appnav-menu-nav-btn-active' : 'appnav-nav-btn-active'

    if (item.static) {
      return (
        <span key={item.id} className={`${cn} ${staticCn}`}>
          <Icon />
          {item.label}
        </span>
      )
    }
    return (
      <button
        key={item.id}
        type="button"
        className={`${cn} ${isActive ? activeCn : ''}`}
        onClick={() => navItemClick(item)}
        disabled={isActive}
      >
        <Icon />
        {item.label}
      </button>
    )
  }

  const emailForRole = userEmail || meEmail
  const showStudentNav = !isInstructor(userRole, emailForRole)
  const visibleNavItems = showStudentNav ? STUDENT_NAV_ITEMS : []

  return (
    <>
      <header
        className={`appnav-topbar ${pageBreadcrumb && !perfLayout ? 'appnav-topbar--crumb' : ''} ${perfLayout ? 'appnav-topbar--perf' : ''}`}
      >
        <button
          type="button"
          className="appnav-hamburger-btn"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
          </svg>
        </button>
        <div className="appnav-topbar-left">
          <div className="appnav-brand-wrap">
            <button
              type="button"
              className="appnav-brand appnav-brand-desktop"
              onClick={() => { closeMenu(); handleBrandClick(); }}
            >
              Wellness Hub
            </button>
            {brandMobileLabel && (
              <span className="appnav-brand appnav-brand-mobile-only">{brandMobileLabel}</span>
            )}
          </div>
          <nav className="appnav-navlinks" aria-label="Main">
            {visibleNavItems.map((item) => renderNavItem(item, false))}
          </nav>
        </div>
        {pageBreadcrumb && !perfLayout && (
          <div className="appnav-topbar-center" aria-hidden={false}>
            <span className="appnav-breadcrumb">{pageBreadcrumb}</span>
          </div>
        )}
        <div className="appnav-topbar-right">
          {userEmail && <span className="appnav-topbar-user-email">{userEmail}</span>}
          <button type="button" className="appnav-logout-btn appnav-desktop-logout" onClick={handleLogout}>
            <LogoutIcon />
            Logout
          </button>
          <button type="button" className="appnav-mobile-logout-btn" onClick={handleLogout} aria-label="Logout">
            <LogoutIcon size={24} />
          </button>
        </div>
      </header>

      {createPortal(
        <>
          {menuOpen && (
            <div className="appnav-menu-overlay" onClick={closeMenu} aria-hidden="true" />
          )}
          <aside className={`appnav-hamburger-menu ${menuOpen ? 'open' : ''}`}>
            <div className="appnav-menu-header">
              <div className="appnav-menu-header-top">
                <button
                  type="button"
                  className="appnav-menu-brand"
                  onClick={() => { closeMenu(); handleBrandClick(); }}
                >
                  Wellness Hub
                </button>
                <button type="button" className="appnav-menu-close" onClick={closeMenu} aria-label="Close menu">
                  <CloseIcon />
                </button>
              </div>
              {userEmail && <span className="appnav-menu-user-email">{userEmail}</span>}
            </div>
            <nav className="appnav-menu-nav" aria-label="Main">
              {visibleNavItems.map((item) => renderNavItem(item, true))}
            </nav>
            <div className="appnav-menu-divider" />
            <button type="button" className="appnav-menu-logout" onClick={handleLogout}>
              <LogoutIcon size={20} />
              Logout
            </button>
          </aside>
        </>,
        document.body
      )}
    </>
  )
}
