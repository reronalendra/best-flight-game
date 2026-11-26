// Everything the eye sees: the sky dome, the sea, the clouds, the terrain,
// the runways, the rings and the Kestrel-9, plus the chase camera that
// follows it and the attitude indicator the HUD paints.
import * as THREE from 'three';
import { WORLD, RINGS, RING_RADIUS, RUNWAYS, PALETTE } from './config.js';
import { buildAircraft } from './aircraft.js';
import { forwardOf } from './flight.js';
import { createRandom } from './random.js';

const DEG = Math.PI / 180;

function skyDome() {
  const geo = new THREE.SphereGeometry(6500, 24, 14);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(PALETTE.skyTop) },
      mid: { value: new THREE.Color(PALETTE.skyHorizon) },
      bot: { value: new THREE.Color(PALETTE.skyLow) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 bot;',
      'void main(){ float h = normalize(vP).y;',
      ' vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.45, h)) : mix(mid, bot, smoothstep(0.0, 0.3, -h));',
      ' gl_FragColor = vec4(c, 1.0);',
      ' #include <tonemapping_fragment>',
      ' #include <colorspace_fragment>',
      ' }',
    ].join('\n'),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sky';
  return mesh;
}

function sunDisc() {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.CircleGeometry(190, 24),
    new THREE.MeshBasicMaterial({ color: PALETTE.sun, fog: false }),
  );
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(320, 24),
    new THREE.MeshBasicMaterial({ color: 0xff9a5c, transparent: true, opacity: 0.35, fog: false }),
  );
  glow.position.z = -5;
  group.add(glow, core);
  // Low in the west, so the home runway points into the sunset.
  group.position.set(-4200, 620, 1800);
  group.lookAt(0, 200, 0);
  group.name = 'sun';
  return group;
}

function seaMesh() {
  const geo = new THREE.CircleGeometry(6400, 48);
  const mat = new THREE.MeshLambertMaterial({ color: PALETTE.sea, transparent: true, opacity: 0.94 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  mesh.name = 'sea';
  return mesh;
}

function cloudGroup(seed) {
  const rand = createRandom(seed + 77);
  const group = new THREE.Group();
  group.name = 'clouds';
  const mat = new THREE.MeshBasicMaterial({ color: 0xffe8d0, transparent: true, opacity: 0.92 });
  // One material shared by every puff: remember it so rebuild() can
  // dispose it along with the geometries instead of leaking one per restart.
  group.userData.material = mat;
  for (let i = 0; i < 16; i += 1) {
    const cluster = new THREE.Group();
    const puffs = 3 + Math.floor(rand.next() * 3);
    for (let j = 0; j < puffs; j += 1) {
      const r = 28 + rand.next() * 46;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
      puff.position.set((rand.next() - 0.5) * 160, (rand.next() - 0.5) * 14, (rand.next() - 0.5) * 70);
      puff.scale.y = 0.42;
      cluster.add(puff);
    }
    cluster.position.set(
      (rand.next() - 0.5) * WORLD.size * 1.7,
      300 + rand.next() * 160,
      (rand.next() - 0.5) * WORLD.size * 1.7,
    );
    group.add(cluster);
  }
  return group;
}

function buildRunways(scene) {
  const stripMat = new THREE.MeshLambertMaterial({ color: PALETTE.runway });
  const markMat = new THREE.MeshBasicMaterial({ color: PALETTE.runwayMark });
  for (const runway of RUNWAYS) {
    const heading = runway.headingDeg * DEG;
    const dirX = Math.cos(heading);
    const dirZ = Math.sin(heading);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(runway.length, 0.5, runway.width), stripMat);
    strip.position.set(runway.centre.x, runway.elevation + 0.1, runway.centre.z);
    strip.rotation.y = -heading;
    strip.name = `runway-${runway.id}`;
    scene.add(strip);
    for (let d = -runway.length / 2 + 40; d < runway.length / 2 - 30; d += 60) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(24, 0.2, 2.2), markMat);
      dash.position.set(runway.centre.x + dirX * d, runway.elevation + 0.45, runway.centre.z + dirZ * d);
      dash.rotation.y = -heading;
      scene.add(dash);
    }
    for (const end of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.2, runway.width - 6), markMat);
      const d = end * (runway.length / 2 - 12);
      bar.position.set(runway.centre.x + dirX * d, runway.elevation + 0.45, runway.centre.z + dirZ * d);
      bar.rotation.y = -heading;
      scene.add(bar);
    }
  }
}

function buildRings(scene) {
  const ringGroup = new THREE.Group();
  ringGroup.name = 'rings';
  const ringMeshes = [];
  for (let i = 0; i < RINGS.length; i += 1) {
    const ring = RINGS[i];
    const mat = new THREE.MeshBasicMaterial({ color: PALETTE.ring, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 1.4, 10, 32), mat);
    mesh.position.set(ring.x, ring.y, ring.z);
    mesh.name = `ring-${i + 1}`;
    ringGroup.add(mesh);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, 260, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: PALETTE.ring, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    );
    beam.position.set(ring.x, ring.y + 120, ring.z);
    beam.name = `beam-${i + 1}`;
    beam.visible = false;
    ringGroup.add(beam);
    ringMeshes.push({ mesh, beam, mat });
  }
  scene.add(ringGroup);
  return ringMeshes;
}

