// Ember Kickoff world: the match state and its rules. A fixed-step simulation:
// players run, the ball rolls and bounces, goals are detected, the clock runs
// to full time. Nothing here draws or listens to input; main.js and ai.js
// steer it, render.js draws it.

import { BALL, FORMATION, GOAL, MATCH_SECONDS, GOAL_FREEZE, PITCH, PLAYER, STEP, TEAMS } from './config.js';

/** A small deterministic RNG so a seeded match always plays the same way. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PHASE = {
  TITLE: 'title',
  PLAY: 'play',
  GOAL: 'goal',
  PAUSED: 'paused',
  FULLTIME: 'fulltime',
};

function makePlayer(team, slot, index) {
  const spot = FORMATION[slot];
  return {
    id: `${team.key}-${index}`,
    team: team.key,
    role: spot.role,
    homeX: spot.x,
    homeY: spot.y,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: team.attacksRight ? 1 : -1,
    faceY: 0,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    /** Seconds of kick cooldown after this player last struck the ball. */
    kickCooldown: 0,
    /** Seconds before this player may pass again (stops pass ping-pong). */
    passCooldown: 0,
  };
}

/** A fresh match state; `seed` fixes the bounce and kickoff variation. */
export function createWorld(seed = 1) {
  const world = {
    seed,
    random: mulberry32(seed),
    phase: PHASE.TITLE,
    time: 0,
    scoreHome: 0,
    scoreAway: 0,
    players: [],
    ball: { x: 0, y: 0, z: 0, vz: 0, vx: 0, vy: 0, lastTouch: null },
    /** Which team kicked off last; they restart from the centre after a goal. */
    kickoffTeam: 'home',
    goalTimer: 0,
    goalScorer: null,
    /** The player the human controls (a home player), or null on the title screen. */
    activeId: 'home-4',
    /** Crowd excitement 0..1, rising on goals and shots, fading over time. */
    crowd: 0.25,
    stats: { homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0, goals: [] },
    /** Particles for goal confetti and kick dust. */
    particles: [],
    /** Short text the renderer shows over the pitch ("GOAL!", "FULL TIME"). */
    banner: null,
    bannerTimer: 0,
  };
  for (let i = 0; i < 5; i += 1) {
    world.players.push(makePlayer(TEAMS.home, i, i));
    world.players.push(makePlayer(TEAMS.away, i, i));
  }
  resetPositions(world, 'home');
  return world;
}

function pitchX(frac) {
  return PITCH.x + frac * PITCH.width;
}
function pitchY(frac) {
  return PITCH.y + frac * PITCH.height;
}

/** Place every player on their formation spot, mirrored for the away side. */
export function resetPositions(world, kickoffTeam) {
  for (const player of world.players) {
    const attackRight = player.team === 'home';
    const fx = attackRight ? player.homeX : 1 - player.homeX;
    const fy = player.homeY;
    player.x = pitchX(fx);
    player.y = pitchY(fy);
    player.vx = 0;
    player.vy = 0;
    player.faceX = attackRight ? 1 : -1;
    player.faceY = 0;
    player.kickCooldown = 0;
  }
  // The kickoff team gathers around the centre spot; the other side holds back.
  const taker = world.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  if (taker) {
    taker.x = PITCH.x + PITCH.width / 2 - (kickoffTeam === 'home' ? 26 : -26);
    taker.y = PITCH.y + PITCH.height / 2;
  }
  const mate = world.players.find((p) => p.team === kickoffTeam && p.role === 'MF');
  if (mate) {
    mate.x = PITCH.x + PITCH.width / 2 - (kickoffTeam === 'home' ? 70 : -70);
    mate.y = PITCH.y + PITCH.height / 2;
  }
  world.ball.x = PITCH.x + PITCH.width / 2;
  world.ball.y = PITCH.y + PITCH.height / 2;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.lastTouch = null;
  world.kickoffTeam = kickoffTeam;
}

export function startMatch(world) {
  world.scoreHome = 0;
  world.scoreAway = 0;
  world.time = 0;
  world.stats = { homeShots: 0, awayShots: 0, homePasses: 0, awayPasses: 0, goals: [] };
  world.particles = [];
  world.crowd = 0.25;
  world.banner = null;
  world.bannerTimer = 0;
  world.goalScorer = null;
  resetPositions(world, 'home');
  world.phase = PHASE.PLAY;
}

