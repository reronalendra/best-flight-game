// The flight model: an arcade envelope with real discipline in it.
// Throttle sets the speed the engine wants; pitch trades speed for height;
// bank turns the plane; too slow and the wing stops flying.
import { PLANE, RUNWAYS } from './config.js';

const DEG = Math.PI / 180;
const ROTATION_SPEED = 32;

export function createPlane(terrain, runway) {
  const heading = (runway.headingDeg * DEG);
  const along = -runway.length / 2 + 60;
  const x = runway.centre.x + Math.cos(heading) * along;
  const z = runway.centre.z + Math.sin(heading) * along;
  return {
    x,
    y: terrain.heightAt(x, z) + PLANE.gearHeight,
    z,
    heading,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: PLANE.fuelCapacity,
    damage: 0,
    onGround: true,
    airborne: false,
    landedRunway: null,
    crashed: false,
    crashCause: '',
    stalled: false,
    verticalSpeed: 0,
    // Height above the ground directly below (metres); the HUD's PULL UP
    // warning reads this, not the height above sea level.
    agl: PLANE.gearHeight,
  };
}

function angleDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function moveToward(value, target, rate, dt) {
  const diff = target - value;
  const step = rate * dt;
  if (Math.abs(diff) <= step) return target;
  return value + Math.sign(diff) * step;
}

