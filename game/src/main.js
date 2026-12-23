// Turbo Sprocket GP — boot, game modes, the fixed-timestep loop, camera
// work, and wiring between input, simulation, rendering and sound.
// Modes: title (grid behind the menu), race (countdown included), paused,
// results. ?shot=grid|race|final|finish stages a deterministic screenshot.

import { PLAYER_PAINTS, STEP, VIEW, ordinal } from './config.js';
import { seedFromText } from './random.js';
import { createRace, stepRace, updatePlaces } from './race.js';
import { drawWorld, paintStaticLayer } from './render.js';
import {
  drawBanner, drawCountdown, drawHud, drawPause, drawResults, drawTitle,
  pauseButtons, resultsButtons, titleButtons,
} from './hud.js';
import { createInput } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const baseSeed = params.has('seed') ? seedFromText(params.get('seed')) : 20261223;
const shotName = params.get('shot');

const input = createInput(canvas, VIEW);
const sound = new SoundBank();
const ui = { paintIndex: 0, difficulty: 1, hoverId: null, muted: false };

let mode = 'title';
let state = null;
let staticLayer = null;
let camera = { x: 0, y: 0, scale: 0.8 };
let shake = 0;
let raceNumber = 0;
let resultsAt = -1;
let announcedPlace = 0;

function newRace() {
  raceNumber += 1;
  state = createRace(baseSeed + raceNumber * 7919, {
    difficulty: ui.difficulty,
    paint: PLAYER_PAINTS[ui.paintIndex],
  });
  staticLayer = paintStaticLayer(state);
  const player = state.karts[0];
  camera = { x: player.x + 120, y: player.y, scale: 0.85 };
  resultsAt = -1;
  announcedPlace = 0;
}

function titleScene() {
  state = createRace(baseSeed, { difficulty: ui.difficulty, paint: PLAYER_PAINTS[ui.paintIndex] });
  staticLayer = paintStaticLayer(state);
  const grid = state.karts[3];
  camera = { x: grid.x - 330, y: grid.y - 60, scale: 0.72 };
}

function announce(message) {
  status.textContent = message;
}

function handleEvents() {
  for (const event of state.events) {
    const mine = event.kartId === 0;
    if (event.type === 'countBeep') sound.countBeep();
    else if (event.type === 'go') { sound.go(); announce('Go! The race is on.'); }
    else if (event.type === 'pickup' && mine) sound.pickup();
    else if (event.type === 'itemReady' && mine) sound.itemReady();
    else if (event.type === 'useItem' && mine) {
      if (event.kind === 'boost') sound.boost();
      else if (event.kind === 'rocket') sound.rocketLaunch();
      else if (event.kind === 'shield') sound.shieldBlock();
      else sound.click();
    } else if (event.type === 'driftBoost' && mine) sound.boost();
    else if (event.type === 'pad' && mine) sound.pad();
    else if (event.type === 'hit') {
      if (mine) { sound.hit(); shake = Math.max(shake, 9); announce('You spun out!'); }
    } else if (event.type === 'shieldBlock' && mine) sound.shieldBlock();
    else if (event.type === 'explosion') sound.explosion();
    else if (event.type === 'bump' && mine) { sound.bump(); shake = Math.max(shake, 5); }
    else if (event.type === 'rescue' && mine) { sound.rescue(); announce('The marshal put you back on the road.'); }
    else if (event.type === 'lap' && mine) { sound.lap(false); announce('Lap ' + event.lap + ' of 3.'); }
    else if (event.type === 'finalLap' && mine) { sound.lap(true); announce('Final lap!'); }
    else if (event.type === 'finish' && mine) {
      sound.fanfare(event.place === 1);
      announce('Finished ' + ordinal(event.place) + '!');
      resultsAt = state.time + 2.6;
    }
  }
  state.events.length = 0;
  const place = state.karts[0].place;
  if (mode === 'race' && state.phase === 'race' && place !== announcedPlace && state.time > 3) {
    announcedPlace = place;
    announce('You are ' + ordinal(place) + ' of 8, lap ' + state.karts[0].lap + ' of 3.');
  }
}

function buttonsForMode() {
  if (mode === 'title') return titleButtons(VIEW);
  if (mode === 'paused') return pauseButtons(VIEW);
  if (mode === 'results') return resultsButtons(VIEW);
  return [];
}

