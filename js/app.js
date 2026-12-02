import {
  getTodayUTC,
  getPuzzleNumber,
  getDateForPuzzleNumber,
  createSeededRng,
  createRandomRng,
} from './prng.js';
import {
  getDailyResult,
  saveDailyResult,
  getInProgress,
  saveInProgress,
  getAllCompletedDailies,
  getStats,
} from './storage.js';
import { isMuted, setMuted } from './audio.js';
import { getScoreTier } from './utils.js';
import { GAME_BY_ID, selectDailyLineup, selectPracticeLineup, SHARE_GLYPHS } from './rounds/registry.js';
import { ICONS } from './icons.js';

const stageEl = document.getElementById('stage');
const progressEl = document.getElementById('progress-bar');
const puzzleMetaEl = document.getElementById('puzzle-meta');
const soundBtn = document.getElementById('btn-sound');

const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalClose = document.getElementById('modal-close');
const toastEl = document.getElementById('toast');

let toastTimer = null;
let cleanupCurrentRound = null;

const session = {
  mode: 'daily', // 'daily' | 'archive' | 'practice'
  dateStr: getTodayUTC(),
  puzzleNum: getPuzzleNumber(getTodayUTC()),
  hardcore: false,
  lineup: [], // array of 5 game definitions from registry
  currentRound: 0,
  results: [], // array of { id, icon, name, score, metric }
};

function renderSoundIcon() {
  const muted = isMuted();
  soundBtn.innerHTML = muted
    ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`
    : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`;
  soundBtn.title = muted ? 'Sound Off (Click to Unmute)' : 'Sound On (Click to Mute)';
}

soundBtn.addEventListener('click', () => {
  setMuted(!isMuted());
  renderSoundIcon();
  showToast(isMuted() ? 'Sound muted' : 'Sound enabled');
});

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2200);
}

function getRankTitle(total) {
  if (total >= 450) return 'Superhuman Instinct';
  if (total >= 350) return 'Human Caliper';
  if (total >= 200) return 'Sharp Eye';
  return 'Guessing Blindly';
}

function computeLockedInStats(results) {
  let count = 0;
  let curStreak = 0;
  let maxStreak = 0;
  for (const r of results) {
    if (r && r.score >= 90) {
      count++;
      curStreak++;
      if (curStreak > maxStreak) maxStreak = curStreak;
    } else {
      curStreak = 0;
    }
  }
  return { count, maxStreak };
}

function computeDailyPercentile(dateStr, total, hardcore) {
  const rng = createSeededRng(dateStr, 'daily-benchmark');
  const baseMean = (hardcore ? 275 : 315) + (rng() - 0.5) * 30;
  const sd = 72;
  const z = (total - baseMean) / sd;
  // Smooth logistic approximation to normal CDF
  const pct = Math.round(100 / (1 + Math.exp(-1.7 * z)));
  return Math.max(1, Math.min(99, pct));
}

function updateHeaderMeta() {
  const hcTag = session.hardcore ? ' · HARDCORE' : '';
  if (session.mode === 'practice') {
    puzzleMetaEl.textContent = `Practice Mode · Unseeded${hcTag}`;
    puzzleMetaEl.classList.add('practice-badge');
  } else {
    puzzleMetaEl.textContent = `Puzzle #${session.puzzleNum} · ${session.dateStr}${hcTag}`;
    puzzleMetaEl.classList.remove('practice-badge');
  }
}

function renderProgressBar() {
  progressEl.innerHTML = session.lineup
    .map((g, idx) => {
      const res = session.results[idx];
      const isActive = idx === session.currentRound && session.results.filter(Boolean).length < session.lineup.length;
      let cls = 'progress-step';
      let scoreText = '—';

      if (res) {
        cls += ` done ${getScoreTier(res.score)}`;
        if (res.score >= 90) cls += ' locked-in';
        scoreText = `${res.score}`;
      } else if (isActive) {
        cls += ' active';
      }

      return `
        <div class="${cls}">
          <span class="progress-icon">${g.icon}</span>
          <span class="progress-score">${scoreText}</span>
        </div>
      `;
    })
    .join('');
}

