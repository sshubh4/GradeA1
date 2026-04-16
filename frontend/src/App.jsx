import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import CreateAccount from './pages/CreateAccount'
import HomePage from './pages/HomePage'
import ForgetPassword from './pages/ForgetPassword'
import ResetPassword from './pages/ResetPassword'
import CreateCourse from './pages/CreateCourse'
import OnboardingSetup from './pages/OnboardingSetup'
import StudentScheduleUpload from './pages/StudentScheduleUpload'
import MyPerformance from './pages/MyPerformance'
import CourseHomePage from './pages/CourseHomePage'
import ClasslistSettingsPage from './pages/ClasslistSettingsPage'
import CourseSettings from './pages/CourseSettings'
import DeadlineSubmissionPage from './pages/DeadlineSubmissionPage'
<<<<<<< Updated upstream
=======
import InstructorAssignmentSubmissionsPage from './pages/InstructorAssignmentSubmissionsPage'
import InstructorGradeSubmissionPage from './pages/InstructorGradeSubmissionPage'
import ForumPage from './pages/ForumPage'
>>>>>>> Stashed changes
import './App.css'

function App() {
  // One server path (Vite base …/cse-442b/) + hash routes only: …/cse-442b/#/homepage, #/login, etc.
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/homepage" element={<HomePage />} />
        <Route path="/submit-deadline/:deadlineId" element={<DeadlineSubmissionPage />} />
        <Route path="/course/:courseSlug" element={<CourseHomePage />} />
<<<<<<< Updated upstream
=======
        <Route path="/course/:courseSlug/forum" element={<ForumPage />} />
        <Route
          path="/course/:courseSlug/assignment/:deadlineId"
          element={<InstructorAssignmentSubmissionsPage />}
        />
        <Route
          path="/course/:courseSlug/assignment/:deadlineId/submission/:studentUserId"
          element={<InstructorGradeSubmissionPage />}
        />
>>>>>>> Stashed changes
        <Route path="/course/:courseSlug/classlist" element={<ClasslistSettingsPage />} />
        <Route path="/forgot-password" element={<ForgetPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/create-account" element={<CreateAccount />} />
        <Route path="/onboarding" element={<OnboardingSetup />} />
        <Route path="/create_course" element={<CreateCourse />} />
        <Route path="/create_course.php" element={<CreateCourse />} />
        <Route path="/student_schedule_upload" element={<StudentScheduleUpload />} />
        <Route path="/schedule_upload" element={<Navigate to="/student_schedule_upload" replace />} />
        <Route path="/schedule-upload" element={<Navigate to="/student_schedule_upload" replace />} />
        <Route path="/student-schedule-upload" element={<Navigate to="/student_schedule_upload" replace />} />
        <Route path="/my-performance" element={<MyPerformance />} />
        <Route path="/my-performance.php" element={<MyPerformance />} />
        <Route path="/course_settings" element={<CourseSettings />} />
        <Route path="/course_settings.php" element={<CourseSettings />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Router>
  )
}

export default App
