// Title, pause and podium screens drawn over the live circuit — the grid
// behind the title, the finish line behind the podium, never a blank menu.

import { CONTROL_LINES, GAME_HOOK, GAME_TITLE, ITEM_DEFS, ITEM_KEYS } from './config.js';
import { championshipChampion, championshipStandings } from './championship.js';
import { finishOrder, formatRaceTime } from './finish.js';
import { drawKart } from './karts.js';

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,24,0.96)';
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function text(ctx, value, x, y, size, colour = '#ffffff', align = 'center', weight = 900) {
  ctx.save();
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
  ctx.restore();
}

/**
 * Podium over the live finish line: the top three karts stand on their
 * blocks, one combined order-and-championship list underneath, and the
 * checkered line itself stays visible below the panel.
 */
export function drawPodiumScreen(ctx, world, championship, width, height, time) {
  const order = finishOrder(world.karts);
  const champion = championshipChampion(championship);
  const standings = championshipStandings(championship);
  const totalFor = (name) => standings.find((row) => row.name === name);
  panel(ctx, width / 2 - 450, 24, 900, 574);
  const playerRow = order.find((row) => row.isPlayer);
  text(ctx, playerRow.place === 1 ? '🏁 YOU CROSS FIRST — WINNER!' : `🏁 FINISHED P${playerRow.place} OF 8`, width / 2, 64, 42, playerRow.place === 1 ? '#06d6a0' : '#ffd23f');
  text(ctx, `${world.trackDef.name} · 3 LAPS · your time ${formatRaceTime(playerRow.time)} · best lap ${formatRaceTime(playerRow.bestLap)}`, width / 2, 100, 20, '#caf0f8', 'center', 750);
  text(ctx, champion ? `🏆 CHAMPION: ${champion.name}` : `CHAMPIONSHIP · RACE ${Math.min(3, championship.leg)}/3 DONE`, width / 2, 128, 19, '#ffd23f');

  // Podium blocks with the actual karts standing on them.
  const podiumHeights = [126, 92, 68];
  const podiumX = [width / 2, width / 2 - 212, width / 2 + 212];
  [0, 1, 2].forEach((place) => {
    const row = order[place];
    const baseY = 368;
    const h = podiumHeights[place];
    const topY = baseY - h;
    ctx.save();
    ctx.fillStyle = place === 0 ? '#ffd23f' : place === 1 ? '#ced4da' : '#e0a458';
    ctx.strokeStyle = '#101018'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(podiumX[place] - 82, topY, 164, h, 8); ctx.fill(); ctx.stroke();
    ctx.restore();
    // The kart itself, parked on the block, plate and all.
    const parked = { ...row.kart, item: null, spinTime: 0, shield: false, cometTime: 0, position: place + 1, angle: -0.3, bodyRoll: 0, steerVisual: 0 };
    drawKart(ctx, parked, { x: parked.x - podiumX[place], y: parked.y - (topY - 34), width, height }, time);
    ctx.save();
    ctx.fillStyle = ['#ffd23f', '#e9ecef', '#e0a458'][place];
    ctx.strokeStyle = '#101018'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(podiumX[place] + 60, topY + 26, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    text(ctx, String(place + 1), podiumX[place] + 60, topY + 27, 22, '#101018');
    text(ctx, `P${place + 1} · ${row.points} pts`, podiumX[place], topY + h / 2 + 8, 23, '#101018');
  });

  // One list only: race order, times, points earned and championship total.
  text(ctx, 'RACE ORDER → CHAMPIONSHIP POINTS', width / 2, 402, 20, '#8ecae6');
  order.forEach((row, i) => {
    const total = totalFor(row.name);
    const wins = total.wins === 1 ? '1 win' : `${total.wins} wins`;
    const x = i < 4 ? width / 2 - 225 : width / 2 + 225;
    const y = 436 + (i % 4) * 34;
    text(ctx, `${row.place}. ${row.name}  ${formatRaceTime(row.time)}  +${row.points}  (${total.points} pts · ${wins})`,
      x, y, 20, row.isPlayer ? '#ffd23f' : '#ffffff', 'center', 800);
  });
  drawButton(ctx, { ...NEXT_BUTTON, label: champion ? '▶ NEW CHAMPIONSHIP' : NEXT_BUTTON.label }, time);
}

export const TITLE_BUTTON = { x: 440, y: 618, w: 400, h: 68, label: '▶ START CHAMPIONSHIP' };
export const NEXT_BUTTON = { x: 440, y: 688, w: 400, h: 58, label: 'NEXT RACE ▶' };

function drawButton(ctx, button, time) {
  const pulse = 1 + Math.sin(time * 5) * 0.02;
  ctx.save();
  ctx.translate(button.x + button.w / 2, button.y + button.h / 2);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#06d6a0';
  ctx.strokeStyle = '#101018';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(-button.w / 2, -button.h / 2, button.w, button.h, 14); ctx.fill(); ctx.stroke();
  text(ctx, button.label, 0, 2, 29, '#06281f');
  ctx.restore();
}

export function drawTitleScreen(ctx, width, height, time) {
  panel(ctx, width / 2 - 500, 52, 1000, 540);
  text(ctx, GAME_TITLE, width / 2, 118, 84, '#ffd23f');
  text(ctx, GAME_HOOK, width / 2, 172, 20, '#ffffff', 'center', 800);
  text(ctx, '8 KARTS · 3 LAPS · 6 COMEBACK ITEMS · 2 INK SHORTCUTS · 3 TRACKS', width / 2, 208, 21, '#00f5d4');
  text(ctx, 'Drift a bend → fill ink → paint a shortcut → cross first before rivals steal it.', width / 2, 244, 20, '#e9ecef', 'center', 700);
  ITEM_KEYS.forEach((key, i) => {
    const def = ITEM_DEFS[key];
    const x = width / 2 - 375 + i * 150;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.strokeStyle = def.colour; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(x - 66, 272, 132, 92, 12); ctx.fill(); ctx.stroke();
    ctx.restore();
    text(ctx, def.icon, x, 306, 40);
    text(ctx, def.label, x, 344, 18, def.colour);
  });
  CONTROL_LINES.forEach((line, i) => {
    text(ctx, line, width / 2, 404 + i * 34, 21, '#caf0f8', 'center', 750);
  });
  text(ctx, 'Championship: INK HARBOUR → NEON DOCKS → SUNSET CANYON · points 15-12-10-8-6-4-2-1', width / 2, 556, 20, '#ffd23f');
  drawButton(ctx, TITLE_BUTTON, time);
}

export function drawPauseScreen(ctx, width, height) {
  panel(ctx, width / 2 - 320, height / 2 - 170, 640, 340);
  text(ctx, '⏸ PAUSED', width / 2, height / 2 - 110, 54, '#ffd23f');
  CONTROL_LINES.forEach((line, i) => {
    text(ctx, line, width / 2, height / 2 - 36 + i * 36, 20, '#caf0f8', 'center', 750);
  });
  text(ctx, 'P / ESC to resume', width / 2, height / 2 + 128, 22, '#06d6a0');
}
