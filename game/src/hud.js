// Everything drawn over the world: position and lap plates, the item slot,
// standings, minimap, speedometer, banners, and the title, pause and
// results screens with their clickable buttons.

import { DIFFICULTIES, ITEMS, PLAYER_PAINTS, TOTAL_LAPS, formatTime, ordinal } from './config.js';
import { roundRect } from './render.js';
import { updatePlaces } from './race.js';

const INK = '#f8f9fa';
const PANEL = 'rgba(13,26,44,0.78)';
const ACCENT = '#ffd23f';

function panel(ctx, x, y, w, h, r = 16) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, r);
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 800) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Verdana, Geneva, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawButton(ctx, btn, hovered, primary = false) {
  const grad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
  if (primary) {
    grad.addColorStop(0, hovered ? '#ffb84d' : '#ff922b');
    grad.addColorStop(1, hovered ? '#f2622e' : '#e63b2e');
  } else {
    grad.addColorStop(0, hovered ? 'rgba(70,110,160,0.95)' : 'rgba(35,60,95,0.92)');
    grad.addColorStop(1, hovered ? 'rgba(45,80,125,0.95)' : 'rgba(22,42,70,0.92)');
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, btn.x, btn.y + 4, btn.w, btn.h, 14);
  ctx.fill();
  ctx.fillStyle = grad;
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 14);
  ctx.stroke();
  text(ctx, btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, btn.font || 21, '#ffffff', 'center', 900);
}

export function titleButtons(view) {
  const cx = 352;
  const buttons = [
    { id: 'start', label: '▶  START RACE', x: cx - 170, y: 512, w: 340, h: 62, font: 26 },
  ];
  PLAYER_PAINTS.forEach((paint, i) => {
    buttons.push({ id: 'paint-' + i, label: '', x: cx - 170 + i * 70, y: 356, w: 58, h: 46 });
  });
  DIFFICULTIES.forEach((diff, i) => {
    buttons.push({ id: 'diff-' + i, label: diff.name, x: cx - 170 + i * 116, y: 440, w: 108, h: 42, font: 15 });
  });
  return buttons;
}

