import { createSeededRng, createRandomRng, shuffleWithRng } from '../prng.js';
import { renderRound1 } from './round1-quantity.js';
import { renderRound2 } from './round2-centroid.js';
import { renderRound3 } from './round3-angle.js';
import { renderRound4 } from './round4-rhythm.js';
import { renderRound5 } from './round5-proportion.js';
import { renderRound6 } from './round6-pitch.js';
import { renderRound7 } from './round7-flashgrid.js';
import { renderRound8 } from './round8-stopwatch.js';
import { renderRound9 } from './round9-color.js';
import { ICONS } from '../icons.js';

// Plain-text glyphs used only for the copy/paste share card
export const SHARE_GLYPHS = {
  quantity: '\u{1F522}', centroid: '\u{1F3AF}', angle: '\u{1F4D0}', rhythm: '\u{1F941}', proportion: '\u2702\uFE0F',
  pitch: '\u{1F3B5}', flashgrid: '\u{1F9E9}', stopwatch: '\u23F1\uFE0F', color: '\u{1F3A8}',
};

export const MINI_GAMES = [
  { id: 'quantity', icon: ICONS['quantity'], name: 'Quantity', render: renderRound1 },
  { id: 'centroid', icon: ICONS['centroid'], name: 'Centroid', render: renderRound2 },
  { id: 'angle', icon: ICONS['angle'], name: 'Angle', render: renderRound3 },
  { id: 'rhythm', icon: ICONS['rhythm'], name: 'Rhythm', render: renderRound4 },
  { id: 'proportion', icon: ICONS['proportion'], name: 'Proportion', render: renderRound5 },
  { id: 'pitch', icon: ICONS['pitch'], name: 'Pitch Match', render: renderRound6 },
  { id: 'flashgrid', icon: ICONS['flashgrid'], name: 'Flash Grid', render: renderRound7 },
  { id: 'stopwatch', icon: ICONS['stopwatch'], name: 'Stopwatch', render: renderRound8 },
  { id: 'color', icon: ICONS['color'], name: 'Color Match', render: renderRound9 },
];

export const GAME_BY_ID = Object.fromEntries(MINI_GAMES.map((g) => [g.id, g]));

export function selectDailyLineup(dateStr, count = 5) {
  const rng = createSeededRng(dateStr, 'lineup-rotation');
  return shuffleWithRng(MINI_GAMES, rng).slice(0, count);
}

export function selectPracticeLineup(count = 5) {
  const rng = createRandomRng();
  return shuffleWithRng(MINI_GAMES, rng).slice(0, count);
}
