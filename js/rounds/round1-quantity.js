import { randInt, randFloat } from '../prng.js';
import { setupCanvas, renderFeedbackBanner } from '../utils.js';
import { playResultTone } from '../audio.js';

const W = 520;
const H = 310;

function generateDots(rng, count) {
  const dots = [];
  const margin = 16;
  const maxAttempts = count * 120;
  let attempts = 0;

  while (dots.length < count && attempts < maxAttempts) {
    attempts++;
    const r = randFloat(rng, 4.2, 8.2);
    const x = randFloat(rng, margin + r, W - margin - r);
    const y = randFloat(rng, margin + r, H - margin - r);

    let overlaps = false;
    for (let i = 0; i < dots.length; i++) {
      const dx = x - dots[i].x;
      const dy = y - dots[i].y;
      const minDist = r + dots[i].r + 3.5;
      if (dx * dx + dy * dy < minDist * minDist) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) {
      dots.push({ x, y, r });
    }
  }
  return dots;
}

function scoreQuantity(guess, actual, hardcore) {
  const pctError = Math.abs(guess - actual) / actual;
  if (pctError === 0) return 100;
  const maxErr = hardcore ? 0.32 : 0.45;
  const raw = Math.max(0, 1 - pctError / maxErr);
  return Math.round(100 * Math.pow(raw, 1.25));
}

export function renderRound1(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};
  const flashMs = hardcore ? 1200 : 1800;
  const flashLabel = (flashMs / 1000).toFixed(1);

  const targetCount = randInt(rng, 35, 140);
  const dots = generateDots(rng, targetCount);
  const actualCount = dots.length;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Quantity${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">Estimate the Dots</h2>
        <p class="round-instruction">Watch carefully—the dots will appear for ${flashLabel} seconds, then vanish.</p>
      </div>

      <div class="canvas-wrap">
        <div id="r1-timer-bar" class="flash-timer-bar" style="transform: scaleX(0);"></div>
        <canvas id="r1-canvas" class="interactive-canvas"></canvas>
        <div id="r1-overlay" class="canvas-overlay">
          <div style="font-size: 0.95rem; color: var(--text-muted); max-width: 280px;">
            Focus on the box. When you're ready, flash the dots for <strong>${flashLabel} seconds</strong>.
          </div>
          <button id="r1-start" class="btn-primary" style="width: auto; padding: 11px 24px;">
            Flash Dots (${flashLabel}s)
          </button>
        </div>
      </div>

      <div id="r1-controls" class="controls-stack" style="opacity: 0.45; pointer-events: none;">
        <div class="number-readout-row">
          <input id="r1-num" class="number-input" type="number" min="10" max="180" value="75" disabled />
        </div>
        <div class="slider-row">
          <button id="r1-minus" class="stepper-btn" type="button" aria-label="Decrease" disabled>−</button>
          <input id="r1-slider" type="range" min="10" max="180" value="75" disabled />
          <button id="r1-plus" class="stepper-btn" type="button" aria-label="Increase" disabled>+</button>
        </div>
        <button id="r1-submit" class="btn-primary" disabled>Lock Estimate</button>
      </div>

      <div id="r1-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const canvas = container.querySelector('#r1-canvas');
  const { ctx } = setupCanvas(canvas, W, H);
  const overlay = container.querySelector('#r1-overlay');
  const timerBar = container.querySelector('#r1-timer-bar');
  const startBtn = container.querySelector('#r1-start');
  const controls = container.querySelector('#r1-controls');
  const numInput = container.querySelector('#r1-num');
  const slider = container.querySelector('#r1-slider');
  const minusBtn = container.querySelector('#r1-minus');
  const plusBtn = container.querySelector('#r1-plus');
  const submitBtn = container.querySelector('#r1-submit');
  const revealEl = container.querySelector('#r1-reveal');

  let rafId = null;

  function drawDots(visibleCount = dots.length) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < visibleCount; i++) {
      const d = dots[i];
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = '#F5F5F5';
      ctx.fill();
    }
  }

  function syncValue(val) {
    const clamped = Math.max(10, Math.min(180, Math.round(Number(val) || 10)));
    numInput.value = clamped;
    slider.value = clamped;
  }

  slider.addEventListener('input', () => syncValue(slider.value));
  numInput.addEventListener('change', () => syncValue(numInput.value));
  minusBtn.addEventListener('click', () => syncValue(Number(slider.value) - 1));
  plusBtn.addEventListener('click', () => syncValue(Number(slider.value) + 1));

  startBtn.addEventListener('click', () => {
    overlay.classList.add('hidden');
    drawDots(dots.length);
    const startTime = performance.now();

    function tick(now) {
      const elapsed = now - startTime;
      const remaining = Math.max(0, 1 - elapsed / flashMs);
      timerBar.style.transform = `scaleX(${remaining})`;
      if (elapsed < flashMs) {
        rafId = requestAnimationFrame(tick);
      } else {
        timerBar.style.transform = 'scaleX(0)';
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, W, H);

        controls.style.opacity = '1';
        controls.style.pointerEvents = 'auto';
        numInput.disabled = false;
        slider.disabled = false;
        minusBtn.disabled = false;
        plusBtn.disabled = false;
        submitBtn.disabled = false;
        numInput.focus();
      }
    }
    rafId = requestAnimationFrame(tick);
  });

  submitBtn.addEventListener('click', () => {
    const guess = Number(numInput.value);
    const score = scoreQuantity(guess, actualCount, hardcore);
    const diff = Math.abs(guess - actualCount);
    const metric = diff === 0 ? 'Exact match!' : `Off by ${diff} (${guess} vs ${actualCount})`;

    controls.style.display = 'none';
    revealEl.style.display = 'flex';
    playResultTone(score);

    const animStart = performance.now();
    const animDur = 500;
    function revealTick(now) {
      const p = Math.min(1, (now - animStart) / animDur);
      const count = Math.round(p * dots.length);
      drawDots(count);

      ctx.fillStyle = 'rgba(245, 245, 245, 0.92)';
      ctx.beginPath();
      ctx.roundRect(W - 92, 12, 80, 32, 8);
      ctx.fill();
      ctx.fillStyle = '#000000';
      ctx.font = '700 15px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${count}`, W - 52, 28);

      if (p < 1) {
        requestAnimationFrame(revealTick);
      }
    }
    requestAnimationFrame(revealTick);

    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `Guessed <strong>${guess}</strong> · Actual <strong>${actualCount}</strong>`)}
      <button id="r1-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      icon: '🔢',
      name: 'Quantity',
      score,
      metric,
    });

    revealEl.querySelector('#r1-next').addEventListener('click', () => {
      if (rafId) cancelAnimationFrame(rafId);
      onNext();
    });
  });

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
  };
}
