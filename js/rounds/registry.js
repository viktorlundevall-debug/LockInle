import { createSeededRng, createRandomRng, shuffleWithRng } from '../prng.js';
import { renderParallel } from './round-parallel.js';
import { renderArea } from './round-area.js';
import { renderFreeCircle } from './round-freecircle.js';
import { renderCircleCenter } from './round-circlecenter.js';
import { renderTunnel } from './round-tunnel.js';
import { renderBalance } from './round-balance.js';
import { renderRound6 } from './round6-pitch.js';
import { renderRound8 } from './round8-stopwatch.js';
import { renderRound9 } from './round9-color.js';
import { ICONS } from '../icons.js';

// Plain-text glyphs used only for the copy/paste share card
export const SHARE_GLYPHS = {
  parallel: '📏',
  area: '🟦',
  freecircle: '⭕',
  circlecenter: '🎯',
  tunnel: '🚇',
  balance: '⚖️',
  pitch: '🎵',
  stopwatch: '⏱️',
  color: '🎨',
};

export const MINI_GAMES = [
  { id: 'parallel', icon: ICONS.parallel, name: 'Parallel Line', render: renderParallel },
  { id: 'area', icon: ICONS.area, name: 'Equal Area', render: renderArea },
  { id: 'freecircle', icon: ICONS.freecircle, name: 'Freehand Circle', render: renderFreeCircle },
  { id: 'circlecenter', icon: ICONS.circlecenter, name: 'Circle Center', render: renderCircleCenter },
  { id: 'tunnel', icon: ICONS.tunnel, name: 'Tunnel Speed', render: renderTunnel },
  { id: 'balance', icon: ICONS.balance, name: 'Balance Point', render: renderBalance },
  { id: 'pitch', icon: ICONS.pitch, name: 'Pitch Match', render: renderRound6 },
  { id: 'stopwatch', icon: ICONS.stopwatch, name: 'Stopwatch', render: renderRound8 },
  { id: 'color', icon: ICONS.color, name: 'Color Match', render: renderRound9 },
];

export const GAME_BY_ID = Object.fromEntries(MINI_GAMES.map((g) => [g.id, g]));

export function selectDailyLineup(dateStr, count = 5) {
  const rng = createSeededRng(dateStr, 'lineup-rotation-v2');
  return shuffleWithRng(MINI_GAMES, rng).slice(0, count);
}

export function selectPracticeLineup(count = 5) {
  const rng = createRandomRng();
  return shuffleWithRng(MINI_GAMES, rng).slice(0, count);
}
