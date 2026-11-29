const MUTE_KEY = 'lockinle_muted_v1';
let audioCtx = null;
let muted = false;

try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
} catch {
  muted = false;
}

export function isMuted() {
  return muted;
}

export function setMuted(val) {
  muted = Boolean(val);
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}

function setPlaybackSession() {
  try {
    if ('audioSession' in navigator) {
      navigator.audioSession.type = 'playback';
    }
  } catch {
    // ignore unsupported audioSession
  }
}

// Tiny silent WAV (0.1s, 8kHz mono 8-bit) used to switch iOS Safari into the media playback session
const SILENT_WAV =
  'data:audio/wav;base64,UklGRjIAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQ4AAACAgICAgICAgICAgICAgA==';

let silentEl = null;
let unlocked = false;

function playSilentElement() {
  try {
    if (!silentEl) {
      silentEl = new Audio(SILENT_WAV);
      silentEl.loop = true;
      silentEl.preload = 'auto';
      silentEl.setAttribute('playsinline', '');
      silentEl.volume = 0.01;
    }
    const p = silentEl.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    // ignore
  }
}

export function getAudioContext() {
  setPlaybackSession();
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Unlocks audio on the first user gesture: playback audio session, silent
 * HTMLAudioElement (media session on all iOS versions) and AudioContext.resume().
 */
function unlockAudio() {
  setPlaybackSession();
  playSilentElement();
  getAudioContext();

  if (audioCtx && audioCtx.state === 'running' && !unlocked) {
    unlocked = true;
    ['pointerdown', 'touchstart', 'click'].forEach((evt) =>
      window.removeEventListener(evt, unlockAudio, true)
    );
  }
}

setPlaybackSession();
['pointerdown', 'touchstart', 'click'].forEach((evt) =>
  window.addEventListener(evt, unlockAudio, { capture: true, passive: true })
);

/**
 * Synthesizes a crisp, warm woodblock metronome click at a given AudioContext time.
 */
export function playWoodblock(when, accent = false) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const t = when ?? ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  const baseFreq = accent ? 980 : 780;
  osc.frequency.setValueAtTime(baseFreq, t);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, t + 0.045);

  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.45, t + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.07);

  const clickOsc = ctx.createOscillator();
  const clickGain = ctx.createGain();
  clickOsc.type = 'sine';
  clickOsc.frequency.setValueAtTime(accent ? 2100 : 1750, t);
  clickGain.gain.setValueAtTime(0.2, t);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.014);

  clickOsc.connect(clickGain);
  clickGain.connect(ctx.destination);
  clickOsc.start(t);
  clickOsc.stop(t + 0.018);
}

/**
 * Plays a clean sine/triangle tone with a 20ms attack/release envelope (zero clicks/pops).
 */
export function playTone(freq, durationSec = 1.4, when = null, volume = 0.25) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const t = when ?? ctx.currentTime;
  const fade = 0.02; // 20ms envelope

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t);

  // Subtle warm second harmonic
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq, t);

  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(volume, t + fade);
  gain.gain.setValueAtTime(volume, t + Math.max(fade, durationSec - fade));
  gain.gain.linearRampToValueAtTime(0.0001, t + durationSec);

  gain2.gain.setValueAtTime(0.0001, t);
  gain2.gain.linearRampToValueAtTime(volume * 0.22, t + fade);
  gain2.gain.setValueAtTime(volume * 0.22, t + Math.max(fade, durationSec - fade));
  gain2.gain.linearRampToValueAtTime(0.0001, t + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc2.connect(gain2);
  gain2.connect(ctx.destination);

  osc.start(t);
  osc.stop(t + durationSec + 0.01);
  osc2.start(t);
  osc2.stop(t + durationSec + 0.01);
}

/**
 * Plays an uplifting chime when the player scores 90+ ("LOCKED IN").
 */
export function playLockedInChime() {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const t = ctx.currentTime;
  const notes = [587.33, 880, 1174.66]; // D5 - A5 - D6
  notes.forEach((freq, i) => {
    const start = t + i * 0.06;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.14, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.36);
  });
}

/**
 * Plays a gentle feedback chime after a round submission.
 */
export function playResultTone(score) {
  if (muted) return;
  if (score >= 90) {
    playLockedInChime();
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) return;

  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';

  const freq = score >= 80 ? 660 : score >= 50 ? 520 : 340;
  osc.frequency.setValueAtTime(freq, t);
  if (score >= 80) {
    osc.frequency.setValueAtTime(880, t + 0.07);
  }

  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.12, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.24);
}
