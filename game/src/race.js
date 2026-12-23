// The race simulation: kart physics with drifting, seven AI rivals who
// follow the racing line and use their items, lap and position tracking,
// collisions, and the particle layer. Pure logic, no DOM: the same code
// runs in the browser and in headless tests, always at a fixed timestep.

import { DIFFICULTIES, KART, KART_COUNT, RACERS, TOTAL_LAPS } from './config.js';
import { makeRng } from './random.js';
import {
  boostPads, buildTrack, gridSlot, itemBoxRows, nearestIndex,
  nearestIndexGlobal, pointAt, scatterDecor, surfaceAt, wrapIndex,
} from './track.js';
import { applyHit, burst, confetti, rollItem, useItem } from './items.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export function createRace(seed, options = {}) {
  const track = buildTrack();
  const rng = makeRng(seed);
  const difficulty = DIFFICULTIES[options.difficulty ?? 1];
  const { decor, tires } = scatterDecor(track, seed);
  const paint = options.paint || RACERS[0];
  const karts = [];
  for (let i = 0; i < KART_COUNT; i++) {
    // The player starts eighth and earns every place; rivals fill the grid
    // ahead in roster order.
    const gridPosition = i === 0 ? KART_COUNT - 1 : i - 1;
    const slot = gridSlot(track, gridPosition);
    const spec = i === 0
      ? { ...RACERS[0], color: paint.color, dark: paint.dark, helmet: paint.helmet }
      : RACERS[i];
    karts.push({
      id: i,
      name: spec.name,
      color: spec.color,
      dark: spec.dark,
      helmet: spec.helmet,
      skill: spec.skill,
      isPlayer: i === 0,
      x: slot.x, y: slot.y, angle: slot.angle,
      vx: 0, vy: 0, vf: 0, vl: 0,
      index: slot.index,
      centerDist: Math.abs(slot.lateral),
      surface: 'asphalt',
      accum: -(46 + Math.floor(gridPosition / 2) * 62), // metres behind the line
      lap: 1, place: gridPosition + 1, nextGate: 1,
      item: null, pendingItem: null, rouletteT: 0,
      boostT: 0, boostKind: null, shieldT: 0, spinT: 0, hitCooldown: 0,
      drift: { active: false, dir: 0, charge: 0 },
      speedCap: 1,
      finished: false, finishTime: Infinity,
      lapStart: 0, lastLap: Infinity, bestLap: Infinity,
      wrongWay: false, padCooldown: 0, bumpCooldown: 0, offroadT: 0,
      ai: {
        offset: rng.range(-46, 46),
        phase: rng.range(0, Math.PI * 2),
        itemTimer: rng.range(1.5, 4),
        offsetTimer: rng.range(3, 7),
        launch: rng.range(0.05, 0.4),
        stuckT: 0,
        reverseT: 0,
      },
      countdownThrottle: 0,
      wheelSpin: 0,
    });
  }
  return {
    seed, rng, track, difficulty, decor, tires,
    karts,
    boxes: itemBoxRows(track),
    pads: boostPads(track),
    slicks: [], rockets: [], particles: [], skidmarks: [],
    events: [],
    phase: 'countdown', // countdown -> race
    countdownT: 3.6,
    countdownShown: 4,
    time: 0,
    banner: null, // { text, sub, t, life }
    finishOrder: [],
    playerFinishedAt: -1,
    stepLen: track.length / track.samples.length,
  };
}

export function setBanner(state, text, sub = '', life = 2.2) {
  state.banner = { text, sub, t: 0, life };
}

