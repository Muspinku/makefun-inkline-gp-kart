// Minimap: whole circuit, both ink shortcuts, painted ink, and every kart as
// a coloured dot — the depth of the race in one corner of the frame.

export function drawMinimap(ctx, world, x, y, width, height) {
  const { bounds } = world.circuit;
  const scale = Math.min(width / (bounds.maxX - bounds.minX + 300), (height - 26) / (bounds.maxY - bounds.minY + 300));
  const toMap = (wx, wy) => [
    x + width / 2 + (wx - (bounds.minX + bounds.maxX) / 2) * scale,
    y + 13 + height / 2 + (wy - (bounds.minY + bounds.maxY) / 2) * scale,
  ];
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,24,0.82)';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(x, y, width, height, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  // Shrink the track name until it fits the panel — never clipped by the edge.
  let titleSize = 15;
  ctx.font = `900 ${titleSize}px system-ui, sans-serif`;
  while (ctx.measureText(world.trackDef.name).width > width - 20 && titleSize > 9) {
    titleSize -= 1;
    ctx.font = `900 ${titleSize}px system-ui, sans-serif`;
  }
  ctx.fillText(world.trackDef.name, x + 10, y + 6);

  for (const corridor of world.shortcuts) {
    const [x1, y1] = toMap(corridor.x1, corridor.y1);
    const [x2, y2] = toMap(corridor.x2, corridor.y2);
    ctx.strokeStyle = '#00f5d4';
    ctx.lineWidth = 4;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = '#f1faee';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  world.circuit.samples.forEach((s, i) => {
    if (i % 6 !== 0) return;
    const [mx, my] = toMap(s.x, s.y);
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#3d405b';
  ctx.lineWidth = 4;
  ctx.stroke();

  for (const cell of world.ink.cells.values()) {
    const [mx, my] = toMap(cell.x, cell.y);
    ctx.fillStyle = cell.colour;
    ctx.fillRect(mx - 2, my - 2, 4, 4);
  }
  for (const kart of world.karts) {
    const [mx, my] = toMap(kart.x, kart.y);
    ctx.fillStyle = kart.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffd23f' : '#101018';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(mx, my, kart.isPlayer ? 7 : 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