function getRoundRng(roundIdx, gameId) {
  if (session.mode === 'practice') {
    return createRandomRng();
  }
  return createSeededRng(session.dateStr, `round-${roundIdx + 1}-${gameId}`);
}

function renderSetupScreen() {
  if (cleanupCurrentRound) {
    cleanupCurrentRound();
    cleanupCurrentRound = null;
  }
  updateHeaderMeta();
  renderProgressBar();

  const isPractice = session.mode === 'practice';
  const titleText = isPractice ? 'Practice Session' : `Daily Puzzle #${session.puzzleNum}`;
  const subText = isPractice
    ? '5 random challenges from the 9-game LockInle pool.'
    : `Today's 5 rotated perception & focus tests (${session.dateStr}).`;

  const pillsHtml = session.lineup
    .map((g) => `<span class="lineup-pill">${g.icon} ${g.name}</span>`)
    .join('');

  stageEl.innerHTML = `
    <div class="card">
      <div class="round-header" style="text-align: center;">
        <div class="round-kicker">${isPractice ? 'Unlimited Mode' : 'Daily Challenge'}</div>
        <h2 class="round-title">${titleText}</h2>
        <p class="round-instruction">${subText}</p>
      </div>

      <div class="lineup-pills">
        ${pillsHtml}
      </div>

      <div class="controls-stack">
        <div style="font-size: 0.78rem; font-family: var(--font-mono); color: var(--text-muted); text-align: center; text-transform: uppercase; letter-spacing: 0.06em;">
          Difficulty
        </div>
        <div class="mode-toggle-group">
          <button id="diff-standard" class="mode-toggle-btn ${!session.hardcore ? 'active' : ''}" type="button">
            Standard
          </button>
          <button id="diff-hardcore" class="mode-toggle-btn hardcore ${session.hardcore ? 'active' : ''}" type="button">
            Hardcore
          </button>
        </div>
        <div id="diff-desc" style="font-size: 0.82rem; color: var(--text-muted); text-align: center;">
          ${session.hardcore ? 'Shorter flashes & tighter scoring tolerances.' : 'Balanced perceptual timing & tolerances.'}
        </div>
      </div>

      <button id="btn-start-session" class="btn-primary">Lock In &amp; Start</button>
    </div>
  `;

  const stdBtn = stageEl.querySelector('#diff-standard');
  const hcBtn = stageEl.querySelector('#diff-hardcore');
  const descEl = stageEl.querySelector('#diff-desc');

  stdBtn.addEventListener('click', () => {
    session.hardcore = false;
    stdBtn.classList.add('active');
    hcBtn.classList.remove('active');
    descEl.textContent = 'Balanced perceptual timing & tolerances.';
    updateHeaderMeta();
  });

  hcBtn.addEventListener('click', () => {
    session.hardcore = true;
    hcBtn.classList.add('active');
    stdBtn.classList.remove('active');
    descEl.textContent = 'Shorter flashes & tighter scoring tolerances.';
    updateHeaderMeta();
  });

  stageEl.querySelector('#btn-start-session').addEventListener('click', () => {
    if (session.mode === 'daily' || session.mode === 'archive') {
      saveInProgress(session.dateStr, {
        currentRound: 0,
        hardcore: session.hardcore,
        roundIds: session.lineup.map((g) => g.id),
        results: [],
      });
    }
    runCurrentRound();
  });
}

