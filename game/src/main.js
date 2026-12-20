// main.js — boot, screen flow, camera work, particles, and the frame loop
// that ties world, flight, render, aircraft, hud, input and audio together.

import { buildScenery, heightAt, RUNWAY } from './world.js';
import { newSortie, stepFlight, clamp } from './flight.js';
import { Camera, drawSky, drawTerrain, drawRunway, drawScenery, drawRings, drawPlaneShadow } from './render.js';
import { drawChasePlane, drawCockpit } from './aircraft.js';
import { drawHud, drawGauge, drawTitle, drawResults, drawPause } from './hud.js';
import { Input } from './input.js';
import { FlightAudio } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const audio = new FlightAudio();
const scenery = buildScenery();
const cam = new Camera(W, H);

let screen = 'title';            // title | flying | paused | results
let difficulty = 'calm';
let view = 'chase';              // chase | cockpit
let sortie = newSortie(difficulty);
let buttons = [];
let particles = [];
let best = 0;
try { best = Number(localStorage.getItem('skyhaven-best')) || 0; } catch { best = 0; }

const errors = [];
window.addEventListener('error', (e) => {
  errors.push(String(e.message || e.error));
  const el = document.getElementById('errlog');
  if (el) el.textContent = errors.join('\n');
});

function startSortie() {
  sortie = newSortie(difficulty);
  particles = [];
  view = 'chase';
  screen = 'flying';
  audio.start();
  audio.event('click');
}

function handleButtons(click) {
  if (!click) return false;
  for (const b of buttons) {
    if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      audio.start();
      if (b.id.startsWith('diff:')) { difficulty = b.id.slice(5); audio.event('click'); }
      else if (b.id === 'start' || b.id === 'again' || b.id === 'restart') startSortie();
      else if (b.id === 'resume') { screen = 'flying'; audio.event('click'); }
      return true;
    }
  }
  return false;
}

// ---- Particles: hoop confetti, touchdown dust, damage smoke ----
function burst(x, y, z, colour, n, speed, life, size, grav = -2) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 1.6;
    particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(e) * speed, vy: Math.sin(e) * speed + 3,
      vz: Math.sin(a) * Math.cos(e) * speed,
      life: life * (0.6 + Math.random() * 0.7), age: 0, colour, size, grav,
    });
  }
}

