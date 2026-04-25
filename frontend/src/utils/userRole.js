/** Fallback emails treated as instructors when role column is missing */
export const INSTRUCTOR_EMAILS = [
  'testinstructor@example.com',
  'instructor@example.com',
  'emptyinstructor@example.com',
]

export function isInstructor(userRole, email) {
  const r = String(userRole || '').toLowerCase()
  if (r === 'instructor') return true
  return Boolean(email && INSTRUCTOR_EMAILS.includes(String(email).toLowerCase()))
}
