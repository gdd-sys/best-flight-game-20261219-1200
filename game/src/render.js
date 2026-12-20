// render.js — a small software 3D renderer on a 2D canvas: perspective
// projection of the heightfield valley, the sea, the airstrip, villages,
// hoops and clouds, all painted far-to-near with distance haze.

import { heightAt, groundColour, riverX, RUNWAY, hash2 } from './world.js';
import { clamp } from './flight.js';

export class Camera {
  constructor(w, h) { this.resize(w, h); this.pos = [0, 60, -120]; this.f = [0, 0, 1]; this.r = [1, 0, 0]; this.u = [0, 1, 0]; }
  resize(w, h) { this.w = w; this.h = h; this.focal = h * 1.05; }
  // Place the eye at `eye`, looking toward `target`, rolled by `bank`.
  lookFrom(eye, target, bank = 0) {
    this.pos = eye;
    let f = norm(sub(target, eye));
    let r = norm(cross(f, [0, 1, 0]));
    let u = cross(r, f);
    if (bank) {
      const cb = Math.cos(bank), sb = Math.sin(bank);
      const r2 = add(scale(r, cb), scale(u, sb));
      const u2 = add(scale(u, cb), scale(r, -sb));
      r = r2; u = u2;
    }
    this.f = f; this.r = r; this.u = u;
  }
  project(p) {
    const d = sub(p, this.pos);
    const cz = dot(d, this.f);
    if (cz < 2.5) return null;
    const cx = dot(d, this.r), cy = dot(d, this.u);
    return [this.w / 2 + (cx / cz) * this.focal, this.h / 2 - (cy / cz) * this.focal, cz];
  }
  // Project without the near reject, for polygon clipping tests.
  depth(p) { return dot(sub(p, this.pos), this.f); }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return scale(a, 1 / l); };

const HAZE = [196, 222, 238];
function hazed(rgb, dist) {
  const t = clamp((dist - 700) / 2600, 0, 0.82);
  return `rgb(${rgb.map((v, i) => Math.round(v + (HAZE[i] - v) * t)).join(',')})`;
}

// Morning sky: gradient, sun with glow, far mountain silhouettes, drifting cloud puffs.
export function drawSky(ctx, cam, time, heading) {
  const { w, h } = cam;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#3d7dc4'); g.addColorStop(0.42, '#79b4e2');
  g.addColorStop(0.72, '#c4e2f2'); g.addColorStop(1, '#f6e3bd');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

  // Sun low in the east; it swings across the view as you turn.
  const sunDir = [0.78, 0.34, 0.42];
  const sp = cam.project(add(cam.pos, scale(sunDir, 4000)));
  if (sp) {
    const glow = ctx.createRadialGradient(sp[0], sp[1], 8, sp[0], sp[1], 330);
    glow.addColorStop(0, 'rgba(255,244,200,0.95)');
    glow.addColorStop(0.18, 'rgba(255,226,160,0.55)');
    glow.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = glow; ctx.fillRect(sp[0] - 340, sp[1] - 340, 680, 680);
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath(); ctx.arc(sp[0], sp[1], 34, 0, 7); ctx.fill();
  }

  // Two silhouette ridges on the horizon for depth.
  for (const [amp, base, colour, seed] of [[46, 0.565, 'rgba(96,130,168,0.55)', 3], [30, 0.6, 'rgba(74,112,148,0.6)', 9]]) {
    ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 24) {
      const a = heading + (x / w - 0.5) * 1.7;
      const y = h * base - Math.abs(Math.sin(a * 3.1 + seed) * amp + Math.sin(a * 7.3 + seed * 2) * amp * 0.4);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  }
  drawClouds(ctx, cam, time);
}

const CLOUDS = [];
for (let i = 0; i < 42; i++) {
  CLOUDS.push({
    x: (hash2(i, 7) * 2 - 1) * 2600, z: (hash2(i, 13) * 2 - 1) * 2600,
    y: 390 + hash2(i, 21) * 200, s: 52 + hash2(i, 31) * 104,
  });
}

