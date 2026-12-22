// HUD built for a shrinking contact sheet first: giant LAP and POS, a big
// held-item box, thick ink and drift meters, live order tower, minimap,
// speed and times, and a wrong-way arrow when you stray onto the grass.
// Panels hug the edges so the pack owns the middle of the frame.
// If it cannot be read at 768x480 it does not ship.

import { GAME_HOOK, GAME_TITLE, INK_TANK_MAX, ITEM_DEFS } from './config.js';
import { driftMeterTier } from './drift.js';
import { formatRaceTime } from './finish.js';
import { lapCounterText, positionText } from './lap-counter.js';
import { drawMinimap } from './minimap.js';

/** Race HUD for the player kart — always the player, never a camera focus. */
export function drawRaceHud(ctx, world, player, width, height, options = {}) {
  // Giant lap + position, top-left. On the grid it reads GRID 1/8: the race
  // has not started, so there is no position to claim yet.
  panel(ctx, 14, 14, 240, 104);
  bigText(ctx, lapCounterText(player, world.laps), 28, 46, 46, '#ffffff');
  bigText(ctx, options.grid ? `GRID ${player.slot + 1}/${world.karts.length}` : positionText(player, world.karts.length), 28, 92, 38, '#ffd23f');

  // Live order tower under it (hidden when the grid itself is the subject).
  const order = [...world.karts].sort((a, b) => a.position - b.position);
  if (!options.hideOrder) {
    panel(ctx, 14, 126, 176, 30 + order.length * 24);
    bigText(ctx, 'RACE ORDER', 24, 142, 16, '#8ecae6');
    order.forEach((kart, i) => {
      const y = 166 + i * 24;
      ctx.save();
      ctx.fillStyle = kart.body;
      ctx.strokeStyle = '#101018'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(22, y - 9, 24, 18, 5); ctx.fill(); ctx.stroke();
      ctx.font = '900 17px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = kart.isPlayer ? '#ffd23f' : '#ffffff';
      ctx.fillText(`${kart.position}. ${kart.name}`, 54, y + 1);
      ctx.restore();
    });
  }

  if (options.banner) drawTitleBanner(ctx, width);

  // Minimap top-right: whole circuit, both shortcuts, every kart.
  drawMinimap(ctx, world, width - 232, 14, 218, 168);

  // Held item, bottom-left: big icon + word, never a mystery. An empty box
  // says where the next one lives instead of confessing a hole.
  panel(ctx, 14, height - 132, 176, 118);
  bigText(ctx, 'ITEM [F]', 26, height - 112, 17, '#8ecae6');
  if (player.item) {
    const def = ITEM_DEFS[player.item];
    ctx.save();
    ctx.font = '62px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(def.icon, 56, height - 58);
    ctx.restore();
    bigText(ctx, def.label, 128, height - 66, 23, def.colour, 'center');
    bigText(ctx, 'HELD!', 128, height - 36, 16, '#ffffff', 'center');
  } else if (options.grid) {
    bigText(ctx, '? BOXES', 28, height - 76, 25, '#ffd23f');
    bigText(ctx, 'AHEAD →', 28, height - 44, 25, '#ffffff');
  } else {
    bigText(ctx, '— drive', 28, height - 76, 24, '#adb5bd');
    bigText(ctx, 'through ?', 28, height - 44, 24, '#adb5bd');
  }

  // Ink tank + drift meter, bottom-centre, thick enough to survive shrinking.
  const meterX = width / 2 - 250, meterW = 500;
  panel(ctx, meterX - 14, height - 104, meterW + 28, 90);
  bigText(ctx, '🖌 INK TANK — HOLD SHIFT TO PAINT SHORTCUT', width / 2, height - 86, 19, '#00f5d4', 'center');
  ctx.save();
  ctx.fillStyle = '#22223b';
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(meterX, height - 72, meterW, 24, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = player.painting ? '#ff2ea6' : '#00f5d4';
  const inkW = meterW * (player.ink / INK_TANK_MAX);
  if (inkW > 4) { ctx.beginPath(); ctx.roundRect(meterX, height - 72, inkW, 24, 8); ctx.fill(); }
  ctx.restore();
  const tier = driftMeterTier(player);
  bigText(ctx, player.drifting ? `DRIFT ${tier === 2 ? 'ORANGE — RELEASE FOR BIG BOOST!' : tier === 1 ? 'BLUE — RELEASE FOR BOOST!' : 'CHARGING…'}` : 'DRIFT [SPACE] FILLS INK + BOOST',
    width / 2, height - 36, 18, tier === 2 ? '#ff8500' : tier === 1 ? '#4cc9f0' : '#ffffff', 'center');
  ctx.save();
  ctx.fillStyle = '#22223b';
  ctx.beginPath(); ctx.roundRect(meterX, height - 24, meterW, 10, 5); ctx.fill();
  ctx.fillStyle = tier === 2 ? '#ff8500' : '#4cc9f0';
  const driftW = meterW * Math.min(1, player.driftCharge / 1.6);
  if (driftW > 3) { ctx.beginPath(); ctx.roundRect(meterX, height - 24, driftW, 10, 5); ctx.fill(); }
  ctx.restore();

  // Speed + times, bottom-right.
  panel(ctx, width - 232, height - 132, 218, 118);
  bigText(ctx, `${Math.round(Math.abs(player.speed) * 0.36)} km/h`, width - 123, height - 98, 38, '#ffffff', 'center');
  bigText(ctx, `TIME ${formatRaceTime(world.time)}`, width - 123, height - 62, 21, '#8ecae6', 'center');
  bigText(ctx, `BEST ${formatRaceTime(player.bestLap === Infinity ? null : player.bestLap)}`, width - 123, height - 32, 21, '#ffd23f', 'center');

  if (player.boostTime > 0) bigText(ctx, '🔥 BOOST!', width / 2, 116, 42, '#ff8500', 'center');
  if (player.spinTime > 0) bigText(ctx, '★ SPIN! ★', width / 2, 116, 42, '#ffe74c', 'center');
  if (options.wrongWay) drawWrongWayArrow(ctx, width, options.wrongWayAngle || 0);
}

/** Strayed onto the grass or facing backwards: point back to the track. */
export function drawWrongWayArrow(ctx, width, angleToTrack) {
  const cx = width / 2, cy = 150;
  panel(ctx, cx - 190, cy - 34, 380, 68, 'rgba(120,10,20,0.88)');
  ctx.save();
  ctx.translate(cx - 140, cy);
  ctx.rotate(angleToTrack);
  ctx.fillStyle = '#ffd23f';
  ctx.strokeStyle = '#101018'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(26, 0); ctx.lineTo(2, -16); ctx.lineTo(2, -6); ctx.lineTo(-24, -6);
  ctx.lineTo(-24, 6); ctx.lineTo(2, 6); ctx.lineTo(2, 16); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();
  bigText(ctx, 'WRONG WAY!', cx + 42, cy - 12, 27, '#ffffff', 'center');
  bigText(ctx, 'BACK TO TRACK', cx + 42, cy + 16, 17, '#ffd23f', 'center');
}

export function drawTitleBanner(ctx, width) {
  panel(ctx, width / 2 - 330, 10, 660, 64, 'rgba(8,10,24,0.88)');
  bigText(ctx, `${GAME_TITLE} — 8 KARTS · 3 LAPS · 6 ITEMS · 2 SHORTCUTS`, width / 2, 30, 23, '#ffd23f', 'center');
  ctx.save();
  ctx.font = '800 14.5px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(GAME_HOOK, width / 2, 56);
  ctx.restore();
}

export function drawCountdownLights(ctx, world, width, height) {
  const remaining = Math.ceil(world.countdown);
  panel(ctx, width / 2 - 190, 86, 380, 100);
  bigText(ctx, `${world.trackDef.name} · ${remaining > 0 ? remaining : 'GO!'}`, width / 2, 112, 28, '#ffd23f', 'center');
  for (let i = 0; i < 3; i += 1) {
    const lit = remaining <= 3 - i;
    ctx.save();
    ctx.fillStyle = lit ? '#e63946' : '#3a3a4a';
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(width / 2 - 56 + i * 56, 152, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

export function drawGoFlash(ctx, width) {
  bigText(ctx, 'GO! GO! GO!', width / 2, 150, 72, '#06d6a0', 'center');
}

function panel(ctx, x, y, w, h, fill = 'rgba(8,10,24,0.84)') {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function bigText(ctx, text, x, y, size, colour = '#ffffff', align = 'left') {
  ctx.save();
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#101018';
  ctx.lineWidth = Math.max(4, size / 7);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
  ctx.restore();
}
