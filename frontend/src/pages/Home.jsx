import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import '../App.css'

function Home() {
  const [count, setCount] = useState(0)
  const navigate = useNavigate()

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

        <div className="card">
          <button onClick={() => navigate('/login')}>
            Go to Login Page
          </button>
        </div>
      </header>
    </div>
  )
}

export default Home