function runCurrentRound() {
  if (cleanupCurrentRound) {
    cleanupCurrentRound();
    cleanupCurrentRound = null;
  }

  updateHeaderMeta();
  renderProgressBar();

  if (session.currentRound >= session.lineup.length) {
    renderSummary();
    return;
  }

  const idx = session.currentRound;
  const gameDef = session.lineup[idx];
  const rng = getRoundRng(idx, gameDef.id);
  const isLast = idx === session.lineup.length - 1;

  cleanupCurrentRound = gameDef.render(
    stageEl,
    rng,
    {
      roundIndex: idx,
      totalRounds: session.lineup.length,
      hardcore: session.hardcore,
    },
    (roundResult) => {
      session.results[idx] = { ...roundResult, id: gameDef.id, icon: gameDef.icon };
      renderProgressBar();

      if (session.mode === 'daily' || session.mode === 'archive') {
        if (session.results.filter(Boolean).length === session.lineup.length) {
          const total = session.results.reduce((acc, r) => acc + r.score, 0);
          saveDailyResult(session.dateStr, {
            total,
            hardcore: session.hardcore,
            roundIds: session.lineup.map((g) => g.id),
            rounds: session.results,
            completedAt: new Date().toISOString(),
          });
        } else {
          saveInProgress(session.dateStr, {
            currentRound: idx + 1,
            hardcore: session.hardcore,
            roundIds: session.lineup.map((g) => g.id),
            results: session.results,
          });
        }
      }
    },
    () => {
      session.currentRound = idx + 1;
      runCurrentRound();
    },
    isLast
  );

  // Swap any leading glyph in the round title for the game's vector icon
  const titleEl = stageEl.querySelector('.round-title');
  if (titleEl && !titleEl.querySelector('.game-icon')) {
    titleEl.insertAdjacentHTML('afterbegin', `<span class="title-icon">${gameDef.icon}</span>`);
  }
}

function renderSummary() {
  if (cleanupCurrentRound) {
    cleanupCurrentRound();
    cleanupCurrentRound = null;
  }

  updateHeaderMeta();
  renderProgressBar();

  const total = session.results.reduce((acc, r) => acc + (r?.score || 0), 0);
  const rank = getRankTitle(total);
  const isPractice = session.mode === 'practice';
  const { count: lockedCount, maxStreak: lockedStreak } = computeLockedInStats(session.results);
  const percentile = computeDailyPercentile(session.dateStr, total, session.hardcore);

  const breakdownHtml = session.results
    .map((r) => {
      const tier = getScoreTier(r.score);
      const lockBadge = r.score >= 90 ? `<span class="mini-lock-badge">LOCKED IN</span>` : '';
      return `
        <div class="breakdown-item">
          <div class="breakdown-left">
            <span class="breakdown-icon">${GAME_BY_ID[r.id]?.icon || r.icon}</span>
            <div>
              <div class="breakdown-name">${r.name}${lockBadge}</div>
              <div class="breakdown-metric">${r.metric}</div>
            </div>
          </div>
          <div class="breakdown-score ${tier}">${r.score}/100</div>
        </div>
      `;
    })
    .join('');

  const lockSummaryPill =
    lockedStreak >= 2
      ? `<span class="benchmark-pill locked">${ICONS.lock} ${lockedStreak}-round Lock-In Streak</span>`
      : lockedCount > 0
      ? `<span class="benchmark-pill locked">${ICONS.lock} ${lockedCount} Locked In (90+)</span>`
      : '';

  const benchmarkHtml = `
    <div class="benchmark-row">
      ${!isPractice ? `<span class="benchmark-pill">Better than ${percentile}% of today's lock-ins</span>` : ''}
      ${lockSummaryPill}
    </div>
  `;

  stageEl.innerHTML = `
    <div class="card">
      <div class="summary-hero">
        <div class="summary-rank">${rank}${session.hardcore ? ' · HARDCORE' : ''}</div>
        <div class="summary-score">${total}<span>/500</span></div>
        ${benchmarkHtml}
      </div>

      <div class="breakdown-list">
        ${breakdownHtml}
      </div>

      <div class="controls-stack">
        <button id="btn-share" class="btn-primary">Share Score</button>
        <div class="btn-row">
          <button id="btn-practice" class="btn-secondary">${isPractice ? 'New Practice' : 'Practice Mode'}</button>
          <button id="btn-back-daily" class="btn-secondary">${isPractice ? 'Back to Daily' : 'View Stats'}</button>
        </div>
      </div>
    </div>
  `;

  stageEl.querySelector('#btn-share').addEventListener('click', () => {
    const hcSuffix = session.hardcore ? ' (HARDCORE)' : '';
    const label = isPractice ? `LockInle Practice${hcSuffix}` : `LockInle #${session.puzzleNum}${hcSuffix}`;
    const line1 = `${label} — ${total}/500 🔒`;
    const line2 = session.results.map((r) => `${SHARE_GLYPHS[r.id] || ''} ${r.score}`.trim()).join(' | ');
    const shareText = `${line1}\n${line2}`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareText).then(
        () => showToast('Copied!'),
        () => fallbackCopy(shareText)
      );
    } else {
      fallbackCopy(shareText);
    }
  });

  stageEl.querySelector('#btn-practice').addEventListener('click', () => {
    startPractice();
  });

  stageEl.querySelector('#btn-back-daily').addEventListener('click', () => {
    if (isPractice) {
      loadDatePuzzle(getTodayUTC(), 'daily');
    } else {
      openStatsModal();
    }
  });
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('Copied!');
  } catch {
    showToast('Copy failed');
  }
  document.body.removeChild(ta);
}

