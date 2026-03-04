import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import './CreateAccount.css';
import illustrationImage from '../assets/login-illustration.png';

const getApiBase = () =>
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000/backend/api'
    : '/CSE442/2026-Spring/cse-442b/backend/api';

const CreateAccount = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const [idFile, setIdFile] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords must match exactly (case-sensitive).');
      return;
    }

    if (!agreeToTerms) {
      setError('Please agree to the terms & policy.');
      return;
    }

    const email = formData.email.trim().toLowerCase();
    if (!email.endsWith('@buffalo.edu')) {
      setError('Only @buffalo.edu email addresses are allowed.');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch(`${getApiBase()}/register.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username: formData.name.trim(),
          email: formData.email.trim().toLowerCase(),
          password: formData.password,
          role: 'student'
        })
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data.ok) {
        navigate('/login', { state: { message: 'Account created! You can now sign in.' } });
        return;
      }

      setError(data.error || data.message || 'Registration failed. Please try again.');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="signup-container">
      <div className="signup-wrapper">
        <div className="mobile-illustration-background">
          <img
            src={illustrationImage}
            alt=""
            className="mobile-illustration-image"
          />
        </div>

        <div className="signup-form-panel">
          <div className="signup-content">
            <h1 className="signup-title">Get Started Now</h1>
            <p className="signup-subtitle">Enter your Credentials to access your account</p>

            <form onSubmit={handleSubmit} className="signup-form">
              {error && <p className="signup-error">{error}</p>}
              <div className="form-group">
                <label htmlFor="name">Name</label>
                <input
                  type="text"
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter your name"
                  className="form-input"
                  required
                  minLength={2}
                  maxLength={50}
                />
              </div>
              <div className="form-group">
                <label htmlFor="email">Email address</label>
                <input
                  type="email"
                  id="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="Enter your @buffalo.edu email"
                  className="form-input"
                  required
                />
                <p className="signup-field-hint">Only University at Buffalo (@buffalo.edu) emails are allowed.</p>
              </div>
              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                  type="password"
                  id="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Enter your password (min 8 characters)"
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
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                  placeholder="Confirm your password"
                  className="form-input"
                  required
                />
              </div>
              <div className="form-group signup-upload-group">
                <label htmlFor="id-upload">Upload your UB ID</label>
                <p className="signup-upload-desc">Upload your University at Buffalo ID. Instructor status will be verified from your UB ID.</p>
                <div className="signup-upload-row">
                  <input
                    type="file"
                    id="id-upload"
                    accept="image/*,.pdf"
                    onChange={(e) => setIdFile(e.target.files?.[0] ?? null)}
                    className="signup-file-input"
                    aria-label="Choose ID file"
                  />
                  <button
                    type="button"
                    className="signup-upload-btn"
                    onClick={() => document.getElementById('id-upload')?.click()}
                  >
                    {idFile ? idFile.name : 'Choose file'}
                  </button>
                </div>
              </div>
              <div className="terms-group">
                <input
                  type="checkbox"
                  id="terms"
                  checked={agreeToTerms}
                  onChange={(e) => setAgreeToTerms(e.target.checked)}
                  className="terms-checkbox"
                />
                <label htmlFor="terms" className="terms-label">
                  I agree to the <Link to="#" className="terms-link">terms & policy</Link>
                </label>
              </div>
              <button type="submit" className="signup-button" disabled={isLoading}>
                {isLoading ? 'Creating account…' : 'Signup'}
              </button>
            </form>

            <div className="signin-link">
              Have an account? <Link to="/login">Sign In</Link>
            </div>
          </div>
        </div>

        <div className="signup-illustration-panel">
          <div className="illustration-content">
            <img
              src={illustrationImage}
              alt=""
              className="illustration-image"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateAccount;