function stepParticles(dt) {
  for (const p of particles) {
    p.age += dt;
    p.vy += p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  particles = particles.filter((p) => p.age < p.life);
}

function drawParticles() {
  for (const p of particles) {
    const q = cam.project([p.x, p.y, p.z]);
    if (!q) continue;
    const r = clamp((p.size / q[2]) * cam.focal, 1, 26);
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1) * 0.9;
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drainEvents(s) {
  for (const ev of s.events) {
    audio.event(ev.type, ev);
    if (ev.type === 'ring') {
      const ring = s.rings[s.nextRing - 1];
      if (ring) burst(ring.x, ring.y, ring.z, '#ffc93c', 46, 17, 1.15, 2.6);
      burst(s.x, s.y, s.z, '#fff3c4', 16, 7, 0.7, 2);
    } else if (ev.type === 'touchdown') {
      burst(s.x, s.y - 1, s.z, 'rgba(196,178,140,0.9)', 26, 9, 0.9, 3.4, 1.5);
    } else if (ev.type === 'crash' || ev.type === 'ditched') {
      burst(s.x, s.y + 2, s.z, '#5a5348', 60, 13, 2.2, 5, 2.5);
      burst(s.x, s.y + 2, s.z, '#e86a2a', 30, 10, 0.8, 3.6, 3);
    } else if (ev.type === 'ring-clip') {
      burst(s.x, s.y, s.z, '#ffb03a', 22, 11, 0.6, 2.2);
    }
  }
  s.events.length = 0;
}

// ---- Cameras ----
let camEye = null;
function placeCamera(time, dt) {
  const s = sortie;
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  if (screen === 'title') {
    const a = time * 0.045 + 2.4;
    cam.lookFrom([Math.sin(a) * 430, 150 + Math.sin(time * 0.11) * 26, Math.cos(a) * 430 - 60],
      [60, 46, 240], 0);
    camEye = null;
    return;
  }
  if (view === 'cockpit' && screen !== 'results') {
    const eye = [s.x + fx * 2, s.y + 3.4, s.z + fz * 2];
    const look = [s.x + fx * Math.cos(s.pitch) * 320, s.y + Math.sin(s.pitch) * 320 + 2, s.z + fz * Math.cos(s.pitch) * 320];
    cam.lookFrom(eye, look, -s.roll);
    camEye = null;
    return;
  }
  // Chase: behind and above, easing so turns feel flown, not snapped.
  const back = s.onGround ? 58 : 47;
  const desired = [
    s.x - fx * back,
    Math.max(s.y + 15 - s.pitch * 22, heightAt(s.x - fx * back, s.z - fz * back) + 7),
    s.z - fz * back,
  ];
  if (!camEye || dt === 0) camEye = desired;
  else {
    const k = 1 - Math.exp(-dt * 4.2);
    camEye = camEye.map((v, i) => v + (desired[i] - v) * k);
  }
  const shakeX = (Math.random() - 0.5) * s.shake * 7;
  const shakeY = (Math.random() - 0.5) * s.shake * 7;
  cam.lookFrom(
    [camEye[0] + shakeX * 0.1, camEye[1] + shakeY * 0.1, camEye[2]],
    [s.x + fx * 130, s.y + 4 + s.pitch * 60, s.z + fz * 130],
    -s.roll * 0.42,
  );
}

function render(time, controls) {
  const s = sortie;
  drawSky(ctx, cam, time, s.heading);
  drawTerrain(ctx, cam, [s.x, s.y, s.z]);
  drawRunway(ctx, cam, time);
  drawScenery(ctx, cam, scenery, time);
  drawRings(ctx, cam, s.rings, s.nextRing, time);
  drawPlaneShadow(ctx, cam, s);
  drawParticles();
  if (screen !== 'title') {
    if (view === 'cockpit' && screen !== 'results') drawCockpit(ctx, W, H, s, controls, drawGauge);
    else drawChasePlane(ctx, W, H, s, controls, time);
  } else {
    drawChasePlane(ctx, W, H, { ...s, roll: 0.12, pitch: 0.05, speed: 0, gearDown: true, flaps: 0, hull: 100 }, controls, time);
  }
  buttons = [];
  if (screen === 'title') buttons = drawTitle(ctx, W, H, difficulty, best);
  else if (screen === 'results') buttons = drawResults(ctx, W, H, s);
  else {
    drawHud(ctx, W, H, s, cam, s.time, view);
    if (screen === 'paused') buttons = drawPause(ctx, W, H);
  }
}

// ---- Screenshot staging (?shot=cover|title|cockpit|results) ----
// Real gameplay states, frozen for the camera; used for the entry screenshots.
function stageShot(name) {
  const s = sortie;
  if (name === 'title') { screen = 'title'; return; }
  screen = 'flying';
  if (name === 'cover') {
    s.x = 995; s.y = 192; s.z = -366;
    s.heading = Math.atan2(760 - s.x, -560 - s.z) - 0.37;
    s.pitch = 0.04; s.roll = -0.3; s.speed = 59; s.vy = 3.1; s.throttle = 0.82;
    s.onGround = false; s.phase = 'flying'; s.gearDown = false;
    s.rings.forEach((r, i) => { r.state = i < 4 ? 'done' : 'waiting'; });
    s.nextRing = 4; s.score = 2840; s.time = 97; s.fuel = 72; s.hull = 96;
    s.message = 'Windmill Turn threaded  +690'; s.messageAt = s.time - 0.4;
  } else if (name === 'cockpit') {
    view = 'cockpit';
    s.x = 8; s.y = 92; s.z = -452; s.heading = 0.015;
    s.pitch = -0.07; s.roll = 0.05; s.speed = 45; s.vy = -3.2; s.throttle = 0.34;
    s.onGround = false; s.phase = 'flying'; s.gearDown = true; s.flaps = 2;
    s.rings.forEach((r) => { r.state = 'done'; });
    s.nextRing = 8; s.score = 4940; s.time = 268; s.fuel = 41; s.hull = 92;
    s.message = 'Final approach — gear down, flaps full'; s.messageAt = s.time - 0.4;
  } else if (name === 'results') {
    screen = 'results';
    s.x = 42; s.y = RUNWAY.elevation + 2.2; s.z = -128; s.heading = 0.42;
    s.speed = 0; s.throttle = 0; s.onGround = true; s.phase = 'landed';
    s.rings.forEach((r) => { r.state = 'done'; });
    s.nextRing = 8; s.ringPoints = [640, 720, 580, 690, 610, 655, 590, 705];
    s.landingBonus = 1240; s.score = 6430; s.time = 291; s.fuel = 38; s.hull = 92;
    s.landingGrade = 'Silk — barely a bump';
  }
}

const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) stageShot(shotName);

let last = performance.now();
let titleClock = shotName === 'title' ? 41 : 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const controls = input.read();
  titleClock += dt;
  const time = screen === 'title' ? titleClock : sortie.time;

  if (controls.click) handleButtons(controls.click);
  if (controls.muteToggle) { audio.start(); audio.toggleMute(); }

  if (!shotName) {
    if (screen === 'title') {
      if (controls.confirm) startSortie();
    } else if (screen === 'flying') {
      if (controls.pauseToggle) screen = 'paused';
      else if (controls.restart) startSortie();
      else {
        if (controls.cameraToggle) view = view === 'chase' ? 'cockpit' : 'chase';
        const sub = 2;
        for (let i = 0; i < sub; i++) stepFlight(sortie, i === 0 ? controls : { ...controls, gearToggle: false, flapCycle: false }, dt / sub);
        drainEvents(sortie);
        audio.update(sortie);
        if (sortie.hull < 35 && !sortie.onGround && Math.random() < dt * 22) {
          burst(sortie.x, sortie.y, sortie.z, 'rgba(70,64,58,0.8)', 1, 1.5, 1.4, 3.2, 2);
        }
        if (['landed', 'crashed', 'ditched'].includes(sortie.phase)) {
          screen = 'results';
          if (sortie.score > best) {
            best = sortie.score;
            try { localStorage.setItem('skyhaven-best', String(best)); } catch { /* private mode */ }
          }
        }
      }
    } else if (screen === 'paused') {
      if (controls.pauseToggle || controls.confirm) screen = 'flying';
      else if (controls.restart) startSortie();
    } else if (screen === 'results') {
      if (controls.restart || controls.confirm) startSortie();
    }
    stepParticles(dt);
  }

  placeCamera(time, shotName ? 0 : dt);
  render(time, controls);
  window.__skyhavenReady = true;
}
requestAnimationFrame(frame);

// Debug/testing hook: lets automated checks read state and drive the game.
window.__skyhaven = {
  get state() { return { screen, view, difficulty, sortie, errors }; },
  start: startSortie,
  stageShot,
};
