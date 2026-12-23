// Kart rendering: eight unmistakable colours, thick outlines, name plates,
// body roll in a drift, stars in a spin, bubble shield, comet glow — every
// state readable at contact-sheet thumbnail size. The player kart is drawn
// largest, with a gold plate and arrow, so "that one is you" survives shrinking.

import { ITEM_DEFS } from './config.js';

export function drawKart(ctx, kart, camera, time) {
  drawKartBody(ctx, kart, camera, time);
  drawKartOverlay(ctx, kart, camera, time);
}

function drawKartBody(ctx, kart, camera, time) {
  const x = kart.x - camera.x;
  const y = kart.y - camera.y;
  if (x < -90 || y < -90 || x > camera.width + 90 || y > camera.height + 90) return;

  ctx.save();
  ctx.translate(x, y);
  // Drop shadow stays on the ground while the body rolls.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 7, 30, 19, kart.angle, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(kart.angle + kart.spinAngle);
  const kartScale = kart.isPlayer ? 1.52 : 1.32;
  ctx.scale(kartScale, kartScale);
  ctx.transform(1, kart.bodyRoll, 0, 1, 0, 0);

  if (kart.cometTime > 0) {
    ctx.fillStyle = 'rgba(199,125,255,0.45)';
    ctx.beginPath(); ctx.arc(0, 0, 40 + Math.sin(time * 14) * 5, 0, Math.PI * 2); ctx.fill();
  }

  // Wheels: front pair visibly steers, all four spin with speed.
  ctx.fillStyle = '#14141c';
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2;
  for (const [wx, wy, steers] of [[16, -17, true], [16, 17, true], [-17, -18, false], [-17, 18, false]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (steers) ctx.rotate(kart.steerVisual * 0.45);
    ctx.beginPath();
    ctx.roundRect(-9, -6, 18, 12, 4);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#8d99ae';
    ctx.beginPath();
    ctx.moveTo(-6, 0); ctx.lineTo(6, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Body: nose, side pods, cockpit, rear wing — one bold colour per racer.
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#101018';
  ctx.fillStyle = kart.body;
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.lineTo(14, -13); ctx.lineTo(-8, -15); ctx.lineTo(-24, -11);
  ctx.lineTo(-24, 11); ctx.lineTo(-8, 15); ctx.lineTo(14, 13); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = kart.trim;
  ctx.beginPath(); ctx.roundRect(-26, -19, 9, 38, 3); ctx.fill(); ctx.stroke(); // rear wing
  ctx.beginPath(); ctx.roundRect(8, -8, 16, 16, 5); ctx.fill(); ctx.stroke(); // nose stripe
  ctx.fillStyle = '#1d3557';
  ctx.beginPath(); ctx.ellipse(-4, 0, 11, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); // cockpit
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(-4, 0, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); // helmet
  ctx.fillStyle = kart.trim;
  ctx.beginPath(); ctx.arc(-1, 0, 4.5, -0.9, 0.9); ctx.fill(); // visor
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.slot + 1), 15, 0);

  if (kart.shield) {
    ctx.strokeStyle = 'rgba(76,201,240,0.95)';
    ctx.fillStyle = 'rgba(76,201,240,0.18)';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, 38 + Math.sin(time * 6) * 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();

}

function drawKartOverlay(ctx, kart, camera, time) {
  const x = kart.x - camera.x;
  const y = kart.y - camera.y;
  if (x < -90 || y < -90 || x > camera.width + 90 || y > camera.height + 90) return;
  // Held item bubble: what a kart carries is visible before it fires.
  if (kart.item && ITEM_DEFS[kart.item]) {
    ctx.save();
    ctx.translate(x + 42, y + 20);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.strokeStyle = ITEM_DEFS[kart.item].colour; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = '21px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ITEM_DEFS[kart.item].icon, 0, 1);
    ctx.restore();
  }

  // Name plate + position, upright whatever the kart is doing, clamped whole
  // inside the frame so a label is never sliced by the edge.
  ctx.save();
  ctx.font = '900 15px system-ui, sans-serif';
  const plateWidth = ctx.measureText(`${kart.position} ${kart.name}`).width + 14;
  const plateX = Math.max(plateWidth / 2 + 4, Math.min(camera.width - plateWidth / 2 - 4, x));
  const plateY = Math.max(16, y - 44);
  ctx.translate(plateX, plateY);
  ctx.font = '900 15px system-ui, sans-serif';
  const label = `${kart.position} ${kart.name}`;
  const width = plateWidth;
  ctx.fillStyle = kart.isPlayer ? '#ffd23f' : 'rgba(10,10,24,0.82)';
  ctx.strokeStyle = '#101018'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-width / 2, -11, width, 22, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = kart.isPlayer ? '#101018' : '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1);
  if (kart.isPlayer) {
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#101018';
    ctx.beginPath();
    ctx.moveTo(-8, -26); ctx.lineTo(8, -26); ctx.lineTo(0, -14); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();

  // Spin stars: exactly one spin, advertised loudly while it happens.
  if (kart.spinTime > 0) {
    ctx.save();
    ctx.translate(x, y - 18);
    ctx.fillStyle = '#ffe74c';
    ctx.strokeStyle = '#101018'; ctx.lineWidth = 1.5;
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i += 1) {
      const a = time * 9 + i * (Math.PI * 2 / 3);
      const sx = Math.cos(a) * 26, sy = Math.sin(a) * 9 - 8;
      ctx.strokeText('★', sx, sy);
      ctx.fillText('★', sx, sy);
    }
    ctx.restore();
    // One spin, advertised: stars plus the words, so the frame proves it.
    ctx.save();
    ctx.translate(Math.max(64, Math.min(camera.width - 64, x)), y + 46);
    ctx.fillStyle = '#ffe74c';
    ctx.strokeStyle = '#101018'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(-62, -13, 124, 26, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#101018';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★ SPIN ONCE ★', 0, 1);
    ctx.restore();
  }
}

export function drawAllKarts(ctx, karts, camera, time) {
  // Rivals by depth, player last: YOU is never buried under the pack.
  const sorted = [...karts].sort((a, b) => (a.isPlayer - b.isPlayer) || (a.y - b.y));
  // Bodies first, then every plate/star/bubble on top: a kart queued ahead
  // can never slice the name plate of the kart behind it.
  for (const kart of sorted) drawKartBody(ctx, kart, camera, time);
  for (const kart of sorted) drawKartOverlay(ctx, kart, camera, time);
}
