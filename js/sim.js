// The flight itself: forces, fuel, staging, landing, heat and time warp. No drawing in here.
import { BODIES, bodyAt, terrain, isWater, density } from './bodies.js';
import { PARTS, CELL, dryMass, maxFuel, link, flood, rootOf, sections, nextStage, sleeve, inside, cargo } from './parts.js';
import { orbitFrom, at, predict } from './orbit.js';

const { sin, cos, abs, hypot, min, max, atan2, sqrt, sign, PI } = Math;
export const G0 = 9.81, WARPS = [1, 2, 5, 10, 100, 1000, 1e4, 1e5, 1e6, 1e7], PHYSICS_WARP = 5;
export const wrap = (a) => atan2(sin(a), cos(a));
const clamp = (x, lo, hi) => max(lo, min(hi, x));

/* ---- Building a ship from parts ---- */
export function makeVessel(design) {
  const parts = design.map((p) => ({ ...p, fuel: maxFuel(p), heat: 290, on: false, used: false, chute: 0, open: 0 }));
  for (const p of parts) p.sleeve = sleeve(p, parts); // kept after separation, so it falls away with the lower stage
  link(parts);
  const root = rootOf(parts), keep = flood(root);
  const v = { parts: parts.filter((p) => keep.has(p)), x: 0, y: 0, vx: 0, vy: 0, ang: 0, av: 0, landed: false, legs: false, panels: false, charge: 1, driven: 0, roll: 0, still: 0 };
  rebuild(v);
  return v;
}

const SHAPE = { up: (p, s) => (s.cone ? 0.12 : p.type === 'capsule' ? 0.35 : s.chute ? 0.3 : s.taper ? 0.4 : s.radial ? 0.15 : 0.85), down: (p, s) => (s.engine ? 0.6 : 0.95) };
/** Works out everything that only changes when parts come or go. */
export function rebuild(v) {
  link(v.parts);
  v.root = rootOf(v.parts);
  v.secs = sections(v.parts, v.root || v.parts[0]);
  for (const s of v.secs) for (const p of s.parts) p.sec = s;
  // Which parts face the wind from each side, and how much air each side catches.
  v.air = {};
  const lines = { up: new Map(), down: new Map(), left: new Map(), right: new Map() };
  const put = (m, k, p, better) => { const old = m.get(k); if (!old || better(p, old)) m.set(k, p); };
  v.wheels = v.parts.filter((p) => PARTS[p.type].wheel).length;
  v.rolls = v.wheels > 0 && min(...v.parts.filter((p) => PARTS[p.type].wheel).map((p) => p.y)) <= min(...v.parts.map((p) => p.y)); // the wheels are what it stands on
  v.cells = v.parts.reduce((a, p) => a + (PARTS[p.type].cell || 0), 0);
  for (const p of v.parts) {
    p.in = v.parts.some((q) => q !== p && PARTS[q.type].shroud && inside(q, p));
    if (p.in) continue; // out of the wind
    for (let i = 0; i < p.w; i++) { put(lines.up, p.x + i, p, (a, b) => a.y > b.y); put(lines.down, p.x + i, p, (a, b) => a.y < b.y); }
    for (let i = 0; i < p.h; i++) { put(lines.left, p.y + i, p, (a, b) => a.x < b.x); put(lines.right, p.y + i, p, (a, b) => a.x > b.x); }
  }
  for (const [dir, m] of Object.entries(lines)) {
    let A = 0, cx = 0, cy = 0;
    const faces = new Set(), across = dir === 'up' || dir === 'down';
    for (const [k, p] of m) {
      const s = PARTS[p.type];
      let a = across ? CELL * p.w * CELL * 0.8 * SHAPE[dir](p, s) : CELL * p.w * CELL * 0.7;
      if (!across && p.type === 'fin') a *= 4;
      if (across && s.radial) a = CELL * 0.4 * SHAPE[dir](p, s);
      A += a; faces.add(p);
      cx += a * (across ? k + 0.5 : p.x + p.w / 2) * CELL;
      cy += a * (across ? p.y + p.h / 2 : k + 0.5) * CELL;
    }
    v.air[dir] = { A, x: A ? cx / A : 0, y: A ? cy / A : 0, faces };
  }
  weigh(v, true);
  v.size = max(...v.parts.map((p) => max(...[[0, 0], [p.w, 0], [0, p.h], [p.w, p.h]].map(([i, j]) => hypot((p.x + i) * CELL - v.cx, (p.y + j) * CELL - v.cy))))) + 3;
  v.dirty = false;
}
/** Mass, balance point and how hard the ship is to turn. The balance point moves as fuel burns. */
export function weigh(v, fresh = false) {
  let M = 0, x = 0, y = 0, I = 0;
  for (const p of v.parts) {
    const m = p.mass = dryMass(p) + p.fuel;
    M += m; x += m * (p.x + p.w / 2) * CELL; y += m * (p.y + p.h / 2) * CELL;
  }
  x /= M; y /= M;
  for (const p of v.parts) {
    const w = p.w * CELL, h = p.h * CELL, dx = (p.x + p.w / 2) * CELL - x, dy = (p.y + p.h / 2) * CELL - y;
    I += p.mass * ((w * w + h * h) / 12 + dx * dx + dy * dy);
  }
  if (v.cx !== undefined && (!fresh || v.keep)) { // the ship stays put; only its centre moved
    const dx = x - v.cx, dy = y - v.cy, c = cos(v.ang), s = sin(v.ang), rx = dx * c - dy * s, ry = dx * s + dy * c;
    v.x += rx; v.y += ry; v.vx -= v.av * ry; v.vy += v.av * rx;
  }
  v.keep = true;
  v.mass = M; v.cx = x; v.cy = y; v.I = I;
}
/** A point on the ship (grid cells) as an offset from its centre, in world directions. */
export function offset(v, i, j) {
  const dx = i * CELL - v.cx, dy = j * CELL - v.cy, c = cos(v.ang), s = sin(v.ang);
  return [dx * c - dy * s, dx * s + dy * c];
}
/** Splits off anything no longer attached. Returns the loose pieces. */
function split(v) {
  const left = new Set(v.parts), groups = [];
  link(v.parts);
  while (left.size) { const g = flood([...left][0]); for (const p of g) left.delete(p); groups.push(g); }
  if (groups.length < 2) { rebuild(v); return []; }
  const root = rootOf(v.parts), mine = groups.find((g) => g.has(root)) || groups.sort((a, b) => b.size - a.size)[0];
  const out = groups.filter((g) => g !== mine).map((g) => piece(v, g));
  v.parts = v.parts.filter((p) => mine.has(p));
  rebuild(v);
  return out;
}
function piece(v, group) {
  const d = { ...v, parts: v.parts.filter((p) => group.has(p)), landed: false, still: 0, debris: true, thr: 0, age: 0 };
  rebuild(d); // moves the centre from the old ship's to the piece's own
  return d;
}

