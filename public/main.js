'use strict';

// ── Constants ────────────────────────────────────────────────────────────────
const API = 'http://localhost:3000/api/v1';

// ── App State ────────────────────────────────────────────────────────────────
// Stores active assessment sessions keyed by candidateId.
// Each session: { questions: [], expires_at: string }
const activeSessions = {};

// Cached dashboard payload from the last /dashboard fetch
let dashData = { candidates: [], assessments: [], tracks: [] };

// Shortcuts to the first (and typically only) assessment and track
let assessmentId = null;
let trackId = null;
let courses = [];  // ordered courses for the primary track

// Active cooldown interval timers keyed by candidateId — cleared on each re-render
const cooldownTimers = {};

/**
 * Start a per-second countdown for a candidate on cooldown.
 * Updates the countdown text live and auto-refreshes the dashboard when it hits 0.
 */
function startCooldownTimer(candidateId, initialSecs) {
  // Don't double-register
  if (cooldownTimers[candidateId]) return;

  let remaining = initialSecs;
  const interval = setInterval(() => {
    remaining--;
    const el = document.getElementById('cd-' + candidateId);
    if (el && remaining > 0) {
      el.innerHTML = `⏳ Cooldown: <strong>${remaining}s</strong> remaining`;
    } else {
      clearInterval(interval);
      delete cooldownTimers[candidateId];
      // Auto-refresh so the button re-enables
      loadDashboard();
    }
  }, 1000);

  cooldownTimers[candidateId] = interval;
}

function clearAllCooldownTimers() {
  for (const id of Object.keys(cooldownTimers)) {
    clearInterval(cooldownTimers[id]);
    delete cooldownTimers[id];
  }
}

// ── Bootstrap ────────────────────────────────────────────────────────────────
async function init() {
  await loadDashboard();
}

// ── API Helper ────────────────────────────────────────────────────────────────
/**
 * Wraps fetch() with JSON parsing and unified error handling.
 * Throws an Error with the API's error message on non-OK responses.
 */
async function apiFetch(path, opts = {}) {
  const resp = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const body = await resp.json();
  if (!resp.ok) {
    const err = new Error(body.error || 'Unexpected API error');
    err.status = resp.status;
    err.details = body.details;
    throw err;
  }
  return body.data !== undefined ? body.data : body;
}

// ── Dashboard Load ────────────────────────────────────────────────────────────
async function loadDashboard() {
  setLoading(true);
  try {
    dashData = await apiFetch('/dashboard');
    assessmentId = dashData.assessments[0]?._id ?? null;
    trackId      = dashData.tracks[0]?._id ?? null;
    courses      = dashData.tracks[0]?.courses ?? [];

    // Show the IDs in the info bar so they're visible for debugging
    if (assessmentId || trackId) {
      document.getElementById('info-assessment-id').textContent = assessmentId ?? 'N/A';
      document.getElementById('info-track-id').textContent = trackId ?? 'N/A';
      document.getElementById('info-bar').classList.remove('hidden');
    }

    renderCandidates();
  } catch (e) {
    document.getElementById('candidates-grid').innerHTML = `
      <div style="grid-column:1/-1; text-align:center; padding:80px 24px;">
        <div style="font-size:3rem; margin-bottom:14px;">🔌</div>
        <p style="color:#dc2626; font-weight:700; font-size:0.95rem; margin:0 0 6px;">Failed to load dashboard</p>
        <p style="color:#94a3b8; font-size:0.85rem; margin:0 0 6px;">${escHtml(e.message)}</p>
        <p style="color:#94a3b8; font-size:0.78rem; margin:0;">Make sure the backend is running: <code style="background:#f1f5f9; padding:2px 8px; border-radius:4px; font-family:monospace; color:#475569;">npm start</code></p>
      </div>`;
  } finally {
    setLoading(false);
  }
}