function aiInput(state, kart, dt) {
  const track = state.track;
  const player = state.karts[0];
  kart.ai.offsetTimer -= dt;
  if (kart.ai.offsetTimer <= 0) {
    kart.ai.offsetTimer = state.rng.range(3.5, 8);
    kart.ai.offset = state.rng.range(-48, 48);
  }
  let lateral = kart.ai.offset + Math.sin(state.time * 0.4 + kart.ai.phase) * 20;
  // Dodge soap slicks and karts sitting on the racing line.
  for (const slick of state.slicks) {
    const dx = slick.x - kart.x;
    const dy = slick.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 10 && ahead < 130 && Math.abs(side) < 44 && state.rng.chance(0.85)) {
      lateral += side > 0 ? -58 : 58;
    }
  }
  for (const other of state.karts) {
    if (other.id === kart.id) continue;
    const dx = other.x - kart.x;
    const dy = other.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 0 && ahead < 95 && Math.abs(side) < 40) lateral += side > 0 ? -52 : 52;
  }
  lateral = clamp(lateral, -64, 64);
  const recovering = kart.centerDist > 125;
  const lookDist = recovering ? 55 : 95 + Math.abs(kart.vf) * 0.62;
  const target = pointAt(track, kart.index + lookDist / state.stepLen, recovering ? 0 : lateral);
  const desired = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = wrapAngle(desired - kart.angle);
  let curveAhead = 0;
  for (let d = 60; d <= 320; d += 43) {
    curveAhead = Math.max(curveAhead, track.samples[wrapIndex(track, kart.index + d / state.stepLen)].curve);
  }
  const cornerCap = clamp(1.16 - curveAhead * 0.72, 0.46, 1);
  const gap = player.accum - kart.accum;
  const rubber = kart.isPlayer ? 1 : 1 + clamp(gap / 3000, -1, 1) * state.difficulty.rubber;
  kart.speedCap = kart.skill * state.difficulty.aiSpeed * rubber * cornerCap;
  if (recovering) kart.speedCap = Math.min(kart.speedCap, 0.58);
  const drift = curveAhead > 0.62 && Math.abs(diff) > 0.42 && kart.vf > 275 && kart.surface === 'asphalt';
  // Unstick: nose against a tire stack or a rival means reverse out.
  if (kart.ai.reverseT > 0) {
    kart.ai.reverseT -= dt;
    return { steer: -Math.sign(diff || 1), throttle: false, brake: true, drift: false, useItem: false };
  }
  if (Math.abs(kart.vf) < 26 && state.time > 2 && kart.spinT <= 0) {
    kart.ai.stuckT += dt;
    if (kart.ai.stuckT > 1.1) {
      kart.ai.stuckT = 0;
      kart.ai.reverseT = 0.75;
    }
  } else {
    kart.ai.stuckT = 0;
  }
  return {
    steer: clamp(diff * 2.4, -1, 1),
    throttle: !(Math.abs(diff) > 1.15 && kart.vf > 250) && kart.vf < KART.topSpeed * kart.speedCap + 30,
    brake: (Math.abs(diff) > 1.25 && kart.vf > 270) || kart.vf > KART.topSpeed * kart.speedCap + 85,
    drift,
    useItem: false,
  };
}

function aiUseItem(state, kart, dt) {
  if (!kart.item || kart.finished) return;
  kart.ai.itemTimer -= dt;
  if (kart.ai.itemTimer > 0) return;
  const curveAhead = state.track.samples[wrapIndex(state.track, kart.index + 120 / state.stepLen)].curve;
  let use = false;
  if (kart.item === 'shield') use = true;
  else if (kart.item === 'boost') use = curveAhead < 0.35;
  else if (kart.item === 'slick') {
    use = state.karts.some((o) => o.id !== kart.id && kart.accum - o.accum > 0 && kart.accum - o.accum < 260)
      || state.rng.chance(0.4);
  } else if (kart.item === 'rocket') {
    use = state.karts.some((o) => o.id !== kart.id && o.accum > kart.accum && o.accum - kart.accum < 900);
  }
  if (use) {
    useItem(state, kart);
    kart.ai.itemTimer = state.rng.range(2, 5);
  } else {
    kart.ai.itemTimer = 0.6;
  }
}

