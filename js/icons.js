const svg = (inner) =>
  `<svg class="game-icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export const ICONS = {
  parallel: svg(
    '<path d="M5 17L15 5"/><path d="M9 19L19 7"/>'
  ),
  area: svg(
    '<circle cx="8" cy="12" r="5"/><rect x="13" y="7" width="8" height="10" rx="1.5"/>'
  ),
  freecircle: svg(
    '<path d="M12 3.5c4.8 0 8.5 3.6 8.5 8.3 0 4.9-3.9 8.7-8.7 8.7-4.7 0-8.3-3.7-8.3-8.5 0-3.4 2-6.3 5-7.6"/>'
  ),
  circlecenter: svg(
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><path d="M12 7v2M12 15v2M7 12h2M15 12h2"/>'
  ),
  tunnel: svg(
    '<path d="M3 16h18"/><path d="M7 16V9a5 5 0 0 1 10 0v7"/><circle cx="5" cy="13" r="1.5" fill="currentColor"/><path d="M19 8v8" stroke-dasharray="2 2"/>'
  ),
  balance: svg(
    '<path d="M4 11h16"/><path d="M12 12l-3.5 6h7z"/><rect x="5.5" y="7" width="3" height="4" rx="0.6" fill="currentColor"/><rect x="14.5" y="5.5" width="4" height="5.5" rx="0.6" fill="currentColor"/>'
  ),
  pitch: svg(
    '<path d="M2 12h2M6 8v8M10 4v16M14 7v10M18 9.5v5M22 12h-1"/>'
  ),
  stopwatch: svg(
    '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5"/><path d="M9.5 2.5h5M12 2.5v3.5"/><path d="M18.5 6.5l1.4-1.4"/>'
  ),
  color: svg(
    '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.8 0-1.2-1-1.6-1-2.7 0-1 .8-1.5 1.8-1.5H17a4 4 0 0 0 4-4C21 6.7 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10" cy="7" r="1.2" fill="currentColor"/><circle cx="15" cy="7.5" r="1.2" fill="currentColor"/>'
  ),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  speaker: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>'),
  scissors: svg(
    '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5L20 18M8 16.5L20 6"/>'
  ),
};
