// INKLINE GP boot and game loop: title over the live grid, 3-track
// championship, fixed-step simulation, camera that leads the player,
// particles and skid marks fed by race events, procedural audio.

import { createAudio } from './audio.js';
import {
  championshipChampion, championshipTrack, createChampionship, recordChampionshipLeg,
} from './championship.js';
import { VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { driftMeterTier } from './drift.js';
import { finishOrder } from './finish.js';
import { drawCountdownLights, drawGoFlash, drawRaceHud } from './hud.js';
import { createInput, pointInButton } from './input.js';
import {
  createParticleField, drawParticles, emitBoostFlame, emitBurst, emitDriftSmoke, emitInkSpray, stepParticles,
} from './particles.js';
import { drawWorld } from './render.js';
import { NEXT_BUTTON, TITLE_BUTTON, drawPauseScreen, drawPodiumScreen, drawTitleScreen } from './screens.js';
import { stageShot } from './shots.js';
import { RACE_COUNTDOWN, RACE_FINISHED, RACE_RUNNING, createRace, playerKart, stepRace } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_WIDTH;
canvas.height = VIEW_HEIGHT;
const statusLine = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1) || 1;

const audio = createAudio();
const particles = createParticleField();
const skidMarks = [];
let championship = createChampionship();
let world = createRace(championshipTrack(championship), seed, {});
let screen = 'title'; // title | race | podium
let paused = false;
let goFlashUntil = 0;
let lastCountdownBeep = 4;
let shotBanner = false;
let shotCameraMode = null;
let shotCamera = null; // {cx, cy, zoom} staged by shots.js, pack-fitted
let raceRecorded = false;

if (shotName) {
  const staged = stageShot(shotName, seed);
  world = staged.world;
  championship = staged.championship;
  screen = staged.screen === 'podium' ? 'podium' : 'race';
  shotBanner = staged.banner;
  shotCameraMode = staged.cameraMode;
  shotCamera = staged.camera || null;
  // Pre-fill juice so a still frame shows drift smoke, boost flame, ink spray.
  for (const kart of world.karts) {
    if (kart.drifting) for (let i = 0; i < 14; i += 1) emitDriftSmoke(particles, kart, driftMeterTier(kart));
    if (kart.boostTime > 0) for (let i = 0; i < 16; i += 1) emitBoostFlame(particles, kart);
    if (kart.painting) for (let i = 0; i < 12; i += 1) emitInkSpray(particles, kart);
  }
  stepParticles(particles, 0.12);
}

const input = createInput(canvas);

function startChampionship() {
  championship = createChampionship();
  startLeg();
}

function startLeg() {
  world = createRace(championshipTrack(championship), seed + championship.leg * 131, {});
  screen = 'race';
  paused = false;
  raceRecorded = false;
  lastCountdownBeep = 4;
  skidMarks.length = 0;
  statusLine.textContent = `${world.trackDef.name}: 8 karts, 3 laps. Drift fills ink, paint your shortcut.`;
}

function cameraFor() {
  const player = playerKart(world);
  // Zoomed camera: the track and pack fill the frame, HUD hugs the edges.
  // width/height are world units visible; renderers cull against them.
  const make = (cx, cy, zoom) => ({
    x: cx - VIEW_WIDTH / zoom / 2, y: cy - VIEW_HEIGHT / zoom / 2,
    width: VIEW_WIDTH / zoom, height: VIEW_HEIGHT / zoom, zoom,
  });
  if (shotCamera) return make(shotCamera.cx, shotCamera.cy, shotCamera.zoom);
  if (screen === 'title') {
    const start = world.circuit.samples[0];
    return make(start.x, start.y, 1.02);
  }
  if (screen === 'podium') {
    const start = world.circuit.samples[0];
    return make(start.x, start.y - 235, 1.12); // finish line below the panel
  }
  const lead = 120;
  return make(player.x + Math.cos(player.angle) * lead, player.y + Math.sin(player.angle) * lead, 1.18);
}

function wrongWayState() {
  const player = playerKart(world);
  if (screen !== 'race' || world.state !== RACE_RUNNING) return null;
  const sample = world.circuit.samples[player.sampleIndex];
  let headingDiff = player.angle - sample.angle;
  while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
  while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
  const strayed = player.distanceFromCentre > world.circuit.halfWidth + 52 && !player.onInk && !player.painting;
  const backwards = Math.abs(headingDiff) > 2.35 && Math.abs(player.speed) > 40;
  if (!strayed && !backwards) return null;
  return Math.atan2(sample.y - player.y, sample.x - player.x);
}

