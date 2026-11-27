import { randFloat } from '../prng.js';
import { getAudioContext, playTone, playResultTone, isMuted } from '../audio.js';
import { renderFeedbackBanner } from '../utils.js';

const MIN_HZ = 150;
const MAX_HZ = 460;

function sliderToHz(val) {
  // Logarithmic mapping so slider feels musically linear
  const ratio = Number(val) / 1000;
  return MIN_HZ * Math.pow(MAX_HZ / MIN_HZ, ratio);
}

function hzToSlider(hz) {
  return Math.round(1000 * (Math.log(hz / MIN_HZ) / Math.log(MAX_HZ / MIN_HZ)));
}

function scorePitch(absCents, hardcore) {
  const perfect = hardcore ? 5 : 10;
  const maxCents = hardcore ? 140 : 220;
  if (absCents <= perfect) return 100;
  const raw = Math.max(0, 1 - (absCents - perfect) / (maxCents - perfect));
  return Math.round(100 * Math.pow(raw, 1.3));
}

export function renderRound6(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};
  const targetHz = Math.round(randFloat(rng, 165, 440) * 10) / 10;
  const targetDur = hardcore ? 1.0 : 1.4;
  const maxReplays = hardcore ? 1 : 2;
  let replaysLeft = maxReplays;

  // Start user slider away from target
  const initialHz = targetHz > 280 ? 190 : 370;
  let userHz = initialHz;
  let submitted = false;
  let previewOsc = null;
  let previewGain = null;
  let timers = [];

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Pitch Match${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">🎵 Match the Tone</h2>
        <p class="round-instruction">Listen to the target pitch, then tune the slider to match it by ear.</p>
      </div>

      <div class="pitch-stage">
        <button id="r6-hear-target" class="btn-secondary" style="width: auto; padding: 10px 20px;">
          🔊 Play Target Tone
        </button>
        <div id="r6-replay-note" style="font-size: 0.78rem; color: var(--text-muted); font-family: var(--font-mono);">
          Replays left: ${replaysLeft}
        </div>
      </div>

      <div id="r6-controls" class="controls-stack" style="opacity: 0.45; pointer-events: none;">
        <div class="pitch-slider-wrap">
          <span class="pitch-end-lbl">Low</span>
          <input id="r6-slider" type="range" min="0" max="1000" value="${hzToSlider(initialHz)}" disabled />
          <span class="pitch-end-lbl">High</span>
        </div>
        <div class="btn-row">
          <button id="r6-preview" class="btn-secondary" type="button" disabled>Test My Tone</button>
          <button id="r6-submit" class="btn-primary" type="button" disabled>Lock Pitch</button>
        </div>
      </div>

      <div id="r6-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const hearBtn = container.querySelector('#r6-hear-target');
  const replayNote = container.querySelector('#r6-replay-note');
  const controls = container.querySelector('#r6-controls');
  const slider = container.querySelector('#r6-slider');
  const previewBtn = container.querySelector('#r6-preview');
  const submitBtn = container.querySelector('#r6-submit');
  const revealEl = container.querySelector('#r6-reveal');

  let hasHeardOnce = false;

  function stopLiveOsc() {
    if (previewOsc && previewGain) {
      const ctx = getAudioContext();
      if (ctx) {
        const t = ctx.currentTime;
        previewGain.gain.cancelScheduledValues(t);
        previewGain.gain.setValueAtTime(previewGain.gain.value, t);
        previewGain.gain.linearRampToValueAtTime(0.0001, t + 0.025);
        previewOsc.stop(t + 0.03);
      }
      previewOsc = null;
      previewGain = null;
    }
  }

  function startLiveOsc(freq) {
    if (isMuted()) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    if (!previewOsc) {
      previewOsc = ctx.createOscillator();
      previewGain = ctx.createGain();
      previewOsc.type = 'sine';
      previewOsc.frequency.setValueAtTime(freq, ctx.currentTime);
      previewGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      previewGain.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.02);
      previewOsc.connect(previewGain);
      previewGain.connect(ctx.destination);
      previewOsc.start();
    } else {
      previewOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.015);
    }
  }

  hearBtn.addEventListener('click', () => {
    if (submitted) return;
    if (hasHeardOnce && replaysLeft <= 0) return;

    if (!hasHeardOnce) {
      hasHeardOnce = true;
      controls.style.opacity = '1';
      controls.style.pointerEvents = 'auto';
      slider.disabled = false;
      previewBtn.disabled = false;
      submitBtn.disabled = false;
      hearBtn.textContent = '🔊 Hear Target Again';
    } else {
      replaysLeft--;
    }

    replayNote.textContent = `Replays left: ${replaysLeft}`;
    if (replaysLeft <= 0) {
      hearBtn.disabled = true;
    }

    playTone(targetHz, targetDur);
  });

  slider.addEventListener('pointerdown', () => {
    if (submitted) return;
    startLiveOsc(userHz);
  });

  slider.addEventListener('input', () => {
    userHz = sliderToHz(slider.value);
    if (previewOsc) {
      const ctx = getAudioContext();
      if (ctx) previewOsc.frequency.setTargetAtTime(userHz, ctx.currentTime, 0.015);
    }
  });

  window.addEventListener('pointerup', stopLiveOsc);

  previewBtn.addEventListener('click', () => {
    if (submitted) return;
    playTone(userHz, 0.55);
  });

  submitBtn.addEventListener('click', () => {
    if (submitted) return;
    submitted = true;
    stopLiveOsc();
    window.removeEventListener('pointerup', stopLiveOsc);
    hearBtn.disabled = true;

    const centsDiff = Math.round(1200 * Math.log2(userHz / targetHz));
    const absCents = Math.abs(centsDiff);
    const score = scorePitch(absCents, hardcore);
    const dir = centsDiff === 0 ? 'Exact pitch!' : centsDiff > 0 ? `${absCents}¢ sharp` : `${absCents}¢ flat`;

    // Play target then user tone for comparison
    const ctx = getAudioContext();
    if (ctx && !isMuted()) {
      const now = ctx.currentTime;
      playTone(targetHz, 0.65, now);
      playTone(userHz, 0.65, now + 0.72);
    }
    const chimeTid = setTimeout(() => playResultTone(score), 1450);
    timers.push(chimeTid);

    controls.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      <div class="pitch-compare">
        <div class="pitch-box">
          <span class="pitch-box-lbl">Your Pitch</span>
          <strong>${userHz.toFixed(1)} Hz</strong>
        </div>
        <div class="pitch-box target">
          <span class="pitch-box-lbl">Target Pitch</span>
          <strong>${targetHz.toFixed(1)} Hz</strong>
        </div>
      </div>
      ${renderFeedbackBanner(score, `<strong>${dir}</strong>`)}
      <button id="r6-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      icon: '🎵',
      name: 'Pitch Match',
      score,
      metric: dir,
    });

    revealEl.querySelector('#r6-next').addEventListener('click', () => {
      timers.forEach(clearTimeout);
      onNext();
    });
  });

  return () => {
    stopLiveOsc();
    window.removeEventListener('pointerup', stopLiveOsc);
    timers.forEach(clearTimeout);
  };
}
