import { randInt, randFloat } from '../prng.js';
import { setupCanvas, renderFeedbackBanner, getCanvasPoint } from '../utils.js';
import { playResultTone } from '../audio.js';

const W = 520;
const H = 330;

function computePolygonCentroid(pts) {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const cross = p1.x * p2.y - p2.x * p1.y;
    area2 += cross;
    cx += (p1.x + p2.x) * cross;
    cy += (p1.y + p2.y) * cross;
  }
  const area = area2 / 2;
  return {
    x: cx / (6 * area),
    y: cy / (6 * area),
    area: Math.abs(area),
  };
}

function pointInPolygon(pt, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y;
    const xj = pts[j].x, yj = pts[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function generatePolygon(rng) {
  const n = randInt(rng, 8, 11);
  const biasAngle = randFloat(rng, 0, Math.PI * 2);
  const rawPts = [];

  for (let i = 0; i < n; i++) {
    const baseAngle = (i / n) * Math.PI * 2;
    const angle = baseAngle + randFloat(rng, -0.14, 0.14);
    const asym = 1 + 0.35 * Math.cos(angle - biasAngle);
    const r = randFloat(rng, 52, 118) * asym;
    rawPts.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
    });
  }

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of rawPts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const polyW = maxX - minX;
  const polyH = maxY - minY;
  const scale = Math.min((W - 80) / polyW, (H - 64) / polyH);
  const offsetX = W / 2 - ((minX + maxX) / 2) * scale;
  const offsetY = H / 2 - ((minY + maxY) / 2) * scale;

  const pts = rawPts.map((p) => ({
    x: p.x * scale + offsetX,
    y: p.y * scale + offsetY,
  }));

  const centroid = computePolygonCentroid(pts);

  let maxRadius = 0;
  for (const p of pts) {
    const d = Math.hypot(p.x - centroid.x, p.y - centroid.y);
    if (d > maxRadius) maxRadius = d;
  }

  return { pts, centroid, maxRadius };
}

function scoreCentroid(distPx, boundingRadius, hardcore) {
  const ratio = distPx / boundingRadius;
  const perfectRatio = hardcore ? 0.015 : 0.02;
  const span = hardcore ? 0.30 : 0.43;
  if (ratio <= perfectRatio) return 100;
  const raw = Math.max(0, 1 - (ratio - perfectRatio) / span);
  return Math.round(100 * Math.pow(raw, 1.3));
}

export function renderRound2(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 1, totalRounds = 5, hardcore = false } = options || {};
  let poly = generatePolygon(rng);
  let guard = 0;
  while (!pointInPolygon(poly.centroid, poly.pts) && guard < 10) {
    poly = generatePolygon(rng);
    guard++;
  }

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Spatial Center${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">🎯 Find the Center of Mass</h2>
        <p class="round-instruction">Tap or click inside the shape where you think its exact centroid lies.</p>
      </div>

      <div class="canvas-wrap">
        <canvas id="r2-canvas" class="interactive-canvas"></canvas>
      </div>

      <div id="r2-hint" style="text-align: center; font-size: 0.84rem; color: var(--text-muted);">
        One tap submits your guess.
      </div>

      <div id="r2-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const canvas = container.querySelector('#r2-canvas');
  const { ctx } = setupCanvas(canvas, W, H);
  const hintEl = container.querySelector('#r2-hint');
  const revealEl = container.querySelector('#r2-reveal');
  let submitted = false;

  function drawShape(userPt = null, showTruth = false) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#FAF9F6';
    ctx.fillRect(0, 0, W, H);

    ctx.beginPath();
    poly.pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = '#EAE7DF';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#1A1A1A';
    ctx.stroke();

    if (showTruth && userPt) {
      const c = poly.centroid;

      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(userPt.x, userPt.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#6B6A65';
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(c.x, c.y, 12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(5, 150, 105, 0.18)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#059669';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(c.x, c.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#059669';
      ctx.fill();

      const s = 8;
      ctx.beginPath();
      ctx.moveTo(userPt.x - s, userPt.y);
      ctx.lineTo(userPt.x + s, userPt.y);
      ctx.moveTo(userPt.x, userPt.y - s);
      ctx.lineTo(userPt.x, userPt.y + s);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#1A1A1A';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(userPt.x, userPt.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#1A1A1A';
      ctx.fill();
    }
  }

  drawShape();

  canvas.addEventListener('pointerdown', (e) => {
    if (submitted) return;
    const pt = getCanvasPoint(canvas, e.clientX, e.clientY, W, H);

    if (!pointInPolygon(pt, poly.pts)) {
      hintEl.textContent = 'Tap inside the shaded shape!';
      hintEl.style.color = 'var(--coral)';
      return;
    }

    submitted = true;
    canvas.style.cursor = 'default';
    const dist = Math.round(Math.hypot(pt.x - poly.centroid.x, pt.y - poly.centroid.y));
    const score = scoreCentroid(dist, poly.maxRadius, hardcore);
    const metric = dist <= 2 ? 'Dead center!' : `${dist}px off center`;

    drawShape(pt, true);
    playResultTone(score);

    hintEl.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `Distance from centroid: <strong>${dist} px</strong> · <span style="color:var(--emerald)">● True Center</span>`)}
      <button id="r2-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      icon: '🎯',
      name: 'Centroid',
      score,
      metric,
    });

    revealEl.querySelector('#r2-next').addEventListener('click', onNext);
  });

  return () => {};
}
