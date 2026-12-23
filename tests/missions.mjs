// Flies the ready-made rockets with a scripted pilot: node tests/missions.mjs [hop|orbit|moon|planets]
import * as S from '../js/sim.js';
import { STARTERS } from '../js/designs.js';
import { BODIES } from '../js/bodies.js';
import { orbitFrom } from '../js/orbit.js';
import { planTransfer, planFix, planCircle } from '../js/plan.js';
import { report } from '../js/parts.js';

const only = process.argv[2];
let failed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${extra}`); if (!ok) failed++; };
const orbit = (G) => { const v = G.v; return orbitFrom(BODIES[G.body].mu, v.x, v.y, v.vx, v.vy, G.t); };
const run = (G, until, seconds = 4000) => { for (let i = 0; i < seconds * 60 && !until() && !G.over; i++) S.advance(G, 1 / 60); return until(); };
function burn(G, plan, name) {
  if (plan.error) { check(name, false, plan.error); return; }
  G.node = plan.node; G.path = null; G.auto = true;
  let last = -9;
  run(G, () => { if (G.node && !S.power(G).a && G.t - last > 1) { S.stage(G); G.auto = true; last = G.t; } return !G.node; });
  check(name, !G.node && !G.over, `${Math.round(Math.hypot(plan.node.pro, plan.node.rad))} m/s`);
}
const lean = (G, angle) => { G.hold = 'steady'; G.turn = Math.max(-1, Math.min(1, 2 * S.wrap(Math.atan2(G.v.y, G.v.x) - Math.PI / 2 - angle - G.v.ang))); };
function ascend(G) {
  let last = 0;
  S.stage(G);
  run(G, () => {
    lean(G, 1.45 * Math.sqrt(Math.min(1, Math.max(0, (S.altitude(G) - 500) / 22000))));
    const boosters = G.v.parts.filter((p) => p.type === 'srb2' && p.on);
    if (G.t - last > 1 && ((boosters.length && boosters.every((p) => !p.fuel)) || !S.thrusting(G))) { S.stage(G); last = G.t; }
    return orbit(G).ra > BODIES.Earth.R + 45000;
  }, 600);
  G.turn = 0; G.thr = 0; G.hold = 'pro';
  run(G, () => S.altitude(G) > 30100);
  burn(G, planCircle(G, 'ap'), 'round orbit');
  check('in orbit', orbit(G).rp > BODIES.Earth.low);
}
function comeDown(G, name) {
  G.hold = 'retro';
  while (S.stage(G)); // drop everything, open the parachute
  let hot = 0;
  run(G, () => { hot = Math.max(hot, ...G.v.parts.map((p) => p.heat)); return G.v.landed; }, 20000);
  check(name, G.v.landed && !G.over && G.body === 'Earth', `hottest part ${Math.round(hot)}`);
}

if (!only || only === 'hop') {
  for (const d of STARTERS) { const r = report(d.parts); check(`${d.name} is sound`, r.twr > 1.05 && !r.loose, `lift ${r.twr.toFixed(2)}, ${Math.round(r.dv)} m/s`); }
  const G = S.newFlight(STARTERS[0].parts);
  S.stage(G);
  run(G, () => !S.thrusting(G) && G.t > 2);
  run(G, () => S.altitude(G) > 30000, 100);
  check('hop reaches space', G.been.space);
  comeDown(G, 'hop lands');
}
if (!only || only === 'orbit') {
  const G = S.newFlight(STARTERS[1].parts);
  ascend(G);
  G.hold = 'retro'; run(G, () => false, 3); G.thr = 1;
  run(G, () => orbit(G).rp < BODIES.Earth.R + 12000, 60); G.thr = 0;
  const copy = S.unpack(JSON.parse(JSON.stringify(S.pack(G))));
  check('save and load keeps the orbit', Math.abs(orbit(copy).a - orbit(G).a) < 1);
  comeDown(G, 'orbiter lands');
}
if (!only || only === 'moon') {
  const G = S.newFlight(STARTERS[2].parts), moon = BODIES.Moon;
  ascend(G);
  G.target = 'Moon'; G.path = null;
  if (S.fuelLeft(G.v) < 0.05) S.stage(G);
  burn(G, planTransfer(G), 'transfer to Moon');
  check('path meets the Moon without a fix', S.pathOf(G).some((l) => l.id === 'Moon'));
  if (!S.pathOf(G).some((l) => l.id === 'Moon')) burn(G, planFix(G), 'fix');
  G.warpTo = S.pathOf(G)[0].t1 + 5; run(G, () => G.body === 'Moon');
  G.warpTo = null; G.warp = 0;
  const fix = planFix(G); if (!fix.error) burn(G, fix, 'fix arrival');
  burn(G, planCircle(G, 'pe'), 'capture');
  while (!G.v.parts.some((p) => p.type === 'beacon' && p.on)) S.stage(G);
  G.v.legs = true; G.hold = 'retro'; run(G, () => false, 3); G.thr = 1;
  run(G, () => orbit(G).rp < moon.R - 20000, 200);
  run(G, () => {
    const h = Math.max(0, S.ground(G) - G.v.size), V = Math.hypot(G.v.vx, G.v.vy), { a } = S.power(G);
    G.thr = V > 0.8 * Math.sqrt(2 * (0.75 * a - moon.g) * h) + 2.5 ? 1 : h < 30 && V > 3 ? moon.g / a : 0;
    return G.v.landed;
  });
  check('Moon landing', !!G.been.moonland && G.v.parts.some((p) => p.type === 'leg'));
  G.v.legs = false; G.thr = 1; G.hold = 'up'; run(G, () => S.ground(G) > 150, 60);
  run(G, () => { lean(G, 1.35); return orbit(G).ra > moon.low + 4000; }, 300);
  G.turn = 0; G.thr = 0; run(G, () => Math.hypot(G.v.x, G.v.y) > moon.low);
  burn(G, planCircle(G, 'ap'), 'back in orbit');
  G.target = 'Earth'; G.path = null;
  burn(G, planTransfer(G), 'heading home');
  G.warpTo = G.t + 1e7; run(G, () => G.body === 'Earth');
  G.warpTo = G.t + 1e7; run(G, () => S.altitude(G) < 30001);
  comeDown(G, 'home from the Moon');
  check('logbook', G.been.moonback);
}
if (!only || only === 'planets') {
  for (const [from, to] of [['Earth', 'Mars'], ['Mars', 'Earth'], ['Earth', 'Venus'], ['Earth', 'Mercury'], ['Earth', 'Jupiter'], ['Jupiter', 'Europa'], ['Io', 'Callisto'], ['Saturn', 'Titan'], ['Titan', 'Saturn'], ['Earth', 'Neptune']]) {
    const G = S.newFlight(STARTERS[1].parts.slice(0, 7), { fuel: true }), b = BODIES[from], r = b.low + b.R * 0.1;
    S.stage(G); G.body = from; G.target = to; G.path = null;
    Object.assign(G.v, { x: r, y: 0, vx: 0, vy: Math.sqrt(b.mu / r), landed: false });
    burn(G, planTransfer(G), `${from} to ${to}`);
    for (let k = 0; k < 4 && G.body !== to; k++) {
      const path = S.pathOf(G), away = b.parent === G.body ? null : b.parent;
      if (G.body === from && away && path[0].event === 'exit') { G.warpTo = path[0].t1 + 10; run(G, () => G.body !== from, 600); }
      if (G.body === to) break;
      const fix = planFix(G); if (!fix.error) burn(G, fix, '  course fix');
      G.warpTo = G.t + (S.pathOf(G)[0].t1 - G.t) * 1.001; run(G, () => G.body === to || G.warpTo === null, 900);
    }
    check(`  arrived at ${to}`, G.body === to);
  }
}
process.exit(failed ? 1 : 0);
