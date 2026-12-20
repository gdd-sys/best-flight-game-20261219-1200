// aircraft.js — the mail plane herself: a cream-and-teal high-wing monoplane
// drawn as layered vector shapes for the chase view, plus the cockpit view
// with its lit panel, moving yoke and spinning prop arc.

import { clamp } from './flight.js';

const CREAM = '#f6efdd', TEAL = '#177e89', TEAL_DARK = '#0f5f68';
const ORANGE = '#e86a2a', GLASS = '#9fd4e8', TYRE = '#26292d';

// Chase view: behind and above. Nose and prop sit high in frame, the wing
// crosses the middle, and the tail — nearest the camera — anchors the bottom,
// so the aeroplane reads as a built machine, not a flat icon.
export function drawChasePlane(ctx, w, h, s, controls, time) {
  const cx = w / 2, cy = h * 0.6 + Math.sin(time * 2.1) * 2.2;
  const scale = Math.min(w, h) / 800;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-s.roll * 0.92);
  ctx.scale(scale, scale * (1 - Math.abs(s.pitch) * 0.14));
  ctx.translate(0, -s.pitch * 40);

  drawWing(ctx, s, controls);
  drawFuselage(ctx, s);
  drawTail(ctx, s, controls);
  drawGear(ctx, s);
  drawPropeller(ctx, s);
  ctx.restore();

  // Slipstream ribbons off the wingtips at speed.
  if (s.speed > 52 && !s.onGround) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const tipX = cx + side * 238 * scale * Math.cos(s.roll * 0.92);
      const tipY = cy - side * 238 * scale * Math.sin(s.roll * 0.92) - 30 * scale;
      ctx.beginPath(); ctx.moveTo(tipX, tipY);
      ctx.quadraticCurveTo(tipX - side * 30, tipY + 46 * scale, tipX - side * 12, tipY + 118 * scale);
      ctx.stroke();
    }
  }
}

function drawWing(ctx, s, controls) {
  // Main wing with dihedral, teal tips, orange cheatline, ailerons and flaps.
  for (const side of [-1, 1]) {
    const tipY = -46, rootY = -22, tipX = 242 * side, rootX = 34 * side;
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(rootX, rootY - 15); ctx.lineTo(tipX, tipY - 10);
    ctx.lineTo(tipX + 9 * side, tipY + 10); ctx.lineTo(rootX, rootY + 17);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,105,80,0.35)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(rootX, rootY + 17); ctx.lineTo(tipX + 9 * side, tipY + 10); ctx.stroke();
    ctx.fillStyle = TEAL;                                   // teal tip cap
    ctx.beginPath();
    ctx.moveTo(side * 196, -42); ctx.lineTo(tipX, tipY - 10);
    ctx.lineTo(tipX + 9 * side, tipY + 10); ctx.lineTo(side * 200, -20);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = ORANGE;                                 // cheatline stripe
    ctx.beginPath();
    ctx.moveTo(rootX, rootY + 6); ctx.lineTo(side * 200, -26);
    ctx.lineTo(side * 200, -19); ctx.lineTo(rootX, rootY + 13);
    ctx.closePath(); ctx.fill();
    // Aileron deflecting against the roll input; flap inboard of it.
    const ail = clamp((controls.roll || 0) * side, -1, 1) * 9;
    ctx.fillStyle = '#e9dfc9';
    ctx.beginPath();
    ctx.moveTo(side * 142, -27 + ail * 0.4); ctx.lineTo(side * 194, -31 + ail);
    ctx.lineTo(side * 194, -20 + ail); ctx.lineTo(side * 142, -16 + ail * 0.4);
    ctx.closePath(); ctx.fill();
    const flapDrop = s.flaps * 6;
    ctx.fillStyle = '#ded2b8';
    ctx.beginPath();
    ctx.moveTo(side * 48, -2); ctx.lineTo(side * 138, -17);
    ctx.lineTo(side * 138, -9 + flapDrop); ctx.lineTo(side * 48, 6 + flapDrop);
    ctx.closePath(); ctx.fill();
    // Wing strut down to the lower fuselage.
    ctx.strokeStyle = TEAL_DARK; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(side * 112, -30); ctx.lineTo(side * 30, 30); ctx.stroke();
    // Navigation light: red port, green starboard.
    ctx.fillStyle = side < 0 ? '#ff4a3d' : '#3ddc74';
    ctx.beginPath(); ctx.arc(tipX + 5 * side, tipY, 4.8, 0, 7); ctx.fill();
  }
}

