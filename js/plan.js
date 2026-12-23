// Works out burns for the player: transfers to other worlds, trips home, circular orbits.
import { BODIES, bodyAt } from './bodies.js';
import { at, orbitFrom, predict, nextAp, nextPe, crossing } from './orbit.js';
import { pathOf } from './sim.js';

const TAU = 2 * Math.PI, mod = (x) => ((x % TAU) + TAU) % TAU, { sqrt, hypot, atan2, acos, PI, abs, max, min } = Math;

/** Nelder-Mead: walks downhill to the smallest value of f. */
function minimise(f, start, steps, rounds, good) {
  let pts = [start, ...steps.map((s, i) => start.map((x, k) => x + (k === i ? s : 0)))].map((x) => ({ x, y: f(x) }));
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  for (let n = 0; n < rounds; n++) {
    pts.sort((a, b) => a.y - b.y);
    if (pts[0].y < good) break;
    const worst = pts[pts.length - 1], rest = pts.slice(0, -1), mid = start.map((_, i) => rest.reduce((s, p) => s + p.x[i], 0) / rest.length);
    const probe = (k) => { const x = mix(mid, worst.x, k); return { x, y: f(x) }; };
    let p = probe(-1);
    if (p.y < pts[0].y) { const q = probe(-2); if (q.y < p.y) p = q; } else if (p.y >= rest[rest.length - 1].y) p = probe(p.y < worst.y ? -0.5 : 0.5);
    if (p.y < worst.y) pts[pts.length - 1] = p;
    else pts = pts.map((q, i) => { if (!i) return q; const x = mix(pts[0].x, q.x, 0.5); return { x, y: f(x) }; });
  }
  return pts.sort((a, b) => a.y - b.y)[0];
}
/** The path after a burn at time t from orbit o. */
export function afterBurn(id, o, t, pro, rad, target, legs = 4) {
  const [x, y, vx, vy] = at(o, t), V = hypot(vx, vy), p = [vx / V, vy / V];
  let s = [p[1], -p[0]];
  if (s[0] * x + s[1] * y < 0) s = [-s[0], -s[1]];
  return predict(id, x, y, vx + p[0] * pro + s[0] * rad, vy + p[1] * pro + s[1] * rad, t, { target, legs });
}
const entry = (b) => b.R + b.atm * 0.42; // deep enough to be caught by the air, shallow enough to survive
/** Closest pass to aim for: into the air at Earth, just above everything elsewhere. */
export const wanted = (b) => (b.id === 'Earth' ? entry(b) : b.gas ? b.R + b.atm * 1.5 : b.low + b.R * 0.12);
/** How far a path is from arriving nicely at the target. Lower is better. */
function miss(path, target) {
  const b = BODIES[target], i = path.findIndex((l) => l.id === target);
  if (i > 0) return abs(path[i].o.rp - wanted(b));
  const near = path.find((l) => l.near)?.near;
  return near ? b.soi + near.d : 1e13 - path.length * 1e12;
}
const fail = (text) => ({ error: text });
const settle = (G, best, f) => (best.y < f ? null : fail('That burn would miss. Get into a round orbit first, then try again.'));

