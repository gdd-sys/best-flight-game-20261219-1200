// flight.js — the aeroplane and the sortie: throttle, pitch, roll, stall,
// fuel, damage, ring scoring, takeoff and landing. No DOM; main.js feeds it
// control inputs each frame and reads back events to play sounds and toasts.

import { heightAt, isOverRunway, RUNWAY, buildRings } from './world.js';

export const DIFFICULTIES = {
  calm: { label: 'Calm Morning', wind: 2.5, gust: 0.6, fuel: 100, blurb: 'Light air, full tanks.' },
  breezy: { label: 'Sea Breeze', wind: 6, gust: 2.2, fuel: 88, blurb: 'A working breeze off the bay.' },
  gale: { label: 'Gale Day', wind: 11, gust: 5, fuel: 76, blurb: 'Gusts, short fuel, big score.' },
};

const STALL_SPEED = 30;        // m/s, flaps up
const MAX_SPEED = 92;          // m/s level, full throttle
const ROTATE_SPEED = 34;       // m/s to lift off cleanly
const GEAR_LIMIT = 62;         // m/s, gear down above this shakes the frame

export function newSortie(difficultyKey = 'calm') {
  const diff = DIFFICULTIES[difficultyKey] || DIFFICULTIES.calm;
  return {
    difficulty: difficultyKey,
    phase: 'rollout-start',    // rollout-start | flying | landed | crashed | ditched
    // Position and attitude. Heading 0 = north (+z), pitch/roll in radians.
    x: RUNWAY.x, y: RUNWAY.elevation + 2.2, z: RUNWAY.z - RUNWAY.length / 2 + 46,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, vy: 0, throttle: 0,
    gearDown: true, flaps: 0,          // flaps 0, 1, 2
    fuel: diff.fuel, hull: 100,
    onGround: true, stalled: false, engineOut: false,
    rings: buildRings(), nextRing: 0,
    score: 0, ringPoints: [], time: 0, distance: 0,
    windDir: 4.2, windSpeed: diff.wind, gust: diff.gust,
    message: '', messageAt: -9, shake: 0, propAngle: 0,
    landingGrade: '', finishedAt: 0, events: [],
  };
}

function emit(s, type, data) { s.events.push({ type, ...data }); }

export function say(s, text) { s.message = text; s.messageAt = s.time; }

function stallSpeed(s) { return STALL_SPEED - s.flaps * 3.5; }

// One physics step. controls: {pitch -1..1 (pull +), roll -1..1, throttleDelta,
// brake, gearToggle, flapCycle} — toggles are edge-triggered by the caller.
export function stepFlight(s, c, dt) {
  if (s.phase === 'landed' || s.phase === 'crashed' || s.phase === 'ditched') return;
  s.time += dt;
  s.propAngle += dt * (4 + s.throttle * 46 + s.speed * 0.12);
  s.shake = Math.max(0, s.shake - dt * 2.4);

  if (c.gearToggle && !s.onGround) {
    s.gearDown = !s.gearDown;
    emit(s, 'gear'); say(s, s.gearDown ? 'Gear down and locked' : 'Gear up');
  }
  if (c.flapCycle && !s.onGround) {
    s.flaps = (s.flaps + 1) % 3;
    emit(s, 'flaps'); say(s, ['Flaps up', 'Flaps half', 'Flaps full'][s.flaps]);
  }

  // Throttle lever: held keys move it, it stays where you leave it.
  s.throttle = clamp(s.throttle + (c.throttleDelta || 0) * dt * 0.55, 0, 1);
  if (s.fuel <= 0 && !s.engineOut) {
    s.engineOut = true; s.throttle = 0;
    emit(s, 'engine-out'); say(s, 'Tanks dry — glide her home!');
  }
  const power = s.engineOut ? 0 : s.throttle;
  if (!s.engineOut) s.fuel = Math.max(0, s.fuel - dt * (0.05 + power * 0.34));

  const authority = clamp(s.speed / 46, 0, 1.15);   // controls bite with airflow
  const wasStalled = s.stalled;
  s.stalled = !s.onGround && s.speed < stallSpeed(s);
  if (s.stalled && !wasStalled) { emit(s, 'stall'); say(s, 'STALL — nose down, add power'); }

  if (s.onGround) stepGroundRoll(s, c, power, dt);
  else stepAirborne(s, c, power, authority, dt);

  checkRings(s);
  if (s.hull <= 0 && s.phase !== 'crashed') crash(s, 'The airframe gave up.');
}

