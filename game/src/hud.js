// hud.js — everything the pilot reads: compass tape, mission card, minimap,
// round gauges, warnings, target marker, and the title / pause / results
// screens. Screens return clickable button rectangles for main.js.

import { clamp, gradeFor, DIFFICULTIES } from './flight.js';
import { RUNWAY, heightAt } from './world.js';

const INK = '#f4f7f5', DIM = 'rgba(220,235,240,0.75)';
const PANEL = 'rgba(16,30,40,0.62)', GOLD = '#ffc93c', TEAL = '#39c2cf';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.stroke();
}

function text(ctx, str, x, y, size, colour = INK, align = 'left', weight = '700') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, 'Segoe UI', sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function headingDeg(s) {
  return ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
}

// ---- Round instruments, shared by the HUD cluster and the cockpit panel ----
export function drawGauge(ctx, x, y, r, kind, s) {
  ctx.save();
  ctx.fillStyle = '#141e26';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#8fa5b2'; ctx.lineWidth = Math.max(2, r * 0.05);
  ctx.beginPath(); ctx.arc(x, y, r - 1, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, 7);
  ctx.strokeStyle = 'rgba(255,214,140,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();

  if (kind === 'attitude') drawAttitude(ctx, x, y, r, s);
  else if (kind === 'speed') dial(ctx, x, y, r, s.speed * 3.6, 0, 320, 'km/h', [0, 80, 160, 240, 320], '#ff5a4a', 108);
  else if (kind === 'altitude') dial(ctx, x, y, r, Math.max(s.y, 0), 0, 500, 'ALT m', [0, 100, 200, 300, 400, 500]);
  else if (kind === 'vertical') dial(ctx, x, y, r, clamp(s.vy, -15, 15), -15, 15, 'V/S', [-15, -10, -5, 0, 5, 10, 15]);
  else if (kind === 'fuel') dial(ctx, x, y, r, s.fuel, 0, 100, 'FUEL', [0, 25, 50, 75, 100], '#ff5a4a', 0);
  ctx.restore();
}

function dial(ctx, x, y, r, value, min, max, label, ticks, redFrom, redTo) {
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  const angle = (v) => a0 + ((clamp(v, min, max) - min) / (max - min)) * (a1 - a0);
  if (redFrom !== undefined && redTo !== undefined && redTo > redFrom) {
    ctx.strokeStyle = '#ff5a4a'; ctx.lineWidth = r * 0.09;
    ctx.beginPath(); ctx.arc(x, y, r * 0.8, angle(redFrom), angle(redTo)); ctx.stroke();
  }
  ctx.fillStyle = INK; ctx.strokeStyle = DIM;
  for (const t of ticks) {
    const a = angle(t);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74);
    ctx.lineTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86);
    ctx.stroke();
    text(ctx, String(Math.abs(t)), x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, Math.max(9, r * 0.21), DIM, 'center', '600');
  }
  const a = angle(value);
  ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(2.4, r * 0.055); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * r * 0.16, y - Math.sin(a) * r * 0.16);
  ctx.lineTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#e8eef2'; ctx.beginPath(); ctx.arc(x, y, r * 0.09, 0, 7); ctx.fill();
  text(ctx, label, x, y + r * 0.34, Math.max(8, r * 0.165), DIM, 'center', '700');
}

function drawAttitude(ctx, x, y, r, s) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 0.88, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate(s.roll);
  const pitchPx = clamp(s.pitch, -0.7, 0.7) * r * 1.15;
  ctx.fillStyle = '#4a90c8'; ctx.fillRect(-r, -r + pitchPx, r * 2, r);
  ctx.fillStyle = '#8a6a48'; ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.fillStyle = '#fdfaf2'; ctx.fillRect(-r, pitchPx - 1.4, r * 2, 2.8);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.6;
  for (const k of [-2, -1, 1, 2]) {
    const yy = pitchPx + k * r * 0.24, ww = k % 2 ? r * 0.22 : r * 0.36;
    ctx.beginPath(); ctx.moveTo(-ww, yy); ctx.lineTo(ww, yy); ctx.stroke();
  }
  ctx.restore();
  // Fixed aeroplane symbol over the moving horizon.
  ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(2.6, r * 0.06); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.52, y); ctx.lineTo(x - r * 0.16, y); ctx.lineTo(x - r * 0.16, y + r * 0.12);
  ctx.moveTo(x + r * 0.52, y); ctx.lineTo(x + r * 0.16, y); ctx.lineTo(x + r * 0.16, y + r * 0.12);
  ctx.stroke();
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(x, y, r * 0.05, 0, 7); ctx.fill();
}

