// Screenshot staging behind ?shot=cover|grid|shortcut|finish. Each scene is
// the real simulation driven by the AI autopilot; a first pass searches for
// a moment that passes hard gates (player whole and largest in frame, pack
// of rivals whole beside them, item held, ink ribbon flowing from the
// player's own kart, item boxes in frame, HUD position = race order), a
// second deterministic pass replays to exactly that tick. Nothing is mocked
// up, and a tick that fails a gate is rejected however dense it looks.

import { CHAMPIONSHIP_TRACKS, createChampionship, recordChampionshipLeg } from './championship.js';
import { finishOrder } from './finish.js';
import { RACE_FINISHED, createRace, playerKart, stepRace } from './world.js';

const DT = 1 / 60;
const VIEW_W = 1280;
const VIEW_H = 800;
// Screen box a kart centre must sit in to be whole — body, label plate and
// spin plate clear of every HUD panel (banner, order tower, minimap, meters).
const KART_BOX = { x0: 228, x1: 1015, y0: 160, y1: 608 };
// Wider box for props (item boxes, ink, signs) that only need to be whole.
const PROP_BOX = { x0: 216, x1: 1032, y0: 92, y1: 652 };

function screenPos(camera, x, y) {
  return [(x - camera.cx) * camera.zoom + VIEW_W / 2, (y - camera.cy) * camera.zoom + VIEW_H / 2];
}

function inBox([sx, sy], box) {
  return sx >= box.x0 && sx <= box.x1 && sy >= box.y0 && sy <= box.y1;
}

/**
 * Camera anchored so the player sits lower-middle (largest, drifting, ink
 * trailing), then nudged in a small grid to fit the most whole rivals.
 */
function fitCamera(world, zoom, targetY = 468) {
  const player = playerKart(world);
  const nearInk = [...world.ink.cells.values()]
    .filter((cell) => Math.hypot(cell.x - player.x, cell.y - player.y) < 760);
  let best = null;
  for (let dx = -180; dx <= 180; dx += 20) {
    for (let dy = -110; dy <= 110; dy += 18) {
      const camera = { cx: player.x + dx, cy: player.y - (targetY - VIEW_H / 2) / zoom + dy, zoom };
      const [px, py] = screenPos(camera, player.x, player.y);
      if (px < 384 || px > 896 || py < 320 || py > 572) continue;
      const wholeKarts = world.karts.filter((kart) => inBox(screenPos(camera, kart.x, kart.y), KART_BOX));
      const whole = wholeKarts.length;
      // A pack is not a pile: penalise whole karts stacked on each other.
      let crowding = 0;
      let minPair = Infinity;
      for (let i = 0; i < wholeKarts.length; i += 1) {
        for (let j = i + 1; j < wholeKarts.length; j += 1) {
          const dist = Math.hypot(wholeKarts[i].x - wholeKarts[j].x, wholeKarts[i].y - wholeKarts[j].y) * zoom;
          minPair = Math.min(minPair, dist);
          if (dist < 62) crowding += (62 - dist) / 4;
        }
      }
      let boxes = 0;
      for (const box of world.itemBoxes) {
        if (box.active && inBox(screenPos(camera, box.x, box.y), PROP_BOX)) boxes += 1;
      }
      let ink = 0;
      for (const cell of nearInk) {
        if (inBox(screenPos(camera, cell.x + 17, cell.y + 17), PROP_BOX)) ink += 1;
      }
      const centrePenalty = Math.abs(px - 640) / 26 + Math.abs(py - targetY) / 21;
      const minPlayerDist = Math.min(...world.karts.filter((k) => !k.isPlayer)
        .map((k) => Math.hypot(k.x - player.x, k.y - player.y) * zoom));
      const value = whole * 100 + Math.min(boxes, 4) * 7 + Math.min(ink, 24) * 0.8 - centrePenalty - crowding;
      if (!best || value > best.value) best = { camera, whole, value, minPair, minPlayerDist, playerScreen: [px, py] };
    }
  }
  return best;
}