export function activePlayer(world) {
  return world.players.find((p) => p.id === world.activeId) || null;
}

export function teamPlayers(world, teamKey) {
  return world.players.filter((p) => p.team === teamKey);
}

export function goalMouthTop() {
  return PITCH.y + PITCH.height / 2 - GOAL.mouth / 2;
}
export function goalMouthBottom() {
  return PITCH.y + PITCH.height / 2 + GOAL.mouth / 2;
}

/** The goal a team attacks: its centre point, for aiming shots. */
export function attackGoalCentre(teamKey) {
  const attacksRight = teamKey === 'home';
  return {
    x: attacksRight ? PITCH.x + PITCH.width : PITCH.x,
    y: PITCH.y + PITCH.height / 2,
  };
}

function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

/** Give the ball a kick: `power` 0..1 scales the speed, `lift` adds a hop. */
export function kickBall(world, player, tx, ty, power, lift = 0) {
  const dx = tx - world.ball.x;
  const dy = ty - world.ball.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = 180 + (BALL.shotSpeed - 180) * power;
  world.ball.vx = (dx / len) * speed;
  world.ball.vy = (dy / len) * speed;
  world.ball.vz = lift * 260;
  world.ball.lastTouch = player;
  player.kickCooldown = 0.35;
  world.crowd = Math.min(1, world.crowd + 0.08 * power);
  return speed;
}

/** The nearest teammate to `player`, roughly in direction (dx, dy) if given. */
export function bestPassTarget(world, player, dx = 0, dy = 0) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teamPlayers(world, player.team)) {
    if (mate === player) continue;
    const mx = mate.x - player.x;
    const my = mate.y - player.y;
    const dist = Math.hypot(mx, my);
    if (dist < 30 || dist > 620) continue;
    // Prefer a teammate ahead of the pass direction and with space around them.
    const alignment = dx === 0 && dy === 0 ? 0 : (mx * dx + my * dy) / (dist * (Math.hypot(dx, dy) || 1));
    let space = 0;
    for (const foe of teamPlayers(world, player.team === 'home' ? 'away' : 'home')) {
      space += Math.min(120, Math.hypot(foe.x - mate.x, foe.y - mate.y));
    }
    const score = alignment * 160 - dist * 0.25 + space * 0.12;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function burst(world, x, y, colour, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const angle = world.random() * Math.PI * 2;
    const v = speed * (0.4 + world.random() * 0.6);
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 60,
      life: 0.9 + world.random() * 0.7,
      maxLife: 1.6,
      colour,
      size: 3 + world.random() * 4,
    });
  }
}

function onGoal(world, scoringTeam, scorer) {
  if (scoringTeam === 'home') world.scoreHome += 1;
  else world.scoreAway += 1;
  world.stats.goals.push({ team: scoringTeam, minute: world.time, scorer: scorer ? scorer.id : null });
  world.phase = PHASE.GOAL;
  world.goalTimer = GOAL_FREEZE;
  world.goalScorer = scorer;
  world.banner = scoringTeam === 'home' ? 'GOAL! EMBER FOXES' : 'GOAL! TIDE ROVERS';
  world.bannerTimer = GOAL_FREEZE;
  world.crowd = 1;
  const gx = scoringTeam === 'home' ? PITCH.x + PITCH.width : PITCH.x;
  const gy = PITCH.y + PITCH.height / 2;
  burst(world, gx, gy, '#ffb020', 46, 320);
  burst(world, gx, gy, '#f4f7f2', 30, 260);
  burst(world, gx, gy, '#12b5a5', 22, 220);
}

function fullTime(world) {
  world.phase = PHASE.FULLTIME;
  world.banner = 'FULL TIME';
  world.bannerTimer = 4;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
}

