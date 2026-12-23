// All the artwork: parts, ships, worlds and the map. Everything is drawn in code.
import { BODIES, bodyAt, terrain, isWater, density, hash } from './bodies.js';
import { PARTS, CELL } from './parts.js';
import { atAnomaly, anomalyAt, at, predict } from './orbit.js';
import { drawPart, drawSleeve, flame } from './art.js';
import { pathOf, nodeState, spotOf } from './sim.js';
import { afterBurn } from './plan.js';

const TAU = Math.PI * 2, { sin, cos, min, max, abs, hypot, atan2, PI, sqrt, floor } = Math;
const mixColor = (a, b, k) => {
  const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',')})`;
};

const box = (g, x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };

/** A ship in its own frame: call with the canvas already moved to its centre. */
export function drawShip(g, v, { thr = 0, thin = 0, time = 0, up = 0, wind = 0 } = {}) {
  g.save();
  g.rotate(v.ang);
  g.scale(CELL, CELL);
  g.translate(-v.cx / CELL, -v.cy / CELL);
  for (const p of v.parts) if (p.on && PARTS[p.type].engine) {
    const solid = PARTS[p.type].solid, fed = solid ? p.fuel > 0 : thr > 0 && p.lit;
    if (fed) flame(g, p, solid ? 1 : thr, thin, time);
  }
  for (const p of v.parts) {
    if (p.heat > 600) p.char = max(p.char || 0, min(0.55, (p.heat - 600) / 1500)); // scorching stays
    if (PARTS[p.type].wheel) { drawPart(g, { ...p, spin: -(v.roll || 0) / (p.w * CELL / 2) }); continue; }
    if (!PARTS[p.type].shroud) drawPart(g, p);
  }
  for (const p of v.parts) drawSleeve(g, p, p.sleeve);
  for (const p of v.parts) if (PARTS[p.type].shroud) drawPart(g, p);
  g.restore();
  for (const p of v.parts) if (p.chute === 2 && !v.landed && !(v.still > 0.2)) canopy(g, v, p, up, wind, time);
}
function canopy(g, v, p, up, wind, time) {
  const c = cos(v.ang), s = sin(v.ang), dx = (p.x + p.w / 2) * CELL - v.cx, dy = (p.y + p.h / 2) * CELL - v.cy;
  const R = 1 + 5.5 * p.open, L = 5 + 9 * min(1, p.open * 2);
  g.save();
  g.translate(dx * c - dy * s, dx * s + dy * c);
  g.rotate(wind + sin(time * 1.7 + p.x) * 0.04);
  g.strokeStyle = 'rgba(230,230,235,.8)'; g.lineWidth = 0.06; g.beginPath();
  for (const k of [-1, -0.5, 0, 0.5, 1]) { g.moveTo(0, 0); g.lineTo(k * R, L); }
  g.stroke();
  for (let i = 0; i < 8; i++) {
    const a = -Math.cos(PI * i / 8) * R, b = -Math.cos(PI * (i + 1) / 8) * R;
    g.beginPath(); g.moveTo(a, L); g.bezierCurveTo(a, L + R * 0.55, a * 0.6, L + R * 0.95, 0, L + R); g.bezierCurveTo(b * 0.6, L + R * 0.95, b, L + R * 0.55, b, L); g.quadraticCurveTo((a + b) / 2, L + R * 0.08, a, L); g.closePath();
    g.fillStyle = i % 2 ? '#d9d6cd' : '#b4502a'; g.fill(); g.strokeStyle = 'rgba(40,30,25,.45)'; g.lineWidth = 0.04; g.stroke();
  }
  const shade = g.createLinearGradient(-R, 0, R, 0); shade.addColorStop(0, 'rgba(0,0,0,.25)'); shade.addColorStop(0.3, 'rgba(255,255,255,.2)'); shade.addColorStop(1, 'rgba(0,0,0,.5)');
  g.fillStyle = shade; g.beginPath(); g.ellipse(0, L, R, R, 0, 0, PI); g.fill();
  g.restore();
}

/** Smooth random hills: -1 to 1. */
const wave = (x, s) => { const i = floor(x), u = x - i, k = u * u * (3 - 2 * u); return (hash(i, s) + (hash(i + 1, s) - hash(i, s)) * k) * 2 - 1; };
/** Far-off hills that slide past slowly, and the world a moon goes round hanging in its sky. */
function backdrop(g, W, H, b, th, high, z, cy, air) {
  if (b.gas) return;
  if (b.parent !== 'Sun') {
    const p = BODIES[b.parent], R = 15 + 26 * min(1.6, p.R / b.a * 12), x = W * 0.3, y = H * 0.3;
    g.globalAlpha = 1 - 0.65 * min(1, air);
    if (p.ring) { g.strokeStyle = 'rgba(226,200,145,.5)'; g.lineWidth = R * 0.4; g.beginPath(); g.ellipse(x, y, R * 1.8, R * 0.42, -0.3, 0, TAU); g.stroke(); }
    g.save(); g.beginPath(); g.arc(x, y, R, 0, TAU); g.clip(); box(g, x - R, y - R, R * 2, R * 2, p.water ? '#2a5f92' : p.color);
    for (let k = 0; k < 7; k++) if (p.gas) box(g, x - R, y - R + R * 2 * k / 7, R * 2, R * 0.14, k % 2 ? 'rgba(255,255,255,.2)' : 'rgba(80,50,30,.25)'); else { g.fillStyle = k % 2 ? 'rgba(92,122,72,.9)' : 'rgba(245,248,252,.55)'; g.beginPath(); g.ellipse(x + (hash(k, 401) - 0.5) * R * 1.7, y + (hash(k, 402) - 0.5) * R * 1.7, R * (0.2 + 0.3 * hash(k, 403)), R * 0.15, hash(k, 404) - 0.5, 0, TAU); g.fill(); }
    const f = g.createRadialGradient(x - R * 0.5, y - R * 0.4, R * 0.2, x, y, R * 1.1); f.addColorStop(0, 'rgba(255,255,255,.2)'); f.addColorStop(0.5, 'rgba(0,0,10,.1)'); f.addColorStop(1, 'rgba(0,0,10,.9)'); box(g, x - R, y - R, R * 2, R * 2, f); g.restore(); g.globalAlpha = 1;
  }
  if (high > 5000 || z < 0.3) return;
  const base = cy + min(high * z, 90 + H * 0.6 * (1 - Math.exp(-high / 900))), fadeOut = min(1, (5000 - high) / 2500);
  for (const [k, s, tone, lift, seed] of [[0.12, 0.16, 0.3, 34, 1], [0.3, 0.3, 0.52, 12, 2]]) {
    const color = mixColor(b.atm ? mixColor('#05070f', b.sky, min(1, air)).replace(/rgb\((\d+),(\d+),(\d+)\)/, (_, r, q, t) => `#${[r, q, t].map((n) => (+n).toString(16).padStart(2, '0')).join('')}`) : '#05070f', b.dark || b.color, tone);
    g.globalAlpha = fadeOut; g.beginPath(); g.moveTo(-9, H + 9);
    for (let x = -8; x <= W + 12; x += 5) { const q = (x - W / 2) / s - th * b.R * k, h = (wave(q / 620, b.seed + seed) * 150 + wave(q / 170, b.seed + seed + 5) * 44 + wave(q / 40, b.seed + seed + 9) * 8) * s * min(1.5, b.rough + 0.3); g.lineTo(x, base - lift - max(-lift + 4, h)); }
    g.lineTo(W + 12, H + 9); g.closePath(); g.fillStyle = color; g.fill();
  }
  g.globalAlpha = 1;
}

