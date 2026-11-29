import { randInt } from '../prng.js';
import { setupCanvas, renderFeedbackBanner, getCanvasPoint } from '../utils.js';
import { playResultTone } from '../audio.js';

const W = 520;
const H = 310;
const ORIGIN = { x: W / 2, y: H - 58 };
const RAY_LEN = 195;

function scoreAngle(diffDeg, hardcore) {
  const perfect = hardcore ? 0.3 : 0.5;
  const span = hardcore ? 16 : 24.5;
  if (diffDeg <= perfect) return 100;
  const raw = Math.max(0, 1 - (diffDeg - perfect) / span);
  return Math.round(100 * Math.pow(raw, 1.3));
}

export function renderRound3(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 2, totalRounds = 5, hardcore = false } = options || {};
  const targetDeg = randInt(rng, 15, 165);
  let userDeg = 90;
  let dragging = false;
  let submitted = false;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Angle${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">Construct a ${targetDeg}° Angle</h2>
        <p class="round-instruction">Drag the ray to match the target angle. No protractor numbers allowed.</p>
      </div>

      <div class="canvas-wrap">
        <canvas id="r3-canvas" class="interactive-canvas"></canvas>
      </div>

      <div id="r3-controls" class="controls-stack">
        <button id="r3-submit" class="btn-primary">Lock Angle</button>
      </div>

      <div id="r3-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const canvas = container.querySelector('#r3-canvas');
  const { ctx } = setupCanvas(canvas, W, H);
  const controls = container.querySelector('#r3-controls');
  const submitBtn = container.querySelector('#r3-submit');
  const revealEl = container.querySelector('#r3-reveal');

  function draw(showTruth = false) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    const userRad = (userDeg * Math.PI) / 180;
    const targetRad = (targetDeg * Math.PI) / 180;

    ctx.beginPath();
    ctx.moveTo(ORIGIN.x - RAY_LEN, ORIGIN.y);
    ctx.lineTo(ORIGIN.x + RAY_LEN, ORIGIN.y);
    ctx.strokeStyle = '#262626';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ORIGIN.x, ORIGIN.y);
    ctx.arc(ORIGIN.x, ORIGIN.y, 74, 0, -userRad, true);
    ctx.closePath();
    ctx.fillStyle = 'rgba(245, 245, 245, 0.1)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ORIGIN.x, ORIGIN.y, 74, 0, -userRad, true);
    ctx.strokeStyle = '#F5F5F5';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (showTruth) {
      ctx.beginPath();
      ctx.arc(ORIGIN.x, ORIGIN.y, 96, 0, -targetRad, true);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 3;
      ctx.stroke();

      const tx = ORIGIN.x + Math.cos(targetRad) * RAY_LEN;
      const ty = ORIGIN.y - Math.sin(targetRad) * RAY_LEN;
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(ORIGIN.x, ORIGIN.y);
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.moveTo(ORIGIN.x, ORIGIN.y);
    ctx.lineTo(ORIGIN.x + RAY_LEN, ORIGIN.y);
    ctx.strokeStyle = '#F5F5F5';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();

    const ux = ORIGIN.x + Math.cos(userRad) * RAY_LEN;
    const uy = ORIGIN.y - Math.sin(userRad) * RAY_LEN;
    ctx.beginPath();
    ctx.moveTo(ORIGIN.x, ORIGIN.y);
    ctx.lineTo(ux, uy);
    ctx.strokeStyle = '#F5F5F5';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();

    if (!showTruth) {
      ctx.beginPath();
      ctx.arc(ux, uy, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#111111';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#F5F5F5';
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(ORIGIN.x, ORIGIN.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#F5F5F5';
    ctx.fill();
  }

  function updateAngleFromPointer(e) {
    const pt = getCanvasPoint(canvas, e.clientX, e.clientY, W, H);
    const dx = pt.x - ORIGIN.x;
    const dy = ORIGIN.y - pt.y;
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (deg < -90) deg = 180;
    else if (deg < 0) deg = 2;
    deg = Math.max(2, Math.min(178, deg));
    userDeg = deg;
    draw(false);
  }

  draw(false);

  canvas.addEventListener('pointerdown', (e) => {
    if (submitted) return;
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    updateAngleFromPointer(e);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || submitted) return;
    updateAngleFromPointer(e);
  });

  canvas.addEventListener('pointerup', () => {
    dragging = false;
  });

  submitBtn.addEventListener('click', () => {
    if (submitted) return;
    submitted = true;
    canvas.style.cursor = 'default';

    const roundedUser = Math.round(userDeg * 10) / 10;
    const diff = Math.round(Math.abs(userDeg - targetDeg) * 10) / 10;
    const score = scoreAngle(diff, hardcore);
    const metric = diff === 0 ? 'Exact angle!' : `Off by ${diff}°`;

    draw(true);
    playResultTone(score);

    controls.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `Yours: <strong>${roundedUser}°</strong> · <span style="color:var(--emerald)">Target: <strong>${targetDeg}°</strong></span> · Off by ${diff}°`)}
      <button id="r3-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      icon: '📐',
      name: 'Angle',
      score,
      metric,
    });

    revealEl.querySelector('#r3-next').addEventListener('click', onNext);
  });

  return () => {};
}
