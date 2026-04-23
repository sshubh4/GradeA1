import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import AppNav from '../components/AppNav';
import './OnboardingSetup.css';

const getApiBase = () =>
  window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000/backend/api'
    : '/CSE442/2026-Spring/cse-442b/backend/api';

const COMMUTE_OPTIONS = [
  { value: 'campus', label: 'I live on campus' },
  { value: 'under_15', label: '< 15 mins' },
  { value: '15_30', label: '15–30 mins' },
  { value: '30_60', label: '30–60 mins' },
  { value: '60_plus', label: '60+ mins' },
];

const CREDITS_OPTIONS = [
  { value: '1_11', label: '1–11' },
  { value: '12_14', label: '12–14' },
  { value: '15_18', label: '15–18' },
  { value: '19_plus', label: '19+' },
];

const HOURS_OPTIONS = [
  { value: '0_5', label: '0–5' },
  { value: '6_10', label: '6–10' },
  { value: '11_20', label: '11–20' },
  { value: '20_plus', label: '20+' },
];

const LECTURE_OPTIONS = [
  { value: '0_5', label: '0–5' },
  { value: '6_10', label: '6–10' },
  { value: '11_15', label: '11–15' },
  { value: '16_plus', label: '16+' },
];

const ACADEMIC_FIELDS = [
  { value: 'engineering', label: 'Engineering' },
  { value: 'arts_sciences', label: 'Arts & Sciences' },
  { value: 'business', label: 'Business' },
  { value: 'medical', label: 'Medical / Health' },
  { value: 'law', label: 'Law' },
  { value: 'other', label: 'Other' },
];

const RECOVERY_OPTIONS = [
  { value: 'none', label: 'None (start immediately)' },
  { value: 'short', label: 'Short (<2 hrs)' },
  { value: 'moderate', label: 'Moderate (2–6 hrs)' },
  { value: 'long', label: 'Long (full day+)' },
];

const EXAM_OPTIONS = [
  { value: '1', label: '1 exam' },
  { value: '2', label: '2 exams' },
  { value: '3', label: '3 exams' },
  { value: '4_plus', label: '4+ exams' },
];

const OVERWHELM_OPTIONS = [
  { value: '5', label: '5 hours' },
  { value: '10', label: '10 hours' },
  { value: '15', label: '15 hours' },
  { value: '20', label: '20 hours' },
  { value: '25', label: '25 hours' },
  { value: '30_plus', label: '30+ hours' },
];

const WORK_HOURS_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: '1_5', label: '1–5 hrs' },
  { value: '6_10', label: '6–10 hrs' },
  { value: '11_15', label: '11–15 hrs' },
  { value: '16_plus', label: '16+ hrs' },
];

const CAREER_PREP_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: '1_5', label: '1–5' },
  { value: '6_10', label: '6–10' },
  { value: '11_plus', label: '11+' },
];

/** Q4(i) — clarity of assignment expectations (stable trait, not “this week”) */
const CLARITY_FREQUENCY_OPTIONS = [
  { value: 'never', label: 'Never' },
  { value: 'rarely', label: 'Rarely' },
  { value: 'occasionally', label: 'Occasionally' },
  { value: 'frequently', label: 'Frequently' },
];

/** Q12 — outside commitments (hours per week by type); same buckets as work hours */
const COMMITMENT_TYPES = [
  { key: 'desk_job', label: 'Part-time job (desk / office)' },
  { key: 'physical', label: 'Part-time job (physical / labor)' },
  { key: 'athletics', label: 'Varsity or club athletics' },
  { key: 'research', label: 'Research assistant / TA' },
  { key: 'club', label: 'Student club / organization' },
  { key: 'family', label: 'Family responsibilities' },
  { key: 'religious', label: 'Religious / community' },
  { key: 'other', label: 'Other commitments' },
];

const DEFAULT_COMMITMENTS = () => ({
  desk_job: 'none',
  physical: 'none',
  athletics: 'none',
  research: 'none',
  club: 'none',
  family: 'none',
  religious: 'none',
  other: 'none',
});

