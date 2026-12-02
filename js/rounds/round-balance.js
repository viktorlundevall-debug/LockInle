import { randInt } from '../prng.js';
import { setupCanvas, renderFeedbackBanner, getCanvasPoint } from '../utils.js';
import { playResultTone } from '../audio.js';

const W = 520;
const H = 280;
const BEAM_LEFT = 55;
const BEAM_RIGHT = 465;
const BEAM_LEN = BEAM_RIGHT - BEAM_LEFT;
const BEAM_Y = 160;

function generateWeights(rng) {
  const count = randInt(rng, 3, 5);
  const weights = [];
  const step = BEAM_LEN / count;
  for (let i = 0; i < count; i++) {
    const minX = BEAM_LEFT + i * step + 22;
    const maxX = BEAM_LEFT + (i + 1) * step - 22;
    const x = randInt(rng, Math.round(minX), Math.round(maxX));
    const mass = randInt(rng, 1, 6);
    weights.push({ x, mass });
  }
  return weights;
}

function computeCenterOfMass(weights) {
  let num = 0;
  let den = 0;
  for (const w of weights) {
    num += w.mass * w.x;
    den += w.mass;
  }
  return num / (den || 1);
}

function scoreBalance(diffPx, hardcore) {
  const ratio = diffPx / BEAM_LEN;
  const perfect = hardcore ? 0.002 : 0.003;
  const maxRatio = hardcore ? 0.07 : 0.11;
  if (ratio <= perfect) return 100;
  const raw = Math.max(0, 1 - (ratio - perfect) / (maxRatio - perfect));
  return Math.round(100 * Math.pow(raw, hardcore ? 1.6 : 1.5));
}

export function renderBalance(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};

  const weights = generateWeights(rng);
  const cmX = computeCenterOfMass(weights);
  let userX = W / 2;
  let dragging = false;
  let submitted = false;
  let animRaf = null;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Balance Point${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">Find the Balance Point</h2>
        <p class="round-instruction">Slide the fulcrum wedge under the beam where the weighted bar will balance level.</p>
      </div>

      <div class="canvas-wrap">
        <canvas id="rb-canvas" class="interactive-canvas" style="cursor: ew-resize;"></canvas>
      </div>

      <div id="rb-controls" class="controls-stack">
        <div class="slider-row">
          <input id="rb-slider" type="range" min="${BEAM_LEFT + 12}" max="${BEAM_RIGHT - 12}" step="0.5" value="${userX}" />
        </div>
        <button id="rb-submit" class="btn-primary">Lock Balance</button>
      </div>

      <div id="rb-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const canvas = container.querySelector('#rb-canvas');
  const { ctx } = setupCanvas(canvas, W, H);
  const controls = container.querySelector('#rb-controls');
  const slider = container.querySelector('#rb-slider');
  const submitBtn = container.querySelector('#rb-submit');
  const revealEl = container.querySelector('#rb-reveal');

  function draw(tiltRad = 0, showTruth = false) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    // Ground line
    ctx.beginPath();
    ctx.moveTo(30, BEAM_Y + 40);
    ctx.lineTo(W - 30, BEAM_Y + 40);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Fulcrum wedge at userX
    const wedgeTopY = BEAM_Y + 6;
    const wedgeBotY = BEAM_Y + 40;
    ctx.beginPath();
    ctx.moveTo(userX, wedgeTopY);
    ctx.lineTo(userX - 14, wedgeBotY);
    ctx.lineTo(userX + 14, wedgeBotY);
    ctx.closePath();
    ctx.fillStyle = showTruth && Math.abs(userX - cmX) <= 4 ? '#10B981' : '#FFFFFF';
    ctx.fill();

    // Rotated beam + weights around pivot (userX, BEAM_Y)
    ctx.save();
    ctx.translate(userX, BEAM_Y);
    ctx.rotate(tiltRad);

    // Beam bar
    const relLeft = BEAM_LEFT - userX;
    ctx.fillStyle = '#262630';
    ctx.strokeStyle = '#F5F5F5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(relLeft, -6, BEAM_LEN, 12, 4);
    ctx.fill();
    ctx.stroke();

    // Weights sitting on beam (area proportional to mass, no number labels)
    for (const w of weights) {
      const rx = w.x - userX;
      const side = Math.round(20 * Math.sqrt(w.mass));
      const bw = side;
      const bh = side;
      ctx.fillStyle = '#18181f';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(rx - bw / 2, -6 - bh, bw, bh, 4);
      ctx.fill();
      ctx.stroke();
    }

    if (showTruth) {
      const relCm = cmX - userX;
      ctx.beginPath();
      ctx.moveTo(relCm, -16);
      ctx.lineTo(relCm, 18);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(relCm, 0, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#10B981';
      ctx.fill();
    }

    ctx.restore();
  }

  function updateFromPointer(e) {
    const pt = getCanvasPoint(canvas, e.clientX, e.clientY, W, H);
    userX = Math.max(BEAM_LEFT + 12, Math.min(BEAM_RIGHT - 12, pt.x));
    slider.value = userX.toFixed(1);
    draw(0, false);
  }

  draw(0, false);

  slider.addEventListener('input', () => {
    if (submitted) return;
    userX = Number(slider.value);
    draw(0, false);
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

    const diffPx = Math.round(Math.abs(userX - cmX));
    const score = scoreBalance(diffPx, hardcore);
    const direction =
      diffPx <= 2
        ? 'Balanced level!'
        : userX > cmX
        ? `Tipped left (${diffPx}px off)`
        : `Tipped right (${diffPx}px off)`;

    // Determine tilt angle: if cmX is left of userX, beam tips left (negative radians)
    const maxTilt = 0.16;
    const rawTilt = diffPx <= 2 ? 0 : ((cmX - userX) / (BEAM_LEN * 0.35)) * maxTilt;
    const targetTilt = Math.max(-maxTilt, Math.min(maxTilt, rawTilt));

    playResultTone(score);
    controls.style.display = 'none';
    revealEl.style.display = 'flex';

    const start = performance.now();
    const dur = 420;
    function tiltTick(now) {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      draw(targetTilt * eased, true);
      if (p < 1) {
        animRaf = requestAnimationFrame(tiltTick);
      }
    }
    animRaf = requestAnimationFrame(tiltTick);

    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `<strong>${direction}</strong> · <span style="color:var(--emerald)">● True Center of Mass</span>`)}
      <button id="rb-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      name: 'Balance Point',
      score,
      metric: direction,
    });

    revealEl.querySelector('#rb-next').addEventListener('click', () => {
      if (animRaf) cancelAnimationFrame(animRaf);
      onNext();
    });
  });

  return () => {
    if (animRaf) cancelAnimationFrame(animRaf);
  };
}
