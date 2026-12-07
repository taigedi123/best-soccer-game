// Ember Kickoff renderer: everything the player sees, drawn on one canvas.
// The pitch with its markings, both goals, the crowd around it, the players
// and the ball (with a shadow that shows a shot rising), the scoreboard and
// clock, the goal banner and the title and full-time screens.

import { GOAL, PALETTE, PITCH, PLAYER, TEAMS, VIEW } from './config.js';
import { activePlayer, clockText, goalMouthBottom, goalMouthTop, resultText } from './world.js';
import { buttonBoxes } from './input.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour, align = 'center', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** The crowd: dots in the stands whose bounce follows world.crowd. */
function drawCrowd(ctx, world, time) {
  const colours = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];
  const excite = world.crowd;
  for (let side = 0; side < 2; side += 1) {
    const yBase = side === 0 ? 34 : VIEW.height - 34;
    for (let i = 0; i < 64; i += 1) {
      const x = 60 + i * 19;
      const phase = (i * 0.7 + time * (2 + excite * 6)) % (Math.PI * 2);
      const bounce = Math.abs(Math.sin(phase)) * (3 + excite * 9);
      const seed = (i * 37 + side * 13) % 4;
      ctx.fillStyle = colours[seed];
      ctx.beginPath();
      ctx.arc(x, yBase - bounce, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Side stands.
  for (let side = 0; side < 2; side += 1) {
    const xBase = side === 0 ? 34 : VIEW.width - 34;
    for (let i = 0; i < 22; i += 1) {
      const y = 110 + i * 23;
      const phase = (i * 0.9 + time * (2 + excite * 5)) % (Math.PI * 2);
      const bounce = Math.abs(Math.sin(phase)) * (2 + excite * 7);
      const seed = (i * 29 + side * 7) % 4;
      ctx.fillStyle = colours[seed];
      ctx.beginPath();
      ctx.arc(xBase - bounce * 0.4, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
    ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
  }
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty areas and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH.y + 108, 150, PITCH.height - 216);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), PITCH.y + 188, 62, PITCH.height - 376);
    // Penalty spot and arc.
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, PITCH.y + PITCH.height / 2, 62, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
      ctx.beginPath();
      ctx.arc(x0, cy, 18, side === 0 ? (cy === PITCH.y ? 0 : -Math.PI / 2) : (cy === PITCH.y ? Math.PI / 2 : Math.PI), side === 0 ? (cy === PITCH.y ? Math.PI / 2 : 0) : (cy === PITCH.y ? Math.PI : Math.PI * 3 / 2));
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
    // Net: a pale mesh behind the mouth.
    ctx.fillStyle = 'rgba(244,247,242,0.16)';
    ctx.fillRect(x0, goalMouthTop(), GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(244,247,242,0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x0 + (i * GOAL.depth) / 5, goalMouthTop());
      ctx.lineTo(x0 + (i * GOAL.depth) / 5, goalMouthBottom());
      ctx.stroke();
    }
    for (let i = 1; i < 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x0, goalMouthTop() + (i * GOAL.mouth) / 6);
      ctx.lineTo(x0 + GOAL.depth, goalMouthTop() + (i * GOAL.mouth) / 6);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#f4f7f2';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side === 0 ? PITCH.x : PITCH.x + PITCH.width, goalMouthTop());
    ctx.lineTo(side === 0 ? PITCH.x : PITCH.x + PITCH.width, goalMouthBottom());
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x0, goalMouthTop());
    ctx.lineTo(side === 0 ? PITCH.x : PITCH.x + PITCH.width, goalMouthTop());
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x0, goalMouthBottom());
    ctx.lineTo(side === 0 ? PITCH.x : PITCH.x + PITCH.width, goalMouthBottom());
    ctx.stroke();
  }
}