function stepGroundRoll(s, c, power, dt) {
  const accel = power * 9.5 - s.speed * 0.045 - (c.brake ? 7 : 0) - (s.speed > 0.2 ? 0.7 : 0);
  s.speed = Math.max(0, s.speed + accel * dt);
  // Rudder steering fades as the tail comes up.
  s.heading += (c.roll || 0) * dt * clamp(1.5 - s.speed / 30, 0.12, 1) * 0.55;
  s.pitch = approach(s.pitch, s.speed > 18 ? 0.03 : 0.1, dt * 2);
  s.roll = approach(s.roll, 0, dt * 3);
  moveForward(s, dt, 0);
  const ground = heightAt(s.x, s.z) + 2.2;
  s.y = Math.max(ground, RUNWAY.elevation + 2.2);
  s.vy = 0;
  if (s.speed >= ROTATE_SPEED && (c.pitch || 0) > 0.25) {
    s.onGround = false; s.phase = 'flying';
    s.pitch = 0.16; s.vy = 2.5;
    emit(s, 'takeoff'); say(s, 'Airborne — first hoop is north over Northmere');
  } else if (s.phase === 'flying' && s.speed < 1.2) {
    finishLanding(s);
  }
}

function stepAirborne(s, c, power, authority, dt) {
  // Pitch and roll answer the stick; a stalled wing drops the nose for you.
  const pitchRate = (c.pitch || 0) * 0.85 * authority;
  s.pitch = clamp(s.pitch + pitchRate * dt, -0.72, 0.62);
  if (s.stalled) s.pitch = approach(s.pitch, -0.34, dt * 1.6);
  if (Math.abs(c.pitch || 0) < 0.05 && !s.stalled) s.pitch = approach(s.pitch, 0.02, dt * 0.35);

  const rollTarget = (c.roll || 0) * 1.05;
  s.roll = approach(s.roll, rollTarget, dt * (1.6 + authority * 2.2));
  if (Math.abs(c.roll || 0) < 0.05) s.roll = approach(s.roll, 0, dt * 1.1);

  // Coordinated turn: bank makes her turn, faster bank at speed turns tighter.
  s.heading += Math.sin(s.roll) * clamp(s.speed, 18, 80) / 165 * dt * 2.6;

  // Energy: engine pushes, drag and climbing bleed speed, diving gains it.
  const drag = 0.00062 * s.speed * s.speed * (1 + s.flaps * 0.55 + (s.gearDown ? 0.35 : 0));
  const thrust = power * 10.5 * clamp(1 - s.speed / (MAX_SPEED * 1.35), 0.12, 1);
  s.speed = clamp(s.speed + (thrust - drag - Math.sin(s.pitch) * 9.4) * dt, 8, 118);

  // Vertical: flight path follows the nose, minus sink when slow or banked hard.
  const lift = clamp((s.speed - stallSpeed(s) * 0.72) / 26, 0, 1);
  const bankSink = (1 - Math.cos(s.roll)) * 3.2;
  s.vy = Math.sin(s.pitch) * s.speed * lift - (1 - lift) * 7.5 - bankSink
    + (s.flaps === 2 && s.speed > 34 ? 0.8 : 0);

  // Overspeed and gear-limit stress.
  if (s.speed > 104) hurt(s, dt * 3.2, 'Airframe screaming — ease the dive');
  if (s.gearDown && s.speed > GEAR_LIMIT + 14) hurt(s, dt * 1.1, 'Gear doors straining');

  moveForward(s, dt, s.vy);
  touchGround(s, dt);
}

function moveForward(s, dt, vy) {
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  // Wind pushes the whole air mass; gusts wander with time.
  const gustNow = 1 + Math.sin(s.time * 0.7 + Math.sin(s.time * 0.23) * 2) * (s.gust / Math.max(s.windSpeed, 1)) * 0.5;
  const wx = Math.sin(s.windDir) * s.windSpeed * gustNow;
  const wz = Math.cos(s.windDir) * s.windSpeed * gustNow;
  const groundSpeed = s.onGround ? s.speed : s.speed * Math.cos(s.pitch);
  s.x += (fx * groundSpeed + (s.onGround ? 0 : wx)) * dt;
  s.z += (fz * groundSpeed + (s.onGround ? 0 : wz)) * dt;
  s.y += vy * dt;
  s.distance += groundSpeed * dt;
  s.windNow = s.windSpeed * gustNow;
}

