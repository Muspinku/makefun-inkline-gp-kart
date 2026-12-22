// Race orchestration: grid, countdown, the tick that ties physics, drift,
// ink shortcuts, comeback items, lap counting and the finish together.
// DOM-free on purpose — the browser renders it, Node simulates it.

import { RACER_COUNT, RACER_ROSTER } from './config.js';
import { aiDriverInput, createAiDriver } from './ai-driver.js';
import { comebackItemForPosition, stepItems, useItem } from './items.js';
import { rankRaceOrder, updateLapCounter } from './lap-counter.js';
import { createKart, resolveKartContact, stepKartPhysics } from './physics.js';
import { makeSeededRandom } from './random.js';
import { createInkField, inkRoadAt, paintShortcutRoad, pruneDryInk, shortcutCorridors } from './shortcut.js';
import { boostPads, buildCircuit, gridSlot, itemBoxRows, pointAhead } from './track.js';

export const RACE_COUNTDOWN = 'countdown';
export const RACE_RUNNING = 'running';
export const RACE_FINISHED = 'finished';

export function createRace(trackDef, seed = 1, options = {}) {
  const rng = makeSeededRandom(seed);
  const circuit = buildCircuit(trackDef);
  const karts = [];
  for (let slot = 0; slot < RACER_COUNT; slot += 1) {
    const pose = gridSlot(circuit, slot);
    const kart = createKart(RACER_ROSTER[slot], slot, pose);
    kart.sampleIndex = (circuit.count - (26 + Math.floor(slot / 2) * 13)) % circuit.count;
    kart.progress = -(26 + Math.floor(slot / 2) * 13);
    kart.rubberBand = 1;
    createAiDriver(rng, kart);
    karts.push(kart);
  }
  const world = {
    trackDef, circuit, karts, rng,
    laps: trackDef.laps || 3,
    state: options.skipCountdown ? RACE_RUNNING : RACE_COUNTDOWN,
    countdown: 3.6,
    time: 0,
    itemBoxes: itemBoxRows(circuit),
    boostPads: boostPads(circuit),
    shortcuts: shortcutCorridors(circuit),
    ink: createInkField(),
    projectiles: [],
    hazards: [],
    events: [],
    playerAutopilot: Boolean(options.playerAutopilot),
    stats: { itemPickups: 0, inkCellsPainted: 0, inkRoadSteals: 0, positionChanges: 0 },
    lastOrder: karts.map((k) => k.name).join(','),
  };
  // One item row guards each shortcut entry: fight for the box, then decide
  // whether to paint the cut — items and ink collide at the same decision.
  for (const corridor of world.shortcuts) {
    for (const offset of [-63, -21, 21, 63]) {
      const p = pointAhead(circuit, corridor.fromIndex - 18, 0, offset);
      world.itemBoxes.push({ x: p.x, y: p.y, index: corridor.fromIndex - 18, active: true, respawnAt: 0 });
    }
  }
  return world;
}

export function playerKart(world) {
  return world.karts[0];
}

function surfaceFor(world, kart) {
  const inkCell = inkRoadAt(world.ink, kart.x, kart.y, world.time);
  const onInk = Boolean(inkCell);
  if (onInk && inkCell.owner !== kart.name && kart.offRoad) {
    world.stats.inkRoadSteals += 1;
    kart.inkRoadsStolen += 1;
  }
  return { offRoad: kart.distanceFromCentre > world.circuit.halfWidth, onInk, inkCell };
}

/**
 * One fixed tick. `playerInput` drives kart 0 unless the autopilot is on
 * (screenshots and headless policy simulation drive it with the AI brain).
 */
export function stepRace(world, dt, playerInput) {
  const events = [];
  if (world.state === RACE_COUNTDOWN) {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.state = RACE_RUNNING;
      events.push({ type: 'go' });
    }
    world.events = events;
    return events;
  }
  if (world.state === RACE_FINISHED) { world.events = events; return events; }

  world.time += dt;
  pruneDryInk(world.ink, world.time);

  for (const kart of world.karts) {
    if (kart.finished) {
      stepKartPhysics(kart, { throttle: 0.35, brake: 0, steer: 0, drift: false, paint: false }, surfaceFor(world, kart), dt, events);
      continue;
    }
    let input;
    if (kart.isPlayer && !world.playerAutopilot) {
      input = playerInput || { throttle: 0, brake: 0, steer: 0, drift: false, paint: false };
      if (input.useItem) useItem(world, kart, events);
    } else {
      input = aiDriverInput(world, kart, world.rng, dt);
      if (input.useItem) useItem(world, kart, events);
    }
    const surface = surfaceFor(world, kart);
    stepKartPhysics(kart, input, surface, dt, events);

    if (kart.painting) {
      const laid = paintShortcutRoad(world.ink, kart.x, kart.y, kart.body, kart.name, world.time, kart.angle);
      kart.paintedCells += laid;
      world.stats.inkCellsPainted += laid;
    }

    for (const pad of world.boostPads) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 44 && kart.boostTime <= 0) {
        kart.boostTime = 0.9;
        events.push({ type: 'boost-pad', kart: kart.name, x: kart.x, y: kart.y });
      }
    }

    for (const box of world.itemBoxes) {
      if (!box.active && world.time >= box.respawnAt) box.active = true;
      if (box.active && !kart.item && Math.hypot(kart.x - box.x, kart.y - box.y) < 36) {
        box.active = false;
        box.respawnAt = world.time + 7;
        kart.item = comebackItemForPosition(world.rng, kart.position, world.karts.length);
        world.stats.itemPickups += 1;
        events.push({ type: 'item-pickup', kart: kart.name, item: kart.item, x: kart.x, y: kart.y });
      }
    }
    if (kart.item) kart.itemHeldFor += dt;
  }

  for (let i = 0; i < world.karts.length; i += 1) {
    for (let j = i + 1; j < world.karts.length; j += 1) {
      resolveKartContact(world.karts[i], world.karts[j]);
    }
  }

  stepItems(world, dt, events);

  for (const kart of world.karts) updateLapCounter(world, kart, events);
  const order = rankRaceOrder(world.karts);
  const orderKey = order.map((k) => k.name).join(',');
  if (orderKey !== world.lastOrder) {
    world.stats.positionChanges += 1;
    world.lastOrder = orderKey;
  }

  if (world.karts.every((kart) => kart.finished) || world.time > 60 * 12) {
    world.state = RACE_FINISHED;
    events.push({ type: 'race-finished' });
  }
  world.events = events;
  return events;
}

/** Run a whole race headlessly with every kart AI-driven (policy simulation). */
export function simulateFullRace(trackDef, seed) {
  const world = createRace(trackDef, seed, { skipCountdown: true, playerAutopilot: true });
  const dt = 1 / 60;
  let spins = 0, boosts = 0, itemsUsed = 0;
  for (let tick = 0; tick < 60 * 60 * 12 && world.state !== RACE_FINISHED; tick += 1) {
    const events = stepRace(world, dt, null);
    for (const event of events) {
      if (event.type === 'spin') spins += 1;
      if (event.type === 'drift-boost') boosts += 1;
      if (event.type === 'item-used') itemsUsed += 1;
    }
  }
  return { world, spins, boosts, itemsUsed };
}
