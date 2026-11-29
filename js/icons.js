const svg = (inner) =>
  `<svg class="game-icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export const ICONS = {
  quantity: svg(
    '<circle cx="6" cy="7" r="1.6"/><circle cx="12" cy="5" r="1.6"/><circle cx="18" cy="8" r="1.6"/><circle cx="8" cy="13" r="1.6"/><circle cx="15" cy="13" r="1.6"/><circle cx="5" cy="19" r="1.6"/><circle cx="12" cy="19" r="1.6"/><circle cx="19" cy="18" r="1.6"/>'
  ),
  centroid: svg(
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/>'
  ),
  angle: svg('<path d="M4 20h17"/><path d="M4 20L16 5"/><path d="M11 20a7 7 0 0 0-2.2-5"/>'),
  rhythm: svg(
    '<path d="M8 21h8l-2.5-16h-3z"/><path d="M12 15L17 6"/><circle cx="17.3" cy="5.6" r="1.4" fill="currentColor"/><path d="M9.5 17h5"/>'
  ),
  proportion: svg(
    '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M10 3v18" stroke-dasharray="2 2.4"/><path d="M3 12h7" stroke-width="5" opacity="0.35"/>'
  ),
  pitch: svg(
    '<path d="M2 12h2M6 8v8M10 4v16M14 7v10M18 9.5v5M22 12h-1"/>'
  ),
  flashgrid: svg(
    '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5" fill="currentColor" opacity="0.85"/><rect x="3" y="14" width="7" height="7" rx="1.5" fill="currentColor" opacity="0.85"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'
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