function drawPlayer(ctx, world, player, time) {
  const team = player.team === 'home' ? TEAMS.home : TEAMS.away;
  const isActive = activePlayer(world) === player;
  const running = Math.hypot(player.vx, player.vy) > 40;
  const bob = running ? Math.sin(time * 14 + player.x * 0.05) * 2 : 0;

  // Shadow.
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + PLAYER.radius - 2, PLAYER.radius * 0.9, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Active-player ring and stamina bar.
  if (isActive) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob, PLAYER.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, player.x - 20, player.y - PLAYER.radius - 14, 40, 6, 3);
    ctx.fill();
    ctx.fillStyle = player.stamina > 20 ? '#7be495' : '#ff5d5d';
    roundRect(ctx, player.x - 20, player.y - PLAYER.radius - 14, 40 * (player.stamina / 100), 6, 3);
    ctx.fill();
    // Direction arrow above the active player.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - PLAYER.radius - 22);
    ctx.lineTo(player.x - 6, player.y - PLAYER.radius - 12);
    ctx.lineTo(player.x + 6, player.y - PLAYER.radius - 12);
    ctx.closePath();
    ctx.fill();
  }

  // Body: kit shirt, head, socks stripe.
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(player.x, player.y + bob, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.kitDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = team.trim;
  ctx.beginPath();
  ctx.arc(player.x, player.y + bob - 4, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.socks;
  ctx.fillRect(player.x - 8, player.y + bob + PLAYER.radius - 6, 16, 4);
  // Shirt number = formation slot.
  const slot = world.players.filter((p) => p.team === player.team).indexOf(player) + 1;
  text(ctx, String(slot), player.x, player.y + bob + 1, 13, team.trim === '#fff3d6' ? '#5c3a00' : '#04332c', 'center', 800);
  if (player.role === 'GK') {
    text(ctx, 'GK', player.x, player.y - PLAYER.radius - 8, 10, '#ffffff', 'center', 800);
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  const height = ball.z;
  const scale = 1 + height / 260;
  // Shadow stays on the grass and shrinks as the ball rises.
  const shadowR = 10 * Math.max(0.45, 1 - height / 220);
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 8, shadowR, shadowR * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Speed trail.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 320) {
    ctx.strokeStyle = 'rgba(248,248,242,0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - height - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x, ball.y - height);
    ctx.stroke();
  }
  const bx = ball.x;
  const by = ball.y - height;
  ctx.fillStyle = '#f8f8f2';
  ctx.beginPath();
  ctx.arc(bx, by, 9 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#20242a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#20242a';
  ctx.beginPath();
  ctx.arc(bx, by, 3.2 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#20242a';
  ctx.beginPath();
  ctx.arc(bx - 5 * scale, by - 4 * scale, 1.6, 0, Math.PI * 2);
  ctx.arc(bx + 5 * scale, by - 4 * scale, 1.6, 0, Math.PI * 2);
  ctx.arc(bx, by + 6 * scale, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, world, muted) {
  const cx = VIEW.width / 2;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, cx - 250, 8, 500, 52, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, cx - 250, 8, 500, 52, 10);
  ctx.stroke();
  text(ctx, 'EMBER FOXES', cx - 168, 26, 15, TEAMS.home.kit, 'center', 800);
  text(ctx, 'TIDE ROVERS', cx + 168, 26, 15, TEAMS.away.kit, 'center', 800);
  text(ctx, `${world.scoreHome}  :  ${world.scoreAway}`, cx, 28, 26, PALETTE.text, 'center', 800);
  text(ctx, clockText(world), cx, 48, 13, PALETTE.muted, 'center', 700);
}

function drawButtons(ctx, world) {
  const charging = world.shotCharge > 0;
  for (const box of buttonBoxes()) {
    const isShoot = box.id === 'shoot';
    ctx.fillStyle = isShoot && charging ? '#ff8f1f' : 'rgba(8, 26, 17, 0.85)';
    roundRect(ctx, box.x, box.y, box.w, box.h, 8);
    ctx.fill();
    ctx.strokeStyle = isShoot && charging ? '#ffffff' : PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    roundRect(ctx, box.x, box.y, box.w, box.h, 8);
    ctx.stroke();
    text(ctx, box.label, box.x + box.w / 2, box.y + box.h / 2 + 1, 13, PALETTE.text, 'center', 800);
    if (isShoot && charging) {
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, box.x + 8, box.y + box.h - 8, (box.w - 16) * Math.min(1, world.shotCharge), 4, 2);
      ctx.fill();
    }
  }
  text(ctx, 'Click the pitch to run there · Click a teammate to switch · Double-click to shoot toward a spot', 96, 650, 13, PALETTE.muted, 'left', 600);
}

function drawBanner(ctx, world) {
  // The full-time panel carries its own title: no banner behind it.
  if (!world.banner || world.phase === 'fulltime') return;
  const pulse = 1 + Math.sin(performance.now() / 130) * 0.02;
  ctx.save();
  ctx.translate(VIEW.width / 2, 300);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(8, 26, 17, 0.82)';
  roundRect(ctx, -260, -44, 520, 88, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 2;
  roundRect(ctx, -260, -44, 520, 88, 14);
  ctx.stroke();
  text(ctx, world.banner, 0, 2, 40, PALETTE.accent, 'center', 900);
  ctx.restore();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 14);
  ctx.stroke();
}

function drawTitle(ctx, world) {
  panel(ctx, 290, 130, 700, 400);
  text(ctx, 'EMBER KICKOFF', 640, 178, 52, PALETTE.accent, 'center', 900);
  text(ctx, 'Ember Foxes  vs  Tide Rovers  ·  5-a-side  ·  2-minute match', 640, 224, 17, PALETTE.text, 'center', 700);
  text(ctx, 'First to the final whistle wins. Boards keep the ball in play —', 640, 262, 15, PALETTE.muted, 'center', 600);
  text(ctx, 'no throw-ins, just end-to-end football.', 640, 284, 15, PALETTE.muted, 'center', 600);
  text(ctx, 'WASD / Arrows — move     Space (hold) — charge & shoot     X — pass', 640, 330, 15, PALETTE.text, 'center', 700);
  text(ctx, 'Shift — sprint (uses stamina)     Q — switch player     P — pause     M — mute', 640, 356, 15, PALETTE.text, 'center', 700);
  text(ctx, 'Mouse — click to run there, click a teammate to switch, double-click to shoot', 640, 382, 15, PALETTE.text, 'center', 700);
  text(ctx, 'Press ENTER or click to kick off', 640, 434, 20, '#ffffff', 'center', 800);
  text(ctx, 'An original game — no real clubs, no copied art or music.', 640, 492, 13, PALETTE.muted, 'center', 600);
}

function drawFullTime(ctx, world) {
  panel(ctx, 330, 150, 620, 360);
  text(ctx, 'FULL TIME', 640, 196, 44, PALETTE.accent, 'center', 900);
  text(ctx, resultText(world), 640, 244, 24, PALETTE.text, 'center', 800);
  text(ctx, `Ember Foxes  ${world.scoreHome}  –  ${world.scoreAway}  Tide Rovers`, 640, 292, 26, PALETTE.text, 'center', 800);
  text(ctx, `Shots   ${world.stats.homeShots} – ${world.stats.awayShots}      Passes   ${world.stats.homePasses} – ${world.stats.awayPasses}`, 640, 338, 15, PALETTE.muted, 'center', 700);
  const best = world.best || null;
  if (best) text(ctx, `Best result so far: ${best}`, 640, 372, 14, PALETTE.muted, 'center', 600);
  text(ctx, 'Press R to play again', 640, 428, 19, '#ffffff', 'center', 800);
  text(ctx, 'Thanks for playing Ember Kickoff!', 640, 470, 14, PALETTE.muted, 'center', 600);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4, 12, 8, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 440, 280, 400, 140);
  text(ctx, 'PAUSED', 640, 322, 36, PALETTE.text, 'center', 900);
  text(ctx, 'P or Esc to resume · R to restart', 640, 366, 15, PALETTE.muted, 'center', 700);
}

/** Draw the whole game for the current state. `time` is seconds since load. */
export function render(ctx, world, time, muted) {
  ctx.fillStyle = PALETTE.page;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawCrowd(ctx, world, time);
  drawPitch(ctx);
  drawGoals(ctx);
  // Players sorted by height so the lower ones draw over the upper ones.
  const players = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of players) drawPlayer(ctx, world, p, time);
  drawBall(ctx, world);
  drawParticles(ctx, world);
  drawScoreboard(ctx, world, muted);
  if (world.phase === 'play' || world.phase === 'goal') drawButtons(ctx, world);
  drawBanner(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'fulltime') drawFullTime(ctx, world);
  if (world.phase === 'paused') drawPaused(ctx);
}