function handleEvents(events, now) {
  for (const event of events) {
    if (event.type === 'go') { goFlashUntil = now + 1.1; audio.beep(true); }
    if (event.type === 'item-pickup' && event.kart === 'YOU') audio.pickup();
    if (event.type === 'drift-boost' && event.kart === 'YOU') audio.boost();
    if (event.type === 'boost-pad' && event.kart === 'YOU') audio.boost();
    if (event.type === 'spin') {
      emitBurst(particles, event.x, event.y, '#ffe74c', 18);
      if (event.kart === 'YOU') audio.spin();
    }
    if (event.type === 'shield-block') emitBurst(particles, event.x, event.y, '#4cc9f0', 14);
    if (event.type === 'rocket-hit') emitBurst(particles, event.x, event.y, '#ff5964', 20);
    if (event.type === 'item-used' && event.item === 'rocket') audio.rocket();
    if (event.type === 'lap' && event.kart === 'YOU') {
      audio.lap();
      statusLine.textContent = `Lap ${event.lap} of ${world.laps}, position ${playerKart(world).position} of 8.`;
    }
    if (event.type === 'finished' && event.kart === 'YOU') audio.fanfare();
  }
}

let lastTime = performance.now();
let accumulator = 0;
const FIXED_DT = 1 / 60;

function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let frameDt = Math.min(0.1, (nowMs - lastTime) / 1000);
  lastTime = nowMs;
  const player = playerKart(world);
  const flags = shotName ? { pause: false, confirm: false, clicked: null, useItem: false } : input.consumeFlags();

  if (!shotName) {
    if (screen === 'title' && (flags.confirm || pointInButton(flags.clicked, TITLE_BUTTON))) {
      audio.unlock();
      startChampionship();
    } else if (screen === 'podium' && (flags.confirm || pointInButton(flags.clicked, NEXT_BUTTON))) {
      audio.unlock();
      if (championshipChampion(championship)) startChampionship();
      else startLeg();
    } else if (screen === 'race' && flags.pause) {
      paused = !paused;
      if (paused) audio.silence();
    }
    if (flags.clicked) audio.unlock();
  }

  if (screen === 'race' && !paused && !shotName) {
    accumulator += frameDt;
    while (accumulator >= FIXED_DT) {
      accumulator -= FIXED_DT;
      const polled = input.poll(player.angle);
      const playerInput = {
        throttle: polled.throttle, brake: polled.brake, steer: polled.steer,
        drift: polled.drift, paint: polled.paint, useItem: flags.useItem,
      };
      flags.useItem = false;
      if (world.state === RACE_COUNTDOWN) {
        const beepAt = Math.ceil(world.countdown);
        if (beepAt < lastCountdownBeep && beepAt >= 1) { audio.beep(false); lastCountdownBeep = beepAt; }
      }
      const before = world.karts.map((k) => ({ x: k.x, y: k.y, drifting: k.drifting }));
      const events = stepRace(world, FIXED_DT, playerInput);
      handleEvents(events, now);
      world.karts.forEach((kart, i) => {
        if (kart.drifting) {
          emitDriftSmoke(particles, kart, driftMeterTier(kart));
          skidMarks.push({ x1: before[i].x, y1: before[i].y, x2: kart.x, y2: kart.y });
          if (skidMarks.length > 700) skidMarks.splice(0, skidMarks.length - 700);
        }
        if (kart.boostTime > 0 || kart.cometTime > 0) emitBoostFlame(particles, kart);
        if (kart.painting) emitInkSpray(particles, kart);
      });
      if (world.state === RACE_FINISHED && !raceRecorded) {
        raceRecorded = true;
        recordChampionshipLeg(championship, finishOrder(world.karts));
        screen = 'podium';
        audio.silence();
        audio.fanfare();
      }
    }
    stepParticles(particles, frameDt);
    audio.engine(Math.min(1, Math.abs(player.speed) / 560), player.drifting, player.boostTime > 0);
  }

  const camera = cameraFor();
  ctx.save();
  ctx.scale(camera.zoom, camera.zoom);
  drawWorld(ctx, world, camera, shotName ? 12.34 : now, skidMarks);
  drawParticles(ctx, particles, camera);
  ctx.restore();

  if (screen === 'title') {
    drawTitleScreen(ctx, VIEW_WIDTH, VIEW_HEIGHT, now);
  } else if (screen === 'podium') {
    drawPodiumScreen(ctx, world, championship, VIEW_WIDTH, VIEW_HEIGHT, shotName ? 3.2 : now);
  } else {
    const wrongWayAngle = wrongWayState();
    drawRaceHud(ctx, world, player, VIEW_WIDTH, VIEW_HEIGHT, {
      banner: shotBanner,
      hideOrder: shotCameraMode === 'grid',
      grid: world.state === RACE_COUNTDOWN,
      wrongWay: wrongWayAngle !== null,
      wrongWayAngle: wrongWayAngle || 0,
    });
    if (world.state === RACE_COUNTDOWN) drawCountdownLights(ctx, world, VIEW_WIDTH, VIEW_HEIGHT);
    if (now < goFlashUntil) drawGoFlash(ctx, VIEW_WIDTH);
    if (paused) drawPauseScreen(ctx, VIEW_WIDTH, VIEW_HEIGHT);
  }
}

requestAnimationFrame(frame);
