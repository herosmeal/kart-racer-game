// Sunset Cove Circuit: a closed Catmull-Rom loop sampled into a centerline.
// Everything that needs to know where the road is asks this module: kart
// physics (surface), the AI (racing line), progress tracking and the minimap.

import { TRACK } from './config.js';
import { makeRng } from './random.js';

// Control points of the loop, in driving order. The bottom straight runs
// east past the grandstand; the top hairpin hides a sandy shortcut between
// its two legs for drivers who go looking.
const CONTROL_POINTS = [
  [-950, 470], [-350, 555], [300, 555], [850, 465], [1120, 180],
  [985, -165], [625, -95], [435, -385], [305, -715], [-80, -765],
  [-165, -435], [-520, -425], [-905, -525], [-1185, -185], [-1155, 225],
];

// The dirt cut across the hairpin: a capsule between the two legs.
export const SHORTCUT = { ax: 577, ay: -871, bx: -183, by: -871, radius: 66 };
const WORLD_SCALE = 1.55;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const n = TRACK.samples;
  const pts = CONTROL_POINTS;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const seg = Math.floor((i / n) * pts.length);
    const t = (i / n) * pts.length - seg;
    const p = catmullRom(
      pts[(seg - 1 + pts.length) % pts.length],
      pts[seg % pts.length],
      pts[(seg + 1) % pts.length],
      pts[(seg + 2) % pts.length],
      t,
    );
    raw.push([p[0] * WORLD_SCALE, p[1] * WORLD_SCALE]);
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < n; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % n];
    const [px, py] = raw[(i - 1 + n) % n];
    let tx = nx - px;
    let ty = ny - py;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    const step = Math.hypot(nx - x, ny - y);
    samples.push({ x, y, tx, ty, nx: -ty, ny: tx, dist: length, step, curve: 0 });
    length += step;
  }
  // Curvature: how much the heading turns over the next stretch of road.
  for (let i = 0; i < n; i++) {
    const a = samples[i];
    const b = samples[(i + 17) % n];
    const dot = Math.max(-1, Math.min(1, a.tx * b.tx + a.ty * b.ty));
    a.curve = Math.acos(dot);
  }
  // The start/finish line sits on the bottom straight, west of the pits.
  let startIndex = 0;
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(samples[i].x + 233, samples[i].y - 860);
    if (d < best) { best = d; startIndex = i; }
  }
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const s of samples) {
    bounds.minX = Math.min(bounds.minX, s.x);
    bounds.minY = Math.min(bounds.minY, s.y);
    bounds.maxX = Math.max(bounds.maxX, s.x);
    bounds.maxY = Math.max(bounds.maxY, s.y);
  }
  bounds.minX -= 340; bounds.minY -= 300;
  bounds.maxX += 340; bounds.maxY += 320;
  return { samples, length, startIndex, bounds };
}

export const wrapIndex = (track, i) => {
  const n = track.samples.length;
  return ((Math.floor(i) % n) + n) % n;
};

// Position on the road at a fractional sample index and lateral offset.
export function pointAt(track, index, lateral = 0) {
  const n = track.samples.length;
  const i0 = Math.floor(wrapIndex(track, index));
  const i1 = (i0 + 1) % n;
  const f = index - Math.floor(index);
  const a = track.samples[i0];
  const b = track.samples[i1];
  const x = a.x + (b.x - a.x) * f;
  const y = a.y + (b.y - a.y) * f;
  let tx = a.tx + (b.tx - a.tx) * f;
  let ty = a.ty + (b.ty - a.ty) * f;
  const tl = Math.hypot(tx, ty) || 1;
  tx /= tl; ty /= tl;
  return { x: x - ty * lateral, y: y + tx * lateral, tx, ty, angle: Math.atan2(ty, tx) };
}

// Nearest centerline sample to a point, searching a window around a hint so
// a kart on one leg of the hairpin never snaps to the other leg.
export function nearestIndex(track, x, y, hint, window = 110) {
  const n = track.samples.length;
  let bestI = wrapIndex(track, Math.round(hint));
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = wrapIndex(track, Math.round(hint) + k);
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; bestI = i; }
  }
  return { index: bestI, dist: Math.sqrt(bestD) };
}