/* ---- The view from beside the ship ---- */
export function drawStars(g, W, H, turn, alpha) {
  if (alpha <= 0.02) return;
  const D = hypot(W, H);
  g.save(); g.translate(W / 2, H / 2); g.rotate(turn);
  for (let i = 0; i < 170; i++) { g.globalAlpha = alpha * (0.35 + 0.65 * hash(i, 3)); g.fillStyle = i % 9 ? '#ffffff' : '#ffd9a8'; const s = hash(i, 4) < 0.12 ? 2.2 : 1.2; g.fillRect((hash(i, 1) - 0.5) * D, (hash(i, 2) - 0.5) * D, s, s); }
  g.restore(); g.globalAlpha = 1;
}
export function drawFlight(g, W, H, G, cam, puffs, time) {
  const v = G.v, b = BODIES[G.body], r = hypot(v.x, v.y), th = atan2(v.y, v.x), alt = r - b.R, z = cam.zoom, D = hypot(W, H) / z;
  const air = b.atm ? (density(b, alt) / b.rho) ** 0.4 * min(1, b.rho * 6) : 0;
  g.fillStyle = '#05070f'; g.fillRect(0, 0, W, H);
  if (b.id !== 'Sun') drawStars(g, W, H, (PI / 2 - th) * -1, 1 - min(1, air * 1.6));
  if (air > 0.01) { const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, mixColor('#05070f', b.sky, min(1, air * 0.85))); f.addColorStop(1, mixColor('#05070f', b.sky, min(1, air * 1.25))); g.globalAlpha = min(1, air * 2.5); g.fillStyle = f; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  backdrop(g, W, H, b, th, max(0, alt - terrain(b, th)), z, H * 0.46 + cam.y, air);
  g.save();
  g.translate(W / 2 + cam.x, H * 0.46 + cam.y);
  g.scale(z, -z);
  // From here on, everything is measured from the ship, with "up" pointing up
  if (alt - terrain(b, th) < D * 1.2) {
    if (b.atm && z < 0.03) {
      const f = g.createRadialGradient(0, -r, b.R, 0, -r, b.R + b.atm);
      f.addColorStop(0, b.sky); f.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.55; g.fillStyle = f; g.beginPath(); g.arc(0, -r, b.R + b.atm, 0, TAU); g.fill(); g.globalAlpha = 1;
    }
    land(g, G, b, r, th, D, z);
    const high = alt - terrain(b, th); // shadow right under the ship
    if (high < 60 && v.parts.length && !b.gas) { const w = v.size * 0.75, f = g.createRadialGradient(0, 0, 0, 0, 0, w); f.addColorStop(0, `rgba(0,0,0,${0.5 * (1 - high / 60)})`); f.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(0, -high - 0.25); g.scale(1, 0.14); g.fillStyle = f; g.fillRect(-w, -w, w * 2, w * 2); g.restore(); }
  }
  g.rotate(PI / 2 - th);
  puffs.draw(g, v.x, v.y);
  const thin = 1 - min(1, density(b, alt) / 1.2) ** 0.5;
  for (const d of G.debris) { if (abs(d.x - v.x) + abs(d.y - v.y) > D * 2) continue; g.save(); g.translate(d.x - v.x, d.y - v.y); drawShip(g, d, { thin, time, wind: atan2(-d.vy, -d.vx) - PI / 2 }); g.restore(); }
  for (const c of G.parked) { // ships left here earlier
    if (c.body !== G.body) continue;
    const [x, y] = spotOf(c, G.t), dx = x - v.x, dy = y - v.y, far = hypot(dx, dy);
    if (far > D * 1.5) continue;
    g.save(); g.translate(dx, dy);
    if (z > 1.2) drawShip(g, c.v, { thin, time });
    g.rotate(th - PI / 2); g.scale(1 / z, -1 / z); g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(c.name, 1, -max(14, 5 * z) + 1); g.fillStyle = '#d9f7e6'; g.fillText(c.name, 0, -max(14, 5 * z));
    if (z <= 1.2) { g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill(); }
    g.restore();
  }
  if (v.glow > 0.02) {
    const a = atan2(v.vy, v.vx), f = g.createRadialGradient(0, 0, v.size * 0.3, 0, 0, v.size * 2.6);
    f.addColorStop(0, `rgba(255,170,80,${v.glow * 0.7})`); f.addColorStop(1, 'rgba(255,70,20,0)');
    g.save(); g.rotate(a - PI / 2); g.scale(0.55, 1.5); g.translate(0, -v.size * 0.5); g.fillStyle = f; g.beginPath(); g.arc(0, 0, v.size * 2.6, 0, TAU); g.fill(); g.restore();
  }
  if (v.parts.length) {
    if (z * v.size < 7) { g.fillStyle = '#ff7a2f'; g.beginPath(); g.arc(0, 0, 5 / z, 0, TAU); g.fill(); } else drawShip(g, v, { thr: G.thr, thin, time, wind: atan2(-v.vy, -v.vx) - PI / 2 });
  }
  g.restore();
}
function land(g, G, b, r, th, D, z) {
  const half = min(PI, D * 1.1 / b.R), raw = half * 2 / 150, step = half >= PI ? TAU / 360 : 2 ** Math.ceil(Math.log2(raw));
  const i0 = floor((th - half) / step), i1 = Math.ceil((th + half) / step), pts = [];
  // cos(d) - 1 loses digits up close, so use the half-angle form for height
  const spot = (q, h) => { const d = q - th, R = b.R + h, s = sin(d / 2); return [-R * sin(d), R - r - 2 * R * s * s]; };
  const fine = step * b.R < 12000;
  for (let i = i0; i <= i1; i++) pts.push(spot(i * step, fine ? terrain(b, i * step) : 0));
  const body = (drop, fill) => {
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y - drop) : g.moveTo(x, y - drop)));
    if (half < PI) { g.lineTo(pts[pts.length - 1][0], -r + b.R * 0.2 < pts[pts.length - 1][1] - D * 2 ? pts[pts.length - 1][1] - D * 2 : -r); g.lineTo(pts[0][0], -r + b.R * 0.2 < pts[0][1] - D * 2 ? pts[0][1] - D * 2 : -r); }
    g.closePath(); g.fillStyle = fill; g.fill();
  };
  body(0, b.color);
  if (b.dark && fine) { body(max(1.2, 3 / z), mixColor(b.color, b.dark, 0.5)); body(max(5, 14 / z), b.dark); }
  if (fine && z > 0.02) { // light falls off below the surface, and strata show in the cut
    const top = pts[Math.floor(pts.length / 2)][1], deep = max(14, 320 / z), f = g.createLinearGradient(0, top, 0, top - deep);
    f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(8,8,14,.72)');
    body(0, f);
  }
  if (b.gas && z < 0.05) { g.save(); g.beginPath(); g.arc(0, -r, b.R, 0, TAU); g.clip(); for (let k = 0; k < 9; k++) { g.globalAlpha = 0.16; g.fillStyle = k % 2 ? b.dark : '#ffffff'; g.fillRect(-b.R, -r - b.R + b.R * 2 * (k + 0.3 * hash(k, 9)) / 9, b.R * 2, b.R * 0.11); } g.restore(); g.globalAlpha = 1; }
  if (b.water) { // sea: flat stretches at height zero
    g.fillStyle = b.water;
    for (let i = i0; i < i1; i++) if (fine ? isWater(b, i * step) && isWater(b, (i + 1) * step) : isWater(b, i * step)) {
      const p = pts[i - i0], q = pts[i - i0 + 1], d = fine ? max(8, 24 / z) : b.R * 0.05;
      g.beginPath(); g.moveTo(p[0], p[1] + 0.3); g.lineTo(q[0], q[1] + 0.3); g.lineTo(q[0], q[1] - d); g.lineTo(p[0], p[1] - d); g.fill();
    }
  }
  if (z > 0.6) { // small things on the ground, always in the same places
    const gap = b.id === 'Earth' ? 14 : 22, w = D * 0.6 / b.R, n0 = floor((th - w) * b.R / gap), n1 = Math.ceil((th + w) * b.R / gap);
    if (n1 - n0 < 400) for (let n = n0; n <= n1; n++) {
      const k = hash(n, b.seed), q = (n + hash(n, 5) * 0.8) * gap / b.R;
      if (k > 0.55 || (b.id === 'Earth' && (abs(q - PI / 2) * b.R < 45 || isWater(b, q))) || b.gas) continue;
      const [x, y] = spot(q, terrain(b, q)), s = 0.6 + 1.8 * hash(n, 6);
      if (b.id === 'Earth') { box(g, x - 0.12, y - 0.3, 0.24, 1.4, '#3f3125'); for (let t = 0; t < 4; t++) { const u = s * (1 - t * 0.2), v = y + 0.7 + t * s * 0.62; g.fillStyle = k < 0.25 ? '#24402b' : '#2f4d31'; g.beginPath(); g.moveTo(x - u, v); g.lineTo(x, v + s * 1.05); g.lineTo(x + u, v); g.fill(); g.fillStyle = 'rgba(150,170,110,.16)'; g.beginPath(); g.moveTo(x - u, v); g.lineTo(x, v + s * 1.05); g.lineTo(x - u * 0.2, v); g.fill(); } } else { const tone = k < 0.3 ? b.dark : mixColor(b.color, b.dark, 0.6), lump = (dy, grow, fill) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i <= 8; i++) { const q = i / 8 * PI, m = grow * s * (0.7 + 0.4 * hash(n * 9 + i, 31)); g.lineTo(x + cos(q) * m, y + dy + sin(q) * m * 0.6 - 0.12); } g.closePath(); g.fill(); };
        if (k < 0.16) { g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x, y - 0.05, s * 2.4, s * 0.24, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 0.12; g.beginPath(); g.ellipse(x, y - 0.05, s * 2.4, s * 0.24, 0, PI, TAU); g.stroke(); } else { lump(0, 1, 'rgba(0,0,0,.35)'); lump(0.02, 0.94, tone); g.save(); g.translate(-s * 0.16, s * 0.07); lump(0, 0.55, 'rgba(255,255,255,.13)'); g.restore(); }
      }
    }
  }
  if (b.id === 'Earth' && z > 0.03) {
    const away = abs(th - PI / 2) * b.R;
    if (away < D + 200) {
      g.save(); g.translate(...spot(PI / 2, terrain(b, PI / 2))); g.rotate(PI / 2 - th);
      box(g, -20, -3.5, 40, 3.5, '#77756f'); box(g, -20, -0.6, 40, 0.6, '#a5a39c'); box(g, -20, -0.7, 40, 0.1, 'rgba(0,0,0,.35)');
      for (let x = -20; x < 20; x += 4) box(g, x, -3.5, 0.12, 3.5, 'rgba(0,0,0,.25)');
      const soot = g.createRadialGradient(0, 0, 0, 0, 0, 9); soot.addColorStop(0, 'rgba(18,15,13,.75)'); soot.addColorStop(1, 'rgba(18,15,13,0)'); g.fillStyle = soot; g.fillRect(-9, -2.5, 18, 2.5);
      const beam = (x0, y0, x1, y1, w) => { for (const [c, k] of [['#2e2a28', 1], ['#7d4334', 0.6]]) { g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } };
      for (let y = 0; y < 36; y += 3) { beam(-13, y, -10, y + 3, 0.22); beam(-10, y, -13, y + 3, 0.22); beam(-13.2, y + 3, -9.8, y + 3, 0.3); }
      beam(-13, 0, -13, 36, 0.6); beam(-10, 0, -10, 36, 0.6); beam(-11.5, 36, -11.5, 43, 0.2); // tower and lightning rod
      for (const y of [12, 24]) { beam(-10, y, -5.5, y, 0.35); beam(-10, y - 1.6, -5.5, y, 0.2); }
      g.restore();
    }
    if (z < 12) { // clouds
      const gap = 1500, n0 = floor((th * b.R - D) / gap), n1 = Math.ceil((th * b.R + D) / gap);
      if (n1 - n0 < 160) for (let n = n0; n <= n1; n++) {
        if (hash(n, 21) > 0.6) continue;
        const [x, y] = spot((n + hash(n, 22)) * gap / b.R, 2200 + 3800 * hash(n, 23)), s = 90 + 190 * hash(n, 24);
        for (let k = 0; k < 7; k++) { const q = s * (0.45 + 0.4 * hash(n * 7 + k, 25)), f = g.createRadialGradient(0, 0, 0, 0, 0, q); f.addColorStop(0, 'rgba(250,250,252,.42)'); f.addColorStop(1, 'rgba(235,240,250,0)'); g.save(); g.translate(x + (k - 3) * s * 0.42, y + s * 0.18 * hash(n * 7 + k, 26)); g.scale(1.3, 0.5); g.fillStyle = f; g.fillRect(-q, -q, q * 2, q * 2); g.restore(); }
      }
    }
  }
}

