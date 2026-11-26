// The sortie: one chain of missions, a ring at a time, with the score
// that follows the flying. The flight model reports raw events; this file
// decides what they mean for the mission.
import { MISSIONS, RINGS, RING_CATCH, SCORE } from './config.js';

export function createWorld() {
  return {
    missionIndex: 0,
    ringsDone: 0,
    ringTarget: 0,
    score: 0,
    elapsed: 0,
    finished: false,
    failed: false,
    failCause: '',
    message: '',
    messageUntil: 0,
    landedAt: null,
    rings: RINGS.map((r) => ({ ...r, done: false })),
  };
}

export function currentMission(world) {
  return MISSIONS[world.missionIndex] ?? MISSIONS[MISSIONS.length - 1];
}

export function nextRing(world) {
  return world.rings[world.ringTarget] ?? null;
}

function say(world, text, seconds = 3) {
  world.message = text;
  world.messageUntil = world.elapsed + seconds;
}

function advance(world) {
  world.missionIndex = Math.min(world.missionIndex + 1, MISSIONS.length - 1);
}

// Feed the flight model's events in, once a step.
export function applyFlightEvents(world, events, plane) {
  for (const event of events) {
    if (event.type === 'takeoff' && world.missionIndex === 0) {
      world.score += SCORE.takeoff;
      say(world, 'Airborne — fly the rings!', 3);
      advance(world);
    } else if (event.type === 'landed' || event.type === 'hard-landing') {
      const runway = event.runway;
      if (world.missionIndex === 2 && runway === 'palm') {
        world.score += SCORE.landing;
        plane.fuel = 100;
        say(world, 'Down safe on Palm Strip — refuelled, full tank', 4);
        advance(world);
      } else if (world.missionIndex === 4 && runway === 'home') {
        world.score += SCORE.landing;
        // Time and fuel left are the bonus for a clean, quick sortie.
        const timeBonus = Math.max(0, Math.round((420 - world.elapsed) * SCORE.timeBonusPerSecond));
        const fuelBonus = Math.round(plane.fuel * SCORE.fuelBonusPerUnit);
        const damageCost = Math.round(plane.damage * SCORE.damagePenaltyPerPoint);
        world.score += timeBonus + fuelBonus - damageCost;
        world.finished = true;
        say(world, `Mission complete — ${world.score} points`, 8);
      } else {
        // A landing that is not on the mission card: it still counts as down.
        world.landedAt = runway;
        say(world, `Landed at ${runway === 'home' ? 'Coral Field' : 'Palm Strip'} — take off again to continue`, 4);
      }
      if (event.type === 'hard-landing') {
        say(world, 'Rough landing — airframe damaged', 4);
      }
    } else if (event.type === 'crash') {
      world.failed = true;
      world.failCause = event.cause;
    }
  }
}

// Once a step: rings, mission progress, the clock.
export function stepWorld(world, plane, dt) {
  if (world.finished || world.failed) return;
  world.elapsed += dt;

  const mission = currentMission(world);
  if (mission.id === 'rings1' || mission.id === 'rings2') {
    const ring = nextRing(world);
    if (ring) {
      const dx = plane.x - ring.x;
      const dy = plane.y - ring.y;
      const dz = plane.z - ring.z;
      if (Math.hypot(dx, dy, dz) < RING_CATCH) {
        ring.done = true;
        world.ringsDone += 1;
        world.ringTarget += 1;
        world.score += SCORE.ring;
        say(world, `Ring ${world.ringsDone} of ${RINGS.length} — +${SCORE.ring}`, 2.5);
        if (world.ringTarget === 6) advance(world);
        if (world.ringTarget === RINGS.length) advance(world);
      }
    }
  }
}
