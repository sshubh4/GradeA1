import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import './CreateAccount.css';
import illustrationImage from '../assets/login-illustration.png';

const CreateAccount = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault();
    const emailToTest = formData.email.trim();
    
    if (formData.password !== formData.confirmPassword) {
      alert("Passwords must match exactly (case-sensitive)!");
      return;
    }

    if (!agreeToTerms) {
      alert("Please agree to the terms & policy.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailToTest)) {
      alert("Please enter a valid email address.");
      return;
    }

    console.log("Form Submitted", formData);
    navigate('/login');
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
              <div className="form-group">
                <label htmlFor="name">Name</label>
                <input
                  type="text"
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  placeholder="Enter your name"
                  className="form-input"
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="email">Email address</label>
                <input
                  type="email"
                  id="email"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  placeholder="Enter your email"
                  className="form-input"
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                  type="password"
                  id="password"
                  value={formData.password}
                  onChange={(e) => setFormData({...formData, password: e.target.value})}
                  placeholder="Enter your password"
                  className="form-input"
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="confirmPassword">Confirm Password</label>
                <input
                  type="password"
                  id="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData({...formData, confirmPassword: e.target.value})}
                  placeholder="Confirm your password"
                  className="form-input"
                  required
                />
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
              <button type="submit" className="signup-button">
                Signup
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