/* ---- A flight ---- */
export function newFlight(design, opts = {}, parked = []) {
  const v = makeVessel(design), b = BODIES.Earth, floor = min(...v.parts.map((p) => p.y)) * CELL;
  v.y = b.R + terrain(b, PI / 2) + v.cy - floor;
  v.landed = true;
  return { t: 0, body: 'Earth', v, debris: [], thr: 0, turn: 0, hold: 'steady', warp: 0, warpTo: null, node: null, auto: false, target: 'Moon', opts, path: null, pathAt: -1, events: [], been: { }, over: false, started: false, design, parked };
}
export function pack(G) {
  const { v, debris, path, events, turn, parked, ...rest } = G;
  return { ...rest, warp: 0, warpTo: null, v: packShip(v) };
}
function packShip(v) {
  const parts = v.parts.map(({ links, sec, mass, ...p }) => p);
  const { x, y, vx, vy, ang, av, landed, legs, cx, cy, panels, charge, driven, roll, drove, name } = v;
  return { parts, x, y, vx, vy, ang, av, landed, legs, cx, cy, panels, charge, driven, roll, drove, name };
}
const wakeShip = (s) => { const v = { charge: 1, driven: 0, roll: 0, panels: false, ...s, parts: s.parts.map((p) => ({ ...p })), still: 0, keep: true }; rebuild(v); return v; };
export function unpack(saved, parked = []) {
  const G = { ...saved, v: wakeShip(saved.v), parked, debris: [], events: [], turn: 0, path: null, pathAt: -1 };
  return G;
}

/* ---- Ships left behind: satellites, rovers and landers stay where you leave them ---- */
const has = (v, k) => v.parts.some((p) => PARTS[p.type][k]);
/** A satellite that does its job: a brain, an antenna and a source of power. */
export const working = (v) => has(v, 'command') && has(v, 'antenna') && (has(v, 'sun') || has(v, 'watts'));
function steady(G, v) {
  if (!has(v, 'command')) return null;
  if (v.landed || (v !== G.v && v.still >= 0.7)) return { landed: true };
  const b = BODIES[G.body], o = orbitFrom(b.mu, v.x, v.y, v.vx, v.vy, G.t);
  return !o.hyp && o.rp >= b.low && o.ra < b.soi ? { o } : null;
}
/** True when the ship you are flying can be left on its own. */
export const canLeave = (G) => !G.over && G.started && !thrusting(G) && !!steady(G, G.v);
function record(G, v) {
  const how = steady(G, v);
  if (!how) return null;
  if (how.o && !v.panels && has(v, 'fold')) { v.panels = true; for (const p of v.parts) if (PARTS[p.type].fold) p.open = 1; }
  if (!v.name) {
    const kind = v.wheels ? 'Rover' : has(v, 'antenna') ? 'Satellite' : v.parts.some((p) => p.type === 'capsule') ? 'Capsule' : 'Probe';
    v.name = `${kind} ${1 + Math.max(0, ...G.parked.map((c) => (c.name.startsWith(`${kind} `) && +c.name.slice(kind.length + 1)) || 0))}`;
  }
  const c = { name: v.name, body: G.body, o: how.o || null, works: working(v), wheels: v.wheels, been: { ...G.been }, v: { ...packShip(v), av: 0, landed: !!how.landed } };
  G.parked.push(c);
  return c;
}
/** Leaves the ship you are flying. Returns its record, or null if it wouldn't stay put. */
export const leaveShip = (G) => (canLeave(G) ? record(G, G.v) : null);
/** Where a parked ship is right now, measured from its world: [x, y, vx, vy]. */
export const spotOf = (c, t) => (c.o ? at(c.o, t) : [c.v.x, c.v.y, 0, 0]);
/** Takes control of a parked ship. The one you were flying is parked first. */
export function takeOver(G, c) {
  if (G.v?.parts.length && !G.over && G.started) { if (!canLeave(G)) return false; record(G, G.v); }
  settleDebris(G);
  G.parked.splice(G.parked.indexOf(c), 1);
  G.v = wakeShip(c.v); G.v.name = c.name;
  [G.v.x, G.v.y, G.v.vx, G.v.vy] = spotOf(c, G.t);
  Object.assign(G, { body: c.body, been: { ...c.been }, over: false, started: true, thr: 0, turn: 0, hold: 'steady', warp: 0, warpTo: null, node: null, auto: false, path: null, last: null });
  return true;
}
/** A flight that starts with a parked ship instead of a launch. */
export function flyParked(c, opts, parked) {
  const G = { t: 0, body: c.body, v: { parts: [] }, debris: [], target: 'Moon', opts, pathAt: -1, events: [], been: {}, over: false, started: false, design: null, parked };
  takeOver(G, c);
  return G;
}
/** Before loose pieces are forgotten, anything with a brain is parked if it can be. */
function settleDebris(G, gone = G.debris) {
  for (const d of gone) if (d.parts.length && has(d, 'command')) { const c = record(G, d); G.events.push(c ? { type: 'parked', craft: c } : { type: 'say', text: 'A piece you let go was lost. It wasn\'t landed or in a steady orbit.' }); }
  G.debris = G.debris.filter((d) => !gone.includes(d));
}
/** Stands a ship upright on the ground, so many metres to the right of where it is. */
export function setDown(G, v, across = 0) {
  const b = BODIES[G.body], th = atan2(v.y, v.x) - across / b.R, r = b.R + terrain(b, th) + v.cy - lowEdge(v) * CELL;
  Object.assign(v, { x: r * cos(th), y: r * sin(th), vx: 0, vy: 0, av: 0, ang: th - PI / 2, landed: true, still: 1, drove: true });
}
const lowEdge = (v) => min(...v.parts.map((p) => (PARTS[p.type].leg && v.legs ? p.y - 4 : p.y)));
export const toppled = (G) => G.v.rolls && G.v.landed && abs(wrap(G.v.ang - atan2(G.v.y, G.v.x) + PI / 2)) > 0.9;
const driving = (G) => !!G.turn && G.v.rolls && !G.over;
/** True while the wheels can push: the turn buttons drive instead. */
export const onWheels = (G) => G.v.rolls && !toppled(G) && (G.v.landed || G.v.grip > 0);

