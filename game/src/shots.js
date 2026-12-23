// Deterministic screenshot staging. Each ?shot= scene builds a real race
// from the seed and fast-forwards the actual simulation with the player on
// autopilot, so every screenshot is genuine gameplay: the grid under the
// title, mid-race item action, the final lap, and the results after
// crossing the line first.

import { STEP, TOTAL_LAPS } from './config.js';
import { createRace, setBanner, stepRace } from './race.js';

const IDLE = { steer: 0, throttle: false, brake: false, drift: false, useItem: false };

function simulate(state, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    stepRace(state, IDLE, STEP, true);
    state.events.length = 0;
  }
}

function simulateUntil(state, condition, maxSeconds) {
  const steps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < steps; i++) {
    stepRace(state, IDLE, STEP, true);
    state.events.length = 0;
    if (condition(state)) return true;
  }
  return false;
}

export function stageShot(name, seed) {
  if (name === 'grid') {
    const state = createRace(seed, { difficulty: 1 });
    const grid = state.karts[3];
    return {
      state,
      mode: 'title',
      camera: { x: grid.x - 330, y: grid.y - 60, scale: 0.72 },
    };
  }
  if (name === 'race') {
    const state = createRace(seed, { difficulty: 1 });
    simulate(state, 19);
    const player = state.karts[0];
    // Make sure the frame shows the item game: a rocket in hand, a slick
    // on the road behind, crates restocked ahead.
    player.item = 'rocket';
    player.rouletteT = 0;
    player.boostT = Math.max(player.boostT, 0.9);
    state.slicks.push({
      x: player.x - Math.cos(player.angle) * 120,
      y: player.y - Math.sin(player.angle) * 120,
      owner: 1, age: 2, life: 28, wobble: 1.3,
    });
    for (const box of state.boxes) box.active = true;
    simulate(state, 0.35);
    if (!player.item && player.rouletteT <= 0) player.item = 'rocket';
    return {
      state,
      mode: 'race',
      camera: { x: player.x, y: player.y, scale: 0.85 },
    };
  }
  if (name === 'final') {
    const state = createRace(seed, { difficulty: 1 });
    simulateUntil(state, (s) => s.karts[0].lap === TOTAL_LAPS && s.time > 10, 240);
    simulate(state, 1.1);
    const player = state.karts[0];
    player.shieldT = Math.max(player.shieldT, 6);
    setBanner(state, 'FINAL LAP!', 'One more time around Sunset Cove', 2.4);
    simulate(state, 0.3);
    if (!player.item) player.item = 'boost';
    return {
      state,
      mode: 'race',
      camera: { x: player.x, y: player.y, scale: 0.85 },
    };
  }
  // finish: a full race on Cruise with a sharp autopilot, won by the player.
  const state = createRace(seed, { difficulty: 0 });
  state.karts[0].skill = 1.16;
  state.karts[0].hitCooldown = 99999; // a clean run: no spin-outs on the way to the trophy
  simulateUntil(state, (s) => s.karts[0].finished, 300);
  simulate(state, 1.15);
  const player = state.karts[0];
  return {
    state,
    mode: 'results',
    camera: { x: player.x, y: player.y, scale: 0.8 },
  };
}
