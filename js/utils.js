import { ICONS } from './icons.js';

export function setupCanvas(canvas, width = 520, height = 340) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

export function getScoreTier(score) {
  if (score >= 80) return 'tier-high';
  if (score >= 50) return 'tier-mid';
  return 'tier-low';
}

export function getTierHeadline(score) {
  if (score >= 90) return 'LOCKED IN';
  if (score >= 80) return 'Spot on';
  if (score >= 60) return 'Close';
  if (score >= 40) return 'Decent';
  return 'Way off';
}

export function renderFeedbackBanner(score, detailText) {
  const tier = getScoreTier(score);
  const isLockedIn = score >= 90;
  const headline = getTierHeadline(score);
  const badgeHtml = isLockedIn
    ? `<span class="locked-in-badge">${ICONS.lock} LOCKED IN</span>`
    : `<div class="feedback-headline">${headline}</div>`;

  return `
    <div class="feedback-banner ${tier} ${isLockedIn ? 'is-locked-in' : ''}">
      <div class="feedback-detail">
        ${badgeHtml}
        <div class="feedback-sub">${detailText}</div>
      </div>
      <div class="feedback-points">+${score}</div>
    </div>
  `;
}

export function getCanvasPoint(canvas, clientX, clientY, logicalW, logicalH) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * logicalW,
    y: ((clientY - rect.top) / rect.height) * logicalH,
  };
}
