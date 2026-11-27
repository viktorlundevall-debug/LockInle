import { randInt } from '../prng.js';
import { getAudioContext, playWoodblock, playResultTone } from '../audio.js';
import { setupCanvas, renderFeedbackBanner } from '../utils.js';

function scoreRhythm(absErrorMs, beatMs, hardcore) {
  const perfect = hardcore ? 10 : 15;
  if (absErrorMs <= perfect) return 100;
  const maxErr = hardcore ? Math.max(210, beatMs * 0.38) : Math.max(300, beatMs * 0.55);
  const raw = Math.max(0, 1 - (absErrorMs - perfect) / (maxErr - perfect));
  return Math.round(100 * Math.pow(raw, 1.35));
}

export function renderRound4(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 3, totalRounds = 5, hardcore = false } = options || {};
  const bpm = randInt(rng, 75, 135);
  const beatMs = 60000 / bpm;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Internal Clock${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">🥁 Keep the Beat (${bpm} BPM)</h2>
        <p class="round-instruction">Hear 4 clicks, count 3 silent beats internally, then tap on <strong>Beat 8</strong>.</p>
      </div>

      <div class="beat-strip" id="r4-strip">
        <div class="beat-cell" data-beat="1">1</div>
        <div class="beat-cell" data-beat="2">2</div>
        <div class="beat-cell" data-beat="3">3</div>
        <div class="beat-cell" data-beat="4">4</div>
        <div class="beat-cell silent-beat" data-beat="5">?</div>
        <div class="beat-cell silent-beat" data-beat="6">?</div>
        <div class="beat-cell silent-beat" data-beat="7">?</div>
        <div class="beat-cell target-beat" data-beat="8">TAP!</div>
      </div>

      <div id="r4-action-area" class="controls-stack">
        <button id="r4-start" class="btn-primary">Start Metronome</button>
        <button id="r4-tap" class="tap-pad" style="display: none;" disabled>
          Tap on Beat 8 <span style="display:block; font-family: var(--font-mono); font-size: 0.78rem; font-weight: 400; margin-top: 4px; color: var(--text-muted);">(or press Spacebar)</span>
        </button>
      </div>

      <div id="r4-reveal" class="controls-stack" style="display: none;">
        <div class="canvas-wrap">
          <canvas id="r4-canvas" class="interactive-canvas" style="cursor: default;"></canvas>
        </div>
        <div id="r4-feedback"></div>
        <button id="r4-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
      </div>
    </div>
  `;

  const cells = Array.from(container.querySelectorAll('.beat-cell'));
  const startBtn = container.querySelector('#r4-start');
  const tapBtn = container.querySelector('#r4-tap');
  const actionArea = container.querySelector('#r4-action-area');
  const revealEl = container.querySelector('#r4-reveal');
  const feedbackEl = container.querySelector('#r4-feedback');
  const canvas = container.querySelector('#r4-canvas');

  let timers = [];
  let beat1Perf = 0;
  let canTap = false;
  let submitted = false;

  function clearTimers() {
    timers.forEach((t) => clearTimeout(t));
    timers = [];
  }

  function pulseCell(idx) {
    const cell = cells[idx];
    if (!cell) return;
    cell.classList.add('pulse');
    const tid = setTimeout(() => cell.classList.remove('pulse'), Math.min(180, beatMs * 0.45));
    timers.push(tid);
  }

  function drawTimeline(offsetMs) {
    const W = 520;
    const H = 130;
    const { ctx } = setupCanvas(canvas, W, H);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#FAF9F6';
    ctx.fillRect(0, 0, W, H);

    const padL = 32;
    const padR = 32;
    const lineY = 66;
    const span = W - padL - padR;

    ctx.beginPath();
    ctx.moveTo(padL, lineY);
    ctx.lineTo(W - padR, lineY);
    ctx.strokeStyle = '#C9C7BF';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const x = padL + (i / 7) * span;
      const isAudible = i < 4;
      const isTarget = i === 7;

      ctx.beginPath();
      ctx.arc(x, lineY, isTarget ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = isTarget ? '#059669' : isAudible ? '#1A1A1A' : '#C9C7BF';
      ctx.fill();

      ctx.fillStyle = isTarget ? '#059669' : '#6B6A65';
      ctx.font = isTarget ? '700 12px ui-monospace, monospace' : '600 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isTarget ? '8 (Target)' : `${i + 1}`, x, lineY + 24);
    }

    const targetX = padL + span;
    const pxPerMs = (span / 7) / beatMs;
    const clampedTapX = Math.max(padL, Math.min(W - 10, targetX + offsetMs * pxPerMs));

    ctx.beginPath();
    ctx.moveTo(clampedTapX, lineY - 26);
    ctx.lineTo(clampedTapX, lineY + 10);
    ctx.strokeStyle = '#E11D48';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(clampedTapX, lineY - 26, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#E11D48';
    ctx.fill();

    ctx.fillStyle = '#E11D48';
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.textAlign = clampedTapX > W - 55 ? 'right' : 'center';
    ctx.fillText('Your Tap', clampedTapX, lineY - 36);
  }

  function handleTap() {
    if (!canTap || submitted) return;
    submitted = true;
    canTap = false;
    window.removeEventListener('keydown', onKeyDown);

    const tapPerf = performance.now();
    const expectedBeat8 = beat1Perf + 7 * beatMs;
    const offsetMs = Math.round(tapPerf - expectedBeat8);
    const absErr = Math.abs(offsetMs);
    const score = scoreRhythm(absErr, beatMs, hardcore);

    const timingLabel =
      absErr <= 8
        ? 'Dead on the beat!'
        : offsetMs < 0
        ? `${absErr}ms early`
        : `${absErr}ms late`;

    playResultTone(score);
    actionArea.style.display = 'none';
    revealEl.style.display = 'flex';

    drawTimeline(offsetMs);
    feedbackEl.innerHTML = renderFeedbackBanner(
      score,
      `<strong>${timingLabel}</strong> · Tempo: ${bpm} BPM`
    );

    onComplete({
      icon: '🥁',
      name: 'Rhythm',
      score,
      metric: timingLabel,
    });

    revealEl.querySelector('#r4-next').addEventListener('click', () => {
      clearTimers();
      onNext();
    });
  }

  function onKeyDown(e) {
    if (e.code === 'Space' && canTap && !submitted) {
      e.preventDefault();
      tapBtn.classList.add('pressed');
      handleTap();
    }
  }

  startBtn.addEventListener('click', () => {
    const ctx = getAudioContext();
    startBtn.style.display = 'none';
    tapBtn.style.display = 'block';
    tapBtn.disabled = true;

    const leadInSec = 0.08;
    const baseCtxTime = ctx ? ctx.currentTime + leadInSec : 0;
    beat1Perf = performance.now() + leadInSec * 1000;

    for (let i = 0; i < 4; i++) {
      if (ctx) {
        playWoodblock(baseCtxTime + (i * beatMs) / 1000, i === 0);
      }
      const tid = setTimeout(() => {
        pulseCell(i);
      }, leadInSec * 1000 + i * beatMs);
      timers.push(tid);
    }

    const unlockDelay = leadInSec * 1000 + 3.2 * beatMs;
    const unlockTid = setTimeout(() => {
      canTap = true;
      tapBtn.disabled = false;
      window.addEventListener('keydown', onKeyDown);
    }, unlockDelay);
    timers.push(unlockTid);
  });

  tapBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handleTap();
  });

  return () => {
    clearTimers();
    window.removeEventListener('keydown', onKeyDown);
  };
}
