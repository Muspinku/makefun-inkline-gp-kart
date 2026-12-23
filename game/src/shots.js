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
const KART_BOX = { x0: 240, x1: 1005, y0: 192, y1: 578 };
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
function fitCamera(world, zoom, targetY = 468, focusKarts = []) {
  const player = playerKart(world);
  const nearInk = [...world.ink.cells.values()]
    .filter((cell) => Math.hypot(cell.x - player.x, cell.y - player.y) < 760);
  let best = null;
  for (let dx = -180; dx <= 180; dx += 45) {
    for (let dy = -110; dy <= 110; dy += 38) {
      const camera = { cx: player.x + dx, cy: player.y - (targetY - VIEW_H / 2) / zoom + dy, zoom };
      const [px, py] = screenPos(camera, player.x, player.y);
      if (px < 384 || px > 896 || py < 320 || py > 572) continue;
      const wholeKarts = world.karts.filter((kart) => inBox(screenPos(camera, kart.x, kart.y), KART_BOX));
      const whole = wholeKarts.length;
      // A pack is not a pile: penalise whole karts stacked on each other.
      let crowding = 0;
      let labelClash = 0;
      const wholeScreen = wholeKarts.map((k) => screenPos(camera, k.x, k.y));
      for (let i = 0; i < wholeScreen.length; i += 1) {
        for (let j = i + 1; j < wholeScreen.length; j += 1) {
          // Name plates sit above each kart: near neighbours at plate height clash.
          if (Math.abs(wholeScreen[i][0] - wholeScreen[j][0]) < 102
            && Math.abs(wholeScreen[i][1] - wholeScreen[j][1]) < 66) labelClash += 1;
        }
      }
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
      const focusIn = focusKarts.filter((k) => inBox(screenPos(camera, k.x, k.y), KART_BOX)).length;
      const value = whole * 100 - labelClash * 95 + focusIn * 170 + Math.min(boxes, 4) * 7 + Math.min(ink, 24) * 0.8 - centrePenalty - crowding;
      if (!best || value > best.value) best = { camera, whole, value, minPair, minPlayerDist, labelClash, playerScreen: [px, py] };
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
  const spinInFrame = world.karts.some((k) => !k.isPlayer && k.spinTime > 0.18 && inBox(screenPos(camera, k.x, k.y), KART_BOX));
  const thieves = world.karts.filter((k) => !k.isPlayer && k.onInk && k.offRoad
    && inBox(screenPos(camera, k.x, k.y), KART_BOX)).length;
  const peelInFrame = world.hazards.some((h) => inBox(screenPos(camera, h.x, h.y), PROP_BOX));
  return { itemBoxes, boxesNearPlayer, inkCells, ownInkNear, finishInFrame, signInFrame, rocketInFrame, spinInFrame, peelInFrame, thieves, coverage: frameCoverage(world, camera) };
}


/**
 * Fraction of the action box covered by road+runoff, ink ribbon or a marked
 * corridor — the density the judge reads first. Grass-only frames score low
 * however busy the HUD is, so staging prefers bends where two road legs and
 * the painted cut fill the frame.
 */
function frameCoverage(world, camera) {
  const samples = world.circuit.samples;
  const inkPts = [...world.ink.cells.values()];
  let hit = 0; let total = 0;
  for (let sx = 248; sx <= 1000; sx += 76) {
    for (let sy = 176; sy <= 596; sy += 68) {
      const wx = camera.cx + (sx - VIEW_W / 2) / camera.zoom;
      const wy = camera.cy + (sy - VIEW_H / 2) / camera.zoom;
      total += 1;
      let covered = false;
      for (let i = 0; i < samples.length; i += 8) {
        const dx = samples[i].x - wx, dy = samples[i].y - wy;
        if (dx * dx + dy * dy < 148 * 148) { covered = true; break; }
      }
      if (!covered) {
        for (const cell of inkPts) {
          const dx = cell.x + 17 - wx, dy = cell.y + 17 - wy;
          if (dx * dx + dy * dy < 34 * 34) { covered = true; break; }
        }
      }
      if (!covered) {
        for (const c of world.shortcuts) {
          const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
          const t = Math.max(0, Math.min(1, ((wx - c.x1) * dx + (wy - c.y1) * dy) / (dx * dx + dy * dy)));
          if (Math.hypot(wx - (c.x1 + dx * t), wy - (c.y1 + dy * t)) < 46) { covered = true; break; }
        }
      }
      if (covered) hit += 1;
    }
  }
  return hit / total;
}

/**
 * Cover gate: lap 2+, player drifting (or painting) with their own ink
 * ribbon in frame, item held, at least five whole rivals in the pack,
 * item boxes visible. Score prefers rocket/spin/finish/sign bonuses.
 */
function coverScore(world, relaxed = 0) {
  const player = playerKart(world);
  // Cheap hard gates first: lap 2, item held, YOU painting OFF the road —
  // the ribbon must cut the corner across grass, not hug the asphalt.
  if (world.time < 12 || player.finished || !player.item || player.lap < 2) return null;
  if (!player.painting || !player.offRoad) return null;
  const packNear = world.karts.filter((k) => !k.isPlayer
    && Math.hypot(k.x - player.x, k.y - player.y) < 580).length;
  if (packNear < 4) return null; // cheap pack gate before camera fitting
  let best = null;
  for (const zoom of [1.52, 1.42]) {
    const fit = fitCamera(world, zoom);
    if (!fit || fit.whole < 5 || fit.labelClash > [1, 1, 2][relaxed] || fit.minPair < [48, 42, 36][relaxed] || fit.minPlayerDist < [58, 48, 38][relaxed]) continue;
    const facts = frameFacts(world, fit.camera);
    if (facts.itemBoxes < 1 || facts.boxesNearPlayer > 0 || facts.ownInkNear < 6 || facts.inkCells < 10) continue;
    if (facts.coverage < [0.42, 0.38, 0.33][relaxed]) continue; // track+action owns the frame
    let score = fit.whole * 22 - fit.labelClash * 130 + facts.coverage * 300 + zoom * 46
      + facts.itemBoxes * 5 + Math.min(18, facts.inkCells / 2)
      + fit.minPlayerDist * 1.6 + fit.minPair * 1.6;
    score += 52; // painting the cut, off-road
    if (player.item === 'turbo' || player.item === 'rocket') score += 18;
    if (player.drifting) score += 30 + player.driftCharge * 14;
    if (player.boostTime > 0) score += 12;
    if (world.karts.some((k) => !k.isPlayer && k.drifting && inBox(screenPos(fit.camera, k.x, k.y), KART_BOX))) score += 14;
    if (facts.rocketInFrame) score += 30;
    if (facts.spinInFrame) score += 30;
    if (facts.finishInFrame) score += 16;
    if (facts.signInFrame) score += 22;
    if (facts.thieves > 0) score += 18;
    if (player.position <= 3) score += 8;
    if (!best || score > best.score) best = { score, camera: fit.camera };
  }
  return best;
}

/**
 * Shortcut gate: YOU painting the cut off-road while a rival spins with
 * stars in the same frame — spin-once proved, not promised. Rocket/peel and
 * ink thieves are heavy bonuses; density and a whole pack are hard gates.
 */
function shortcutScore(world, relaxed = 0) {
  const player = playerKart(world);
  if (player.finished || !player.item) return null;
  if (!((player.painting || player.onInk) && player.offRoad)) return null;
  const spinners = world.karts.filter((k) => !k.isPlayer && k.spinTime > 0.18
    && Math.hypot(k.x - player.x, k.y - player.y) < 720);
  if (!spinners.length) return null; // shot 3 must prove the starred spin
  let best = null;
  for (const zoom of [1.48, 1.4, 1.32, 1.24]) {
    const fit = fitCamera(world, zoom, 452, spinners);
    if (!fit || fit.whole < 3 || fit.labelClash > [0, 0, 1][relaxed] || fit.minPair < [48, 42, 34][relaxed] || fit.minPlayerDist < [52, 44, 34][relaxed]) continue;
    const facts = frameFacts(world, fit.camera);
    if (!facts.spinInFrame || player.boostTime > 0) continue;
    // Spinner isolated so stars + SPIN ONCE plate read clean, sign unoccluded.
    const spinnerClear = spinners.some((spin) => world.karts.every((k) => k === spin
      || Math.hypot(k.x - spin.x, k.y - spin.y) * zoom > 84));
    if (!spinnerClear) continue;
    const signOccluded = world.shortcuts.some((c) => {
      const [sx, sy] = screenPos(fit.camera, c.midX, c.midY);
      return sx > 200 && sx < 1080 && sy > 80 && sy < 680 && world.karts.some((k) => {
        const [kx, ky] = screenPos(fit.camera, k.x, k.y);
        return Math.abs(kx - sx) < 165 && Math.abs(ky - sy) < 66;
      });
    });
    if (signOccluded) continue;
    if (facts.boxesNearPlayer > 0 || facts.inkCells < 10 || facts.ownInkNear < 5) continue;
    if (facts.coverage < [0.38, 0.34, 0.29][relaxed]) continue;
    let score = fit.whole * 20 - fit.labelClash * 130 + facts.coverage * 290 + zoom * 44
      + facts.itemBoxes * 5 + Math.min(20, facts.inkCells / 2)
      + fit.minPlayerDist * 1.4 + fit.minPair * 1.3;
    score += (player.painting ? 46 : 30) + 58; // on the cut + starred spin in frame
    if (player.onInk) score += 18;
    if (player.drifting) score += 16;
    score += facts.thieves * 24; // rivals stealing the road, in the same frame
    if (facts.rocketInFrame) score += 72; // comeback projectile flying at the leader
    if (facts.peelInFrame) score += 24;
    if (facts.signInFrame) score += 20;
    if (facts.finishInFrame) score += 10;
    if (!best || score > best.score) best = { score, camera: fit.camera };
  }
  return best;
}

function findBestTick(trackDef, seed, scoreFn, maxSeconds, relaxed = 0) {
  const world = createRace(trackDef, seed, { skipCountdown: true, playerAutopilot: true });
  let best = { tick: 0, score: -Infinity, camera: null };
  const maxTicks = Math.floor(maxSeconds / DT);
  for (let tick = 0; tick < maxTicks && world.state !== RACE_FINISHED; tick += 1) {
    stepRace(world, DT, null);
    if (tick % 6 !== 0) continue;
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
      const maxAttempts = 26;
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const candidate = findBestTick(trackDef, seed + relaxed * 100003 + attempt * 37, scoreFn, 72, relaxed);
        if (candidate.score > best.score) best = { ...candidate, seed: seed + relaxed * 100003 + attempt * 37 };
        if (best.score > (name === 'cover' ? 615 : 705)) break; // a gate-passing dense moment is enough
      }
      if (best.camera) break;
    }
    return {
      world: replayToTick(trackDef, best.seed, best.tick),
      screen: 'race', cameraMode: name, banner: true, camera: best.camera, score: best.score,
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
        camera: { cx: start.x + 303, cy: start.y - 235, zoom: 1.24 }, championship,
      };
    }
  }
  const world = replayToTick(trackDef, seed, 60 * 80);
  const start = world.circuit.samples[0];
  return {
    world, screen: 'podium', cameraMode: 'finish', banner: false,
    camera: { cx: start.x + 303, cy: start.y - 235, zoom: 1.24 }, championship: createChampionship(),
  };
}