// ── Render ────────────────────────────────────────────────────────────────────
function renderCandidates() {
  // Clear any running countdown timers from the previous render
  clearAllCooldownTimers();

  // Update header stats
  document.getElementById('stat-total').textContent     = dashData.candidates.length;
  document.getElementById('stat-certified').textContent = dashData.candidates.filter(c => c.status === 'certified').length;
  document.getElementById('stat-training').textContent  = dashData.candidates.filter(c => c.status === 'in_training').length;

  const grid = document.getElementById('candidates-grid');
  if (!dashData.candidates.length) {
    grid.innerHTML = `
      <div style="grid-column:1/-1; text-align:center; padding:80px 24px; color:#94a3b8;">
        <div style="font-size:3rem; margin-bottom:14px;">👤</div>
        <p style="font-size:0.9rem; margin:0 0 6px; font-weight:500;">No candidates found.</p>
        <p style="font-size:0.8rem; margin:0;">Run <code style="background:#f1f5f9; padding:2px 8px; border-radius:4px; font-family:monospace; color:#475569;">npm run seed</code> to create sample data.</p>
      </div>`;
    return;
  }
  grid.innerHTML = dashData.candidates.map(candidateCard).join('');
}

// ── Candidate Card ────────────────────────────────────────────────────────────
function candidateCard(c) {
  const TOP_BORDER = {
    pending:                    'border-top:3px solid #cbd5e1;',
    assessment_failed_cooldown: 'border-top:3px solid #f87171;',
    assessment_passed:          'border-top:3px solid #34d399;',
    in_training:                'border-top:3px solid #60a5fa;',
    certified:                  'border-top:3px solid #a78bfa;',
  };
  const borderStyle = TOP_BORDER[c.status] ?? TOP_BORDER.pending;
  return `
    <div class="cand-card" style="${borderStyle}" id="card-${c._id}">
      ${cardHeader(c)}
      <div>
        ${assessmentSection(c)}
        ${enrollmentSection(c)}
        ${cardFooter(c)}
      </div>
    </div>`;
}

function cardHeader(c) {
  const STATUS_STYLE = {
    pending:                    'background:#f1f5f9; color:#64748b;',
    assessment_failed_cooldown: 'background:#fef2f2; color:#dc2626;',
    assessment_passed:          'background:#f0fdf4; color:#15803d;',
    in_training:                'background:#eff6ff; color:#1d4ed8;',
    certified:                  'background:#faf5ff; color:#7c3aed;',
  };
  const STATUS_LABEL = {
    pending:                    'Pending',
    assessment_failed_cooldown: '⏳ On Cooldown',
    assessment_passed:          '✓ Passed',
    in_training:                '📚 In Training',
    certified:                  '🎓 Certified',
  };
  const styleStr = STATUS_STYLE[c.status] ?? STATUS_STYLE.pending;
  const label    = STATUS_LABEL[c.status] ?? c.status;
  return `
    <div style="padding:14px 16px; display:flex; align-items:flex-start; justify-content:space-between; gap:12px; background:#f8fafc; border-bottom:1px solid #f1f5f9;">
      <div style="min-width:0;">
        <h3 style="font-weight:700; font-size:0.95rem; color:#0f172a; letter-spacing:-0.01em; margin:0;">${escHtml(c.name)}</h3>
        <p style="font-size:0.72rem; color:#94a3b8; margin:3px 0 0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escHtml(c.email)}</p>
      </div>
      <span style="${styleStr} font-size:0.67rem; font-weight:700; padding:4px 10px; border-radius:20px; white-space:nowrap; flex-shrink:0; letter-spacing:0.01em;">${label}</span>
    </div>`;
}