function drawClouds(ctx, cam, time) {
  const puffs = [];
  for (const c of CLOUDS) {
    const x = c.x + ((time * 6) % 5200) - 2600 > 2600 ? c.x : c.x + (time * 6) % 400;
    const p = cam.project([x, c.y, c.z]);
    if (p && p[2] < 4200) puffs.push([p, c]);
  }
  puffs.sort((a, b) => b[0][2] - a[0][2]);
  for (const [p, c] of puffs) {
    const r = (c.s / p[2]) * cam.focal;
    if (r < 6) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (const [ox, oy, k] of [[0, 0, 1], [-0.62, 0.16, 0.72], [0.66, 0.14, 0.78], [-0.25, -0.3, 0.66], [0.3, -0.26, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(p[0] + ox * r, p[1] + oy * r * 0.55, r * k, r * k * 0.42, 0, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,212,232,0.5)';
    ctx.beginPath(); ctx.ellipse(p[0], p[1] + r * 0.3, r * 0.92, r * 0.3, 0, 0, 7); ctx.fill();
  }
}

// The valley mesh: a grid snapped around the camera, each quad shaded by
// biome and sun-facing slope, painted far to near. Sea and river on top.
export function drawTerrain(ctx, cam, focus) {
  const STEP = 64, R = 26;                       // 52x52 quads, ~3.3 km across
  const cx = Math.round(focus[0] / STEP) * STEP;
  const cz = Math.round(focus[2] / STEP) * STEP;
  const pts = [];
  for (let j = -R; j <= R; j++) {
    const row = [];
    for (let i = -R; i <= R; i++) {
      const x = cx + i * STEP, z = cz + j * STEP;
      row.push({ x, z, y: heightAt(x, z) });
    }
    pts.push(row);
  }
  const quads = [];
  for (let j = 0; j < R * 2; j++) {
    for (let i = 0; i < R * 2; i++) {
      const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i];
      const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2, my = (a.y + c.y) / 2;
      const dist = Math.hypot(mx - cam.pos[0], mz - cam.pos[2]);
      if (dist > 3400) continue;
      quads.push({ a, b, c, d, mx, mz, my, dist });
    }
  }
  quads.sort((p, q) => q.dist - p.dist);
  for (const q of quads) {
    const corners = [q.a, q.b, q.c, q.d].map((p) => cam.project([p.x, Math.max(p.y, -4), p.z]));
    if (corners.some((p) => !p)) continue;
    const slope = Math.abs(q.c.y - q.a.y) / (STEP * 1.4);
    let rgb = groundColour(q.mx, q.mz, q.my, slope);
    // Sun shading: east-facing slopes catch the morning light.
    const shade = clamp(0.86 + (q.b.y - q.a.y) / STEP * 0.55 + (q.d.y - q.a.y) / STEP * 0.18, 0.62, 1.18);
    rgb = rgb.map((v) => clamp(Math.round(v * shade), 0, 255));
    ctx.fillStyle = hazed(rgb, q.dist);
    ctx.beginPath();
    ctx.moveTo(corners[0][0], corners[0][1]);
    for (let k = 1; k < 4; k++) ctx.lineTo(corners[k][0], corners[k][1]);
    ctx.closePath(); ctx.fill();
  }
  drawSeaAndRiver(ctx, cam, focus);
}

function drawSeaAndRiver(ctx, cam, focus) {
  // Sea plane west of the coast, with a sun glitter path.
  const sea = [[-4200, -4200], [-420, -4200], [-420, 4200], [-4200, 4200]]
    .map(([x, z]) => cam.project([x, 0.4, z]));
  if (sea.every(Boolean)) {
    const g = ctx.createLinearGradient(0, cam.h * 0.45, 0, cam.h);
    g.addColorStop(0, '#7fb6d9'); g.addColorStop(0.5, '#3f8fc4'); g.addColorStop(1, '#2b6ea8');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(sea[0][0], sea[0][1]);
    for (let k = 1; k < 4; k++) ctx.lineTo(sea[k][0], sea[k][1]);
    ctx.closePath(); ctx.fill();
  }
  // River ribbon following its carved bed.
  ctx.strokeStyle = 'rgba(84,164,205,0.92)';
  ctx.lineCap = 'round';
  let prev = null;
  for (let z = focus[2] - 2200; z <= focus[2] + 2200; z += 90) {
    const x = riverX(z), y = Math.max(heightAt(x, z), 0.6) + 0.7;
    const p = cam.project([x, y, z]);
    if (p && prev) {
      ctx.lineWidth = clamp((46 / p[2]) * cam.focal, 1, 60);
      ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
    }
    prev = p;
  }
}

// The strip itself: gravel surface, white threshold bars, centreline dashes,
// edge cones, and the windsock by the tower.
export function drawRunway(ctx, cam, time) {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2, y = RUNWAY.elevation + 0.25;
  const quad = (x0, z0, x1, z1, fill) => {
    const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => cam.project([x, y, z]));
    if (pts.some((p) => !p)) return;
    ctx.fillStyle = fill; ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let k = 1; k < 4; k++) ctx.lineTo(pts[k][0], pts[k][1]);
    ctx.closePath(); ctx.fill();
  };
  quad(-hw - 7, -hl - 26, hw + 7, hl + 26, '#8a7a5c');            // graded shoulder
  quad(-hw, -hl, hw, hl, '#5d6066');                              // asphalt
  quad(-hw, -hl, -hw + 1.6, hl, '#e8e4d8');                       // edge lines
  quad(hw - 1.6, -hl, hw, hl, '#e8e4d8');
  for (let z = -hl + 26; z < hl - 20; z += 44) quad(-1.1, z, 1.1, z + 22, '#f4f1e4');
  for (const end of [-hl + 8, hl - 22]) {                         // threshold piano keys
    for (let i = -3; i <= 3; i++) quad(i * 4.6 - 1.5, end, i * 4.6 + 1.5, end + 14, '#f4f1e4');
  }
  quad(-7, -hl + 52, 7, -hl + 58, '#f4f1e4');                     // touchdown marks
  quad(-7, hl - 58, 7, hl - 52, '#f4f1e4');
  // Apron + hangar pad east of the threshold.
  quad(hw + 8, -hl + 6, hw + 64, -hl + 86, '#77726a');
  // Orange cones along both edges.
  for (let z = -hl + 18; z < hl; z += 58) {
    for (const x of [-hw - 4.5, hw + 4.5]) {
      const p = cam.project([x, y, z]);
      if (!p) continue;
      const s = clamp((2.2 / p[2]) * cam.focal, 1.5, 16);
      ctx.fillStyle = '#e86a2a';
      ctx.beginPath(); ctx.moveTo(p[0] - s * 0.5, p[1]); ctx.lineTo(p[0] + s * 0.5, p[1]);
      ctx.lineTo(p[0], p[1] - s * 1.5); ctx.closePath(); ctx.fill();
    }
  }
  drawWindsock(ctx, cam, time);
}

