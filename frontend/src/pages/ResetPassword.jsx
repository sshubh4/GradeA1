import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import illustrationImage from '../assets/login-illustration.png'
import './ForgetPassword.css'

const getApiBase = () =>
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000/backend/api'
    : '/CSE442/2026-Spring/cse-442b/backend/api'

function ResetPassword() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    if (!token) {
      setError('Invalid or missing reset link. Please request a new password reset.')
    }
  }, [token])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMessage('')

    if (!token) {
      setError('Invalid reset link.')
      return
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setIsLoading(true)

    try {
      const res = await fetch(`${getApiBase()}/reset_password.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ token, new_password: password })
      })

      const data = await res.json().catch(() => ({}))

      if (res.ok && data.success) {
        setSuccessMessage(data.message || 'Password reset! Redirecting to login...')
        setTimeout(() => navigate('/login'), 2000)
      } else {
        setError(data.message || 'Invalid or expired reset link. Please request a new password reset.')
      }
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  if (!token) {
    return (
      <div className="forget-password-container">
        <div className="forget-password-content">
          <div className="forget-password-form-section">
            <div className="forget-password-form-wrapper">
              <h1 className="forget-password-title">Reset Password</h1>
              <p className="forget-password-error" role="alert">{error}</p>
              <Link to="/forgot-password" className="back-to-login-button" style={{ display: 'inline-block', marginTop: 16 }}>
                Request new reset link
              </Link>
              <button type="button" className="back-to-login-button" onClick={() => navigate('/login')}>
                Back to Login
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="forget-password-container">
      <div className="forget-password-content">
        <div className="forget-password-form-section">
          <div className="forget-password-form-wrapper">
            <h1 className="forget-password-title">Set New Password</h1>

            <form onSubmit={handleSubmit} className="forget-password-form">
              {successMessage && (
                <p className="forget-password-success" role="status">{successMessage}</p>
              )}
              {error && <p className="forget-password-error" role="alert">{error}</p>}
              <div className="form-group">
                <label htmlFor="password">New Password</label>
                <input
                  type="password"
                  id="password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); if (error) setError('') }}
                  placeholder="Enter new password (min 8 characters)"
                  disabled={isLoading}
                  className="form-input"
                  required
                  minLength={8}
                />
              </div>
              <div className="form-group">
                <label htmlFor="confirmPassword">Confirm Password</label>
                <input
                  type="password"
                  id="confirmPassword"
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); if (error) setError('') }}
                  placeholder="Confirm new password"
                  disabled={isLoading}
                  className="form-input"
                  required
                />
              </div>

              <button type="submit" className="submit-button" disabled={isLoading}>
                {isLoading ? 'Resetting...' : 'Reset Password'}
              </button>
              <button
                type="button"
                className="back-to-login-button"
                onClick={() => navigate('/login')}
              >
                Back to Login
              </button>
            </form>
          </div>
        </div>
        <div className="forget-password-illustration-panel">
          <div className="illustration-content">
            <img src={illustrationImage} alt="" className="illustration-image" />
          </div>
        </div>
      </div>
    </div>
  )
}

export default ResetPassword
