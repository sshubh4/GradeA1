import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import AppNav from '../components/AppNav'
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

export default function ForumPage() {
  const { courseSlug } = useParams()
  const navigate = useNavigate()
  const [course, setCourse] = useState(null)
  const [userEmail, setUserEmail] = useState(null)
  const [userUsername, setUserUsername] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [posts, setPosts] = useState([])
  const [postTitle, setPostTitle] = useState('')
  const [postBody, setPostBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [formSuccess, setFormSuccess] = useState(null)
  const [fallbackLocalMode, setFallbackLocalMode] = useState(false)

  const normalizedSlug = String(courseSlug || '').trim()
  const validSlug = normalizedSlug.length > 0

  const authorLabel = useMemo(() => {
    if (userUsername && userUsername.trim()) return userUsername.trim()
    return userEmail || 'Unknown user'
  }, [userEmail, userUsername])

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
      if (coursesRes.status === 401) {
        navigate('/login')
        return
      }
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
      if (meRes.status === 401) {
        navigate('/login')
        return
      }
      if (meRes.ok) {
        const meData = await meRes.json()
        if (meData?.success && meData?.user) {
          setUserEmail(meData.user.email || null)
          setUserUsername(meData.user.username || null)
        }
      }

      const postsRes = await fetch(`${base}/forum_posts.php?course_id=${matched.id}`, opts)
      if (postsRes.status === 401) {
        navigate('/login')
        return
      }

      if (postsRes.ok) {
        const data = await postsRes.json().catch(() => ({}))
        setPosts(Array.isArray(data.posts) ? data.posts : [])
        return
      }

      if ([404, 405, 503].includes(postsRes.status)) {
        setFallbackLocalMode(true)
        const localRaw = window.localStorage.getItem(localStorageKey(matched.id))
        const localPosts = localRaw ? JSON.parse(localRaw) : []
        setPosts(Array.isArray(localPosts) ? localPosts : [])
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
        navigate('/login')
        return
      }

      const payload = await res.json().catch(() => ({}))
      if (res.ok && payload?.success) {
        const newPost = payload.post || {
          id: Date.now(),
          title,
          body,
          author_name: authorLabel,
          created_at: new Date().toISOString()
        }
        setPosts((prev) => [newPost, ...prev])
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
          created_at: new Date().toISOString(),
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
        created_at: new Date().toISOString(),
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
                      onChange={(e) => setPostTitle(e.target.value)}
                      placeholder="Enter a clear discussion title"
                      maxLength={120}
                      required
                    />
                  </label>
                  <label className="forum-page-field">
                    <span>Post</span>
                    <textarea
                      value={postBody}
                      onChange={(e) => setPostBody(e.target.value)}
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
                          By {post.author_name || 'Unknown'} • {formatDate(post.created_at)}
                        </p>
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