function stepKart(state, kart, input, dt) {
  kart.steerVis = input.steer;
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  kart.vf = kart.vx * fx + kart.vy * fy;
  kart.vl = -kart.vx * fy + kart.vy * fx;
  kart.boostT = Math.max(0, kart.boostT - dt);
  kart.shieldT = Math.max(0, kart.shieldT - dt);
  kart.hitCooldown = Math.max(0, kart.hitCooldown - dt);
  kart.padCooldown = Math.max(0, kart.padCooldown - dt);
  kart.bumpCooldown = Math.max(0, kart.bumpCooldown - dt);

  if (kart.spinT > 0) {
    kart.spinT -= dt;
    kart.angle += 10.5 * dt * Math.min(1, kart.spinT + 0.25);
    kart.vf *= Math.exp(-2.6 * dt);
    kart.vl *= Math.exp(-2.6 * dt);
  } else {
    // Drifting: hold drift and steer at speed; releasing pays out a boost
    // that grows with how long the slide was held.
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && kart.vf > 185 && kart.surface === 'asphalt';
    if (wantDrift && !kart.drift.active) {
      kart.drift.active = true;
      kart.drift.dir = Math.sign(input.steer);
      kart.drift.charge = 0;
    }
    if (kart.drift.active) {
      if (!input.drift || kart.vf < 120) {
        if (kart.drift.charge >= 1.15) {
          kart.boostT = Math.max(kart.boostT, 1.5);
          kart.boostKind = 'drift';
          state.events.push({ type: 'driftBoost', kartId: kart.id, big: true });
        } else if (kart.drift.charge >= 0.55) {
          kart.boostT = Math.max(kart.boostT, 0.85);
          kart.boostKind = 'drift';
          state.events.push({ type: 'driftBoost', kartId: kart.id, big: false });
        }
        kart.drift.active = false;
        kart.drift.charge = 0;
      } else {
        kart.drift.charge += dt * (0.75 + Math.abs(input.steer) * 0.55);
      }
    }
    const steerAuthority = Math.abs(kart.vf) / (Math.abs(kart.vf) + 55);
    let turn;
    if (kart.drift.active) turn = kart.drift.dir * 1.85 + input.steer * 0.55;
    else turn = input.steer * KART.turnRate;
    kart.angle += turn * steerAuthority * (kart.vf < -5 ? -1 : 1) * dt;

    const surfaceTop = kart.surface === 'asphalt' ? KART.topSpeed
      : kart.surface === 'dirt' ? KART.dirtSpeed : KART.offroadSpeed;
    let top = surfaceTop * kart.speedCap;
    if (kart.boostT > 0) top = Math.max(top, KART.boostSpeed * (kart.surface === 'grass' ? 0.72 : 1));
    if (input.throttle) {
      const pull = KART.accel * (kart.boostT > 0 ? 1.5 : 1) * (kart.surface === 'grass' ? 0.62 : 1);
      kart.vf = kart.vf < top ? Math.min(top, kart.vf + pull * dt) : kart.vf + (top - kart.vf) * 1.8 * dt;
    } else if (input.brake) {
      kart.vf = Math.max(-KART.reverseSpeed, kart.vf - KART.brake * dt);
    } else {
      kart.vf *= Math.exp(-0.55 * dt);
      if (kart.vf > top) kart.vf += (top - kart.vf) * 1.8 * dt;
    }
    if (kart.surface === 'grass' && kart.vf > KART.offroadSpeed) {
      kart.vf += (KART.offroadSpeed - kart.vf) * 2.2 * dt;
    }
  }

  const grip = kart.drift.active ? KART.driftGrip : KART.grip;
  kart.vl *= Math.exp(-grip * dt);
  const nfx = Math.cos(kart.angle);
  const nfy = Math.sin(kart.angle);
  kart.vx = nfx * kart.vf - nfy * kart.vl;
  kart.vy = nfy * kart.vf + nfx * kart.vl;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += kart.vf * dt * 0.09;

  // Tire stacks are solid.
  for (const tire of state.tires) {
    const dx = kart.x - tire.x;
    const dy = kart.y - tire.y;
    const d = Math.hypot(dx, dy);
    const min = tire.r + KART.radius - 4;
    if (d > 0.01 && d < min) {
      kart.x = tire.x + (dx / d) * min;
      kart.y = tire.y + (dy / d) * min;
      kart.vx *= 0.45; kart.vy *= 0.45; kart.vf *= 0.45;
      if (kart.isPlayer && kart.bumpCooldown <= 0) {
        state.events.push({ type: 'bump', kartId: kart.id });
        kart.bumpCooldown = 0.4;
      }
    }
  }

  updateProgress(state, kart);
  kart.surface = surfaceAt(kart.x, kart.y, kart.centerDist);

  // The cove marshal fishes stranded karts out of the long grass and drops
  // them back on the road, facing the right way, after a short wait.
  if (kart.surface === 'grass' && kart.centerDist > 155 && !kart.finished) {
    kart.offroadT += dt;
    if (kart.offroadT > 2.8) {
      const spot = pointAt(state.track, kart.index, 0);
      kart.x = spot.x; kart.y = spot.y; kart.angle = spot.angle;
      kart.vx = spot.tx * 150; kart.vy = spot.ty * 150;
      kart.vf = 150; kart.vl = 0;
      kart.spinT = 0; kart.drift.active = false;
      kart.offroadT = 0;
      kart.surface = 'asphalt';
      state.events.push({ type: 'rescue', kartId: kart.id });
      burst(state, kart.x, kart.y, '#a5d8ff', 18, 200);
    }
  } else {
    kart.offroadT = 0;
  }

  // Boost pads.
  if (kart.padCooldown <= 0 && kart.spinT <= 0) {
    for (const pad of state.pads) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 40) {
        kart.boostT = Math.max(kart.boostT, 1.25);
        kart.boostKind = 'pad';
        kart.padCooldown = 1.2;
        state.events.push({ type: 'pad', kartId: kart.id });
        break;
      }
    }
  }

  // Item crates and the roulette that follows.
  if (kart.rouletteT > 0) {
    kart.rouletteT -= dt;
    if (kart.rouletteT <= 0) {
      kart.item = kart.pendingItem;
      kart.pendingItem = null;
      kart.ai.itemTimer = state.rng.range(1.2, 3.5);
      state.events.push({ type: 'itemReady', kartId: kart.id, kind: kart.item });
    }
  } else if (!kart.item && !kart.finished) {
    for (const box of state.boxes) {
      if (box.active && Math.hypot(kart.x - box.x, kart.y - box.y) < 32) {
        box.active = false;
        box.timer = 6;
        kart.pendingItem = rollItem(state.rng, kart.place, KART_COUNT);
        kart.rouletteT = 0.75;
        state.events.push({ type: 'pickup', kartId: kart.id });
        burst(state, box.x, box.y, '#ffe066', 10, 150);
        break;
      }
    }
  }

  // Soap slicks.
  for (const slick of state.slicks) {
    if (slick.owner === kart.id && slick.age < 1.6) continue;
    if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 27) {
      if (applyHit(state, kart, 'slick')) slick.life = Math.min(slick.life, 0.01);
    }
  }

  spawnKartParticles(state, kart, dt);
}

