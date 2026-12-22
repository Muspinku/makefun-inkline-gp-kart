// Juice particles: drift smoke and sparks, boost flame, ink spray, spin
// stars, pickup bursts. Pure state + drawing helpers for the renderer.

export function emitDriftSmoke(field, kart, tier) {
  const backX = kart.x - Math.cos(kart.angle) * 18;
  const backY = kart.y - Math.sin(kart.angle) * 18;
  spawnParticle(field, {
    kind: tier >= 2 ? 'spark-orange' : tier === 1 ? 'spark-blue' : 'smoke',
    x: backX + (Math.random() - 0.5) * 14, y: backY + (Math.random() - 0.5) * 14,
    vx: -kart.vx * 0.12 + (Math.random() - 0.5) * 30, vy: -kart.vy * 0.12 + (Math.random() - 0.5) * 30,
    size: tier > 0 ? 4 + Math.random() * 4 : 6 + Math.random() * 6, maxLife: 0.55,
  });
}

export function createParticleField() {
  return { list: [] };
}

export function spawnParticle(field, particle) {
  if (field.list.length > 900) field.list.splice(0, field.list.length - 900);
  field.list.push({ life: 0, ...particle });
}

export function emitBoostFlame(field, kart) {
  spawnParticle(field, {
    kind: 'flame',
    x: kart.x - Math.cos(kart.angle) * 24, y: kart.y - Math.sin(kart.angle) * 24,
    vx: -Math.cos(kart.angle) * 240 + (Math.random() - 0.5) * 60,
    vy: -Math.sin(kart.angle) * 240 + (Math.random() - 0.5) * 60,
    size: 10 + Math.random() * 12, maxLife: 0.32,
  });
}

export function emitInkSpray(field, kart) {
  spawnParticle(field, {
    kind: 'ink', colour: kart.body,
    x: kart.x + (Math.random() - 0.5) * 26, y: kart.y + (Math.random() - 0.5) * 26,
    vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50,
    size: 6 + Math.random() * 8, maxLife: 0.5,
  });
}

export function emitBurst(field, x, y, colour, count = 16) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 190;
    spawnParticle(field, {
      kind: 'burst', colour, x, y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      size: 3 + Math.random() * 5, maxLife: 0.6,
    });
  }
}

export function stepParticles(field, dt) {
  for (const p of field.list) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.max(0, 1 - dt * 2.2);
    p.vy *= Math.max(0, 1 - dt * 2.2);
  }
  field.list = field.list.filter((p) => p.life < p.maxLife);
}

export function drawParticles(ctx, field, camera) {
  for (const p of field.list) {
    const x = p.x - camera.x, y = p.y - camera.y;
    if (x < -40 || y < -40 || x > camera.width + 40 || y > camera.height + 40) continue;
    const fade = 1 - p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade) * 0.85;
    if (p.kind === 'smoke') ctx.fillStyle = '#e9ecef';
    else if (p.kind === 'spark-blue') ctx.fillStyle = '#4cc9f0';
    else if (p.kind === 'spark-orange') ctx.fillStyle = '#ff8500';
    else if (p.kind === 'flame') ctx.fillStyle = Math.random() < 0.5 ? '#ff8500' : '#ffd23f';
    else ctx.fillStyle = p.colour || '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, p.size * (p.kind === 'smoke' ? 1 + p.life : fade), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
