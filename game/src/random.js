// Seeded randomness: the same seed always builds the same islands,
// so a screenshot staged from a seed is the same frame every run.
export function createRandom(seed) {
  let state = seed >>> 0;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function range(min, max) {
    return min + (max - min) * next();
  }
  function pick(list) {
    return list[Math.floor(next() * list.length)];
  }
  return { next, range, pick, seed };
}

// Smooth 2D value noise over a seeded grid of random heights.
export function createNoise(seed) {
  const rand = createRandom(seed);
  const size = 64;
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rand.next();
  function at(ix, iz) {
    const x = ((ix % size) + size) % size;
    const z = ((iz % size) + size) % size;
    return grid[z * size + x];
  }
  function smooth(t) {
    return t * t * (3 - 2 * t);
  }
  function noise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = smooth(x - ix);
    const fz = smooth(z - iz);
    const a = at(ix, iz);
    const b = at(ix + 1, iz);
    const c = at(ix, iz + 1);
    const d = at(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }
  // Three octaves: broad hills, medium bumps, fine grain.
  function fbm(x, z) {
    return (
      noise(x, z) * 0.55 +
      noise(x * 2.13 + 7.7, z * 2.13 + 3.1) * 0.3 +
      noise(x * 4.31 + 13.7, z * 4.31 + 9.4) * 0.15
    );
  }
  return { noise, fbm };
}
