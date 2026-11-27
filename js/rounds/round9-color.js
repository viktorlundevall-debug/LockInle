import { randInt } from '../prng.js';
import { renderFeedbackBanner } from '../utils.js';
import { playResultTone } from '../audio.js';

function scoreColor(target, guess, hardcore) {
  // Circular hue difference (0..180), normalized by 180
  let dH = Math.abs(target.h - guess.h);
  if (dH > 180) dH = 360 - dH;
  const normH = dH / 180;
  const normS = Math.abs(target.s - guess.s) / 100;
  const normL = Math.abs(target.l - guess.l) / 100;

  // Perceptual weighting: Hue & Lightness matter most
  const dist = Math.sqrt(normH * normH * 1.4 + normS * normS * 0.6 + normL * normL * 1.2);
  const maxDist = hardcore ? 0.38 : 0.54;
  if (dist <= 0.025) return 100;
  const raw = Math.max(0, 1 - (dist - 0.025) / (maxDist - 0.025));
  return Math.round(100 * Math.pow(raw, 1.2));
}

export function renderRound9(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};
  const previewMs = hardcore ? 1200 : 1800;
  const previewLabel = (previewMs / 1000).toFixed(1);

  const target = {
    h: randInt(rng, 0, 359),
    s: randInt(rng, 35, 85),
    l: randInt(rng, 30, 72),
  };

  // Start guess neutral
  const guess = { h: 180, s: 50, l: 50 };
  let timerId = null;
  let rafId = null;
  let submitted = false;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Color Memory${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">🎨 Match the Color</h2>
        <p class="round-instruction">Study the swatch for ${previewLabel} seconds, then recreate it from memory.</p>
      </div>

      <div class="color-stage-wrap">
        <div id="r9-timer-bar" class="flash-timer-bar" style="transform: scaleX(0);"></div>
        <div id="r9-swatch" class="color-swatch"></div>
        <div id="r9-overlay" class="canvas-overlay">
          <div style="font-size: 0.95rem; color: var(--text-muted); max-width: 260px;">
            Memorize the color in <strong>${previewLabel}s</strong>.
          </div>
          <button id="r9-start" class="btn-primary" style="width: auto; padding: 11px 24px;">
            Show Color (${previewLabel}s)
          </button>
        </div>
      </div>

      <div id="r9-controls" class="controls-stack" style="opacity: 0.45; pointer-events: none;">
        <div class="hsl-row">
          <span class="hsl-lbl">Hue</span>
          <input id="r9-h" class="hue-slider" type="range" min="0" max="359" value="${guess.h}" disabled />
        </div>
        <div class="hsl-row">
          <span class="hsl-lbl">Sat</span>
          <input id="r9-s" type="range" min="0" max="100" value="${guess.s}" disabled />
        </div>
        <div class="hsl-row">
          <span class="hsl-lbl">Light</span>
          <input id="r9-l" type="range" min="10" max="90" value="${guess.l}" disabled />
        </div>
        <button id="r9-submit" class="btn-primary" disabled>Lock Color</button>
      </div>

      <div id="r9-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const swatchEl = container.querySelector('#r9-swatch');
  const timerBar = container.querySelector('#r9-timer-bar');
  const overlay = container.querySelector('#r9-overlay');
  const startBtn = container.querySelector('#r9-start');
  const controls = container.querySelector('#r9-controls');
  const hSlider = container.querySelector('#r9-h');
  const sSlider = container.querySelector('#r9-s');
  const lSlider = container.querySelector('#r9-l');
  const submitBtn = container.querySelector('#r9-submit');
  const revealEl = container.querySelector('#r9-reveal');

  function updatePreview() {
    swatchEl.style.backgroundColor = `hsl(${guess.h}, ${guess.s}%, ${guess.l}%)`;
  }

  hSlider.addEventListener('input', () => {
    guess.h = Number(hSlider.value);
    updatePreview();
  });
  sSlider.addEventListener('input', () => {
    guess.s = Number(sSlider.value);
    updatePreview();
  });
  lSlider.addEventListener('input', () => {
    guess.l = Number(lSlider.value);
    updatePreview();
  });

  startBtn.addEventListener('click', () => {
    overlay.classList.add('hidden');
    swatchEl.style.backgroundColor = `hsl(${target.h}, ${target.s}%, ${target.l}%)`;
    const startTime = performance.now();

    function tick(now) {
      const elapsed = now - startTime;
      const rem = Math.max(0, 1 - elapsed / previewMs);
      timerBar.style.transform = `scaleX(${rem})`;
      if (elapsed < previewMs) {
        rafId = requestAnimationFrame(tick);
      } else {
        timerBar.style.transform = 'scaleX(0)';
        updatePreview();
        controls.style.opacity = '1';
        controls.style.pointerEvents = 'auto';
        hSlider.disabled = false;
        sSlider.disabled = false;
        lSlider.disabled = false;
        submitBtn.disabled = false;
      }
    }
    rafId = requestAnimationFrame(tick);
  });

  submitBtn.addEventListener('click', () => {
    if (submitted) return;
    submitted = true;

    const score = scoreColor(target, guess, hardcore);
    const accuracyPct = score;
    const metric = `${accuracyPct}% match`;

    playResultTone(score);

    // Side-by-side seamless comparison inside swatchEl
    swatchEl.style.backgroundColor = 'transparent';
    swatchEl.innerHTML = `
      <div class="color-split">
        <div class="color-half" style="background-color: hsl(${guess.h}, ${guess.s}%, ${guess.l}%);">
          <span class="color-tag">Yours</span>
        </div>
        <div class="color-half" style="background-color: hsl(${target.h}, ${target.s}%, ${target.l}%);">
          <span class="color-tag">Target</span>
        </div>
      </div>
    `;

    controls.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `Yours: <strong>H${guess.h}° S${guess.s}% L${guess.l}%</strong> · Target: <strong>H${target.h}° S${target.s}% L${target.l}%</strong>`)}
      <button id="r9-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      icon: '🎨',
      name: 'Color Match',
      score,
      metric,
    });

    revealEl.querySelector('#r9-next').addEventListener('click', () => {
      if (timerId) clearTimeout(timerId);
      if (rafId) cancelAnimationFrame(rafId);
      onNext();
    });
  });

  return () => {
    if (timerId) clearTimeout(timerId);
    if (rafId) cancelAnimationFrame(rafId);
  };
}