/* ---- Electric power ---- */
export function sunlight(G) {
  let b = BODIES[G.body];
  if (!b.parent) return clamp(BODIES.Earth.a / hypot(G.v.x, G.v.y), 0, 3);
  while (b.parent !== 'Sun') b = BODIES[b.parent];
  return min(3, BODIES.Earth.a / b.a);
}
export const making = (G) => G.v.parts.reduce((a, p) => a + (PARTS[p.type].watts || 0) + (PARTS[p.type].sun || 0) * (p.open > 0.9 ? sunlight(G) : 0), 0);
function foldOut(v, dt) { for (const p of v.parts) { const P = PARTS[p.type]; if (P.leg || P.fold) p.open = clamp(p.open + ((P.leg ? v.legs : v.panels) ? dt : -dt) * (P.fold ? 0.5 : 1), 0, 1); } }
const unfolding = (v) => v.parts.some((p) => PARTS[p.type].leg && p.open > 0 && p.open < 1);

/* ---- Instruments ---- */
const HEAT = { Sun: 5500, Mercury: 167, Venus: 464, Earth: 15, Moon: -20, Mars: -65, Jupiter: -110, Io: -130, Europa: -160, Ganymede: -163, Callisto: -139, Saturn: -140, Titan: -179, Uranus: -195, Neptune: -200 };
const SOIL = { Mercury: 'iron-rich rock, baked dry', Venus: 'dark volcanic basalt', Earth: 'soil, roots and a surprised worm', Moon: 'fine grey dust and glassy beads', Mars: 'rusty dust with traces of old water', Io: 'yellow sulphur frost', Europa: 'clean water ice with salt', Ganymede: 'dirty ice and clay', Callisto: 'ancient ice mixed with rock', Titan: 'icy sand that smells of petrol' };
/** Uses an instrument. Returns what it says; good readings also go in the logbook. */
export function measure(G, tool) {
  const b = BODIES[G.body], alt = max(0, altitude(G)), rho = density(b, alt), found = (text) => { G.events.push({ type: 'find', body: b.id, tool, text }); return text; };
  if (tool === 'photo') return found(ground(G) < 100 ? `A view from the ground on ${b.id}` : `${b.id} from ${Math.round(alt / 1000).toLocaleString('en')} km up`);
  if (tool === 'weather') return found(`${rho || G.v.landed ? `About ${HEAT[b.id]}°C` : 'No air up here'}, ${rho ? `air ${rho < 0.01 ? 'almost too thin to measure' : `${(rho / 1.2).toFixed(2)} times as thick as Earth's`}` : 'no wind'}, gravity ${(b.mu / hypot(G.v.x, G.v.y) ** 2 / 9.81).toFixed(2)} of Earth's`);
  if (!G.v.landed) return 'The drill only works on the ground';
  return found(`Dug up ${isWater(b, atan2(G.v.y, G.v.x)) ? 'sea water' : SOIL[b.id] || 'nothing solid'}`);
}
const say = (G, text) => G.events.push({ type: 'say', text });

export const altitude = (G, v = G.v) => hypot(v.x, v.y) - BODIES[G.body].R;
export const ground = (G, v = G.v) => altitude(G, v) - terrain(BODIES[G.body], atan2(v.y, v.x));

/** Engines that would push right now, with the fuel they can reach. */
function firing(v, thr, opts) {
  const list = [];
  for (const s of v.secs) {
    let fuel = 0, tanks = null;
    for (const p of s.parts) {
      const P = PARTS[p.type];
      if (!p.on || !P.engine) continue;
      if (P.solid) { if (p.fuel > 0) list.push({ p, P, k: 1, from: [p], fuel: p.fuel }); continue; }
      if (!thr) continue;
      if (!tanks) { tanks = [...s.parts].filter((q) => PARTS[q.type].tank && q.fuel > 0); fuel = tanks.reduce((a, q) => a + q.fuel, 0); }
      if (fuel > 0 || (opts.fuel && [...s.parts].some((q) => PARTS[q.type].tank))) list.push({ p, P, k: thr, from: tanks, fuel });
    }
  }
  return list;
}
/** Marks the engines that have fuel, so the drawing knows which ones show fire. */
export function markLit(G) {
  for (const p of G.v.parts) p.lit = false;
  for (const e of firing(G.v, 1, G.opts)) e.p.lit = true;
}
export const thrusting = (G) => firing(G.v, G.thr, G.opts).length > 0;
/** Full push, and exhaust speed, of the engines that are switched on. */
export function power(G) {
  let F = 0, flow = 0;
  const thick = min(1, density(BODIES[G.body], altitude(G)) / 1.2);
  for (const { P } of firing(G.v, 1, G.opts)) { F += P.thrust * (P.vac - (P.vac - P.sea) * thick) / P.vac; flow += P.thrust / P.vac / G0; }
  return { F, ve: flow ? F / flow : 0, a: F / G.v.mass };
}
/** Fuel left for the engines that are on: 0 to 1. */
export function fuelLeft(v) {
  let have = 0, full = 0;
  const lit = v.secs.filter((s) => [...s.parts].some((p) => p.on));
  for (const s of lit.length ? lit : v.secs) for (const p of s.parts) { have += p.fuel; full += maxFuel(p); }
  return full ? have / full : 0;
}

