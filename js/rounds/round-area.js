import { randInt, randFloat, shuffleWithRng } from '../prng.js';
import { setupCanvas, renderFeedbackBanner, getCanvasPoint } from '../utils.js';
import { playResultTone } from '../audio.js';

const W = 520;
const H = 300;
const LEFT_CENTER = { x: 140, y: 150 };
const RIGHT_CENTER = { x: 380, y: 150 };

const SHAPE_TYPES = [
  { id: 'rectangle', label: 'rectangle' },
  { id: 'oval', label: 'oval' },
  { id: 'triangle', label: 'triangle' },
  { id: 'circle', label: 'circle' },
];

function computeShapeArea(type, s) {
  switch (type) {
    case 'circle':
    case 'oval':
      return Math.PI * s * s;
    case 'triangle':
      return 0.5 * s * s;
    case 'rectangle':
    default:
      return s * s;
  }
}

function sizeForArea(type, area) {
  switch (type) {
    case 'circle':
    case 'oval':
      return Math.sqrt(area / Math.PI);
    case 'triangle':
      return Math.sqrt(area * 2);
    case 'rectangle':
    default:
      return Math.sqrt(area);
  }
}

function drawShape(ctx, type, center, s, aspectSqrt, fill, stroke, dashed = false) {
  ctx.save();
  if (dashed) ctx.setLineDash([6, 5]);
  ctx.beginPath();

  if (type === 'circle') {
    ctx.arc(center.x, center.y, s, 0, Math.PI * 2);
  } else if (type === 'oval') {
    const rx = s * aspectSqrt;
    const ry = s / aspectSqrt;
    ctx.ellipse(center.x, center.y, rx, ry, 0, 0, Math.PI * 2);
  } else if (type === 'rectangle') {
    const w = s * aspectSqrt;
    const h = s / aspectSqrt;
    ctx.rect(center.x - w / 2, center.y - h / 2, w, h);
  } else if (type === 'triangle') {
    const b = s * aspectSqrt;
    const h = s / aspectSqrt;
    ctx.moveTo(center.x, center.y - h / 2);
    ctx.lineTo(center.x + b / 2, center.y + h / 2);
    ctx.lineTo(center.x - b / 2, center.y + h / 2);
    ctx.closePath();
  }

  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.restore();
}

function scoreArea(pctDiff, hardcore) {
  const perfect = hardcore ? 0.8 : 1.5;
  const maxErr = hardcore ? 28 : 45;
  if (pctDiff <= perfect) return 100;
  const raw = Math.max(0, 1 - (pctDiff - perfect) / (maxErr - perfect));
  return Math.round(100 * Math.pow(raw, 1.25));
}

export function renderArea(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};

  // Pick two distinct random shape types
  const [leftShape, rightShape] = shuffleWithRng(SHAPE_TYPES, rng).slice(0, 2);

  // Randomize aspect ratios (ignored for circle)
  const leftAspectSqrt = Math.sqrt(randFloat(rng, 0.58, 1.72));
  const rightAspectSqrt = Math.sqrt(randFloat(rng, 0.58, 1.72));

  // Target area in [4200, 11800] px^2 so both shapes fit comfortably in their halves
  const targetArea = randInt(rng, 4200, 11800);
  const leftSize = sizeForArea(leftShape.id, targetArea);
  const trueRightSize = sizeForArea(rightShape.id, targetArea);

  const minS = Math.max(20, Math.round(trueRightSize * 0.42));
  const maxS = Math.round(trueRightSize * 1.58);
  const startFactor = rng() < 0.5 ? 0.62 : 1.36;
  let rightSize = Math.max(minS, Math.min(maxS, trueRightSize * startFactor));

  let dragging = false;
  let submitted = false;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Equal Area${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">Match the Surface Area</h2>
        <p class="round-instruction">Resize the ${rightShape.label} on the right until its area equals the ${leftShape.label} on the left.</p>
      </div>

      <div class="canvas-wrap">
        <canvas id="ra-canvas" class="interactive-canvas" style="cursor: ew-resize;"></canvas>
      </div>

      <div id="ra-controls" class="controls-stack">
        <div class="slider-row">
          <input id="ra-slider" type="range" min="${minS}" max="${maxS}" step="0.5" value="${rightSize.toFixed(1)}" />
        </div>
        <button id="ra-submit" class="btn-primary">Lock Area</button>
      </div>

      <div id="ra-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const canvas = container.querySelector('#ra-canvas');
  const { ctx } = setupCanvas(canvas, W, H);
  const controls = container.querySelector('#ra-controls');
  const slider = container.querySelector('#ra-slider');
  const submitBtn = container.querySelector('#ra-submit');
  const revealEl = container.querySelector('#ra-reveal');

  function draw(showTruth = false) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    // Subtle divider
    ctx.beginPath();
    ctx.moveTo(W / 2, 24);
    ctx.lineTo(W / 2, H - 24);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Left reference shape
    drawShape(ctx, leftShape.id, LEFT_CENTER, leftSize, leftAspectSqrt, 'rgba(255, 255, 255, 0.1)', '#A1A1AA');

    // Right user shape
    drawShape(ctx, rightShape.id, RIGHT_CENTER, rightSize, rightAspectSqrt, 'rgba(255, 255, 255, 0.16)', '#FFFFFF');

    if (showTruth) {
      drawShape(ctx, rightShape.id, RIGHT_CENTER, trueRightSize, rightAspectSqrt, null, '#10B981', true);
    }
  }

  function updateFromPointer(e) {
    const pt = getCanvasPoint(canvas, e.clientX, e.clientY, W, H);
    const dx = Math.abs(pt.x - RIGHT_CENTER.x);
    const dy = Math.abs(pt.y - RIGHT_CENTER.y);
    let nextS;
    if (rightShape.id === 'circle') {
      nextS = Math.hypot(dx, dy);
    } else if (rightShape.id === 'oval') {
      nextS = Math.max(dx / rightAspectSqrt, dy * rightAspectSqrt);
    } else {
      nextS = Math.max((dx * 2) / rightAspectSqrt, dy * 2 * rightAspectSqrt);
    }
    rightSize = Math.max(minS, Math.min(maxS, nextS));
    slider.value = rightSize.toFixed(1);
    draw(false);
  }

  draw(false);

  slider.addEventListener('input', () => {
    if (submitted) return;
    rightSize = Number(slider.value);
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

    const userArea = computeShapeArea(rightShape.id, rightSize);
    const pctDiff = Math.round((Math.abs(userArea - targetArea) / targetArea) * 1000) / 10;
    const score = scoreArea(pctDiff, hardcore);
    const metric = pctDiff === 0 ? 'Exact area!' : `Off by ${pctDiff}%`;

    draw(true);
    playResultTone(score);

    controls.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `Yours: <strong>${Math.round(userArea).toLocaleString()} px²</strong> · <span style="color:var(--emerald)">Target: <strong>${Math.round(targetArea).toLocaleString()} px²</strong></span> · Off by ${pctDiff}%`)}
      <button id="ra-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      name: 'Equal Area',
      score,
      metric,
    });

    revealEl.querySelector('#ra-next').addEventListener('click', onNext);
  });

  return () => {};
}
