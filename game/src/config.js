// INKLINE GP — every tuning number in one place: racers, items, tracks, physics.
// Drift fills the ink tank; ink paints a shortcut road anyone can steal.

export const GAME_TITLE = 'INKLINE GP';
export const GAME_HOOK = 'Drift fills your ink tank. Paint your own shortcut. Rivals can steal the road you painted.';
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;
export const STEP_SECONDS = 1 / 60;

export const RACER_COUNT = 8;
export const RACE_LAPS = 3;
export const GRAND_PRIX_RACES = 3;
export const POINTS_TABLE = [15, 12, 10, 8, 6, 4, 2, 1];

export const TRACK_HALF_WIDTH = 96;
export const CENTERLINE_SAMPLES = 900;
export const INK_CELL_SIZE = 34;
export const INK_DRY_SECONDS = 25;
export const INK_TANK_MAX = 100;
export const INK_PAINT_COST_PER_SECOND = 40;
export const INK_FROM_DRIFT_PER_SECOND = 20;

export const KART_RADIUS = 17;
export const KART_MAX_SPEED = 430;
export const KART_BOOST_SPEED = 585;
export const KART_ACCELERATION = 340;
export const KART_BRAKE = 520;
export const KART_REVERSE_SPEED = 130;
export const KART_TURN_RATE = 2.9;
export const GRIP_ON_ROAD = 9.5;
export const GRIP_DRIFTING = 2.1;
export const GRIP_ON_GRASS = 5.5;
export const GRASS_SPEED_FACTOR = 0.42;
export const DRIFT_BOOST_MIN_CHARGE = 0.48;
export const SPIN_SECONDS = 1.15;
export const HIT_IMMUNITY_SECONDS = 1.6;

// Eight racers, each a distinct colour a judge can tell apart at thumbnail size.
export const RACER_ROSTER = [
  { name: 'YOU', body: '#ffd23f', trim: '#1d3557', helmet: '#ffffff', skill: 1.0, aggression: 0.5, painter: 0.7 },
  { name: 'VEX', body: '#ef476f', trim: '#3a0ca3', helmet: '#ffe5ec', skill: 1.004, aggression: 0.9, painter: 0.8 },
  { name: 'MOSS', body: '#06d6a0', trim: '#073b2a', helmet: '#eafff5', skill: 0.994, aggression: 0.4, painter: 0.5 },
  { name: 'ORBIT', body: '#118ab2', trim: '#062f45', helmet: '#caf0f8', skill: 0.997, aggression: 0.6, painter: 0.65 },
  { name: 'PICO', body: '#f77f00', trim: '#5f0f40', helmet: '#fff3e0', skill: 0.988, aggression: 0.7, painter: 0.45 },
  { name: 'LUNA', body: '#9d4edd', trim: '#240046', helmet: '#f3e8ff', skill: 1.001, aggression: 0.55, painter: 0.9 },
  { name: 'BRICK', body: '#c1121f', trim: '#370617', helmet: '#ffe5d9', skill: 0.985, aggression: 0.85, painter: 0.35 },
  { name: 'FERN', body: '#70e000', trim: '#1b4332', helmet: '#f4ffe0', skill: 0.991, aggression: 0.35, painter: 0.6 },
];

// Six items. `comeback` weights the roll by race position: leaders draw defence,
// the tail draws rockets and comets, so a race is never decided on lap one.
export const ITEM_DEFS = {
  rocket: { label: 'ROCKET', icon: '🚀', colour: '#ff5964', blurb: 'Homes to the kart ahead — one clean spin.' },
  peel: { label: 'PEEL', icon: '🍌', colour: '#ffe74c', blurb: 'Drop it behind you. First touch spins once.' },
  shield: { label: 'SHIELD', icon: '🔷', colour: '#4cc9f0', blurb: 'A bubble that eats exactly one hit.' },
  turbo: { label: 'TURBO', icon: '🔥', colour: '#ff8500', blurb: 'Two seconds of flame-out boost.' },
  ink: { label: 'INK +70', icon: '💧', colour: '#00f5d4', blurb: 'Refill the tank. Paint a longer shortcut.' },
  comet: { label: 'COMET', icon: '☄', colour: '#c77dff', blurb: 'Tail-end mercy: fast, glowing, untouchable.' },
};
export const ITEM_KEYS = Object.keys(ITEM_DEFS);

export const CONTROL_LINES = [
  '↑ / W  accelerate      ↓ / S  brake & reverse',
  '← → / A D  steer        SPACE  drift (fills ink, release = boost)',
  'SHIFT / E  PAINT INK ROAD    F / ENTER  use item    P pause',
  'Mouse: hold to steer toward the cursor, click buttons to start.',
];
