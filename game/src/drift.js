// Drift with intent: hold drift through a bend and the meter charges blue,
// then orange; releasing fires the boost. The same drift fills the ink tank,
// which is what links cornering skill to painting shortcuts.

import { DRIFT_BOOST_MIN_CHARGE, INK_FROM_DRIFT_PER_SECOND, INK_TANK_MAX } from './config.js';

export function chargeDrift(kart, dt) {
  kart.driftCharge = Math.min(1.6, kart.driftCharge + dt * 1.5);
  kart.ink = Math.min(INK_TANK_MAX, kart.ink + INK_FROM_DRIFT_PER_SECOND * dt);
}

/** Release the drift: a charged meter becomes flame-out boost, a weak one fizzles. */
export function releaseBoost(kart, events) {
  kart.drifting = false;
  if (kart.driftCharge >= DRIFT_BOOST_MIN_CHARGE) {
    kart.boostTime = Math.max(kart.boostTime, 0.55 + kart.driftCharge * 0.75);
    kart.stats.boosts += 1;
    events.push({ type: 'drift-boost', kart: kart.name, x: kart.x, y: kart.y, charge: kart.driftCharge });
  }
  kart.driftCharge = 0;
}

export function driftMeterTier(kart) {
  if (!kart.drifting) return 0;
  return kart.driftCharge >= 0.95 ? 2 : kart.driftCharge >= DRIFT_BOOST_MIN_CHARGE ? 1 : 0;
}

export function startDrift(kart, steer) {
  kart.drifting = true;
  kart.driftSide = Math.sign(steer) || 1;
  kart.driftCharge = 0;
  kart.stats.drifts += 1;
}
