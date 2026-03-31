import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import CreateAccount from './pages/CreateAccount'
import HomePage from './pages/HomePage'
import ForgetPassword from './pages/ForgetPassword'
import ResetPassword from './pages/ResetPassword'
import CreateCourse from './pages/CreateCourse'
import OnboardingSetup from './pages/OnboardingSetup'
import ScheduleUpload from './pages/ScheduleUpload'
import StudentScheduleUpload from './pages/StudentScheduleUpload'
import MyPerformance from './pages/MyPerformance'
import CourseHomePage from './pages/CourseHomePage'
import ClasslistSettingsPage from './pages/ClasslistSettingsPage'
import './App.css'

function App() {
  // Basename: localhost uses ''; Aptitude uses /CSE442/2026-Spring/cse-442b
  // App lives at: aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/
  const isDevelopment = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  const basename = isDevelopment ? '' : '/CSE442/2026-Spring/cse-442b'
  
  return (
    <Router basename={basename}>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/homepage" element={<HomePage />} />
        <Route path="/course/:courseSlug" element={<CourseHomePage />} />
        <Route path="/course/:courseSlug/classlist" element={<ClasslistSettingsPage />} />
        <Route path="/forgot-password" element={<ForgetPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/create-account" element={<CreateAccount />} />
        <Route path="/onboarding" element={<OnboardingSetup />} />
        <Route path="/create_course" element={<CreateCourse />} />
        <Route path="/create_course.php" element={<CreateCourse />} />
        <Route path="/schedule_upload" element={<ScheduleUpload />} />
        <Route path="/schedule-upload" element={<Navigate to="/schedule_upload" replace />} />
        <Route path="/student_schedule_upload" element={<StudentScheduleUpload />} />
        <Route path="/student-schedule-upload" element={<Navigate to="/student_schedule_upload" replace />} />
        <Route path="/my-performance" element={<MyPerformance />} />
        <Route path="/my-performance.php" element={<MyPerformance />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Router>
  )
}

export default App