// ─── Assessment Section ───────────────────────────────────────────────────────
function assessmentSection(c) {
  const session = activeSessions[c._id];
  const attempt = c.latest_attempt;

  // Last attempt result badge
  const attemptHtml = attempt
    ? `<div style="display:flex; align-items:center; gap:8px; margin-bottom:10px;">
         <span style="font-size:0.82rem; font-weight:700; ${attempt.passed ? 'color:#16a34a;' : 'color:#dc2626;'}">
           ${attempt.passed ? '✅' : '❌'} ${attempt.score_percent}%
         </span>
         <span style="font-size:0.72rem; color:#94a3b8;">— ${attempt.passed ? 'Passed' : 'Failed'}</span>
       </div>`
    : `<p style="font-size:0.75rem; color:#94a3b8; margin:0 0 10px;">No attempts yet</p>`;

  // Cooldown: check the ACTUAL TIMESTAMP, not just the status string.
  // The status stays 'assessment_failed_cooldown' even after the time passes,
  // so we must compare cooldown_until against now.
  const cooldownExpiry = c.cooldown_until ? new Date(c.cooldown_until) : null;
  const onCooldown = cooldownExpiry && cooldownExpiry > new Date();
  const secsLeft = onCooldown ? Math.max(0, Math.ceil((cooldownExpiry - Date.now()) / 1000)) : 0;

  let cooldownHtml = '';
  if (onCooldown) {
    const until = cooldownExpiry.toLocaleTimeString();
    cooldownHtml = `<p style="font-size:0.72rem; color:#d97706; margin:0 0 10px; background:#fffbeb; padding:6px 10px; border-radius:8px; border:1px solid #fde68a; font-weight:500;" id="cd-${c._id}">⏳ Cooldown: <strong>${secsLeft}s</strong> remaining (until ${until})</p>`;
  } else if (c.status === 'assessment_failed_cooldown') {
    // Cooldown expired but status not yet updated — show "ready to retry"
    cooldownHtml = `<p style="font-size:0.72rem; color:#16a34a; margin:0 0 10px; background:#f0fdf4; padding:6px 10px; border-radius:8px; border:1px solid #bbf7d0; font-weight:500;">✅ Cooldown expired — retry available</p>`;
  }

  // Action area: either the MCQ form or the start button
  const actionHtml = session
    ? buildMCQForm(c._id, session.questions, session.expires_at)
    : `<button onclick="startAssessment('${c._id}')"
         style="${onCooldown
           ? 'background:#f1f5f9; color:#94a3b8; cursor:not-allowed;'
           : 'background:linear-gradient(135deg,#6366f1,#4f46e5); color:#fff; cursor:pointer;'
         } border:none; border-radius:8px; font-weight:700; font-size:0.8rem; padding:8px 18px; font-family:inherit; transition:all 0.2s; letter-spacing:-0.01em;"
         ${onCooldown ? 'disabled title="Wait for cooldown to expire"' : ''}
         ${!onCooldown ? `onmouseover="this.style.transform='translateY(-1px)';this.style.boxShadow='0 6px 16px rgba(99,102,241,0.4)'"` : ''}
         ${!onCooldown ? `onmouseout="this.style.transform='';this.style.boxShadow=''"` : ''}>
         ▶ ${onCooldown ? `Retry in ${secsLeft}s` : 'Start Assessment'}
       </button>`;

  // Auto-refresh when cooldown expires so the button re-enables without manual click
  if (onCooldown) {
    startCooldownTimer(c._id, secsLeft);
  }

  return `
    <div style="padding:14px 16px; border-bottom:1px solid #f1f5f9;">
      <p class="sec-label">Assessment</p>
      ${attemptHtml}
      ${cooldownHtml}
      <div id="msg-${c._id}" style="font-size:0.72rem; min-height:1.2rem; margin-bottom:6px;"></div>
      ${actionHtml}
    </div>`;
}

