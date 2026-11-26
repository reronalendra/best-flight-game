// The HUD: the instrument strip, the mission card, the fuel and damage
// bars, the centre messages and the title / pause / end screens.
// All of it is plain DOM over the canvas, so it stays crisp at any size.
import { MISSIONS, RINGS } from './config.js';
import { currentMission } from './world.js';
import { drawAttitude } from './render.js';

const DEG = Math.PI / 180;
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function el(id) {
  return document.getElementById(id);
}

// Compass degrees for a heading: the flight model measures heading from
// +X (East) toward +Z (South), so compass 0 is North (-Z) and the reading
// is the heading plus 90 degrees. 0 rad -> 090 (East), 90 deg -> 180 (South).
function compassDeg(headingRad) {
  let deg = (headingRad / DEG + 90) % 360;
  if (deg < 0) deg += 360;
  return deg;
}

function compassHeading(headingRad) {
  // Rounded, then wrapped: a heading of 359.6 must read 000, never 360.
  return Math.round(compassDeg(headingRad)) % 360;
}

export function createHud() {
  const attitude = el('attitude');
  const actx = attitude.getContext('2d');
  const screens = {
    title: el('screen-title'),
    pause: el('screen-pause'),
    crash: el('screen-crash'),
    done: el('screen-done'),
  };
  // Cache every element once: update() runs every frame and must not pay
  // a getElementById for each of them on every call.
  const d = {
    hud: el('hud'),
    missionTitle: el('mission-title'),
    missionDetail: el('mission-detail'),
    ringsCount: el('rings-count'),
    score: el('score'),
    clock: el('clock'),
    fuelFill: el('fuel-fill'),
    fuelPct: el('fuel-pct'),
    damageFill: el('damage-fill'),
    dmgPct: el('dmg-pct'),
    alt: el('alt'),
    spd: el('spd'),
    hdg: el('hdg'),
    vs: el('vs'),
    thr: el('thr'),
    warning: el('warning'),
    message: el('message'),
    fps: el('fps'),
    crashCause: el('crash-cause'),
    crashScore: el('crash-score'),
    doneScore: el('done-score'),
    doneDetail: el('done-detail'),
  };
  // Compass ticks: nine persistent spans, one per 15-degree slot across
  // the +-60-degree window. Their text and position are updated in place
  // each frame — no innerHTML rebuild, so the strip scrolls smoothly as
  // the heading changes instead of jumping in 15-degree steps.
  const stripEl = el('compass-strip');
  const tickSpans = [];
  for (let i = 0; i < 9; i += 1) {
    const span = document.createElement('span');
    stripEl.appendChild(span);
    tickSpans.push(span);
  }

  function showScreen(name) {
    for (const key of Object.keys(screens)) {
      screens[key].classList.toggle('hidden', key !== name);
    }
    d.hud.classList.toggle('hidden', name === 'title' || name === 'done' || name === 'crash');
  }

  function update(plane, world, fps) {
    const mission = currentMission(world);
    d.missionTitle.textContent = `MISSION ${world.missionIndex + 1}/${MISSIONS.length} — ${mission.title}`;
    d.missionDetail.textContent = mission.detail;
    d.ringsCount.textContent = `RINGS ${world.ringsDone}/${RINGS.length}`;
    d.score.textContent = `SCORE ${world.score}`;
    const mins = Math.floor(world.elapsed / 60);
    const secs = Math.floor(world.elapsed % 60);
    d.clock.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    const fuel = Math.max(0, Math.min(100, plane.fuel));
    d.fuelFill.style.width = `${fuel}%`;
    d.fuelFill.classList.toggle('low', plane.fuel < 25);
    d.fuelPct.textContent = `${Math.round(fuel)}%`;
    const dmg = Math.max(0, Math.min(100, plane.damage));
    d.damageFill.style.width = `${dmg}%`;
    d.damageFill.classList.toggle('bad', plane.damage > 50);
    d.dmgPct.textContent = `${Math.round(dmg)}%`;

    // Instruments: knots, feet, degrees — the numbers a pilot actually reads.
    const knots = Math.round(plane.speed * 1.944);
    const feet = Math.round(plane.y * 3.281);
    d.alt.textContent = `${feet.toLocaleString('en-US')} ft`;
    d.spd.textContent = `${knots} kt`;
    d.hdg.textContent = `${String(compassHeading(plane.heading)).padStart(3, '0')}°`;
    const vs = plane.verticalSpeed * 196.85;
    d.vs.textContent = `${vs >= 0 ? '+' : ''}${Math.round(vs)} fpm`;
    d.thr.textContent = `${Math.round(plane.throttle * 100)}%`;

    const cDeg = compassDeg(plane.heading);
    for (let j = 0; j < tickSpans.length; j += 1) {
      const off = (j - 4) * 15;
      const tick = Math.round((cDeg + off) / 15) * 15;
      let delta = tick - cDeg;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      const span = tickSpans[j];
      if (Math.abs(delta) > 60) {
        span.style.display = 'none';
        continue;
      }
      span.style.display = '';
      const deg = ((tick % 360) + 360) % 360;
      span.textContent = deg % 45 === 0 ? POINTS[Math.round(deg / 45) % 8] : String(deg).padStart(3, '0');
      span.style.left = `${50 + delta * 0.55}%`;
    }

    drawAttitude(actx, attitude.width, attitude.height, plane.pitch, plane.roll);

    // Warnings, loud and brief. PULL UP reads height above the ground
    // below (AGL), not above sea level: over a 100 m hill the plane can
    // be at 80 ft MSL and still be about to hit the ridge.
    const warn = d.warning;
    let text = '';
    if (plane.stalled && !plane.onGround) text = 'STALL — NOSE DOWN, FULL THROTTLE';
    else if (plane.fuel < 15 && plane.fuel > 0) text = 'LOW FUEL';
    else if (plane.fuel <= 0) text = 'FUEL EMPTY — GLIDING';
    else if (!plane.onGround && plane.agl < 60 && plane.verticalSpeed < -4) text = 'PULL UP';
    warn.textContent = text;
    warn.classList.toggle('hidden', text === '');

    const msg = d.message;
    if (world.message && world.elapsed < world.messageUntil) {
      msg.textContent = world.message;
      msg.classList.remove('hidden');
    } else {
      msg.classList.add('hidden');
    }
    d.fps.textContent = fps ? `${fps} fps` : '';
  }

  function showCrash(cause, world) {
    d.crashCause.textContent = `You ${cause}.`;
    d.crashScore.textContent = `Score ${world.score} · Rings ${world.ringsDone}/${RINGS.length} · ${Math.floor(world.elapsed)}s flown`;
    showScreen('crash');
  }

  function showDone(world, plane) {
    d.doneScore.textContent = `${world.score} points`;
    d.doneDetail.textContent = `${RINGS.length} rings · 2 landings · ${Math.floor(world.elapsed)}s · ${Math.round(plane.fuel)} fuel left · ${Math.round(plane.damage)} damage`;
    showScreen('done');
  }

  return { update, showScreen, showCrash, showDone };
}
