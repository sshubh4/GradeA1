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
import CourseLayout from './pages/CourseLayout'
import { CourseAssignmentsOutlet } from './pages/CourseHomePage'
import ForumPage from './pages/ForumPage'
import StudentGradesPage from './pages/StudentGradesPage'
import ClasslistSettingsPage from './pages/ClasslistSettingsPage'
import CourseSettings from './pages/CourseSettings'
import DeadlineSubmissionPage from './pages/DeadlineSubmissionPage'
import InstructorAssignmentSubmissionsPage from './pages/InstructorAssignmentSubmissionsPage'
import InstructorGradeSubmissionPage from './pages/InstructorGradeSubmissionPage'
import './App.css'

function App() {
  // One server path (Vite base …/cse-442b/) + hash routes only: …/cse-442b/#/homepage, #/login, etc.
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/homepage" element={<HomePage />} />
        {/* Student submission from course card: slug in path so HashRouter keeps course context (query alone is unreliable). */}
        <Route
          path="/course/:courseSlug/submit/:deadlineId"
          element={<DeadlineSubmissionPage />}
        />
        <Route path="/submit-deadline/:deadlineId" element={<DeadlineSubmissionPage />} />
        {/* Full-page views (not nested in course shell — same as old hero buttons next to syllabus) */}
        <Route path="/course/:courseSlug/forum" element={<ForumPage />} />
        <Route path="/course/:courseSlug/classlist" element={<ClasslistSettingsPage />} />
        <Route path="/course/:courseSlug" element={<CourseLayout />}>
          <Route index element={<CourseAssignmentsOutlet />} />
          <Route path="grades" element={<StudentGradesPage />} />
        </Route>
        <Route
          path="/course/:courseSlug/assignment/:deadlineId"
          element={<InstructorAssignmentSubmissionsPage />}
        />
        <Route
          path="/course/:courseSlug/assignment/:deadlineId/submission/:studentUserId"
          element={<InstructorGradeSubmissionPage />}
        />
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
        {/* Unknown paths: go to dashboard; HomePage will 401→login only if truly signed out */}
        <Route path="*" element={<Navigate to="/homepage" replace />} />
      </Routes>
    </Router>
  )
}

export default App