function buildMCQForm(candidateId, questions, expiresAt) {
  const expTime = expiresAt ? new Date(expiresAt).toLocaleTimeString() : '';
  const qHtml = questions.map((q, i) => {
    const opts = q.options.map(o => `
      <label style="display:flex; align-items:center; gap:10px; padding:6px 10px; border-radius:8px; cursor:pointer; transition:background 0.15s; margin-bottom:2px;"
             onmouseover="this.style.background='#eef2ff'" onmouseout="this.style.background='transparent'">
        <input type="radio" name="q-${candidateId}-${q._id}" value="${escHtml(o.label)}"
               style="accent-color:#6366f1; width:15px; height:15px; cursor:pointer; flex-shrink:0;">
        <span style="font-size:0.8rem; color:#374151; line-height:1.4;">
          <strong style="color:#6366f1;">${escHtml(o.label)}.</strong> ${escHtml(o.text)}
        </span>
      </label>`).join('');
    return `
      <div style="margin-bottom:14px;">
        <p style="font-size:0.82rem; font-weight:600; color:#1e293b; margin:0 0 7px; line-height:1.4;">${i + 1}. ${escHtml(q.text)}</p>
        <div>${opts}</div>
      </div>`;
  }).join('');

  return `
    <div style="background:linear-gradient(135deg,#eff6ff,#eef2ff); border:1px solid #c7d2fe; border-radius:12px; padding:14px; margin-top:10px;">
      ${expTime ? `<p style="font-size:0.72rem; color:#d97706; font-weight:700; margin:0 0 12px;">⏱ Expires at ${expTime} — complete quickly</p>` : ''}
      ${qHtml}
      <div style="display:flex; gap:8px; margin-top:6px;">
        <button onclick="submitAssessment('${candidateId}')"
          style="background:linear-gradient(135deg,#10b981,#059669); color:#fff; border:none; border-radius:8px; font-weight:700; font-size:0.78rem; padding:8px 16px; cursor:pointer; font-family:inherit; transition:all 0.2s;"
          onmouseover="this.style.transform='translateY(-1px)';this.style.boxShadow='0 6px 16px rgba(16,185,129,0.35)'"
          onmouseout="this.style.transform='';this.style.boxShadow=''">
          ✅ Submit Answers
        </button>
        <button onclick="cancelAssessment('${candidateId}')"
          style="background:transparent; color:#64748b; border:1px solid #d1d5db; border-radius:8px; font-size:0.78rem; padding:8px 14px; cursor:pointer; font-family:inherit; transition:all 0.15s;"
          onmouseover="this.style.background='#fff';this.style.borderColor='#94a3b8'"
          onmouseout="this.style.background='transparent';this.style.borderColor='#d1d5db'">
          Cancel
        </button>
      </div>
    </div>`;
}