// One fixed step. `input` is { pitch, roll } in -1..1 plus throttleDelta and
// brake. Returns events: takeoff, landed, hard-landing, crash.
export function stepFlight(plane, input, dt, terrain) {
  const events = [];
  if (plane.crashed) return events;

  // Throttle: the engine answers at once, the airspeed catches up.
  plane.throttle = Math.max(0, Math.min(1, plane.throttle + input.throttleDelta * 0.55 * dt));
  if (plane.fuel <= 0) plane.throttle = 0;

  const wantSpeed = plane.throttle * PLANE.maxSpeed;
  const stalled = plane.speed < PLANE.stallSpeed && !plane.onGround;
  plane.stalled = stalled;
  const authority = stalled ? Math.max(0.25, plane.speed / PLANE.stallSpeed) : 1;

  // Pitch and roll chase the pilot's ask; the wing levels itself when let go.
  const targetPitch = input.pitch * PLANE.maxPitchDeg * DEG;
  const targetRoll = input.roll * PLANE.maxRollDeg * DEG;
  plane.pitch = moveToward(plane.pitch, targetPitch, PLANE.pitchRateDeg * DEG * authority, dt);
  plane.roll = moveToward(plane.roll, targetRoll, PLANE.rollRateDeg * DEG * authority, dt);
  if (input.pitch === 0) plane.pitch = moveToward(plane.pitch, 0, PLANE.levelRateDeg * DEG * 0.5, dt);
  if (input.roll === 0) plane.roll = moveToward(plane.roll, 0, PLANE.levelRateDeg * DEG, dt);

  // Speed: engine pull, gravity exchange, drag, brake.
  let speed = plane.speed;
  speed += Math.max(-PLANE.accel, Math.min(PLANE.accel, wantSpeed - speed)) * dt * 1.6;
  speed += -Math.sin(plane.pitch) * PLANE.gravity * 0.55 * dt;
  if (input.brake) speed -= 26 * dt;
  if (plane.onGround) speed -= 3.5 * dt;
  plane.speed = Math.max(0, Math.min(PLANE.maxSpeed * 1.15, speed));

  // Banked turn: the turn rate follows the bank and the speed.
  const turnRate = (PLANE.gravity * Math.tan(plane.roll)) / Math.max(plane.speed, 22);
  plane.heading += turnRate * dt;
  if (plane.onGround) {
    plane.heading += plane.roll * 0.25 * dt * Math.min(1, plane.speed / 25);
  }

  // Vertical speed: lift from the wing, sink when stalled.
  const sink = stalled ? (1 - plane.speed / PLANE.stallSpeed) * PLANE.stallSink : 0;
  const vy = plane.speed * Math.sin(plane.pitch) - sink;
  plane.verticalSpeed = vy;

  const forwardX = Math.cos(plane.heading) * Math.cos(plane.pitch);
  const forwardZ = Math.sin(plane.heading) * Math.cos(plane.pitch);
  plane.x += forwardX * plane.speed * dt;
  plane.z += forwardZ * plane.speed * dt;
  if (!plane.onGround) plane.y += vy * dt;

  // Fuel burns with the throttle.
  if (plane.throttle > 0) {
    plane.fuel = Math.max(0, plane.fuel - PLANE.fuelDrain * (0.25 + plane.throttle * 0.75) * dt);
  }

  const groundH = terrain.heightAt(plane.x, plane.z);
  const floorY = groundH + PLANE.gearHeight;
  plane.agl = plane.y - groundH;

  if (plane.onGround) {
    plane.y = floorY;
    // Taxiing is not crash-proof: rolling into the sea ditches the plane,
    // and rough ground off the strip drags and damages the airframe.
    if (groundH < 0.5) {
      plane.crashed = true;
      plane.crashCause = 'ditched in the sea';
      events.push({ type: 'crash', cause: plane.crashCause });
      return events;
    }
    if (!terrain.runwayAt(plane.x, plane.z)) {
      // Rough ground only punishes a moving plane: a stopped one just sits.
      if (plane.speed > 0.5) {
        plane.speed = Math.max(0, plane.speed - 14 * dt);
        plane.damage = Math.min(100, plane.damage + 5 * dt);
        if (plane.damage >= 100) {
          plane.crashed = true;
          plane.crashCause = 'the rough ground broke the airframe';
          events.push({ type: 'crash', cause: plane.crashCause });
          return events;
        }
      }
    }
    if (plane.speed >= ROTATION_SPEED && plane.pitch > 0.05) {
      plane.onGround = false;
      plane.airborne = true;
      events.push({ type: 'takeoff' });
    }
    return events;
  }

  // Airborne and touching down. Over the sea the touch point is the water
  // surface, not the sea floor 6 m down: the plane must ditch at the water,
  // not sink under it first.
  const touchY = groundH < 0.5 ? 0.5 + PLANE.gearHeight : floorY;
  if (plane.y <= touchY && vy <= 0.2) {
    const spot = terrain.runwayAt(plane.x, plane.z);
    const aligned = spot
      ? Math.min(
          Math.abs(angleDiff(plane.heading, spot.runway.headingDeg * DEG)),
          Math.abs(angleDiff(plane.heading, spot.runway.headingDeg * DEG + Math.PI)),
        )
      : Infinity;
    const gentle = vy >= -PLANE.landingMaxSink && plane.speed <= PLANE.landingMaxSpeed;
    if (spot && Math.abs(spot.across) <= spot.runway.width / 2 + 4 && aligned <= PLANE.landingAlignDeg * DEG && gentle) {
      plane.onGround = true;
      plane.y = floorY;
      plane.pitch = 0;
      plane.roll = 0;
      plane.landedRunway = spot.runway.id;
      events.push({ type: 'landed', runway: spot.runway.id });
    } else if (spot && vy >= -12 && plane.speed <= PLANE.landingMaxSpeed + 15) {
      // A rough arrival: the plane stays down, but it costs airframe.
      plane.onGround = true;
      plane.y = floorY;
      plane.pitch = 0;
      plane.roll = 0;
      plane.damage = Math.min(100, plane.damage + 30);
      plane.landedRunway = spot.runway.id;
      events.push({ type: 'hard-landing', runway: spot.runway.id });
      if (plane.damage >= 100) {
        plane.crashed = true;
        plane.crashCause = 'the rough landing broke the airframe';
        events.push({ type: 'crash', cause: plane.crashCause });
      }
    } else {
      plane.crashed = true;
      plane.y = floorY;
      plane.crashCause = groundH < 0.5
        ? 'ditched in the sea'
        : (spot ? 'came down too hard on the runway' : 'hit the terrain');
      events.push({ type: 'crash', cause: plane.crashCause });
    }
  } else if (plane.y < groundH + 0.4) {
    // Clipped a ridge or a palm: no landing, just a crash.
    plane.crashed = true;
    plane.y = groundH + 0.4;
    plane.crashCause = groundH < 0.5 ? 'ditched in the sea' : 'clipped the terrain';
    events.push({ type: 'crash', cause: plane.crashCause });
  }
  return events;
}

export function forwardOf(plane) {
  return {
    x: Math.cos(plane.heading) * Math.cos(plane.pitch),
    y: Math.sin(plane.pitch),
    z: Math.sin(plane.heading) * Math.cos(plane.pitch),
  };
}

export { RUNWAYS };
