// input.js — keyboard and mouse, translated into flight controls each frame.
// Arrows / WASD fly her (pull Down or S to climb, like a real stick),
// Shift/Ctrl work the throttle, G gear, F flaps, Space brake, C camera,
// P pause, M mute, R restart. Dragging the mouse steers; the wheel throttles.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();       // edge-triggered, cleared each frame
    this.mouseSteer = null;         // {x, y} in -1..1 while dragging
    this.wheelThrottle = 0;
    this.click = null;              // {x, y} in canvas pixels, for menus
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseSteer = null; });

    let dragging = false;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      const p = this.toCanvas(e);
      this.click = p;
      this.mouseSteer = this.steerFrom(p);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (dragging) this.mouseSteer = this.steerFrom(this.toCanvas(e));
    });
    const end = () => { dragging = false; this.mouseSteer = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointerleave', end);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheelThrottle += e.deltaY < 0 ? 0.14 : -0.14;
    }, { passive: false });
  }

  toCanvas(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (this.canvas.width / rect.width),
      y: (e.clientY - rect.top) * (this.canvas.height / rect.height),
    };
  }

  steerFrom(p) {
    return {
      x: clampUnit((p.x / this.canvas.width - 0.5) * 2.6),
      y: clampUnit((p.y / this.canvas.height - 0.5) * 2.6),
    };
  }

  down(...names) { return names.some((n) => this.keys.has(n)); }
  wasPressed(...names) { return names.some((n) => this.pressed.has(n)); }

  // The control bundle flight.js consumes, plus one-shot UI actions.
  read() {
    let pitch = 0, roll = 0;
    if (this.down('arrowdown', 's')) pitch += 1;      // pull back: climb
    if (this.down('arrowup', 'w')) pitch -= 1;        // push forward: descend
    if (this.down('arrowright', 'd')) roll += 1;
    if (this.down('arrowleft', 'a')) roll -= 1;
    if (this.mouseSteer) {
      roll = this.mouseSteer.x;
      pitch = this.mouseSteer.y;                      // drag down = pull up
    }
    let throttleDelta = 0;
    if (this.down('shift', '=', '+')) throttleDelta += 1;
    if (this.down('control', '-', '_')) throttleDelta -= 1;
    const wheel = this.wheelThrottle;
    this.wheelThrottle = 0;
    const out = {
      pitch, roll,
      throttleDelta: throttleDelta + wheel * 6,
      brake: this.down(' '),
      gearToggle: this.wasPressed('g'),
      flapCycle: this.wasPressed('f'),
      cameraToggle: this.wasPressed('c'),
      pauseToggle: this.wasPressed('p', 'escape'),
      muteToggle: this.wasPressed('m'),
      restart: this.wasPressed('r'),
      confirm: this.wasPressed('enter', ' '),
      click: this.click,
    };
    this.pressed.clear();
    this.click = null;
    return out;
  }
}

function clampUnit(v) { return Math.max(-1, Math.min(1, v)); }
