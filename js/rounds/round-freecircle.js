import { setupCanvas, renderFeedbackBanner, getCanvasPoint } from '../utils.js';
import { playResultTone } from '../audio.js';

const W = 520;
const H = 330;

function resampleStroke(pts, n = 72) {
  if (pts.length < 2) return pts;
  const dists = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    dists.push(total);
  }
  if (total < 1) return pts;

  const out = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const target = (k / (n - 1)) * total;
    while (j < dists.length - 2 && dists[j + 1] < target) j++;
    const segLen = dists[j + 1] - dists[j] || 1;
    const t = (target - dists[j]) / segLen;
    out.push({
      x: pts[j].x + t * (pts[j + 1].x - pts[j].x),
      y: pts[j].y + t * (pts[j + 1].y - pts[j].y),
    });
  }
  return out;
}

function evaluateCircle(rawPts, hardcore) {
  const pts = resampleStroke(rawPts, 72);
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  const cx = sx / pts.length;
  const cy = sy / pts.length;

  let sr = 0;
  const radii = [];
  for (const p of pts) {
    const r = Math.hypot(p.x - cx, p.y - cy);
    radii.push(r);
    sr += r;
  }
  const R = sr / pts.length || 1;

  let sumSq = 0;
  for (const r of radii) {
    const d = r - R;
    sumSq += d * d;
  }
  const rms = Math.sqrt(sumSq / radii.length);
  const rmsRatio = rms / R;

  // Closure error between start and end points
  const start = rawPts[0];
  const end = rawPts[rawPts.length - 1];
  const gap = Math.hypot(end.x - start.x, end.y - start.y);
  const gapRatio = gap / R;

  // Angular coverage (12 sectors)
  const sectors = new Set();
  for (const p of pts) {
    const ang = Math.atan2(p.y - cy, p.x - cx); // [-pi, pi]
    const sec = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 12) % 12;
    sectors.add(sec);
  }
  const coverage = sectors.size / 12;

  const perfectRms = hardcore ? 0.012 : 0.02;
  const maxRms = hardcore ? 0.14 : 0.22;
  const circRaw = Math.max(0, 1 - Math.max(0, rmsRatio - perfectRms) / (maxRms - perfectRms));
  const circScore = 100 * Math.pow(circRaw, 1.15);

  const closurePenalty = Math.min(28, Math.max(0, (gapRatio - 0.07) * (hardcore ? 45 : 32)));
  const coverageFactor = coverage >= 0.9 ? 1 : Math.pow(coverage, 2);

  const score = Math.round(Math.max(0, Math.min(100, (circScore - closurePenalty) * coverageFactor)));
  const circularityPct = Math.round(Math.max(0, 100 - rmsRatio * 100));

  return { cx, cy, R, rmsRatio, gapRatio, circularityPct, score };
}

export function renderFreeCircle(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};

  let drawing = false;
  let submitted = false;
  let points = [];

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Freehand Circle${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">Draw a Perfect Circle</h2>
        <p class="round-instruction">Draw a circle in one continuous stroke—keep the radius steady and close the loop.</p>
      </div>

      <div class="canvas-wrap">
        <canvas id="rfc-canvas" class="interactive-canvas"></canvas>
      </div>

      <div id="rfc-hint" style="text-align: center; font-size: 0.84rem; color: var(--text-muted);">
        Draw in one smooth stroke and lift to submit.
      </div>

      <div id="rfc-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const canvas = container.querySelector('#rfc-canvas');
  const { ctx } = setupCanvas(canvas, W, H);
  const hintEl = container.querySelector('#rfc-hint');
  const revealEl = container.querySelector('#rfc-reveal');

  function drawStroke(fit = null) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    if (fit) {
      // Ideal fitted circle
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(fit.cx, fit.cy, fit.R, 0, Math.PI * 2);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      // Fitted center dot
      ctx.beginPath();
      ctx.arc(fit.cx, fit.cy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#10B981';
      ctx.fill();
    }

    if (points.length > 1) {
      ctx.beginPath();
      points.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }

  drawStroke();

  canvas.addEventListener('pointerdown', (e) => {
    if (submitted) return;
    drawing = true;
    points = [getCanvasPoint(canvas, e.clientX, e.clientY, W, H)];
    canvas.setPointerCapture(e.pointerId);
    hintEl.textContent = 'Keep going…';
    hintEl.style.color = 'var(--text-muted)';
    drawStroke();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drawing || submitted) return;
    const pt = getCanvasPoint(canvas, e.clientX, e.clientY, W, H);
    const last = points[points.length - 1];
    if (Math.hypot(pt.x - last.x, pt.y - last.y) >= 3) {
      points.push(pt);
      drawStroke();
    }
  });

  function finishStroke() {
    if (!drawing || submitted) return;
    drawing = false;

    // Validate minimum size
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    if (points.length < 18 || Math.max(maxX - minX, maxY - minY) < 42) {
      points = [];
      drawStroke();
      hintEl.textContent = 'Too small — draw a full circle in one stroke!';
      hintEl.style.color = 'var(--coral)';
      return;
    }

    submitted = true;
    canvas.style.cursor = 'default';

    const fit = evaluateCircle(points, hardcore);
    drawStroke(fit);
    playResultTone(fit.score);

    const metric = `${fit.circularityPct}% circularity`;

    hintEl.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      ${renderFeedbackBanner(fit.score, `Circularity: <strong>${fit.circularityPct}%</strong> · <span style="color:var(--emerald)">Dashed = Ideal Fit</span>`)}
      <button id="rfc-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      name: 'Freehand Circle',
      score: fit.score,
      metric,
    });

    revealEl.querySelector('#rfc-next').addEventListener('click', onNext);
  }

  canvas.addEventListener('pointerup', finishStroke);
  canvas.addEventListener('pointercancel', finishStroke);

  return () => {};
}