// ---- In-flight HUD ----
export function drawHud(ctx, w, h, s, cam, time, view) {
  drawCompass(ctx, w, s);
  drawMissionCard(ctx, s);
  drawMinimap(ctx, w, s, time);
  if (view === 'chase') drawGaugeCluster(ctx, w, h, s);
  drawSystems(ctx, w, h, s, view);
  drawTargetMarker(ctx, w, h, s, cam, time);
  drawWarnings(ctx, w, h, s, time);
  if (s.message && time - s.messageAt < 4.2) {
    const a = clamp(1 - (time - s.messageAt - 3.2), 0, 1);
    ctx.globalAlpha = a;
    panel(ctx, w / 2 - 300, h * 0.155, 600, 40, 20);
    text(ctx, s.message, w / 2, h * 0.155 + 21, 19, '#ffe9b0', 'center');
    ctx.globalAlpha = 1;
  }
  // Centre reticle.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(w / 2, h / 2, 13, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 26, h / 2); ctx.lineTo(w / 2 - 17, h / 2);
  ctx.moveTo(w / 2 + 17, h / 2); ctx.lineTo(w / 2 + 26, h / 2);
  ctx.stroke();
}

function drawCompass(ctx, w, s) {
  const cw = 430, x = w / 2 - cw / 2, y = 14;
  panel(ctx, x, y, cw, 46, 10);
  const deg = headingDeg(s);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 6, y + 4, cw - 12, 38, 8); ctx.clip();
  const pxPerDeg = 3.4;
  for (let d = Math.floor((deg - 62) / 5) * 5; d <= deg + 62; d += 5) {
    const dd = ((d % 360) + 360) % 360;
    const px = w / 2 + (d - deg) * pxPerDeg;
    const major = dd % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM; ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(px, y + 34); ctx.lineTo(px, y + (major ? 22 : 28)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[dd] || String(dd / 10).padStart(2, '0');
      text(ctx, label, px, y + 13, dd % 90 === 0 ? 17 : 13, dd === 0 ? GOLD : INK, 'center');
    }
  }
  // Bug for the next hoop.
  const target = nextTarget(s);
  if (target) {
    const bearing = ((Math.atan2(target.x - s.x, target.z - s.z) * 180 / Math.PI) + 360) % 360;
    let off = bearing - deg;
    if (off > 180) off -= 360; if (off < -180) off += 360;
    const px = w / 2 + clamp(off, -62, 62) * pxPerDeg;
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(px, y + 44); ctx.lineTo(px - 7, y + 33); ctx.lineTo(px + 7, y + 33);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.moveTo(w / 2, y + 2); ctx.lineTo(w / 2 - 8, y - 6 + 6); ctx.lineTo(w / 2 + 8, y);
  ctx.closePath(); ctx.fill();
  panel(ctx, w / 2 - 34, y + 46, 68, 30, 8);
  text(ctx, `${String(Math.round(deg)).padStart(3, '0')}°`, w / 2, y + 62, 18, INK, 'center');
}

export function nextTarget(s) {
  if (s.nextRing < s.rings.length) return s.rings[s.nextRing];
  return { x: RUNWAY.x, y: RUNWAY.elevation, z: RUNWAY.z, label: 'Skyhaven Strip' };
}

