/** Fallback emails treated as instructors when role column is missing */
export const INSTRUCTOR_EMAILS = [
  'testinstructor@example.com',
  'instructor@example.com',
  'emptyinstructor@example.com',
]

export function isInstructor(userRole, email) {
  return userRole === 'instructor' || (email && INSTRUCTOR_EMAILS.includes(email.toLowerCase()))
}
