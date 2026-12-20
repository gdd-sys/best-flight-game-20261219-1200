// world.js — the Skyhaven valley: terrain heightfield, coast, river, villages,
// the airstrip, and the courier ring circuit. Pure data + maths, no DOM, so the
// same module runs in the browser and in Node logic tests.

export const SEA_LEVEL = 0;
export const WORLD_RADIUS = 2800;

// The airstrip: a grass-and-gravel strip running north (+z) through the valley floor.
export const RUNWAY = {
  x: 0, z: 0, heading: 0, length: 460, width: 38, elevation: 16,
  name: 'Skyhaven Strip',
};

// Deterministic hash noise so every pilot flies over the same valley.
export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function gauss(x, z, cx, cz, r) {
  const dx = x - cx, dz = z - cz;
  return Math.exp(-(dx * dx + dz * dz) / (r * r));
}

// River centre line: a lazy S-curve down the east side of the valley.
export function riverX(z) {
  return 620 + 300 * Math.sin(z * 0.0009 + 0.4);
}

// Terrain height in metres at any point. Rolling green hills, a mountain wall
// to the north-east, a carved river, and a coast falling into the sea westward.
export function heightAt(x, z) {
  let h = 34
    + 30 * Math.sin(x * 0.0016 + 1.7) * Math.cos(z * 0.0013 - 0.6)
    + 20 * Math.sin((x + z) * 0.0026 + 0.3)
    + 9 * Math.sin(x * 0.0061) * Math.sin(z * 0.0052 + 1.1)
    + 5 * Math.sin(x * 0.017 + z * 0.013);
  // Mountain wall, north-east shoulder of the island.
  h += 215 * gauss(x, z, 1500, 1350, 780);
  h += 165 * gauss(x, z, 1050, 1750, 620);
  h += 120 * gauss(x, z, 1850, 500, 700);
  h += 85 * gauss(x, z, -350, 1900, 760);
  // Island falloff into the sea, steepest on the west coast.
  const d = Math.hypot(x - 150, z);
  const island = 1 - smoothstep(1750, 2650, d);
  const coast = smoothstep(-1750, -650, x);
  h = h * Math.min(island, 0.25 + 0.75 * coast) - 26 * (1 - island) - 14 * (1 - coast);
  // Carve the river bed where there is land to carve.
  const rd = Math.abs(x - riverX(z));
  if (rd < 130 && h > 2) h -= (1 - rd / 130) * Math.min(h - 1.5, 13);
  // Flatten the airstrip and its apron into the valley floor.
  const rx = Math.abs(x - RUNWAY.x), rz = Math.abs(z - RUNWAY.z);
  const flat = (1 - smoothstep(RUNWAY.width * 1.5, RUNWAY.width * 4.2, rx))
    * (1 - smoothstep(RUNWAY.length * 0.55, RUNWAY.length * 0.85, rz));
  h = h * (1 - flat) + RUNWAY.elevation * flat;
  return h;
}

export function slopeAt(x, z) {
  const e = 14;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

export function isOverRunway(x, z, pad = 0) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + pad
    && Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2 + pad;
}

// Ground colour by altitude, steepness and a patchwork of fields near villages.
export function groundColour(x, z, h, slope) {
  if (h < 1.2) return [216, 196, 148];                    // wet sand
  if (h < 4.5) return [232, 214, 164];                    // dry beach
  if (slope > 0.85 || h > 215) return [128, 124, 118];    // bare rock
  if (h > 168) return [150, 148, 146];                    // high scree
  const field = hash2(Math.floor(x / 190), Math.floor(z / 190));
  const nearVillage = gauss(x, z, 420, -620, 520) + gauss(x, z, -330, 780, 480);
  if (nearVillage > 0.32 && h < 70 && slope < 0.4) {
    // Patchwork farmland: wheat, plough, pasture, hay.
    if (field < 0.28) return [214, 186, 96];
    if (field < 0.52) return [146, 108, 72];
    if (field < 0.78) return [122, 178, 84];
    return [188, 204, 110];
  }
  if (h > 118) return [96, 128, 84];                      // moor grass
  if (field < 0.34) return [74, 138, 66];                 // deep meadow
  if (field < 0.68) return [96, 160, 76];                 // bright pasture
  return [116, 176, 88];                                  // sunlit grass
}

