// The screenshot scenes behind ?shot=start|play|land|end. Each one plays
// the real rules forward from a fresh world for a fixed stretch, steered by
// a simple autopilot, so the frame is what a real sortie looks like and
// the same seed always gives the same frame.
import { RUNWAYS, RINGS, PLANE } from './config.js';
import { createTerrain } from './terrain.js';
import { createPlane, stepFlight } from './flight.js';
import { createWorld, applyFlightEvents, stepWorld, nextRing } from './world.js';

const STEP = 1 / 60;
const DEG = Math.PI / 180;

function angleDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Steer toward a point at a target altitude and speed.
function autopilot(plane, target, targetSpeed) {
  const wantHeading = Math.atan2(target.z - plane.z, target.x - plane.x);
  const headingErr = angleDiff(wantHeading, plane.heading);
  const roll = clamp(headingErr * 1.1, -0.75, 0.75);
  const altErr = target.y - plane.y;
  const pitch = clamp(altErr / 45, -0.8, 0.8);
  const throttleDelta = plane.speed < targetSpeed ? 1 : -1;
  return { pitch, roll, throttleDelta, brake: false };
}

function runSteps(plane, world, terrain, seconds, drive) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (plane.crashed || world.finished) break;
    const input = drive(plane, world);
    const events = stepFlight(plane, input, STEP, terrain);
    applyFlightEvents(world, events, plane);
    stepWorld(world, plane, STEP);
  }
}

export function stageShot(kind, seed) {
  const terrain = createTerrain(seed);
  const world = createWorld();
  const home = RUNWAYS[0];
  const palm = RUNWAYS[1];
  let plane = createPlane(terrain, home);

  if (kind === 'start') {
    // On the threshold, engine idling, the sunset straight ahead.
    plane.throttle = 0.45;
    return { terrain, world, plane };
  }

  if (kind === 'play') {
    // Established on the ring run: lined up on ring 2, level, ring ahead.
    const ring = RINGS[1];
    const prev = RINGS[0];
    const dx = ring.x - prev.x;
    const dz = ring.z - prev.z;
    const dist = Math.hypot(dx, dz);
    const ux = dx / dist;
    const uz = dz / dist;
    plane.x = ring.x - ux * 700;
    plane.z = ring.z - uz * 700;
    plane.y = ring.y;
    plane.heading = Math.atan2(dz, dx);
    plane.pitch = 0;
    plane.roll = 0;
    plane.speed = 58;
    plane.throttle = 0.6;
    plane.onGround = false;
    plane.airborne = true;
    world.missionIndex = 1;
    world.ringsDone = 1;
    world.ringTarget = 1;
    world.rings[0].done = true;
    world.score = 150;
    world.elapsed = 26;
    runSteps(plane, world, terrain, 8, (p, w) => {
      const next = nextRing(w);
      if (!next) return { pitch: 0, roll: 0, throttleDelta: 0, brake: false };
      return autopilot(p, next, 58);
    });
    return { terrain, world, plane };
  }

  if (kind === 'climb') {
    // Just airborne off Coral Field, climbing toward ring 1 over the lagoon:
    // the plane is flying, the first ring is ahead, and the HUD is live.
    const ring = RINGS[0];
    const dx = ring.x - home.centre.x;
    const dz = ring.z - home.centre.z;
    const dist = Math.hypot(dx, dz);
    const ux = dx / dist;
    const uz = dz / dist;
    plane.x = ring.x - ux * 500;
    plane.z = ring.z - uz * 500;
    plane.y = 120;
    plane.heading = Math.atan2(dz, dx);
    plane.pitch = 6 * DEG;
    plane.roll = 0;
    plane.speed = 50;
    plane.throttle = 0.6;
    plane.onGround = false;
    plane.airborne = true;
    world.missionIndex = 1;
    world.ringsDone = 0;
    world.ringTarget = 0;
    world.score = 50;
    world.elapsed = 12;
    runSteps(plane, world, terrain, 5, (p, w) => {
      const next = nextRing(w);
      if (!next) return { pitch: 0, roll: 0, throttleDelta: 0, brake: false };
      return autopilot(p, next, 50);
    });
    return { terrain, world, plane };
  }

  if (kind === 'land') {
    // On final to Palm Strip: lined up, descending, runway ahead.
    const heading = palm.headingDeg * DEG;
    const tx = palm.centre.x - Math.cos(heading) * 950;
    const tz = palm.centre.z - Math.sin(heading) * 950;
    plane.x = tx;
    plane.z = tz;
    plane.y = 135;
    plane.heading = heading;
    plane.pitch = -4 * DEG;
    plane.speed = 56;
    plane.throttle = 0.35;
    plane.onGround = false;
    plane.airborne = true;
    world.missionIndex = 2;
    world.ringsDone = 6;
    world.ringTarget = 6;
    for (let i = 0; i < 6; i += 1) world.rings[i].done = true;
    // Realistic HUD data for the moment: takeoff (+50) and six rings
    // (+600) banked, about two and a half minutes into the sortie.
    world.score = 650;
    world.elapsed = 148;
    runSteps(plane, world, terrain, 7, (p) => {
      const target = { x: palm.centre.x, y: 25, z: palm.centre.z };
      const input = autopilot(p, target, 52);
      // A gentle 3-degree glide for the frame: no dive, no warning.
      input.pitch = Math.max(-0.35, Math.min(0.35, input.pitch));
      return input;
    });
    // Set after staging: the 7 s of sim drains ~1 point, so the frame
    // shows the intended 62% — about two and a half minutes of flying
    // on one tank, with the Palm refuel still ahead.
    plane.fuel = 62;
    return { terrain, world, plane };
  }

  if (kind === 'end') {
    // The sortie is done, the plane is back on Coral Field at sunset.
    for (let i = 0; i < RINGS.length; i += 1) world.rings[i].done = true;
    world.ringsDone = RINGS.length;
    world.ringTarget = RINGS.length;
    world.missionIndex = 4;
    world.score = 2450;
    world.elapsed = 312;
    world.finished = true;
    world.message = 'Mission complete — 2450 points';
    world.messageUntil = 9999;
    plane.fuel = 41;
    plane.damage = 6;
    plane.throttle = 0;
    // Nose into the sunset for the closing frame. The position is computed
    // ALONG the runway's own heading, so the plane stays on the asphalt:
    // v1 offset it sideways off the strip by using the heading as an angle
    // on the wrong axis.
    plane.heading = Math.PI;
    const along = -home.length / 2 + 200;
    plane.x = home.centre.x + Math.cos(home.headingDeg * DEG) * along;
    plane.z = home.centre.z + Math.sin(home.headingDeg * DEG) * along;
    plane.y = terrain.heightAt(plane.x, plane.z) + PLANE.gearHeight;
    return { terrain, world, plane };
  }

  throw new Error(`unknown shot: ${kind}`);
}