function updateProgress(state, kart) {
  const track = state.track;
  const n = track.samples.length;
  const near = nearestIndex(track, kart.x, kart.y, kart.index);
  let index = near.index;
  let dist = near.dist;
  let teleported = false;
  if (dist > 245) {
    // Far from where we expected the road: the kart may have rejoined from
    // the shortcut (or a very creative grass excursion). Accept a global
    // fix only when it lands on the road a sensible way ahead.
    const global = nearestIndexGlobal(track, kart.x, kart.y);
    let jump = global.index - kart.index;
    if (jump > n / 2) jump -= n;
    if (jump < -n / 2) jump += n;
    if (global.dist < 105 && jump > -40 && jump < n * 0.3) {
      index = global.index;
      dist = global.dist;
      teleported = true;
    }
  }
  let delta = index - kart.index;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  if (!teleported) {
    // At a hairpin apex the nearest sample can hop several places in one
    // step; progress may only move as fast as the kart actually travelled.
    const maxDelta = (Math.hypot(kart.vx, kart.vy) / 60 + 13) / state.stepLen + 1;
    const clamped = clamp(delta, -maxDelta, maxDelta);
    if (clamped !== delta) {
      index = wrapIndex(track, kart.index + Math.round(clamped));
      delta = clamped;
    }
  }
  const prevAccum = kart.accum;
  if (!kart.finished) kart.accum += delta * state.stepLen;
  kart.index = index;
  kart.centerDist = dist;
  const tangent = track.samples[index];
  kart.wrongWay = (kart.vx * tangent.tx + kart.vy * tangent.ty) < -55 && Math.hypot(kart.vx, kart.vy) > 90;

  const lapFloat = kart.accum / track.length;
  kart.lap = clamp(Math.floor(lapFloat) + 1, 1, TOTAL_LAPS);
  for (let k = 1; k <= TOTAL_LAPS; k++) {
    if (k === kart.nextGate && prevAccum < k * track.length && kart.accum >= k * track.length && !kart.finished) {
      kart.nextGate = k + 1;
      const lapTime = state.time - kart.lapStart;
      kart.lastLap = lapTime;
      kart.bestLap = Math.min(kart.bestLap, lapTime);
      kart.lapStart = state.time;
      if (k === TOTAL_LAPS) {
        kart.finished = true;
        kart.finishTime = state.time;
        state.finishOrder.push(kart.id);
        state.events.push({ type: 'finish', kartId: kart.id, place: state.finishOrder.length });
        if (kart.isPlayer) {
          state.playerFinishedAt = state.time;
          confetti(state, kart.x, kart.y, 130);
        }
      } else if (kart.isPlayer) {
        if (k === TOTAL_LAPS - 1) {
          setBanner(state, 'FINAL LAP!', 'One more time around Sunset Cove', 2.4);
          state.events.push({ type: 'finalLap', kartId: kart.id });
        } else {
          setBanner(state, 'LAP ' + (k + 1), '', 1.6);
          state.events.push({ type: 'lap', kartId: kart.id, lap: k + 1 });
        }
      }
    }
  }
}

