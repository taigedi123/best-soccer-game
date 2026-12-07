// Ember Kickoff AI: how every player the human does not control moves. One set
// of rules drives both teams — teammates hold a shape and offer passes, the
// nearest defender presses the ball, goalkeepers guard their line — so the
// away side plays the same game the home side's AI teammates do. The away
// side runs a touch slower, which is the game's difficulty.

import { BALL, FORMATION, GOAL, PITCH, PLAYER } from './config.js';
import { activePlayer, attackGoalCentre, bestPassTarget, goalMouthBottom, goalMouthTop, kickBall, teamPlayers } from './world.js';

const AWAY_PACE = 0.94;

/** Where a player stands when their team has the ball, in pitch fractions. */
const ATTACK_SPOTS = [
  { x: 0.05, y: 0.5 },
  { x: 0.3, y: 0.24 },
  { x: 0.3, y: 0.76 },
  { x: 0.55, y: 0.5 },
  { x: 0.74, y: 0.5 },
];

function clampToPitch(x, y) {
  return {
    x: Math.max(PITCH.x + 16, Math.min(PITCH.x + PITCH.width - 16, x)),
    y: Math.max(PITCH.y + 16, Math.min(PITCH.y + PITCH.height - 16, y)),
  };
}

function moveToward(player, tx, ty, pace, sprint) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 6) return { x: 0, y: 0, sprint: false };
  const speed = PLAYER.speed * pace * (dist < 60 ? dist / 60 : 1);
  return { x: (dx / dist) * speed, y: (dy / dist) * speed, sprint: Boolean(sprint) && dist > 140 };
}

