import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './ForgetPassword.css'
import illustrationImage from '../assets/login-illustration.png'

function ForgetPassword() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (e) => {
    const form = e.target
    
    // Always prevent default to avoid page reload
    e.preventDefault()
    
    // Check if form is valid - reportValidity() shows validation message if invalid
    if (!form.reportValidity()) {
      // Form is invalid - browser validation message is shown, stop here
      return
    }
    
    // Form is valid, proceed with submission
    setIsLoading(true)
    
    // Simulate API call
    setTimeout(() => {
      setIsLoading(false)
      setIsSubmitted(true)
    }, 1000)
  }

  return (
    <div className="forget-password-container">
      <div className="mobile-illustration-background">
        <img src={illustrationImage} alt="" className="mobile-illustration-image" />
      </div>
      <div className="forget-password-content">
        <div className="forget-password-form-section">
          <div className="forget-password-form-wrapper">
          {!isSubmitted ? (
            <>
              <h1 className="forget-password-title">Forgot Password?</h1>
              
              <form onSubmit={handleSubmit} className="forget-password-form">
                <div className="form-group">
                  <label htmlFor="email">Email address</label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    required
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
            </>
          ) : (
          <div className="success-message">
            <div className="success-icon">✓</div>
            <h2>Check Your Email</h2>
            <p>
              We've sent a password reset link to <strong>{email}</strong>
            </p>
            <p className="success-note">
              Please check your inbox and click the link to reset your password.
            </p>
            <button 
              onClick={() => {
                setIsSubmitted(false)
                setEmail('')
              }}
              className="resend-button"
            >
              Resend Email
            </button>
            <button
              onClick={() => navigate('/login')}
              className="back-to-login-button"
            >
              Back to Login
            </button>
          </div>
        )}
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