function activateButton(id) {
  sound.ensure();
  sound.click();
  if (id.startsWith('paint-')) {
    ui.paintIndex = Number(id.slice(6));
    titleScene();
  } else if (id.startsWith('diff-')) {
    ui.difficulty = Number(id.slice(5));
  } else if (id === 'start' || id === 'again' || id === 'restart') {
    newRace();
    mode = 'race';
    announce('Countdown. Hold W as the lights go green.');
  } else if (id === 'resume') {
    mode = 'race';
  } else if (id === 'title') {
    mode = 'title';
    titleScene();
  }
}

function updateCamera(dt, time) {
  const player = state.karts[0];
  let tx;
  let ty;
  let targetScale = 0.85;
  if (mode === 'title') {
    const grid = state.karts[3];
    tx = grid.x - 330 + Math.sin(time * 0.16) * 90;
    ty = grid.y - 60 + Math.cos(time * 0.13) * 40;
    targetScale = 0.72;
  } else {
    const look = 0.42;
    tx = player.x + player.vx * look;
    ty = player.y + player.vy * look;
    targetScale = player.boostT > 0 ? 0.79 : 0.85;
  }
  const ease = 1 - Math.exp(-(mode === 'title' ? 1.6 : 5.2) * dt);
  camera.x += (tx - camera.x) * ease;
  camera.y += (ty - camera.y) * ease;
  camera.scale += (targetScale - camera.scale) * (1 - Math.exp(-2.4 * dt));
  shake = Math.max(0, shake - dt * 26);
}

function render(time) {
  const view = { ...VIEW };
  const cam = { ...camera };
  if (shake > 0) {
    cam.x += (Math.sin(time * 91) * shake) / cam.scale;
    cam.y += (Math.cos(time * 83) * shake) / cam.scale;
  }
  drawWorld(ctx, state, staticLayer, cam, view, time);
  if (mode === 'title') {
    drawTitle(ctx, view, ui, time);
  } else if (mode === 'results') {
    drawResults(ctx, state, view, ui);
  } else {
    drawHud(ctx, state, view, time);
    drawCountdown(ctx, state, view);
    drawBanner(ctx, state, view);
    if (mode === 'paused') drawPause(ctx, view, ui);
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastNow) / 1000 || STEP);
  lastNow = now;
  const time = now / 1000;

  // Hover + click for menu buttons.
  const buttons = buttonsForMode();
  ui.hoverId = null;
  for (const btn of buttons) {
    const { x, y } = input.mouse;
    if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) ui.hoverId = btn.id;
  }
  canvas.style.cursor = ui.hoverId ? 'pointer' : 'default';
  if (input.mouse.clicked && ui.hoverId) activateButton(ui.hoverId);
  if (input.mouse.clicked || input.wasPressed('Enter')) sound.ensure();

  if (input.wasPressed('KeyM')) {
    ui.muted = !ui.muted;
    sound.setMuted(ui.muted);
    announce(ui.muted ? 'Sound off.' : 'Sound on.');
  }
  if (mode === 'title' && input.wasPressed('Enter')) activateButton('start');
  if (mode === 'results' && input.wasPressed('Enter')) activateButton('again');
  if ((mode === 'race' || mode === 'paused') && (input.wasPressed('KeyP') || input.wasPressed('Escape'))) {
    mode = mode === 'race' ? 'paused' : 'race';
    sound.click();
  }
  if (mode === 'paused' && input.wasPressed('KeyR')) activateButton('restart');

  if (mode === 'race' || mode === 'results') {
    accumulator += dt;
    let guard = 0;
    while (accumulator >= STEP && guard++ < 8) {
      const drive = input.driveInput();
      stepRace(state, drive, STEP, mode === 'results');
      accumulator -= STEP;
    }
    if (guard >= 8) accumulator = 0;
    handleEvents();
    if (mode === 'race' && resultsAt > 0 && state.time >= resultsAt) {
      mode = 'results';
      updatePlaces(state);
    }
  }
  const player = state.karts[0];
  sound.updateEngine(
    player.vf / 430,
    player.drift.active,
    mode === 'race' && state.phase === 'race',
  );
  updateCamera(dt, time);
  render(time);
  input.endFrame();
}

let lastNow = performance.now();
let accumulator = 0;

if (shotName) {
  // Screenshot mode: stage the scene, render one frame, stay still.
  const staged = stageShot(shotName, baseSeed);
  state = staged.state;
  mode = staged.mode;
  camera = staged.camera;
  staticLayer = paintStaticLayer(state);
  updatePlaces(state);
  render(12.5);
  announce('Turbo Sprocket GP screenshot scene: ' + shotName);
} else {
  titleScene();
  announce('Turbo Sprocket GP. Press Enter or click Start Race.');
  requestAnimationFrame(frame);
}
