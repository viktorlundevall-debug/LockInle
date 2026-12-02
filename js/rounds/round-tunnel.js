import { randInt } from '../prng.js';
import { setupCanvas, renderFeedbackBanner } from '../utils.js';
import { playResultTone } from '../audio.js';

const W = 520;
const H = 220;
const TRACK_Y = 122;
const START_X = 36;
const TUNNEL_START = 185;
const FINISH_X = 435;
const BALL_R = 11;

function scoreTunnel(distPx, hardcore) {
  const perfect = hardcore ? 4 : 7;
  const maxErr = hardcore ? 90 : 135;
  if (distPx <= perfect) return 100;
  const raw = Math.max(0, 1 - (distPx - perfect) / (maxErr - perfect));
  return Math.round(100 * Math.pow(raw, 1.3));
}

export function renderTunnel(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};
  const speed = hardcore ? randInt(rng, 210, 290) : randInt(rng, 145, 235);

  let state = 'ready'; // 'ready' | 'running' | 'done'
  let startPerf = 0;
  let ballX = START_X;
  let rafId = null;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Tunnel Speed${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">Track the Hidden Speed</h2>
        <p class="round-instruction">Watch the target enter the tunnel, then lock in the exact moment it crosses the exit line.</p>
      </div>

      <div class="canvas-wrap">
        <canvas id="rt-canvas" class="interactive-canvas" style="cursor: default;"></canvas>
      </div>

      <div id="rt-controls" class="controls-stack">
        <button id="rt-btn" class="btn-primary">Start Target</button>
      </div>

      <div id="rt-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const canvas = container.querySelector('#rt-canvas');
  const { ctx } = setupCanvas(canvas, W, H);
  const controls = container.querySelector('#rt-controls');
  const btn = container.querySelector('#rt-btn');
  const revealEl = container.querySelector('#rt-reveal');

  function draw(reveal = false) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    const railY = TRACK_Y + BALL_R + 4;
    const tunnelTop = TRACK_Y - 40;
    const tunnelH = railY - tunnelTop;
    const tunnelW = FINISH_X - TUNNEL_START;

    // Track rail + subtle speed-gauge tick marks before entrance
    ctx.beginPath();
    ctx.moveTo(24, railY);
    ctx.lineTo(W - 24, railY);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let tx = 40; tx < TUNNEL_START; tx += 28) {
      ctx.beginPath();
      ctx.moveTo(tx, railY);
      ctx.lineTo(tx, railY + 5);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Tunnel interior dark opening (drawn behind ball when entering)
    ctx.fillStyle = '#050508';
    ctx.beginPath();
    ctx.ellipse(TUNNEL_START, TRACK_Y - 6, 8, 28, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw ball when visible outside tunnel (or always on reveal)
    const inTunnel = ballX - BALL_R > TUNNEL_START && ballX - BALL_R < FINISH_X;
    if (!reveal && !inTunnel) {
      // Subtle motion trail while moving
      if (state === 'running') {
        const grad = ctx.createLinearGradient(ballX - 28, TRACK_Y, ballX, TRACK_Y);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0.28)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(ballX - 28, TRACK_Y - 5, 28, 10, 5);
        ctx.fill();
      }

      ctx.save();
      ctx.shadowColor = 'rgba(255, 255, 255, 0.45)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(ballX, TRACK_Y, BALL_R, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.restore();
    }

    // Tunnel outer shell with metallic vertical gradient
    ctx.save();
    if (reveal) {
      ctx.fillStyle = 'rgba(20, 20, 28, 0.42)';
    } else {
      const shellGrad = ctx.createLinearGradient(0, tunnelTop, 0, railY);
      shellGrad.addColorStop(0, '#1e1e28');
      shellGrad.addColorStop(0.35, '#13131a');
      shellGrad.addColorStop(1, '#0b0b10');
      ctx.fillStyle = shellGrad;
    }

    ctx.beginPath();
    ctx.roundRect(TUNNEL_START, tunnelTop, tunnelW, tunnelH, [10, 4, 0, 0]);
    ctx.fill();

    // Subtle rim border
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = reveal ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.28)';
    ctx.stroke();

    // Top specular highlight
    ctx.beginPath();
    ctx.moveTo(TUNNEL_START + 10, tunnelTop + 2);
    ctx.lineTo(FINISH_X - 4, tunnelTop + 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle directional chevrons along opaque tunnel
    if (!reveal) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let cx = TUNNEL_START + 36; cx < FINISH_X - 24; cx += 42) {
        ctx.beginPath();
        ctx.moveTo(cx - 5, TRACK_Y - 12);
        ctx.lineTo(cx + 3, TRACK_Y - 4);
        ctx.lineTo(cx - 5, TRACK_Y + 4);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Entrance arch lip
    ctx.beginPath();
    ctx.moveTo(TUNNEL_START, tunnelTop);
    ctx.lineTo(TUNNEL_START, railY);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Reveal ball + offset line on top of translucent tunnel
    if (reveal) {
      // Offset connector between ball and finish line
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(ballX, TRACK_Y);
      ctx.lineTo(FINISH_X, TRACK_Y);
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(ballX, TRACK_Y, BALL_R, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#F43F5E';
      ctx.stroke();
    }

    // Finish / Exit laser line
    ctx.save();
    ctx.shadowColor = 'rgba(16, 185, 129, 0.55)';
    ctx.shadowBlur = 8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(FINISH_X, tunnelTop - 16);
    ctx.lineTo(FINISH_X, railY + 14);
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#10B981';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', FINISH_X, tunnelTop - 24);
  }

  function finishRun() {
    if (state !== 'running') return;
    state = 'done';
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);

    const diffPx = Math.round(ballX - FINISH_X);
    const absPx = Math.abs(diffPx);
    const diffMs = Math.round((diffPx / speed) * 1000);
    const absMs = Math.abs(diffMs);
    const score = scoreTunnel(absPx, hardcore);

    const timingLabel =
      absPx <= 4
        ? 'Right on the exit!'
        : diffPx < 0
        ? `${absPx}px (${absMs}ms) early`
        : `${absPx}px (${absMs}ms) late`;

    draw(true);
    playResultTone(score);

    controls.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `<strong>${timingLabel}</strong> · Speed: ${speed} px/s`)}
      <button id="rt-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      name: 'Tunnel Speed',
      score,
      metric: timingLabel,
    });

    revealEl.querySelector('#rt-next').addEventListener('click', onNext);
  }

  function tick(now) {
    if (state !== 'running') return;
    const elapsedSec = (now - startPerf) / 1000;
    ballX = START_X + elapsedSec * speed;
    draw(false);

    if (ballX >= W + 30) {
      finishRun();
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  function onKeyDown(e) {
    if (e.code === 'Space' && state === 'running') {
      e.preventDefault();
      finishRun();
    }
  }

  draw(false);

  btn.addEventListener('click', () => {
    if (state === 'ready') {
      state = 'running';
      startPerf = performance.now();
      btn.textContent = 'Lock Exit (or Space)';
      window.addEventListener('keydown', onKeyDown);
      rafId = requestAnimationFrame(tick);
    } else if (state === 'running') {
      finishRun();
    }
  });

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    window.removeEventListener('keydown', onKeyDown);
  };
}
