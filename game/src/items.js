// Items that create comebacks: the roll is weighted by race position, so the
// leader draws a peel and the tail draws a rocket or a comet. Every hit is
// spinOnce — one full turn with stars, then immunity so hits never chain.

import { HIT_IMMUNITY_SECONDS, INK_TANK_MAX, ITEM_DEFS, SPIN_SECONDS } from './config.js';

// Weights per position band: [rocket, peel, shield, turbo, ink, comet]
const COMEBACK_TABLE = [
  [0, 34, 30, 14, 22, 0],    // 1st: defence only, never a rocket
  [14, 22, 22, 18, 24, 0],   // 2nd-3rd
  [26, 12, 14, 20, 20, 8],   // 4th-5th
  [30, 6, 10, 22, 16, 16],   // 6th-8th: real comeback tools
];
const TABLE_ORDER = ['rocket', 'peel', 'shield', 'turbo', 'ink', 'comet'];

export function comebackItemForPosition(rng, position, fieldSize) {
  const band = position <= 1 ? 0 : position <= 3 ? 1 : position <= 5 ? 2 : 3;
  const weights = COMEBACK_TABLE[band];
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < TABLE_ORDER.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return TABLE_ORDER[i];
  }
  return 'turbo';
}

export function itemLabel(itemKey) {
  return ITEM_DEFS[itemKey] ? ITEM_DEFS[itemKey].label : '';
}

/** Exactly one spin per hit; a shield eats the hit, immunity stops chains. */
export function spinOnce(kart, attackerName, events) {
  if (kart.spinTime > 0 || kart.immuneTime > 0 || kart.cometTime > 0 || kart.finished) return false;
  if (kart.shield) {
    kart.shield = false;
    kart.immuneTime = HIT_IMMUNITY_SECONDS;
    events.push({ type: 'shield-block', kart: kart.name, by: attackerName, x: kart.x, y: kart.y });
    return true;
  }
  kart.spinTime = SPIN_SECONDS;
  kart.spinAngle = 0;
  kart.immuneTime = SPIN_SECONDS + HIT_IMMUNITY_SECONDS;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.stats.hitsTaken += 1;
  events.push({ type: 'spin', kart: kart.name, by: attackerName, x: kart.x, y: kart.y });
  return true;
}

/**
 * Fire the held item. Rockets home to the kart ahead (labelled in flight so
 * they read before they hit), peels drop behind, the rest apply at once.
 */
export function useItem(world, kart, events) {
  if (!kart.item || kart.spinTime > 0) return false;
  const item = kart.item;
  kart.item = null;
  kart.itemHeldFor = 0;
  kart.stats.itemsUsed += 1;
  events.push({ type: 'item-used', kart: kart.name, item, x: kart.x, y: kart.y });
  if (item === 'rocket') {
    const target = world.karts
      .filter((other) => other !== kart && !other.finished && other.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0] || null;
    world.projectiles.push({
      kind: 'rocket', owner: kart.name, targetName: target ? target.name : null,
      x: kart.x + Math.cos(kart.angle) * 30, y: kart.y + Math.sin(kart.angle) * 30,
      angle: kart.angle, speed: 560, life: 6,
    });
  } else if (item === 'peel') {
    world.hazards.push({
      kind: 'peel', owner: kart.name,
      x: kart.x - Math.cos(kart.angle) * 34, y: kart.y - Math.sin(kart.angle) * 34,
      bornAt: world.time, life: 40,
    });
  } else if (item === 'shield') {
    kart.shield = true;
  } else if (item === 'turbo') {
    kart.boostTime = Math.max(kart.boostTime, 2.0);
  } else if (item === 'ink') {
    kart.ink = Math.min(INK_TANK_MAX, kart.ink + 70);
  } else if (item === 'comet') {
    kart.cometTime = 3.2;
    kart.boostTime = Math.max(kart.boostTime, 3.2);
  }
  return true;
}

/** Advance rockets and peels; contact calls spinOnce and nothing else. */
export function stepItems(world, dt, events) {
  for (const rocket of world.projectiles) {
    rocket.life -= dt;
    const target = world.karts.find((k) => k.name === rocket.targetName);
    if (target) {
      const wanted = Math.atan2(target.y - rocket.y, target.x - rocket.x);
      let turn = wanted - rocket.angle;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      rocket.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, turn));
    }
    rocket.speed = Math.min(720, rocket.speed + 420 * dt);
    rocket.x += Math.cos(rocket.angle) * rocket.speed * dt;
    rocket.y += Math.sin(rocket.angle) * rocket.speed * dt;
    for (const kart of world.karts) {
      if (kart.name === rocket.owner || rocket.life <= 0) continue;
      if (Math.hypot(kart.x - rocket.x, kart.y - rocket.y) < 30) {
        if (spinOnce(kart, rocket.owner, events)) {
          const owner = world.karts.find((k) => k.name === rocket.owner);
          if (owner) owner.stats.hitsDealt += 1;
        }
        rocket.life = 0;
        events.push({ type: 'rocket-hit', kart: kart.name, by: rocket.owner, x: rocket.x, y: rocket.y });
      }
    }
  }
  world.projectiles = world.projectiles.filter((r) => r.life > 0);

  for (const peel of world.hazards) {
    peel.life -= dt;
    if (world.time - peel.bornAt < 0.8) continue;
    for (const kart of world.karts) {
      if (peel.life <= 0) continue;
      if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 28) {
        if (spinOnce(kart, peel.owner, events)) peel.life = 0;
      }
    }
  }
  world.hazards = world.hazards.filter((h) => h.life > 0);
}