function touchGround(s, dt) {
  const ground = heightAt(s.x, s.z);
  const belly = ground + (s.gearDown ? 2.2 : 1.1);
  if (s.y > belly) return;
  const sink = -s.vy;
  const onStrip = isOverRunway(s.x, s.z, 4);
  const aligned = Math.abs(angleDiff(s.heading, 0)) < 0.35 || Math.abs(angleDiff(s.heading, Math.PI)) < 0.35;

  if (ground < 1.5) {                       // water: a ditching, not a landing
    s.phase = 'ditched'; s.y = 1.2;
    emit(s, 'ditched'); say(s, 'Down in the bay — the mail is soggy');
    return;
  }
  if (sink > 7.5 || (Math.abs(s.roll) > 0.55 && sink > 3.5) || s.speed > 78) {
    crash(s, sink > 7.5 ? 'She hit the ground far too hard.' : 'A wingtip caught the earth.');
    return;
  }
  if (!s.gearDown) {
    hurt(s, 26, 'Belly landing! The mail survived, the paint did not');
    s.gearDown = true;
  } else if (sink > 4.2) hurt(s, (sink - 4.2) * 7, 'Heavy arrival — the gear groans');
  else if (sink > 2.6) hurt(s, (sink - 2.6) * 2.5, 'Firm touchdown');

  s.onGround = true; s.y = belly; s.vy = 0;
  s.touchdown = { sink, onStrip, aligned, speed: s.speed };
  emit(s, 'touchdown', { sink });
  if (onStrip && aligned) say(s, 'Touchdown on the strip — brake to a stop');
  else say(s, 'Down in a field — roll to a stop');
}

function finishLanding(s) {
  const t = s.touchdown || { sink: 2, onStrip: false, aligned: false };
  const mailDone = s.nextRing >= s.rings.length;
  s.phase = 'landed'; s.finishedAt = s.time;
  let bonus = 0;
  if (t.onStrip && t.aligned) bonus += 400;
  else if (t.onStrip) bonus += 180;
  if (t.sink < 1.2) { bonus += 250; s.landingGrade = 'Silk — barely a bump'; }
  else if (t.sink < 2.6) { bonus += 140; s.landingGrade = 'Smooth and tidy'; }
  else if (t.sink < 4.2) { bonus += 60; s.landingGrade = 'Firm but honest'; }
  else s.landingGrade = 'Heavy — check the gear legs';
  if (!t.onStrip) s.landingGrade += ' (in a field)';
  bonus += Math.round(s.fuel * 4) + Math.round(s.hull * 2);
  if (s.difficulty === 'gale') bonus = Math.round(bonus * 1.35);
  if (s.difficulty === 'breezy') bonus = Math.round(bonus * 1.15);
  s.landingBonus = bonus;
  s.score += bonus;
  emit(s, 'landed', { mailDone });
}

function crash(s, why) {
  s.phase = 'crashed'; s.finishedAt = s.time; s.crashReason = why;
  s.hull = Math.min(s.hull, 12); s.shake = 1;
  emit(s, 'crash');
}

function hurt(s, amount, why) {
  if (amount <= 0) return;
  s.hull = Math.max(0, s.hull - amount);
  s.shake = Math.min(1, s.shake + amount * 0.05);
  if (why && s.time - (s.lastHurtSay || -9) > 4) { say(s, why); s.lastHurtSay = s.time; }
  emit(s, 'hurt', { amount });
}

// Ring pass: the plane crosses the hoop's plane inside its radius. Points
// reward threading the middle; clipping the rim costs hull and pride.
function checkRings(s) {
  const ring = s.rings[s.nextRing];
  if (!ring || s.onGround) return;
  const dx = s.x - ring.x, dy = s.y - ring.y, dz = s.z - ring.z;
  const along = dx * ring.nx + dz * ring.nz;                 // signed, along travel
  const prev = s.prevAlong;
  s.prevAlong = along;
  if (prev === undefined || prev > 0 || along <= 0) return;
  const radial = Math.hypot(dx - along * ring.nx, dy, dz - along * ring.nz);
  if (radial <= ring.radius) {
    const centre = 1 - radial / ring.radius;
    const points = Math.round(300 + centre * 500);
    ring.state = 'done'; s.nextRing++;
    s.score += points; s.ringPoints.push(points);
    emit(s, 'ring', { points, centre, label: ring.label });
    say(s, s.nextRing >= s.rings.length
      ? 'Last hoop threaded — bring her home to Skyhaven'
      : `${ring.label} threaded  +${points}`);
    s.prevAlong = undefined;
  } else if (radial <= ring.radius + 7) {
    hurt(s, 9, 'Clipped the hoop rim!');
    emit(s, 'ring-clip');
    s.prevAlong = undefined;
  }
}

export function gradeFor(s) {
  const mailDone = s.nextRing >= s.rings.length;
  if (s.phase === 'crashed') return { grade: '—', title: 'Wrecked' };
  if (s.phase === 'ditched') return { grade: '—', title: 'Ditched in the bay' };
  if (!mailDone) return { grade: 'C', title: 'Partial delivery' };
  if (s.score >= 6400) return { grade: 'S', title: 'Legend of the valley' };
  if (s.score >= 5400) return { grade: 'A', title: 'First-class courier' };
  if (s.score >= 4300) return { grade: 'B', title: 'Reliable postie' };
  return { grade: 'C', title: 'Mail delivered, mostly' };
}

export function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
export function approach(v, target, step) {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}
export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
