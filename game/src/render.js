// Drawing the cove. The static scenery (grass, water, asphalt, kerbs,
// grandstand, palms) is painted once onto an offscreen canvas in world
// coordinates; each frame then blits the camera's slice and draws the
// moving parts: pads, crates, slicks, rockets, karts and particles.

import { TRACK } from './config.js';
import { makeRng } from './random.js';
import { SHORTCUT, pointAt } from './track.js';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function centerlinePath(ctx, track, lateral = 0) {
  ctx.beginPath();
  const n = track.samples.length;
  for (let i = 0; i <= n; i += 4) {
    const s = track.samples[i % n];
    const x = s.x + s.nx * lateral;
    const y = s.y + s.ny * lateral;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function inWater(x, y) {
  const lake = ((x + 1980) / 720) ** 2 + ((y + 1280) / 430) ** 2 < 1;
  const cove = ((x - 2050) / 760) ** 2 + ((y - 1120) / 470) ** 2 < 1;
  return lake || cove;
}

function paintWater(ctx, cx, cy, rx, ry, rng) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  const grad = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.4, 60, cx, cy, rx);
  grad.addColorStop(0, '#3ec6d8');
  grad.addColorStop(0.65, '#1b8fb8');
  grad.addColorStop(1, '#146b96');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 46; i++) {
    const x = cx + rng.range(-rx, rx);
    const y = cy + rng.range(-ry, ry);
    const w = rng.range(26, 74);
    ctx.beginPath();
    ctx.arc(x, y, w, Math.PI * 1.08, Math.PI * 1.72);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx + 26, ry + 22, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(240,214,150,0.9)';
  ctx.lineWidth = 34;
  ctx.stroke();
}