function loadDatePuzzle(dateStr, mode = 'daily') {
  session.mode = mode;
  session.dateStr = dateStr;
  session.puzzleNum = getPuzzleNumber(dateStr);

  const completed = getDailyResult(dateStr);
  if (completed) {
    session.hardcore = Boolean(completed.hardcore);
    session.lineup = Array.isArray(completed.roundIds)
      ? completed.roundIds.map((id) => GAME_BY_ID[id]).filter(Boolean)
      : selectDailyLineup(dateStr);
    session.results = completed.rounds;
    session.currentRound = session.lineup.length;
    renderSummary();
    return;
  }

  const inProg = getInProgress(dateStr);
  if (inProg && Array.isArray(inProg.results)) {
    const mapped = Array.isArray(inProg.roundIds)
      ? inProg.roundIds.map((id) => GAME_BY_ID[id]).filter(Boolean)
      : [];
    if (mapped.length === 5) {
      session.hardcore = Boolean(inProg.hardcore);
      session.lineup = mapped;
      session.results = inProg.results;
      session.currentRound = inProg.currentRound || inProg.results.length;
      runCurrentRound();
      return;
    }
  }

  session.hardcore = false;
  session.lineup = selectDailyLineup(dateStr);
  session.results = [];
  session.currentRound = 0;
  renderSetupScreen();
}

function startPractice() {
  session.mode = 'practice';
  session.hardcore = false;
  session.lineup = selectPracticeLineup();
  session.currentRound = 0;
  session.results = [];
  renderSetupScreen();
}

/* Modals */
function openModal(title, html) {
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  modalBackdrop.classList.add('hidden');
}

