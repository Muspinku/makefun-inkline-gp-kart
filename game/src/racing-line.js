// The racing line worth learning: rubbered-in apex marks on the asphalt and
// an apex ghost the AI aims for. Offset leans inside the bend ahead, so the
// fast way round is visible, learnable, and contestable.

import { pointAhead } from './track.js';

/** The point a driver aims at: ahead on the centreline, shifted to the apex. */
export function apexGhostTarget(circuit, index, lookAhead, personalBias = 0) {
  const ahead = pointAhead(circuit, index, lookAhead, 0);
  const offset = Math.max(-70, Math.min(70, racingLineOffsetAt(circuit, index + lookAhead) + personalBias));
  return pointAhead(circuit, index, lookAhead, offset);
}

export function racingLineOffsetAt(circuit, index) {
  return circuit.samples[((index % circuit.count) + circuit.count) % circuit.count].racingOffset;
}

/** Apex marker positions for rendering the rubbered racing line. */
export function apexGhostMarks(circuit) {
  const marks = [];
  for (let i = 0; i < circuit.count; i += 9) {
    const p = pointAhead(circuit, i, 0, racingLineOffsetAt(circuit, i));
    marks.push({ x: p.x, y: p.y, angle: p.angle, strength: Math.min(1, Math.abs(circuit.samples[i].curvature) * 2.2 + 0.25) });
  }
  return marks;
}