/* ---- Pointing ---- */
export function burnVector(G) {
  const n = G.node;
  if (!n) return null;
  if (n.vec) return n.vec;
  const s = nodeState(G);
  return s ? s.dv : null;
}
/** Where the ship will be at the planned burn, and the burn as a world direction. */
export function nodeState(G) {
  const n = G.node, path = pathOf(G), leg = path.find((l) => n.t >= l.t0 - 1 && n.t <= l.t1) || (path[0]?.event === 'none' && path[0]);
  if (!leg) return null;
  const [x, y, vx, vy] = at(leg.o, n.t), r = hypot(x, y), V = hypot(vx, vy) || 1, out = [x / r, y / r];
  const pro = [vx / V, vy / V];
  let side = [pro[1], -pro[0]]; // square to the path, on the side facing away from the world
  if (side[0] * out[0] + side[1] * out[1] < 0) side = [-side[0], -side[1]];
  return { id: leg.id, x, y, vx, vy, dv: [pro[0] * n.pro + side[0] * n.rad, pro[1] * n.pro + side[1] * n.rad] };
}
function aim(G) {
  const v = G.v, V = hypot(v.vx, v.vy), up = atan2(v.y, v.x) - PI / 2, dir = atan2(v.vy, v.vx) - PI / 2;
  if (G.hold === 'pro') return V > 1 ? dir : up;
  if (G.hold === 'climb') return up - lean(G);
  if (G.hold === 'land') { // brake sideways, but keep enough push underneath not to drop too fast
    const b = BODIES[G.body], r = hypot(v.x, v.y), side = (v.vx * v.y - v.vy * v.x) / r, down = -(v.vx * v.x + v.vy * v.y) / r, { a } = power(G);
    if (abs(side) > 6 && a) {
      const calm = sqrt(max(0, a - b.g) * max(0, ground(G) - 20) * 0.7), lift = clamp(max(down / V, (b.g - side * side / r + 0.5 * (down - calm)) / a), 0, 0.96);
      return up + sign(side) * Math.acos(lift);
    }
  }
  if (G.hold === 'retro' || G.hold === 'land') return V < 4 && ground(G) < 1500 ? up : V > 0.5 ? dir + PI : null;
  if (G.hold === 'burn') { const d = burnVector(G); return d && hypot(...d) > 0.05 ? atan2(d[1], d[0]) - PI / 2 : null; }
  if (G.hold === 'up') return up;
  return null;
}
/** How far to lean over while climbing: gently through air, quickly where there is none. */
function lean(G) {
  const b = BODIES[G.body];
  return b.atm ? 1.45 * sqrt(clamp((altitude(G) - 500) / (b.atm * 0.73), 0, 1)) : 1.35 * clamp((ground(G) - 60) / 250, 0, 1);
}
/** True when the Land autopilot can take over: coming down on solid ground with an engine that can stop the ship. */
export function canLand(G) {
  const v = G.v, b = BODIES[G.body];
  if (G.over || v.landed || b.gas || !G.started) return false;
  const o = orbitFrom(b.mu, v.x, v.y, v.vx, v.vy, G.t);
  return o.rp < b.R && v.vx * v.x + v.vy * v.y < 0 && power(G).a > b.g * 1.4;
}
/** Works the throttle for the Climb and Land autopilots. */
function pilot(G) {
  const v = G.v, b = BODIES[G.body];
  if (G.hold === 'climb' && G.thr && !v.landed) {
    const o = orbitFrom(b.mu, v.x, v.y, v.vx, v.vy, G.t);
    if (o.hyp || o.ra > b.low + max(4000, b.atm * 0.5)) { G.thr = 0; G.hold = 'pro'; say(G, 'High enough. Coast up, then use Round orbit (high) on the map.'); }
  }
  if (G.hold !== 'land') return;
  if (v.landed) { G.thr = 0; G.hold = 'steady'; return; }
  const r = hypot(v.x, v.y), h = max(0, ground(G) - v.cy + lowEdge(v) * CELL), down = -(v.vx * v.x + v.vy * v.y) / r, V = hypot(v.vx, v.vy), { a } = power(G);
  if (h < 3000) v.legs = true;
  if (!a) { G.thr = 0; return; }
  const best = 0.8 * sqrt(2 * max(0, 0.75 * a - b.g) * h) + 2;
  G.thr = down < 0.3 && V < 4 ? 0 : V > best ? 1 : h < 30 && V > 2.5 ? min(1, b.g / a) : 0;
  if (v.touching) G.thr = 0;
}
/** Turning force from gyros, engine gimbals and fins, given what is wanted. */
function steer(G, v, dt, push, q, disturb) {
  let T = 0;
  for (const p of v.parts) T += PARTS[p.type].torque || 0;
  for (const { F, arm } of push) T += F * 0.09 * abs(arm);
  T += min(q, 20000) * v.parts.filter((p) => p.type === 'fin').length * 1.2;
  if (!v.root) return 0;
  const most = min(T / v.I, 2.5);
  let want;
  if (G.turn) want = clamp((G.turn * 1.1 - v.av) * 4, -most, most);
  else {
    if (G.hold === 'off') return 0;
    const goal = aim(G);
    let rate = 0;
    if (goal !== null) { const err = wrap(goal - v.ang); rate = sign(err) * min(abs(err) * 1.6, sqrt(most * abs(err)), 1.2); }
    want = clamp((rate - v.av) * 5, -most, most);
  }
  return clamp(want * v.I - disturb, -T, T);
}

