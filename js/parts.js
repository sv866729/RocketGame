// Every part in the yard, and how parts join together.
// Sizes are in grid cells (one cell is half a metre), mass in kg, thrust in newtons, isp in seconds.
export const CELL = 0.5;

const engine = (name, w, h, m, thrust, sea, vac, note) => ({ name, cat: 'engine', w, h, m, thrust: thrust * 1000, sea, vac, note, tol: 7, hot: 1700, top: 1, bottom: 1, engine: 1 });
export const PARTS = {
  capsule: { name: 'Crew capsule', cat: 'command', w: 4, h: 3, m: 1500, torque: 32000, tol: 11, hot: 1900, top: 1, bottom: 1, narrow: 2, command: 1, note: 'Seats three. Steers the ship.' },
  probe: { name: 'Probe core', cat: 'command', w: 2, h: 1, m: 150, torque: 6000, tol: 9, hot: 1300, top: 1, bottom: 1, side: 1, command: 1, note: 'Tiny robot brain. No crew.' },
  gyro: { name: 'Gyro', cat: 'command', w: 4, h: 1, m: 250, torque: 60000, tol: 8, hot: 1300, top: 1, bottom: 1, side: 1, wide: 1, note: 'Extra turning power.' },
  tank: { name: 'Fuel tank', cat: 'fuel', w: 4, h: 8, tol: 7, hot: 1250, top: 1, bottom: 1, side: 1, wide: 1, tall: 1, tank: 1, note: 'Change its width and height to suit.' },
  srb: { name: 'Cracker booster', cat: 'fuel', w: 2, h: 12, m: 700, solid: 5200, thrust: 170000, sea: 185, vac: 200, tol: 7, hot: 1600, top: 1, bottom: 1, side: 1, engine: 1, note: 'Solid fuel. Once lit, it burns until empty.' },
  srb2: { name: 'Bonfire booster', cat: 'fuel', w: 4, h: 18, m: 3200, solid: 30000, thrust: 850000, sea: 190, vac: 205, tol: 7, hot: 1600, top: 1, bottom: 1, side: 1, engine: 1, note: 'Big solid booster. No off switch.' },
  ember: engine('Ember', 2, 2, 250, 85, 205, 235, 'Small lift-off engine.'),
  blaze: engine('Blaze', 4, 3, 950, 360, 215, 240, 'All-round lift-off engine.'),
  furnace: engine('Furnace', 6, 4, 2300, 820, 220, 245, 'Heavy lift-off engine.'),
  inferno: engine('Inferno', 8, 5, 4300, 1600, 220, 245, 'For very big rockets.'),
  spark: engine('Spark', 2, 2, 120, 24, 100, 290, 'Small and efficient. Weak in thick air.'),
  beacon: engine('Beacon', 4, 3, 480, 95, 105, 300, 'Efficient space engine. Weak in thick air.'),
  lantern: engine('Lantern', 6, 4, 1300, 280, 110, 305, 'Large space engine. Weak in thick air.'),
  glow: engine('Glow ion drive', 2, 1, 180, 6, 5, 950, 'Sips fuel, pushes very gently.'),
  sep: { name: 'Separator', cat: 'structure', w: 4, h: 1, tol: 8, hot: 1500, top: 1, bottom: 1, wide: 1, side: 1, sep: 1, note: 'Splits the rocket between stages.' },
  sidesep: { name: 'Side separator', cat: 'structure', w: 1, h: 2, m: 60, tol: 8, hot: 1400, radial: 1, side: 1, sep: 1, note: 'Holds boosters on the side, then drops them.' },
  cone: { name: 'Nose cone', cat: 'structure', w: 4, h: 4, tol: 6, hot: 1700, bottom: 1, wide: 1, cone: 1, note: 'Cuts through the air.' },
  adapter: { name: 'Adapter', cat: 'structure', w: 6, h: 3, tw: 4, tol: 7, hot: 1300, top: 1, bottom: 1, wide: 1, taper: 1, note: 'Joins two different widths.' },
  strut: { name: 'Girder', cat: 'structure', w: 2, h: 4, tol: 9, hot: 1500, top: 1, bottom: 1, side: 1, wide: 1, tall: 1, note: 'Light frame for odd shapes.' },
  fin: { name: 'Fin', cat: 'structure', w: 2, h: 4, m: 80, tol: 6, hot: 1500, radial: 1, note: 'Keeps the nose pointing forward in air.' },
  chute: { name: 'Parachute', cat: 'landing', w: 2, h: 1, m: 100, tol: 8, hot: 1800, bottom: 1, chute: 1, note: 'Goes on top. Needs air to work.' },
  sidechute: { name: 'Side parachute', cat: 'landing', w: 1, h: 2, m: 100, tol: 8, hot: 1500, radial: 1, chute: 1, note: 'Goes on the side. Use them in pairs.' },
  leg: { name: 'Landing leg', cat: 'landing', w: 1, h: 4, m: 90, tol: 13, hot: 1400, radial: 1, leg: 1, note: 'Folds out and softens the landing.' },
  shield: { name: 'Heat shield', cat: 'landing', w: 4, h: 1, tol: 9, hot: 4200, top: 1, bottom: 1, wide: 1, note: 'Goes under the capsule for fast returns.' },
};
export const CATS = { command: 'Command', fuel: 'Fuel', engine: 'Engines', structure: 'Structure', landing: 'Landing' };

