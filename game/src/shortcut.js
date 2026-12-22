// The shortcut system, INKLINE's signature: drift fills the ink tank, ink
// paints a fast road over grass anywhere you dare, and every rival may steal
// that road until the ink dries in 25 seconds. Two marked shortcut corridors
// per track show where a painted cut pays most — narrow, tempting, risky.

import { INK_CELL_SIZE, INK_DRY_SECONDS } from './config.js';

/**
 * Lay a 2x2 brush of ink road under a kart; returns fresh cells laid.
 * Each cell remembers the painter's heading so the renderer can draw the
 * road as one smooth ribbon with direction arrows, not a grid of tiles.
 */
export function paintShortcutRoad(field, x, y, colour, ownerName, now, angle = 0) {
  let laid = 0;
  for (const dx of [-INK_CELL_SIZE / 2, INK_CELL_SIZE / 2]) {
    for (const dy of [-INK_CELL_SIZE / 2, INK_CELL_SIZE / 2]) {
      const key = inkKey(x + dx, y + dy);
      if (!field.cells.has(key)) laid += 1;
      field.cells.set(key, {
        x: Math.floor((x + dx) / INK_CELL_SIZE) * INK_CELL_SIZE,
        y: Math.floor((y + dy) / INK_CELL_SIZE) * INK_CELL_SIZE,
        colour, owner: ownerName, dryAt: now + INK_DRY_SECONDS, angle,
      });
    }
  }
  field.paintedTotal += laid;
  return laid;
}

/** Is a kart inside a shortcut corridor, and how far along the cut is it? */
export function shortcutGate(corridor, x, y) {
  const dx = corridor.x2 - corridor.x1, dy = corridor.y2 - corridor.y1;
  const lengthSq = dx * dx + dy * dy;
  const t = Math.max(0, Math.min(1, ((x - corridor.x1) * dx + (y - corridor.y1) * dy) / lengthSq));
  const px = corridor.x1 + dx * t, py = corridor.y1 + dy * t;
  return { inside: Math.hypot(x - px, y - py) < 78, along: t };
}

function inkKey(x, y) {
  return `${Math.floor(x / INK_CELL_SIZE)},${Math.floor(y / INK_CELL_SIZE)}`;
}

export function createInkField() {
  return { cells: new Map(), paintedTotal: 0 };
}

export function inkRoadAt(field, x, y, now) {
  const cell = field.cells.get(inkKey(x, y));
  return cell && cell.dryAt > now ? cell : null;
}

export function pruneDryInk(field, now) {
  for (const [key, cell] of field.cells) if (cell.dryAt <= now) field.cells.delete(key);
}

/**
 * Two shortcut corridors per circuit: pairs of centreline points far apart in
 * race progress but close across the infield, where a painted cut saves most.
 */
export function shortcutCorridors(circuit) {
  const { samples, count } = circuit;
  const candidates = [];
  for (let i = 0; i < count; i += 6) {
    for (let j = i + count * 0.11; j < i + count * 0.45; j += 6) {
      const a = samples[i], b = samples[Math.floor(j) % count];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const progressSaved = (j - i) / count;
      if (dist > 300 && dist < 1150) candidates.push({ from: i, to: Math.floor(j) % count, a, b, dist, score: progressSaved * 1600 - dist });
    }
  }
  candidates.sort((p, q) => q.score - p.score);
  const chosen = [];
  for (const c of candidates) {
    const clash = chosen.some((o) => Math.min(Math.abs(o.from - c.from), count - Math.abs(o.from - c.from)) < count / 5);
    if (!clash) chosen.push(c);
    if (chosen.length >= 2) break;
  }
  return chosen.map((c, i) => ({
    id: i + 1, fromIndex: c.from, toIndex: c.to,
    x1: c.a.x, y1: c.a.y, x2: c.b.x, y2: c.b.y,
    midX: (c.a.x + c.b.x) / 2, midY: (c.a.y + c.b.y) / 2,
    label: `INK SHORTCUT ${i + 1}`,
  }));
}
