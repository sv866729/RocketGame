// Two-body orbits, and the chain of orbits a ship will follow from one world to another.
import { BODIES, bodyAt } from './bodies.js';

const TAU = 2 * Math.PI, mod = (x, n) => ((x % n) + n) % n;
const { sqrt, sin, cos, sinh, cosh, abs, atan2, acos, asinh, acosh, min, max, hypot } = Math;

/** Orbit through a position and velocity at time t. */
export function orbitFrom(mu, x, y, vx, vy, t) {
  const r = hypot(x, y), h = x * vy - y * vx, rv = x * vx + y * vy;
  let inv = 2 / r - (vx * vx + vy * vy) / mu;
  if (abs(inv) * r < 1e-9) inv = 1e-9 / r; // an exact escape orbit: treat as a very long ellipse
  const a = 1 / inv, ex = vy * h / mu - x / r, ey = -vx * h / mu - y / r;
  const s = h < 0 ? -1 : 1, hyp = a < 0, n = sqrt(mu / abs(a) ** 3), w = atan2(ey, ex);
  let e = sqrt(max(0, 1 - h * h / (mu * a))), M0;
  if (hyp) {
    e = max(e, 1 + 1e-12);
    const H = asinh(rv / sqrt(mu * -a) / e);
    M0 = e * sinh(H) - H;
  } else {
    e = min(e, 1 - 1e-12);
    let E;
    if (e < 1e-3) { // near-circular: use the angle, which stays exact
      const nu = s * (atan2(y, x) - w);
      E = atan2(sqrt(1 - e * e) * sin(nu), e + cos(nu));
    } else E = atan2(rv / sqrt(mu * a), 1 - r / a);
    M0 = E - e * sin(E);
  }
  return { mu, a, e, w, s, n, hyp, M0, t0: t, rp: a * (1 - e), ra: hyp ? Infinity : a * (1 + e), T: hyp ? Infinity : TAU / n, cw: cos(w), sw: sin(w), b: abs(a) * sqrt(abs(1 - e * e)) };
}
/** Position and velocity for an eccentric (or hyperbolic) anomaly. */
export function atAnomaly(o, E) {
  let px, py, qx, qy;
  if (o.hyp) {
    const A = -o.a, c = cosh(E), z = sinh(E), d = o.n / (o.e * c - 1);
    px = A * (o.e - c); py = o.b * z; qx = -A * z * d; qy = o.b * c * d;
  } else {
    const c = cos(E), z = sin(E), d = o.n / (1 - o.e * c);
    px = o.a * (c - o.e); py = o.b * z; qx = -o.a * z * d; qy = o.b * c * d;
  }
  py *= o.s; qy *= o.s;
  return [px * o.cw - py * o.sw, px * o.sw + py * o.cw, qx * o.cw - qy * o.sw, qx * o.sw + qy * o.cw];
}
export function anomalyAt(o, t) {
  let M = o.M0 + o.n * (t - o.t0);
  if (o.hyp) {
    let H = asinh(M / o.e);
    for (let i = 0; i < 60; i++) {
      const d = (o.e * sinh(H) - H - M) / (o.e * cosh(H) - 1);
      H -= max(-2, min(2, d));
      if (abs(d) < 1e-13 * max(1, abs(H))) break;
    }
    return H;
  }
  const turns = Math.round(M / TAU) * TAU;
  M -= turns;
  let E = o.e < 0.8 ? M + o.e * sin(M) : (M < 0 ? -Math.PI : Math.PI);
  for (let i = 0; i < 60; i++) {
    const d = (E - o.e * sin(E) - M) / (1 - o.e * cos(E));
    E -= d;
    if (abs(d) < 1e-14) break;
  }
  return E + turns;
}
export const at = (o, t) => atAnomaly(o, anomalyAt(o, t));
export const timeOf = (o, E) => o.t0 + ((o.hyp ? o.e * sinh(E) - E : E - o.e * sin(E)) - o.M0) / o.n;

/** Next time after t that the orbit crosses a radius, going out (1) or in (-1). */
export function crossing(o, r, dir, t) {
  if (r < o.rp || r > o.ra) return Infinity;
  const c = (1 - r / o.a) / o.e;
  if (o.hyp) {
    const when = timeOf(o, dir * acosh(max(1, c)));
    return when >= t ? when : Infinity;
  }
  const when = timeOf(o, dir * acos(max(-1, min(1, c))));
  return t + mod(when - t, o.T);
}
export const nextPe = (o, t) => (o.hyp ? (timeOf(o, 0) >= t ? timeOf(o, 0) : Infinity) : t + mod(timeOf(o, 0) - t, o.T));
export const nextAp = (o, t) => (o.hyp ? Infinity : t + mod(timeOf(o, Math.PI) - t, o.T));