function drawWindsock(ctx, cam, time) {
  const x = RUNWAY.width / 2 + 26, z = -60, base = RUNWAY.elevation;
  const top = cam.project([x, base + 11, z]);
  const foot = cam.project([x, base, z]);
  if (!top || !foot) return;
  ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = Math.max(1.5, (0.3 / top[2]) * cam.focal);
  ctx.beginPath(); ctx.moveTo(foot[0], foot[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
  const flap = Math.sin(time * 5) * 0.14;
  const tip = cam.project([x + Math.sin(4.2) * 8, base + 10.2 + flap * 3, z + Math.cos(4.2) * 8]);
  if (!tip) return;
  ctx.fillStyle = '#e86a2a';
  ctx.beginPath(); ctx.moveTo(top[0], top[1] - 3); ctx.lineTo(tip[0], tip[1]);
  ctx.lineTo(top[0], top[1] + 3); ctx.closePath(); ctx.fill();
}

// Scenery billboards, painted far to near so villages sit in the fields.
export function drawScenery(ctx, cam, items, time) {
  const visible = [];
  for (const it of items) {
    const d = Math.hypot(it.x - cam.pos[0], it.z - cam.pos[2]);
    if (d > 2100) continue;
    const p = cam.project([it.x, it.y, it.z]);
    if (p) visible.push([d, p, it]);
  }
  visible.sort((a, b) => b[0] - a[0]);
  for (const [d, p, it] of visible) {
    const unit = cam.focal / Math.max(p[2], 1);
    if (it.kind === 'pine') drawPine(ctx, p, unit, it);
    else if (it.kind === 'house') drawHouse(ctx, p, unit, it);
    else if (it.kind === 'lighthouse') drawLighthouse(ctx, p, unit, time);
    else if (it.kind === 'windmill') drawWindmill(ctx, p, unit, time + it.tone * 9);
    else if (it.kind === 'tower') drawTower(ctx, p, unit);
    else if (it.kind === 'boat') drawBoat(ctx, p, unit, it, time);
  }
}

function drawPine(ctx, p, unit, it) {
  const hgt = 15 * it.s * unit;
  if (hgt < 3) return;
  const wdt = hgt * 0.42;
  ctx.fillStyle = '#5a4230';
  ctx.fillRect(p[0] - wdt * 0.07, p[1] - hgt * 0.18, wdt * 0.14, hgt * 0.18);
  const greens = ['#2e6b3e', '#35784a', '#2a5f42', '#3d8552'];
  ctx.fillStyle = greens[Math.floor(it.tone * 4) % 4];
  for (let i = 0; i < 3; i++) {
    const yBase = p[1] - hgt * (0.14 + i * 0.27);
    const w = wdt * (1 - i * 0.26);
    ctx.beginPath();
    ctx.moveTo(p[0] - w / 2, yBase); ctx.lineTo(p[0] + w / 2, yBase);
    ctx.lineTo(p[0], yBase - hgt * 0.42); ctx.closePath(); ctx.fill();
  }
}

function drawHouse(ctx, p, unit, it) {
  const wdt = 17 * it.s * unit, hgt = 9 * it.s * unit;
  if (wdt < 4) return;
  const walls = ['#f2e7d3', '#e8d9bd', '#f6efe0', '#e2cfae'][Math.floor(it.tone * 4) % 4];
  const roofs = ['#b5523c', '#96503e', '#7a4a3a', '#a85f45'][Math.floor(it.tone * 7) % 4];
  ctx.fillStyle = walls;
  ctx.fillRect(p[0] - wdt / 2, p[1] - hgt, wdt, hgt);
  ctx.fillStyle = roofs;
  ctx.beginPath();
  ctx.moveTo(p[0] - wdt * 0.62, p[1] - hgt); ctx.lineTo(p[0] + wdt * 0.62, p[1] - hgt);
  ctx.lineTo(p[0], p[1] - hgt * 1.72); ctx.closePath(); ctx.fill();
  if (wdt > 16) {
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(p[0] - wdt * 0.32, p[1] - hgt * 0.72, wdt * 0.18, hgt * 0.34);
    ctx.fillRect(p[0] + wdt * 0.14, p[1] - hgt * 0.72, wdt * 0.18, hgt * 0.34);
    ctx.fillStyle = '#6b4a33';
    ctx.fillRect(p[0] - wdt * 0.09, p[1] - hgt * 0.58, wdt * 0.18, hgt * 0.58);
  }
}

function drawLighthouse(ctx, p, unit, time) {
  const hgt = 52 * unit, wdt = 11 * unit;
  if (hgt < 5) return;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#c8433a' : '#f6f1e6';
    const y0 = p[1] - (hgt / 5) * i, taper = 1 - i * 0.09;
    ctx.fillRect(p[0] - (wdt * taper) / 2, y0 - hgt / 5, wdt * taper, hgt / 5 + 1);
  }
  ctx.fillStyle = '#33393f';
  ctx.fillRect(p[0] - wdt * 0.34, p[1] - hgt - hgt * 0.09, wdt * 0.68, hgt * 0.1);
  const beam = 0.5 + 0.5 * Math.sin(time * 1.4);
  ctx.fillStyle = `rgba(255,240,170,${0.35 + beam * 0.5})`;
  ctx.beginPath(); ctx.arc(p[0], p[1] - hgt - hgt * 0.045, Math.max(2.5, wdt * 0.24), 0, 7); ctx.fill();
}

function drawWindmill(ctx, p, unit, time) {
  const hgt = 30 * unit;
  if (hgt < 5) return;
  ctx.fillStyle = '#e9e2d2';
  ctx.beginPath();
  ctx.moveTo(p[0] - hgt * 0.16, p[1]); ctx.lineTo(p[0] + hgt * 0.16, p[1]);
  ctx.lineTo(p[0] + hgt * 0.07, p[1] - hgt); ctx.lineTo(p[0] - hgt * 0.07, p[1] - hgt);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a5a40';
  ctx.beginPath(); ctx.moveTo(p[0] - hgt * 0.13, p[1] - hgt); ctx.lineTo(p[0] + hgt * 0.13, p[1] - hgt);
  ctx.lineTo(p[0], p[1] - hgt * 1.22); ctx.closePath(); ctx.fill();
  const hubY = p[1] - hgt * 0.94, blade = hgt * 0.52, a0 = time * 0.9;
  ctx.strokeStyle = '#f4efe2'; ctx.lineWidth = Math.max(1.4, hgt * 0.045); ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = a0 + (i * Math.PI) / 2;
    ctx.beginPath(); ctx.moveTo(p[0], hubY);
    ctx.lineTo(p[0] + Math.cos(a) * blade, hubY + Math.sin(a) * blade); ctx.stroke();
  }
}

