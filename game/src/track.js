// Circuit geometry: a closed Catmull-Rom centreline sampled once, then every
// question the race asks — nearest point, racing line, grid slot, item row —
// is answered from those samples. No DOM here; the headless sim imports this.

import { CENTERLINE_SAMPLES, TRACK_HALF_WIDTH } from './config.js';

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildCircuit(trackDef) {
  const pts = trackDef.points;
  const samples = [];
  const perSegment = Math.max(8, Math.floor(CENTERLINE_SAMPLES / pts.length));
  for (let s = 0; s < pts.length; s += 1) {
    const p0 = pts[(s - 1 + pts.length) % pts.length];
    const p1 = pts[s];
    const p2 = pts[(s + 1) % pts.length];
    const p3 = pts[(s + 2) % pts.length];
    for (let i = 0; i < perSegment; i += 1) {
      const [x, y] = catmullRomPoint(p0, p1, p2, p3, i / perSegment);
      samples.push({ x, y, angle: 0, curvature: 0, racingOffset: 0 });
    }
  }
  const n = samples.length;
  let length = 0;
  for (let i = 0; i < n; i += 1) {
    const a = samples[i], b = samples[(i + 1) % n];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  // Curvature from heading change, smoothed; the racing line leans to the
  // inside of the bend ahead so AI karts visibly take a line, not the middle.
  for (let i = 0; i < n; i += 1) {
    let turn = 0;
    for (let k = 0; k < 14; k += 1) {
      const a = samples[(i + k) % n].angle, b = samples[(i + k + 1) % n].angle;
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      turn += d;
    }
    samples[i].curvature = turn;
    samples[i].racingOffset = Math.max(-58, Math.min(58, turn * 150));
  }
  const bounds = samples.reduce((acc, s) => ({
    minX: Math.min(acc.minX, s.x), maxX: Math.max(acc.maxX, s.x),
    minY: Math.min(acc.minY, s.y), maxY: Math.max(acc.maxY, s.y),
  }), { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9 });
  return { def: trackDef, samples, count: n, length, bounds, halfWidth: TRACK_HALF_WIDTH };
}

/** Nearest centreline sample to (x,y), searching a window around `hint`. */
export function nearestSample(circuit, x, y, hint = -1) {
  const { samples, count } = circuit;
  let best = 0, bestDist = Infinity;
  const scan = (i) => {
    const s = samples[((i % count) + count) % count];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDist) { bestDist = d; best = ((i % count) + count) % count; }
  };
  if (hint >= 0) { for (let k = -70; k <= 70; k += 1) scan(hint + k); }
  else { for (let i = 0; i < count; i += 2) scan(i); for (let k = -3; k <= 3; k += 1) scan(best + k); }
  const s = samples[best];
  const lateral = (x - s.x) * -Math.sin(s.angle) + (y - s.y) * Math.cos(s.angle);
  return { index: best, distance: Math.sqrt(bestDist), lateral, sample: s };
}

/** Point `ahead` samples past `index`, shifted sideways by `offset`. */
export function pointAhead(circuit, index, ahead, offset = 0) {
  const s = circuit.samples[(((index + ahead) % circuit.count) + circuit.count) % circuit.count];
  return {
    x: s.x - Math.sin(s.angle) * offset,
    y: s.y + Math.cos(s.angle) * offset,
    angle: s.angle, curvature: s.curvature, index: (index + ahead) % circuit.count,
  };
}

/** Starting grid: two staggered columns behind the start/finish line (index 0). */
export function gridSlot(circuit, slot) {
  const row = Math.floor(slot / 2);
  const column = slot % 2 === 0 ? -42 : 42;
  const back = 26 + row * 13;
  return pointAhead(circuit, circuit.count - back, 0, column);
}

/** Item-box rows spaced around the lap, four boxes abreast so a pack can feed. */
export function itemBoxRows(circuit) {
  const rows = [];
  for (const fraction of [0.018, 0.38, 0.71]) {
    const index = Math.floor(fraction * circuit.count);
    for (const offset of [-63, -21, 21, 63]) {
      const p = pointAhead(circuit, index, 0, offset);
      rows.push({ x: p.x, y: p.y, index, active: true, respawnAt: 0 });
    }
  }
  return rows;
}

/** Boost pads on the racing line exiting the two sharpest bends. */
export function boostPads(circuit) {
  const pads = [];
  const sorted = circuit.samples.map((s, i) => [Math.abs(s.curvature), i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of sorted) {
    if (pads.some((p) => Math.min(Math.abs(p.index - i), circuit.count - Math.abs(p.index - i)) < circuit.count / 5)) continue;
    const p = pointAhead(circuit, i, 26, circuit.samples[i].racingOffset * 0.6);
    pads.push({ x: p.x, y: p.y, angle: p.angle, index: i });
    if (pads.length >= 3) break;
  }
  return pads;
}