function spawnKartParticles(state, kart, dt) {
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  if (kart.drift.active && kart.vf > 160) {
    for (const side of [-1, 1]) {
      state.particles.push({
        x: kart.x - fx * 13 - fy * side * 11,
        y: kart.y - fy * 13 + fx * side * 11,
        vx: -kart.vx * 0.12 + state.rng.range(-18, 18),
        vy: -kart.vy * 0.12 + state.rng.range(-18, 18),
        life: state.rng.range(0.4, 0.85), age: 0,
        size: state.rng.range(5, 11),
        color: kart.drift.charge >= 1.15 ? '#ffa94d' : kart.drift.charge >= 0.55 ? '#74c0fc' : '#e9ecef',
        kind: 'smoke', rot: 0,
      });
    }
    state.skidmarks.push({ x: kart.x - fx * 13, y: kart.y - fy * 13, angle: kart.angle, age: 0 });
  }
  if (kart.boostT > 0 && kart.vf > 200) {
    state.particles.push({
      x: kart.x - fx * 20, y: kart.y - fy * 20,
      vx: -fx * 190 + state.rng.range(-30, 30),
      vy: -fy * 190 + state.rng.range(-30, 30),
      life: 0.32, age: 0, size: state.rng.range(6, 12),
      color: state.rng.pick(['#ff922b', '#ffd43b', '#ff6b6b']),
      kind: 'flame', rot: kart.angle,
    });
  }
  if (kart.surface === 'grass' && Math.abs(kart.vf) > 90 && state.rng.chance(0.55)) {
    state.particles.push({
      x: kart.x - fx * 14, y: kart.y - fy * 14,
      vx: -kart.vx * 0.25 + state.rng.range(-40, 40),
      vy: -kart.vy * 0.25 + state.rng.range(-40, 40),
      life: 0.5, age: 0, size: state.rng.range(3, 7),
      color: '#69a84f', kind: 'spark', rot: 0,
    });
  }
  if (state.particles.length > 700) state.particles.splice(0, state.particles.length - 700);
  if (state.skidmarks.length > 1000) state.skidmarks.splice(0, state.skidmarks.length - 1000);
}

function stepRockets(state, dt) {
  for (const rocket of state.rockets) {
    rocket.age += dt;
    const target = state.karts[rocket.targetId];
    if (target && !target.finished) {
      const desired = Math.atan2(target.y - rocket.y, target.x - rocket.x);
      const diff = wrapAngle(desired - rocket.angle);
      rocket.angle += clamp(diff, -2.6 * dt, 2.6 * dt);
    }
    rocket.speed = Math.min(760, rocket.speed + 420 * dt);
    rocket.x += Math.cos(rocket.angle) * rocket.speed * dt;
    rocket.y += Math.sin(rocket.angle) * rocket.speed * dt;
    if (state.rng.chance(0.9)) {
      state.particles.push({
        x: rocket.x, y: rocket.y, vx: state.rng.range(-16, 16), vy: state.rng.range(-16, 16),
        life: 0.45, age: 0, size: state.rng.range(4, 8), color: '#ced4da', kind: 'smoke', rot: 0,
      });
    }
    for (const kart of state.karts) {
      if (kart.id === rocket.owner && rocket.age < 0.5) continue;
      if (Math.hypot(kart.x - rocket.x, kart.y - rocket.y) < 32) {
        applyHit(state, kart, 'rocket');
        burst(state, rocket.x, rocket.y, '#ff8787', 22, 280);
        state.events.push({ type: 'explosion', x: rocket.x, y: rocket.y });
        rocket.life = 0;
        break;
      }
    }
    if (rocket.age > rocket.life) {
      burst(state, rocket.x, rocket.y, '#adb5bd', 10, 140);
      rocket.life = 0;
    }
  }
  state.rockets = state.rockets.filter((r) => r.life > 0);
}

