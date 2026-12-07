// Ember Kickoff entry point: the game loop, the screens and the human controls.
// The human drives the ringed player; ai.js drives everyone else. A shot
// charges while Space is held and flies when it is released.

import { BEST_KEY, GOAL, PITCH, PLAYER, STEP, VIEW } from './config.js';
import { createWorld, startMatch, stepWorld, PHASE, activePlayer, attackGoalCentre, bestPassTarget, kickBall, teamPlayers, resultText } from './world.js';
import { aiMoves } from './ai.js';
import { render } from './render.js';
import { createInput, moveDirection, sprintHeld, consumePresses } from './input.js';
import { playBounce, playCheer, playClick, playKick, playWhistle, toggleMute, isMuted, unlockAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7) || 7;

let world = shotName ? stageShot(shotName, seed) : createWorld(seed);
world.shotCharge = 0;
world.best = readBest();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY);
  } catch {
    return null;
  }
}

function saveBest() {
  try {
    const line = `Ember Foxes ${world.scoreHome} – ${world.scoreAway} Tide Rovers`;
    const prev = readBest();
    if (!prev || world.scoreHome > world.scoreAway) window.localStorage.setItem(BEST_KEY, line);
  } catch {
    // Private mode: the game plays on without a saved best.
  }
}

/** Fit the fixed 1280x720 view to the window, keeping its aspect. */
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = Math.round(VIEW.width * scale * window.devicePixelRatio);
  canvas.height = Math.round(VIEW.height * scale * window.devicePixelRatio);
  canvas.style.width = `${Math.round(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.round(VIEW.height * scale)}px`;
  ctx.setTransform(canvas.width / VIEW.width, 0, 0, canvas.height / VIEW.height, 0, 0);
}

const input = createInput(canvas);

// A small read-only handle for play-testing: the page's own state, nothing more.
window.__emberKickoff = { get world() { return world; } };

function announce(line) {
  if (status) status.textContent = line;
}

function nearestTeammateTo(point) {
  let best = null;
  let bestDist = 42;
  for (const mate of teamPlayers(world, 'home')) {
    const d = Math.hypot(mate.x - point.x, mate.y - point.y);
    if (d < bestDist) {
      bestDist = d;
      best = mate;
    }
  }
  return best;
}

function switchPlayer() {
  const ball = world.ball;
  let best = null;
  let bestDist = Infinity;
  for (const mate of teamPlayers(world, 'home')) {
    if (mate.id === world.activeId) continue;
    const d = Math.hypot(mate.x - ball.x, mate.y - ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = mate;
    }
  }
  if (best) {
    world.activeId = best.id;
    input.moveTarget = null;
    playClick();
  }
}

function tryPass() {
  const player = activePlayer(world);
  if (!player || world.phase !== PHASE.PLAY) return;
  if (Math.hypot(player.x - world.ball.x, player.y - world.ball.y) > 60) return;
  const dir = moveDirection(input);
  const target = bestPassTarget(world, player, dir.x || player.faceX, dir.y || player.faceY);
  if (!target) return;
  const lead = 0.22;
  kickBall(world, player, target.x + target.vx * lead, target.y + target.vy * lead, 0.42, 0.05);
  world.stats.homePasses += 1;
  playKick(0.4);
}

function tryShoot(power, aimPoint) {
  const player = activePlayer(world);
  if (!player || world.phase !== PHASE.PLAY) return;
  if (Math.hypot(player.x - world.ball.x, player.y - world.ball.y) > 70) return;
  const goal = attackGoalCentre('home');
  let aimY = goal.y;
  if (aimPoint) {
    aimY = Math.max(goal.y - GOAL.mouth / 2 + 12, Math.min(goal.y + GOAL.mouth / 2 - 12, aimPoint.y));
  } else if (input.mouse) {
    // Aim with the mouse's height when it sits over the pitch.
    const m = input.mouse;
    if (m.x > PITCH.x && m.x < PITCH.x + PITCH.width && m.y > PITCH.y && m.y < PITCH.y + PITCH.height) {
      aimY = Math.max(goal.y - GOAL.mouth / 2 + 12, Math.min(goal.y + GOAL.mouth / 2 - 12, m.y));
    }
  }
  kickBall(world, player, goal.x, aimY, 0.35 + 0.65 * power, 0.25 + 0.35 * power);
  world.stats.homeShots += 1;
  playKick(power);
}