function drawFuselage(ctx, s) {
  // Long tapered body: engine cowl far ahead, cabin amidships, tail cone near.
  const body = ctx.createLinearGradient(0, -84, 0, 66);
  body.addColorStop(0, '#fdf8ea'); body.addColorStop(0.55, CREAM); body.addColorStop(1, '#d9cbae');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-15, 52);
  ctx.quadraticCurveTo(-40, 18, -39, -26);
  ctx.quadraticCurveTo(-38, -62, -17, -76);
  ctx.lineTo(17, -76);
  ctx.quadraticCurveTo(38, -62, 39, -26);
  ctx.quadraticCurveTo(40, 18, 15, 52);
  ctx.quadraticCurveTo(0, 64, -15, 52);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,105,80,0.4)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Teal spine stripe running from cowl to tail.
  ctx.fillStyle = TEAL;
  ctx.beginPath(); ctx.moveTo(-7, -74); ctx.lineTo(7, -74); ctx.lineTo(5, 44); ctx.lineTo(-5, 44);
  ctx.closePath(); ctx.fill();
  // Cabin roof and canopy glass with a pilot silhouette inside.
  const glass = ctx.createLinearGradient(0, -72, 0, -30);
  glass.addColorStop(0, '#cfeef8'); glass.addColorStop(0.6, GLASS); glass.addColorStop(1, '#5f9db8');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-27, -32); ctx.quadraticCurveTo(-28, -66, 0, -71);
  ctx.quadraticCurveTo(28, -66, 27, -32); ctx.quadraticCurveTo(0, -24, -27, -32);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(38,52,66,0.85)';
  ctx.beginPath(); ctx.arc(0, -48, 10.5, 0, 7); ctx.fill();         // head + headset
  ctx.fillRect(-11, -39, 22, 10);                                    // shoulders
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(-19, -60); ctx.quadraticCurveTo(-7, -67, 7, -66); ctx.stroke();
  // Side windows, door outline, and the orange mail pannier under the belly.
  ctx.fillStyle = GLASS;
  ctx.fillRect(-37, -24, 8, 15); ctx.fillRect(29, -24, 8, 15);
  ctx.strokeStyle = 'rgba(120,105,80,0.45)'; ctx.lineWidth = 1.4;
  ctx.strokeRect(-36, -6, 15, 34); ctx.strokeRect(21, -6, 15, 34);
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.moveTo(-21, 34); ctx.lineTo(21, 34); ctx.lineTo(16, 56); ctx.quadraticCurveTo(0, 63, -16, 56);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fdfaf2'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('MAIL', 0, 50);
  // Exhaust stubs on the cowl cheeks.
  ctx.fillStyle = '#8b8f94';
  ctx.fillRect(-38, -2, 6, 13); ctx.fillRect(32, -2, 6, 13);
  if (s.hull < 55) {   // battle damage: scorch and a torn patch
    ctx.fillStyle = 'rgba(60,52,44,0.55)';
    ctx.beginPath(); ctx.ellipse(-23, 8, 12, 18, 0.4, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(90,80,66,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(29, 15); ctx.lineTo(20, 24); ctx.stroke();
  }
}

function drawTail(ctx, s, controls) {
  // Fin rising from the tail cone toward the camera, rudder deflecting,
  // tailplane low with its elevator answering the stick.
  for (const side of [-1, 1]) {
    const elev = clamp(controls.pitch || 0, -1, 1) * 7;
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(side * 10, 44); ctx.lineTo(side * 102, 30 + elev * 0.5);
    ctx.lineTo(side * 106, 46 + elev); ctx.lineTo(side * 10, 60);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = TEAL;
    ctx.beginPath(); ctx.moveTo(side * 82, 33 + elev * 0.4); ctx.lineTo(side * 102, 30 + elev * 0.5);
    ctx.lineTo(side * 106, 46 + elev); ctx.lineTo(side * 84, 49 + elev * 0.7);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.moveTo(-8, 48); ctx.lineTo(-10, -26); ctx.quadraticCurveTo(0, -42, 12, -28);
  ctx.lineTo(14, 46); ctx.closePath(); ctx.fill();
  ctx.fillStyle = ORANGE;
  ctx.beginPath(); ctx.moveTo(-9, -12); ctx.lineTo(12, -14); ctx.lineTo(13, 1); ctx.lineTo(-9, 3);
  ctx.closePath(); ctx.fill();
  const rudder = clamp(controls.roll || 0, -1, 1) * 8;
  ctx.fillStyle = TEAL_DARK;
  ctx.beginPath(); ctx.moveTo(12, -26); ctx.lineTo(22 + rudder, -19); ctx.lineTo(21 + rudder, 42); ctx.lineTo(13, 45);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fdfaf2';
  ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('SKY-7', 1, 24);
}

function drawGear(ctx, s) {
  if (!s.gearDown) return;
  ctx.strokeStyle = '#4a4f55'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 26, 42); ctx.lineTo(side * 50, 76); ctx.stroke();
    ctx.fillStyle = TEAL;                                       // wheel spat
    ctx.beginPath(); ctx.ellipse(side * 52, 83, 11, 17, 0, 0, 7); ctx.fill();
    ctx.fillStyle = TYRE;
    ctx.beginPath(); ctx.ellipse(side * 52, 94, 8.5, 9.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#cfd4d8';
    ctx.beginPath(); ctx.arc(side * 52, 94, 3.6, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = '#4a4f55'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, 56); ctx.lineTo(0, 80); ctx.stroke();
  ctx.fillStyle = TYRE;
  ctx.beginPath(); ctx.ellipse(0, 87, 7, 8.5, 0, 0, 7); ctx.fill();
}

function drawPropeller(ctx, s) {
  // Ahead of the cowl, seen edge-on from behind: a blurred arc peeking past
  // the fuselage sides, faster and fainter with throttle.
  const rpm = s.engineOut ? 0.06 : 0.25 + s.throttle * 0.75;
  ctx.save();
  ctx.translate(0, -78);
  ctx.strokeStyle = `rgba(40,44,50,${0.16 + rpm * 0.2})`;
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.ellipse(0, 0, 66, 14, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = `rgba(240,240,235,${0.1 + rpm * 0.22})`;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 66, 14, 0, Math.PI * 0.05, Math.PI * 0.95); ctx.stroke();
  ctx.strokeStyle = `rgba(52,46,40,${0.5 - rpm * 0.3})`;
  ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (const k of [0, Math.PI]) {
    const a = s.propAngle + k;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 64, Math.sin(a) * 13); ctx.stroke();
  }
  ctx.fillStyle = ORANGE;
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill();
  ctx.restore();
}

// Cockpit view: slim pillars, glareshield, lit gauges, yoke, cowl, prop arc.
// drawGauge comes from hud.js so both views share one instrument style.
export function drawCockpit(ctx, w, h, s, controls, drawGauge) {
  ctx.fillStyle = '#22303a';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.085, 0); ctx.lineTo(w * 0.21, h * 0.66); ctx.lineTo(0, h * 0.76);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(w * 0.915, 0); ctx.lineTo(w * 0.79, h * 0.66); ctx.lineTo(w, h * 0.76);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, h * 0.045);
  // Engine cowl nose and spinning prop disc.
  const noseY = h * 0.68;
  const cowl = ctx.createLinearGradient(0, noseY - 60, 0, noseY + 70);
  cowl.addColorStop(0, TEAL); cowl.addColorStop(1, TEAL_DARK);
  ctx.fillStyle = cowl;
  ctx.beginPath();
  ctx.moveTo(w * 0.385, h * 0.8); ctx.quadraticCurveTo(w * 0.43, noseY - 44, w / 2, noseY - 50);
  ctx.quadraticCurveTo(w * 0.57, noseY - 44, w * 0.615, h * 0.8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(30,34,40,0.26)'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.ellipse(w / 2, noseY - 54, w * 0.155, h * 0.175, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(w / 2, noseY - 54, w * 0.155, h * 0.175, 0, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();

  // Instrument panel across the lower frame.
  const panelY = h * 0.755;
  const panel = ctx.createLinearGradient(0, panelY, 0, h);
  panel.addColorStop(0, '#2c3a44'); panel.addColorStop(1, '#18222a');
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(w * 0.05, h); ctx.lineTo(w * 0.09, panelY + 12);
  ctx.quadraticCurveTo(w / 2, panelY - 24, w * 0.91, panelY + 12);
  ctx.lineTo(w * 0.95, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(w * 0.09, panelY + 12);
  ctx.quadraticCurveTo(w / 2, panelY - 24, w * 0.91, panelY + 12); ctx.stroke();

  const gy = panelY + h * 0.105, gr = h * 0.066;
  drawGauge(ctx, w * 0.295, gy, gr, 'speed', s);
  drawGauge(ctx, w * 0.405, gy - 5, gr * 1.14, 'attitude', s);
  drawGauge(ctx, w * 0.515, gy, gr, 'altitude', s);
  drawGauge(ctx, w * 0.61, gy, gr, 'vertical', s);
  drawGauge(ctx, w * 0.695, gy, gr * 0.84, 'fuel', s);

  // Yoke, turning and pushing with the stick.
  const yokeX = w * 0.405 + (controls.roll || 0) * 16;
  const yokeY = h * 0.925 + (controls.pitch || 0) * 12;
  ctx.strokeStyle = '#10161c'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(w * 0.405, h); ctx.lineTo(yokeX, yokeY); ctx.stroke();
  ctx.save(); ctx.translate(yokeX, yokeY); ctx.rotate((controls.roll || 0) * 0.7);
  ctx.strokeStyle = '#1c262e'; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.arc(0, 0, 46, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  ctx.fillStyle = TEAL; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill();
  ctx.restore();

  // Throttle quadrant left of the gauges, lever where the pilot left it.
  const qx = w * 0.185, qy = h * 0.965;
  ctx.fillStyle = '#10161c';
  ctx.beginPath(); ctx.roundRect(qx - 16, qy - 112, 32, 112, 9); ctx.fill();
  ctx.strokeStyle = '#5a6a76'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(qx, qy - 8); ctx.lineTo(qx, qy - 102); ctx.stroke();
  const leverY = qy - 12 - s.throttle * 86;
  ctx.fillStyle = ORANGE;
  ctx.beginPath(); ctx.arc(qx, leverY, 13, 0, 7); ctx.fill();
  ctx.fillStyle = '#fdfaf2'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('THR', qx, qy + 1);
}