export function drawTitle(ctx, view, ui, time) {
  const cx = 352;
  panel(ctx, 52, 44, 600, 632, 26);
  text(ctx, 'TURBO', cx, 108, 64, ACCENT, 'center', 900);
  text(ctx, 'SPROCKET GP', cx, 168, 58, INK, 'center', 900);
  text(ctx, 'Sunset Cove Circuit · 8 karts · 3 laps', cx, 214, 19, '#a5d8ff', 'center', 700);
  text(ctx, 'Grab a crate, drift the hairpin, find the sandy shortcut', cx, 244, 16.5, '#ced4da', 'center', 600);
  text(ctx, 'and cross the line first.', cx, 268, 16.5, '#ced4da', 'center', 600);

  text(ctx, 'YOUR PAINT', cx - 170, 332, 15, '#8fa8c8', 'left', 800);
  const buttons = titleButtons(view);
  PLAYER_PAINTS.forEach((paint, i) => {
    const btn = buttons[1 + i];
    const selected = ui.paintIndex === i;
    ctx.fillStyle = paint.color;
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
    ctx.fill();
    ctx.fillStyle = paint.dark;
    roundRect(ctx, btn.x, btn.y + btn.h - 14, btn.w, 14, 7);
    ctx.fill();
    ctx.fillStyle = paint.helmet;
    ctx.beginPath();
    ctx.arc(btn.x + btn.w / 2, btn.y + 17, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = selected ? ACCENT : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = selected ? 4 : 2;
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
    ctx.stroke();
  });
  text(ctx, PLAYER_PAINTS[ui.paintIndex].name, cx + 170, 332, 15, ACCENT, 'right', 800);

  text(ctx, 'CLASS', cx - 170, 424, 15, '#8fa8c8', 'left', 800);
  DIFFICULTIES.forEach((diff, i) => {
    const btn = buttons[1 + PLAYER_PAINTS.length + i];
    drawButton(ctx, btn, ui.hoverId === btn.id, ui.difficulty === i);
  });
  const start = buttons[0];
  const pulse = 1 + Math.sin(time * 4) * 0.012;
  ctx.save();
  ctx.translate(cx, start.y + start.h / 2);
  ctx.scale(pulse, pulse);
  ctx.translate(-cx, -(start.y + start.h / 2));
  drawButton(ctx, start, ui.hoverId === 'start', true);
  ctx.restore();

  text(ctx, 'Drive  W A S D / arrows      Drift  SHIFT or SPACE (release for boost)', cx, 606, 15.5, '#ced4da', 'center', 600);
  text(ctx, 'Use item  E      Pause  P      Sound  M      Mouse: hold to steer', cx, 632, 15.5, '#ced4da', 'center', 600);
  text(ctx, 'Tip: tap the throttle just as the lights go green for a launch boost.', cx, 658, 14.5, '#8fa8c8', 'center', 600);
}

function drawMinimap(ctx, state, view) {
  const w = 252;
  const h = 168;
  const x = view.width - w - 22;
  const y = view.height - h - 22;
  panel(ctx, x, y, w, h, 18);
  const b = state.track.bounds;
  const sx = (w - 34) / (b.maxX - b.minX);
  const sy = (h - 34) / (b.maxY - b.minY);
  const s = Math.min(sx, sy);
  const ox = x + w / 2 - ((b.minX + b.maxX) / 2) * s;
  const oy = y + h / 2 - ((b.minY + b.maxY) / 2) * s;
  ctx.beginPath();
  const samples = state.track.samples;
  for (let i = 0; i <= samples.length; i += 10) {
    const p = samples[i % samples.length];
    const px = ox + p.x * s;
    const py = oy + p.y * s;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#e9ecef';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  const start = samples[state.track.startIndex];
  ctx.fillStyle = ACCENT;
  ctx.fillRect(ox + start.x * s - 4, oy + start.y * s - 4, 8, 8);
  for (const kart of state.karts) {
    if (kart.isPlayer) continue;
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(ox + kart.x * s, oy + kart.y * s, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  const player = state.karts[0];
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ox + player.x * s, oy + player.y * s, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = player.color;
  ctx.beginPath();
  ctx.arc(ox + player.x * s, oy + player.y * s, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawItemSlot(ctx, state, time) {
  const player = state.karts[0];
  const x = 24;
  const y = 560;
  panel(ctx, x, y, 132, 132, 20);
  text(ctx, 'ITEM', x + 66, y + 22, 15, '#8fa8c8', 'center', 800);
  const kinds = Object.keys(ITEMS);
  if (player.rouletteT > 0) {
    const kind = kinds[Math.floor(time * 14) % kinds.length];
    text(ctx, ITEMS[kind].icon, x + 66, y + 72, 52, ITEMS[kind].color, 'center', 900);
    text(ctx, '···', x + 66, y + 112, 17, '#ced4da', 'center', 800);
  } else if (player.item) {
    const item = ITEMS[player.item];
    const bob = Math.sin(time * 4) * 3;
    text(ctx, item.icon, x + 66, y + 68 + bob, 56, item.color, 'center', 900);
    text(ctx, item.label, x + 66, y + 112, 14.5, INK, 'center', 800);
  } else {
    text(ctx, '?', x + 66, y + 70, 48, 'rgba(255,255,255,0.28)', 'center', 900);
    text(ctx, 'grab a crate', x + 66, y + 112, 14, '#8fa8c8', 'center', 600);
  }
  // Drift charge meter under the slot.
  if (player.drift.active || player.drift.charge > 0) {
    const frac = Math.min(1, player.drift.charge / 1.15);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, x, y + 140, 132, 12, 6);
    ctx.fill();
    ctx.fillStyle = player.drift.charge >= 1.15 ? '#ffa94d' : player.drift.charge >= 0.55 ? '#74c0fc' : '#e9ecef';
    roundRect(ctx, x, y + 140, 132 * frac, 12, 6);
    ctx.fill();
    text(ctx, 'DRIFT', x + 66, y + 146, 10, '#10233c', 'center', 900);
  }
}

export function drawHud(ctx, state, view, time) {
  const player = state.karts[0];
  // Position and lap plate.
  panel(ctx, 22, 20, 238, 104, 18);
  text(ctx, ordinal(player.place), 44, 62, 56, player.place === 1 ? ACCENT : INK, 'left', 900);
  text(ctx, '/ 8', 44 + (player.place === 1 ? 86 : 92), 76, 24, '#8fa8c8', 'left', 800);
  text(ctx, `LAP ${player.lap}/${TOTAL_LAPS}`, 44, 106, 21, '#a5d8ff', 'left', 900);
  if (player.lap === TOTAL_LAPS && !player.finished) {
    text(ctx, 'FINAL!', 176, 106, 17, '#ff8787', 'left', 900);
  }

  // Race clock and lap times.
  panel(ctx, view.width / 2 - 128, 20, 256, 66, 16);
  text(ctx, formatTime(state.time), view.width / 2, 46, 34, INK, 'center', 900);
  const lapInfo = isFinite(player.bestLap)
    ? `best ${formatTime(player.bestLap)}   last ${formatTime(player.lastLap)}`
    : 'Sunset Cove Circuit';
  text(ctx, lapInfo, view.width / 2, 72, 14, '#8fa8c8', 'center', 700);

  // Live standings.
  const order = updatePlaces(state);
  panel(ctx, view.width - 216, 20, 194, 196, 16);
  text(ctx, 'STANDINGS', view.width - 119, 40, 14, '#8fa8c8', 'center', 800);
  order.forEach((kart, i) => {
    const y = 66 + i * 19;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.20)';
      roundRect(ctx, view.width - 208, y - 9, 178, 18, 6);
      ctx.fill();
    }
    text(ctx, String(i + 1), view.width - 196, y, 14.5, '#8fa8c8', 'left', 800);
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(view.width - 172, y, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, kart.name, view.width - 160, y, 14.5, kart.isPlayer ? ACCENT : INK, 'left', 800);
    if (kart.finished) text(ctx, '🏁', view.width - 40, y, 13, INK, 'center', 400);
  });

  drawItemSlot(ctx, state, time);
  drawMinimap(ctx, state, view);

  // Speedometer.
  const kmh = Math.round(Math.abs(player.vf) * 0.36);
  panel(ctx, 176, 620, 168, 72, 16);
  text(ctx, String(kmh), 292, 660, 38, player.boostT > 0 ? '#ffa94d' : INK, 'right', 900);
  text(ctx, 'km/h', 300, 668, 15, '#8fa8c8', 'left', 700);
  if (player.boostT > 0) text(ctx, 'BOOST!', 260, 636, 14, '#ffa94d', 'center', 900);

  if (player.wrongWay && !player.finished && Math.floor(time * 3) % 2 === 0) {
    panel(ctx, view.width / 2 - 150, 118, 300, 54, 14);
    text(ctx, '⚠ WRONG WAY!', view.width / 2, 146, 27, '#ff6b6b', 'center', 900);
  }
  if (player.offroadT > 0.7 && !player.finished) {
    text(ctx, 'Marshal rescue incoming…', view.width / 2, 196, 18, '#a5d8ff', 'center', 800);
  }
  if (state.time < 7 && state.phase === 'race') {
    ctx.fillStyle = 'rgba(13,26,44,0.55)';
    roundRect(ctx, view.width / 2 - 330, view.height - 44, 660, 32, 12);
    ctx.fill();
    text(ctx, 'W/↑ drive · A D steer · SHIFT drift · E use item · follow the yellow marker',
      view.width / 2, view.height - 27, 15.5, '#e9ecef', 'center', 600);
  }
}

export function drawBanner(ctx, state, view) {
  if (!state.banner) return;
  const { text: headline, sub, t, life } = state.banner;
  const scale = t < 0.22 ? 0.6 + (t / 0.22) * 0.4 : 1;
  const alpha = t > life - 0.35 ? Math.max(0, (life - t) / 0.35) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(view.width / 2, 238);
  ctx.scale(scale, scale);
  ctx.font = '900 74px Verdana, Geneva, sans-serif';
  const w = ctx.measureText(headline).width;
  panel(ctx, -w / 2 - 44, -58, w + 88, sub ? 132 : 104, 24);
  text(ctx, headline, 0, sub ? -18 : -4, 74, ACCENT, 'center', 900);
  if (sub) text(ctx, sub, 0, 38, 21, INK, 'center', 700);
  ctx.restore();
}

export function drawCountdown(ctx, state, view) {
  if (state.phase !== 'countdown') return;
  const shown = Math.ceil(state.countdownT - 0.6);
  const frac = 1 - ((state.countdownT - 0.6) % 1);
  ctx.save();
  ctx.translate(view.width / 2, 250);
  const scale = 1.25 - frac * 0.25;
  ctx.scale(scale, scale);
  ctx.globalAlpha = 0.35 + frac * 0.65;
  text(ctx, String(Math.max(1, shown)), 0, 0, 150, ACCENT, 'center', 900);
  ctx.restore();
  // Start lights.
  const lit = 4 - Math.max(1, shown);
  panel(ctx, view.width / 2 - 92, 96, 184, 52, 16);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < lit ? '#e63b2e' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(view.width / 2 - 52 + i * 52, 122, 17, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, 'Hold W as the lights go green — but not before!', view.width / 2, 352, 18, INK, 'center', 700);
}

export function pauseButtons(view) {
  const cx = view.width / 2;
  return [
    { id: 'resume', label: 'RESUME', x: cx - 150, y: 300, w: 300, h: 56 },
    { id: 'restart', label: 'RESTART RACE', x: cx - 150, y: 372, w: 300, h: 56 },
    { id: 'title', label: 'TITLE SCREEN', x: cx - 150, y: 444, w: 300, h: 56 },
  ];
}

export function drawPause(ctx, view, ui) {
  ctx.fillStyle = 'rgba(8,16,30,0.62)';
  ctx.fillRect(0, 0, view.width, view.height);
  panel(ctx, view.width / 2 - 220, 196, 440, 356, 26);
  text(ctx, 'PAUSED', view.width / 2, 252, 46, ACCENT, 'center', 900);
  for (const btn of pauseButtons(view)) drawButton(ctx, btn, ui.hoverId === btn.id, btn.id === 'resume');
}

export function resultsButtons(view) {
  const cx = view.width / 2;
  return [
    { id: 'again', label: '▶  RACE AGAIN', x: cx - 320, y: 606, w: 300, h: 58, font: 22 },
    { id: 'title', label: 'TITLE SCREEN', x: cx + 20, y: 606, w: 300, h: 58, font: 22 },
  ];
}

export function drawResults(ctx, state, view, ui) {
  const order = updatePlaces(state);
  const player = state.karts[0];
  ctx.fillStyle = 'rgba(8,16,30,0.45)';
  ctx.fillRect(0, 0, view.width, view.height);
  panel(ctx, view.width / 2 - 350, 52, 700, 628, 28);
  const headline = player.place === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(player.place).toUpperCase()}`;
  text(ctx, headline, view.width / 2, 112, 52, player.place === 1 ? ACCENT : INK, 'center', 900);
  text(ctx, player.place === 1
    ? 'First across the line at Sunset Cove. The trophy is yours!'
    : 'The cove keeps its secrets. One more race?',
  view.width / 2, 156, 18, '#a5d8ff', 'center', 700);
  order.forEach((kart, i) => {
    const y = 208 + i * 46;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.22)';
      roundRect(ctx, view.width / 2 - 318, y - 20, 636, 40, 12);
      ctx.fill();
    }
    text(ctx, ordinal(i + 1), view.width / 2 - 292, y, 24, i === 0 ? ACCENT : '#8fa8c8', 'left', 900);
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(view.width / 2 - 196, y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kart.helmet;
    ctx.beginPath();
    ctx.arc(view.width / 2 - 196, y, 7, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, kart.name, view.width / 2 - 168, y, 24, kart.isPlayer ? ACCENT : INK, 'left', 900);
    const result = kart.finished
      ? formatTime(kart.finishTime)
      : '+' + Math.max(0, (player.accum - kart.accum) / 380).toFixed(1) + 's';
    text(ctx, result, view.width / 2 + 292, y, 23, '#ced4da', 'right', 800);
    if (isFinite(kart.bestLap)) {
      text(ctx, 'best ' + formatTime(kart.bestLap), view.width / 2 + 120, y, 16, '#8fa8c8', 'right', 600);
    }
  });
  for (const btn of resultsButtons(view)) drawButton(ctx, btn, ui.hoverId === btn.id, btn.id === 'again');
}
