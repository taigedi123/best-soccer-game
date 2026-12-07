// Keyboard and mouse input for Ember Kickoff. The game plays with either: keys
// move the active player and shoot or pass, and the mouse clicks a spot to run
// to, a teammate to switch to, or an on-screen button to pass, shoot or switch.

export const BUTTONS = {
  pass: { id: 'pass', label: 'PASS  (X)' },
  shoot: { id: 'shoot', label: 'SHOOT  (Space)' },
  switch: { id: 'switch', label: 'SWITCH  (Q)' },
};

/** On-screen buttons, in logical pixels; render.js draws them from these boxes. */
export function buttonBoxes() {
  const y = 668;
  return [
    { ...BUTTONS.pass, x: 896, y, w: 116, h: 38 },
    { ...BUTTONS.shoot, x: 1020, y, w: 140, h: 38 },
    { ...BUTTONS.switch, x: 1168, y, w: 104, h: 38 },
  ];
}

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    /** Logical mouse position, or null before the mouse moves over the game. */
    mouse: null,
    /** A pitch point the active player is running toward (mouse click), or null. */
    moveTarget: null,
    /** Queued one-shot actions, consumed by main.js each frame. */
    shootPressed: false,
    shootReleased: false,
    passPressed: false,
    switchPressed: false,
    pausePressed: false,
    restartPressed: false,
    startPressed: false,
    mutePressed: false,
    /** True while Space is held: the shot charges until it is released. */
    shootHeld: false,
    /** The last click point, for double-click shooting. */
    lastClickAt: 0,
    lastClickX: 0,
    lastClickY: 0,
    /** True when the player double-clicked the pitch: shoot toward that point. */
    shootAt: null,
    /** A teammate the player clicked on: switch control to them. */
    clickedPlayer: null,
  };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    input.keys.add(key);
    if (key === ' ') {
      input.shootHeld = true;
      input.shootPressed = true;
    }
    if (key === 'x' || key === 'k') input.passPressed = true;
    if (key === 'q' || key === 'tab') input.switchPressed = true;
    if (key === 'p' || key === 'escape') input.pausePressed = true;
    if (key === 'r') input.restartPressed = true;
    if (key === 'enter') input.startPressed = true;
    if (key === 'm') input.mutePressed = true;
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    input.keys.delete(key);
    if (key === ' ') {
      input.shootHeld = false;
      input.shootReleased = true;
    }
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.shootHeld = false;
  });

  canvas.addEventListener('mousemove', (event) => {
    input.mouse = toLogical(event);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('mousedown', (event) => {
    const point = toLogical(event);
    input.mouse = point;
    const now = performance.now();
    // A quick second click on the pitch shoots toward that spot.
    if (now - input.lastClickAt < 350 && Math.hypot(point.x - input.lastClickX, point.y - input.lastClickY) < 40) {
      input.shootAt = { x: point.x, y: point.y };
      input.lastClickAt = 0;
      return;
    }
    input.lastClickAt = now;
    input.lastClickX = point.x;
    input.lastClickY = point.y;
    if (event.button === 2) {
      input.passPressed = true;
      return;
    }
    for (const box of buttonBoxes()) {
      if (box.hidden) continue;
      if (point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h) {
        if (box.id === 'pass') input.passPressed = true;
        if (box.id === 'shoot') input.shootPressed = true;
        if (box.id === 'switch') input.switchPressed = true;
        return;
      }
    }
    input.clickedPlayer = { x: point.x, y: point.y };
    input.moveTarget = { x: point.x, y: point.y };
  });

  return input;
}

/** The movement keys held down, as a unit-ish direction vector. */
export function moveDirection(input) {
  let x = 0;
  let y = 0;
  const keys = input.keys;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (keys.has('w') || keys.has('arrowup')) y -= 1;
  if (keys.has('s') || keys.has('arrowdown')) y += 1;
  const len = Math.hypot(x, y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}

export function sprintHeld(input) {
  return input.keys.has('shift');
}

/** Clear the one-shot flags after main.js has read them for this frame. */
export function consumePresses(input) {
  input.shootPressed = false;
  input.shootReleased = false;
  input.passPressed = false;
  input.switchPressed = false;
  input.pausePressed = false;
  input.restartPressed = false;
  input.startPressed = false;
  input.mutePressed = false;
  input.shootAt = null;
  input.clickedPlayer = null;
}
