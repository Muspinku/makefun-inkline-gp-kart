// Seeded randomness: the same seed always stages the same race, so screenshots
// and headless simulations are reproducible frame for frame.

export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  // Warm up: raw xorshift from a small seed emits near-zero first values,
  // which would hand kart 0 the same racing-line bias in every race.
  for (let i = 0; i < 16; i += 1) {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
  }
  return function nextRandom() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export function randomRange(rng, low, high) {
  return low + rng() * (high - low);
}

export function randomPick(rng, list) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

export function shuffleInPlace(rng, list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
