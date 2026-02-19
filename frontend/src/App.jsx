import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { useState } from 'react'
import ForgetPassword from './pages/ForgetPassword'
import './App.css'

function Home() {
  const [count, setCount] = useState(0)

  return (
    <div className="App">
      <header className="App-header">
        <h1>CSE 442 - GradeA1</h1>
        <p>Welcome to our application!</p>
        
        <div className="card">
          <button onClick={() => setCount((count) => count + 1)}>
            Count is {count}
          </button>
          <p>
            Edit <code>src/App.jsx</code> and save to test HMR
          </p>
        </div>
        
        <div className="info">
          <h2>Server Information</h2>
          <p>This page is running on: <strong>{window.location.hostname}</strong></p>
          <p>Environment: <strong>{window.location.hostname.includes('aptitude') ? 'Test Server (Aptitude)' : window.location.hostname.includes('cattle') ? 'Production Server (Cattle)' : 'Local Development'}</strong></p>
        </div>
      </header>
    </div>
  )
}

// Match Vite base (e.g. /CSE442/2026-Spring/cse-442b/) – basename must not have trailing slash
const basename = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')

function App() {
  return (
    <Router basename={basename}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/forget-password" element={<ForgetPassword />} />
        <Route path="/forgot-password" element={<ForgetPassword />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  )
}

export default App
