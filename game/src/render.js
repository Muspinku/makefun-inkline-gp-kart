// World rendering: harbour water and dockside props layered to the kerb,
// kerbed asphalt with hard clear edges, rubbered racing line, checkered
// finish, grid slots, dashed ink-shortcut corridors, painted ink roads as
// one smooth ribbon with direction arrows, item boxes that read before you
// hit them, boost pads, rockets and peels. Any text that would be sliced
// by the frame edge is not drawn at all — no half-words, ever.

import { INK_CELL_SIZE, ITEM_DEFS } from './config.js';
import { drawAllKarts } from './karts.js';
import { apexGhostMarks } from './racing-line.js';
import { pointAhead } from './track.js';

/** Draw the whole world for one frame. Camera is {x, y, width, height, zoom}. */
export function drawWorld(ctx, world, camera, time, skidMarks) {
  drawGround(ctx, world, camera);
  drawShortcutCorridors(ctx, world, camera, time);
  drawRoad(ctx, world, camera);
  drawScenery(ctx, world, camera, time);
  drawInkRoads(ctx, world, camera);
  drawShortcutSigns(ctx, world, camera);
  if (skidMarks) {
    ctx.save();
    ctx.strokeStyle = 'rgba(10,10,16,0.55)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const mark of skidMarks) {
      ctx.beginPath();
      ctx.moveTo(mark.x1 - camera.x, mark.y1 - camera.y);
      ctx.lineTo(mark.x2 - camera.x, mark.y2 - camera.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  drawStartFinishAndGrid(ctx, world, camera);
  drawItemBoxesAndPads(ctx, world, camera, time);
  drawProjectilesAndHazards(ctx, world, camera, time);
  drawAllKarts(ctx, world.karts, camera, time);
}

/** True when a box centred at (x, y) sits wholly inside the frame. */
function whollyInFrame(camera, x, y, halfW, halfH) {
  if (x - halfW < 6 || y - halfH < 6 || x + halfW > camera.width - 6 || y + halfH > camera.height - 6) return false;
  // Also clear of the HUD: banner/countdown up top, meters below, towers aside.
  const sx = x * (camera.zoom || 1), sy = y * (camera.zoom || 1);
  return sx > 228 && sx < 1052 && sy > 126 && sy < 642;
}

function hashCell(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function drawGround(ctx, world, camera) {
  const def = world.trackDef;
  ctx.fillStyle = def.grass;
  ctx.fillRect(0, 0, camera.width, camera.height);
  const cell = 96;
  const startX = Math.floor(camera.x / cell) * cell;
  const startY = Math.floor(camera.y / cell) * cell;
  for (let gx = startX; gx < camera.x + camera.width + cell; gx += cell) {
    for (let gy = startY; gy < camera.y + camera.height + cell; gy += cell) {
      if (((gx / cell + gy / cell) & 1) === 0) {
        ctx.fillStyle = def.grassDark;
        ctx.fillRect(gx - camera.x, gy - camera.y, cell, cell);
      }
    }
  }
  // Harbour water inlets: broad blue patches with wave marks, so the infield
  // reads as a dockyard the track threads through, not empty lawn.
  const patch = 430;
  const px0 = Math.floor(camera.x / patch) * patch;
  const py0 = Math.floor(camera.y / patch) * patch;
  for (let gx = px0; gx < camera.x + camera.width + patch; gx += patch) {
    for (let gy = py0; gy < camera.y + camera.height + patch; gy += patch) {
      if (hashCell(gx / patch * 7 + 3, gy / patch * 7 + 11) > 0.34) continue;
      const cx = gx + patch / 2 - camera.x, cy = gy + patch / 2 - camera.y;
      ctx.save();
      ctx.fillStyle = def.water || '#219ebc';
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, patch * 0.46, patch * 0.34, hashCell(gx, gy) * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.65;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 3;
      for (let w = 0; w < 5; w += 1) {
        const wx = cx - 130 + hashCell(gx + w, gy) * 260;
        const wy = cy - 80 + hashCell(gx, gy + w) * 160;
        ctx.beginPath();
        ctx.arc(wx, wy, 22, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

const CONTAINER_COLOURS = ['#e63946', '#118ab2', '#f77f00', '#06d6a0', '#9d4edd', '#ffd23f'];

function drawScenery(ctx, world, camera, time) {
  const cell = 124;
  const startX = Math.floor(camera.x / cell) * cell;
  const startY = Math.floor(camera.y / cell) * cell;
  for (let gx = startX; gx < camera.x + camera.width + cell; gx += cell) {
    for (let gy = startY; gy < camera.y + camera.height + cell; gy += cell) {
      const roll = hashCell(gx / cell, gy / cell);
      const x = gx + roll * 92 - camera.x;
      const y = gy + hashCell(gy / cell, gx / cell) * 92 - camera.y;
      const worldX = x + camera.x, worldY = y + camera.y;
      // Props hug the kerb but never sit on asphalt or a shortcut corridor.
      let blocked = false;
      for (let i = 0; i < world.circuit.count; i += 8) {
        const s = world.circuit.samples[i];
        if (Math.hypot(s.x - worldX, s.y - worldY) < world.circuit.halfWidth + 40) { blocked = true; break; }
      }
      if (!blocked) {
        for (const corridor of world.shortcuts) {
          const dx = corridor.x2 - corridor.x1, dy = corridor.y2 - corridor.y1;
          const t = Math.max(0, Math.min(1, ((worldX - corridor.x1) * dx + (worldY - corridor.y1) * dy) / (dx * dx + dy * dy)));
          if (Math.hypot(worldX - (corridor.x1 + dx * t), worldY - (corridor.y1 + dy * t)) < 92) { blocked = true; break; }
        }
      }
      if (blocked) continue;
      ctx.save();
      ctx.strokeStyle = '#101018';
      if (roll < 0.34) {
        // Tree: trunk, three canopy blobs, dark outline.
        ctx.fillStyle = '#6f4e37';
        ctx.fillRect(x - 4, y + 8, 8, 18);
        ctx.lineWidth = 2.5;
        for (const [dx, dy, r] of [[0, -16, 26], [-18, 0, 19], [18, 0, 19]]) {
          ctx.fillStyle = roll < 0.15 ? '#2d6a4f' : '#40916c';
          ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      } else if (roll < 0.5) {
        // Shipping container: ribbed box in a harbour colour, stacked pair.
        const colour = CONTAINER_COLOURS[Math.floor(roll * 60) % CONTAINER_COLOURS.length];
        ctx.translate(x, y);
        ctx.rotate((hashCell(gy, gx) - 0.5) * 0.5);
        for (const [ox, oy, c] of [[6, 8, '#343a40'], [0, 0, colour]]) {
          ctx.fillStyle = c;
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.roundRect(ox - 44, oy - 20, 88, 40, 5); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = 'rgba(16,16,24,0.45)';
          ctx.lineWidth = 3;
          for (let rib = -32; rib <= 32; rib += 11) {
            ctx.beginPath(); ctx.moveTo(ox + rib, oy - 17); ctx.lineTo(ox + rib, oy + 17); ctx.stroke();
          }
          ctx.strokeStyle = '#101018';
        }
      } else if (roll < 0.68) {
        // Crates and barrels on the dock.
        ctx.lineWidth = 2.5;
        for (const [dx, dy, s] of [[-24, 2, 34], [8, -8, 40], [2, 20, 30]]) {
          ctx.fillStyle = '#c08552';
          ctx.beginPath(); ctx.roundRect(x + dx, y + dy, s, s, 3); ctx.fill(); ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x + dx, y + dy); ctx.lineTo(x + dx + s, y + dy + s);
          ctx.moveTo(x + dx + s, y + dy); ctx.lineTo(x + dx, y + dy + s);
          ctx.stroke();
        }
        for (const dx of [44, 62]) {
          ctx.fillStyle = dx === 44 ? '#118ab2' : '#e63946';
          ctx.beginPath(); ctx.ellipse(x + dx, y + 22, 11, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      } else if (roll < 0.8) {
        // Tire stack.
        for (let i = 0; i < 3; i += 1) {
          ctx.fillStyle = i % 2 ? '#f1faee' : '#e63946';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(x, y - i * 11, 24, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#22223b';
          ctx.beginPath(); ctx.ellipse(x, y - i * 11, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
        }
      } else if (roll < 0.9) {
        // Cone cluster.
        for (const dx of [-22, 0, 22]) {
          ctx.fillStyle = '#fb8500';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + dx, y - 20); ctx.lineTo(x + dx - 10, y + 12); ctx.lineTo(x + dx + 10, y + 12);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + dx - 6, y - 2, 12, 5);
        }
      } else {
        // Flag pole with bunting: colour and motion, no words to slice.
        ctx.fillStyle = '#343a40';
        ctx.fillRect(x - 3, y - 44, 6, 72);
        const wave = Math.sin(time * 5 + gx) * 4;
        ctx.fillStyle = CONTAINER_COLOURS[Math.floor(roll * 90) % CONTAINER_COLOURS.length];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 3, y - 44);
        ctx.quadraticCurveTo(x + 30, y - 40 + wave, x + 52, y - 32 + wave);
        ctx.quadraticCurveTo(x + 28, y - 26 + wave, x + 3, y - 22);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        for (let i = 0; i < 4; i += 1) {
          ctx.fillStyle = CONTAINER_COLOURS[(i + Math.floor(roll * 40)) % CONTAINER_COLOURS.length];
          const bx = x + 8 + i * 15, by = y - 14 + i * 3 + Math.sin(time * 5 + i) * 2;
          ctx.beginPath();
          ctx.moveTo(bx, by); ctx.lineTo(bx + 13, by + 2); ctx.lineTo(bx + 6, by + 15);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
    }
  }
}

function strokeCentreline(ctx, world, camera, width, style, offset = 0, dash = null) {
  const { samples, count } = world.circuit;
  ctx.save();
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  for (let i = 0; i <= count; i += 3) {
    const s = samples[i % count];
    const x = s.x - Math.sin(s.angle) * offset - camera.x;
    const y = s.y + Math.cos(s.angle) * offset - camera.y;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawRoad(ctx, world, camera) {
  const def = world.trackDef;
  const half = world.circuit.halfWidth;
  const { samples, count } = world.circuit;
  ctx.save();
  ctx.lineCap = 'butt';
  for (let i = 0; i < count; i += 6) {
    const a = samples[i], b = samples[(i + 6) % count];
    ctx.strokeStyle = (i / 6) % 2 === 0 ? def.kerbA : def.kerbB;
    ctx.lineWidth = half * 2 + 26;
    ctx.beginPath();
    ctx.moveTo(a.x - camera.x, a.y - camera.y);
    ctx.lineTo(b.x - camera.x, b.y - camera.y);
    ctx.stroke();
  }
  ctx.restore();
  strokeCentreline(ctx, world, camera, half * 2, def.road);
  strokeCentreline(ctx, world, camera, 7, '#ffffff', half - 5);
  strokeCentreline(ctx, world, camera, 7, '#ffffff', -half + 5);
  strokeCentreline(ctx, world, camera, 6, 'rgba(255,255,255,0.55)', 0, [34, 30]);
  // Rubbered racing line: dark apex marks worth learning.
  ctx.save();
  ctx.fillStyle = 'rgba(12,12,20,0.34)';
  for (const mark of apexGhostMarks(world.circuit)) {
    const x = mark.x - camera.x, y = mark.y - camera.y;
    if (x < -60 || y < -60 || x > camera.width + 60 || y > camera.height + 60) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(mark.angle);
    ctx.globalAlpha = 0.35 + mark.strength * 0.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawStartFinishAndGrid(ctx, world, camera) {
  const start = pointAhead(world.circuit, 0, 0, 0);
  const x = start.x - camera.x, y = start.y - camera.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(start.angle);
  const half = world.circuit.halfWidth;
  const square = 24;
  for (let row = 0; row < 2; row += 1) {
    for (let col = -half; col < half; col += square) {
      ctx.fillStyle = ((col / square + row) & 1) === 0 ? '#101018' : '#ffffff';
      ctx.fillRect(row * square - square, col, square, square);
    }
  }
  ctx.restore();
  // Gantry banner over the line, only when the whole sign fits the frame.
  if (whollyInFrame(camera, x, y, 170, 86)) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(start.angle + Math.PI / 2);
    ctx.fillStyle = '#101018';
    ctx.fillRect(-half - 16, -7, 12, 14);
    ctx.fillRect(half + 4, -7, 12, 14);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#101018'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-150, -64, 300, 42, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#101018';
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🏁 START / FINISH', 0, -42);
    ctx.restore();
  }
  // Grid slot outlines behind the line.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  for (let slot = 0; slot < world.karts.length; slot += 1) {
    const row = Math.floor(slot / 2);
    const pose = pointAhead(world.circuit, world.circuit.count - (26 + row * 13), 0, slot % 2 === 0 ? -42 : 42);
    ctx.save();
    ctx.translate(pose.x - camera.x, pose.y - camera.y);
    ctx.rotate(pose.angle);
    ctx.strokeRect(-26, -20, 52, 40);
    ctx.restore();
  }
  ctx.restore();
}

function drawShortcutCorridors(ctx, world, camera, time) {
  for (const corridor of world.shortcuts) {
    const x1 = corridor.x1 - camera.x, y1 = corridor.y1 - camera.y;
    const x2 = corridor.x2 - camera.x, y2 = corridor.y2 - camera.y;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.strokeStyle = 'rgba(0,245,212,0.16)';
    ctx.lineWidth = 112;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = '#00f5d4';
    ctx.lineWidth = 5;
    ctx.setLineDash([22, 16]);
    ctx.lineDashOffset = -time * 60;
    for (const side of [-58, 58]) {
      const ox = -Math.sin(angle) * side, oy = Math.cos(angle) * side;
      ctx.beginPath(); ctx.moveTo(x1 + ox, y1 + oy); ctx.lineTo(x2 + ox, y2 + oy); ctx.stroke();
    }
    ctx.setLineDash([]);
    // Direction chevrons marching along the cut.
    const length = Math.hypot(x2 - x1, y2 - y1);
    ctx.fillStyle = 'rgba(0,245,212,0.85)';
    for (let d = 90; d < length - 40; d += 150) {
      const cx = x1 + Math.cos(angle) * d, cy = y1 + Math.sin(angle) * d;
      if (!whollyInFrame(camera, cx, cy, 26, 26)) continue;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(20, 0); ctx.lineTo(-12, -17); ctx.lineTo(-4, 0); ctx.lineTo(-12, 17);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

/**
 * Painted ink as one smooth ribbon per painter: cells in paint order become
 * a round-joined stroked path with a hard dark edge, white chevrons show
 * the direction, and the road fades as it dries. No tiles, no Tetris.
 */
function drawInkRoads(ctx, world, camera) {
  const byOwner = new Map();
  for (const cell of world.ink.cells.values()) {
    if (!byOwner.has(cell.owner)) byOwner.set(cell.owner, []);
    byOwner.get(cell.owner).push(cell);
  }
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const rawCells of byOwner.values()) {
    rawCells.sort((a, b) => a.dryAt - b.dryAt);
    // Collapse each tick's 2x2 brush to its centroid: the ribbon centreline.
    const cells = [];
    for (const cell of rawCells) {
      const bucket = Math.round(cell.dryAt * 60);
      const last = cells[cells.length - 1];
      if (last && last.bucket === bucket) {
        last.x = (last.x * last.n + cell.x) / (last.n + 1);
        last.y = (last.y * last.n + cell.y) / (last.n + 1);
        last.n += 1;
      } else {
        cells.push({ ...cell, bucket, n: 1 });
      }
    }
    for (const pass of [{ width: 50, style: '#101018', alpha: 0.72 }, { width: 40, style: null, alpha: 0.94 }]) {
      ctx.strokeStyle = pass.style || cells[0].colour;
      ctx.lineWidth = pass.width;
      ctx.globalAlpha = pass.alpha;
      let prev = null;
      ctx.beginPath();
      for (const cell of cells) {
        const x = cell.x + INK_CELL_SIZE / 2 - camera.x;
        const y = cell.y + INK_CELL_SIZE / 2 - camera.y;
        // Break the path between separate paintings by the same kart.
        if (!prev || Math.hypot(x - prev[0], y - prev[1]) > 96) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        prev = [x, y];
      }
      ctx.stroke();
      // Round caps at every cell centre keep short ribbons solid.
      ctx.fillStyle = pass.style || cells[0].colour;
      for (const cell of cells) {
        const x = cell.x + INK_CELL_SIZE / 2 - camera.x;
        const y = cell.y + INK_CELL_SIZE / 2 - camera.y;
        if (x < -70 || y < -70 || x > camera.width + 70 || y > camera.height + 70) continue;
        ctx.beginPath();
        ctx.arc(x, y, pass.width / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Direction arrows along the ribbon, spaced by cell coordinates.
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#ffffff';
    for (const cell of cells) {
      const gx = Math.round(cell.x / INK_CELL_SIZE), gy = Math.round(cell.y / INK_CELL_SIZE);
      if (((gx * 3 + gy * 5) % 7 + 7) % 7 !== 0) continue;
      const x = cell.x + INK_CELL_SIZE / 2 - camera.x;
      const y = cell.y + INK_CELL_SIZE / 2 - camera.y;
      if (!whollyInFrame(camera, x, y, 20, 20)) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(cell.angle || 0);
      ctx.beginPath();
      ctx.moveTo(15, 0); ctx.lineTo(-9, -11); ctx.lineTo(-3, 0); ctx.lineTo(-9, 11);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}


/** Shortcut signs, drawn over ink ribbons so the words stay whole. */
function drawShortcutSigns(ctx, world, camera) {
  for (const corridor of world.shortcuts) {
    const mx = corridor.midX - camera.x, my = corridor.midY - camera.y;
    if (!whollyInFrame(camera, mx, my, 134, 30)) continue;
    ctx.save();
    ctx.fillStyle = '#00f5d4';
    ctx.strokeStyle = '#101018'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(mx - 128, my - 24, 256, 48, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#06281f';
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`${corridor.label} →`, mx, my - 8);
    ctx.font = '800 13.5px system-ui, sans-serif';
    ctx.fillText('PAINT IT — RIVALS STEAL IT', mx, my + 13);
    ctx.restore();
  }
}

function drawItemBoxesAndPads(ctx, world, camera, time) {
  for (const pad of world.boostPads) {
    const x = pad.x - camera.x, y = pad.y - camera.y;
    if (x < -80 || y < -80 || x > camera.width + 80 || y > camera.height + 80) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = '#ff8500';
    ctx.strokeStyle = '#101018'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-34, -30, 68, 60, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const dx of [-16, 4]) {
      ctx.beginPath();
      ctx.moveTo(dx, -18); ctx.lineTo(dx + 18, 0); ctx.lineTo(dx, 18); ctx.lineTo(dx + 7, 0);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    if (whollyInFrame(camera, x, y + 50, 34, 12)) {
      ctx.save();
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#101018'; ctx.lineWidth = 4;
      ctx.strokeText('BOOST', x, y + 50);
      ctx.fillText('BOOST', x, y + 50);
      ctx.restore();
    }
  }
  world.itemBoxes.forEach((box, boxIndex) => {
    if (!box.active) return;
    const x = box.x - camera.x, y = box.y - camera.y + Math.sin(time * 4 + box.x) * 5;
    if (x < -70 || y < -70 || x > camera.width + 70 || y > camera.height + 70) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(time * 3 + box.y) * 0.16);
    const hue = (time * 160 + box.x) % 360;
    ctx.fillStyle = `hsl(${hue} 90% 62%)`;
    ctx.strokeStyle = '#101018'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(-27, -27, 54, 54, 11); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.roundRect(-19, -19, 38, 38, 8); ctx.fill();
    ctx.fillStyle = '#101018';
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
    if (boxIndex % 4 === 1 && whollyInFrame(camera, x, y + 48, 36, 12)) {
      ctx.save();
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#101018'; ctx.lineWidth = 4;
      ctx.strokeText('ITEMS', x, y + 48);
      ctx.fillText('ITEMS', x, y + 48);
      ctx.restore();
    }
  });
}

function drawProjectilesAndHazards(ctx, world, camera, time) {
  for (const peel of world.hazards) {
    const x = peel.x - camera.x, y = peel.y - camera.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#ffe74c';
    ctx.strokeStyle = '#101018'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0.3, Math.PI - 0.3);
    ctx.arc(0, -8, 14, Math.PI - 0.3, 0.3, true);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (whollyInFrame(camera, x, y + 36, 30, 12)) {
      ctx.save();
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#101018'; ctx.lineWidth = 4;
      ctx.strokeText('PEEL!', x, y + 36);
      ctx.fillText('PEEL!', x, y + 36);
      ctx.restore();
    }
  }
  for (const rocket of world.projectiles) {
    const x = rocket.x - camera.x, y = rocket.y - camera.y;
    // Smoke trail behind the rocket so its flight path reads in a still.
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 1; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.arc(x - Math.cos(rocket.angle) * i * 22, y - Math.sin(rocket.angle) * i * 22, 6 + i * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rocket.angle);
    ctx.scale(1.35, 1.35);
    ctx.fillStyle = '#ff8500';
    ctx.beginPath();
    ctx.moveTo(-16, 0); ctx.lineTo(-36 - Math.random() * 12, -8); ctx.lineTo(-36 - Math.random() * 12, 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f1faee';
    ctx.strokeStyle = '#101018'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-16, -9, 36, 18, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.moveTo(20, -9); ctx.lineTo(35, 0); ctx.lineTo(20, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, -9); ctx.lineTo(-23, -19); ctx.lineTo(-6, -9); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-14, 9); ctx.lineTo(-23, 19); ctx.lineTo(-6, 9); ctx.closePath(); ctx.fill();
    ctx.restore();
    if (whollyInFrame(camera, x, y - 38, 52, 13)) {
      ctx.save();
      ctx.font = '900 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff5964';
      ctx.strokeStyle = '#101018'; ctx.lineWidth = 4;
      const label = `${ITEM_DEFS.rocket.icon} ROCKET →`;
      ctx.strokeText(label, x, y - 38);
      ctx.fillText(label, x, y - 38);
      ctx.restore();
    }
  }
}
