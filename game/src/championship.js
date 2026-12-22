// Meta-loop between runs: a 3-track championship (Ink Harbour, Neon Docks,
// Sunset Canyon) with cumulative points, a trophy, and ink colours unlocked
// by winning — consequences that outlive a single race.

import { GRAND_PRIX_RACES, POINTS_TABLE, RACER_ROSTER } from './config.js';
import { INK_HARBOUR } from './tracks/ink-harbour.js';
import { NEON_DOCKS } from './tracks/neon-docks.js';
import { SUNSET_CANYON } from './tracks/sunset-canyon.js';

export const CHAMPIONSHIP_TRACKS = [INK_HARBOUR, NEON_DOCKS, SUNSET_CANYON];

export function createChampionship() {
  return {
    leg: 0,
    legsTotal: GRAND_PRIX_RACES,
    points: Object.fromEntries(RACER_ROSTER.map((r) => [r.name, 0])),
    wins: Object.fromEntries(RACER_ROSTER.map((r) => [r.name, 0])),
    history: [],
    unlockedInk: ['#00f5d4'],
  };
}

export function championshipTrack(championship) {
  return CHAMPIONSHIP_TRACKS[Math.min(championship.leg, CHAMPIONSHIP_TRACKS.length - 1)];
}

export function recordChampionshipLeg(championship, order) {
  order.forEach((row, i) => {
    championship.points[row.name] += POINTS_TABLE[i] || 0;
    if (i === 0) championship.wins[row.name] += 1;
  });
  championship.history.push({ track: championshipTrack(championship).name, winner: order[0].name });
  if (order[0].isPlayer && !championship.unlockedInk.includes('#ff2ea6')) {
    championship.unlockedInk.push('#ff2ea6');
  }
  championship.leg += 1;
  return championship;
}

export function championshipStandings(championship) {
  return RACER_ROSTER
    .map((r) => ({ name: r.name, body: r.body, points: championship.points[r.name], wins: championship.wins[r.name], isPlayer: r.name === 'YOU' }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins);
}

export function championshipChampion(championship) {
  return championship.leg >= championship.legsTotal ? championshipStandings(championship)[0] : null;
}
