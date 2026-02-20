import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './CreateAccount.css';

const CreateAccount = () => {
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const navigate = useNavigate();

  const handleSubmit = (e) => {
    e.preventDefault();
    // Trim logic for Test 2
    const emailToTest = formData.email.trim();
    
    // Strict Case-Sensitivity Check for Test 1
    if (formData.password !== formData.confirmPassword) {
      alert("Passwords must match exactly (case-sensitive)!");
      return;
    }

    // Email Regex allowing '+' for Test 2
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailToTest)) {
      alert("Please enter a valid email address.");
      return;
    }

    console.log("Form Submitted", formData);
    // Successful Redirect for Test 3
    navigate('/login');
  };

  return (
    <div className="auth-container">
      <div className="form-section">
        <h1>Get Started Now</h1>
        <form onSubmit={handleSubmit}>
          <input 
            type="text" 
            placeholder="Username" 
            required 
            onChange={(e) => setFormData({...formData, username: e.target.value})}
          />
          <input 
            type="email" 
            placeholder="Email" 
            required 
            onChange={(e) => setFormData({...formData, email: e.target.value})}
          />
          <input 
            type="password" 
            placeholder="Password" 
            required 
            onChange={(e) => setFormData({...formData, password: e.target.value})}
          />
          <input 
            type="password" 
            placeholder="Confirm Password" 
            required 
            onChange={(e) => setFormData({...formData, confirmPassword: e.target.value})}
          />
          <button type="submit" className="signup-btn">Sign Up</button>
        </form>
      </div>
      <div className="image-section"></div>
    </div>
  );
};

export default CreateAccount;
