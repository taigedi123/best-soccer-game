// The screenshot scenes behind ?shot=cover|play|goal|fulltime. Each one plays
// the real rules forward from a fresh match, steered by the same autopilot
// that drives the human side in ai.js, so the frame is what a real game
// looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { PHASE, createWorld, startMatch, stepWorld } from './world.js';
import { aiMoves, autopilotMove } from './ai.js';

const SAMPLE_SECONDS = 45;

/** Run the match forward up to `seconds`, stopping the moment a goal is scored. */
function simulateUntilGoal(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.phase === PHASE.GOAL || world.phase === PHASE.FULLTIME) return;
    const moves = aiMoves(world);
    const active = autopilotMove(world);
    if (active) moves[world.activeId] = active;
    stepWorld(world, moves, STEP);
  }
}
/** Run the match forward `seconds` with the autopilot on the ball. */
function simulate(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.phase === PHASE.FULLTIME) break;
    const moves = aiMoves(world);
    const active = autopilotMove(world);
    if (active) moves[world.activeId] = active;
    stepWorld(world, moves, STEP);
    if (world.phase === PHASE.GOAL) {
      // Let the celebration finish so the frame is live play again.
      while (world.phase === PHASE.GOAL) stepWorld(world, {}, STEP);
    }
  }
}

/**
 * Set `world` to the named scene and return the phase to draw. The world is
 * left in that phase, frozen: main.js renders one frame and stops.
 */
export function stageShot(name, seed = 7) {
  const world = createWorld(seed);
  world.shotCharge = 0;
  world.best = 'Ember Foxes 2 – 1 Tide Rovers';
  if (name === 'goal') {
    startMatch(world);
    // A shooting chance, set up on the edge of the box: the autopilot takes
    // the shot and the frame catches the celebration. Retry at the other
    // corner if the keeper smothers the first attempt.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const forward = world.players.find((p) => p.id === 'home-4');
      forward.x = 1040;
      forward.y = 340 + attempt * 40;
      world.ball.x = 1066;
      world.ball.y = 340 + attempt * 40;
      world.ball.vx = 0;
      world.ball.vy = 0;
      world.ball.lastTouch = forward;
      simulateUntilGoal(world, 3);
      if (world.phase === PHASE.GOAL || world.scoreHome > 0) break;
      if (attempt < 2) startMatch(world);
    }
    // Freeze a moment into the celebration, banner up and crowd roaring.
    if (world.phase === PHASE.GOAL) {
      stepWorld(world, {}, STEP * 30);
    }
    return world;
  }
  if (name === 'fulltime') {
    // A different seed, so the full-time screen shows a match with goals.
    const ft = createWorld(23);
    ft.shotCharge = 0;
    ft.best = 'Ember Foxes 2 – 1 Tide Rovers';
    startMatch(ft);
    simulate(ft, 400);
    if (ft.phase !== PHASE.FULLTIME) {
      // The clock ends every match at two minutes; force the whistle if a
      // long celebration held it past the limit.
      ft.time = 120;
      stepWorld(ft, aiMoves(ft), STEP);
    }
    return ft;
  }
  if (name === 'play') {
    // A later passage of play from a match with goals: the score has
    // changed and the teams are building again after the restart.
    const play = createWorld(11);
    play.shotCharge = 0;
    play.best = 'Ember Foxes 2 – 1 Tide Rovers';
    startMatch(play);
    let waited = 0;
    while (waited < 100 && play.scoreHome + play.scoreAway === 0) {
      simulate(play, 5);
      waited += 5;
      if (play.phase === PHASE.FULLTIME) break;
    }
    if (play.scoreHome + play.scoreAway > 0) simulate(play, 12);
    if (play.phase === PHASE.GOAL) {
      while (play.phase === PHASE.GOAL) stepWorld(play, {}, STEP);
    }
    play.phase = PHASE.PLAY;
    return play;
  }
  // Cover: a live mid-match attack, the ball at the forwards' feet.
  // Simulate forward in short bursts until either side carries the ball
  // into the attacking third, so the frame shows an attack, not a kickoff.
  startMatch(world);
  let waited = 0;
  while (waited < 100) {
    simulate(world, 5);
    waited += 5;
    if (world.phase === PHASE.FULLTIME) break;
    const attack = world.ball.lastTouch && (
      (world.ball.x > 820 && world.ball.lastTouch.team === 'home')
      || (world.ball.x < 360 && world.ball.lastTouch.team === 'away'));
    if (world.phase === PHASE.PLAY && attack) break;
  }
  if (world.phase === PHASE.GOAL) {
    while (world.phase === PHASE.GOAL) stepWorld(world, {}, STEP);
  }
  world.phase = PHASE.PLAY;
  return world;
}