/** Empty mass; parts that change size get heavier with it. */
export function dryMass(p) {
  const s = PARTS[p.type], w = p.w * CELL, h = p.h * CELL;
  if (s.tank) return 85 * w * w * h + 20;
  switch (p.type) {
    case 'sep': return 25 * w * w;
    case 'cone': return 30 * w * w;
    case 'adapter': return 45 * w * w;
    case 'strut': return 40 * w * h;
    case 'shield': return 75 * w * w;
    case 'gyro': return 62 * w * w;
    default: return s.m;
  }
}
export const maxFuel = (p) => (PARTS[p.type].tank ? 600 * (p.w * CELL) ** 2 * p.h * CELL : PARTS[p.type].solid || 0);

export const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const face = (p, up) => {
  const s = PARTS[p.type], w = up ? p.tw ?? s.narrow ?? p.w : p.w;
  return [p.x + (p.w - w) / 2, p.x + (p.w + w) / 2];
};
/** How b is joined to a: 'above', 'below', 'side' or null. */
export function joined(a, b) {
  const A = PARTS[a.type], B = PARTS[b.type];
  for (const [lo, hi, L, U, name] of [[a, b, A, B, 'above'], [b, a, B, A, 'below']]) {
    if (lo.y + lo.h !== hi.y || !L.top || !U.bottom) continue;
    if (U.engine && !U.solid && !(L.sep || lo.type === 'strut')) continue; // exhaust needs a way out
    const [p, q] = face(lo, true), [r, s] = face(hi, false);
    if (Math.min(q, s) > Math.max(p, r)) return name;
  }
  if ((a.x + a.w === b.x || b.x + b.w === a.x) && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y)) {
    if (A.radial && B.radial) return null;
    if ((A.radial && B.side) || (B.radial && A.side)) return 'side';
    if (A.side && B.side && !A.sep && !B.sep) return 'side';
  }
  return null;
}
/** Width to match when putting something under a part: an engine counts as wide as the tank it hangs from. */
export function widthBelow(q, parts) {
  if (!PARTS[q.type].engine || PARTS[q.type].solid) return q.w;
  const above = parts.find((r) => r !== q && r.y === q.y + q.h && joined(q, r) === 'above');
  return above ? Math.max(q.w, above.w) : q.w;
}
/** The metal sleeve that closes the gap between a separator and what sits on it. It drops with the separator. */
export function sleeve(p, parts) {
  if (!PARTS[p.type].sep || PARTS[p.type].radial) return null;
  const q = parts.find((r) => r.y === p.y + p.h && joined(p, r) === 'above');
  if (!q || !((PARTS[q.type].engine && !PARTS[q.type].solid) || q.type === 'shield')) return null;
  const tw = widthBelow(q, parts), w = Math.max(p.w, tw), mid = q.x + q.w / 2;
  return { type: 'sleeve', x: mid - w / 2 - p.x, y: p.h, w, h: q.type === 'shield' ? 0.62 : q.h, bw: p.w, tw, solid: q.type === 'shield' };
}
/** Fills p.links for every part. */
export function link(parts) {
  for (const p of parts) p.links = [];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const how = joined(parts[i], parts[j]);
    if (how) { parts[i].links.push(parts[j]); parts[j].links.push(parts[i]); }
  }
}
export function flood(start, stop = () => false) {
  const seen = new Set([start]), todo = [start];
  while (todo.length) for (const q of todo.pop().links) if (!seen.has(q) && !stop(q)) { seen.add(q); todo.push(q); }
  return seen;
}
export const rootOf = (parts) => parts.find((p) => p.type === 'capsule') || parts.find((p) => PARTS[p.type].command) || null;

/**
 * Splits linked parts into sections with a separator between each. A separator
 * belongs to the section it drops with. Returns [{parts, parent, seps, below, engines, gone}].
 */