function drawTower(ctx, p, unit) {
  const hgt = 21 * unit, wdt = 13 * unit;
  if (hgt < 5) return;
  ctx.fillStyle = '#d9cfba'; ctx.fillRect(p[0] - wdt / 2, p[1] - hgt, wdt, hgt);
  ctx.fillStyle = '#2e4a56'; ctx.fillRect(p[0] - wdt * 0.62, p[1] - hgt * 1.18, wdt * 1.24, hgt * 0.2);
  ctx.fillStyle = '#a8d4e8'; ctx.fillRect(p[0] - wdt * 0.55, p[1] - hgt * 1.13, wdt * 1.1, hgt * 0.1);
  ctx.fillStyle = '#b5523c';
  ctx.beginPath(); ctx.moveTo(p[0] - wdt * 0.7, p[1] - hgt * 1.18); ctx.lineTo(p[0] + wdt * 0.7, p[1] - hgt * 1.18);
  ctx.lineTo(p[0], p[1] - hgt * 1.42); ctx.closePath(); ctx.fill();
}

function drawBoat(ctx, p, unit, it, time) {
  const wdt = 20 * it.s * unit;
  if (wdt < 4) return;
  const bob = Math.sin(time * 1.3 + it.tone * 9) * wdt * 0.03;
  ctx.fillStyle = '#7a4a33';
  ctx.beginPath(); ctx.moveTo(p[0] - wdt / 2, p[1] + bob); ctx.lineTo(p[0] + wdt / 2, p[1] + bob);
  ctx.lineTo(p[0] + wdt * 0.34, p[1] + wdt * 0.16 + bob); ctx.lineTo(p[0] - wdt * 0.34, p[1] + wdt * 0.16 + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fbf7ec';
  ctx.beginPath(); ctx.moveTo(p[0], p[1] - wdt * 0.85 + bob); ctx.lineTo(p[0], p[1] + bob);
  ctx.lineTo(p[0] + wdt * 0.42, p[1] + bob); ctx.closePath(); ctx.fill();
}

// The courier hoops: glowing rings in 3D, gold for the next, teal beyond,
// green once threaded. A light pillar marks the active hoop from afar.
export function drawRings(ctx, cam, rings, nextRing, time) {
  const order = rings.map((r, i) => [Math.hypot(r.x - cam.pos[0], r.z - cam.pos[2]), r, i])
    .sort((a, b) => b[0] - a[0]);
  for (const [dist, ring, i] of order) {
    const active = i === nextRing;
    const done = ring.state === 'done';
    const right = [-ring.nz, 0, ring.nx];       // hoop plane basis
    const pulse = active ? 1 + Math.sin(time * 4) * 0.03 : 1;
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const px = ring.x + right[0] * Math.cos(a) * ring.radius * pulse;
      const py = ring.y + Math.sin(a) * ring.radius * pulse;
      const pz = ring.z + right[2] * Math.cos(a) * ring.radius * pulse;
      pts.push(cam.project([px, py, pz]));
    }
    if (pts.some((p) => !p)) continue;
    const width = clamp((2.6 / Math.max(dist, 1)) * cam.focal, 1.6, 15);
    const colour = done ? 'rgba(92,220,140,0.55)' : active ? '#ffc93c' : 'rgba(64,205,220,0.75)';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = active ? 'rgba(255,180,40,0.35)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = width * 2.6;
    tracePath(ctx, pts);
    ctx.strokeStyle = colour; ctx.lineWidth = width;
    tracePath(ctx, pts);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, width * 0.34);
    tracePath(ctx, pts);
    // Corner pennants so the hoop reads as a built gate, not a halo.
    const top = pts[10], bottom = pts[30];
    ctx.fillStyle = active ? '#e86a2a' : '#3f8fc4';
    for (const p of [top, bottom]) {
      const s = clamp(width * 1.5, 3, 18);
      ctx.beginPath(); ctx.moveTo(p[0], p[1] - s); ctx.lineTo(p[0] + s * 1.5, p[1] - s * 0.4);
      ctx.lineTo(p[0], p[1] + s * 0.2); ctx.closePath(); ctx.fill();
    }
    if (active && dist > 420) {
      const groundY = heightAt(ring.x, ring.z);
      const a = cam.project([ring.x, ring.y - ring.radius, ring.z]);
      const b = cam.project([ring.x, groundY, ring.z]);
      if (a && b) {
        const grad = ctx.createLinearGradient(0, a[1], 0, b[1]);
        grad.addColorStop(0, 'rgba(255,201,60,0.34)'); grad.addColorStop(1, 'rgba(255,201,60,0)');
        ctx.fillStyle = grad;
        const wdt = clamp((10 / dist) * cam.focal, 2, 26);
        ctx.fillRect(a[0] - wdt / 2, a[1], wdt, b[1] - a[1]);
      }
    }
  }
}

function tracePath(ctx, pts) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
  ctx.stroke();
}

// Soft blob shadow on the ground under the aeroplane — the pilot's height cue.
export function drawPlaneShadow(ctx, cam, s) {
  const gy = Math.max(heightAt(s.x, s.z), 0.5);
  const p = cam.project([s.x + 6, gy + 0.6, s.z - 4]);
  if (!p) return;
  const alt = Math.max(s.y - gy, 0);
  const r = clamp((13 / Math.max(p[2], 1)) * cam.focal, 4, 90) * clamp(1.6 - alt / 260, 0.5, 1.6);
  ctx.fillStyle = `rgba(20,40,30,${clamp(0.34 - alt / 700, 0.06, 0.34)})`;
  ctx.beginPath(); ctx.ellipse(p[0], p[1], r, r * 0.34, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(p[0], p[1], r * 0.36, r * 0.62, 0, 0, 7); ctx.fill();
}