/* ---- One small step of real physics ---- */
function step(G, v, dt) {
  const b = BODIES[G.body], mine = v === G.v, r = hypot(v.x, v.y), alt = r - b.R, rho = density(b, alt);
  const c = cos(v.ang), s = sin(v.ang), theta = atan2(v.y, v.x), high = alt - terrain(b, theta);
  let fx = 0, fy = 0, tq = 0;
  // Engines
  const fire = firing(v, mine ? G.thr : 0, G.opts), thick = min(1, rho / 1.2), push = [];
  let Fsum = 0;
  for (const e of fire) {
    const F = e.P.thrust * e.k * (e.P.vac - (e.P.vac - e.P.sea) * thick) / e.P.vac, ax = (e.p.x + e.p.w / 2) * CELL - v.cx, ay = e.p.y * CELL - v.cy;
    Fsum += F; tq += ax * F; push.push({ F, arm: ay });
    if (!G.opts.fuel || e.P.solid) { const use = min(e.fuel, F && e.P.thrust * e.k / e.P.vac / G0 * dt); for (const p of e.from) p.fuel = max(0, p.fuel - use * (p.fuel / e.fuel)); }
  }
  fx += -s * Fsum; fy += c * Fsum;
  if (mine && Fsum && G.node) spend(G, -s * Fsum / v.mass * dt, c * Fsum / v.mass * dt, Fsum / v.mass * dt);

  // Air
  const V = hypot(v.vx, v.vy);
  let q = 0, spin = 0;
  v.glow = 0;
  if (rho > 0) {
    const bx = v.vx * c + v.vy * s, by = -v.vx * s + v.vy * c; // speed as the ship feels it
    q = 0.5 * rho * V * V;
    if (v.panels && q > 5000) { v.panels = false; if (mine) say(G, 'Too windy. Panels folded away.'); }
    const X = v.air[bx > 0 ? 'right' : 'left'], Y = v.air[by > 0 ? 'up' : 'down'], k = 0.5 * rho;
    let dx = -k * X.A * bx * (abs(bx) + 0.25 * abs(by)), dy = -k * Y.A * by * abs(by);
    dx = clamp(dx, -abs(bx) * v.mass / dt / 4, abs(bx) * v.mass / dt / 4);
    fx += dx * c - dy * s; fy += dx * s + dy * c;
    spin += -(X.y - v.cy) * dx + (Y.x - v.cx) * dy;
    tq += spin;
    v.av *= 1 - min(0.5, rho * V * X.A * v.size * v.size * 0.06 / v.I * dt);
    for (const p of v.parts) if (p.chute) {
      if (p.chute === 1 && q < 9000 && rho > 0.0008) { p.chute = 2; p.open = 0; }
      if (p.chute === 2) {
        const goal = high < 900 ? 1 : 0.18;
        p.open += clamp(goal - p.open, -dt, dt * (p.open < 0.18 ? 0.3 : 0.35));
        const area = 850 * p.open ** 3, F = min(k * area * V * V, v.mass * V / dt / 6, v.mass * 90);
        const [ox, oy] = offset(v, p.x + p.w / 2, p.y + p.h), ux = V ? -v.vx / V : 0, uy = V ? -v.vy / V : 0;
        fx += F * ux; fy += F * uy; tq += (ox * uy - oy * ux) * F;
        v.av *= 1 - min(0.3, 1.5 * p.open * dt);
      }
    }
    // Heat: the side facing the wind takes it, everything behind stays cool
    const heat = 0.058 * V ** 1.5 * rho ** 0.25, front = abs(by) > abs(bx) ? Y.faces : X.faces;
    v.glow = clamp((heat - 420) / 900, 0, 1);
    v.windX = V ? v.vx / V : 0; v.windY = V ? v.vy / V : 0;
    if (!G.opts.heat) for (const p of v.parts) {
      p.heat += ((front.has(p) ? 290 + heat : 290) - p.heat) * dt / (p.type === 'shield' ? 9 : 6);
      if (p.heat > PARTS[p.type].hot) p.dead = 'burned up';
    }
  } else for (const p of v.parts) if (p.heat > 291) p.heat += (290 - p.heat) * dt / 12;

  // Ground
  let touching = 0, hard = 0;
  if (high < v.size + 12) {
    const pts = [], wet = isWater(b, theta);
    for (const p of v.parts) {
      const P = PARTS[p.type];
      if (P.wheel) pts.push([p, p.x + p.w / 2, p.y, true], [p, p.x, p.y + p.h / 2], [p, p.x + p.w, p.y + p.h / 2]);
      else if (P.leg && p.open > 0.8) pts.push([p, p.flip ? p.x - 2.5 : p.x + 3.5, p.y - 4]);
      else for (const [i, j] of [[0, 0], [p.w, 0], [0, p.h], [p.w, p.h]]) pts.push([p, p.x + i, p.y + j]);
    }
    const hits = [];
    for (const [p, i, j, roll] of pts) {
      const [ox, oy] = offset(v, i, j), x = v.x + ox, y = v.y + oy, d = b.R + terrain(b, atan2(y, x)) - hypot(x, y);
      if (d > 0) hits.push([p, ox, oy, d, roll]);
    }
    const nx = v.x / r, ny = v.y / r; // near enough to "up" for something this small
    for (const [p, ox, oy, d, roll] of hits) {
      const wx = v.vx - v.av * oy, wy = v.vy + v.av * ox, vn = wx * nx + wy * ny, vt = wx * ny - wy * nx;
      if (-vn > PARTS[p.type].tol * (wet ? 1.7 : 1) && !G.opts.crash) { p.dead = 'crashed'; hard = max(hard, -vn); continue; }
      const N = max(0, v.mass * (150 * min(d, 1.5) - 15 * vn)) / hits.length;
      let f = clamp(-vt * v.mass * 12 / hits.length, -0.9 * N, 0.9 * N);
      if (roll) { // a wheel: it drives when told to, and holds still otherwise
        const go = mine && !G.over ? -G.turn : 0, want = go * (v.charge > 0 || G.opts.fuel ? 14 : 1.5), most = min(0.6 * N, v.mass * 4 / hits.length);
        f = clamp((want - vt) * v.mass * (go ? 2.5 : 6) / hits.length, -most, most);
        v.grip = 0.25; v.roll += vt * dt / v.wheels;
      }
      const gx = nx * N + ny * f, gy = ny * N - nx * f;
      fx += gx; fy += gy; tq += ox * gy - oy * gx; touching++;
    }
  }
  if (v.grip > 0) { v.grip -= dt; if (mine) { v.driven += hypot(v.vx, v.vy) * dt; if (G.turn) { v.drove = true; G.started = true; if (!G.opts.fuel) { const was = v.charge; v.charge = max(0, v.charge - dt / max(20, v.cells)); if (was && !v.charge) say(G, 'Battery flat, so it can only crawl. Open solar panels to charge it.'); } } } }
  if (v.rolls && mine && high < 200 && !(G.turn && !(v.grip > 0)) && has(v, 'command')) { // suspension keeps a rover level, and it lands on its wheels after a jump
    const tilt = wrap(v.ang - theta + PI / 2);
    if (abs(tilt) < 1.2 && !Fsum) tq += clamp(-tilt * 14 - v.av * 6, -9, 9) * v.I;
  }
  v.loft = touching ? 0 : (v.loft || 0) + dt;
  if (v.loft > 1.5) v.drove = false;
  if (mine && !(v.grip > 0)) tq += steer(G, v, dt, push, q, tq * (touching ? 0 : 1));
  const g = b.mu / (r * r * r);
  v.vx += (fx / v.mass - g * v.x) * dt; v.vy += (fy / v.mass - g * v.y) * dt;
  v.x += v.vx * dt; v.y += v.vy * dt;
  v.av = clamp(v.av + tq / v.I * dt, -8, 8); v.ang += v.av * dt;
  if (touching && resting(v) && Fsum < v.mass * b.g) v.still += dt; else v.still = 0;
  v.touching = touching;
  weigh(v);

  foldOut(v, dt);
  const dead = v.parts.filter((p) => p.dead);
  if (dead.length) {
    if (hard) { const up = (v.vx * v.x + v.vy * v.y) / r; if (up < 0) { v.vx -= 0.2 * up * v.x / r; v.vy -= 0.2 * up * v.y / r; } }
    wreck(G, v, dead);
  }
  if (b.gas && alt < b.atm * 0.05 && v.parts.length) wreck(G, v, [...v.parts], 'crushed');
}
const resting = (v) => hypot(v.vx, v.vy) < 0.25 && abs(v.av) < 0.03;

