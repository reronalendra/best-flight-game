// The Kestrel-9 bush plane, built from primitives in one warm livery.
// Forward is +Z in the plane's local space; the flight model yaws it.
import * as THREE from 'three';
import { PALETTE } from './config.js';

function lambert(hex, opts = {}) {
  return new THREE.MeshLambertMaterial({ color: hex, ...opts });
}

export function buildAircraft() {
  const group = new THREE.Group();
  group.name = 'kestrel-9';
  const cream = lambert(PALETTE.planeCream);
  const orange = lambert(PALETTE.planeOrange);
  const dark = lambert(PALETTE.planeDark);
  const glass = new THREE.MeshLambertMaterial({ color: 0x1d3a4d, emissive: 0x0a2536 });

  // Fuselage: a tapered tube, nose at +Z.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 5.6, 10), cream);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0, 0.2);
  group.add(body);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 1.1, 10), orange);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0, 3.4);
  group.add(nose);
  // Tail cone.
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.12, 1.8, 8), orange);
  tail.rotation.x = Math.PI / 2;
  tail.position.set(0, 0.1, -3.4);
  group.add(tail);

  // Main wing, slightly swept back, with orange tips.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.16, 1.7), cream);
  wing.position.set(0, 0.15, 0.6);
  group.add(wing);
  for (const side of [-1, 1]) {
    // Wing tips a hair deeper than the wing (1.72 vs 1.7) so the front and
    // back faces are not coplanar with the wing's and do not Z-fight.
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 1.72), orange);
    tip.position.set(side * 4.2, 0.15, 0.6);
    group.add(tip);
    // Wing struts down to the fuselage.
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6), dark);
    strut.position.set(side * 1.6, -0.6, 0.6);
    strut.rotation.z = side * 0.5;
    group.add(strut);
  }
  // Tailplane and fin.
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.0), cream);
  tailplane.position.set(0, 0.25, -3.9);
  group.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 1.4), orange);
  fin.position.set(0, 0.85, -3.9);
  group.add(fin);

  // Canopy: a dark glasshouse over the cockpit.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  canopy.scale.set(1, 0.75, 1.9);
  canopy.position.set(0, 0.35, 1.1);
  group.add(canopy);

  // Propeller: spinner cone plus ONE blade bar through the hub — a
  // two-blade prop is a single bar, and a second identical box at 180
  // degrees would sit exactly on top of the first and Z-fight.
  const prop = new THREE.Group();
  prop.name = 'propeller';
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 10), dark);
  spinner.rotation.x = Math.PI / 2;
  spinner.position.set(0, 0, 4.15);
  prop.add(spinner);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.6, 0.08), dark);
  blade.position.set(0, 0, 4.0);
  blade.rotation.y = 0.35;
  prop.add(blade);
  prop.position.set(0, 0, 0);
  group.add(prop);

  // Fixed gear: two legs, two wheels, one tail wheel.
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), dark);
    leg.position.set(side * 0.8, -0.9, 1.2);
    leg.rotation.z = side * 0.25;
    group.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.0, -1.4, 1.2);
    group.add(wheel);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 8), dark);
  tailWheel.rotation.z = Math.PI / 2;
  tailWheel.position.set(0, -0.55, -3.6);
  group.add(tailWheel);

  // Navigation lights: red port, green starboard, white tail — always lit.
  // Local +X is port (left of the nose): facing +Z with +Y up, the pilot's
  // left hand points at +X, so red goes at +X and green at -X.
  const lightGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const port = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
  port.position.set(4.6, 0.15, 0.6);
  group.add(port);
  const starboard = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0x2aff66 }));
  starboard.position.set(-4.6, 0.15, 0.6);
  group.add(starboard);
  const tailLight = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  tailLight.position.set(0, 0.2, -4.35);
  group.add(tailLight);

  return { group, prop };
}
