// Emberwing: Island Run — boot and the one loop. Input is read every
// frame, the world advances in fixed 1/60 s steps, and the renderer paints
// what is there. The game moves between four screens: title, play, paused
// and over (crashed or mission complete).
//
// ?seed=N fixes the islands. ?shot=start|play|land|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { RUNWAYS } from './config.js';
import { createTerrain } from './terrain.js';
import { createPlane, stepFlight } from './flight.js';
import { createWorld, applyFlightEvents, stepWorld } from './world.js';
import { createScene } from './render.js';
import { createHud } from './hud.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
let seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const hud = createHud();
const input = createInput(canvas);
const audio = createAudio();

let terrain;
let world;
let plane;
let scene;
let screen = 'title';
let lastTime = performance.now();
let accumulator = 0;
let fpsEMA = 0;
let lastRingsDone = 0;

function buildFresh(freshSeed) {
  terrain = createTerrain(freshSeed);
  world = createWorld();
  plane = createPlane(terrain, RUNWAYS[0]);
  lastRingsDone = 0;
}

function showOnly(name) {
  // A press made on the old screen must not fire on the new one: a P
  // tapped on the title screen would otherwise pause the game the
  // instant it starts.
  input.clearPressed();
  screen = name;
  hud.showScreen(name);
}

function startFlying() {
  audio.start();
  showOnly('play');
}

function toggleMute() {
  const muted = audio.toggleMute();
  document.getElementById('mute-state').textContent = muted ? 'MUTED (M)' : 'SOUND ON (M)';
}

function restart() {
  // A fresh seed means a fresh world: rebuild the physics AND the scene
  // meshes (terrain, clouds) and re-snap the chase camera, or the eye
  // would keep seeing the old island layout over new physics.
  const freshSeed = Math.floor(Math.random() * 4294967296);
  seed = freshSeed;
  buildFresh(freshSeed);
  scene.rebuild(terrain, freshSeed);
  showOnly('title');
}

function update(dt) {
  if (input.consume(ACTION_MUTE)) toggleMute();
  if (screen === 'title') {
    if (input.consume(ACTION_CONFIRM)) startFlying();
    return;
  }
  // The pause branch used to live here, but update() is never called while
  // paused (see frame()): pause-screen input is handled in frame() itself.
  if (screen === 'crash' || screen === 'done') {
    if (input.consume(ACTION_RESTART) || input.consume(ACTION_CONFIRM)) restart();
    return;
  }
  // Playing.
  if (input.consume(ACTION_PAUSE)) {
    showOnly('pause');
    audio.silence();
    return;
  }
  const steer = input.steer();
  const flightInput = {
    pitch: steer.pitch,
    roll: steer.roll,
    throttleDelta: input.throttleDelta(),
    brake: input.brake(),
  };
  const events = stepFlight(plane, flightInput, dt, terrain);
  applyFlightEvents(world, events, plane);
  stepWorld(world, plane, dt);
  if (world.ringsDone > lastRingsDone) {
    lastRingsDone = world.ringsDone;
    audio.ring();
  }
  for (const event of events) {
    if (event.type === 'landed' || event.type === 'hard-landing') audio.thud();
    if (event.type === 'crash') audio.crash();
  }
  audio.update(plane);
  if (world.failed) {
    hud.showCrash(world.failCause, world);
    audio.silence();
    input.clearPressed();
    screen = 'crash';
  } else if (world.finished) {
    hud.showDone(world, plane);
    audio.silence();
    input.clearPressed();
    screen = 'done';
  }
}

function frame(now) {
  const frameDt = Math.min((now - lastTime) / 1000, MAX_FRAME);
  lastTime = now;
  fpsEMA = fpsEMA === 0 ? 1 / Math.max(frameDt, 0.001) : fpsEMA * 0.95 + (1 / Math.max(frameDt, 0.001)) * 0.05;
  if (screen !== 'pause') {
    accumulator += frameDt;
    while (accumulator >= STEP) {
      update(STEP);
      accumulator -= STEP;
    }
  } else {
    // Paused: update() does not run, so the pause screen's own input
    // (resume, restart, mute) is consumed here — R and M were dead here
    // in v1 because only P/Enter were handled.
    if (input.consume(ACTION_RESTART)) restart();
    else if (input.consume(ACTION_MUTE)) toggleMute();
    else if (input.consume(ACTION_PAUSE) || input.consume(ACTION_CONFIRM)) showOnly('play');
  }
  if (screen !== 'title') hud.update(plane, world, Math.round(fpsEMA));
  scene.update(plane, world, frameDt);
  scene.render();
  requestAnimationFrame(frame);
}

// Clicking the title screen also starts the flight.
document.getElementById('screen-title').addEventListener('click', () => {
  if (screen === 'title') startFlying();
});
// Clicking the other screens does what their text promises.
document.getElementById('screen-pause').addEventListener('click', () => {
  if (screen === 'pause') showOnly('play');
});
document.getElementById('screen-crash').addEventListener('click', () => {
  if (screen === 'crash') restart();
});
document.getElementById('screen-done').addEventListener('click', () => {
  if (screen === 'done') restart();
});

if (shot) {
  const staged = stageShot(shot, seed);
  terrain = staged.terrain;
  world = staged.world;
  plane = staged.plane;
  scene = createScene(canvas, terrain, seed);
  scene.update(plane, world, 0);
  scene.render();
  if (shot === 'end') {
    hud.showDone(world, plane);
    // The done screen's dark veil would dim the closing frame: lift it so
    // the sunset and the plane stay bright behind the card.
    document.getElementById('screen-done').style.background = 'transparent';
    // And the card itself goes to the TOP of the frame: the plane sits on
    // the runway low in the shot, so a bottom card covers its body even
    // after the flex-end move (the v2 first attempt). Top card, plane
    // below it, sunset behind both.
    document.getElementById('screen-done').style.alignItems = 'flex-start';
    document.getElementById('screen-done').style.paddingTop = '6%';
    screen = 'done';
  } else {
    // Staged flight frames show the HUD, never the title card.
    document.getElementById('screen-title').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    hud.update(plane, world, 0);
    screen = 'play';
  }
  scene.update(plane, world, 0);
  scene.render();
  window.__shotReady = true;
} else {
  buildFresh(seed);
  scene = createScene(canvas, terrain, seed);
  showOnly('title');
  requestAnimationFrame(frame);
}

// Introspection for the play-test driver.
window.__game = {
  get plane() {
    return plane;
  },
  get world() {
    return world;
  },
  get screen() {
    return screen;
  },
  get seed() {
    return seed;
  },
};