function wreck(G, v, dead, why) {
  for (const p of dead) {
    const [ox, oy] = offset(v, p.x + p.w / 2, p.y + p.h / 2);
    G.events.push({ type: 'boom', x: v.x + ox, y: v.y + oy, vx: v.vx, vy: v.vy, size: max(p.w, p.h) * CELL + p.fuel / 9000, part: p.type });
    if (v === G.v) G.last = { part: PARTS[p.type].name, why: why || p.dead };
  }
  v.parts = v.parts.filter((p) => !dead.includes(p));
  if (v.parts.length) G.debris.push(...split(v));
  if (v === G.v && !v.parts.some((p) => PARTS[p.type].command) && !G.over) { G.over = true; G.thr = 0; G.events.push({ type: 'lost' }); }
}
/** Starts the planned burn. Long burns along the path are judged by the orbit they reach, not just the push given. */
function lock(G) {
  const n = G.node, s = nodeState(G);
  if (!s) return false;
  const size = hypot(...s.dv) || 1;
  n.vec = [...s.dv]; n.dir = [s.dv[0] / size, s.dv[1] / size]; n.given = 0; n.size = size;
  if (s.id === G.body && abs(n.rad) < 0.1 * abs(n.pro)) n.goal = ((s.vx + s.dv[0]) ** 2 + (s.vy + s.dv[1]) ** 2) / 2 - BODIES[G.body].mu / hypot(s.x, s.y);
  return true;
}
/** Takes what the engines just did off the planned burn. */
function spend(G, dx, dy, dv) {
  const n = G.node, v = G.v;
  if (!n.vec) {
    const need = burnVector(G), { a } = power(G);
    if (!need || !a || G.t < n.t - hypot(...need) / a - 60 || !lock(G)) return;
  }
  n.given += dv;
  if (n.goal !== undefined) {
    const V = hypot(v.vx, v.vy), left = (n.goal - V * V / 2 + BODIES[G.body].mu / hypot(v.x, v.y)) / V * sign(n.pro);
    n.vec = [n.dir[0] * max(0, left), n.dir[1] * max(0, left)];
    if (left < max(0.05, dv / 2) || n.given > n.size * 1.3 + 5) finish(G);
    return;
  }
  const before = hypot(...n.vec);
  n.vec[0] -= dx; n.vec[1] -= dy;
  const after = hypot(...n.vec);
  if (after < max(0.15, dv) || (before < 5 && after > before)) finish(G);
}
function finish(G) {
  const wasAuto = G.auto;
  G.node = null; G.auto = false;
  if (wasAuto) G.thr = 0;
  if (G.hold === 'burn') G.hold = 'steady';
  G.path = null;
  G.events.push({ type: 'burned' });
}

/* ---- Buttons ---- */
export function stage(G) {
  const v = G.v, go = G.over ? null : nextStage(v.secs);
  if (!go) return null;
  G.started = true;
  if (go.drop.length) detach(G, go.drop);
  for (const p of go.light) { p.on = p.used = true; }
  for (const p of go.chutes) p.chute = 1;
  if (go.light.length && !G.thr && go.drop.length === 0 && v.landed) G.thr = 1;
  G.path = null;
  return go;
}
function detach(G, secs) {
  const v = G.v, gone = new Set(), grab = (s) => { for (const p of s.parts) gone.add(p); s.kids.forEach(grab); };
  secs.forEach(grab);
  const groups = [], left = new Set(gone);
  link(v.parts.filter((p) => gone.has(p)));
  while (left.size) { const g = flood([...left][0]); for (const p of g) left.delete(p); groups.push(g); }
  for (const g of [...groups]) { // a fairing comes away as two halves
    const s = [...g][0];
    if (g.size > 1 || !PARTS[s.type].shroud) continue;
    const halves = [0, 1].map((k) => ({ ...s, type: 'shell', w: s.w / 2, x: s.x + k * s.w / 2, flip: !k }));
    groups.splice(groups.indexOf(g), 1, ...halves.map((h) => new Set([h])));
    v.parts = [...v.parts.filter((p) => p !== s), ...halves];
    for (const h of halves) gone.add(h);
  }
  const down = v.landed, below = secs.some((s) => s.below), out = groups.map((g) => piece(v, g)), bx = v.cx, c = cos(v.ang), s = sin(v.ang);
  v.parts = v.parts.filter((p) => !gone.has(p));
  rebuild(v);
  for (const d of out) { // push the pieces clear
    const side = d.cx - bx, sx = abs(side) > 0.8 || d.parts[0].type === 'shell' ? sign(side) * 4 : 0, sy = sx ? -1 : d.cy < v.cy ? -2 : 2;
    d.vx += sx * c - sy * s; d.vy += sx * s + sy * c;
    if (sx) d.av -= sign(sx) * 0.25;
    d.legs = v.legs;
    d.name = null; d.thr = 0;
    if (BODIES[G.body].atm) for (const p of d.parts) if (PARTS[p.type].chute && has(d, 'command')) p.chute ||= 1;
    G.debris.push(d);
  }
  G.started = true;
  v.landed = down && !below;
  if (!down) return;
  const room = (d) => (wideOf(v) + wideOf(d)) / 2 + 1.5, rover = out.find((d) => d.wheels && has(d, 'command'));
  if (rover) { // lowered to the ground beside the lander, ready to drive
    setDown(G, rover, room(rover));
    G.debris = G.debris.filter((d) => d !== rover && d.parts[0].type !== 'shell'); // clear the way
    const c = record(G, rover);
    G.events.push({ type: 'parked', craft: c });
    if (takeOver(G, c)) G.events.push({ type: 'switched', text: 'Rover down! Hold the arrow buttons to drive.' });
  } else if (v.wheels && below) { G.debris = G.debris.filter((d) => d.parts[0].type !== 'shell'); setDown(G, v, max(...out.map(room))); G.events.push({ type: 'switched', text: 'Rover down! Hold the arrow buttons to drive.' }); }
}
const wideOf = (v) => (max(...v.parts.map((p) => p.x + p.w)) - min(...v.parts.map((p) => p.x))) * CELL;
/** Tapping a part in flight: engines switch, chutes open, separators split, legs fold. */
export function poke(G, p) {
  const P = PARTS[p.type];
  if (P.engine) { if (P.solid && p.on) return `${P.name} can't be stopped`; p.on = !p.on; p.used = true; G.path = null; return `${P.name} ${p.on ? 'on' : 'off'}`; }
  if (P.chute) { if (p.chute) return 'Parachute already out'; p.chute = 1; return 'Parachute ready'; }
  if (P.leg) { G.v.legs = !G.v.legs; return G.v.legs ? 'Legs out' : 'Legs in'; }
  if (P.fold) { G.v.panels = !G.v.panels; return G.v.panels ? 'Panels out' : 'Panels in'; }
  if (P.tool) return measure(G, P.tool);
  if (P.sep && p.sec?.parent) { detach(G, [p.sec]); G.path = null; return 'Separated'; }
  return P.name;
}

