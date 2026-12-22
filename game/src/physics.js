// Kart physics: an arcade model splitting velocity into forward and lateral
// parts. Grip kills the lateral part; drifting lets it live (see drift.js).
// Grass bogs a kart down, painted ink road frees it — that gap is the whole
// shortcut economy.

import {
  GRASS_SPEED_FACTOR, GRIP_DRIFTING, GRIP_ON_GRASS, GRIP_ON_ROAD,
  INK_PAINT_COST_PER_SECOND, INK_TANK_MAX, KART_ACCELERATION, KART_BOOST_SPEED,
  KART_BRAKE, KART_MAX_SPEED, KART_REVERSE_SPEED, KART_TURN_RATE, SPIN_SECONDS,
} from './config.js';
import { chargeDrift, releaseBoost, startDrift } from './drift.js';

export function createKart(rosterEntry, slot, startPose) {
  return {
    name: rosterEntry.name, body: rosterEntry.body, trim: rosterEntry.trim, helmet: rosterEntry.helmet,
    skill: rosterEntry.skill, aggression: rosterEntry.aggression, painter: rosterEntry.painter,
    isPlayer: slot === 0, slot,
    x: startPose.x, y: startPose.y, angle: startPose.angle, vx: 0, vy: 0,
    sampleIndex: 0, progress: -slot, lap: 1, position: slot + 1,
    ink: 0, painting: false, paintedCells: 0, inkRoadsStolen: 0,
    drifting: false, driftCharge: 0, driftSide: 0, bodyRoll: 0,
    boostTime: 0, spinTime: 0, spinAngle: 0, immuneTime: 0, shield: false, cometTime: 0,
    item: null, itemHeldFor: 0, finished: false, finishTime: 0, bestLap: Infinity, lapStartedAt: 0,
    offRoad: false, onInk: false, speed: 0, steerVisual: 0, wheelSpin: 0,
    ai: { offsetBias: 0, itemDelay: 0, paintPlan: 0, mistakeFor: 0 },
    stats: { drifts: 0, boosts: 0, hitsTaken: 0, hitsDealt: 0, itemsUsed: 0, shortcutsPainted: 0 },
  };
}

/**
 * Advance one kart. `surface` is { offRoad, onInk } from the world; `input`
 * is { throttle, brake, steer (-1..1), drift, paint } from human or AI.
 */
export function stepKartPhysics(kart, input, surface, dt, events) {
  kart.immuneTime = Math.max(0, kart.immuneTime - dt);
  kart.boostTime = Math.max(0, kart.boostTime - dt);
  kart.cometTime = Math.max(0, kart.cometTime - dt);
  kart.offRoad = surface.offRoad;
  kart.onInk = surface.onInk;

  const forwardX = Math.cos(kart.angle), forwardY = Math.sin(kart.angle);
  let forwardSpeed = kart.vx * forwardX + kart.vy * forwardY;
  let lateralSpeed = -kart.vx * forwardY + kart.vy * forwardX;
  kart.speed = forwardSpeed;

  if (kart.spinTime > 0) {
    kart.spinTime -= dt;
    kart.spinAngle += dt * Math.PI * 2 / SPIN_SECONDS; // one full turn, no more
    forwardSpeed *= Math.max(0, 1 - dt * 3.2);
    lateralSpeed *= Math.max(0, 1 - dt * 3.2);
    if (kart.spinTime <= 0) kart.spinAngle = 0;
  } else {
    const boosting = kart.boostTime > 0 || kart.cometTime > 0;
    let topSpeed = boosting ? KART_BOOST_SPEED * (kart.rubberBand || 1) : KART_MAX_SPEED * kart.skill * (kart.rubberBand || 1);
    if (surface.offRoad && !surface.onInk && !boosting) topSpeed *= GRASS_SPEED_FACTOR;
    if (surface.onInk) topSpeed *= 1.06;

    if (input.throttle > 0 && forwardSpeed < topSpeed) {
      forwardSpeed += KART_ACCELERATION * input.throttle * dt;
    }
    if (input.brake > 0) {
      forwardSpeed -= (forwardSpeed > 12 ? KART_BRAKE : KART_ACCELERATION * 0.55) * input.brake * dt;
      forwardSpeed = Math.max(-KART_REVERSE_SPEED, forwardSpeed);
    }
    if (forwardSpeed > topSpeed) {
      forwardSpeed -= (forwardSpeed - topSpeed) * Math.min(1, dt * (surface.offRoad && !surface.onInk ? 2.4 : 0.9));
    }
    forwardSpeed -= forwardSpeed * dt * 0.12;

    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && forwardSpeed > 190;
    if (wantDrift && !kart.drifting) startDrift(kart, input.steer);
    if (kart.drifting) {
      if (!input.drift || forwardSpeed < 130) releaseBoost(kart, events);
      else chargeDrift(kart, dt);
    }
    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 150);
    const turn = input.steer * KART_TURN_RATE * (kart.drifting ? 1.28 : 1) * (0.35 + 0.65 * speedFactor);
    kart.angle += turn * dt * (forwardSpeed < 0 ? -1 : 1);
    kart.steerVisual += (input.steer - kart.steerVisual) * Math.min(1, dt * 10);
    kart.bodyRoll += ((kart.drifting ? -kart.driftSide * 0.16 : -input.steer * 0.05) - kart.bodyRoll) * Math.min(1, dt * 7);
  }

  const grip = kart.drifting ? GRIP_DRIFTING : surface.offRoad && !surface.onInk ? GRIP_ON_GRASS : GRIP_ON_ROAD;
  lateralSpeed *= Math.exp(-grip * dt);
  const cos = Math.cos(kart.angle), sin = Math.sin(kart.angle);
  kart.vx = cos * forwardSpeed - sin * lateralSpeed;
  kart.vy = sin * forwardSpeed + cos * lateralSpeed;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += forwardSpeed * dt * 0.09;

  kart.painting = Boolean(input.paint) && kart.ink > 0 && forwardSpeed > 90 && kart.spinTime <= 0;
  if (kart.painting) {
    kart.ink = Math.max(0, kart.ink - INK_PAINT_COST_PER_SECOND * dt);
    if (kart.ink <= 0) events.push({ type: 'ink-empty', kart: kart.name });
  }
  return kart;
}

/** Soft kart-to-kart contact: push apart, trade a little speed, never spin. */
export function resolveKartContact(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = 34;
  if (dist === 0 || dist >= minDist) return;
  const push = (minDist - dist) / 2;
  const nx = dx / dist, ny = dy / dist;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (relative < 0) {
    a.vx += nx * relative * 0.42; a.vy += ny * relative * 0.42;
    b.vx -= nx * relative * 0.42; b.vy -= ny * relative * 0.42;
  }
}
