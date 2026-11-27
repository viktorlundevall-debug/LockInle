export const LAUNCH_DATE = '2026-11-27';

/**
 * Returns today's UTC date string in YYYY-MM-DD format.
 */
export function getTodayUTC() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseUTCDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Computes the 1-based puzzle number from LAUNCH_DATE ('2026-11-27' => #1).
 */
export function getPuzzleNumber(dateStr) {
  const diffDays = Math.floor((parseUTCDate(dateStr) - parseUTCDate(LAUNCH_DATE)) / 86400000);
  return Math.max(1, diffDays + 1);
}

/**
 * Returns the YYYY-MM-DD UTC date string for a 1-based puzzle number.
 */
export function getDateForPuzzleNumber(num) {
  const ms = parseUTCDate(LAUNCH_DATE) + (num - 1) * 86400000;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * FNV-1a 32-bit string hash.
 */
export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Mulberry32 deterministic PRNG. Returns floats in [0, 1).
 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Creates a deterministic RNG for a specific UTC date and optional salt.
 */
export function createSeededRng(dateStr, salt = '') {
  return mulberry32(hashString(`lockinle:${dateStr}:${salt}`));
}

/**
 * Creates an unseeded RNG for Practice Mode.
 */
export function createRandomRng() {
  const seed = (Date.now() ^ (Math.random() * 0xffffffff)) >>> 0;
  return mulberry32(seed);
}

/**
 * Helper to get integer in [min, max] inclusive.
 */
export function randInt(rng, min, max) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

/**
 * Helper to get float in [min, max).
 */
export function randFloat(rng, min, max) {
  return min + rng() * (max - min);
}

/**
 * Deterministic Fisher-Yates shuffle returning a new array.
 */
export function shuffleWithRng(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