function nearestToBall(world, teamKey) {
  let best = null;
  let bestDist = Infinity;
  for (const p of teamPlayers(world, teamKey)) {
    const d = Math.hypot(p.x - world.ball.x, p.y - world.ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { player: best, dist: bestDist };
}

/** Which team, if any, has the ball under control right now. */
export function possessingTeam(world) {
  const touch = world.ball.lastTouch;
  if (!touch) return null;
  const d = Math.hypot(touch.x - world.ball.x, touch.y - world.ball.y);
  return d < BALL.controlRadius + 26 ? touch.team : null;
}

function keeperSpot(world, keeper) {
  const ownGoalX = keeper.team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
  const inward = keeper.team === 'home' ? 1 : -1;
  // Stand a step off the line, shading toward the ball's height.
  const ballY = world.ball.y;
  const y = PITCH.y + PITCH.height / 2 + (ballY - (PITCH.y + PITCH.height / 2)) * 0.32;
  const ballClose = Math.abs(world.ball.x - ownGoalX) < 260;
  // Stand on the line, a step off it — any further out and the keeper is
  // standing in the path of shots aimed at the far corner.
  const x = ownGoalX + inward * (ballClose ? 10 : 16);
  return { x, y: Math.max(goalMouthTop() - 30, Math.min(goalMouthBottom() + 30, y)) };
}

function supportSpot(world, player, index) {
  const spot = ATTACK_SPOTS[index] || ATTACK_SPOTS[4];
  const attacksRight = player.team === 'home';
  const fx = attacksRight ? spot.x : 1 - spot.x;
  // Drift toward the ball's half so the shape stays connected to play.
  const ballPull = (world.ball.x - (PITCH.x + PITCH.width / 2)) / PITCH.width * 90;
  const p = clampToPitch(
    PITCH.x + fx * PITCH.width + (attacksRight ? ballPull : -ballPull) * 0.4,
    PITCH.y + spot.y * PITCH.height + (world.ball.y - (PITCH.y + PITCH.height / 2)) * 0.18,
  );
  return p;
}

/** The carrier's decision each step: dribble, pass or shoot. Returns a move. */
function carrierMove(world, player, pace) {
  const ball = world.ball;
  const goal = attackGoalCentre(player.team);
  const distGoal = Math.hypot(goal.x - ball.x, goal.y - ball.y);
  // A kickoff is passed, never dribbled: the taker lays it back to a
  // teammate at once, or the nearest opponent steals it off the spot.
  const centreX = PITCH.x + PITCH.width / 2;
  const centreY = PITCH.y + PITCH.height / 2;
  if (Math.hypot(ball.x - centreX, ball.y - centreY) < 60 && player.role === 'FW') {
    const back = bestPassTarget(world, player, centreX - goal.x, 0);
    if (back) {
      kickBall(world, player, back.x, back.y, 0.35, 0.05);
      player.passCooldown = 1.2;
      if (player.team === 'home') world.stats.homePasses += 1;
      else world.stats.awayPasses += 1;
      return { x: 0, y: 0, sprint: false };
    }
  }
  const nearestFoe = nearestToBall(world, player.team === 'home' ? 'away' : 'home');
  // Pressed means a defender is right on the carrier's boots, about to
  // make the tackle: the carrier gets a chance to dribble past first.
  const pressed = nearestFoe.dist < 32;
  // Shoot only from range and only when pressed or close in: hopeful
  // pot-shots from halfway are a wasted attack, so the carrier works the
  // ball closer or finds a pass instead.
  const inShootingRange = distGoal < 240;

  if (inShootingRange && player.kickCooldown <= 0 && (pressed || distGoal < 160)) {
    // Shoot: aim at the far corner from the goalkeeper's position, with a
    // little human error so not every shot is on target.
    const keeper = teamPlayers(world, player.team === 'home' ? 'away' : 'home').find((p) => p.role === 'GK');
    let aimY = keeper && keeper.y < PITCH.y + PITCH.height / 2
      ? goalMouthBottom() - 16
      : goalMouthTop() + 16;
    aimY += (world.random() - 0.5) * 50;
    const power = Math.min(1, 0.55 + (240 - distGoal) / 240 * 0.45);
    kickBall(world, player, goal.x, aimY, power, 0.35);
    // A shot takes a second to recover from: no instant re-strike of a block.
    player.kickCooldown = 1.0;
    if (player.team === 'home') world.stats.homeShots += 1;
    else world.stats.awayShots += 1;
    return { x: 0, y: 0, sprint: false };
  }
  if (pressed && player.passCooldown <= 0) {
    const target = bestPassTarget(world, player, goal.x - ball.x, goal.y - ball.y);
    // Pass only when a teammate is genuinely upfield of the ball, or the
    // carrier is pinned in their own third: under pressure with nobody
    // ahead, the carrier dribbles out of trouble instead of passing for
    // its own sake, or the ball just ping-pongs between teammates.
    if (target) {
      const tx = target.x - player.x;
      const ty = target.y - player.y;
      const tlen = Math.hypot(tx, ty) || 1;
      const glen = Math.hypot(goal.x - ball.x, goal.y - ball.y) || 1;
      const alignment = (tx * (goal.x - ball.x) + ty * (goal.y - ball.y)) / (tlen * glen);
      const ownThird = player.team === 'home'
        ? ball.x < PITCH.x + PITCH.width * 0.33
        : ball.x > PITCH.x + PITCH.width * 0.67;
      if (alignment > 0.1 || ownThird) {
        const lead = 0.25;
        kickBall(world, player,
          target.x + target.vx * lead, target.y + target.vy * lead,
          0.45, 0.05);
        player.passCooldown = 1.2;
        if (player.team === 'home') world.stats.homePasses += 1;
        else world.stats.awayPasses += 1;
        return { x: 0, y: 0, sprint: false };
      }
    }
  }
  // Dribble at the goal, veering away from the nearest defender.
  let ax = goal.x - player.x;
  let ay = goal.y - player.y;
  const alen = Math.hypot(ax, ay) || 1;
  ax /= alen;
  ay /= alen;
  if (nearestFoe.player) {
    const fx = player.x - nearestFoe.player.x;
    const fy = player.y - nearestFoe.player.y;
    const flen = Math.hypot(fx, fy) || 1;
    ax += (fx / flen) * 0.3;
    ay += (fy / flen) * 0.3;
  }
  const len = Math.hypot(ax, ay) || 1;
  // Sprint only with space: a carrier sprinting through a defender's
  // challenge just runs into the tackle. The carrier keeps a half-step on
  // the presser — they know where they are going — so a dribble can beat
  // a defender one on one instead of always ending in a tackle.
  return { x: (ax / len) * PLAYER.speed * pace * 1.06, y: (ay / len) * PLAYER.speed * pace * 1.06, sprint: distGoal > 200 && nearestFoe.dist > 90 };
}

/**
 * One step of AI for every non-human player. Returns the moves map stepWorld
 * wants, plus any AI pass/shot already taken inside this call. The human's
 * active player is left out: main.js moves them.
 */
export function aiMoves(world) {
  const moves = {};
  const active = activePlayer(world);
  const possession = possessingTeam(world);
  const ball = world.ball;

  for (const player of world.players) {
    if (active && player.id === active.id) continue;
    const pace = player.team === 'away' ? AWAY_PACE : 1;
    const index = teamPlayers(world, player.team).indexOf(player);
    const isCarrier = ball.lastTouch === player
      && Math.hypot(player.x - ball.x, player.y - ball.y) < BALL.controlRadius + 26;

    if (player.role === 'GK') {
      const ownGoalX = player.team === 'home' ? PITCH.x : PITCH.x + PITCH.width;
      const inward = player.team === 'home' ? 1 : -1;
      // A hard shot heading for the goal: dive for where it will cross the
      // line, instead of standing on the spot it was aimed from.
      const towardGoal = player.team === 'home' ? ball.vx < -300 : ball.vx > 300;
      const distToLine = Math.abs(ball.x - ownGoalX);
      if (towardGoal && distToLine < 420 && ball.z < 30) {
        const t = distToLine / Math.abs(ball.vx);
        const interceptY = Math.max(goalMouthTop() - 24, Math.min(goalMouthBottom() + 24,
          ball.y + ball.vy * t));
        // The keeper dives at running pace, not a sprint: a shot struck
        // close in beats them to the corner, a shot from distance does not.
        // They stay on their line and move along it — stepping out to meet
        // the ball would cut the shot off before it reaches the goal.
        moves[player.id] = moveToward(player, ownGoalX + inward * 2, interceptY, pace * 0.8, false);
        continue;
      }
      const ballLoose = Math.hypot(player.x - ball.x, player.y - ball.y) < 90
        && Math.abs(ball.x - ownGoalX) < 170
        && Math.hypot(ball.vx, ball.vy) < 300;
      if (ballLoose) {
        moves[player.id] = moveToward(player, ball.x, ball.y, pace * 1.15, true);
        if (Math.hypot(player.x - ball.x, player.y - ball.y) < BALL.controlRadius + 10 && player.kickCooldown <= 0) {
          // A keeper smothers the ball and clears it upfield.
          const up = player.team === 'home' ? 1 : -1;
          kickBall(world, player, PITCH.x + PITCH.width / 2 + up * 260, PITCH.y + PITCH.height / 2, 0.55, 0.3);
        }
      } else {
        const spot = keeperSpot(world, player);
        moves[player.id] = moveToward(player, spot.x, spot.y, pace, false);
      }
      continue;
    }

    if (isCarrier) {
      moves[player.id] = carrierMove(world, player, pace);
      continue;
    }

    const myTeamHasIt = possession === player.team;
    if (myTeamHasIt) {
      const spot = supportSpot(world, player, index);
      moves[player.id] = moveToward(player, spot.x, spot.y, pace, false);
      continue;
    }

    // Defending: the nearest outfield player presses, the rest hold a goal-side shape.
    const presser = nearestToBall(world, player.team);
    const isPresser = presser.player === player && presser.dist < 420;
    if (isPresser) {
      // The presser hunts the ball carrier at full pace: close enough and
      // the nearest-player rule in the world hands them the ball — the tackle.
      // They sprint only from distance; up close they stay on their feet,
      // or the carrier skips past them every time.
      const chase = moveToward(player, ball.x, ball.y, pace * 1.12, presser.dist > 200);
      moves[player.id] = chase;
    } else {
      const homeSpot = FORMATION[index] || FORMATION[4];
      const attacksRight = player.team === 'home';
      const fx = attacksRight ? homeSpot.x : 1 - homeSpot.x;
      const spot = clampToPitch(
        PITCH.x + fx * PITCH.width + (ball.x - (PITCH.x + PITCH.width / 2)) * 0.12,
        PITCH.y + homeSpot.y * PITCH.height + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.12,
      );
      moves[player.id] = moveToward(player, spot.x, spot.y, pace, false);
    }
  }
  return moves;
}

/**
 * A simple autopilot for the human side, used only by the screenshot scenes:
 * the active player chases the ball, and when they have it they drive at the
 * goal and shoot when in range — the same decisions carrierMove makes.
 */
export function autopilotMove(world) {
  const active = activePlayer(world);
  if (!active) return null;
  const goal = attackGoalCentre('home');
  const distBall = Math.hypot(active.x - world.ball.x, active.y - world.ball.y);
  const distGoal = Math.hypot(goal.x - world.ball.x, goal.y - world.ball.y);
  const hasBall = world.ball.lastTouch === active && distBall < BALL.controlRadius + 26;
  if (hasBall) {
    // A kickoff is passed, never dribbled: lay it back to a teammate.
    const centreX = PITCH.x + PITCH.width / 2;
    const centreY = PITCH.y + PITCH.height / 2;
    if (Math.hypot(world.ball.x - centreX, world.ball.y - centreY) < 60) {
      const back = bestPassTarget(world, active, centreX - goal.x, 0);
      if (back) {
        kickBall(world, active, back.x, back.y, 0.35, 0.05);
        world.stats.homePasses += 1;
        return { x: 0, y: 0, sprint: false };
      }
    }
    if (distGoal < 260 && active.kickCooldown <= 0) {
      const keeper = teamPlayers(world, 'away').find((p) => p.role === 'GK');
      const aimY = keeper && keeper.y < PITCH.y + PITCH.height / 2
        ? goalMouthBottom() - 16
        : goalMouthTop() + 16;
      kickBall(world, active, goal.x, aimY, 0.9, 0.4);
      active.kickCooldown = 1.0;
      world.stats.homeShots += 1;
      return { x: 0, y: 0, sprint: false };
    }
    // Dribble at the goal, veering away from the nearest defender.
    const nearestFoe = nearestToBall(world, 'away');
    let ax = goal.x - active.x;
    let ay = goal.y - active.y;
    const alen = Math.hypot(ax, ay) || 1;
    ax /= alen;
    ay /= alen;
    if (nearestFoe.player && nearestFoe.dist < 120) {
      const fx = active.x - nearestFoe.player.x;
      const fy = active.y - nearestFoe.player.y;
      const flen = Math.hypot(fx, fy) || 1;
      ax += (fx / flen) * 0.5;
      ay += (fy / flen) * 0.5;
    }
    const len = Math.hypot(ax, ay) || 1;
    return { x: (ax / len) * PLAYER.speed, y: (ay / len) * PLAYER.speed, sprint: distGoal > 200 };
  }
  return moveToward(active, world.ball.x, world.ball.y, 1, true);
}