/** Looks along part of an orbit for the first world whose pull it falls into. */
function scan(body, o, t0, t1, target) {
  const kids = body.children.map((id) => BODIES[id]).filter((c) => c.id === target || (o.rp < c.a + c.soi && o.ra > c.a - c.soi));
  if (!kids.length) return {};
  const E0 = anomalyAt(o, t0), E1 = anomalyAt(o, t1);
  const quick = min(...kids.map((c) => TAU / c.n)), N = Math.round(min(2400, max(260, (t1 - t0) / quick * 40)));
  const last = kids.map(() => [Infinity, Infinity]), outside = kids.map(() => null);
  let hit = null, near = null, tp = t0, tpp = t0;
  const gap = (c, t) => { const p = at(o, t), q = bodyAt(c, t); return hypot(p[0] - q[0], p[1] - q[1]); };
  for (let i = 0; i <= N && !hit; i++) {
    const E = E0 + (E1 - E0) * i / N, t = i === N ? t1 : timeOf(o, E), p = atAnomaly(o, E);
    for (let k = 0; k < kids.length; k++) {
      const c = kids[k], q = bodyAt(c, t), d = hypot(p[0] - q[0], p[1] - q[1]), l = last[k];
      let low = null;
      if (i > 1 && l[1] <= l[0] && l[1] < d) { // passed a closest point: pin it down
        let lo = tpp, hi = t;
        for (let j = 0; j < 44; j++) {
          const m1 = lo + (hi - lo) * 0.382, m2 = lo + (hi - lo) * 0.618;
          if (gap(c, m1) < gap(c, m2)) hi = m2; else lo = m1;
        }
        low = [(lo + hi) / 2, gap(c, (lo + hi) / 2)];
      } else if (d < c.soi && outside[k] !== null) low = [t, d];
      if (low && c.id === target && (!near || low[1] < near.d)) near = { t: low[0], d: low[1] };
      if (low && low[1] < c.soi && outside[k] !== null) {
        let lo = outside[k], hi = low[0];
        for (let j = 0; j < 60; j++) { const m = (lo + hi) / 2; if (gap(c, m) > c.soi) lo = m; else hi = m; }
        if (!hit || hi < hit.t) hit = { t: hi, id: c.id };
      }
      if (d > c.soi) outside[k] = t;
      l[0] = l[1]; l[1] = d;
    }
    tpp = tp; tp = t;
  }
  return { hit, near };
}

/**
 * The path ahead with engines off: a list of legs, each around one body.
 * Every leg ends at t1 because of `event`: 'exit', 'enter', 'low' (air or ground) or 'none'.
 */
export function predict(id, x, y, vx, vy, t, { legs = 4, target = null } = {}) {
  const out = [];
  for (let i = 0; i < legs; i++) {
    const body = BODIES[id], o = orbitFrom(body.mu, x, y, vx, vy, t);
    let t1 = o.hyp ? t + 3e9 : t + o.T, event = 'none', next = null;
    const exit = body.parent ? crossing(o, body.soi, 1, t) : Infinity;
    if (exit < t1) { t1 = exit; event = 'exit'; next = body.parent; }
    const low = crossing(o, body.low, -1, t + 1e-6 * max(1, abs(t) * 1e-6));
    if (low < t1) { t1 = low; event = 'low'; next = null; }
    const { hit, near } = scan(body, o, t, t1, target);
    if (hit) { t1 = hit.t; event = 'enter'; next = hit.id; }
    out.push({ id, o, t0: t, t1, event, next, near: near && near.t <= t1 + 1 ? near : null, ground: event === 'low' ? crossing(o, body.R, -1, t) : Infinity });
    if (event === 'none' || event === 'low') break;
    [x, y, vx, vy] = at(o, t1);
    const shift = bodyAt(BODIES[event === 'exit' ? id : next], t1), k = event === 'exit' ? 1 : -1;
    x += k * shift[0]; y += k * shift[1]; vx += k * shift[2]; vy += k * shift[3];
    id = next; t = t1;
  }
  return out;
}
