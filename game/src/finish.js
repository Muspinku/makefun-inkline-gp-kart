// The finish you can cross first: checkered line, final order, podium and
// the points each place earns toward the championship.

import { POINTS_TABLE } from './config.js';
import { rankRaceOrder } from './lap-counter.js';

export function finishOrder(karts) {
  return rankRaceOrder(karts).map((kart, i) => ({
    place: i + 1,
    name: kart.name,
    body: kart.body,
    time: kart.finished ? kart.finishTime : null,
    bestLap: kart.bestLap === Infinity ? null : kart.bestLap,
    points: POINTS_TABLE[i] || 0,
    isPlayer: kart.isPlayer,
    kart,
  }));
}

export function podiumThree(karts) {
  return finishOrder(karts).slice(0, 3);
}

export function formatRaceTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

export function raceIsDecided(karts) {
  return karts.every((kart) => kart.finished);
}