/** The human's move for the active player this frame. */
function humanMove(dt) {
  const player = activePlayer(world);
  if (!player) return null;
  const dir = moveDirection(input);
  if (dir.x !== 0 || dir.y !== 0) {
    input.moveTarget = null;
    return { x: dir.x * PLAYER.speed, y: dir.y * PLAYER.speed, sprint: sprintHeld(input) };
  }
  if (input.moveTarget) {
    const dx = input.moveTarget.x - player.x;
    const dy = input.moveTarget.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) {
      input.moveTarget = null;
      return { x: 0, y: 0, sprint: false };
    }
    return { x: (dx / dist) * PLAYER.speed, y: (dy / dist) * PLAYER.speed, sprint: sprintHeld(input) || dist > 220 };
  }
  return { x: 0, y: 0, sprint: false };
}

let lastBallSpeed = 0;

function frame(timeMs, dt) {
  // One-shot inputs.
  if (input.mutePressed) toggleMute();
  if (input.startPressed && world.phase === PHASE.TITLE) {
    unlockAudio();
    startMatch(world);
    announce('Kick off! Ember Foxes against Tide Rovers.');
    playWhistle(1);
  }
  if (input.restartPressed && (world.phase === PHASE.FULLTIME || world.phase === PHASE.PAUSED || world.phase === PHASE.PLAY)) {
    unlockAudio();
    startMatch(world);
    playWhistle(1);
  }
  if (input.pausePressed && (world.phase === PHASE.PLAY || world.phase === PHASE.PAUSED)) {
    world.phase = world.phase === PHASE.PLAY ? PHASE.PAUSED : PHASE.PLAY;
    playClick();
  }
  if (world.phase === PHASE.PLAY) {
    if (input.clickedPlayer) {
      const mate = nearestTeammateTo(input.clickedPlayer);
      if (mate && mate.id !== world.activeId) {
        world.activeId = mate.id;
        input.moveTarget = null;
        playClick();
      }
    }
    if (input.switchPressed) switchPlayer();
    if (input.passPressed) tryPass();
    if (input.shootAt) tryShoot(0.85, input.shootAt);
    // Space charges the shot; releasing it lets fly. A quick tap shoots mid-power.
    if (input.shootHeld) {
      world.shotCharge = Math.min(1, world.shotCharge + dt * 1.4);
    } else if (world.shotCharge > 0) {
      tryShoot(Math.max(0.25, world.shotCharge), null);
      world.shotCharge = 0;
    } else if (input.shootPressed) {
      world.shotCharge = 0.01;
    }

    // Auto-switch to the home player nearest the ball when it changes hands.
    const ball = world.ball;
    const active = activePlayer(world);
    if (active && ball.lastTouch && ball.lastTouch.team === 'away') {
      let best = active;
      let bestDist = Math.hypot(active.x - ball.x, active.y - ball.y);
      for (const mate of teamPlayers(world, 'home')) {
        if (mate.role === 'GK') continue;
        const d = Math.hypot(mate.x - ball.x, mate.y - ball.y);
        if (d < bestDist - 30) {
          bestDist = d;
          best = mate;
        }
      }
      if (best !== active) world.activeId = best.id;
    }

    const moves = aiMoves(world);
    moves[world.activeId] = humanMove(dt);
    const before = world.phase;
    const event = stepWorld(world, moves, dt);
    if (event === 'goal') {
      playWhistle(2);
      playCheer();
      announce(`Goal! ${world.scoreHome} - ${world.scoreAway}.`);
    }
    if (event === 'fulltime') {
      playWhistle(1);
      saveBest();
      world.best = readBest();
      announce(`Full time: Ember Foxes ${world.scoreHome}, Tide Rovers ${world.scoreAway}. ${resultText(world)}.`);
    }
    if (before === PHASE.PLAY && world.phase === PHASE.PLAY) {
      const speed = Math.hypot(world.ball.vx, world.ball.vy);
      if (lastBallSpeed < 500 && speed >= 500) playKick(0.9);
      lastBallSpeed = speed;
    }
  }
  consumePresses(input);
}

let last = performance.now();
let acc = 0;

function loop(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += elapsed;
  while (acc >= STEP) {
    frame(now, STEP);
    acc -= STEP;
  }
  render(ctx, world, now / 1000, isMuted());
  requestAnimationFrame(loop);
}

window.addEventListener('resize', fitCanvas);
canvas.addEventListener('mousedown', unlockAudio);
fitCanvas();

if (shotName) {
  // A screenshot scene: render the staged frame once and hold it still.
  render(ctx, world, 1.0, true);
  document.title = `Ember Kickoff — ${shotName}`;
} else {
  announce('Ember Kickoff. Press Enter to start the match.');
  requestAnimationFrame(loop);
}
