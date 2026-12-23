// Flies the ready-made rockets with a scripted pilot: node tests/missions.mjs [hop|orbit|moon|planets|sat|pilot|rover]
import * as S from '../js/sim.js';
import { STARTERS } from '../js/designs.js';
import { BODIES } from '../js/bodies.js';
import { orbitFrom } from '../js/orbit.js';
import { planTransfer, planFix, planCircle } from '../js/plan.js';
import { report, PARTS } from '../js/parts.js';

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
function landOnMoon(G) {
  const moon = BODIES.Moon;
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
}
if (!only || only === 'moon') {
  const G = S.newFlight(STARTERS[2].parts), moon = BODIES.Moon;
  landOnMoon(G);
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
if (!only || only === 'sat') {
  const G = S.newFlight(STARTERS[3].parts);
  ascend(G);
  check('fairing still on', G.v.parts.some((p) => p.type === 'shroud'));
  S.stage(G);
  check('fairing splits in two', G.debris.filter((d) => d.parts[0].type === 'shell').length === 2);
  S.stage(G);
  check('satellite flies free', G.v.parts.length === 4 && S.working(G.v), G.v.parts.map((p) => p.type).join());
  G.v.panels = true; G.v.charge = 0; run(G, () => false, 40);
  check('panels make power', S.making(G) > 1.5 && G.v.charge > 0.5, `${Math.round(G.v.charge * 100)}%`);
  const c = S.leaveShip(G), next = S.newFlight(STARTERS[0].parts, {}, JSON.parse(JSON.stringify(G.parked)));
  check('satellite stays for the next flight', c?.works && next.parked.length === 1 && Math.hypot(...S.spotOf(next.parked[0], 5000).slice(0, 2)) > BODIES.Earth.low);
  const again = S.flyParked(next.parked[0], {}, next.parked);
  run(again, () => false, 5);
  check('satellite can be flown again', again.v.parts.length === 4 && !again.parked.length && orbit(again).rp > BODIES.Earth.low);
  // A capsule that carries a satellite keeps control and leaves the satellite behind
  const carrier = [{ type: 'whip', x: -1, y: 30, w: 2, h: 3 }, { type: 'satbus', x: -2, y: 26, w: 4, h: 4 }, { type: 'rtg', x: 2, y: 26, w: 1, h: 2 }, { type: 'sep', x: -2, y: 25, w: 4, h: 1 }, { type: 'capsule', x: -2, y: 22, w: 4, h: 3 }, { type: 'tank', x: -2, y: 12, w: 4, h: 10 }, { type: 'beacon', x: -2, y: 9, w: 4, h: 3 }];
  const H = S.newFlight(carrier), r = BODIES.Earth.low + 9000;
  Object.assign(H.v, { x: r, y: 0, vx: 0, vy: Math.sqrt(BODIES.Earth.mu / r), landed: false }); H.path = null;
  S.stage(H); H.thr = 0; S.stage(H); run(H, () => H.parked.length, 20);
  check('capsule drops off a satellite', H.parked[0]?.works && H.v.parts.some((p) => p.type === 'capsule'));
}
if (!only || only === 'pilot') { // the Climb and Land autopilots, with nobody steering
  for (const d of STARTERS.slice(1)) {
    const G = S.newFlight(d.parts); let last = 0;
    G.hold = 'climb'; S.stage(G);
    run(G, () => { const b = G.v.parts.filter((p) => p.type === 'srb2' && p.on); if (G.t - last > 1 && G.hold === 'climb' && ((b.length && b.every((p) => !p.fuel)) || !S.thrusting(G))) { S.stage(G); last = G.t; } return G.hold !== 'climb'; }, 700);
    run(G, () => S.altitude(G) > 30100, 200);
    burn(G, planCircle(G, 'ap'), `${d.name}: Climb, then round orbit`);
    check('  in orbit', orbit(G).rp > BODIES.Earth.low);
  }
  for (const id of ['Moon', 'Mercury', 'Mars', 'Io', 'Europa', 'Titan']) {
    const G = S.newFlight(STARTERS[2].parts.slice(0, 8)), b = BODIES[id], r = b.low + 3000;
    S.stage(G); G.thr = 0; G.body = id; G.path = null;
    Object.assign(G.v, { x: r, y: 0, vx: 0, vy: Math.sqrt(b.mu / r) * 0.93, landed: false, ang: 0 });
    run(G, () => S.canLand(G), 2000); G.hold = 'land';
    run(G, () => G.v.landed, 3000);
    check(`Land on ${id}`, G.v.landed && !G.over && G.v.parts.length === 8, `${Math.round(S.fuelLeft(G.v) * 100)}% fuel left`);
    if (id === 'Moon') { G.hold = 'climb'; G.thr = 1; run(G, () => G.hold !== 'climb', 400); run(G, () => Math.hypot(G.v.x, G.v.y) > b.low, 300); burn(G, planCircle(G, 'ap'), 'Climb off the Moon'); check('  in orbit', orbit(G).rp > b.low - 1); }
  }
}
if (!only || only === 'rover') {
  const G = S.newFlight(STARTERS[4].parts);
  landOnMoon(G);
  for (let i = 0; i < 4 && G.v.parts.some((p) => !['rover', 'wheel', 'solar', 'mast'].includes(p.type)); i++) S.stage(G);
  check('rover set down beside the lander', G.v.wheels === 2 && G.v.landed && S.onWheels(G));
  run(G, () => false, 3);
  G.turn = -1; run(G, () => G.v.driven > 60, 60);
  const V = Math.hypot(G.v.vx, G.v.vy);
  run(G, () => G.v.driven > 550, 120);
  check('rover drives', G.v.driven > 550 && !G.over && !S.toppled(G) && G.been.drive, `${V.toFixed(1)} m/s, battery ${Math.round(G.v.charge * 100)}%`);
  G.turn = 0; run(G, () => G.v.landed, 30);
  check('rover stops and holds still', G.v.landed);
  G.v.panels = true; const low = G.v.charge; run(G, () => false, 20);
  check('sunlight charges it', G.v.charge > low);
  check('instruments work', /dust|km|ground/.test(S.measure(G, 'photo')) && S.measure(G, 'soil').includes('dust'));
  for (const id of ['Earth', 'Mars', 'Io', 'Titan', 'Venus']) { // drive a long way on every kind of ground
    const D = S.newFlight(STARTERS[4].parts.slice(0, 6), { fuel: true });
    D.started = true; D.body = id; D.v.x = 0; D.v.y = BODIES[id].R; S.setDown(D, D.v, 4000);
    D.turn = 1; run(D, () => D.v.driven > 3000, 400); D.turn = 0; run(D, () => D.v.landed, 40);
    check(`  3 km drive on ${id}`, D.v.driven > 3000 && D.v.landed && !D.over && !S.toppled(D) && D.v.parts.length === 6, `${Math.round(D.v.driven)} m`);
  }
  // A lander with its own capsule lowers the rover and can be switched back to
  const pad = [{ type: 'rover', x: -3, y: 16, w: 6, h: 2 }, { type: 'wheel', x: 1, y: 14, w: 2, h: 2 }, { type: 'wheel', x: -3, y: 14, w: 2, h: 2 }, { type: 'sep', x: -3, y: 13, w: 6, h: 1 }, { type: 'cab', x: -2, y: 10, w: 4, h: 3 }, { type: 'tank', x: -2, y: 3, w: 4, h: 7 }, { type: 'beacon', x: -2, y: 0, w: 4, h: 3 }];
  const L = S.newFlight(pad), sep = L.v.parts.find((p) => p.type === 'sep');
  S.poke(L, sep);
  check('lander lowers the rover', L.v.wheels === 2 && L.parked.length === 1 && Math.hypot(L.v.x - L.parked[0].v.x, L.v.y - L.parked[0].v.y) > 3);
  check('and can be flown again', S.takeOver(L, L.parked[0]) && L.v.parts.some((p) => PARTS[p.type].engine) && L.parked.length === 1);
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