/* ---- Time ---- */
export function pathOf(G) {
  if (!G.path) { const v = G.v; G.path = predict(G.body, v.x, v.y, v.vx, v.vy, G.t, { target: G.target }); G.pathAt = G.t; }
  return G.path;
}
const settled = (G) => G.v.landed && !driving(G) && (() => { let F = 0; for (const e of firing(G.v, G.thr, G.opts)) F += e.P.thrust * e.k * (e.P.vac - (e.P.vac - e.P.sea) * min(1, density(BODIES[G.body], altitude(G)) / 1.2)) / e.P.vac; return F < G.v.mass * BODIES[G.body].g * 1.01; })();
/** True when time can run fast: resting on the ground, or coasting in space. */
export const canWarp = (G) => !G.over && (settled(G) ? !thrusting(G) : !thrusting(G) && hypot(G.v.x, G.v.y) >= BODIES[G.body].low);
export function setWarp(G, i) {
  G.warp = clamp(i, 0, WARPS.length - 1);
  if (WARPS[G.warp] > PHYSICS_WARP && !canWarp(G)) { G.warp = WARPS.indexOf(PHYSICS_WARP); return false; }
  return true;
}

export function advance(G, real) {
  if (G.auto) autoBurn(G);
  if (WARPS[G.warp] > PHYSICS_WARP && !canWarp(G)) G.warp = 0;
  if (G.warpTo !== null) { // slow down smoothly before the moment we want
    const left = G.warpTo - G.t;
    if (left <= 0.02 || !canWarp(G)) { G.warpTo = null; G.warp = 0; } else { let i = 0; while (i < WARPS.length - 1 && WARPS[i + 1] * 0.9 < left) i++; G.warp = i; }
  }
  let left = real * WARPS[G.warp], guard = 0;
  const began = G.t;
  if (WARPS[G.warp] > PHYSICS_WARP) settleDebris(G), G.debris = [];
  while (left > 1e-9 && guard++ < 400) {
    pilot(G);
    const v = G.v, b = BODIES[G.body];
    if (v.parts.length && settled(G)) {
      const dt = min(left, thrusting(G) ? 0.05 : Infinity, G.warpTo === null ? Infinity : max(0.001, G.warpTo - G.t));
      for (const { p, P, k, from, fuel } of firing(v, G.thr, G.opts)) if (!G.opts.fuel) { const use = min(fuel, P.thrust * k / P.vac / G0 * dt); for (const q of from) q.fuel = max(0, q.fuel - use * q.fuel / fuel); }
      v.vx = v.vy = v.av = 0; v.glow = 0;
      for (const p of v.parts) p.heat = 290;
      foldOut(v, dt);
      if (unfolding(v)) v.landed = false;
      G.t += dt; left -= dt;
      stepDebris(G, min(dt, 0.1));
      continue;
    }
    if (v.landed) { v.landed = false; v.still = 0; }
    if (!thrusting(G) && hypot(v.x, v.y) >= b.low && v.parts.length) {
      const leg = pathOf(G)[0];
      let t = min(G.t + left, leg.t1, G.warpTo ?? Infinity);
      if (WARPS[G.warp] <= PHYSICS_WARP) t = min(t, G.t + 0.04);
      const dt = max(0, t - G.t);
      [v.x, v.y, v.vx, v.vy] = at(leg.o, t);
      if (WARPS[G.warp] <= PHYSICS_WARP) { v.av += steer(G, v, dt, [], 0, 0) / v.I * dt; v.ang += v.av * dt; } else { v.av = 0; const goal = aim(G); if (goal !== null) v.ang = goal; }
      for (const p of v.parts) p.heat += (290 - p.heat) * min(1, dt / 12);
      foldOut(v, dt);
      v.glow = 0; v.touching = 0;
      G.t = t; left -= dt;
      stepDebris(G, dt);
      if (t >= leg.t1) {
        if (leg.event === 'exit' || leg.event === 'enter') {
          settleDebris(G); G.debris = [];
          const q = bodyAt(BODIES[leg.event === 'exit' ? leg.id : leg.next], t), k = leg.event === 'exit' ? 1 : -1;
          v.x += k * q[0]; v.y += k * q[1]; v.vx += k * q[2]; v.vy += k * q[3];
          G.body = leg.next; G.events.push({ type: 'enter', id: leg.next });
          if (G.warpTo === null || G.warpTo - t < 1) { G.warp = min(G.warp, 4); left = min(left, 1); }
        } else if (leg.event === 'low') { v.x -= v.x / hypot(v.x, v.y) * 0.5; v.y -= v.y / hypot(v.x, v.y) * 0.5; if (G.warp > 2 || G.warpTo !== null) { G.warp = 0; G.warpTo = null; left = 0; } }
        G.path = null;
      }
      continue;
    }
    // Powered or low flight, in small steps
    if (WARPS[G.warp] > PHYSICS_WARP) { G.warp = 0; left = min(left, 0.02); }
    const dt = min(left, v.parts.length && ground(G) < v.size + 30 ? 0.01 : 0.02);
    if (v.parts.length) step(G, v, dt);
    G.t += dt; left -= dt;
    stepDebris(G, dt);
    G.path = G.path && G.t - G.pathAt < 0.25 * WARPS[G.warp] && hypot(v.x, v.y) < b.low ? G.path : (thrusting(G) && G.t - G.pathAt < 0.25 * WARPS[G.warp]) ? G.path : null;
    if (v.still > 0.7 && v.parts.length && !G.over) { v.landed = true; v.vx = v.vy = v.av = 0; if (!v.drove) G.events.push({ type: 'landed', id: G.body, wet: isWater(b, atan2(v.y, v.x)) }); }
  }
  if (G.v.cells) G.v.charge = clamp(G.v.charge + making(G) * (G.t - began) / G.v.cells, 0, 1);
  milestones(G);
}
function stepDebris(G, dt) {
  if (!G.debris.length) return;
  for (const d of G.debris) {
    d.age += dt;
    if (d.still < 0.7) { for (let k = dt; k > 1e-6; k -= 0.02) if (d.parts.length) step(G, d, min(k, 0.02)); }
  }
  const far = (d) => hypot(d.x - G.v.x, d.y - G.v.y) > 30000, ships = G.debris.filter((d) => d.parts.length && has(d, 'command'));
  settleDebris(G, ships.filter((d) => far(d) || d.still >= 0.7 || (d.age > 4 && steady(G, d))));
  G.debris = [...G.debris.filter((d) => d.parts.length && !has(d, 'command') && d.age < 180 && !far(d)).slice(-14), ...G.debris.filter((d) => d.parts.length && has(d, 'command'))];
}
export function autoBurn(G) {
  const n = G.node;
  if (!n) { G.auto = false; return; }
  const need = burnVector(G), { a, ve } = power(G);
  if (!need) return;
  const dv = hypot(...need);
  if (!a) { G.thr = 0; if (G.t > n.t - 20) { G.auto = false; say(G, 'No engine running. Press Stage, then try again.'); } return; }
  const long = G.v.mass * ve / (a * G.v.mass) * (1 - Math.exp(-dv / ve)), start = n.t - long / 2;
  G.hold = 'burn';
  if (G.t < start - 25) { if (G.warpTo === null) G.warpTo = start - 20; return; }
  const off = abs(wrap(atan2(need[1], need[0]) - PI / 2 - G.v.ang));
  if (G.t >= start && (off < 0.06 || (n.vec && dv < 3))) { if (n.vec || lock(G)) G.thr = clamp(dv / (a * 0.8), 0.01, 1); } else G.thr = 0;
}