export function sections(parts, root = rootOf(parts) || parts[0]) {
  const isSep = (p) => !!PARTS[p.type].sep, list = [], owner = new Map();
  const add = (start, parent, seps) => {
    const s = { parts: isSep(start) ? new Set() : flood(start, isSep), parent, seps: new Set(seps), kids: [], below: false };
    for (const p of s.parts) owner.set(p, s);
    list.push(s);
    parent?.kids.push(s);
    return s;
  };
  if (!root) return list;
  add(root, null, []);
  for (let i = 0; i < list.length; i++) { // the list grows while we walk it
    for (const p of [...list[i].parts, ...list[i].seps]) for (const q of p.links) {
      if (owner.has(q) || !isSep(q)) continue;
      const far = q.links.filter((r) => owner.get(r) !== list[i] && !list[i].seps.has(r));
      const known = far.map((r) => owner.get(r)).find(Boolean), fresh = far.find((r) => !owner.has(r) && !isSep(r));
      const s = known || add(fresh || q, list[i], []);
      s.seps.add(q);
      owner.set(q, s);
      if (!PARTS[q.type].radial && p.y > q.y) s.below = true;
    }
  }
  for (const s of list) for (const q of s.seps) s.parts.add(q);
  return list;
}
/** What the Stage button does next: light engines, or drop sections (and light the next engines), or open parachutes. */
export function nextStage(secs, lit = (p) => p.used) {
  const alive = secs.filter((s) => !s.gone);
  const waiting = () => alive.filter((s) => !s.gone && !s.kids.some((k) => !k.gone && k.below))
    .flatMap((s) => [...s.parts]).filter((p) => PARTS[p.type].engine && !lit(p));
  let light = waiting();
  if (light.length) return { drop: [], light, chutes: [] };
  const ends = alive.filter((s) => s.parent && !s.kids.some((k) => !k.gone));
  const side = ends.filter((s) => !s.below), drop = side.length ? side : ends;
  if (drop.length) {
    for (const s of drop) s.gone = true;
    light = waiting();
    for (const s of drop) s.gone = false;
    return { drop, light, chutes: [] };
  }
  const chutes = alive.flatMap((s) => [...s.parts]).filter((p) => PARTS[p.type].chute && !p.chute);
  return chutes.length ? { drop: [], light: [], chutes } : null;
}

/** Every stage still to come, in order. */
export function stagePlan(secs) {
  const was = secs.map((s) => s.gone), lit = new Set(), out = [];
  for (let i = 0; i < 40; i++) {
    const go = nextStage(secs, (p) => p.used || lit.has(p));
    if (!go) break;
    out.push(go);
    if (go.chutes.length) break;
    for (const s of go.drop) s.gone = true;
    for (const p of go.light) lit.add(p);
  }
  secs.forEach((s, i) => { s.gone = was[i]; });
  return out;
}

/** Runs through every stage on paper: total speed change, lift-off push, and what each stage does. */
export function report(design) {
  const all = design.map((p) => ({ ...p, fuel: maxFuel(p) })), root = rootOf(all);
  if (!root) return { mass: 0, dv: 0, twr: 0, stages: [], parts: 0 };
  link(all);
  const parts = [...flood(root)], secs = sections(parts, root), lit = new Set(), stages = [];
  const massOf = () => secs.filter((s) => !s.gone).reduce((m, s) => m + [...s.parts].reduce((k, p) => k + dryMass(p) + p.fuel, 0), 0);
  const mass = massOf();
  let twr = 0, dv = 0;
  for (let guard = 0; guard < 40; guard++) {
    const go = nextStage(secs, (p) => lit.has(p));
    if (!go) break;
    if (go.chutes.length) { stages.push({ text: 'Open parachutes', dv: 0 }); break; }
    for (const s of go.drop) s.gone = true;
    for (const p of go.light) lit.add(p);
    const nextDrop = nextStage(secs, (p) => lit.has(p))?.drop || [];
    let gain = 0, push = 0;
    for (let k = 0; k < 60; k++) { // burn until something runs dry, then look again
      const groups = secs.filter((s) => !s.gone).flatMap((s) => {
        const on = [...s.parts].filter((p) => lit.has(p)), liquid = on.filter((p) => !PARTS[p.type].solid), tanks = [...s.parts].filter((p) => PARTS[p.type].tank && p.fuel > 0.01);
        return [...on.filter((p) => PARTS[p.type].solid && p.fuel > 0.01).map((p) => ({ s, eng: [p], from: [p] })), ...(liquid.length && tanks.length ? [{ s, eng: liquid, from: tanks }] : [])];
      });
      if (!groups.length || (k && nextDrop.length && !groups.some((g) => nextDrop.includes(g.s)) && nextDrop.some((s) => [...s.parts].some((p) => lit.has(p))))) break;
      let F = 0, flow = 0, dt = Infinity;
      for (const g of groups) {
        g.rate = 0;
        for (const p of g.eng) {
          const P = PARTS[p.type], isp = !stages.length ? (P.sea + P.vac) / 2 : P.vac;
          g.rate += P.thrust / P.vac / 9.81; F += P.thrust * isp / P.vac;
          if (!k) push += P.thrust * (stages.length ? 1 : P.sea / P.vac);
        }
        g.fuel = g.from.reduce((a, p) => a + p.fuel, 0);
        flow += g.rate; dt = Math.min(dt, g.fuel / g.rate);
      }
      const m0 = massOf();
      if (!k && !stages.length) twr = push / (m0 * 9.81);
      gain += F / flow * Math.log(m0 / (m0 - flow * dt));
      for (const g of groups) for (const p of g.from) p.fuel = Math.max(0, p.fuel * (1 - g.rate * dt / g.fuel));
    }
    dv += gain;
    stages.push({ text: [go.drop.length ? `${go.drop.length > 1 ? `Drop ${go.drop.length} sections` : 'Drop section'}` : '', go.light.length ? `${go.drop.length ? 'light' : 'Light'} ${go.light.length} engine${go.light.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(', '), dv: gain });
  }
  return { mass, dv, twr, stages, parts: parts.length, loose: design.length - parts.length };
}