const getOnboardingStorageKey = (email) =>
  email ? `onboarding_draft_${email}` : 'onboarding_draft';

const getStoredDraft = (email) => {
  try {
    const key = getOnboardingStorageKey(email);
    const stored = localStorage.getItem(key);
    if (stored) return JSON.parse(stored);
  } catch (_) {}
  return null;
};

const DEFAULT_FORM_DATA = {
  commute: '',
  travel_exhaustion: 5,
  wake_up_time: '07:00',
  credits: '',
  lecture_hours: '',
  classwork_hours: '',
  academic_field: 'engineering',
  clarity_frequency: '',
  clarity_delay: '',
  recovery_time: '',
  productivity_drop: '',
  exam_sensitivity: '',
  overwhelm_threshold: '',
  work_hours: 'none',
  career_prep_hours: 'none',
  commitments: DEFAULT_COMMITMENTS(),
};

const OnboardingSetup = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [workload, setWorkload] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [userEmail, setUserEmail] = useState(null);

  const [formData, setFormData] = useState({ ...DEFAULT_FORM_DATA });
  const hasRestoredDraft = useRef(false);

  useEffect(() => {
    if (authChecked && !submitted && userEmail && !hasRestoredDraft.current) {
      const draft = getStoredDraft(userEmail);
      if (draft) {
        hasRestoredDraft.current = true;
        if (draft.formData) {
          setFormData((prev) => ({
            ...prev,
            ...draft.formData,
            commitments: {
              ...DEFAULT_COMMITMENTS(),
              ...(draft.formData.commitments || {}),
            },
          }));
        }
        if (draft.step === 2 || draft.step === 3) setStep(draft.step);
      }
    }
  }, [authChecked, userEmail, submitted]);

  useEffect(() => {
    if (authChecked && !submitted && userEmail) {
      try {
        localStorage.setItem(getOnboardingStorageKey(userEmail), JSON.stringify({
          formData,
          step,
        }));
      } catch (_) {}
    }
  }, [formData, step, authChecked, submitted, userEmail]);

  useEffect(() => {
    let navigated = false;
    fetch(`${getApiBase()}/me.php`, { credentials: 'include' })
      .then((res) => {
        if (res.status === 401) {
          navigated = true;
          navigate('/login');
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then((data) => {
        if (data?.success && data?.user) {
          if (data.user.role === 'instructor') {
            navigated = true;
            navigate('/homepage');
          } else {
            setUserEmail(data.user.email || null);
          }
        }
      })
      .catch(() => {
        /* Network failure — stay on page; only 401 above means logged out */
      })
      .finally(() => {
        if (!navigated) setAuthChecked(true);
      });
  }, [navigate]);

  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (error) setError('');
  };

  const updateCommitment = (key, value) => {
    setFormData((prev) => ({
      ...prev,
      commitments: { ...prev.commitments, [key]: value },
    }));
    if (error) setError('');
  };

  const handleBack = () => {
    setError('');
    if (step === 2) setStep(1);
    else if (step === 3) setStep(2);
  };

  const validateStep1 = () => {
    if (!formData.commute) return 'Please select your commute time to campus.';
    if (!formData.credits) return 'Please select your credits this semester.';
    if (!formData.lecture_hours) return 'Please select lecture/lab hours per week.';
    if (!formData.classwork_hours) return 'Please select classwork hours per week.';
    return null;
  };

  const validateStep2 = () => {
    if (!formData.clarity_frequency) {
      return 'Please select how often assignment expectations become clear with under 48 hours notice.';
    }
    if (!formData.clarity_delay) {
      return 'Please answer whether delays usually happen once expectations are clear.';
    }
    if (!formData.recovery_time) return 'Please select recovery time after deadlines.';
    if (!formData.productivity_drop) return 'Please answer whether productivity drops if you skip recovery.';
    if (!formData.exam_sensitivity) return 'Please select exam sensitivity.';
    if (!formData.overwhelm_threshold) return 'Please select at how many in-class hours you feel overwhelmed.';
    return null;
  };

  const handleNext = () => {
    if (step === 1) {
      const err = validateStep1();
      if (err) {
        setError(err);
        return;
      }
      setError('');
      setStep(2);
      return;
    }
    if (step === 2) {
      const err = validateStep2();
      if (err) {
        setError(err);
        return;
      }
      setError('');
      setStep(3);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (step !== 3) return;
    const err = validateStep2();
    if (err) {
      setError(err);
      return;
    }
    setError('');
    setIsLoading(true);

    try {
      const res = await fetch(`${getApiBase()}/save_onboarding.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(formData),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        try {
          if (userEmail) localStorage.removeItem(getOnboardingStorageKey(userEmail));
        } catch (_) {}
        setWorkload(data.workload || 'Moderate');
        setSubmitted(true);
      } else {
        setError(data.error || data.message || 'Failed to save. Please try again.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoHome = () => {
    navigate('/homepage');
  };

  if (!authChecked) {
    return (
      <div className="onboarding-root">
        <AppNav userEmail={null} disableNavigation />
        <main className="onboarding-main">
          <p className="onboarding-loading">Loading…</p>
        </main>
      </div>
    );
  }

  if (submitted && workload) {
    const workloadClass = workload.toLowerCase().replace(/\s/g, '-');
    return (
      <div className="onboarding-root">
        <AppNav userEmail={userEmail} disableNavigation />
        <main className="onboarding-main">
          <div className="onboarding-inner">
            <h1 className="onboarding-title">Your calculated workload</h1>
            <div className={`onboarding-workload-badge onboarding-workload-${workloadClass}`}>
              {workload}
            </div>
            <p className="onboarding-workload-desc">
              From your profile plus this week&apos;s deadlines (same forecast as the home page). Your weekly bar updates as assignments change.
            </p>
            <button
              type="button"
              className="onboarding-submit"
              onClick={handleGoHome}
            >
              Go to Homepage
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="onboarding-root">
      <AppNav userEmail={userEmail} disableNavigation />
      <main className="onboarding-main">
        <div className="onboarding-inner">
          <h1 className="onboarding-title">Set up your profile</h1>
          <p className="onboarding-subtitle">
            Help us calculate your workload by sharing a few details.
          </p>

          <div className="onboarding-step-indicator">
            Step {step} of 3
          </div>

          <form onSubmit={handleSubmit} className="onboarding-form">
              {error && (
                <div className="onboarding-error" role="alert">
                  {error}
                </div>
              )}

              {step === 1 && (
                <div className="onboarding-step">
                  <div className="onboarding-form-group">
                    <label>Commute time to campus</label>
                    <div className="onboarding-radio-group">
                      {COMMUTE_OPTIONS.map((opt) => (
                        <label key={opt.value} className="onboarding-radio-label">
                          <input
                            type="radio"
                            name="commute"
                            value={opt.value}
                            checked={formData.commute === opt.value}
                            onChange={() => updateField('commute', opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label htmlFor="travel_exhaustion">Travel exhaustion (1–10)</label>
                    <p className="onboarding-field-hint">
                      How much does your commute or traffic reduce your motivation to start schoolwork? 1 = not at all, 10 = very drained.
                    </p>
                    <div className="onboarding-slider-row">
                      <input
                        type="range"
                        id="travel_exhaustion"
                        min="1"
                        max="10"
                        value={formData.travel_exhaustion}
                        onChange={(e) => updateField('travel_exhaustion', parseInt(e.target.value, 10))}
                        className="onboarding-slider"
                      />
                      <span className="onboarding-slider-value">{formData.travel_exhaustion}</span>
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label htmlFor="wake_up_time">Typical wake-up time</label>
                    <div className="onboarding-time-wrapper">
                      <input
                        type="time"
                        id="wake_up_time"
                        value={formData.wake_up_time}
                        onChange={(e) => updateField('wake_up_time', e.target.value)}
                        className="onboarding-input onboarding-time-input"
                      />
                      <div className="onboarding-time-spinners">
                        <button
                          type="button"
                          className="onboarding-time-btn"
                          onClick={() => {
                            const [h, m] = formData.wake_up_time.split(':').map(Number);
                            const mins = (h * 60 + m + 15) % (24 * 60);
                            const nh = Math.floor(mins / 60);
                            const nm = mins % 60;
                            updateField('wake_up_time', `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`);
                          }}
                          aria-label="Increase time by 15 minutes"
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          className="onboarding-time-btn"
                          onClick={() => {
                            const [h, m] = formData.wake_up_time.split(':').map(Number);
                            const mins = (h * 60 + m - 15 + 24 * 60) % (24 * 60);
                            const nh = Math.floor(mins / 60);
                            const nm = mins % 60;
                            updateField('wake_up_time', `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`);
                          }}
                          aria-label="Decrease time by 15 minutes"
                        >
                          ▼
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label>Credits this semester</label>
                    <div className="onboarding-radio-group">
                      {CREDITS_OPTIONS.map((opt) => (
                        <label key={opt.value} className="onboarding-radio-label">
                          <input
                            type="radio"
                            name="credits"
                            value={opt.value}
                            checked={formData.credits === opt.value}
                            onChange={() => updateField('credits', opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label>Lecture/lab hours per week</label>
                    <div className="onboarding-radio-group">
                      {LECTURE_OPTIONS.map((opt) => (
                        <label key={opt.value} className="onboarding-radio-label">
                          <input
                            type="radio"
                            name="lecture_hours"
                            value={opt.value}
                            checked={formData.lecture_hours === opt.value}
                            onChange={() => updateField('lecture_hours', opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label>Classwork hours per week</label>
                    <div className="onboarding-radio-group">
                      {HOURS_OPTIONS.map((opt) => (
                        <label key={opt.value} className="onboarding-radio-label">
                          <input
                            type="radio"
                            name="classwork_hours"
                            value={opt.value}
                            checked={formData.classwork_hours === opt.value}
                            onChange={() => updateField('classwork_hours', opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-actions">
                    <button
                      type="button"
                      className="onboarding-submit"
                      onClick={handleNext}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="onboarding-step">
                  <div className="onboarding-form-group">
                    <label htmlFor="academic_field">Academic field</label>
                    <select
                      id="academic_field"
                      value={formData.academic_field}
                      onChange={(e) => updateField('academic_field', e.target.value)}
                      className="onboarding-select"
                    >
                      {ACADEMIC_FIELDS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="onboarding-form-group">
                    <label>How often do assignments become clear with under 48 hours notice?</label>
                    <p className="onboarding-field-hint">
                      Not about this week specifically — your typical experience.
                    </p>
                    <div className="onboarding-radio-group">
                      {CLARITY_FREQUENCY_OPTIONS.map((opt) => (
                        <label key={opt.value} className="onboarding-radio-label">
                          <input
                            type="radio"
                            name="clarity_frequency"
                            value={opt.value}
                            checked={formData.clarity_frequency === opt.value}
                            onChange={() => updateField('clarity_frequency', opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label>When expectations become clear late, do deadlines usually get delayed?</label>
                    <div className="onboarding-radio-group">
                      <label className="onboarding-radio-label">
                        <input
                          type="radio"
                          name="clarity_delay"
                          value="yes"
                          checked={formData.clarity_delay === 'yes'}
                          onChange={() => updateField('clarity_delay', 'yes')}
                        />
                        <span>Yes</span>
                      </label>
                      <label className="onboarding-radio-label">
                        <input
                          type="radio"
                          name="clarity_delay"
                          value="no"
                          checked={formData.clarity_delay === 'no'}
                          onChange={() => updateField('clarity_delay', 'no')}
                        />
                        <span>No</span>
                      </label>
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label>Recovery time after deadlines</label>
                    <div className="onboarding-radio-group">
                      {RECOVERY_OPTIONS.map((opt) => (
                        <label key={opt.value} className="onboarding-radio-label">
                          <input
                            type="radio"
                            name="recovery_time"
                            value={opt.value}
                            checked={formData.recovery_time === opt.value}
                            onChange={() => updateField('recovery_time', opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label>Productivity drop if you skip recovery?</label>
                    <div className="onboarding-radio-group">
                      <label className="onboarding-radio-label">
                        <input
                          type="radio"
                          name="productivity_drop"
                          value="yes"
                          checked={formData.productivity_drop === 'yes'}
                          onChange={() => updateField('productivity_drop', 'yes')}
                        />
                        <span>Yes</span>
                      </label>
                      <label className="onboarding-radio-label">
                        <input
                          type="radio"
                          name="productivity_drop"
                          value="no"
                          checked={formData.productivity_drop === 'no'}
                          onChange={() => updateField('productivity_drop', 'no')}
                        />
                        <span>No</span>
                      </label>
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label>Exam sensitivity</label>
                    <div className="onboarding-radio-group">
                      {EXAM_OPTIONS.map((opt) => (
                        <label key={opt.value} className="onboarding-radio-label">
                          <input
                            type="radio"
                            name="exam_sensitivity"
                            value={opt.value}
                            checked={formData.exam_sensitivity === opt.value}
                            onChange={() => updateField('exam_sensitivity', opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label>At how many in-class hours do you feel overwhelmed?</label>
                    <div className="onboarding-radio-group">
                      {OVERWHELM_OPTIONS.map((opt) => (
                        <label key={opt.value} className="onboarding-radio-label">
                          <input
                            type="radio"
                            name="overwhelm_threshold"
                            value={opt.value}
                            checked={formData.overwhelm_threshold === opt.value}
                            onChange={() => updateField('overwhelm_threshold', opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label>Part-time job / work hours per week</label>
                    <div className="onboarding-radio-group">
                      {WORK_HOURS_OPTIONS.map((opt) => (
                        <label key={opt.value} className="onboarding-radio-label">
                          <input
                            type="radio"
                            name="work_hours"
                            value={opt.value}
                            checked={formData.work_hours === opt.value}
                            onChange={() => updateField('work_hours', opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-form-group">
                    <label>Career prep hours per week</label>
                    <div className="onboarding-radio-group">
                      {CAREER_PREP_OPTIONS.map((opt) => (
                        <label key={opt.value} className="onboarding-radio-label">
                          <input
                            type="radio"
                            name="career_prep_hours"
                            value={opt.value}
                            checked={formData.career_prep_hours === opt.value}
                            onChange={() => updateField('career_prep_hours', opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-actions">
                    <button type="button" className="onboarding-back" onClick={handleBack}>
                      Back
                    </button>
                    <button type="button" className="onboarding-submit" onClick={handleNext}>
                      Next
                    </button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="onboarding-step">
                  <p className="onboarding-field-hint onboarding-commitments-intro">
                    Outside commitments — average hours per week for each (not limited to this week).
                  </p>
                  {COMMITMENT_TYPES.map(({ key, label }) => (
                    <div key={key} className="onboarding-form-group onboarding-commitment-row">
                      <label>{label}</label>
                      <div className="onboarding-radio-group onboarding-radio-group--wrap">
                        {WORK_HOURS_OPTIONS.map((opt) => (
                          <label key={opt.value} className="onboarding-radio-label">
                            <input
                              type="radio"
                              name={`commitment_${key}`}
                              value={opt.value}
                              checked={(formData.commitments?.[key] ?? 'none') === opt.value}
                              onChange={() => updateCommitment(key, opt.value)}
                            />
                            <span>{opt.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}

                  <div className="onboarding-actions">
                    <button type="button" className="onboarding-back" onClick={handleBack}>
                      Back
                    </button>
                    <button
                      type="submit"
                      className="onboarding-submit"
                      disabled={isLoading}
                    >
                      {isLoading ? 'Saving…' : 'Continue'}
                    </button>
                  </div>
                </div>
              )}
            </form>
        </div>
      </main>
    </div>
  );
};

export default OnboardingSetup;
