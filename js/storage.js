import { getTodayUTC, getPuzzleNumber } from './prng.js';

const STORAGE_KEY = 'lockinle_state_v1';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { dailies: {}, inProgress: {} };
    const parsed = JSON.parse(raw);
    return {
      dailies: parsed.dailies || {},
      inProgress: parsed.inProgress || {},
    };
  } catch {
    return { dailies: {}, inProgress: {} };
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or private-mode errors
  }
}

export function getDailyResult(dateStr) {
  const state = loadState();
  return state.dailies[dateStr] || null;
}

export function saveDailyResult(dateStr, result) {
  const state = loadState();
  state.dailies[dateStr] = result;
  delete state.inProgress[dateStr];
  saveState(state);
}

export function getInProgress(dateStr) {
  const state = loadState();
  return state.inProgress[dateStr] || null;
}

export function saveInProgress(dateStr, progress) {
  const state = loadState();
  state.inProgress[dateStr] = progress;
  saveState(state);
}

export function getAllCompletedDailies() {
  return loadState().dailies;
}

export function getStats() {
  const dailies = loadState().dailies;
  const dates = Object.keys(dailies).sort();
  const played = dates.length;

  if (played === 0) {
    return {
      played: 0,
      avgScore: 0,
      bestScore: 0,
      currentStreak: 0,
      maxStreak: 0,
    };
  }

  let sum = 0;
  let bestScore = 0;
  for (const d of dates) {
    const t = dailies[d].total || 0;
    sum += t;
    if (t > bestScore) bestScore = t;
  }

  const nums = new Set(dates.map((d) => getPuzzleNumber(d)));
  const todayNum = getPuzzleNumber(getTodayUTC());

  let maxStreak = 0;
  let running = 0;
  for (let n = 1; n <= todayNum; n++) {
    if (nums.has(n)) {
      running++;
      if (running > maxStreak) maxStreak = running;
    } else {
      running = 0;
    }
  }

  let currentStreak = 0;
  let cursor = nums.has(todayNum) ? todayNum : nums.has(todayNum - 1) ? todayNum - 1 : 0;
  while (cursor >= 1 && nums.has(cursor)) {
    currentStreak++;
    cursor--;
  }

  return {
    played,
    avgScore: Math.round(sum / played),
    bestScore,
    currentStreak,
    maxStreak,
  };
}