function stepBall(world, dt) {
  const ball = world.ball;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) ball.vz -= 900 * dt;
  if (ball.z < 0) {
    ball.z = 0;
    ball.vz = 0;
  }
  const drag = Math.pow(BALL.friction, dt * 60);
  ball.vx *= drag;
  ball.vy *= drag;
  if (ballSpeed(ball) > BALL.maxSpeed) {
    const s = BALL.maxSpeed / ballSpeed(ball);
    ball.vx *= s;
    ball.vy *= s;
  }

  const inMouth = ball.y > goalMouthTop() && ball.y < goalMouthBottom();
  // Across the left line inside the mouth: the away side scores (home defends left).
  if (ball.x - BALL.radius < PITCH.x && inMouth && ball.z < 26) {
    onGoal(world, 'away', ball.lastTouch);
    return;
  }
  // Across the right line inside the mouth: the home side scores.
  if (ball.x + BALL.radius > PITCH.x + PITCH.width && inMouth && ball.z < 26) {
    onGoal(world, 'home', ball.lastTouch);
    return;
  }
  // Boards keep the ball in play everywhere else: it bounces off the edges.
  if (ball.x - BALL.radius < PITCH.x) {
    ball.x = PITCH.x + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x + BALL.radius > PITCH.x + PITCH.width) {
    ball.x = PITCH.x + PITCH.width - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  if (ball.y - BALL.radius < PITCH.y) {
    ball.y = PITCH.y + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y + BALL.radius > PITCH.y + PITCH.height) {
    ball.y = PITCH.y + PITCH.height - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
}

function stepPlayer(world, player, dt) {
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = Math.max(PITCH.x - GOAL.depth + 6, Math.min(PITCH.x + PITCH.width + GOAL.depth - 6, player.x));
  player.y = Math.max(PITCH.y + 4, Math.min(PITCH.y + PITCH.height - 4, player.y));
  if (player.kickCooldown > 0) player.kickCooldown -= dt;
  if (player.passCooldown > 0) player.passCooldown -= dt;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 20) {
    player.faceX = player.vx / speed;
    player.faceY = player.vy / speed;
  }
}

/** A player running into the ball dribbles it: the ball is nudged along with them.
 * Only the player nearest the ball controls it; anyone else body-blocks it. */
function dribbleContact(world, player, isNearest) {
  const ball = world.ball;
  if (ball.z > 30) return;
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  // A ball flying in can only be touched with a fingertip: the keeper must
  // be right on its path to save it, not merely near it. A slow ball is
  // controlled at the usual distance.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const reach = ballSpeed > 560 ? 22 : BALL.controlRadius + PLAYER.radius * 0.4;
  if (dist > reach) return;
  // A kick cooldown stops a player striking the ball again at once, never
  // stopping them from trapping it or a goalkeeper from making a save:
  // a parry must still work on the rebound a moment later. One exception:
  // the player who just struck it cannot touch it again for a beat, or a
  // blocked shot would be trapped by its own shooter.
  if (player.role !== 'GK' && ball.lastTouch === player && player.kickCooldown > 0.2) return;
  const nx = dx / (dist || 1);
  const ny = dy / (dist || 1);
  // A ball flying in faster than a player can trap only glances off them:
  // a hard shot beats an outfield player standing in its path, a pass can
  // be taken. A goalkeeper deals with it: a savable shot is caught and
  // punted clear upfield, a rocket is parried back out for a rebound.
  if (ballSpeed > 560) {
    if (player.role === 'GK') {
      if (ballSpeed < 720) {
        // Caught: punt it clear to a teammate with space upfield, so the
        // save starts an attack instead of handing the ball straight back.
        const up = player.team === 'home' ? 1 : -1;
        const outlet = bestPassTarget(world, player, up, 0);
        const tx = outlet ? outlet.x : PITCH.x + PITCH.width / 2 + up * 260;
        const ty = outlet ? outlet.y : PITCH.y + PITCH.height / 2;
        const dx = tx - ball.x;
        const dy = ty - ball.y;
        const len = Math.hypot(dx, dy) || 1;
        ball.vx = (dx / len) * 560;
        ball.vy = (dy / len) * 560;
        ball.vz = 180;
        ball.lastTouch = player;
        player.kickCooldown = 0.6;
      } else {
        ball.vx *= -0.3;
        ball.vy *= 0.3;
        ball.vz = 70;
        ball.lastTouch = player;
        player.kickCooldown = 0.5;
      }
    } else {
      // An outfield body blocks the shot: the ball is knocked down and away,
      // so it does not sit at the shooter's feet to be struck again at once.
      ball.vx *= 0.7;
      ball.vy *= 0.7;
      ball.vz = 50;
    }
    return;
  }
  if (!isNearest) {
    // A body in the way slows the ball down without taking it.
    ball.vx *= 0.94;
    ball.vy *= 0.94;
    return;
  }
  const speed = Math.hypot(player.vx, player.vy);
  if (speed < 30) {
    // Standing on the ball traps it.
    ball.vx *= 0.86;
    ball.vy *= 0.86;
    ball.lastTouch = player;
    return;
  }
  // The ball is eased toward the carrier's pace, just ahead of their boots,
  // so it stays under control instead of running away from them. Taking a
  // ball that arrives at pace costs a beat before the next touch, and a
  // received pass cannot be passed on again at once: the receiver must
  // carry it first, or the ball just ping-pongs between teammates.
  const targetVx = player.vx * 1.08 + nx * 40;
  const targetVy = player.vy * 1.08 + ny * 40;
  if (ballSpeed > 300) {
    player.kickCooldown = Math.max(player.kickCooldown, 0.45);
    player.passCooldown = Math.max(player.passCooldown || 0, 0.8);
  }
  ball.vx += (targetVx - ball.vx) * 0.35;
  ball.vy += (targetVy - ball.vy) * 0.35;
  ball.lastTouch = player;
}

