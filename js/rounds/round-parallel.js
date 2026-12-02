import { randInt, randFloat } from '../prng.js';
import { setupCanvas, renderFeedbackBanner, getCanvasPoint } from '../utils.js';
import { playResultTone } from '../audio.js';

const W = 520;
const H = 310;
const REF_CENTER = { x: 145, y: 155 };
const USER_CENTER = { x: 375, y: 155 };
const LINE_HALF = 76;

function minLineAngleDiff(degA, degB) {
  let d = Math.abs(degA - degB) % 180;
  if (d > 90) d = 180 - d;
  return d;
}

function scoreParallel(diffDeg, hardcore) {
  const perfect = hardcore ? 0.25 : 0.4;
  const maxErr = hardcore ? 11 : 18;
  if (diffDeg <= perfect) return 100;
  const raw = Math.max(0, 1 - (diffDeg - perfect) / (maxErr - perfect));
  return Math.round(100 * Math.pow(raw, 1.3));
}

export function renderParallel(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};

  // Reference angle in [-72, -12] or [12, 72] so it's never trivially horizontal/vertical
  const sign = rng() < 0.5 ? 1 : -1;
  const refDeg = sign * randInt(rng, 14, 72);

  // Start user line noticeably off
  const offset = (rng() < 0.5 ? 1 : -1) * randFloat(rng, 22, 48);
  let userDeg = refDeg + offset;
  if (userDeg > 89) userDeg -= 180;
  if (userDeg < -89) userDeg += 180;

  let dragging = false;
  let submitted = false;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Parallel Line${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">Match the Parallel Angle</h2>
        <p class="round-instruction">Rotate the right line by dragging on the canvas or using the slider until it is parallel to the left line.</p>
      </div>

      <div class="canvas-wrap">
        <canvas id="rp-canvas" class="interactive-canvas"></canvas>
      </div>

      <div id="rp-controls" class="controls-stack">
        <div class="slider-row">
          <input id="rp-slider" type="range" min="-90" max="90" step="0.2" value="${userDeg.toFixed(1)}" />
        </div>
        <button id="rp-submit" class="btn-primary">Lock Line</button>
      </div>

      <div id="rp-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const canvas = container.querySelector('#rp-canvas');
  const { ctx } = setupCanvas(canvas, W, H);
  const controls = container.querySelector('#rp-controls');
  const slider = container.querySelector('#rp-slider');
  const submitBtn = container.querySelector('#rp-submit');
  const revealEl = container.querySelector('#rp-reveal');

  function drawLineAt(center, deg, color, width = 3.5, dashed = false) {
    const rad = (deg * Math.PI) / 180;
    const dx = Math.cos(rad) * LINE_HALF;
    const dy = Math.sin(rad) * LINE_HALF;

    ctx.save();
    if (dashed) ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(center.x - dx, center.y - dy);
    ctx.lineTo(center.x + dx, center.y + dy);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  function draw(showTruth = false) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    // Subtle divider
    ctx.beginPath();
    ctx.moveTo(W / 2, 28);
    ctx.lineTo(W / 2, H - 28);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Fixed reference line
    drawLineAt(REF_CENTER, refDeg, '#A1A1AA', 3.5, false);

    if (showTruth) {
      // Ideal parallel overlay on user's side
      drawLineAt(USER_CENTER, refDeg, '#10B981', 2.5, true);
    }

    // Rotatable user line
    drawLineAt(USER_CENTER, userDeg, '#FFFFFF', 3.5, false);

    // Pivot dot
    ctx.beginPath();
    ctx.arc(USER_CENTER.x, USER_CENTER.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Drag handles at ends when interactive
    if (!showTruth) {
      const rad = (userDeg * Math.PI) / 180;
      const hx = USER_CENTER.x + Math.cos(rad) * LINE_HALF;
      const hy = USER_CENTER.y + Math.sin(rad) * LINE_HALF;
      ctx.beginPath();
      ctx.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#121216';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
    }
  }

  function updateFromPointer(e) {
    const pt = getCanvasPoint(canvas, e.clientX, e.clientY, W, H);
    const dx = pt.x - USER_CENTER.x;
    const dy = pt.y - USER_CENTER.y;
    if (Math.hypot(dx, dy) < 8) return;
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    // Normalize to [-90, 90]
    if (deg > 90) deg -= 180;
    if (deg < -90) deg += 180;
    userDeg = deg;
    slider.value = userDeg.toFixed(1);
    draw(false);
  }

  draw(false);

  slider.addEventListener('input', () => {
    if (submitted) return;
    userDeg = Number(slider.value);
    draw(false);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (submitted) return;
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    updateFromPointer(e);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || submitted) return;
    updateFromPointer(e);
  });

  canvas.addEventListener('pointerup', () => {
    dragging = false;
  });

  submitBtn.addEventListener('click', () => {
    if (submitted) return;
    submitted = true;
    canvas.style.cursor = 'default';

    const diff = Math.round(minLineAngleDiff(userDeg, refDeg) * 10) / 10;
    const score = scoreParallel(diff, hardcore);
    const metric = diff === 0 ? 'Perfectly parallel!' : `Off by ${diff}°`;

    draw(true);
    playResultTone(score);

    controls.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `Angular error: <strong>${diff}°</strong> · <span style="color:var(--emerald)">Dashed = True Parallel</span>`)}
      <button id="rp-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      name: 'Parallel Line',
      score,
      metric,
    });

    revealEl.querySelector('#rp-next').addEventListener('click', onNext);
  });

  return () => {};
}