export function planTransfer(G) {
  const here = BODIES[G.body], goal = BODIES[G.target], leg = pathOf(G)[0], o = leg.o;
  if (G.v.landed) return fail('Take off and get into orbit first.');
  if (G.body === G.target) return fail(`You're already at ${goal.id}. Use Circularize to stay.`);
  if (leg.event === 'low' && here.parent) return fail('Get into a stable orbit first.');
  if (goal.parent === here.id) {
    if (o.hyp || (here.id !== 'Sun' && o.e > 0.5)) return fail('Circularize your orbit first.');
    const r = o.a, half = PI * sqrt(((r + goal.a) / 2) ** 3 / here.mu), p = at(o, G.t), q = bodyAt(goal, G.t);
    const rate = o.s * TAU / o.T - goal.n, gap = atan2(q[1], q[0]) - atan2(p[1], p[0]) - (PI - goal.n * half);
    let wait = mod(rate > 0 ? gap : -gap) / abs(rate);
    if (wait < 60) wait += TAU / abs(rate);
    let best = null;
    for (const k of [0, 1]) {
      const t = G.t + wait + k * TAU / abs(rate), s = at(o, t), R = hypot(s[0], s[1]), dv = sqrt(here.mu * (2 / R - 2 / (R + goal.a))) - hypot(s[2], s[3]);
      const f = ([dt, pro]) => (t + dt < G.t + 20 ? 1e15 : miss(afterBurn(G.body, o, t + dt, pro, 0, G.target), G.target));
      const m = minimise(f, [0, dv], [o.T * 0.01, abs(dv) * 0.01 + 1], 110, 2000);
      if (!best || m.y < best.y) best = { y: m.y, node: { t: t + m.x[0], pro: m.x[1], rad: 0 } };
      if (best.y < goal.soi) break;
    }
    return settle(G, best, goal.soi) || { node: best.node };
  }
  const home = BODIES[here.parent];
  if (!home) return fail(`Pick ${goal.parent} first, then ${goal.id} once you arrive.`);
  if (goal.id !== here.parent && goal.parent !== here.parent) {
    return fail(goal.parent === 'Sun' ? `Leave ${here.id} for ${here.parent} first.` : `Travel to ${goal.parent} first, then on to ${goal.id}.`);
  }
  if (o.hyp || o.e > 0.5) return fail('Circularize your orbit first.');
  // Leaving this world's pull: burn so the escape path lines up with (or against) its own motion.
  const up = goal.id !== here.parent, r1 = here.a;
  const r2 = up ? goal.a : home.R + (home.gas ? home.atm * 2 : home.atm ? home.atm * 0.42 : home.R * 0.2 + home.top);
  let when = G.t + 60;
  if (up) {
    const half = PI * sqrt(((r1 + r2) / 2) ** 3 / home.mu), rate = here.n - goal.n;
    const gap = (goal.phase + goal.n * G.t) - (here.phase + here.n * G.t) - (PI - goal.n * half);
    when += mod(rate > 0 ? gap : -gap) / abs(rate);
  }
  const vinf = sqrt(home.mu * (2 / r1 - 2 / (r1 + r2))) - here.n * r1, r = o.a, e = 1 + r * vinf * vinf / here.mu;
  const heading = here.phase + here.n * when + PI / 2 + (vinf < 0 ? PI : 0), spot = heading - o.s * acos(-1 / e);
  const p = at(o, when), lag = mod(o.s * (spot - atan2(p[1], p[0]))) / TAU * o.T, t0 = when + lag, s = at(o, t0), R = hypot(s[0], s[1]);
  const dv0 = sqrt(vinf * vinf + 2 * here.mu / R) - hypot(s[2], s[3]);
  const f = ([dt, pro]) => {
    if (t0 + dt < G.t + 20) return 1e15;
    const path = afterBurn(G.body, o, t0 + dt, pro, 0, G.target);
    if (up) return miss(path, G.target);
    const i = path.findIndex((l) => l.id === here.parent);
    return i < 0 ? 1e12 : abs(path[i].o.rp - r2);
  };
  let best = null;
  for (const k of [0, 0.06, -0.06]) {
    const m = minimise(f, [k * o.T, dv0], [o.T * 0.02, dv0 * 0.02 + 1], 150, up ? 5000 : 200);
    if (!best || m.y < best.y) best = m;
    if (best.y < (up ? goal.soi : 2000)) break;
  }
  return settle(G, best, up ? goal.soi * 30 : 60000) || { node: { t: t0 + best.x[0], pro: best.x[1], rad: 0 } };
}

/** A small burn soon to turn a near miss into a good arrival. */
export function planFix(G) {
  const path = pathOf(G), leg = path[0], b = BODIES[G.target];
  if (G.v.landed) return fail('Take off first.');
  let f;
  const t = G.t + min(max(120, (leg.t1 - G.t) * 0.02), 20000), wait = t < leg.t1 ? t : G.t + (leg.t1 - G.t) / 2;
  if (G.target === leg.id) { // already here: fix how low we pass
    if (!leg.o.hyp && leg.event !== 'exit') return fail(`You're in orbit around ${b.id} already.`);
    f = ([p, r]) => { const q = afterBurn(G.body, leg.o, wait, p, r, G.target, 1)[0]; return abs(q.o.rp - wanted(b)) + 30 * hypot(p, r); };
  } else {
    if (!path.some((l) => l.near || l.id === G.target)) return fail(`This path never gets near ${b.id}. Use Transfer first.`);
    const parent = b.children.includes(leg.id);
    if (parent) return fail(`Use Transfer to head for ${b.id}.`);
    f = ([p, r]) => miss(afterBurn(G.body, leg.o, wait, p, r, G.target), G.target) + 30 * hypot(p, r);
  }
  const from = f([0, 0]), best = minimise(f, [0, 0], [3, 3], 160, 0);
  if (best.y > from * 0.9 && from < b.soi) return fail('Your path is already good.');
  if (best.y > from) return fail('No small fix found.');
  return { node: { t: wait, pro: best.x[0], rad: best.x[1] } };
}

/** Make the orbit round at its lowest or highest point. */
export function planCircle(G, where) {
  if (G.v.landed) return fail('Take off first.');
  const o = pathOf(G)[0].o, b = BODIES[G.body], exits = crossing(o, b.soi, 1, G.t) < Infinity && b.parent;
  const t = where === 'ap' && !exits ? nextAp(o, G.t) : nextPe(o, G.t);
  if (t === Infinity) return fail('The closest point is behind you.');
  const s = at(o, t), r = hypot(s[0], s[1]);
  if (r < b.low && b.parent) return fail(where === 'ap' ? 'Your highest point is still too low. Climb more first.' : 'Your lowest point is in the ground or air. Raise it first.');
  return { node: { t, pro: sqrt(b.mu / r) - hypot(s[2], s[3]), rad: 0 } };
}