// ─── Enrollment / Courses Section ─────────────────────────────────────────────
function enrollmentSection(c) {
  // Candidate is enrolled — show progress + per-course complete buttons
  if (c.enrollment) {
    const total        = courses.length;
    const done         = c.enrollment.completed_courses;
    const pct          = total > 0 ? Math.round((done / total) * 100) : 0;
    const completedIds = new Set(c.enrollment.completed_course_ids ?? []);

    const courseRows = courses.map(course => {
      const isDone = completedIds.has(String(course._id));
      return `
        <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 0; gap:12px; border-bottom:1px solid #f8fafc;">
          <span style="font-size:0.78rem; ${isDone ? 'color:#94a3b8; text-decoration:line-through;' : 'color:#334155;'} flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
            ${escHtml(course.title)}
          </span>
          ${isDone
            ? '<span style="color:#16a34a; font-size:0.72rem; font-weight:700; flex-shrink:0;">✅ Done</span>'
            : `<button onclick="completeCourse('${c._id}','${c.enrollment._id}','${course._id}')"
                 style="background:linear-gradient(135deg,#0ea5e9,#3b82f6); color:#fff; border:none; border-radius:6px; font-weight:700; font-size:0.7rem; padding:5px 12px; cursor:pointer; font-family:inherit; white-space:nowrap; flex-shrink:0; transition:all 0.18s;"
                 onmouseover="this.style.transform='translateY(-1px)';this.style.opacity='0.9'"
                 onmouseout="this.style.transform='';this.style.opacity='1'">
                 Complete
               </button>`
          }
        </div>`;
    }).join('');

    // Certificate display for certified candidates
    const certHtml = c.status === 'certified' && c.certificate_id
      ? `<div style="background:linear-gradient(135deg,#faf5ff,#ede9fe); border:1px solid #c4b5fd; border-radius:12px; margin-top:12px; padding:14px;">
           <p style="font-weight:700; color:#6d28d9; margin:0 0 8px; font-size:0.82rem;">🎓 Certificate Issued</p>
           <p style="font-family:monospace; font-size:0.68rem; color:#7c3aed; word-break:break-all; margin:0 0 10px; background:rgba(255,255,255,0.55); padding:6px 10px; border-radius:6px;">${escHtml(c.certificate_id)}</p>
           <a href="/verify.html?id=${escHtml(c.certificate_id)}" target="_blank"
              style="font-size:0.75rem; color:#6d28d9; font-weight:700; text-decoration:none; background:white; padding:5px 14px; border-radius:6px; border:1px solid #c4b5fd; display:inline-block; transition:all 0.15s;"
              onmouseover="this.style.background='#ede9fe'" onmouseout="this.style.background='white'">
             Verify Certificate →
           </a>
         </div>`
      : '';

    return `
      <div style="padding:14px 16px; border-bottom:1px solid #f1f5f9;">
        <p class="sec-label">Enrollment &amp; Courses</p>
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:12px;">
          <div style="flex:1; height:6px; border-radius:99px; background:#e2e8f0; overflow:hidden;">
            <div style="width:${pct}%; height:6px; border-radius:99px; background:linear-gradient(90deg,#6366f1,#8b5cf6); transition:width 0.6s ease;"></div>
          </div>
          <span style="font-size:0.72rem; color:#64748b; white-space:nowrap; font-weight:700;">${done}/${total} courses</span>
        </div>
        <div>${courseRows}</div>
        ${certHtml}
      </div>`;
  }

  // Not yet enrolled
  const canEnroll = c.status === 'assessment_passed';
  return `
    <div style="padding:14px 16px; border-bottom:1px solid #f1f5f9;">
      <p class="sec-label">Enrollment</p>
      <button onclick="enroll('${c._id}')"
        style="${canEnroll
          ? 'background:linear-gradient(135deg,#6366f1,#4f46e5); color:#fff; cursor:pointer;'
          : 'background:#f1f5f9; color:#94a3b8; cursor:not-allowed;'
        } border:none; border-radius:8px; font-weight:700; font-size:0.8rem; padding:8px 18px; font-family:inherit; transition:all 0.2s; letter-spacing:-0.01em;"
        ${canEnroll ? '' : 'disabled title="Pass the assessment first"'}
        ${canEnroll ? `onmouseover="this.style.transform='translateY(-1px)';this.style.boxShadow='0 6px 16px rgba(99,102,241,0.4)'"` : ''}
        ${canEnroll ? `onmouseout="this.style.transform='';this.style.boxShadow=''"` : ''}>
        📥 Enroll in Track
      </button>
      ${!canEnroll && c.status !== 'pending'
        ? `<p style="font-size:0.72rem; color:#94a3b8; margin:8px 0 0;">Pass the assessment to unlock enrollment</p>`
        : ''}
    </div>`;
}

function cardFooter(c) {
  return `
    <div style="padding:10px 16px; display:flex; gap:8px; background:#f8fafc;">
      <button onclick="viewTimeline('${c._id}')"
        style="background:transparent; color:#64748b; border:1px solid #e2e8f0; border-radius:6px; font-size:0.72rem; font-weight:500; padding:5px 12px; cursor:pointer; font-family:inherit; transition:all 0.15s;"
        onmouseover="this.style.background='#fff';this.style.color='#334155';this.style.borderColor='#cbd5e1'"
        onmouseout="this.style.background='transparent';this.style.color='#64748b';this.style.borderColor='#e2e8f0'">
        🕒 Timeline
      </button>
      <button onclick="loadDashboard()"
        style="background:transparent; color:#64748b; border:1px solid #e2e8f0; border-radius:6px; font-size:0.72rem; font-weight:500; padding:5px 12px; cursor:pointer; font-family:inherit; transition:all 0.15s;"
        onmouseover="this.style.background='#fff';this.style.color='#334155';this.style.borderColor='#cbd5e1'"
        onmouseout="this.style.background='transparent';this.style.color='#64748b';this.style.borderColor='#e2e8f0'">
        ↻ Refresh card
      </button>
    </div>`;
}

