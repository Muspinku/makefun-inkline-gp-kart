# INKLINE GP

[![make.fun bounty](https://img.shields.io/badge/make.fun-best--kart--racer--game-00f5d4)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![8 karts](https://img.shields.io/badge/karts-8-ffd23f)](#how-it-plays)
[![3 laps](https://img.shields.io/badge/laps-3-ef476f)](#how-it-plays)
[![6 items](https://img.shields.io/badge/comeback_items-6-118ab2)](#items)
[![3 tracks](https://img.shields.io/badge/tracks-3-06d6a0)](#championship)

**Drift fills your ink tank. Paint your own shortcut. Rivals can steal the
road you painted.**

A complete kart racer for the desktop browser: 8 karts in distinct colours on
a starting grid, 3 laps, item boxes you pick up, a giant lap counter, and a
checkered finish you can cross first — across a 3-track championship
(Ink Harbour → Neon Docks → Sunset Canyon) with cumulative points and a trophy.

## The system (one chain, not a feature list)

`drift a bend → drift meter charges (blue, then orange) AND ink tank fills →
release for boost → spend ink to paint a shortcut road across the grass →
the painted road is fast for everyone until it dries in 25 seconds, so rivals
steal it → positions change → comeback items (weighted by position) press the
leader → one hit = exactly one spin, then immunity`

Two marked ink-shortcut corridors per track show where a painted cut pays
most. The rubbered racing line and apex marks on the asphalt are worth
learning; the minimap shows the circuit, both shortcuts, painted ink and
every kart.

## How it plays

- ↑/W accelerate · ↓/S brake & reverse · ←→/AD steer
- SPACE drift (fills ink; release = boost)
- SHIFT/E paint ink road · F/ENTER use item · P pause
- Mouse: hold to steer toward the cursor; click buttons to start/advance
- Stray onto the grass and a WRONG WAY arrow points you back to the track

## Items

Six comeback items, rolled by race position — the leader draws defence, the
tail draws rockets: 🚀 Rocket (homes to the kart ahead), 🍌 Peel (drop
behind), 🛡 Shield (eats one hit), 🔥 Turbo, 💧 Ink +70, ☄ Comet
(tail-end mercy: fast and untouchable).

## Championship

Three races, points 15-12-10-8-6-4-2-1, podium after every leg, champion
and trophy at the end. Winning a leg unlocks a new ink colour.

## Run it

Static files, no network, no build step:

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` in a desktop browser. Screenshot scenes:
`?shot=cover&seed=2`, `?shot=grid|shortcut|finish&seed=1` stage real
simulated moments that pass hard gates (tight camera, dense track coverage,
whole pack, item held, ink cutting the corner off-road, starred spin in shot 3).

## Structure

One file, one job, named for what it does: `drift.js` (chargeDrift,
releaseBoost), `shortcut.js` (paintShortcutRoad, shortcutGate),
`items.js` (comebackItemForPosition, spinOnce), `racing-line.js`
(apexGhostTarget), `lap-counter.js`, `finish.js`, `championship.js`,
`ai-driver.js`, `physics.js`, `track.js` + `tracks/` (one file per circuit),
`render.js`, `karts.js`, `hud.js`, `minimap.js`, `screens.js`, `audio.js`
(procedural WebAudio, no audio files), `world.js` (DOM-free race simulation,
also driven headlessly in Node for policy testing).

Original idea, art, sounds and names. MIT licensed (see LICENSE).
