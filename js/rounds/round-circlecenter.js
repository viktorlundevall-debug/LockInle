import { randInt } from '../prng.js';
import { setupCanvas, renderFeedbackBanner, getCanvasPoint } from '../utils.js';
import { playResultTone } from '../audio.js';

const W = 520;
const H = 330;

function scoreCircleCenter(distPx, radius, hardcore) {
  const ratio = distPx / radius;
  const perfect = hardcore ? 0.01 : 0.015;
  const maxRatio = hardcore ? 0.22 : 0.35;
  if (ratio <= perfect) return 100;
  const raw = Math.max(0, 1 - (ratio - perfect) / (maxRatio - perfect));
  return Math.round(100 * Math.pow(raw, 1.3));
}

export function renderCircleCenter(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};

  const radius = randInt(rng, 102, 132);
  const maxOffsetX = Math.max(20, W / 2 - radius - 26);
  const maxOffsetY = Math.max(12, H / 2 - radius - 22);
  const cx = W / 2 + randInt(rng, -maxOffsetX, maxOffsetX);
  const cy = H / 2 + randInt(rng, -maxOffsetY, maxOffsetY);

  let submitted = false;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Circle Center${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">Find the Circle Center</h2>
        <p class="round-instruction">Tap or click inside the circle where you believe its exact geometric center lies.</p>
      </div>

      <div class="canvas-wrap">
        <canvas id="rcc-canvas" class="interactive-canvas"></canvas>
      </div>

      <div id="rcc-hint" style="text-align: center; font-size: 0.84rem; color: var(--text-muted);">
        One tap submits your guess.
      </div>

      <div id="rcc-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const canvas = container.querySelector('#rcc-canvas');
  const { ctx } = setupCanvas(canvas, W, H);
  const hintEl = container.querySelector('#rcc-hint');
  const revealEl = container.querySelector('#rcc-reveal');

  function draw(userPt = null, showTruth = false) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    // Clean large circle with no center dot
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#14141a';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#F5F5F5';
    ctx.stroke();

    if (showTruth && userPt) {
      // Dotted connector
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(userPt.x, userPt.y);
      ctx.lineTo(cx, cy);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#A1A1AA';
      ctx.stroke();
      ctx.restore();

      // True center bullseye (emerald)
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#10B981';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#10B981';
      ctx.fill();

      // User crosshair
      const s = 8;
      ctx.beginPath();
      ctx.moveTo(userPt.x - s, userPt.y);
      ctx.lineTo(userPt.x + s, userPt.y);
      ctx.moveTo(userPt.x, userPt.y - s);
      ctx.lineTo(userPt.x, userPt.y + s);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#F5F5F5';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(userPt.x, userPt.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#F5F5F5';
      ctx.fill();
    }
  }

  draw();

  canvas.addEventListener('pointerdown', (e) => {
    if (submitted) return;
    const pt = getCanvasPoint(canvas, e.clientX, e.clientY, W, H);
    const distFromCenter = Math.hypot(pt.x - cx, pt.y - cy);

    if (distFromCenter > radius) {
      hintEl.textContent = 'Tap inside the circle!';
      hintEl.style.color = 'var(--coral)';
      return;
    }

    submitted = true;
    canvas.style.cursor = 'default';
    const dist = Math.round(distFromCenter);
    const score = scoreCircleCenter(dist, radius, hardcore);
    const metric = dist <= 2 ? 'Dead center!' : `${dist}px off center`;

    draw(pt, true);
    playResultTone(score);

    hintEl.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `Offset from center: <strong>${dist} px</strong> · <span style="color:var(--emerald)">● True Center</span>`)}
      <button id="rcc-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      name: 'Circle Center',
      score,
      metric,
    });

    revealEl.querySelector('#rcc-next').addEventListener('click', onNext);
  });

  return () => {};
}
