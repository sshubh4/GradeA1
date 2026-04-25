import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import AppNav from '../components/AppNav'
import { isInstructor } from '../utils/userRole'
import './ForumPage.css'

const BackArrow = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M15 18l-6-6 6-6"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)

const getApiBase = () => {
  const host = window.location.hostname
  if (host.includes('aptitude.cse.buffalo.edu') || host.includes('cattle.cse.buffalo.edu')) {
    return '/CSE442/2026-Spring/cse-442b/backend/api'
  }
  return 'http://localhost:8000/backend/api'
}

const toCourseSlug = (courseCode, courseTitle) => {
  const codePart = String(courseCode || '').replace(/[^a-zA-Z0-9]/g, '')
  const titlePart = String(courseTitle || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return [codePart, titlePart].filter(Boolean).join('-')
}

const formatDate = (iso) => {
  if (!iso) return 'Unknown date'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Unknown date'
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

const localStorageKey = (courseId) => `forum_posts_course_${courseId}`
const localRepliesStorageKey = (courseId) => `forum_replies_course_${courseId}`
const containsBlockedMarkup = (text) => /[<>]/.test(text) || /<\s*script/i.test(text)

const normalizeAuthorRole = (role) =>
  String(role || '').toLowerCase() === 'instructor' ? 'instructor' : 'student'

const normalizeReply = (reply) => ({
  id: reply?.id ?? `reply-${Date.now()}-${Math.random()}`,
  body: String(reply?.body || ''),
  author_name: String(reply?.author_name || 'Unknown'),
  author_role: normalizeAuthorRole(reply?.author_role),
  created_at: reply?.created_at || new Date().toISOString(),
  local_only: Boolean(reply?.local_only)
})

const normalizePost = (post) => ({
  ...post,
  author_role: normalizeAuthorRole(post?.author_role),
  replies: Array.isArray(post?.replies) ? post.replies.map(normalizeReply) : []
})

export default function ForumPage() {
  const { courseSlug } = useParams()
  const navigate = useNavigate()
  const [course, setCourse] = useState(null)
  const [userEmail, setUserEmail] = useState(null)
  const [userUsername, setUserUsername] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [posts, setPosts] = useState([])
  const [postTitle, setPostTitle] = useState('')
  const [postBody, setPostBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [formSuccess, setFormSuccess] = useState(null)
  const [replyDrafts, setReplyDrafts] = useState({})
  const [replyErrors, setReplyErrors] = useState({})
  const [replySuccess, setReplySuccess] = useState({})
  const [replySavingByPost, setReplySavingByPost] = useState({})
  /** Synchronous guard: state updates do not commit before a second click in the same frame. */
  const replySubmitLockRef = useRef({})
  const [localRepliesByPost, setLocalRepliesByPost] = useState({})
  const [fallbackLocalMode, setFallbackLocalMode] = useState(false)

  const normalizedSlug = String(courseSlug || '').trim()
  const validSlug = normalizedSlug.length > 0

  const authorLabel = useMemo(() => {
    if (userUsername && userUsername.trim()) return userUsername.trim()
    return userEmail || 'Unknown user'
  }, [userEmail, userUsername])

  const myAuthorRole = useMemo(
    () => (isInstructor(userRole || 'student', userEmail) ? 'instructor' : 'student'),
    [userRole, userEmail]
  )

  useEffect(() => {
    if (!validSlug) {
      setLoading(false)
      setError('Invalid course.')
      return
    }

    const base = getApiBase()
    const ac = new AbortController()
    const opts = { credentials: 'include', cache: 'no-store', signal: ac.signal }

    setLoading(true)
    setError(null)
    setFallbackLocalMode(false)

    const load = async () => {
      const coursesRes = await fetch(`${base}/courses.php`, opts)
      if (ac.signal.aborted) return
      if (coursesRes.status === 401) return
      if (!coursesRes.ok) {
        setError(`Failed to load courses (${coursesRes.status})`)
        return
      }
      const coursesData = await coursesRes.json()
      const courses = coursesData?.success ? coursesData.courses || [] : []
      const matched = courses.find(
        (c) => toCourseSlug(c.code, c.title).toLowerCase() === normalizedSlug.toLowerCase()
      )
      if (!matched?.id) {
        setError('Course not found.')
        return
      }
      setCourse(matched)

      const meRes = await fetch(`${base}/me.php`, opts)
      if (ac.signal.aborted) return
      if (meRes.status === 401) return
      if (meRes.ok) {
        const meData = await meRes.json()
        if (meData?.success && meData?.user) {
          setUserEmail(meData.user.email || null)
          setUserUsername(meData.user.username || null)
          setUserRole(meData.user.role != null ? String(meData.user.role) : 'student')
        }
      }

      const postsRes = await fetch(`${base}/forum_posts.php?course_id=${matched.id}`, opts)
      if (ac.signal.aborted) return
      if (postsRes.status === 401) return

      if (postsRes.ok) {
        const data = await postsRes.json().catch(() => ({}))
        setPosts(Array.isArray(data.posts) ? data.posts.map(normalizePost) : [])
        const localRepliesRaw = window.localStorage.getItem(localRepliesStorageKey(matched.id))
        const localReplies = localRepliesRaw ? JSON.parse(localRepliesRaw) : {}
        setLocalRepliesByPost(localReplies && typeof localReplies === 'object' ? localReplies : {})
        return
      }

      if ([404, 405, 503].includes(postsRes.status)) {
        setFallbackLocalMode(true)
        const localRaw = window.localStorage.getItem(localStorageKey(matched.id))
        const localPosts = localRaw ? JSON.parse(localRaw) : []
        setPosts(Array.isArray(localPosts) ? localPosts.map(normalizePost) : [])
        setLocalRepliesByPost({})
        return
      }

      setError(`Failed to load forum posts (${postsRes.status})`)
    }

    load()
      .catch((err) => {
        if (err?.name === 'AbortError') return
        const msg =
          err?.message === 'Failed to fetch'
            ? 'Cannot reach the PHP API (e.g. start the backend on port 8000). Check the browser Network tab.'
            : err?.message || 'Failed to load forum data.'
        setError(msg)
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false)
      })

    return () => ac.abort()
  }, [navigate, normalizedSlug, validSlug])

  const persistLocalPosts = (courseId, nextPosts) => {
    window.localStorage.setItem(localStorageKey(courseId), JSON.stringify(nextPosts))
  }

  const persistLocalReplies = (courseId, nextRepliesByPost) => {
    window.localStorage.setItem(localRepliesStorageKey(courseId), JSON.stringify(nextRepliesByPost))
  }

  const handlePostTitleChange = (value) => {
    setPostTitle(value)
    setFormError(null)
    setFormSuccess(null)
  }

  const handlePostBodyChange = (value) => {
    setPostBody(value)
    setFormError(null)
    setFormSuccess(null)
  }

  const getRepliesForPost = (post) => {
    const storedReplies = Array.isArray(post.replies) ? post.replies : []
    if (post.local_only || fallbackLocalMode) return storedReplies
    const localReplies = localRepliesByPost[String(post.id)] || []
    return [...localReplies, ...storedReplies]
  }

  const handleReplyChange = (postId, value) => {
    setReplyDrafts((prev) => ({ ...prev, [postId]: value }))
    setReplyErrors((prev) => ({ ...prev, [postId]: null }))
    setReplySuccess((prev) => ({ ...prev, [postId]: null }))
  }

  const handleCreateReply = async (post, e) => {
    e.preventDefault()
    if (!course?.id) return
    if (replySavingByPost[post.id]) return

    const draft = String(replyDrafts[post.id] || '').trim()
    if (draft.length < 2) {
      setReplyErrors((prev) => ({ ...prev, [post.id]: 'Reply must be at least 2 characters.' }))
      return
    }
    if (draft.length > 2000) {
      setReplyErrors((prev) => ({ ...prev, [post.id]: 'Reply must be 2000 characters or fewer.' }))
      return
    }

    const lockKey = String(post.id)
    if (replySubmitLockRef.current[lockKey]) return
    replySubmitLockRef.current[lockKey] = true

    const newReply = {
      id: `local-reply-${Date.now()}`,
      body: draft,
      author_name: authorLabel,
      author_role: myAuthorRole,
      created_at: new Date().toISOString(),
      local_only: true
    }

    setReplySavingByPost((prev) => ({ ...prev, [post.id]: true }))

    if (post.local_only || fallbackLocalMode) {
      setPosts((prev) => {
        const nextPosts = prev.map((p) =>
          p.id === post.id ? { ...p, replies: [newReply, ...(Array.isArray(p.replies) ? p.replies : [])] } : p
        )
        persistLocalPosts(course.id, nextPosts)
        return nextPosts
      })
    } else {
      try {
        const base = getApiBase()
        const res = await fetch(`${base}/forum_replies.php`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            course_id: course.id,
            post_id: post.id,
            body: draft
          })
        })

        if (res.status === 401) {
          setReplyErrors((prev) => ({ ...prev, [post.id]: 'You are no longer signed in.' }))
          return
        }

        const payload = await res.json().catch(() => ({}))
        if (res.ok && payload?.success) {
          const savedReply = normalizeReply(payload.reply || newReply)
          setPosts((prev) =>
            prev.map((p) =>
              p.id === post.id
                ? { ...p, replies: [savedReply, ...(Array.isArray(p.replies) ? p.replies : [])] }
                : p
            )
          )
          setLocalRepliesByPost((prev) => {
            const key = String(post.id)
            if (!Array.isArray(prev[key]) || prev[key].length === 0) return prev
            const nextReplies = { ...prev, [key]: [] }
            persistLocalReplies(course.id, nextReplies)
            return nextReplies
          })
          setReplyDrafts((prev) => ({ ...prev, [post.id]: '' }))
          setReplyErrors((prev) => ({ ...prev, [post.id]: null }))
          setReplySuccess((prev) => ({ ...prev, [post.id]: 'Reply posted successfully.' }))
          return
        }

        if ([404, 405, 503].includes(res.status)) {
          setLocalRepliesByPost((prev) => {
            const key = String(post.id)
            const nextReplies = {
              ...prev,
              [key]: [newReply, ...(Array.isArray(prev[key]) ? prev[key] : [])]
            }
            persistLocalReplies(course.id, nextReplies)
            return nextReplies
          })
          setReplyDrafts((prev) => ({ ...prev, [post.id]: '' }))
          setReplyErrors((prev) => ({ ...prev, [post.id]: null }))
          setReplySuccess((prev) => ({ ...prev, [post.id]: 'Reply saved locally.' }))
          return
        }

        setReplyErrors((prev) => ({
          ...prev,
          [post.id]: payload?.message || `Could not create reply (${res.status}).`
        }))
        return
      } catch (err) {
        setLocalRepliesByPost((prev) => {
          const key = String(post.id)
          const nextReplies = {
            ...prev,
            [key]: [newReply, ...(Array.isArray(prev[key]) ? prev[key] : [])]
          }
          persistLocalReplies(course.id, nextReplies)
          return nextReplies
        })
        setReplyDrafts((prev) => ({ ...prev, [post.id]: '' }))
        setReplyErrors((prev) => ({ ...prev, [post.id]: null }))
        setReplySuccess((prev) => ({
          ...prev,
          [post.id]: `Reply saved locally (${err?.message || 'network unavailable'}).`
        }))
        return
      }
    }

    setReplyDrafts((prev) => ({ ...prev, [post.id]: '' }))
    setReplyErrors((prev) => ({ ...prev, [post.id]: null }))
    setReplySuccess((prev) => ({
      ...prev,
      [post.id]: 'Reply saved locally.'
    }))
    setReplySavingByPost((prev) => ({ ...prev, [post.id]: false }))
    return
  }

  const handleReplySubmit = (post, e) => {
    handleCreateReply(post, e).finally(() => {
      replySubmitLockRef.current[String(post.id)] = false
      setReplySavingByPost((prev) => ({ ...prev, [post.id]: false }))
    })
  }

  const handleCreatePost = async (e) => {
    e.preventDefault()
    if (!course?.id) return
    const title = postTitle.trim()
    const body = postBody.trim()
    if (title.length < 3) {
      setFormError('Title must be at least 3 characters.')
      return
    }
    if (body.length < 10) {
      setFormError('Post content must be at least 10 characters.')
      return
    }
    if (title.length > 120) {
      setFormError('Title must be 120 characters or fewer.')
      return
    }
    if (body.length > 5000) {
      setFormError('Post content must be 5000 characters or fewer.')
      return
    }
    if (containsBlockedMarkup(title) || containsBlockedMarkup(body)) {
      setFormError('HTML tags and script content are not allowed in forum posts.')
      return
    }

    setSaving(true)
    setFormError(null)
    setFormSuccess(null)
    const base = getApiBase()

    try {
      const res = await fetch(`${base}/forum_posts.php`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          course_id: course.id,
          title,
          body
        })
      })

      if (res.status === 401) {
        setFormError('You are no longer signed in.')
        return
      }

      const payload = await res.json().catch(() => ({}))
      if (res.ok && payload?.success) {
        const newPost = payload.post || {
          id: Date.now(),
          title,
          body,
          author_name: authorLabel,
          author_role: myAuthorRole,
          created_at: new Date().toISOString(),
          replies: []
        }
        setPosts((prev) => [normalizePost(newPost), ...prev])
        setPostTitle('')
        setPostBody('')
        setFormSuccess('Post created successfully.')
        return
      }

      if ([404, 405].includes(res.status)) {
        setFallbackLocalMode(true)
        const localPost = {
          id: `local-${Date.now()}`,
          title,
          body,
          author_name: authorLabel,
          author_role: myAuthorRole,
          created_at: new Date().toISOString(),
          replies: [],
          local_only: true
        }
        setPosts((prev) => {
          const nextPosts = [localPost, ...prev]
          persistLocalPosts(course.id, nextPosts)
          return nextPosts
        })
        setPostTitle('')
        setPostBody('')
        setFormSuccess('Post created locally (forum API endpoint not available).')
        return
      }

      setFormError(payload?.message || `Could not create post (${res.status}).`)
    } catch (err) {
      const localPost = {
        id: `local-${Date.now()}`,
        title,
        body,
        author_name: authorLabel,
        author_role: myAuthorRole,
        created_at: new Date().toISOString(),
        replies: [],
        local_only: true
      }
      setPosts((prev) => {
        const nextPosts = [localPost, ...prev]
        persistLocalPosts(course.id, nextPosts)
        return nextPosts
      })
      setFallbackLocalMode(true)
      setPostTitle('')
      setPostBody('')
      setFormSuccess(`Post saved locally (${err?.message || 'network unavailable'}).`)
    } finally {
      setSaving(false)
    }
  }

  const backToCourse = () => {
    navigate(`/course/${encodeURIComponent(normalizedSlug)}`)
  }

  if (!validSlug) {
    return (
      <div className="forum-page-root">
        <AppNav />
        <div className="forum-page-surface">
          <div className="forum-page-container">
            <p className="forum-page-error">Invalid course link.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="forum-page-root">
      <AppNav userEmail={userEmail || undefined} />
      <section className="forum-hero" aria-labelledby="forum-title">
        <div className="forum-hero-inner">
          <button type="button" className="forum-hero-back" onClick={backToCourse}>
            <BackArrow />
            Back to course
          </button>
          <h1 id="forum-title" className="forum-hero-title">
            Discussion Forum
          </h1>
          {course && (
            <p className="forum-hero-sub">
              {course.code}: {course.title}
            </p>
          )}
          <p className="forum-hero-desc">
            Ask questions, share updates, and collaborate with your class.
          </p>
        </div>
      </section>
      <div className="forum-page-surface">
        <main className="forum-page-container">
          {loading && <p className="forum-page-loading">Loading forum…</p>}
          {!loading && error && <p className="forum-page-error">{error}</p>}
          {!loading && !error && course && (
            <>
              {fallbackLocalMode && (
                <p className="forum-page-local-note forum-page-local-banner">
                  Running in local mode: posts are saved in this browser until the forum API is available.
                </p>
              )}

              <section className="forum-page-create">
                <h2>Create Post</h2>
                <form onSubmit={handleCreatePost} className="forum-page-form">
                  <label className="forum-page-field">
                    <span>Title</span>
                    <input
                      type="text"
                      value={postTitle}
                      onChange={(e) => handlePostTitleChange(e.target.value)}
                      placeholder="Enter a clear discussion title"
                      maxLength={120}
                      required
                    />
                  </label>
                  <label className="forum-page-field">
                    <span>Post</span>
                    <textarea
                      value={postBody}
                      onChange={(e) => handlePostBodyChange(e.target.value)}
                      placeholder="Describe your question or update..."
                      rows={6}
                      maxLength={5000}
                      required
                    />
                  </label>
                  {formError && (
                    <p className="forum-page-form-error" role="alert">
                      {formError}
                    </p>
                  )}
                  {formSuccess && (
                    <p className="forum-page-form-success" role="status">
                      {formSuccess}
                    </p>
                  )}
                  <button type="submit" className="forum-page-submit" disabled={saving}>
                    {saving ? 'Posting…' : 'Create Post'}
                  </button>
                </form>
              </section>

              <section className="forum-page-list">
                <h2>Posts</h2>
                {posts.length === 0 ? (
                  <p className="forum-page-empty">No posts yet. Be the first to start a discussion.</p>
                ) : (
                  <ul>
                    {posts.map((post) => (
                      <li key={post.id} className="forum-page-post-card">
                        <div className="forum-page-post-head">
                          <h3>{post.title}</h3>
                          {post.local_only && <span className="forum-page-local-badge">Local only</span>}
                        </div>
                        <p className="forum-page-post-body">{post.body}</p>
                        <p className="forum-page-post-meta">
                          By {post.author_name || 'Unknown'}{' '}
                          <span
                            className={`forum-page-role-tag forum-page-role-tag--${post.author_role || 'student'}`}
                          >
                            {post.author_role === 'instructor' ? 'Instructor' : 'Student'}
                          </span>
                          {' • '}
                          {formatDate(post.created_at)}
                        </p>
                        <div className="forum-page-replies">
                          <p className="forum-page-replies-title">
                            Replies ({getRepliesForPost(post).length})
                          </p>
                          {getRepliesForPost(post).length > 0 ? (
                            <ul className="forum-page-reply-list">
                              {getRepliesForPost(post).map((reply) => (
                                <li key={reply.id} className="forum-page-reply-item">
                                  <p className="forum-page-reply-body">{reply.body}</p>
                                  <p className="forum-page-reply-meta">
                                    By {reply.author_name || 'Unknown'}{' '}
                                    <span
                                      className={`forum-page-role-tag forum-page-role-tag--${reply.author_role || 'student'}`}
                                    >
                                      {reply.author_role === 'instructor' ? 'Instructor' : 'Student'}
                                    </span>
                                    {' • '}
                                    {formatDate(reply.created_at)}
                                  </p>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="forum-page-reply-empty">No replies yet.</p>
                          )}
                          <form
                            className="forum-page-reply-form"
                            onSubmit={(e) => handleReplySubmit(post, e)}
                          >
                            <label className="forum-page-field">
                              <span>Write a reply</span>
                              <textarea
                                value={replyDrafts[post.id] || ''}
                                onChange={(e) => handleReplyChange(post.id, e.target.value)}
                                placeholder="Add a helpful response..."
                                rows={3}
                                maxLength={2000}
                                required
                              />
                            </label>
                            {replyErrors[post.id] && (
                              <p className="forum-page-form-error" role="alert">
                                {replyErrors[post.id]}
                              </p>
                            )}
                            {replySuccess[post.id] && (
                              <p className="forum-page-form-success" role="status">
                                {replySuccess[post.id]}
                              </p>
                            )}
                            <button
                              type="submit"
                              className="forum-page-submit forum-page-reply-submit"
                              disabled={Boolean(replySavingByPost[post.id])}
                            >
                              {replySavingByPost[post.id] ? 'Replying…' : 'Reply'}
                            </button>
                          </form>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  )
}
