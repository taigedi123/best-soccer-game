// Ember Kickoff: every tuning number, colour and team name in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The pitch rectangle, in logical pixels. Goals sit on its left and right edges. */
export const PITCH = { x: 96, y: 92, width: 1088, height: 536 };
export const GOAL = { mouth: 132, depth: 30 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of play; the clock stops during goal celebrations. */
export const MATCH_SECONDS = 120;

/** Seconds a goal celebration freezes play before the conceding team kicks off. */
export const GOAL_FREEZE = 2.6;

export const BALL = {
  radius: 9,
  friction: 0.985,
  maxSpeed: 980,
  /** How hard a dribble touch nudges the ball ahead of its carrier. */
  dribblePush: 26,
  /** Radius inside which a player controls the ball. */
  controlRadius: 24,
  /** A shot's speed at full charge; a pass tops out well below this. */
  shotSpeed: 880,
  passSpeed: 520,
};

export const PLAYER = {
  radius: 14,
  /** Base run speed; sprint multiplies it, low stamina cuts it. */
  speed: 235,
  sprintMultiplier: 1.38,
  tiredMultiplier: 0.72,
  /** Acceleration toward the wanted velocity, per second. */
  accel: 1500,
  /** Seconds of sprint a full stamina bar buys; it refills while not sprinting. */
  staminaMax: 100,
  sprintDrain: 30,
  staminaRegen: 16,
  lowStamina: 20,
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Ember Foxes',
    short: 'EMB',
    kit: '#ffb020',
    kitDark: '#c47a00',
    trim: '#fff3d6',
    socks: '#7a4a00',
    attacksRight: true,
  },
  away: {
    key: 'away',
    name: 'Tide Rovers',
    short: 'TDE',
    kit: '#12b5a5',
    kitDark: '#0a7d72',
    trim: '#d9fff8',
    socks: '#06483f',
    attacksRight: false,
  },
};

/** Home spots (fractions of the pitch) for each side's five players, goalkeeper first. */
export const FORMATION = [
  { role: 'GK', x: 0.015, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.28 },
  { role: 'DF', x: 0.24, y: 0.72 },
  { role: 'MF', x: 0.48, y: 0.5 },
  { role: 'FW', x: 0.68, y: 0.5 },
];

export const PALETTE = {
  page: '#0b1f16',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  board: '#123524',
  crowdA: '#e8b64c',
  crowdB: '#4cc3d9',
  crowdC: '#e86a6a',
  crowdD: '#f2ead8',
  text: '#f4f7f2',
  muted: '#b9c9bd',
  panel: 'rgba(8, 26, 17, 0.88)',
  panelEdge: 'rgba(255,255,255,0.22)',
  accent: '#ffb020',
  shadow: 'rgba(0,0,0,0.35)',
  ball: '#f8f8f2',
  ballPatch: '#20242a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'ember-kickoff.best';
