import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './ForgetPassword.css'
import illustrationImage from '../assets/login-illustration.png'

function ForgetPassword() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMessage('')

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Email does not exist')
      return
    }

    setIsLoading(true)

    try {
      const apiUrl = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
        ? 'http://localhost:8000/backend/api/forgot_password.php'
        : '/CSE442/2026-Spring/cse-442b/backend/api/forgot_password.php'

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: trimmedEmail })
      })

      const data = await response.json().catch(() => ({}))

      if (response.ok && data.success) {
        setSuccessMessage(data.message || 'Email sent!')
      } else {
        setError(data.message || 'Email does not exist')
      }
    } catch {
      setError('Email does not exist')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="forget-password-container">
      <div className="mobile-illustration-background">
        <img src={illustrationImage} alt="" className="mobile-illustration-image" />
      </div>
      <div className="forget-password-content">
        <div className="forget-password-form-section">
          <div className="forget-password-form-wrapper">
            <p className="auth-app-name" aria-hidden>Grade <span className="auth-app-name-accent">A1</span></p>
            <h1 className="forget-password-title">Forgot Password?</h1>

            <form onSubmit={handleSubmit} className="forget-password-form">
              {successMessage && (
                <p className="forget-password-success" role="status">{successMessage}</p>
              )}
              {error && <p className="forget-password-error" role="alert">{error}</p>}
              <div className="form-group">
                <label htmlFor="email">Email address</label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (error) setError('')
                    if (successMessage) setSuccessMessage('')
                  }}
                  placeholder="Enter your email"
                  disabled={isLoading}
                  className="form-input"
                />
              </div>

              <button
                type="submit"
                className="submit-button"
                disabled={isLoading}
              >
                {isLoading ? 'Sending...' : 'Reset'}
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

export default ForgetPassword
