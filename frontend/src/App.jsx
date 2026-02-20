import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Home from './pages/Home'
import CreateAccount from './CreateAccount/CreateAccount'
import HomePage from './pages/HomePage'
import ForgetPassword from './pages/ForgetPassword'
import './App.css'

// Match Vite base (e.g. /CSE442/2026-Spring/cse-442b/) – basename must not have trailing slash
const basename = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')

function App() {
  return (
    <Router basename={basename}>
      <Routes>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/home" element={<Home />} />
        <Route path="/create-account" element={<CreateAccount />} />
        <Route path="/homepage" element={<HomePage />} />
        <Route path="/forget-password" element={<ForgetPassword />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </Router>
  )
}

export default App