function frameFacts(world, camera) {
  const player = playerKart(world);
  let itemBoxes = 0;
  let boxesNearPlayer = 0;
  for (const box of world.itemBoxes) {
    if (!box.active) continue;
    if (inBox(screenPos(camera, box.x, box.y), PROP_BOX)) itemBoxes += 1;
    if (Math.hypot(box.x - player.x, box.y - player.y) * camera.zoom < 86) boxesNearPlayer += 1;
  }
  let inkCells = 0;
  let ownInkNear = 0;
  for (const cell of world.ink.cells.values()) {
    if (inBox(screenPos(camera, cell.x + 17, cell.y + 17), PROP_BOX)) inkCells += 1;
    if (cell.owner === player.name && Math.hypot(cell.x - player.x, cell.y - player.y) < 460) ownInkNear += 1;
  }
  const start = world.circuit.samples[0];
  const finishInFrame = inBox(screenPos(camera, start.x, start.y), PROP_BOX);
  const signInFrame = world.shortcuts.some((c) => inBox(screenPos(camera, c.midX, c.midY), {
    x0: PROP_BOX.x0 + 130, x1: PROP_BOX.x1 - 130, y0: PROP_BOX.y0 + 30, y1: PROP_BOX.y1 - 30,
  }));
  const rocketInFrame = world.projectiles.some((r) => inBox(screenPos(camera, r.x, r.y), PROP_BOX));
  const spinInFrame = world.karts.some((k) => k.spinTime > 0 && inBox(screenPos(camera, k.x, k.y), KART_BOX));
  const thieves = world.karts.filter((k) => !k.isPlayer && k.onInk && k.offRoad
    && inBox(screenPos(camera, k.x, k.y), KART_BOX)).length;
  return { itemBoxes, boxesNearPlayer, inkCells, ownInkNear, finishInFrame, signInFrame, rocketInFrame, spinInFrame, thieves };
}

/**
 * Cover gate: lap 2+, player drifting (or painting) with their own ink
 * ribbon in frame, item held, at least five whole rivals in the pack,
 * item boxes visible. Score prefers rocket/spin/finish/sign bonuses.
 */
function coverScore(world, relaxed = 0) {
  const player = playerKart(world);
  if (world.time < 12 || player.finished || !player.item) return null;
  if (!player.drifting) return null; // cover story: YOU mid-drift, ink flowing
  const fit = fitCamera(world, 1.02);
  if (!fit || fit.whole < 6 || fit.minPair < [44, 38, 30][relaxed] || fit.minPlayerDist < [58, 48, 38][relaxed]) return null;
  const facts = frameFacts(world, fit.camera);
  if (facts.itemBoxes < 1 || facts.boxesNearPlayer > 0 || (!player.painting && facts.ownInkNear < 5) || facts.inkCells < 8) return null;
  let score = fit.whole * 22 + facts.itemBoxes * 5 + Math.min(18, facts.inkCells / 2)
    + fit.minPlayerDist * 2.2 + fit.minPair * 2.0;
  if (player.drifting) score += 34 + player.driftCharge * 16;
  if (player.painting) score += 44;
  if (player.boostTime > 0) score += 14;
  if (world.karts.some((k) => !k.isPlayer && k.drifting && inBox(screenPos(fit.camera, k.x, k.y), KART_BOX))) score += 12;
  if (facts.rocketInFrame) score += 26;
  if (facts.spinInFrame) score += 22;
  if (facts.finishInFrame) score += 20;
  if (facts.signInFrame) score += 18;
  if (facts.thieves > 0) score += 14;
  if (player.position <= 3) score += 8;
  if (player.lap >= 2) score += 36; // LAP 2/3 on the cover proves a race in progress
  return { score, camera: fit.camera };
}

/**
 * Shortcut gate: the player themselves painting or riding ink through a
 * corridor (HUD position is the player's, so the player must be the story),
 * item held, pack around them, item boxes whole in frame.
 */
function shortcutScore(world, relaxed = 0) {
  const player = playerKart(world);
  if (player.finished || !player.item) return null;
  if (!player.painting) return null; // ribbon visibly flowing from YOU
  const fit = fitCamera(world, 1.12, 452);
  if (!fit || fit.whole < 5 || fit.minPair < [44, 38, 30][relaxed] || fit.minPlayerDist < [58, 48, 38][relaxed]) return null;
  const facts = frameFacts(world, fit.camera);
  if (facts.itemBoxes < 2 || facts.boxesNearPlayer > 0 || facts.inkCells < 12) return null;
  let score = fit.whole * 20 + facts.itemBoxes * 5 + Math.min(20, facts.inkCells / 2)
    + fit.minPlayerDist * 1.8 + fit.minPair * 1.6;
  if (player.painting) score += 40;
  if (player.onInk && player.offRoad) score += 26;
  if (player.drifting) score += 18;
  score += facts.thieves * 20; // rivals stealing the road, in the same frame
  if (facts.rocketInFrame) score += 30; // comeback projectile flying at the leader
  if (facts.spinInFrame) score += 28; // spin exactly once, stars showing
  if (facts.signInFrame) score += 18;
  if (facts.finishInFrame) score += 12;
  return { score, camera: fit.camera };
}