// Seeded scatter: conifers on the hills, houses in two villages, a lighthouse
// on the west point, windmills on the ridge, sailboats in the bay.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildScenery() {
  const rnd = seededRandom(20261220);
  const items = [];
  for (let i = 0; i < 2600; i++) {
    const x = (rnd() * 2 - 1) * 2300, z = (rnd() * 2 - 1) * 2300;
    const h = heightAt(x, z);
    if (h < 5 || h > 165 || slopeAt(x, z) > 0.75) continue;
    if (isOverRunway(x, z, 90)) continue;
    if (Math.abs(x - riverX(z)) < 46) continue;
    items.push({ kind: 'pine', x, z, y: h, s: 0.75 + rnd() * 0.9, tone: rnd() });
  }
  const villages = [
    { cx: 420, cz: -620, n: 26 },   // Millbrook, south-east fields
    { cx: -330, cz: 780, n: 20 },   // Northmere, by the upper river bend
    { cx: 150, cz: -1150, n: 12 },  // South Ferry hamlet
  ];
  for (const v of villages) {
    for (let i = 0; i < v.n; i++) {
      const x = v.cx + (rnd() * 2 - 1) * 210, z = v.cz + (rnd() * 2 - 1) * 190;
      const h = heightAt(x, z);
      if (h < 4 || isOverRunway(x, z, 70)) continue;
      items.push({ kind: 'house', x, z, y: h, s: 0.85 + rnd() * 0.7, tone: rnd() });
    }
  }
  items.push({ kind: 'lighthouse', x: -1080, z: 340, y: Math.max(heightAt(-1080, 340), 3), s: 1, tone: 0 });
  items.push({ kind: 'windmill', x: 760, z: 420, y: heightAt(760, 420), s: 1, tone: 0.2 });
  items.push({ kind: 'windmill', x: -520, z: -980, y: heightAt(-520, -980), s: 0.9, tone: 0.7 });
  items.push({ kind: 'tower', x: 90, z: -330, y: heightAt(90, -330), s: 1, tone: 0 });
  for (let i = 0; i < 9; i++) {
    const x = -1250 - rnd() * 700, z = (rnd() * 2 - 1) * 1500;
    items.push({ kind: 'boat', x, z, y: 0, s: 0.8 + rnd() * 0.8, tone: rnd() });
  }
  return items;
}

// The courier circuit: eight glowing hoops in flying order, ending with a
// low pass over the coast before turning home to land. Each ring faces the
// direction of travel from the previous one.
const RING_POINTS = [
  { x: 60, z: 780, alt: 150, label: 'Northmere Gate' },
  { x: 560, z: 1150, alt: 215, label: 'Riverbend Hoop' },
  { x: 1150, z: 820, alt: 300, label: 'High Shoulder' },
  { x: 1280, z: 60, alt: 255, label: 'Windmill Turn' },
  { x: 760, z: -560, alt: 175, label: 'Millbrook Arch' },
  { x: 60, z: -1080, alt: 150, label: 'South Ferry Ring' },
  { x: -780, z: -760, alt: 165, label: 'Gullwing Gate' },
  { x: -980, z: 120, alt: 140, label: 'Lighthouse Hoop' },
];

export function buildRings() {
  const rings = [];
  let prev = { x: RUNWAY.x, z: RUNWAY.z + RUNWAY.length / 2 };
  for (const p of RING_POINTS) {
    const dx = p.x - prev.x, dz = p.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    rings.push({
      x: p.x, y: p.alt, z: p.z, label: p.label,
      nx: dx / len, nz: dz / len, radius: 27, state: 'waiting',
    });
    prev = p;
  }
  return rings;
}

export const MISSION = {
  title: 'The Morning Mail Run',
  brief: 'Eight villages are waiting on the mail. Thread every glowing hoop in '
    + 'order, mind your fuel and your airframe, then bring her home to the '
    + 'Skyhaven strip and land her gently.',
};
