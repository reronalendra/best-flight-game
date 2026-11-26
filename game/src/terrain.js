// The island chain: a seeded heightfield with two flattened runway pads,
// a lagoon between the islands, and the sea around everything.
import * as THREE from 'three';
import { WORLD, RUNWAYS, PALETTE } from './config.js';
import { createNoise } from './random.js';

const ISLANDS = [
  // South-west of Coral Field, well clear of the runway and of the
  // climb-out to ring 1: the direct line from the runway to the first ring
  // must fly over sea, not over this hill's shoulder. (v1 had it at
  // (-900, 800, r850), overlapping the runway's south end and putting a
  // 110 m wall just past the threshold.)
  { x: -1800, z: 1300, radius: 750, height: 140 },
  // East of Palm Strip, clear of the ring run and of Palm's departure
  // corridor: the direct line from ring 6 to Palm and from Palm to ring 7
  // must fly over sea, not through a hillside.
  { x: 1700, z: -900, radius: 700, height: 100 },
  { x: 400, z: 1300, radius: 420, height: 80 },
  { x: -1500, z: -1200, radius: 500, height: 100 },
];

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export function createTerrain(seed) {
  const noise = createNoise(seed);
  const half = WORLD.size / 2;

  function islandHeight(x, z) {
    let h = 0;
    for (const island of ISLANDS) {
      const dx = (x - island.x) / island.radius;
      const dz = (z - island.z) / island.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 >= 1) continue;
      const fall = Math.cos(d2 * Math.PI * 0.5);
      h += island.height * fall * fall;
    }
    return h;
  }

  // Flatten the ground under each runway pad so a landing reads as a landing.
  // Fully flat across the strip plus a margin, feathering out beyond it.
  function flatten(x, z, h) {
    let out = h;
    for (const runway of RUNWAYS) {
      const dx = x - runway.centre.x;
      const dz = z - runway.centre.z;
      const heading = (runway.headingDeg * Math.PI) / 180;
      const along = Math.abs(dx * Math.cos(heading) + dz * Math.sin(heading));
      const across = Math.abs(-dx * Math.sin(heading) + dz * Math.cos(heading));
      const innerAlong = runway.length / 2 + 30;
      const innerAcross = runway.width / 2 + 30;
      const edge = Math.max(along / innerAlong, across / innerAcross);
      if (edge >= 1.6) continue;
      const blend = clamp01((edge - 1) / 0.6);
      out = runway.elevation + (out - runway.elevation) * blend;
    }
    return out;
  }

  function heightAt(x, z) {
    if (Math.abs(x) > half || Math.abs(z) > half) return -8;
    const base = islandHeight(x, z);
    const rough = base > 2 ? (noise.fbm(x * 0.004 + 3, z * 0.004 + 9) - 0.5) * 26 : 0;
    const h = flatten(x, z, base + rough);
    // Sea floor sits below the sea surface (y=0): without this the terrain
    // mesh and the sea mesh are coplanar at y=0 and Z-fight across the lagoon.
    return h <= 0.01 ? -6 : h;
  }

  function colourAt(x, z, h, slope) {
    const c = new THREE.Color();
    if (h < 3.5) c.setHex(PALETTE.sand);
    else if (h < 70) c.setHex(PALETTE.grass);
    else if (h < 120) c.setHex(PALETTE.grassDry);
    else c.setHex(PALETTE.rock);
    if (slope > 0.45) c.setHex(PALETTE.rock);
    // A little seeded variation so the ground does not read as flat paint.
    const v = (noise.noise(x * 0.05, z * 0.05) - 0.5) * 0.12;
    c.offsetHSL(0, 0, v);
    return c;
  }

  function buildMesh() {
    const seg = WORLD.terrainSegments;
    const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colours = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = heightAt(x, z);
      pos.setY(i, h);
      const hx = heightAt(x + 12, z) - heightAt(x - 12, z);
      const hz = heightAt(x, z + 12) - heightAt(x, z - 12);
      const slope = Math.hypot(hx, hz) / 24;
      const c = colourAt(x, z, h, slope);
      colours[i * 3] = c.r;
      colours[i * 3 + 1] = c.g;
      colours[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'terrain';
    return mesh;
  }

  function runwayAt(x, z) {
    for (const runway of RUNWAYS) {
      const dx = x - runway.centre.x;
      const dz = z - runway.centre.z;
      const heading = (runway.headingDeg * Math.PI) / 180;
      const along = dx * Math.cos(heading) + dz * Math.sin(heading);
      const across = -dx * Math.sin(heading) + dz * Math.cos(heading);
      if (Math.abs(along) <= runway.length / 2 && Math.abs(across) <= runway.width / 2) {
        return { runway, along, across };
      }
    }
    return null;
  }

  return { heightAt, buildMesh, runwayAt, islands: ISLANDS };
}
