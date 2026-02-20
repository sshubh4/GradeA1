import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Home from './pages/Home'
import CreateAccount from './CreateAccount/CreateAccount'
import HomePage from './pages/HomePage'
import ForgetPassword from './pages/ForgetPassword'
import './App.css'

function App() {
  // Determine basename based on environment
  // For localhost development, use empty basename
  // For production servers (Aptitude/Cattle), use the full path
  const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  const basename = isDevelopment ? '' : '/CSE442/2026-Spring/cse-442b/homepage'
  
  return (
    <Router basename={basename}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/home" element={<Home />} />
        <Route path="/create-account" element={<CreateAccount />} />
        <Route path="/homepage" element={<HomePage />} />
        <Route path="/forget-password" element={<ForgetPassword />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  )
}

export default App