/* ---- Logbook ---- */
export const GOALS = [
  ['space', 'Reach space', 'Climb above 30 km'],
  ['orbit', 'Orbit Earth', 'Stay up without engines'],
  ['home', 'Home from orbit', 'Land safely after orbiting'],
  ['moon', 'Moon visit', 'Enter the Moon\'s pull'],
  ['moonland', 'Moon landing', 'Touch down in one piece'],
  ['moonback', 'There and back', 'Return from the Moon\'s surface'],
  ['deep', 'Deep space', 'Leave Earth behind for the Sun'],
  ['marsland', 'Mars landing', 'Touch down on Mars'],
  ['marsback', 'Red planet return', 'Come home from Mars'],
  ['venus', 'Under the clouds', 'Land on Venus'],
  ['mercury', 'Sun-scorched', 'Land on Mercury'],
  ['jupiter', 'King of planets', 'Reach Jupiter'],
  ['europa', 'Ice walker', 'Land on Europa'],
  ['saturn', 'Ring view', 'Reach Saturn'],
  ['titan', 'Orange sky', 'Land on Titan'],
  ['edge', 'Edge of the map', 'Reach Neptune'],
  ['sat', 'Eye in the sky', 'Leave a working satellite around Earth'],
  ['relay', 'Far-off friend', 'Leave a working satellite around another world'],
  ['net', 'Full network', 'Have three working satellites around Earth'],
  ['drive', 'Out for a drive', 'Drive a rover 500 m on another world'],
];
function milestones(G) {
  if (G.over || !G.v.parts.length) return;
  const been = G.been, on = G.v.landed && G.started, id = G.body, done = (k) => { if (!been[k]) { been[k] = true; G.events.push({ type: 'goal', id: k }); } };
  if (id === 'Earth') {
    if (altitude(G) > 30000) done('space');
    if (!been.orbit && altitude(G) > 30000) { const v = G.v, o = orbitFrom(BODIES.Earth.mu, v.x, v.y, v.vx, v.vy, G.t); if (!o.hyp && o.rp > BODIES.Earth.low && o.ra < BODIES.Earth.soi) done('orbit'); }
    if (on && been.orbit) done('home');
    if (on && been.moonland) done('moonback');
    if (on && been.marsland) done('marsback');
  }
  if (id === 'Sun') done('deep');
  if (G.v.driven > 500 && id !== 'Earth') done('drive');
  const visit = { Moon: 'moon', Jupiter: 'jupiter', Saturn: 'saturn', Neptune: 'edge' }[id], land = { Moon: 'moonland', Mars: 'marsland', Venus: 'venus', Mercury: 'mercury', Europa: 'europa', Titan: 'titan' }[id];
  if (visit) done(visit);
  if (on && land) done(land);
}