// ── Assessment Actions ────────────────────────────────────────────────────────
async function startAssessment(candidateId) {
  if (!assessmentId) return showToast('No assessment found — did you run the seed?', 'error');
  showCardMsg(candidateId, '⏳ Starting assessment...', 'info');
  try {
    const data = await apiFetch(`/assessments/${assessmentId}/start`, {
      method: 'POST',
      body: JSON.stringify({ candidate_id: candidateId }),
    });
    activeSessions[candidateId] = { questions: data.questions, expires_at: data.expires_at };
    renderCandidates();
    showToast('Assessment started — answer all questions and submit.', 'info');
  } catch (e) {
    renderCandidates();
    showCardMsg(candidateId, `❌ ${e.message}`, 'error');
    showToast(e.message, 'error');
  }
}

async function submitAssessment(candidateId) {
  const session = activeSessions[candidateId];
  if (!session || !assessmentId) return;

  // Collect answers — validate all questions are answered
  const answers = [];
  for (const q of session.questions) {
    const checked = document.querySelector(`input[name="q-${candidateId}-${q._id}"]:checked`);
    if (!checked) {
      showCardMsg(candidateId, '⚠️ Please answer all questions before submitting.', 'warning');
      return;
    }
    answers.push({ question_id: q._id, selected_option: checked.value });
  }

  showCardMsg(candidateId, '⏳ Submitting...', 'info');
  try {
    const data = await apiFetch(`/assessments/${assessmentId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ candidate_id: candidateId, answers }),
    });
    delete activeSessions[candidateId];
    const msg = data.passed
      ? `✅ Passed! Score: ${data.score_percent}% — You can now enroll in the track.`
      : `❌ Failed. Score: ${data.score_percent}%. Wait ~1 minute before retrying.`;
    showToast(msg, data.passed ? 'success' : 'error');
    await loadDashboard();
  } catch (e) {
    delete activeSessions[candidateId];
    showToast(e.message, 'error');
    await loadDashboard();
  }
}

function cancelAssessment(candidateId) {
  delete activeSessions[candidateId];
  renderCandidates();
  showToast('Assessment cancelled.', 'info');
}

// ── Enrollment Action ─────────────────────────────────────────────────────────
async function enroll(candidateId) {
  if (!trackId) return showToast('No track found — did you run the seed?', 'error');
  showCardMsg(candidateId, '⏳ Enrolling...', 'info');
  try {
    const data = await apiFetch(`/tracks/${trackId}/enroll`, {
      method: 'POST',
      body: JSON.stringify({ candidate_id: candidateId }),
    });
    showToast(`✅ Enrolled in "${escHtml(data.track)}" — start completing courses.`, 'success');
    await loadDashboard();
  } catch (e) {
    showToast(e.message, 'error');
    await loadDashboard();
  }
}

// ── Course Completion ─────────────────────────────────────────────────────────
async function completeCourse(candidateId, enrollmentId, courseId) {
  try {
    const data = await apiFetch(`/enrollments/${enrollmentId}/courses/${courseId}/complete`, {
      method: 'POST',
      body: JSON.stringify({ candidate_id: candidateId }),
    });
    if (data.certificate) {
      showToast(`🎓 All courses complete! Certificate ID: ${data.certificate.certificate_id}`, 'success');
    } else {
      showToast(`✅ "${escHtml(data.course_title)}" completed — ${data.progress.percent}% done.`, 'success');
    }
    await loadDashboard();
  } catch (e) {
    showToast(e.message, 'error');
  }
}

// ── Timeline ──────────────────────────────────────────────────────────────────
async function viewTimeline(candidateId) {
  const candidate = dashData.candidates.find(c => c._id === candidateId);
  const name      = candidate?.name ?? candidateId;

  const ICON = {
    assessment_started:  '🚀',
    assessment_submitted:'📝',
    cooldown_triggered:  '⏳',
    enrollment_success:  '📥',
    enrollment_failed:   '🚫',
    course_completed:    '📚',
    certificate_issued:  '🎓',
  };

  try {
    const data = await apiFetch(`/candidates/${candidateId}/timeline`);
    const events = data.data ?? data;

    const content = !events.length
      ? '<p style="color:#94a3b8; text-align:center; padding:32px 0; font-size:0.87rem;">No events recorded yet.</p>'
      : events.map(e => `
          <div style="display:flex; gap:13px; padding:12px 0; border-bottom:1px solid #f1f5f9;">
            <span style="font-size:1.3rem; flex-shrink:0; margin-top:1px;">${ICON[e.event_type] ?? '📌'}</span>
            <div style="min-width:0; flex:1;">
              <p style="font-size:0.85rem; font-weight:600; color:#1e293b; margin:0; text-transform:capitalize;">${e.event_type.replace(/_/g, ' ')}</p>
              <p style="font-size:0.72rem; color:#94a3b8; margin:3px 0 0;">${new Date(e.created_at).toLocaleString()}</p>
              ${e.metadata && Object.keys(e.metadata).length
                ? `<details style="margin-top:6px;">
                     <summary style="font-size:0.72rem; color:#94a3b8; cursor:pointer; user-select:none;">Metadata</summary>
                     <pre style="font-size:0.7rem; color:#64748b; background:#f8fafc; border:1px solid #f1f5f9; border-radius:6px; padding:8px 10px; margin-top:4px; overflow-x:auto; white-space:pre-wrap;">${escHtml(JSON.stringify(e.metadata, null, 2))}</pre>
                   </details>`
                : ''}
            </div>
          </div>`).join('');

    openModal(`🕒 Timeline — ${escHtml(name)}`, content);
  } catch (e) {
    showToast('Failed to load timeline: ' + e.message, 'error');
  }
}

// ── Modal ─────────────────────────────────────────────────────────────────────
function openModal(title, content) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-content').innerHTML = content;
  document.getElementById('modal').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal').classList.add('hidden');
}

// ── UI Helpers ────────────────────────────────────────────────────────────────
function showToast(msg, type = 'info') {
  const STYLES = {
    info:    'background:linear-gradient(135deg,#3b82f6,#2563eb);',
    success: 'background:linear-gradient(135deg,#10b981,#059669);',
    error:   'background:linear-gradient(135deg,#ef4444,#dc2626);',
    warning: 'background:linear-gradient(135deg,#f59e0b,#d97706);',
  };
  const el = document.createElement('div');
  el.style.cssText = `
    ${STYLES[type] ?? 'background:#475569;'}
    color:white; font-size:0.82rem; font-weight:500; line-height:1.45;
    padding:12px 16px; border-radius:12px;
    box-shadow:0 8px 24px rgba(0,0,0,0.18);
    cursor:pointer; font-family:'Inter',system-ui,sans-serif;
    animation: toastIn 0.3s cubic-bezier(0.34,1.56,0.64,1);
  `;
  el.textContent = msg;
  el.onclick = () => el.remove();
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 5000);
}

function showCardMsg(candidateId, msg, type = 'info') {
  const el = document.getElementById('msg-' + candidateId);
  if (!el) return;
  const COLORS = {
    info:    'color:#3b82f6;',
    success: 'color:#16a34a;',
    error:   'color:#dc2626;',
    warning: 'color:#d97706;',
  };
  el.innerHTML = `<span style="${COLORS[type] ?? 'color:#334155;'} font-size:0.72rem; font-weight:500;">${escHtml(msg)}</span>`;
}

function setLoading(on) {
  document.getElementById('loading-bar')?.classList.toggle('hidden', !on);
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Start ─────────────────────────────────────────────────────────────────────
init();