function paintDecor(ctx, item) {
  const { kind, x, y, scale, rot, tone } = item;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(20,60,30,0.25)';
  ctx.beginPath();
  ctx.ellipse(10, 14, 30, 13, 0.4, 0, Math.PI * 2);
  ctx.fill();
  if (kind === 'palm') {
    ctx.strokeStyle = '#8a6238';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.quadraticCurveTo(7, -8, 16, -26);
    ctx.stroke();
    ctx.strokeStyle = tone > 0.5 ? '#2f9e44' : '#37b24d';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + tone;
      ctx.beginPath();
      ctx.moveTo(16, -26);
      ctx.quadraticCurveTo(16 + Math.cos(a) * 30, -26 + Math.sin(a) * 22 - 12,
        16 + Math.cos(a) * 52, -26 + Math.sin(a) * 40 + 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#795548';
    ctx.beginPath();
    ctx.arc(12, -22, 6, 0, Math.PI * 2);
    ctx.arc(21, -20, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'pine') {
    ctx.fillStyle = '#6d4c2f';
    ctx.fillRect(-4, 8, 8, 18);
    const greens = ['#1e7a3c', '#27964b', '#35b35c'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = greens[i];
      const w = 40 - i * 10;
      const top = -52 + i * 24;
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.lineTo(w / 2, top + 38);
      ctx.lineTo(-w / 2, top + 38);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'rock') {
    ctx.fillStyle = tone > 0.5 ? '#9aa5ad' : '#7d8891';
    ctx.beginPath();
    ctx.moveTo(-24, 12);
    ctx.lineTo(-12, -14);
    ctx.lineTo(8, -22);
    ctx.lineTo(26, -4);
    ctx.lineTo(20, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(-12, -14);
    ctx.lineTo(8, -22);
    ctx.lineTo(14, -6);
    ctx.lineTo(-4, -2);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'umbrella') {
    const colors = ['#ff6b6b', '#ffd43b', '#4dabf7', '#ff922b'];
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = colors[i % 2 === 0 ? Math.floor(tone * 4) % 4 : 1];
      if (i % 2 === 1) ctx.fillStyle = '#fff8e6';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 34, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#5c4a2f';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = tone > 0.5 ? '#2b8a3e' : '#40a355';
    for (const [dx, dy, r] of [[-14, 4, 17], [12, 6, 19], [0, -10, 20]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd43b';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(-16 + i * 8, -6 + (i % 2) * 10, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function paintGrandstand(ctx, track, rng) {
  const spot = pointAt(track, track.startIndex + 30, TRACK.halfWidth + 150);
  ctx.save();
  ctx.translate(spot.x, spot.y);
  ctx.rotate(spot.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  roundRect(ctx, -262, -58, 540, 150, 18);
  ctx.fill();
  ctx.fillStyle = '#f4f1e8';
  roundRect(ctx, -270, -70, 540, 150, 18);
  ctx.fill();
  // Crowd rows: a confetti of tiny heads.
  const crowd = ['#e63b2e', '#2e7de6', '#ffd23f', '#37b24d', '#e64980', '#f8f9fa', '#12b5a5'];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 52; i++) {
      ctx.fillStyle = crowd[Math.floor(rng.next() * crowd.length)];
      ctx.beginPath();
      ctx.arc(-248 + i * 9.6 + rng.range(-2, 2), -38 + row * 17, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Striped roof.
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#e63b2e' : '#fff8e6';
    ctx.fillRect(-270 + i * 45, -104, 45, 38);
  }
  ctx.fillStyle = '#173a5e';
  roundRect(ctx, -190, 52, 380, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '900 25px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ SUNSET COVE ★', 0, 70);
  ctx.restore();
}

export function paintStaticLayer(state) {
  const { track } = state;
  const b = track.bounds;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(b.maxX - b.minX);
  canvas.height = Math.ceil(b.maxY - b.minY);
  const ctx = canvas.getContext('2d');
  const rng = makeRng(0xc0ffee);
  ctx.translate(-b.minX, -b.minY);

  // Mown grass with alternating sunset-green bands.
  const grass = ctx.createLinearGradient(b.minX, b.minY, b.maxX, b.maxY);
  grass.addColorStop(0, '#57a047');
  grass.addColorStop(0.55, '#4c9440');
  grass.addColorStop(1, '#3f8438');
  ctx.fillStyle = grass;
  ctx.fillRect(b.minX, b.minY, canvas.width, canvas.height);
  ctx.save();
  ctx.translate((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
  ctx.rotate(-0.42);
  ctx.fillStyle = 'rgba(255,255,220,0.055)';
  for (let x = -3400; x < 3400; x += 260) ctx.fillRect(x, -2600, 130, 5200);
  ctx.restore();
  for (let i = 0; i < 5200; i++) {
    const x = rng.range(b.minX, b.maxX);
    const y = rng.range(b.minY, b.maxY);
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(30,90,35,0.35)' : 'rgba(170,220,120,0.28)';
    ctx.fillRect(x, y, rng.range(3, 9), rng.range(2, 5));
  }

  paintWater(ctx, -1980, -1280, 720, 430, rng);
  paintWater(ctx, 2050, 1120, 760, 470, rng);

  // Sandy apron, red-white kerbs, then asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  centerlinePath(ctx, track);
  ctx.strokeStyle = '#e8cf9a';
  ctx.lineWidth = (TRACK.halfWidth + TRACK.kerbWidth + 42) * 2;
  ctx.stroke();
  centerlinePath(ctx, track);
  ctx.strokeStyle = '#f8f9fa';
  ctx.lineWidth = (TRACK.halfWidth + TRACK.kerbWidth) * 2;
  ctx.stroke();
  centerlinePath(ctx, track);
  ctx.strokeStyle = '#d63a2e';
  ctx.lineWidth = (TRACK.halfWidth + TRACK.kerbWidth) * 2;
  ctx.setLineDash([52, 52]);
  ctx.stroke();
  ctx.setLineDash([]);

  // The sandy shortcut across the hairpin.
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay);
  ctx.lineTo(SHORTCUT.bx, SHORTCUT.by);
  ctx.strokeStyle = '#dcbd82';
  ctx.lineWidth = SHORTCUT.radius * 2 + 26;
  ctx.stroke();
  ctx.strokeStyle = '#e9d09c';
  ctx.lineWidth = SHORTCUT.radius * 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,110,60,0.45)';
  ctx.lineWidth = 7;
  ctx.setLineDash([26, 30]);
  for (const off of [-26, 26]) {
    ctx.beginPath();
    ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay + off);
    ctx.lineTo(SHORTCUT.bx, SHORTCUT.by + off);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  centerlinePath(ctx, track);
  const asphalt = ctx.createLinearGradient(b.minX, b.minY, b.maxX, b.maxY);
  asphalt.addColorStop(0, '#454c57');
  asphalt.addColorStop(0.5, '#3a4049');
  asphalt.addColorStop(1, '#333943');
  ctx.strokeStyle = asphalt;
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke();
  // Worn racing line sheen.
  centerlinePath(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = TRACK.halfWidth * 1.15;
  ctx.stroke();
  // Edge lines and dashed center line.
  for (const side of [-1, 1]) {
    centerlinePath(ctx, track, side * (TRACK.halfWidth - 8));
    ctx.strokeStyle = 'rgba(248,249,250,0.85)';
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  centerlinePath(ctx, track);
  ctx.strokeStyle = 'rgba(255,236,170,0.5)';
  ctx.lineWidth = 5;
  ctx.setLineDash([36, 44]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish checkerboard and grid boxes.
  const start = pointAt(track, track.startIndex, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  const cell = (TRACK.halfWidth * 2) / 8;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (row + col) % 2 ? '#15181d' : '#f8f9fa';
      ctx.fillRect(-cell * 0.75 + row * cell * 0.5, -TRACK.halfWidth + col * cell, cell * 0.5, cell);
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    ctx.strokeRect(-46 - row * 62 - 24, (col === 0 ? -42 : 42) - 17, 48, 34);
  }
  ctx.restore();

  paintGrandstand(ctx, track, rng);
  for (const item of state.decor) {
    if (!inWater(item.x, item.y)) paintDecor(ctx, item);
  }
  // Tire stacks.
  for (const tire of state.tires) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(tire.x + 5, tire.y + 8, tire.r, tire.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(tire.x, tire.y - i * 7, tire.r - i * 2.5, 0, Math.PI * 2);
      ctx.fillStyle = i === 1 ? '#e8e8e8' : '#23272e';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(tire.x, tire.y - i * 7, (tire.r - i * 2.5) * 0.52, 0, Math.PI * 2);
      ctx.fillStyle = '#11141a';
      ctx.fill();
    }
    ctx.fillStyle = '#d63a2e';
    ctx.beginPath();
    ctx.arc(tire.x, tire.y - 14, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.rotate(pad.angle);
  const pulse = 0.75 + Math.sin(time * 6 + pad.x * 0.01) * 0.25;
  ctx.fillStyle = 'rgba(20,30,50,0.55)';
  roundRect(ctx, -30, -34, 60, 68, 10);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = `rgba(255,${150 + i * 30},40,${pulse})`;
    ctx.beginPath();
    const x = -20 + i * 17;
    ctx.moveTo(x, -24);
    ctx.lineTo(x + 15, 0);
    ctx.lineTo(x, 24);
    ctx.lineTo(x + 7, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawItemBox(ctx, box, time) {
  const bob = Math.sin(time * 3.2 + box.index * 0.35 + box.lateral) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  if (!box.active) {
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    roundRect(ctx, -17, -17, 34, 34, 8);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(3, 24 - bob, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 42);
  glow.addColorStop(0, 'rgba(102,217,232,0.55)');
  glow.addColorStop(1, 'rgba(102,217,232,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();
  const grad = ctx.createLinearGradient(-18, -18, 18, 18);
  grad.addColorStop(0, '#3fd2e0');
  grad.addColorStop(0.55, '#1b9ec4');
  grad.addColorStop(1, '#e64980');
  ctx.fillStyle = grad;
  roundRect(ctx, -19, -19, 38, 38, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  roundRect(ctx, -19, -19, 38, 38, 9);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 27px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

function drawSlick(ctx, slick, time) {
  ctx.save();
  ctx.translate(slick.x, slick.y);
  const wob = Math.sin(time * 2.4 + slick.wobble) * 2;
  ctx.fillStyle = 'rgba(38,70,160,0.75)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 27 + wob, 19, slick.wobble, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(120,90,220,0.55)';
  ctx.beginPath();
  ctx.ellipse(-7, -4, 16, 10, slick.wobble + 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(190,240,255,0.8)';
  ctx.beginPath();
  ctx.ellipse(-9, -7, 7, 3.4, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRocket(ctx, rocket, time) {
  ctx.save();
  ctx.translate(rocket.x, rocket.y);
  ctx.rotate(rocket.angle);
  const flame = 16 + Math.sin(time * 40) * 6;
  ctx.fillStyle = '#ff922b';
  ctx.beginPath();
  ctx.moveTo(-14, -5);
  ctx.lineTo(-14 - flame, 0);
  ctx.lineTo(-14, 5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e63b2e';
  ctx.beginPath();
  ctx.moveTo(-13, -8);
  ctx.lineTo(-22, -15);
  ctx.lineTo(-20, -4);
  ctx.closePath();
  ctx.moveTo(-13, 8);
  ctx.lineTo(-22, 15);
  ctx.lineTo(-20, 4);
  ctx.closePath();
  ctx.fill();
  const body = ctx.createLinearGradient(0, -9, 0, 9);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.5, '#dee2e6');
  body.addColorStop(1, '#868e96');
  ctx.fillStyle = body;
  roundRect(ctx, -15, -8, 30, 16, 8);
  ctx.fill();
  ctx.fillStyle = '#e63b2e';
  ctx.beginPath();
  ctx.moveTo(13, -8);
  ctx.quadraticCurveTo(27, 0, 13, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#173a5e';
  ctx.beginPath();
  ctx.arc(5, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow stays on the ground while the kart body sits above it.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(4, 9, 26, 15, kart.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(kart.angle);
  // Wheels.
  ctx.fillStyle = '#15181d';
  const steer = (kart.steerVis || 0) * 0.42;
  for (const [wx, wy, front] of [[13, -15, 1], [13, 15, 1], [-14, -16, 0], [-14, 16, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(steer);
    roundRect(ctx, -8, -5, 16, 10, 4);
    ctx.fill();
    ctx.fillStyle = '#ced4da';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15181d';
    ctx.restore();
  }
  // Boost flames.
  if (kart.boostT > 0) {
    const flame = 30 + Math.sin(time * 34 + kart.id) * 9;
    const grad = ctx.createLinearGradient(-20, 0, -20 - flame, 0);
    grad.addColorStop(0, '#fff3bf');
    grad.addColorStop(0.45, '#ff922b');
    grad.addColorStop(1, 'rgba(230,59,46,0)');
    ctx.fillStyle = grad;
    for (const side of [-8, 8]) {
      ctx.beginPath();
      ctx.moveTo(-19, side - 5);
      ctx.lineTo(-19 - flame, side);
      ctx.lineTo(-19, side + 5);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Body: nose cone, side pods, cockpit, spoiler.
  const body = ctx.createLinearGradient(0, -17, 0, 17);
  body.addColorStop(0, kart.color);
  body.addColorStop(1, kart.dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.quadraticCurveTo(24, -13, 8, -15);
  ctx.lineTo(-16, -15);
  ctx.quadraticCurveTo(-23, -8, -23, 0);
  ctx.quadraticCurveTo(-23, 8, -16, 15);
  ctx.lineTo(8, 15);
  ctx.quadraticCurveTo(24, 13, 26, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(25, 0);
  ctx.quadraticCurveTo(16, -7, 6, -8);
  ctx.lineTo(6, 8);
  ctx.quadraticCurveTo(16, 7, 25, 0);
  ctx.fill();
  ctx.fillStyle = kart.dark;
  roundRect(ctx, -27, -19, 9, 38, 4);
  ctx.fill();
  ctx.fillStyle = kart.color;
  roundRect(ctx, -27, -19, 5, 38, 3);
  ctx.fill();
  // Seat and driver.
  ctx.fillStyle = '#21262e';
  ctx.beginPath();
  ctx.ellipse(-4, 0, 13, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.dark;
  ctx.beginPath();
  ctx.arc(-6, 0, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath();
  ctx.arc(-4, 0, 8.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#173a5e';
  ctx.beginPath();
  ctx.ellipse(1.5, 0, 5, 6.4, 0, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(-4, 0, 8.6, Math.PI * 1.05, Math.PI * 1.55);
  ctx.stroke();
  // Steering wheel.
  ctx.strokeStyle = '#15181d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(7, 0, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Bubble shield and spin stars ride above the kart, unrotated.
  if (kart.shieldT > 0) {
    const pulse = 1 + Math.sin(time * 5 + kart.id) * 0.05;
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.fillStyle = 'rgba(99,230,190,0.20)';
    ctx.strokeStyle = 'rgba(160,255,225,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 34 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(0, 0, 30 * pulse, Math.PI * 1.1, Math.PI * 1.5);
    ctx.stroke();
    ctx.restore();
  }
  if (kart.spinT > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 30);
    ctx.fillStyle = '#ffd43b';
    ctx.font = '16px Verdana, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + (i / 3) * Math.PI * 2;
      ctx.fillText('★', Math.cos(a) * 17, Math.sin(a) * 6);
    }
    ctx.restore();
  }
  // Name plates: rivals labelled, the player gets a bouncing marker.
  ctx.save();
  ctx.translate(kart.x, kart.y);
  if (kart.isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = 'rgba(90,50,0,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -34 + bob);
    ctx.lineTo(-10, -50 + bob);
    ctx.lineTo(10, -50 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.font = '700 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(kart.name).width + 12;
    ctx.fillStyle = 'rgba(10,20,35,0.55)';
    roundRect(ctx, -w / 2, -46, w, 17, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(kart.name, 0, -37);
  }
  ctx.restore();
}

function drawGantry(ctx, state) {
  const start = pointAt(state.track, state.track.startIndex, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(-14, -TRACK.halfWidth - 34, 40, 16);
  ctx.fillRect(-14, TRACK.halfWidth + 20, 40, 16);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#173a5e';
    roundRect(ctx, -11, side * (TRACK.halfWidth + 12) - 13, 22, 26, 6);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(0, side * (TRACK.halfWidth + 12), 7, 0, Math.PI * 2);
    ctx.fill();
  }
  const banner = ctx.createLinearGradient(0, -TRACK.halfWidth, 0, TRACK.halfWidth);
  banner.addColorStop(0, '#e63b2e');
  banner.addColorStop(0.5, '#f2622e');
  banner.addColorStop(1, '#e63b2e');
  ctx.fillStyle = banner;
  roundRect(ctx, -17, -TRACK.halfWidth - 6, 34, TRACK.halfWidth * 2 + 12, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  roundRect(ctx, -17, -TRACK.halfWidth - 6, 34, TRACK.halfWidth * 2 + 12, 9);
  ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 19px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TURBO SPROCKET', 0, 1);
  ctx.restore();
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const t = 1 - p.age / p.life;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.kind === 'smoke') {
      ctx.globalAlpha = 0.34 * t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (1.7 - t * 0.7), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'flame') {
      ctx.globalAlpha = 0.75 * t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * t, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'confetti') {
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else {
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * t, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// camera: { x, y, scale } — world point at screen center, pixels per unit.
export function drawWorld(ctx, state, staticLayer, camera, view, time) {
  ctx.save();
  ctx.fillStyle = '#2e6b34';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.translate(view.width / 2, view.height / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.x, -camera.y);
  const b = state.track.bounds;
  ctx.drawImage(staticLayer, b.minX, b.minY);

  for (const mark of state.skidmarks) {
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.angle);
    ctx.globalAlpha = 0.32 * (1 - mark.age / 7);
    ctx.fillStyle = '#101216';
    ctx.fillRect(-4, -13, 9, 6);
    ctx.fillRect(-4, 7, 9, 6);
    ctx.restore();
  }
  for (const pad of state.pads) drawBoostPad(ctx, pad, time);
  for (const slick of state.slicks) drawSlick(ctx, slick, time);
  for (const box of state.boxes) drawItemBox(ctx, box, time);
  const karts = [...state.karts].sort((a, b2) => a.y - b2.y);
  for (const kart of karts) drawKart(ctx, kart, time);
  for (const rocket of state.rockets) drawRocket(ctx, rocket, time);
  drawGantry(ctx, state);
  drawParticles(ctx, state);
  ctx.restore();

  // Sunset wash and a soft vignette.
  const wash = ctx.createLinearGradient(0, 0, view.width, view.height);
  wash.addColorStop(0, 'rgba(255,170,80,0.10)');
  wash.addColorStop(0.5, 'rgba(255,170,80,0)');
  wash.addColorStop(1, 'rgba(40,60,140,0.10)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, view.width, view.height);
  const vig = ctx.createRadialGradient(view.width / 2, view.height / 2, view.height * 0.42,
    view.width / 2, view.height / 2, view.height * 0.95);
  vig.addColorStop(0, 'rgba(10,16,30,0)');
  vig.addColorStop(1, 'rgba(10,16,30,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, view.width, view.height);
}
