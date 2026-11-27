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

export const MINI_GAMES = [
  { id: 'quantity', icon: '🔢', name: 'Quantity', render: renderRound1 },
  { id: 'centroid', icon: '🎯', name: 'Centroid', render: renderRound2 },
  { id: 'angle', icon: '📐', name: 'Angle', render: renderRound3 },
  { id: 'rhythm', icon: '🥁', name: 'Rhythm', render: renderRound4 },
  { id: 'proportion', icon: '✂️', name: 'Proportion', render: renderRound5 },
  { id: 'pitch', icon: '🎵', name: 'Pitch Match', render: renderRound6 },
  { id: 'flashgrid', icon: '🧩', name: 'Flash Grid', render: renderRound7 },
  { id: 'stopwatch', icon: '⏱️', name: 'Stopwatch', render: renderRound8 },
  { id: 'color', icon: '🎨', name: 'Color Match', render: renderRound9 },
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