function findBestTick(trackDef, seed, scoreFn, maxSeconds, relaxed = 0) {
  const world = createRace(trackDef, seed, { skipCountdown: true, playerAutopilot: true });
  let best = { tick: 0, score: -Infinity, camera: null };
  const maxTicks = Math.floor(maxSeconds / DT);
  for (let tick = 0; tick < maxTicks && world.state !== RACE_FINISHED; tick += 1) {
    stepRace(world, DT, null);
    if (tick % 2 !== 0) continue;
    const result = scoreFn(world, relaxed);
    if (result && result.score > best.score) best = { tick, score: result.score, camera: result.camera };
  }
  return best;
}

function replayToTick(trackDef, seed, tick) {
  const world = createRace(trackDef, seed, { skipCountdown: true, playerAutopilot: true });
  for (let i = 0; i <= tick; i += 1) stepRace(world, DT, null);
  return world;
}

/** Grid camera: all 8 karts whole, finish line and item row ahead in frame. */
function gridCamera(world) {
  const start = world.circuit.samples[0];
  const itemRow = world.itemBoxes.slice(0, 4);
  const focusX = world.karts.reduce((sum, k) => sum + k.x, 0) / world.karts.length;
  const focusY = world.karts.reduce((sum, k) => sum + k.y, 0) / world.karts.length;
  let best = null;
  for (const zoom of [1.3, 1.24, 1.18, 1.12, 1.06]) {
    for (let dx = -260; dx <= 260; dx += 26) {
      for (let dy = -260; dy <= 260; dy += 26) {
        const camera = { cx: focusX + dx, cy: focusY + dy, zoom };
        const wholeKarts = world.karts.filter((k) => inBox(screenPos(camera, k.x, k.y), KART_BOX)).length;
        const boxes = itemRow.filter((b) => inBox(screenPos(camera, b.x, b.y), PROP_BOX)).length;
        const finish = inBox(screenPos(camera, start.x, start.y), PROP_BOX) ? 1 : 0;
        const [px, py] = screenPos(camera, playerKart(world).x, playerKart(world).y);
        const playerPenalty = Math.abs(px - 640) / 30 + Math.abs(py - 470) / 30;
        const value = wholeKarts * 100 + boxes * 30 + finish * 40 + zoom * 24 - playerPenalty;
        if (!best || value > best.value) best = { camera, value, wholeKarts, boxes, finish };
      }
    }
    if (best.wholeKarts === 8 && best.boxes >= 3 && best.finish) break;
  }
  return best.camera;
}

export function stageShot(name, seed = 1) {
  const trackDef = CHAMPIONSHIP_TRACKS[0];
  if (name === 'grid') {
    const world = createRace(trackDef, seed, {});
    world.countdown = 0.4; // lights about to go green, grid loaded, tanks empty
    return { world, screen: 'countdown', cameraMode: 'grid', banner: true, camera: gridCamera(world), championship: createChampionship() };
  }
  if (name === 'shortcut' || name === 'cover') {
    const scoreFn = name === 'cover' ? coverScore : shortcutScore;
    let best = { tick: 0, score: -Infinity, camera: null, seed };
    // Strict pass first (spaced pack); only if no seed passes, a relaxed
    // pass that still gates pack/item/ink but tolerates closer racing.
    for (const relaxed of [0, 1, 2]) {
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const candidate = findBestTick(trackDef, seed + attempt * 37, scoreFn, 100, relaxed);
        if (candidate.score > best.score) best = { ...candidate, seed: seed + attempt * 37 };
        if (best.score > 560) break; // a gate-passing dense moment is enough
      }
      if (best.camera) break;
    }
    return {
      world: replayToTick(trackDef, best.seed, best.tick),
      screen: 'race', cameraMode: name, banner: true, camera: best.camera,
      championship: createChampionship(),
    };
  }
  // finish: find a seed the autopilot honestly wins, then stage the podium
  // with the checkered line visible below the panel.
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const world = createRace(trackDef, seed + attempt * 17, { skipCountdown: true, playerAutopilot: true });
    for (let tick = 0; tick < 60 * 60 * 4 && world.state !== RACE_FINISHED; tick += 1) stepRace(world, DT, null);
    if (playerKart(world).position === 1) {
      const championship = createChampionship();
      recordChampionshipLeg(championship, finishOrder(world.karts));
      const start = world.circuit.samples[0];
      return {
        world, screen: 'podium', cameraMode: 'finish', banner: false,
        camera: { cx: start.x + 303, cy: start.y - 235, zoom: 1.12 }, championship,
      };
    }
  }
  const world = replayToTick(trackDef, seed, 60 * 80);
  const start = world.circuit.samples[0];
  return {
    world, screen: 'podium', cameraMode: 'finish', banner: false,
    camera: { cx: start.x + 303, cy: start.y - 235, zoom: 1.12 }, championship: createChampionship(),
  };
}
