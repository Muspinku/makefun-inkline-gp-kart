// Lap counter and race order: progress is unwrapped centreline samples, so
// position, lap and the finish are one number every system can trust —
// including a kart that paints a shortcut and rejoins ahead.

import { nearestSample } from './track.js';

export function lapCounterText(kart, laps) {
  return `LAP ${Math.min(laps, Math.max(1, kart.lap))}/${laps}`;
}

export function updateLapCounter(world, kart, events) {
  const near = nearestSample(world.circuit, kart.x, kart.y, kart.sampleIndex);
  const count = world.circuit.count;
  let delta = near.index - kart.sampleIndex;
  if (delta > count / 2) delta -= count;
  if (delta < -count / 2) delta += count;
  // A painted shortcut can jump progress forward; a spin can only nudge it.
  kart.progress += Math.max(-30, Math.min(90, delta));
  kart.sampleIndex = near.index;
  kart.lateral = near.lateral;
  kart.distanceFromCentre = near.distance;

  const lap = Math.floor(kart.progress / count) + 1;
  if (lap > kart.lap && !kart.finished) {
    const lapTime = world.time - kart.lapStartedAt;
    if (kart.lap >= 1 && world.time > 5) kart.bestLap = Math.min(kart.bestLap, lapTime);
    kart.lapStartedAt = world.time;
    kart.lap = lap;
    events.push({ type: lap > world.laps ? 'final-lap-done' : 'lap', kart: kart.name, lap, lapTime });
  }
  if (!kart.finished && kart.progress >= count * world.laps) {
    kart.finished = true;
    kart.finishTime = world.time;
    events.push({ type: 'finished', kart: kart.name, time: world.time });
  }
  return near;
}

/** Live order: finished karts by time, the rest by progress. Sets positions. */
export function rankRaceOrder(karts) {
  const order = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.position = i + 1; });
  return order;
}

export function positionText(kart, fieldSize) {
  return `POS ${kart.position}/${fieldSize}`;
}