export function nearestIndexGlobal(track, x, y) {
  let bestI = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.samples.length; i += 2) {
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; bestI = i; }
  }
  return nearestIndex(track, x, y, bestI, 4);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// 'asphalt' on the road, 'dirt' on the shortcut, 'grass' everywhere else.
export function surfaceAt(x, y, centerDist) {
  if (centerDist <= TRACK.halfWidth) return 'asphalt';
  if (distToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by) <= SHORTCUT.radius) return 'dirt';
  return 'grass';
}

export function onShortcut(x, y) {
  return distToSegment(x, y, SHORTCUT.ax, SHORTCUT.ay, SHORTCUT.bx, SHORTCUT.by) <= SHORTCUT.radius + 30;
}

// Starting grid: two columns staggered behind the line, pole on the inside.
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 46 + row * 62;
  const index = track.startIndex - back / (track.length / track.samples.length);
  const lateral = col === 0 ? -42 : 42;
  const p = pointAt(track, index, lateral);
  return { ...p, index: wrapIndex(track, index), lateral };
}

// Item crate rows and boost pads, placed by lap fraction so they sit on
// straights and corner exits where a driver can plan for them.
export function itemBoxRows(track) {
  const rows = [];
  for (const frac of [0.055, 0.21, 0.365, 0.52, 0.685, 0.845]) {
    const index = wrapIndex(track, track.startIndex + frac * track.samples.length);
    for (const lateral of [-57, -19, 19, 57]) {
      const p = pointAt(track, index, lateral);
      rows.push({ x: p.x, y: p.y, index, lateral, active: true, timer: 0 });
    }
  }
  return rows;
}

export function boostPads(track) {
  const pads = [];
  for (const [frac, lateral] of [[0.145, -40], [0.44, 42], [0.615, -42], [0.775, 40], [0.955, 0]]) {
    const index = wrapIndex(track, track.startIndex + frac * track.samples.length);
    const p = pointAt(track, index, lateral);
    pads.push({ x: p.x, y: p.y, angle: p.angle, index });
  }
  // One pad buried in the shortcut: the reward for finding it.
  pads.push({ x: (SHORTCUT.ax + SHORTCUT.bx) / 2, y: SHORTCUT.ay, angle: Math.PI, index: -1 });
  return pads;
}

// Seeded scenery that keeps clear of the road: palms, pines, rocks, beach
// umbrellas and the odd picnic blanket. Same seed, same cove.
export function scatterDecor(track, seed) {
  const rng = makeRng(seed ^ 0x5eed);
  const decor = [];
  const { bounds } = track;
  let guard = 0;
  while (decor.length < 240 && guard++ < 6000) {
    const x = rng.range(bounds.minX + 40, bounds.maxX - 40);
    const y = rng.range(bounds.minY + 40, bounds.maxY - 40);
    let clear = true;
    for (let i = 0; i < track.samples.length; i += 10) {
      const s = track.samples[i];
      if ((s.x - x) * (s.x - x) + (s.y - y) * (s.y - y) < 165 * 165) { clear = false; break; }
    }
    if (!clear || onShortcut(x, y)) continue;
    const kind = rng.pick(['palm', 'palm', 'pine', 'pine', 'rock', 'umbrella', 'bush']);
    decor.push({ kind, x, y, scale: rng.range(0.8, 1.5), rot: rng.range(0, Math.PI * 2), tone: rng.next() });
  }
  // Tire stacks guard the outside of the sharpest corners.
  const tires = [];
  for (let i = 0; i < track.samples.length; i += 14) {
    const s = track.samples[i];
    if (s.curve < 0.55) continue;
    const side = Math.sign(s.tx * track.samples[(i + 17) % track.samples.length].ty -
      s.ty * track.samples[(i + 17) % track.samples.length].tx) || 1;
    const p = pointAt(track, i, -side * (TRACK.halfWidth + 34));
    if (tires.every((t) => Math.hypot(t.x - p.x, t.y - p.y) > 95)) {
      tires.push({ x: p.x, y: p.y, r: 20 });
    }
  }
  return { decor, tires };
}
