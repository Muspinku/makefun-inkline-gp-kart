// Procedural sound, no audio files: engine hum pitched by speed, drift
// hiss, boost whoosh, pickup arpeggio, spin whistle, countdown beeps and a
// podium fanfare — all WebAudio oscillators and filtered noise.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let driftSource = null;
  let driftGain = null;

  function ensureContext() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    driftSource = ctx.createBufferSource();
    driftSource.buffer = noiseBuffer;
    driftSource.loop = true;
    const driftFilter = ctx.createBiquadFilter();
    driftFilter.type = 'bandpass';
    driftFilter.frequency.value = 1800;
    driftGain = ctx.createGain();
    driftGain.gain.value = 0;
    driftSource.connect(driftFilter).connect(driftGain).connect(ctx.destination);
    driftSource.start();
    return true;
  }

  function tone(frequency, seconds, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (!ensureContext()) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  return {
    unlock: ensureContext,
    engine(speedRatio, drifting, boosting) {
      if (!ctx || !engineOsc) return;
      const now = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(70 + speedRatio * 240 + (boosting ? 60 : 0), now, 0.06);
      engineGain.gain.setTargetAtTime(0.028 + speedRatio * 0.03, now, 0.08);
      driftGain.gain.setTargetAtTime(drifting ? 0.05 : 0, now, 0.05);
    },
    silence() {
      if (!ctx) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      driftGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
    pickup() { tone(660, 0.12, 'triangle', 0.18); tone(880, 0.12, 'triangle', 0.18, null, 0.08); tone(1320, 0.18, 'triangle', 0.16, null, 0.16); },
    boost() { tone(300, 0.45, 'sawtooth', 0.10, 980); },
    spin() { tone(900, 0.7, 'sine', 0.16, 180); },
    shieldBlock() { tone(520, 0.2, 'square', 0.10, 760); },
    rocket() { tone(200, 0.6, 'sawtooth', 0.08, 1400); },
    paint() { tone(440, 0.15, 'triangle', 0.06, 660); },
    beep(final) { tone(final ? 1046 : 587, final ? 0.5 : 0.22, 'square', 0.14); },
    lap() { tone(784, 0.16, 'triangle', 0.16); tone(1046, 0.24, 'triangle', 0.16, null, 0.13); },
    fanfare() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.18, null, i * 0.16)); },
  };
}
