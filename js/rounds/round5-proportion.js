import { randInt } from '../prng.js';
import { setupCanvas, renderFeedbackBanner, getCanvasPoint } from '../utils.js';
import { playResultTone } from '../audio.js';

const W = 520;
const H = 220;
const BAR_X = 40;
const BAR_W = W - 80;
const BAR_Y = 66;
const BAR_H = 88;

function scoreProportion(diffPct, hardcore) {
  const perfect = hardcore ? 0.3 : 0.5;
  const span = hardcore ? 14 : 21.5;
  if (diffPct <= perfect) return 100;
  const raw = Math.max(0, 1 - (diffPct - perfect) / span);
  return Math.round(100 * Math.pow(raw, 1.3));
}

export function renderRound5(container, rng, options, onComplete, onNext, isLast = true) {
  const { roundIndex = 4, totalRounds = 5, hardcore = false } = options || {};
  const targetPct = randInt(rng, 15, 85);
  let cutRatio = 0.5;
  let dragging = false;
  let submitted = false;
  let animRaf = null;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Proportion${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">✂️ Slice Off ${targetPct}% (from the left)</h2>
        <p class="round-instruction">Drag the vertical slicer across the bar, then press Cut.</p>
      </div>

      <div class="canvas-wrap">
        <canvas id="r5-canvas" class="interactive-canvas" style="cursor: ew-resize;"></canvas>
      </div>

      <div id="r5-controls" class="controls-stack">
        <button id="r5-submit" class="btn-primary">✂️ Cut Here</button>
      </div>

      <div id="r5-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const canvas = container.querySelector('#r5-canvas');
  const { ctx } = setupCanvas(canvas, W, H);
  const controls = container.querySelector('#r5-controls');
  const submitBtn = container.querySelector('#r5-submit');
  const revealEl = container.querySelector('#r5-reveal');

  function draw(splitGap = 0, showTruth = false) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#FAF9F6';
    ctx.fillRect(0, 0, W, H);

    const cutPx = BAR_W * cutRatio;

    if (!showTruth) {
      ctx.fillStyle = '#EAE7DF';
      ctx.beginPath();
      ctx.roundRect(BAR_X, BAR_Y, BAR_W, BAR_H, 10);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#1A1A1A';
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(BAR_X, BAR_Y, BAR_W, BAR_H, 10);
      ctx.clip();
      ctx.fillStyle = 'rgba(26, 26, 26, 0.1)';
      ctx.fillRect(BAR_X, BAR_Y, cutPx, BAR_H);
      ctx.restore();

      const sx = BAR_X + cutPx;
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(sx, BAR_Y - 22);
      ctx.lineTo(sx, BAR_Y + BAR_H + 22);
      ctx.strokeStyle = '#E11D48';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(sx, BAR_Y - 22, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#E11D48';
      ctx.fill();
    } else {
      const leftX = BAR_X - splitGap;
      const rightX = BAR_X + cutPx + splitGap;
      const rightW = BAR_W - cutPx;

      ctx.fillStyle = '#1A1A1A';
      ctx.beginPath();
      ctx.roundRect(leftX, BAR_Y, cutPx, BAR_H, [10, 2, 2, 10]);
      ctx.fill();

      ctx.fillStyle = '#EAE7DF';
      ctx.beginPath();
      ctx.roundRect(rightX, BAR_Y, rightW, BAR_H, [2, 10, 10, 2]);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#1A1A1A';
      ctx.stroke();

      const userPct = Math.round(cutRatio * 1000) / 10;
      const remPct = Math.round((100 - userPct) * 10) / 10;

      ctx.font = '700 14px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (cutPx >= 48) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(`${userPct}%`, leftX + cutPx / 2, BAR_Y + BAR_H / 2);
      }
      if (rightW >= 48) {
        ctx.fillStyle = '#1A1A1A';
        ctx.fillText(`${remPct}%`, rightX + rightW / 2, BAR_Y + BAR_H / 2);
      }

      const targetX = BAR_X + BAR_W * (targetPct / 100);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(targetX, BAR_Y - 24);
      ctx.lineTo(targetX, BAR_Y + BAR_H + 24);
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#059669';
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Target ${targetPct}%`, targetX, BAR_Y - 34);
    }
  }

  function updateCutFromPointer(e) {
    const pt = getCanvasPoint(canvas, e.clientX, e.clientY, W, H);
    const ratio = (pt.x - BAR_X) / BAR_W;
    cutRatio = Math.max(0.03, Math.min(0.97, ratio));
    draw(0, false);
  }

  draw(0, false);

  canvas.addEventListener('pointerdown', (e) => {
    if (submitted) return;
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    updateCutFromPointer(e);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || submitted) return;
    updateCutFromPointer(e);
  });

  canvas.addEventListener('pointerup', () => {
    dragging = false;
  });

  submitBtn.addEventListener('click', () => {
    if (submitted) return;
    submitted = true;
    canvas.style.cursor = 'default';

    const userPct = Math.round(cutRatio * 1000) / 10;
    const diff = Math.round(Math.abs(userPct - targetPct) * 10) / 10;
    const score = scoreProportion(diff, hardcore);
    const metric = diff === 0 ? 'Exact cut!' : `Off by ${diff}%`;

    playResultTone(score);
    controls.style.display = 'none';
    revealEl.style.display = 'flex';

    const start = performance.now();
    const dur = 320;
    function splitTick(now) {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      draw(eased * 10, true);
      if (p < 1) {
        animRaf = requestAnimationFrame(splitTick);
      }
    }
    animRaf = requestAnimationFrame(splitTick);

    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `Sliced <strong>${userPct}%</strong> · <span style="color:var(--emerald)">Target: <strong>${targetPct}%</strong></span> · Off by ${diff}%`)}
      <button id="r5-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      icon: '✂️',
      name: 'Proportion',
      score,
      metric,
    });

    revealEl.querySelector('#r5-next').addEventListener('click', () => {
      if (animRaf) cancelAnimationFrame(animRaf);
      onNext();
    });
  });

  return () => {
    if (animRaf) cancelAnimationFrame(animRaf);
  };
}