function drawMissionCard(ctx, s) {
  panel(ctx, 16, 14, 294, 104);
  text(ctx, 'THE MORNING MAIL RUN', 32, 36, 13.5, TEAL, 'left', '800');
  const done = s.nextRing, total = s.rings.length;
  text(ctx, done >= total ? 'Mail delivered — land her' : `Hoop ${done + 1} of ${total}: ${s.rings[done].label}`,
    32, 60, 16.5, INK);
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i < done ? '#5cdc8c' : i === done ? GOLD : 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.arc(40 + i * 26, 86, 8, 0, 7); ctx.fill();
    if (i < done) text(ctx, '✓', 40 + i * 26, 87, 11, '#12301e', 'center', '900');
  }
  text(ctx, `Score ${s.score}`, 294, 36, 16, GOLD, 'right');
  const t = Math.floor(s.time);
  text(ctx, `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 294, 86, 16, DIM, 'right');
}

function drawMinimap(ctx, w, s, time) {
  const r = 84, x = w - r - 18, y = r + 18;
  ctx.fillStyle = 'rgba(18,42,58,0.72)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  const scale = r / 2400;
  const map = (wx, wz) => [x + (wx - 100) * scale, y - wz * scale];
  // Coast hint: sea to the west.
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r - 2, 0, 7); ctx.clip();
  ctx.fillStyle = 'rgba(63,143,196,0.55)';
  ctx.fillRect(x - r, y - r, r * 0.52, r * 2);
  ctx.fillStyle = 'rgba(110,180,100,0.5)';
  ctx.beginPath(); ctx.ellipse(x + r * 0.22, y, r * 0.78, r * 0.94, 0, 0, 7); ctx.fill();
  ctx.restore();
  // Runway tick.
  const [rx, ry] = map(RUNWAY.x, RUNWAY.z);
  ctx.strokeStyle = '#f4f1e4'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(rx, ry - 10); ctx.lineTo(rx, ry + 10); ctx.stroke();
  text(ctx, 'SKY', rx + 6, ry, 10, INK, 'left', '800');
  s.rings.forEach((ring, i) => {
    const [px, py] = map(ring.x, ring.z);
    ctx.fillStyle = ring.state === 'done' ? '#5cdc8c' : i === s.nextRing ? GOLD : TEAL;
    ctx.beginPath(); ctx.arc(px, py, i === s.nextRing ? 5.4 + Math.sin(time * 5) * 1.2 : 3.6, 0, 7); ctx.fill();
  });
  // The aeroplane, nose pointing along heading.
  const [px, py] = map(s.x, s.z);
  ctx.save(); ctx.translate(px, py); ctx.rotate(s.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.4); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, 'N', x, y - r + 13, 13, GOLD, 'center', '900');
  const windFrom = ((s.windDir * 180 / Math.PI) + 180) % 360;
  panel(ctx, x - 72, y + r + 4, 144, 26, 13);
  text(ctx, `Wind ${String(Math.round(windFrom)).padStart(3, '0')}° ${Math.round((s.windNow || s.windSpeed) * 1.94)} kt`,
    x, y + r + 18, 13, DIM, 'center', '600');
}

function drawGaugeCluster(ctx, w, h, s) {
  const y = h - 98, r = 62;
  panel(ctx, 14, h - 178, 452, 164, 16);
  drawGauge(ctx, 92, y, r, 'speed', s);
  drawGauge(ctx, 232, y - 4, r + 6, 'attitude', s);
  drawGauge(ctx, 372, y, r, 'altitude', s);
  text(ctx, `${Math.round(s.speed * 3.6)} km/h`, 92, h - 25, 14, DIM, 'center', '600');
  text(ctx, `${Math.round(Math.max(s.y - heightAt(s.x, s.z), 0))} m AGL`, 372, h - 25, 14, DIM, 'center', '600');
}

function drawSystems(ctx, w, h, s, view) {
  const x = w - 252, y = h - 178;
  panel(ctx, x, y, 236, 164, 16);
  const bar = (label, value, yy, colour, suffix) => {
    text(ctx, label, x + 16, yy, 13, DIM, 'left', '700');
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(x + 86, yy - 7, 104, 14, 7); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(x + 86, yy - 7, 104 * clamp(value, 0, 1), 14, 7); ctx.fill();
    text(ctx, suffix, x + 220, yy, 13, INK, 'right', '700');
  };
  bar('THR', s.throttle, y + 26, '#e86a2a', `${Math.round(s.throttle * 100)}%`);
  bar('FUEL', s.fuel / 100, y + 56, s.fuel < 18 ? '#ff5a4a' : GOLD, `${Math.round(s.fuel)}`);
  bar('HULL', s.hull / 100, y + 86, s.hull < 35 ? '#ff5a4a' : '#5cdc8c', `${Math.round(s.hull)}`);
  // Gear and flap lamps.
  const lamp = (lx, label, on, colour) => {
    ctx.fillStyle = on ? colour : 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(lx, y + 118, 62, 30, 8); ctx.fill();
    text(ctx, label, lx + 31, y + 134, 13, on ? '#14202a' : DIM, 'center', '800');
  };
  lamp(x + 16, s.gearDown ? 'GEAR ▼' : 'GEAR ▲', s.gearDown, '#5cdc8c');
  lamp(x + 88, `FLAP ${s.flaps}`, s.flaps > 0, GOLD);
  lamp(x + 160, view === 'chase' ? 'CHASE' : 'COCKPIT', true, TEAL);
}

function drawTargetMarker(ctx, w, h, s, cam, time) {
  const target = nextTarget(s);
  const dist = Math.hypot(target.x - s.x, target.y - s.y, target.z - s.z);
  const p = cam.project([target.x, target.y, target.z]);
  const onScreen = p && p[0] > 60 && p[0] < w - 60 && p[1] > 90 && p[1] < h - 190;
  if (onScreen) {
    const r = 20 + Math.sin(time * 4) * 3;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.stroke();
    for (const a of [0.78, 2.35, 3.92, 5.5]) {
      ctx.beginPath();
      ctx.moveTo(p[0] + Math.cos(a) * (r + 4), p[1] + Math.sin(a) * (r + 4));
      ctx.lineTo(p[0] + Math.cos(a) * (r + 13), p[1] + Math.sin(a) * (r + 13));
      ctx.stroke();
    }
    panel(ctx, p[0] - 74, p[1] + r + 12, 148, 30, 15);
    text(ctx, `${target.label} · ${Math.round(dist)} m`, p[0], p[1] + r + 28, 13.5, '#ffe9b0', 'center');
  } else {
    // Edge arrow pointing the way to turn.
    const bearing = Math.atan2(target.x - s.x, target.z - s.z);
    let rel = bearing - s.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const ex = clamp(w / 2 + Math.sin(rel) * w * 0.42, 70, w - 70);
    const ey = h * 0.42 - clamp((target.y - s.y) / 220, -1, 1) * 90;
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(clamp(rel, -1.4, 1.4));
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(14, 12); ctx.lineTo(0, 4); ctx.lineTo(-14, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    panel(ctx, ex - 84, ey + 24, 168, 30, 15);
    text(ctx, `${target.label} · ${Math.round(dist)} m`, ex, ey + 40, 13.5, '#ffe9b0', 'center');
  }
}

function drawWarnings(ctx, w, h, s, time) {
  const warnings = [];
  const agl = s.y - heightAt(s.x, s.z);
  if (s.stalled) warnings.push(['STALL', '#ff5a4a']);
  if (!s.onGround && agl < 42 && s.vy < -3.5) warnings.push(['TERRAIN — PULL UP', '#ff5a4a']);
  if (s.fuel < 16 && !s.engineOut) warnings.push(['LOW FUEL', GOLD]);
  if (s.engineOut && !s.onGround) warnings.push(['ENGINE OUT — GLIDE', '#ff5a4a']);
  if (!s.gearDown && !s.onGround && agl < 90 && s.nextRing >= s.rings.length) warnings.push(['GEAR UP!', GOLD]);
  if (s.hull < 32) warnings.push(['AIRFRAME CRITICAL', '#ff5a4a']);
  warnings.slice(0, 2).forEach(([label, colour], i) => {
    if (Math.floor(time * 2.4) % 2 === 0 || i > 0) {
      const y = h * 0.225 + i * 48;
      ctx.fillStyle = 'rgba(90,16,12,0.78)';
      ctx.beginPath(); ctx.roundRect(w / 2 - 150, y - 20, 300, 40, 9); ctx.fill();
      ctx.strokeStyle = colour; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(w / 2 - 150, y - 20, 300, 40, 9); ctx.stroke();
      text(ctx, label, w / 2, y + 1, 21, colour, 'center', '900');
    }
  });
  if (s.onGround && s.phase === 'rollout-start' && s.speed < 2) {
    panel(ctx, w / 2 - 330, h - 64, 660, 44, 22);
    text(ctx, 'Hold  Shift  for full throttle · pull  ↓ / S  past 120 km/h to lift off',
      w / 2, h - 41, 17, '#ffe9b0', 'center');
  }
}

// ---- Screens. Each returns buttons [{id, x, y, w, h}] for mouse clicks. ----
function bigButton(ctx, x, y, w, h, label, primary = false) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (primary) { g.addColorStop(0, '#ffb03a'); g.addColorStop(1, '#e86a2a'); }
  else { g.addColorStop(0, 'rgba(28,52,68,0.92)'); g.addColorStop(1, 'rgba(16,34,46,0.92)'); }
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 13); ctx.fill();
  ctx.strokeStyle = primary ? '#ffe1ae' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 13); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, 20, primary ? '#3a1e08' : INK, 'center', '800');
  return { x, y, w, h };
}

export function drawTitle(ctx, w, h, difficulty, best) {
  ctx.fillStyle = 'rgba(10,24,36,0.34)'; ctx.fillRect(0, 0, w, h);
  const pw = 760, px = w / 2 - pw / 2, py = 52;
  panel(ctx, px, py, pw, 500, 22);
  text(ctx, 'SKYHAVEN COURIER', w / 2, py + 58, 56, INK, 'center', '900');
  text(ctx, 'the morning mail run', w / 2, py + 102, 21, GOLD, 'center', '600');
  text(ctx, 'Thread eight glowing hoops over the valley, coast and river,', w / 2, py + 142, 17.5, DIM, 'center', '500');
  text(ctx, 'mind the fuel gauge and the airframe, then land her home.', w / 2, py + 168, 17.5, DIM, 'center', '500');

  const buttons = [];
  Object.entries(DIFFICULTIES).forEach(([key, d], i) => {
    const bx = px + 46 + i * 228, by = py + 198;
    const chosen = key === difficulty;
    ctx.fillStyle = chosen ? 'rgba(255,180,58,0.22)' : 'rgba(255,255,255,0.07)';
    ctx.beginPath(); ctx.roundRect(bx, by, 212, 84, 13); ctx.fill();
    ctx.strokeStyle = chosen ? GOLD : 'rgba(255,255,255,0.25)'; ctx.lineWidth = chosen ? 2.6 : 1.2;
    ctx.beginPath(); ctx.roundRect(bx, by, 212, 84, 13); ctx.stroke();
    text(ctx, d.label, bx + 106, by + 26, 18, chosen ? GOLD : INK, 'center', '800');
    text(ctx, d.blurb, bx + 106, by + 54, 13, DIM, 'center', '500');
    buttons.push({ id: `diff:${key}`, x: bx, y: by, w: 212, h: 84 });
  });

  const rows = [
    ['↑ ↓  or  W S', 'pitch (pull ↓ to climb)'], ['← →  or  A D', 'bank & turn'],
    ['Shift / Ctrl', 'throttle up / down'], ['G · F · Space', 'gear · flaps · brake'],
    ['C · P · M', 'cockpit view · pause · mute'], ['Mouse drag / wheel', 'steer · throttle'],
  ];
  rows.forEach(([keys, what], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = px + 70 + col * 370, y = py + 322 + row * 34;
    text(ctx, keys, x, y, 15.5, GOLD, 'left', '800');
    text(ctx, what, x + 168, y, 15, DIM, 'left', '500');
  });

  buttons.push({ id: 'start', ...bigButton(ctx, w / 2 - 170, py + 436, 340, 54, '▶  START THE MAIL RUN', true) });
  if (best > 0) text(ctx, `Best score so far: ${best}`, w / 2, py + 522, 15, DIM, 'center', '600');
  return buttons;
}

export function drawResults(ctx, w, h, s) {
  ctx.fillStyle = 'rgba(10,24,36,0.42)'; ctx.fillRect(0, 0, w, h);
  const { grade, title } = gradeFor(s);
  const pw = 620, px = w / 2 - pw / 2, py = 86;
  panel(ctx, px, py, pw, 492, 22);
  const crashed = s.phase === 'crashed' || s.phase === 'ditched';
  text(ctx, crashed ? 'SORTIE OVER' : 'MAIL DELIVERED', w / 2, py + 50, 40, crashed ? '#ff8a7a' : INK, 'center', '900');
  text(ctx, crashed ? (s.crashReason || title) : `${title} · ${s.landingGrade || ''}`,
    w / 2, py + 92, 17.5, DIM, 'center', '500');
  // Grade medallion.
  ctx.fillStyle = grade === 'S' ? GOLD : grade === 'A' ? '#5cdc8c' : 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.arc(w / 2, py + 162, 44, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(w / 2, py + 162, 44, 0, 7); ctx.stroke();
  text(ctx, grade, w / 2, py + 164, 46, '#1c2a20', 'center', '900');

  const t = Math.floor(s.time);
  const lines = [
    ['Hoops threaded', `${s.nextRing} / ${s.rings.length}`],
    ['Hoop points', String(s.ringPoints.reduce((a, b) => a + b, 0))],
    ['Landing + reserves bonus', String(s.landingBonus || 0)],
    ['Flight time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`],
    ['Fuel left · hull', `${Math.round(s.fuel)} · ${Math.round(s.hull)}%`],
    ['FINAL SCORE', String(s.score)],
  ];
  lines.forEach(([k, v], i) => {
    const y = py + 234 + i * 32, last = i === lines.length - 1;
    if (last) { ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.moveTo(px + 60, y - 20); ctx.lineTo(px + pw - 60, y - 20); ctx.stroke(); }
    text(ctx, k, px + 70, y, last ? 19 : 16.5, last ? GOLD : DIM, 'left', last ? '900' : '600');
    text(ctx, v, px + pw - 70, y, last ? 24 : 16.5, last ? GOLD : INK, 'right', '800');
  });
  return [{ id: 'again', ...bigButton(ctx, w / 2 - 160, py + 420, 320, 52, '↻  FLY IT AGAIN  (R)', true) }];
}

export function drawPause(ctx, w, h) {
  ctx.fillStyle = 'rgba(10,24,36,0.55)'; ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 300, h / 2 - 210, 600, 420, 22);
  text(ctx, 'PAUSED', w / 2, h / 2 - 150, 42, INK, 'center', '900');
  const rows = [
    ['↑ ↓ / W S', 'pitch — pull ↓ to climb'], ['← → / A D', 'bank and turn'],
    ['Shift / Ctrl', 'throttle'], ['G / F / Space', 'gear / flaps / brake'],
    ['C', 'chase ⇄ cockpit view'], ['M', 'sound on/off'], ['R', 'restart the sortie'],
  ];
  rows.forEach(([k, v], i) => {
    const y = h / 2 - 92 + i * 36;
    text(ctx, k, w / 2 - 240, y, 16, GOLD, 'left', '800');
    text(ctx, v, w / 2 - 60, y, 16, DIM, 'left', '500');
  });
  return [
    { id: 'resume', ...bigButton(ctx, w / 2 - 250, h / 2 + 168 - 44, 240, 50, 'RESUME  (P)', true) },
    { id: 'restart', ...bigButton(ctx, w / 2 + 10, h / 2 + 168 - 44, 240, 50, 'RESTART  (R)') },
  ];
}