/* ---- The map ---- */
const WARM = '#ff9a55', COOL = '#6fd3ff', PLAN = '#ffe27a';
/** Adds up offsets between bodies nearest-first, so close-up views keep full precision. */
function from(G, id, map) {
  const focus = map.focus === 'ship' ? G.body : map.focus, chain = (k) => { const c = []; for (let b = BODIES[k]; b; b = BODIES[b.parent]) c.push(b.id); return c; };
  const a = chain(id), f = chain(focus), top = a.find((k) => f.includes(k));
  let x = 0, y = 0;
  for (const k of a) { if (k === top) break; const p = bodyAt(BODIES[k], G.t); x += p[0]; y += p[1]; }
  for (const k of f) { if (k === top) break; const p = bodyAt(BODIES[k], G.t); x -= p[0]; y -= p[1]; }
  if (map.focus === 'ship') { x -= G.v.x; y -= G.v.y; }
  return [x, y];
}
export function drawMap(g, W, H, G, map, time) {
  g.fillStyle = '#070b18'; g.fillRect(0, 0, W, H);
  drawStars(g, W, H, 0, 0.45);
  const z = map.zoom, ox = map.cx + map.x, oy = map.cy + map.y, X = (x) => ox + x * z, Y = (y) => oy - y * z;
  map.spots = [];
  const label = (text, x, y, color, size = 13) => { g.font = `600 ${size}px system-ui, sans-serif`; g.fillStyle = color; g.textAlign = 'center'; g.fillText(text, x, y); };
  const R = max(W, H) * 3, seen = (x, y, r) => x + r > -R && x - r < W + R && y + r > -R && y - r < H + R;
  // Orbits of worlds
  for (const b of Object.values(BODIES)) {
    if (!b.parent) continue;
    const size = b.a * z;
    if (size < 14 || size > 5e7) continue;
    const [px, py] = from(G, b.parent, map), now = b.phase + ((b.n * G.t) % TAU);
    g.strokeStyle = b.id === G.target ? 'rgba(111,211,255,.5)' : 'rgba(150,170,210,.2)'; g.lineWidth = b.id === G.target ? 1.6 : 1; g.beginPath();
    for (let i = -110; i <= 110; i++) { const q = now + PI * (i / 110) ** 3, x = X(px + b.a * cos(q)), y = Y(py + b.a * sin(q)); i === -110 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
  }
  // Worlds
  for (const b of Object.values(BODIES)) {
    const p = b.parent && BODIES[b.parent];
    if (p && b.a * z < 14) continue; // too close to its parent to tell apart
    const [bx, by] = from(G, b.id, map), x = X(bx), y = Y(by), r = max(b.R * z, b.id === 'Sun' ? 7 : p?.parent ? 3 : 4.5);
    if (!seen(x, y, r)) continue;
    if (b.soi * z > 12 && b.soi * z < R) { g.fillStyle = 'rgba(120,150,220,.06)'; g.beginPath(); g.arc(x, y, b.soi * z, 0, TAU); g.fill(); }
    if (b.atm && b.atm * z > 1) { g.globalAlpha = 0.28; g.fillStyle = b.sky; g.beginPath(); g.arc(x, y, (b.R + b.atm) * z, 0, TAU); g.fill(); g.globalAlpha = 1; }
    if (b.ring && r > 6) { g.strokeStyle = 'rgba(226,200,145,.45)'; g.lineWidth = r * 0.5; g.beginPath(); g.ellipse(x, y, r * 1.85, r * 0.5, -0.3, 0, TAU); g.stroke(); }
    g.fillStyle = b.color; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    if (r > 8 && r < 6000) {
      g.save(); g.clip(); g.globalAlpha = 0.25;
      if (b.gas) for (let k = 0; k < 7; k++) box(g, x - r, y - r + 2 * r * k / 7, 2 * r, r * 0.13, k % 2 ? '#ffffff' : b.dark || '#fff');
      else {
        if (b.water) { g.globalAlpha = 1; box(g, x - r, y - r, r * 2, r * 2, '#1d4a78'); }
        for (let k = 0; k < (b.water ? 9 : 16); k++) {
          const q = hash(k, b.seed) * TAU, d = sqrt(hash(k, b.seed + 1)) * r, size = r * (b.water ? 0.16 + 0.24 * hash(k, b.seed + 2) : 0.05 + 0.2 * hash(k, b.seed + 2) ** 2);
          g.globalAlpha = b.water ? 1 : 0.4; g.fillStyle = b.water ? (k % 3 ? '#4c6b3f' : '#8b7a4f') : b.dark; g.beginPath();
          for (let j = 0; j <= 22; j++) { const t = j / 22 * TAU, m = size * (1 + (b.water ? 0.45 : 0.12) * (sin(t * 3 + k) * 0.6 + sin(t * 5 + k * 2) * 0.5 + sin(t * 9 + k * 5) * 0.25)); g.lineTo(x + cos(q) * d + cos(t) * m, y + sin(q) * d + sin(t) * m * 0.8); }
          g.fill();
        }
        if (b.water) { g.strokeStyle = '#ffffff'; g.lineCap = 'round'; for (let k = 0; k < 12; k++) { const yy = y + (hash(k, 77) * 2 - 1) * r * 0.85, xx = x + (hash(k, 78) * 2 - 1) * r * 0.8, l = r * (0.15 + 0.35 * hash(k, 79)); g.globalAlpha = 0.28; g.lineWidth = r * (0.025 + 0.04 * hash(k, 80)); g.beginPath(); g.moveTo(xx - l, yy); g.quadraticCurveTo(xx, yy - r * 0.09, xx + l, yy + r * 0.03); g.stroke(); } g.lineCap = 'butt'; }
      }
      g.globalAlpha = 1;
      const f = g.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r * 1.02); f.addColorStop(0, 'rgba(255,255,255,.22)'); f.addColorStop(0.5, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,4,16,.72)');
      if (b.id !== 'Sun') { g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); }
      g.restore();
    }
    map.spots.push({ id: b.id, x, y, r });
    if (r > 50) { if (r < W) label(b.id, x, y + 5, '#ffffff', 15); } else label(b.id, x, y + r + 16, b.id === G.target ? COOL : '#c9d3ea');
  }
  // Ships left behind
  for (const c of G.parked) {
    const b = BODIES[c.body];
    if (b.R * z < 5) continue;
    const [bx, by] = from(G, c.body, map), [px, py] = spotOf(c, G.t), x = X(bx + px), y = Y(by + py), tint = c.works ? '#7cf0b1' : '#b9c6e4';
    if (c.o) { g.strokeStyle = tint; g.globalAlpha = 0.4; g.lineWidth = 1.2; g.beginPath(); for (let k = 0; k <= 120; k++) { const p = atAnomaly(c.o, k / 120 * TAU); k ? g.lineTo(X(bx + p[0]), Y(by + p[1])) : g.moveTo(X(bx + p[0]), Y(by + p[1])); } g.stroke(); g.globalAlpha = 1; }
    g.fillStyle = tint; g.save(); g.translate(x, y); g.rotate(PI / 4); g.fillRect(-4, -4, 8, 8); g.restore(); label(c.name, x, y - 10, tint, 12);
  }
  if (!G.v.parts.length) return;
  // Paths
  const legs = (path, start, color, dash, base) => {
    let [cx, cy] = base, when = G.t;
    path.forEach((l, i) => {
      if (i) {
        const last = path[i - 1], k = last.event === 'enter' ? 1 : -1, q = bodyAt(BODIES[last.event === 'enter' ? l.id : last.id], last.event === 'enter' ? l.t0 : when);
        cx += k * q[0]; cy += k * q[1];
        if (last.event === 'enter') { when = l.t0; const b = BODIES[l.id]; g.setLineDash([3, 4]); g.strokeStyle = b.color; g.lineWidth = 1.5; g.beginPath(); g.arc(X(cx), Y(cy), max(5, b.R * z), 0, TAU); g.stroke(); if (b.soi * z > 14) { g.globalAlpha = 0.4; g.beginPath(); g.arc(X(cx), Y(cy), b.soi * z, 0, TAU); g.stroke(); g.globalAlpha = 1; } label(`${l.id} on arrival`, X(cx), Y(cy) - max(5, b.R * z) - 8, b.color, 12); }
      }
      const end = min(l.t1 === l.t0 ? l.t0 : l.ground < Infinity ? l.ground : l.t1, l.t0 + 3e9), A = anomalyAt(l.o, l.t0), B = anomalyAt(l.o, end), full = l.event === 'none' && !l.o.hyp;
      g.setLineDash(dash); g.strokeStyle = i ? (i % 2 ? COOL : '#c79bff') : color; if (start === 'plan') g.strokeStyle = PLAN; g.lineWidth = 2; g.beginPath();
      for (let k = 0; k <= 240; k++) {
        const u = k / 240, E = full ? A + PI * (2 * u - 1) ** 3 : A + (B - A) * u ** 2.2, p = atAnomaly(l.o, E), x = X(cx + p[0]), y = Y(cy + p[1]);
        k ? g.lineTo(max(-1e7, min(1e7, x)), max(-1e7, min(1e7, y))) : g.moveTo(x, y);
      }
      g.stroke(); g.setLineDash([]);
      const dot = (t, name, c) => { const p = at(l.o, t), x = X(cx + p[0]), y = Y(cy + p[1]); g.fillStyle = c; g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); label(name, x, y - 9, c, 12); };
      const b = BODIES[l.id], km = (d) => { const k = d / 1000; return k >= 1e6 ? `${(k / 1e6).toFixed(2)}M km` : `${Math.round(k).toLocaleString('en')} km`; };
      if (l.o.hyp || (l.o.a * z > 24 && l.o.e > 0.004)) {
        const pe = l.o.hyp ? l.o.t0 - l.o.M0 / l.o.n : l.t0 + (((-l.o.M0 / l.o.n) % l.o.T) + l.o.T) % l.o.T;
        if (l.o.rp > b.R && pe >= l.t0 && pe <= l.t1 && l.o.rp * z > 8) dot(pe, `Low ${km(l.o.rp - b.R)}`, start === 'plan' ? PLAN : '#9fe0b0');
        if (!l.o.hyp) { const ap = l.t0 + ((((PI - l.o.M0) / l.o.n) % l.o.T) + l.o.T) % l.o.T; if (ap <= (l.ground < Infinity ? l.ground : l.t1)) dot(ap, `High ${km(l.o.ra - b.R)}`, start === 'plan' ? PLAN : '#9fe0b0'); }
      }
      if (l.ground < Infinity) dot(l.ground, 'Lands here', '#ff7a5c');
      if (l.near && (start === 'plan' || !G.node) && !path.some((q) => q.id === G.target)) {
        const p = at(l.o, l.near.t), q = bodyAt(BODIES[G.target], l.near.t);
        g.strokeStyle = COOL; g.setLineDash([2, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(X(cx + p[0]), Y(cy + p[1])); g.lineTo(X(cx + q[0]), Y(cy + q[1])); g.stroke(); g.setLineDash([]);
        g.fillStyle = COOL; g.beginPath(); g.arc(X(cx + p[0]), Y(cy + p[1]), 3.5, 0, TAU); g.fill();
        g.beginPath(); g.arc(X(cx + q[0]), Y(cy + q[1]), 3.5, 0, TAU); g.fill(); label(`Closest ${km(l.near.d)}`, X(cx + q[0]), Y(cy + q[1]) + 18, COOL, 12);
      }
    });
  };
  const base = from(G, G.body, map), path = pathOf(G);
  if (!G.v.landed) legs(path, 'now', WARM, [], base);
  if (G.node && !G.v.landed) {
    if (G.node.vec) { const v = G.v; if (time - (map.live?.at ?? -9) > 0.25) map.live = { at: time, path: predict(G.body, v.x, v.y, v.vx + G.node.vec[0], v.vy + G.node.vec[1], G.t, { target: G.target }) }; legs(map.live.path, 'plan', PLAN, [6, 5], base); } else {
      const key = `${G.node.t}|${G.node.pro}|${G.node.rad}|${G.target}|${path[0].t0}`, leg = path[0];
      if (map.key !== key) { map.key = key; map.plan = G.node.t <= leg.t1 || leg.event === 'none' ? afterBurn(leg.id, leg.o, G.node.t, G.node.pro, G.node.rad, G.target) : null; }
      if (map.plan) legs(map.plan, 'plan', PLAN, [6, 5], base);
      const s = nodeState(G);
      if (s && s.id === G.body) { const x = X(base[0] + s.x), y = Y(base[1] + s.y); g.fillStyle = PLAN; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); g.fillStyle = '#070b18'; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); label('Burn', x, y - 12, PLAN); }
    }
  }
  const sx = X(base[0] + G.v.x), sy = Y(base[1] + G.v.y);
  g.save(); g.translate(sx, sy); g.rotate(-G.v.ang); g.fillStyle = '#ffffff'; g.strokeStyle = '#070b18'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -10); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.stroke(); g.fill(); g.restore();
}
