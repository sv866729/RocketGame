// The solar system at 1/20 size with real surface gravity. Speeds come out about
// 4.5 times lower than in real life, so small rockets can still go places.
// Worlds don't spin, and their orbits are perfect circles.
const K = 1000 / 20; // real km -> game metres

const RAW = [
  // id, parent, radius km, gravity, orbit km, start angle, look
  ['Sun', null, 696000, 274, 0, 0, { color: '#ffd76a', sky: '#ffb84d', gas: true, atm: 2e6, rho: 0.02, H: 3e5 }],
  ['Mercury', 'Sun', 2440, 3.7, 57.9e6, 2.1, { color: '#a39488', dark: '#6d6159', rough: 1.1 }],
  ['Venus', 'Sun', 6052, 8.87, 108.2e6, 4.4, { color: '#d9a864', dark: '#94683a', sky: '#e6b566', rough: 0.9, atm: 45000, rho: 8, H: 6000 }],
  ['Earth', 'Sun', 6371, 9.81, 149.6e6, 0.4, { color: '#58703f', dark: '#4f3e2f', sky: '#6fa3d0', rough: 0.8, atm: 30000, rho: 1.2, H: 4000, water: '#1f5480' }],
  ['Moon', 'Earth', 1737, 1.62, 384400, 0.9, { color: '#9d9c9a', dark: '#5f5f60', rough: 1.1 }],
  ['Mars', 'Sun', 3390, 3.71, 227.9e6, 1.35, { color: '#a95f3e', dark: '#673524', sky: '#e0a27c', rough: 1.3, atm: 20000, rho: 0.09, H: 4000 }],
  ['Jupiter', 'Sun', 69911, 24.8, 778.5e6, 3.3, { color: '#d3a987', dark: '#a87b5c', sky: '#d9b48f', gas: true, atm: 100000, rho: 3, H: 12000 }],
  ['Io', 'Jupiter', 1822, 1.8, 421700, 0.3, { color: '#e3cf62', dark: '#a37f2f', rough: 1.4 }],
  ['Europa', 'Jupiter', 1561, 1.31, 671000, 1.9, { color: '#d8dbe0', dark: '#9c8a78', rough: 0.4 }],
  ['Ganymede', 'Jupiter', 2634, 1.43, 1070400, 3.6, { color: '#a89c8e', dark: '#6e645a', rough: 0.9 }],
  ['Callisto', 'Jupiter', 2410, 1.24, 1882700, 5.2, { color: '#8a7d70', dark: '#574e46', rough: 1 }],
  ['Saturn', 'Sun', 58232, 10.4, 1432e6, 5.6, { color: '#e2c891', dark: '#b39a66', sky: '#ecd6a4', gas: true, ring: true, atm: 100000, rho: 2, H: 12000 }],
  ['Titan', 'Saturn', 2575, 1.35, 1221870, 2.2, { color: '#c98f3c', dark: '#7d5620', sky: '#e0a047', rough: 0.6, atm: 35000, rho: 5, H: 6000 }],
  ['Uranus', 'Sun', 25362, 8.87, 2867e6, 0.9, { color: '#9fdce0', dark: '#6cabb3', sky: '#aee6ea', gas: true, atm: 60000, rho: 2, H: 8000 }],
  ['Neptune', 'Sun', 24622, 11.15, 4515e6, 2.7, { color: '#4a74d8', dark: '#2f4fa3', sky: '#6a90ea', gas: true, atm: 60000, rho: 2, H: 8000 }],
];

export const BODIES = {};
const OCTAVES = [[20000, 520], [5000, 120], [1200, 22], [220, 2.4]]; // hill length, height in metres
let seed = 11;
for (const [id, parent, km, g, orbit, phase, look] of RAW) {
  const R = km * K, mu = g * R * R, b = { id, parent, R, g, mu, a: orbit * K, phase, seed: seed += 97, children: [], rough: 0, atm: 0, ...look };
  if (parent) {
    const p = BODIES[parent];
    b.n = Math.sqrt(p.mu / b.a ** 3);
    b.soi = b.a * (mu / p.mu) ** 0.4;
    p.children.push(id);
  } else { b.n = 0; b.soi = Infinity; }
  b.top = OCTAVES.reduce((sum, [, h]) => sum + h, 0) * b.rough * 0.6;
  b.low = R + Math.max(b.atm, b.top + 300); // below this the ship is flown step by step
  BODIES[id] = b;
}

/** Position and velocity of a body around its parent. */
export function bodyAt(b, t) {
  if (!b.parent) return [0, 0, 0, 0];
  const q = b.phase + ((b.n * t) % (2 * Math.PI)), c = Math.cos(q), s = Math.sin(q), v = b.n * b.a;
  return [b.a * c, b.a * s, -v * s, v * c];
}

export function hash(i, s = 0) {
  let h = Math.imul(i | 0, 374761393) + Math.imul(s | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function rawHeight(b, angle) {
  let turn = angle / (2 * Math.PI);
  turn -= Math.floor(turn);
  let h = 0;
  for (let k = 0; k < OCTAVES.length; k++) {
    const count = Math.round(2 * Math.PI * b.R / OCTAVES[k][0]), f = turn * count, i = Math.floor(f), u = f - i;
    const p = hash(i % count, b.seed + k), q = hash((i + 1) % count, b.seed + k);
    h += (p + (q - p) * u * u * (3 - 2 * u) - 0.4) * OCTAVES[k][1];
  }
  h *= b.rough;
  if (b.id === 'Earth') { // level ground around the launch pad, which is at the top
    const away = Math.abs(Math.atan2(Math.sin(angle - Math.PI / 2), Math.cos(angle - Math.PI / 2))) * b.R;
    const mix = Math.min(1, Math.max(0, (away - 400) / 3000));
    h = 2 + (h - 2) * mix;
  }
  return h;
}
export function terrain(b, angle) {
  if (!b.rough) return 0;
  const h = rawHeight(b, angle);
  return b.water ? Math.max(0, h) : h;
}
export const isWater = (b, angle) => !!b.water && rawHeight(b, angle) <= 0;

export function density(b, alt) {
  if (!b.atm || alt >= b.atm) return 0;
  return b.rho * Math.exp(-Math.max(alt, 0) / b.H) * (1 - Math.max(alt, 0) / b.atm);
}
