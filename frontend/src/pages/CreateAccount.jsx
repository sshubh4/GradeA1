import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import './CreateAccount.css';
import illustrationImage from '../assets/login-illustration.png';

const ROLES = {
  STUDENT: 'student',
  INSTRUCTOR: 'instructor',
};

const getApiBase = () =>
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000/backend/api'
    : '/CSE442/2026-Spring/cse-442b/backend/api';

const CreateAccount = () => {
  const [role, setRole] = useState(ROLES.STUDENT);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    instructorId: '',
  });
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const isInstructor = role === ROLES.INSTRUCTOR;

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
    if (!email.endsWith('.edu')) {
      setError('Only .edu email addresses are allowed.');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (isInstructor && !formData.instructorId.trim()) {
      setError('Please enter your Faculty ID.');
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
          role: isInstructor ? 'instructor' : 'student',
          facultyId: isInstructor ? formData.instructorId.trim() : '',
        }),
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

  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (error) setError('');
  };

  return (
    <div className="create-account-container">
      <div className="create-account-wrapper">
        <div className="create-account-mobile-bg">
          <img src={illustrationImage} alt="" className="create-account-mobile-img" />
        </div>

        <div className="create-account-form-panel">
          <div className="create-account-content">
            <p className="auth-app-name" aria-hidden>Grade <span className="auth-app-name-accent">A1</span></p>
            <h1 className="create-account-title">Create your account</h1>
            <p className="create-account-subtitle">
              Track your courses and deadlines
            </p>

            {/* Role selector - prominent and clear */}
            <div className="create-account-role-section">
              <span className="create-account-role-label">I am signing up as</span>
              <div className="create-account-role-toggle" role="group" aria-label="Account type">
                <button
                  type="button"
                  className={`create-account-role-btn ${role === ROLES.STUDENT ? 'active' : ''}`}
                  onClick={() => setRole(ROLES.STUDENT)}
                  aria-pressed={role === ROLES.STUDENT}
                  aria-label="Sign up as student"
                >
                  <svg className="create-account-role-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                    <path d="M8 7h8" />
                    <path d="M8 11h6" />
                  </svg>
                  Student
                </button>
                <button
                  type="button"
                  className={`create-account-role-btn ${role === ROLES.INSTRUCTOR ? 'active' : ''}`}
                  onClick={() => setRole(ROLES.INSTRUCTOR)}
                  aria-pressed={role === ROLES.INSTRUCTOR}
                  aria-label="Sign up as instructor"
                >
                  <svg className="create-account-role-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                    <path d="M12 8v4" />
                    <path d="M10 10h4" />
                  </svg>
                  Instructor
                </button>
              </div>
              <p className="create-account-role-hint">
                {isInstructor
                  ? 'Instructors can create and manage courses. You’ll need to provide your faculty ID.'
                  : 'Students can enroll in courses and track deadlines.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="create-account-form">
              {error && (
                <div className="create-account-error" role="alert">
                  {error}
                </div>
              )}

              <div className="create-account-form-group">
                <label htmlFor="create-account-name">Full name</label>
                <input
                  type="text"
                  id="create-account-name"
                  value={formData.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="e.g. Jane Doe"
                  className="create-account-input"
                  required
                  minLength={2}
                  maxLength={50}
                  autoComplete="name"
                />
              </div>

              <div className="create-account-form-group">
                <label htmlFor="create-account-email">Email address</label>
                <input
                  type="email"
                  id="create-account-email"
                  value={formData.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="you@university.edu"
                  className="create-account-input"
                  required
                  autoComplete="email"
                />
                <span className="create-account-hint">Must be a .edu email address.</span>
              </div>

              {/* Faculty ID - only visible when instructor */}
              {isInstructor && (
                <div className="create-account-form-group create-account-instructor-id-group">
                  <label htmlFor="create-account-instructor-id">Faculty ID</label>
                  <input
                    type="text"
                    id="create-account-instructor-id"
                    value={formData.instructorId}
                    onChange={(e) => updateField('instructorId', e.target.value)}
                    placeholder="Enter your faculty ID"
                    className="create-account-input"
                    required={isInstructor}
                    autoComplete="off"
                  />
                  <span className="create-account-hint">
                    Required for instructor verification from your institution.
                  </span>
                </div>
              )}

              <div className="create-account-form-group">
                <label htmlFor="create-account-password">Password</label>
                <input
                  type="password"
                  id="create-account-password"
                  value={formData.password}
                  onChange={(e) => updateField('password', e.target.value)}
                  placeholder="At least 8 characters"
                  className="create-account-input"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>

              <div className="create-account-form-group">
                <label htmlFor="create-account-confirm">Confirm password</label>
                <input
                  type="password"
                  id="create-account-confirm"
                  value={formData.confirmPassword}
                  onChange={(e) => updateField('confirmPassword', e.target.value)}
                  placeholder="Re-enter your password"
                  className="create-account-input"
                  required
                  autoComplete="new-password"
                />
              </div>

              <div className="create-account-terms">
                <input
                  type="checkbox"
                  id="create-account-terms"
                  checked={agreeToTerms}
                  onChange={(e) => setAgreeToTerms(e.target.checked)}
                  className="create-account-checkbox"
                  aria-describedby="terms-desc"
                />
                <label htmlFor="create-account-terms" className="create-account-terms-label" id="terms-desc">
                  I agree to the <Link to="#" className="create-account-terms-link">terms & privacy policy</Link>
                </label>
              </div>

              <button
                type="submit"
                className="create-account-submit"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <span className="create-account-spinner" aria-hidden />
                    Creating account…
                  </>
                ) : (
                  'Create account'
                )}
              </button>
            </form>

            <p className="create-account-signin">
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
          </div>
        </div>

        <div className="create-account-illustration-panel">
          <div className="create-account-illustration-content">
            <img src={illustrationImage} alt="" className="create-account-illustration-img" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateAccount;