function collideKarts(state) {
  for (let i = 0; i < state.karts.length; i++) {
    for (let j = i + 1; j < state.karts.length; j++) {
      const a = state.karts[i];
      const b = state.karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = KART.radius * 2 - 3;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const impulse = -rel * 0.42;
          a.vx -= nx * impulse; a.vy -= ny * impulse;
          b.vx += nx * impulse; b.vy += ny * impulse;
          if ((a.isPlayer || b.isPlayer) && -rel > 90 && state.karts[0].bumpCooldown <= 0) {
            state.events.push({ type: 'bump', kartId: 0 });
            state.karts[0].bumpCooldown = 0.4;
          }
        }
      }
    }
  }
}

export function updatePlaces(state) {
  const sorted = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.accum - a.accum;
  });
  sorted.forEach((kart, i) => { kart.place = i + 1; });
  return sorted;
}

// One fixed step. playerInput drives kart 0 unless autopilot is set (used
// for screenshot staging and for cruising after the player finishes).
export function stepRace(state, playerInput, dt, autopilot = false) {
  if (state.banner) {
    state.banner.t += dt;
    if (state.banner.t > state.banner.life) state.banner = null;
  }
  if (state.phase === 'countdown') {
    state.countdownT -= dt;
    const shown = Math.ceil(state.countdownT - 0.6);
    if (shown !== state.countdownShown && shown >= 1 && shown <= 3) {
      state.countdownShown = shown;
      state.events.push({ type: 'countBeep', n: shown });
    }
    if (playerInput.throttle) state.karts[0].countdownThrottle += dt;
    if (state.countdownT <= 0.6) {
      state.phase = 'race';
      state.time = 0;
      for (const kart of state.karts) kart.lapStart = 0;
      const player = state.karts[0];
      if (playerInput.throttle && player.countdownThrottle < 0.55) {
        player.boostT = 0.85;
        player.boostKind = 'launch';
        setBanner(state, 'GO!', 'Perfect launch!', 1.4);
      } else if (player.countdownThrottle > 1.7) {
        player.spinT = 0.75;
        setBanner(state, 'GO!', 'Burnout! Ease off next time', 1.8);
      } else {
        setBanner(state, 'GO!', '', 1.2);
      }
      for (const kart of state.karts) {
        if (!kart.isPlayer && state.rng.chance(0.45)) kart.boostT = state.rng.range(0.3, 0.8);
      }
      state.events.push({ type: 'go' });
    }
    return;
  }

  state.time += dt;
  for (const kart of state.karts) {
    let input;
    if (kart.isPlayer && !autopilot && !kart.finished) {
      kart.speedCap = 1;
      input = playerInput;
      if (input.useItem) useItem(state, kart);
    } else {
      input = aiInput(state, kart, dt);
      if (!kart.isPlayer) aiUseItem(state, kart, dt);
      else if (kart.item && state.time > 2) useItem(state, kart);
    }
    stepKart(state, kart, input, dt);
  }
  collideKarts(state);
  stepRockets(state, dt);
  for (const box of state.boxes) {
    if (!box.active) {
      box.timer -= dt;
      if (box.timer <= 0) box.active = true;
    }
  }
  for (const slick of state.slicks) {
    slick.age += dt;
    slick.life -= dt;
  }
  state.slicks = state.slicks.filter((s) => s.life > 0);
  for (const p of state.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'confetti') {
      p.vy += 260 * dt;
      p.vx *= Math.exp(-0.8 * dt);
      p.rot += dt * 7;
    } else {
      p.vx *= Math.exp(-1.6 * dt);
      p.vy *= Math.exp(-1.6 * dt);
    }
  }
  state.particles = state.particles.filter((p) => p.age < p.life);
  for (const mark of state.skidmarks) mark.age += dt;
  state.skidmarks = state.skidmarks.filter((m) => m.age < 7);
  updatePlaces(state);
}