/** Keep players from standing inside each other. */
function separatePlayers(world) {
  const players = world.players;
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 4;
      if (dist > 0 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function stepParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}

/**
 * Advance the world one fixed step. `moves` maps player id to a wanted velocity
 * ({x, y} in px/s) and a sprint flag; ai.js fills it for every player the human
 * does not control, main.js for the active one. Returns an event string when
 * something worth a sound happened ('goal' | 'fulltime' | null).
 */
export function stepWorld(world, moves, dt = STEP) {
  if (world.phase === PHASE.GOAL) {
    world.goalTimer -= dt;
    world.bannerTimer -= dt;
    stepParticles(world, dt);
    world.crowd = Math.max(0.3, world.crowd - dt * 0.25);
    if (world.goalTimer <= 0) {
      const conceded = world.goalScorer && world.goalScorer.team === 'home' ? 'away' : 'home';
      world.banner = null;
      resetPositions(world, conceded);
      world.phase = PHASE.PLAY;
    }
    return null;
  }
  if (world.phase !== PHASE.PLAY) {
    stepParticles(world, dt);
    return null;
  }

  world.time += dt;
  if (world.bannerTimer > 0) world.bannerTimer -= dt;
  if (world.bannerTimer <= 0) world.banner = null;
  world.crowd = Math.max(0.2, world.crowd - dt * 0.03);

  for (const player of world.players) {
    const move = moves[player.id];
    if (move) {
      const wantX = move.x || 0;
      const wantY = move.y || 0;
      const wantSpeed = Math.hypot(wantX, wantY);
      let top = PLAYER.speed;
      player.sprinting = Boolean(move.sprint) && wantSpeed > 10 && player.stamina > 1;
      if (player.sprinting) {
        top *= PLAYER.sprintMultiplier;
        player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
      } else {
        player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
      }
      if (player.stamina <= PLAYER.lowStamina) top *= PLAYER.tiredMultiplier;
      const scale = wantSpeed > top ? top / wantSpeed : 1;
      const tx = wantX * scale;
      const ty = wantY * scale;
      player.vx += Math.max(-PLAYER.accel * dt, Math.min(PLAYER.accel * dt, tx - player.vx));
      player.vy += Math.max(-PLAYER.accel * dt, Math.min(PLAYER.accel * dt, ty - player.vy));
    } else {
      player.vx *= 0.9;
      player.vy *= 0.9;
      player.sprinting = false;
      player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    }
    stepPlayer(world, player, dt);
  }

  // Only the player nearest the ball can take control of it, so two players
  // arriving together do not yank it back and forth between them.
  let nearest = null;
  let nearestDist = Infinity;
  for (const player of world.players) {
    const d = Math.hypot(player.x - world.ball.x, player.y - world.ball.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = player;
    }
  }
  for (const player of world.players) dribbleContact(world, player, player === nearest);
  separatePlayers(world);
  stepBall(world, dt);
  stepParticles(world, dt);

  if (world.phase === PHASE.GOAL) return 'goal';
  if (world.time >= MATCH_SECONDS) {
    fullTime(world);
    return 'fulltime';
  }
  return null;
}

/** The clock as the scoreboard shows it: MM:SS of elapsed play. */
export function clockText(world) {
  const total = Math.min(MATCH_SECONDS, Math.floor(world.time));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function resultText(world) {
  if (world.scoreHome > world.scoreAway) return 'EMBER FOXES WIN';
  if (world.scoreAway > world.scoreHome) return 'TIDE ROVERS WIN';
  return 'A DRAW';
}
