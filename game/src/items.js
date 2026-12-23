// Item crates and what comes out of them: a turbo can, a soap slick, a
// bubble shield and a homing rocket. The roll is weighted by race position,
// so the leader mostly defends and the back of the field gets comebacks.

export function rollItem(rng, place, kartCount) {
  const t = kartCount <= 1 ? 0 : (place - 1) / (kartCount - 1); // 0 leading, 1 last
  const weights = [
    ['slick', 3.2 - 1.6 * t],
    ['shield', 2.6 - 0.8 * t],
    ['boost', 1.6 + 2.6 * t],
    ['rocket', 0.5 + 3.4 * t],
  ];
  let total = 0;
  for (const [, w] of weights) total += w;
  let roll = rng.next() * total;
  for (const [kind, w] of weights) {
    roll -= w;
    if (roll <= 0) return kind;
  }
  return 'boost';
}

// Fire the held item. Effects land on the race state; sounds and banners
// are left to the caller through state.events.
export function useItem(state, kart) {
  const kind = kart.item;
  if (!kind || kart.spinT > 0) return false;
  kart.item = null;
  const fx = Math.cos(kart.angle);
  const fy = Math.sin(kart.angle);
  if (kind === 'boost') {
    kart.boostT = Math.max(kart.boostT, 1.7);
    kart.boostKind = 'item';
  } else if (kind === 'shield') {
    kart.shieldT = 9;
  } else if (kind === 'slick') {
    state.slicks.push({
      x: kart.x - fx * 34,
      y: kart.y - fy * 34,
      owner: kart.id,
      age: 0,
      life: 28,
      wobble: state.rng.range(0, Math.PI * 2),
    });
  } else if (kind === 'rocket') {
    // Target the kart directly ahead in the standings, if there is one.
    let target = null;
    for (const other of state.karts) {
      if (other.id === kart.id || other.finished) continue;
      if (other.accum > kart.accum && (!target || other.accum < target.accum)) target = other;
    }
    state.rockets.push({
      x: kart.x + fx * 30,
      y: kart.y + fy * 30,
      angle: kart.angle,
      speed: Math.max(520, kart.vf + 260),
      owner: kart.id,
      targetId: target ? target.id : -1,
      age: 0,
      life: 7,
    });
  }
  state.events.push({ type: 'useItem', kind, kartId: kart.id });
  return true;
}

// A hit spins a kart exactly once; a bubble shield eats the hit instead.
export function applyHit(state, kart, cause) {
  if (kart.finished || kart.spinT > 0 || kart.hitCooldown > 0) return false;
  if (kart.shieldT > 0) {
    kart.shieldT = 0;
    kart.hitCooldown = 1.2;
    state.events.push({ type: 'shieldBlock', kartId: kart.id, cause });
    burst(state, kart.x, kart.y, '#63e6be', 16, 190);
    return true;
  }
  kart.spinT = 1.15;
  kart.boostT = 0;
  kart.drift.active = false;
  kart.drift.charge = 0;
  kart.hitCooldown = 1.6;
  state.events.push({ type: 'hit', kartId: kart.id, cause });
  burst(state, kart.x, kart.y, '#ffd43b', 18, 230);
  return true;
}

export function burst(state, x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = state.rng.range(0, Math.PI * 2);
    const v = state.rng.range(speed * 0.25, speed);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: state.rng.range(0.35, 0.8),
      age: 0,
      size: state.rng.range(2.5, 6),
      color,
      kind: 'spark',
      rot: state.rng.range(0, Math.PI * 2),
    });
  }
}

export function confetti(state, x, y, count) {
  const colors = ['#e63b2e', '#ffd23f', '#37b24d', '#2e7de6', '#e64980', '#12b5a5'];
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: x + state.rng.range(-160, 160),
      y: y + state.rng.range(-40, 40),
      vx: state.rng.range(-70, 70),
      vy: state.rng.range(-230, -60),
      life: state.rng.range(1.6, 3.2),
      age: 0,
      size: state.rng.range(4, 8),
      color: state.rng.pick(colors),
      kind: 'confetti',
      rot: state.rng.range(0, Math.PI * 2),
    });
  }
}