export function createScene(canvas, terrain, seed) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xe8a06a, 900, 5200);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 14000);
  camera.position.set(-950, 40, 260);

  const sun = new THREE.DirectionalLight(0xffd9a8, 2.4);
  sun.position.set(-4200, 900, 1800);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0x8fb0e0, 0x5a4a38, 1.35));

  scene.add(skyDome());
  scene.add(sunDisc());
  scene.add(seaMesh());
  scene.add(cloudGroup(seed));
  scene.add(terrain.buildMesh());
  buildRunways(scene);
  const ringMeshes = buildRings(scene);

  const aircraft = buildAircraft();
  aircraft.group.rotation.order = 'YXZ';
  scene.add(aircraft.group);

  const camState = { x: -950, y: 40, z: 260 };
  let camSnapped = false;

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  function update(plane, world, dt) {
    // Aircraft pose: local +Z is the nose. Positive roll banks right
    // (right wing down), which in local space is a positive rotation
    // about the nose axis: +Z rotation lifts the +X (port) wing.
    aircraft.group.position.set(plane.x, plane.y, plane.z);
    aircraft.group.rotation.y = Math.PI / 2 - plane.heading;
    aircraft.group.rotation.x = -plane.pitch;
    aircraft.group.rotation.z = plane.roll;
    // The propeller spins with the engine; it idles slow on the ground.
    const spin = (plane.throttle * 42 + (plane.onGround ? 4 : 10)) * dt;
    aircraft.prop.rotation.z += spin;

    // Rings: the next one pulses and shows its beam; done ones go green.
    for (let i = 0; i < ringMeshes.length; i += 1) {
      const entry = ringMeshes[i];
      const done = world.rings[i].done;
      const isNext = i === world.ringTarget && !world.finished;
      entry.mat.color.setHex(done ? PALETTE.ringDone : PALETTE.ring);
      entry.mat.opacity = done ? 0.45 : isNext ? 0.7 + 0.3 * Math.sin(performance.now() * 0.006) : 0.9;
      entry.beam.visible = isNext;
      entry.mesh.lookAt(camera.position);
    }

    // Chase camera: behind and above, eased so it never snaps.
    const fwd = forwardOf(plane);
    const tx = plane.x - fwd.x * 13;
    const ty = plane.y - fwd.y * 13 + 4.6;
    const tz = plane.z - fwd.z * 13;
    const k = camSnapped ? 1 - Math.pow(0.002, dt) : 1;
    camSnapped = true;
    camState.x += (tx - camState.x) * k;
    camState.y += (ty - camState.y) * k;
    camState.z += (tz - camState.z) * k;
    camera.position.set(camState.x, camState.y, camState.z);
    camera.up.set(0, 1, 0);
    camera.lookAt(plane.x + fwd.x * 30, plane.y + fwd.y * 30 + 1, plane.z + fwd.z * 30);
  }

  function render() {
    renderer.render(scene, camera);
  }

  // Rebuild the seeded visuals (terrain mesh and clouds) after a restart
  // with a new seed, so what the eye sees matches the new physics world.
  // Also re-snaps the chase camera to the fresh plane position.
  function rebuild(newTerrain, newSeed) {
    const oldTerrain = scene.getObjectByName('terrain');
    if (oldTerrain) {
      scene.remove(oldTerrain);
      oldTerrain.geometry.dispose();
      oldTerrain.material.dispose();
    }
    const oldClouds = scene.getObjectByName('clouds');
    if (oldClouds) {
      scene.remove(oldClouds);
      oldClouds.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
      });
      if (oldClouds.userData.material) oldClouds.userData.material.dispose();
    }
    scene.add(newTerrain.buildMesh());
    scene.add(cloudGroup(newSeed));
    camSnapped = false;
  }

  return { renderer, scene, camera, update, render, resize, rebuild };
}

// The attitude indicator: sky above the horizon line, ground below it,
// rolled with the wings and pitched with the nose.
export function drawAttitude(ctx, w, h, pitch, roll) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, Math.min(w, h) / 2 - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-roll);
  const pitchPx = (pitch / (30 * DEG)) * (h * 0.32);
  ctx.translate(0, pitchPx);
  ctx.fillStyle = '#3a6ea8';
  ctx.fillRect(-w, -h, w * 2, h);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-w, 0, w * 2, h);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.lineTo(w, 0);
  ctx.stroke();
  // Ladder lines every ten degrees of pitch.
  ctx.lineWidth = 1;
  for (const deg of [-20, -10, 10, 20]) {
    const y = (-deg / 30) * (h * 0.32);
    ctx.beginPath();
    ctx.moveTo(-14, y);
    ctx.lineTo(14, y);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed wings marker and bezel.
  ctx.strokeStyle = '#ffd76a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 22, h / 2);
  ctx.lineTo(w / 2 - 8, h / 2);
  ctx.moveTo(w / 2 + 8, h / 2);
  ctx.lineTo(w / 2 + 22, h / 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, Math.min(w, h) / 2 - 2, 0, Math.PI * 2);
  ctx.stroke();
}