function openHelpModal() {
  openModal(
    'How to Play LockInle',
    `
      <p style="margin-top:0;">Every day at 00:00 UTC, <strong>5 challenges</strong> are drawn from a pool of <strong>9 perception &amp; focus tests</strong>. Score <strong>90+</strong> on a round to earn a <strong>LOCKED IN</strong> streak.</p>
      <ul style="padding-left: 18px; display: flex; flex-direction: column; gap: 6px; font-size: 0.88rem;">
        <li><strong>${ICONS.parallel} Parallel Line:</strong> Rotate a line to match the reference angle.</li>
        <li><strong>${ICONS.area} Equal Area:</strong> Resize a shape to match the other's area.</li>
        <li><strong>${ICONS.freecircle} Freehand Circle:</strong> Draw a smooth, closed circle in one stroke.</li>
        <li><strong>${ICONS.circlecenter} Circle Center:</strong> Tap the exact geometric center of a circle.</li>
        <li><strong>${ICONS.tunnel} Tunnel Speed:</strong> Lock in when a hidden target crosses the exit.</li>
        <li><strong>${ICONS.balance} Balance Point:</strong> Place the wedge at the beam's center of mass.</li>
        <li><strong>${ICONS.pitch} Pitch Match:</strong> Match a target tone by ear.</li>
        <li><strong>${ICONS.stopwatch} Stopwatch:</strong> Stop a darkened timer at the target second.</li>
        <li><strong>${ICONS.color} Color Match:</strong> Recreate a flashed color with HSL sliders.</li>
      </ul>
      <p style="margin-bottom:0; color: var(--text-muted); font-size: 0.84rem;">
        Toggle <strong>Hardcore</strong> before starting for shorter flashes and tighter scoring tolerances.
      </p>
    `
  );
}

function openStatsModal() {
  const s = getStats();
  openModal(
    'LockInle Statistics',
    `
      <div class="stats-grid">
        <div class="stat-box">
          <div class="stat-val">${s.played}</div>
          <div class="stat-lbl">Played</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">${s.avgScore}</div>
          <div class="stat-lbl">Average</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">${s.currentStreak}</div>
          <div class="stat-lbl">Streak</div>
        </div>
        <div class="stat-box">
          <div class="stat-val">${s.maxStreak}</div>
          <div class="stat-lbl">Best Streak</div>
        </div>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; background:var(--bg); border:1px solid var(--border); border-radius:var(--radius-sm);">
        <span style="font-size:0.9rem; color:var(--text-muted);">Personal Best</span>
        <strong style="font-family:var(--font-mono); font-size:1.1rem;">${s.bestScore}/500</strong>
      </div>
    `
  );
}

function openArchiveModal() {
  const todayStr = getTodayUTC();
  const todayNum = getPuzzleNumber(todayStr);
  const completed = getAllCompletedDailies();

  const items = [];
  for (let n = todayNum; n >= 1; n--) {
    const d = getDateForPuzzleNumber(n);
    const res = completed[d];
    const isToday = d === todayStr;
    items.push(`
      <button class="archive-item" data-date="${d}">
        <div style="text-align:left;">
          <div style="font-weight:700; font-size:0.95rem;">LockInle #${n} ${isToday ? '<span style="color:var(--text-muted); font-weight:400;">(Today)</span>' : ''}</div>
          <div style="font-family:var(--font-mono); font-size:0.78rem; color:var(--text-muted);">${d}</div>
        </div>
        <span class="archive-badge ${res ? 'played' : ''}">
          ${res ? `${res.total}/500` : 'Play'}
        </span>
      </button>
    `);
  }

  openModal(
    'LockInle Archive',
    `
      <div class="archive-list">
        ${items.join('')}
      </div>
      <div style="margin-top: 14px;">
        <button id="archive-practice-btn" class="btn-secondary">Launch Practice Mode</button>
      </div>
    `
  );

  modalBody.querySelectorAll('.archive-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dateStr = btn.getAttribute('data-date');
      closeModal();
      loadDatePuzzle(dateStr, dateStr === todayStr ? 'daily' : 'archive');
    });
  });

  modalBody.querySelector('#archive-practice-btn').addEventListener('click', () => {
    closeModal();
    startPractice();
  });
}

document.getElementById('btn-help').addEventListener('click', openHelpModal);
document.getElementById('btn-stats').addEventListener('click', openStatsModal);
document.getElementById('btn-archive').addEventListener('click', openArchiveModal);
modalClose.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

renderSoundIcon();
loadDatePuzzle(getTodayUTC(), 'daily');
