// Rival drivers: each follows the apex-ghost racing line with a personal
// bias, drifts the sharp bends (filling its ink), paints shortcut corridors
// when its tank and temperament allow, steals ink roads others painted, and
// fires comeback items at the kart ahead. Mistakes keep the pack honest.

import { apexGhostTarget } from './racing-line.js';
import { shortcutGate } from './shortcut.js';
import { pointAhead } from './track.js';

function angleDifference(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Decide one tick of input for an AI kart (or the autopilot in screenshots
 * and headless policy simulation — the same brain, honestly driven).
 */
export function aiDriverInput(world, kart, rng, dt) {
  const circuit = world.circuit;
  const speed = Math.abs(kart.speed);
  const lookAhead = Math.round(16 + speed * 0.055);
  let target = apexGhostTarget(circuit, kart.sampleIndex, lookAhead, kart.ai.offsetBias);

  // Shortcut temptation: near a corridor entry with a healthy tank, a painter
  // personality aims across the infield and lays ink; a broke one stays home.
  let painting = false;
  for (const corridor of world.shortcuts) {
    const entryDist = Math.hypot(kart.x - corridor.x1, kart.y - corridor.y1);
    const gate = shortcutGate(corridor, kart.x, kart.y);
    const wantsCut = kart.painter > 0.35 && kart.ink > 22 && kart.position > 1;
    if (wantsCut && entryDist < 460 && kart.progress % circuit.count < corridor.toIndex) {
      target = { x: corridor.x2, y: corridor.y2 };
      painting = entryDist < 360;
      if (painting && kart.ai.paintPlan <= 0) {
        kart.ai.paintPlan = 1;
        kart.stats.shortcutsPainted += 1;
      }
    } else if (gate.inside && kart.onInk) {
      target = { x: corridor.x2, y: corridor.y2 };
    }
  }
  if (!painting) kart.ai.paintPlan = Math.max(0, kart.ai.paintPlan - dt);

  // Steal a painted ink road when one crosses the racing line nearby.
  if (!painting && kart.offRoad && kart.onInk) {
    target = pointAhead(circuit, kart.sampleIndex, lookAhead + 10, 0);
  }

  // Dodge a peel dead ahead, sometimes too late.
  for (const peel of world.hazards) {
    const dx = peel.x - kart.x, dy = peel.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 0 && ahead < 120 && Math.abs(side) < 34 && rng() < 0.9) {
      target = { x: target.x - Math.sin(kart.angle) * Math.sign(side || 1) * 70, y: target.y + Math.cos(kart.angle) * Math.sign(side || 1) * 70 };
    }
  }

  const wantedAngle = Math.atan2(target.y - kart.y, target.x - kart.x);
  let steer = Math.max(-1, Math.min(1, angleDifference(wantedAngle, kart.angle) * 2.4));

  kart.ai.mistakeFor = Math.max(0, kart.ai.mistakeFor - dt);
  if (kart.ai.mistakeFor <= 0 && rng() < dt * 0.05 * (1.6 - kart.skill)) {
    kart.ai.mistakeFor = 0.5 + rng() * 0.7;
  }
  if (kart.ai.mistakeFor > 0) steer *= 0.35;

  const bendAhead = Math.abs(circuit.samples[(kart.sampleIndex + lookAhead) % circuit.count].curvature);
  // Commit to a drift once started: a minimum hold lets the meter charge on
  // gentle bends too (Ink Harbour), instead of fizzling below boost charge.
  const wasHolding = (kart.ai.driftHold || 0) > 0;
  kart.ai.driftHold = Math.max(0, (kart.ai.driftHold || 0) - dt);
  kart.ai.driftCooldown = Math.max(0, (kart.ai.driftCooldown || 0) - dt);
  if (wasHolding && kart.ai.driftHold <= 0) kart.ai.driftCooldown = 1.7;
  if (!kart.drifting && kart.ai.driftCooldown <= 0 && bendAhead > 0.19 && speed > 215 && Math.abs(steer) > 0.16) {
    kart.ai.driftHold = 0.55;
  }
  const drift = kart.ai.driftHold > 0 && speed > 185 && Math.abs(steer) > 0.07;
  const brake = bendAhead > 0.62 && speed > 360 && !drift ? 0.7 : 0;
  // A full tank begs to be spent: a painter lays ink on the racing line
  // through a bend — drifting and painting at once — banking the ink speed
  // bonus and gifting rivals a road to steal inside the pack.
  kart.ai.roadPaintFor = Math.max(0, (kart.ai.roadPaintFor || 0) - dt);
  kart.ai.roadPaintCooldown = Math.max(0, (kart.ai.roadPaintCooldown || 0) - dt);
  if (!painting && kart.ai.roadPaintFor <= 0 && kart.ai.roadPaintCooldown <= 0
    && kart.ink > 62 && kart.position > 1 && kart.painter > 0.5
    && (drift || bendAhead > 0.18) && speed > 230) {
    kart.ai.roadPaintFor = 1.2;
    kart.ai.roadPaintCooldown = 18;
  }
  if (kart.ai.roadPaintFor > 0 && kart.ink > 18) painting = true;

  // Rubber-band, gently: the tail breathes, the leader is never gifted.
  const throttle = 1;
  const leader = world.karts.reduce((best, k) => (k.progress > best.progress ? k : best), kart);
  const gap = leader.progress - kart.progress;
  // Continuous rubber-band: the further back, the more the pack breathes;
  // a runaway leader is gently capped so comebacks stay possible.
  kart.rubberBand = kart.position === 1
    ? 0.95
    : kart.position === 2
      ? 0.975
      : 1 + Math.min(0.16, Math.max(0, gap / circuit.count - 0.03) * 1.1);

  // Item timing: hold briefly, then fire at a sensible moment.
  let useItemNow = false;
  if (kart.item) {
    kart.ai.itemDelay += dt;
    const eager = 2.6 + (1 - kart.aggression) * 4.0; // hold the item, show it, then fire
    if (kart.ai.itemDelay > eager) {
      useItemNow = true;
      kart.ai.itemDelay = 0;
    }
  } else {
    kart.ai.itemDelay = 0;
  }

  return { throttle, brake, steer, drift, paint: painting, useItem: useItemNow };
}

export function createAiDriver(rng, kart) {
  kart.ai.offsetBias = (rng() - 0.5) * 44;
  kart.ai.itemDelay = 0;
  kart.ai.paintPlan = 0;
  kart.ai.mistakeFor = 0;
  return kart.ai;
}

