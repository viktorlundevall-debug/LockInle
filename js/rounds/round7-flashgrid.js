import { randInt, shuffleWithRng } from '../prng.js';
import { renderFeedbackBanner } from '../utils.js';
import { playResultTone } from '../audio.js';

function scoreFlashGrid(hits, falsePos, targetCount, hardcore) {
  const penaltyWeight = hardcore ? 0.7 : 0.5;
  const raw = Math.max(0, (hits - penaltyWeight * falsePos) / targetCount);
  return Math.round(100 * Math.pow(raw, 1.15));
}

export function renderRound7(container, rng, options, onComplete, onNext, isLast = false) {
  const { roundIndex = 0, totalRounds = 5, hardcore = false } = options || {};
  const flashMs = hardcore ? 600 : 900;
  const flashLabel = (flashMs / 1000).toFixed(1);

  const targetCount = hardcore ? randInt(rng, 11, 13) : randInt(rng, 10, 12);
  const allIndices = Array.from({ length: 25 }, (_, i) => i);
  const targetSet = new Set(shuffleWithRng(allIndices, rng).slice(0, targetCount));
  const selectedSet = new Set();

  let phase = 'ready'; // 'ready' | 'flashing' | 'input' | 'reveal'
  let timerId = null;

  container.innerHTML = `
    <div class="card">
      <div class="round-header">
        <div class="round-kicker">Round ${roundIndex + 1} of ${totalRounds} · Pattern Memory${hardcore ? ' · HARDCORE' : ''}</div>
        <h2 class="round-title">🧩 Flash Grid</h2>
        <p class="round-instruction">Memorize the ${targetCount} highlighted tiles in ${flashLabel} seconds, then recreate the pattern.</p>
      </div>

      <div class="grid-stage-wrap">
        <div id="r7-grid" class="flash-grid"></div>
        <div id="r7-overlay" class="canvas-overlay">
          <div style="font-size: 0.95rem; color: var(--text-muted); max-width: 260px;">
            Memorize <strong>${targetCount} tiles</strong> in <strong>${flashLabel}s</strong>.
          </div>
          <button id="r7-start" class="btn-primary" style="width: auto; padding: 11px 24px;">
            Flash Grid (${flashLabel}s)
          </button>
        </div>
      </div>

      <div id="r7-controls" class="controls-stack" style="opacity: 0.45; pointer-events: none;">
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.84rem; color:var(--text-muted); font-family:var(--font-mono);">
          <span>Selected: <strong id="r7-count">0</strong> / ${targetCount}</span>
          <button id="r7-clear" class="link-btn" type="button" disabled>Clear</button>
        </div>
        <button id="r7-submit" class="btn-primary" disabled>Lock Pattern</button>
      </div>

      <div id="r7-reveal" class="controls-stack" style="display: none;"></div>
    </div>
  `;

  const gridEl = container.querySelector('#r7-grid');
  const overlay = container.querySelector('#r7-overlay');
  const startBtn = container.querySelector('#r7-start');
  const controls = container.querySelector('#r7-controls');
  const countEl = container.querySelector('#r7-count');
  const clearBtn = container.querySelector('#r7-clear');
  const submitBtn = container.querySelector('#r7-submit');
  const revealEl = container.querySelector('#r7-reveal');

  const cells = [];
  for (let i = 0; i < 25; i++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'grid-cell';
    cell.setAttribute('aria-label', `Tile ${i + 1}`);
    cell.addEventListener('click', () => {
      if (phase !== 'input') return;
      if (selectedSet.has(i)) {
        selectedSet.delete(i);
        cell.classList.remove('selected');
      } else {
        selectedSet.add(i);
        cell.classList.add('selected');
      }
      countEl.textContent = selectedSet.size;
      submitBtn.disabled = selectedSet.size === 0;
    });
    gridEl.appendChild(cell);
    cells.push(cell);
  }

  startBtn.addEventListener('click', () => {
    if (phase !== 'ready') return;
    phase = 'flashing';
    overlay.classList.add('hidden');

    targetSet.forEach((idx) => cells[idx].classList.add('flashed'));

    timerId = setTimeout(() => {
      targetSet.forEach((idx) => cells[idx].classList.remove('flashed'));
      phase = 'input';
      controls.style.opacity = '1';
      controls.style.pointerEvents = 'auto';
      clearBtn.disabled = false;
    }, flashMs);
  });

  clearBtn.addEventListener('click', () => {
    if (phase !== 'input') return;
    selectedSet.clear();
    cells.forEach((c) => c.classList.remove('selected'));
    countEl.textContent = '0';
    submitBtn.disabled = true;
  });

  submitBtn.addEventListener('click', () => {
    if (phase !== 'input') return;
    phase = 'reveal';

    let hits = 0;
    let falsePos = 0;
    let missed = 0;

    for (let i = 0; i < 25; i++) {
      const isTarget = targetSet.has(i);
      const isSelected = selectedSet.has(i);
      const cell = cells[i];
      cell.classList.remove('selected');
      cell.disabled = true;

      if (isTarget && isSelected) {
        hits++;
        cell.classList.add('reveal-hit');
        cell.textContent = '✓';
      } else if (!isTarget && isSelected) {
        falsePos++;
        cell.classList.add('reveal-wrong');
        cell.textContent = '✕';
      } else if (isTarget && !isSelected) {
        missed++;
        cell.classList.add('reveal-missed');
      }
    }

    const score = scoreFlashGrid(hits, falsePos, targetCount, hardcore);
    const metric =
      hits === targetCount && falsePos === 0
        ? `Perfect ${hits}/${targetCount}`
        : `${hits}/${targetCount} hits · ${falsePos} extra`;

    playResultTone(score);
    controls.style.display = 'none';
    revealEl.style.display = 'flex';
    revealEl.innerHTML = `
      ${renderFeedbackBanner(score, `<strong>${hits}/${targetCount}</strong> recalled · <strong>${falsePos}</strong> wrong · <strong>${missed}</strong> missed`)}
      <button id="r7-next" class="btn-primary">${isLast ? 'See Final Score' : 'Next Round →'}</button>
    `;

    onComplete({
      icon: '🧩',
      name: 'Flash Grid',
      score,
      metric,
    });

    revealEl.querySelector('#r7-next').addEventListener('click', onNext);
  });

  return () => {
    if (timerId) clearTimeout(timerId);
  };
}
