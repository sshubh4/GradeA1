import { useState, useEffect } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import './Login.css'
import illustrationImage from '../assets/login-illustration.png'
import { isInstructor } from '../utils/userRole'

function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const signupSuccess = location.state?.message
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [loginSuccessPopup, setLoginSuccessPopup] = useState(null)
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth <= 768)
    }
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  // Email validation function
  const validateEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return emailRegex.test(email)
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
    if (error) setError('')
    // Clear email error when user starts typing
    if (name === 'email' && emailError) {
      setEmailError('')
    }
  }

  const handleEmailBlur = (e) => {
    const email = e.target.value
    if (email && !validateEmail(email)) {
      setEmailError('Please enter a valid email address')
    } else {
      setEmailError('')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setEmailError('')
    
    // Validate email format
    if (!validateEmail(formData.email)) {
      setEmailError('Please enter a valid email address')
      return
    }

    setIsLoading(true)

    try {
      // Local dev: use PHP server on port 8000
      // Production: use relative path (works on Aptitude/Cattle)
      const apiUrl = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:8000/backend/api/login.php'
        : '/CSE442/2026-Spring/cse-442b/backend/api/login.php'
      
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include', // Important for cookies
        body: JSON.stringify({
          email: formData.email,
          password: formData.password
        })
      })

      // Check if response is ok before parsing JSON
      if (!response.ok) {
        const errorText = await response.text()
        console.error('Login API error:', response.status, errorText)
        setError('Login failed. Please check your credentials.')
        return
      }

      const data = await response.json()

      if (data.success) {
        /*
         * Login success: redirect immediately. The me.php probe tells us the
         * user's role and whether onboarding is complete; we navigate as soon
         * as it resolves (no artificial delay). The brief success popup stays
         * on screen only for the duration of that probe (usually <300 ms).
         */
        const displayName = data.user?.username || data.user?.email || formData.email
        setLoginSuccessPopup(displayName)
        const meUrl = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
          ? 'http://localhost:8000/backend/api/me.php'
          : '/CSE442/2026-Spring/cse-442b/backend/api/me.php'
        try {
          const meRes = await fetch(meUrl, { credentials: 'include' })
          const meData = meRes.ok ? await meRes.json() : null
          const role = meData?.user?.role || data.user?.role
          const emailForRole =
            meData?.user?.email || data.user?.email || formData.email
          const onboardingComplete =
            meData?.onboarding_complete ?? meData?.user?.onboarding_complete
          const shouldOnboard =
            !isInstructor(role, emailForRole) && !onboardingComplete
          setLoginSuccessPopup(null)
          navigate(shouldOnboard ? '/onboarding' : '/homepage')
        } catch {
          setLoginSuccessPopup(null)
          navigate('/homepage')
        }
        return
      } else {
        // Login failed - show error message
        setError(data.message || 'Login failed. Please check your credentials.')
      }
    } catch (err) {
      // Network error or other exception
      console.error('Login error:', err)
      setError(`Login failed: ${err.message}. Make sure PHP server is running on port 8000.`)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="login-container">
      {loginSuccessPopup && (
        <div className="login-success-popup" role="alert">
          {loginSuccessPopup} logged in
        </div>
      )}
      <div className="login-wrapper">
        {/* Mobile Background Illustration */}
        <div className="mobile-illustration-background">
          <img 
            src={illustrationImage} 
            alt="Login illustration background" 
            className="mobile-illustration-image"
          />
        </div>

        {/* Left Panel - Login Form */}
        <div className="login-form-panel">
          <div className="login-content">
            <p className="auth-app-name" aria-hidden>Grade <span className="auth-app-name-accent">A1</span></p>
            <h1 className="login-title">Welcome back!</h1>
            <p className="login-subtitle">Enter your credentials to access your account</p>

            <form onSubmit={handleSubmit} className="login-form">
              {signupSuccess && (
                <div className="login-success-banner" role="status" style={{ color: '#059669', background: '#d1fae5', padding: '12px 16px', borderRadius: 8, marginBottom: 16 }}>
                  {signupSuccess}
                </div>
              )}
              {error && (
                <div className="error-message" role="alert">
                  {error}
                </div>
              )}

              <div className="form-group">
                <label htmlFor="email">Email address</label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  onBlur={handleEmailBlur}
                  required
                  autoComplete="email"
                  placeholder={isMobile ? "Enter your email address" : "Enter your email"}
                  className={`form-input ${emailError ? 'input-error' : ''}`}
                  maxLength={255}
                />
                {emailError && (
                  <div className="field-error-message" role="alert">
                    {emailError}
                  </div>
                )}
              </div>

              <div className="form-group">
                <div className="password-label-row">
                  <label htmlFor="password">Password</label>
                  <Link to="/forgot-password" className="forgot-password-link">Forgot password?</Link>
                </div>
                <div className="password-input-wrapper">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    id="password"
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    required
                    autoComplete="current-password"
                    placeholder={isMobile ? "Enter your password" : "Enter your password"}
                    className="form-input password-input"
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                        <path d="M10 3C5 3 1.73 7.11 1 10c.73 2.89 4 7 9 7s8.27-4.11 9-7c-.73-2.89-4-7-9-7zM10 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" fill="currentColor"/>
                        <path d="M2 2l16 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                      </svg>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                        <path d="M10 3C5 3 1.73 7.11 1 10c.73 2.89 4 7 9 7s8.27-4.11 9-7c-.73-2.89-4-7-9-7zM10 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" fill="currentColor"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <button 
                type="submit" 
                className="login-button"
                disabled={isLoading}
              >
                {isLoading ? 'Logging in...' : 'Login'}
              </button>
            </form>

            <div className="signup-link">
              <span className="signup-text-desktop">Don't have an account? </span>
              <span className="signup-text-mobile">You don't have an account? </span>
              <Link to="/create-account">Sign up</Link>
            </div>
          </div>
        </div>

        {/* Right Panel - Illustration (Desktop only) */}
        <div className="login-illustration-panel">
          <div className="illustration-content">
            {/* Custom illustration image */}
            <img 
              src={illustrationImage} 
              alt="Login illustration" 
              className="illustration-image"
            />
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
