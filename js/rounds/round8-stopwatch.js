import { randInt } from '../prng.js';
import { renderFeedbackBanner } from '../utils.js';
import { playResultTone } from '../audio.js';

function scoreStopwatch(absErrorMs, hardcore) {
  const perfect = hardcore ? 25 : 40;
  const maxErr = hardcore ? 900 : 1400;
  if (absErrorMs <= perfect) return 100;
  const raw = Math.max(0, 1 - (absErrorMs - perfect) / (maxErr - perfect));
  return Math.round(100 * Math.pow(raw, 1.3));
}

export function renderRound8(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};
  const targetTenths = randInt(rng, 40, 75);
  const targetSec = targetTenths / 10;
  const targetMs = targetSec * 1000;
  const visibleMs = hardcore ? 1000 : 1500;
  const visibleLabel = (visibleMs / 1000).toFixed(1);

  let state = 'ready'; // 'ready' | 'running' | 'done'
  let startPerf = 0;
  let rafId = null;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Time Perception${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">⏱️ Lock In ${targetSec.toFixed(1)} Seconds</h2>
        <p class="round-instruction">The clock is visible for the first ${visibleLabel}s, then goes dark. Stop it at ${targetSec.toFixed(1)}s.</p>
      </div>

      <div class="stopwatch-stage">
        <div id="r8-readout" class="stopwatch-readout">0.00<span class="stopwatch-unit">s</span></div>
        <div id="r8-bar-wrap" class="stopwatch-bar-wrap">
          <div id="r8-bar" class="stopwatch-bar"></div>
        </div>
        <div id="r8-sub" class="stopwatch-sub">Press Start to begin counting</div>
      </div>

      <div id="r8-controls" class="controls-stack">
        <button id="r8-btn" class="btn-primary">Start Stopwatch</button>
      </div>

      <div id="r8-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const readoutEl = container.querySelector('#r8-readout');
  const barWrap = container.querySelector('#r8-bar-wrap');
  const barEl = container.querySelector('#r8-bar');
  const subEl = container.querySelector('#r8-sub');
  const controls = container.querySelector('#r8-controls');
  const btn = container.querySelector('#r8-btn');
  const revealEl = container.querySelector('#r8-reveal');

  function tick(now) {
    if (state !== 'running') return;
    const elapsed = now - startPerf;
    if (elapsed < visibleMs) {
      readoutEl.innerHTML = `${(elapsed / 1000).toFixed(2)}<span class="stopwatch-unit">s</span>`;
      const p = Math.max(0, 1 - elapsed / visibleMs);
      barEl.style.transform = `scaleX(${p})`;
    } else {
      readoutEl.innerHTML = `•••<span class="stopwatch-unit"></span>`;
      barWrap.style.opacity = '0';
      subEl.textContent = 'Clock hidden — count internally and press Stop!';
    }
    rafId = requestAnimationFrame(tick);
  }

  function startClock() {
    state = 'running';
    startPerf = performance.now();
    btn.textContent = 'Stop Stopwatch (or Space)';
    subEl.textContent = 'Counting…';
    rafId = requestAnimationFrame(tick);
  }

  function stopClock() {
    if (state !== 'running') return;
    state = 'done';
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);

    const elapsedMs = performance.now() - startPerf;
    const elapsedSec = elapsedMs / 1000;
    const diffMs = Math.round(elapsedMs - targetMs);
    const absErr = Math.abs(diffMs);
    const score = scoreStopwatch(absErr, hardcore);
    const timingLabel =
      absErr <= 15
        ? 'Exact!'
        : diffMs < 0
        ? `${absErr}ms early`
        : `${absErr}ms late`;

    readoutEl.innerHTML = `${elapsedSec.toFixed(2)}<span class="stopwatch-unit">s</span>`;
    subEl.textContent = `Target was ${targetSec.toFixed(1)}s`;
    playResultTone(score);

    controls.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `Stopped at <strong>${elapsedSec.toFixed(2)}s</strong> · <strong>${timingLabel}</strong>`)}
      <button id="r8-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      icon: '⏱️',
      name: 'Stopwatch',
      score,
      metric: timingLabel,
    });

    revealEl.querySelector('#r8-next').addEventListener('click', onNext);
  }

  function onKeyDown(e) {
    if (e.code === 'Space' && state === 'running') {
      e.preventDefault();
      stopClock();
    }
  }

  btn.addEventListener('click', () => {
    if (state === 'ready') {
      startClock();
      window.addEventListener('keydown', onKeyDown);
    } else if (state === 'running') {
      stopClock();
    }
  });

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
  };
}
