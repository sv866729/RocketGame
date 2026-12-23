// The flight screen: controls, readouts, map and burn planner.
import { $, make, toast, sheet, fit, gestures, repeat, dist, clock } from './ui.js';
import { load, save } from './store.js';
import { BODIES, terrain } from './bodies.js';
import { PARTS, nextStage, stagePlan } from './parts.js';
import { listStages } from './stages.js';
import * as S from './sim.js';
import { planTransfer, planFix, planCircle } from './plan.js';
import { drawFlight, drawMap } from './draw.js';
import { Puffs } from './art.js';
import { rumble, boom, clunk, chime, wake } from './sound.js';

const canvas = $('sky');
let G = null, open = false, paused = false, last = 0, time = 0, mapOn = false, cam = { zoom: 12, x: 0, y: 0 }, map = { focus: 'Earth', zoom: 1e-3, x: 0, y: 0, cx: 0, cy: 0 }, puffs = new Puffs(), W = 0, H = 0, tick = 0, keys = new Set(), leave = () => {}, planKey = '', ending = 0;

export const flying = () => G;
export function store() { if (G && !G.over && G.started && G.v.parts.length) save('flight', S.pack(G)); }
export const saved = () => load('flight', null);
const forget = () => save('flight', null);
/* ---- Ships left behind ---- */
export const fleet = () => load('fleet', []);
const keepFleet = () => save('fleet', G.parked);
export function scrap(name) { save('fleet', fleet().filter((c) => c.name !== name)); }
/** A saved flight that is about to be replaced is parked, if it is somewhere worth keeping. */
function bank() {
  const old = saved();
  if (!old) return;
  forget();
  try { const f = S.unpack(old, fleet()); if ((f.body !== 'Earth' || !f.v.landed || f.v.wheels) && S.leaveShip(f)) save('fleet', f.parked); } catch { /* an old flight that can't be read is dropped */ }
}
export function flyFromFleet(name) {
  bank();
  const list = fleet(), c = list.find((x) => x.name === name);
  if (!c) return false;
  const f = S.flyParked(c, load('cheats', {}), list);
  f.name = c.name;
  begin(f); keepFleet(); store();
  return true;
}
const place2 = (c) => (c.o ? `In orbit of ${c.body}` : `Landed on ${c.body}`);
export const about = (c) => `${place2(c)}${c.works && c.o ? ', working' : ''}`;
function switchTo(c) {
  if (!S.takeOver(G, c)) return toast(S.thrusting(G) ? 'Turn the engines off first' : 'Land, or reach a steady orbit, before leaving this ship', 3600);
  ending = 0; keepFleet(); store(); look(); toast(`Now flying ${c.name}`);
}
function ships() {
  const [x, y] = [G.v.x, G.v.y], away = (c) => { if (c.body !== G.body || G.over) return about(c); const p = S.spotOf(c, G.t); return `${about(c)}, ${dist(Math.hypot(p[0] - x, p[1] - y))} away`; };
  let next = null;
  const close = sheet('Your ships', [...(G.parked.length ? G.parked.map((c) => make('button', { class: 'ship', onclick: () => { next = () => switchTo(c); close(); } }, c.name, make('small', {}, away(c)))) : [make('p', {}, 'No other ships yet. Leave a satellite in orbit or drop off a rover and it will be listed here.')])], { onclose: () => { next?.(); if (G.over && !next) leave('build'); } });
}
function leaveHere() { const c = S.leaveShip(G); if (!c) return toast('It must be landed or in a steady orbit'); keepFleet(); forget(); G.started = false; parkedNews(c); leave('build'); }
function parkedNews(c) {
  if (c.works && c.o) goal(c.body === 'Earth' ? 'sat' : 'relay');
  if (G.parked.filter((q) => q.works && q.o && q.body === 'Earth').length >= 3) goal('net');
  toast(c.o ? (c.works ? `${c.name} is working in orbit of ${c.body}` : c.v.parts.some((p) => PARTS[p.type].antenna) ? `${c.name} is in orbit, but has no power. Add solar wings next time.` : `${c.name} is parked in orbit`) : `${c.name} is parked on ${c.body}`, 3600);
}

function begin(flight) {
  G = flight; puffs = new Puffs(); paused = false; mapOn = false; keys.clear(); ending = 0; planKey = ''; map = { focus: G.body, zoom: 1e-3, x: 0, y: 0, cx: 0, cy: 0 };
  look();
}
function look() {
  W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
  cam = { zoom: Math.max(3, Math.min(26, H * 0.27 / G.v.size)), x: 0, y: 0 };
  setMap(false);
  hud.extra = ''; holdButtons(); panel(true);
}
export function launch(design) { bank(); begin(S.newFlight(design.parts, load('cheats', {}), fleet())); G.name = design.name; tipNow = ''; coach(); }
export function resume() { try { begin(S.unpack(saved(), fleet())); return true; } catch { forget(); return false; } }
export function openFlight() { open = true; last = performance.now(); requestAnimationFrame(loop); }
export function closeFlight() { store(); open = false; rumble(0, 0); }

/* ---- Tips for the first flight ---- */
function tip(text) { const t = $('f-tip'); t.hidden = !text || load('tips-off', false); t.replaceChildren(text || '', make('button', { class: 'plain', 'aria-label': 'Hide tips', onclick: () => { save('tips-off', true); t.hidden = true; } }, '✕')); }
let tipNow = '';
function coach() {
  if (load('tips-off', false) || G.over) { if (tipNow) { tipNow = ''; $('f-tip').hidden = true; } return; }
  const alt = S.altitude(G), leg = G.v.landed ? null : S.pathOf(G)[0], b = BODIES[G.body], up = leg && leg.o.ra - b.R;
  let t = '';
  const wheels = S.onWheels(G), panels = G.v.parts.some((p) => PARTS[p.type].sun);
  if (S.toppled(G)) t = 'Tipped over! Press Flip upright.';
  else if (wheels && G.v.driven < 25 && (G.started || !nextStage(G.v.secs))) t = 'Hold the arrow buttons at the bottom left to drive.';
  else if (wheels && G.started && panels && !G.v.panels && G.v.charge < 0.5) t = 'Battery is getting low. Press Panels out to charge it.';
  else if (!G.started && !nextStage(G.v.secs)) t = 'Nothing to launch with. Add an engine and a tank in the yard.';
  else if (wheels) t = '';
  else if (!G.started) t = G.hold === 'climb' ? 'Press Stage to light the engines.' : 'Tap Climb and it steers itself. Then press Stage to launch.';
  else if (G.v.landed && S.thrusting(G)) t = 'Not enough push to lift off. Raise the throttle, or use bigger engines or less fuel.';
  else if (G.thr > 0 && S.fuelLeft(G.v) < 0.002 && nextStage(G.v.secs)?.light.length) t = 'This stage is empty. Press Stage to drop it and light the next one.';
  else if (G.body === 'Earth' && !G.been.orbit && !G.v.landed && leg) {
    const falling = G.v.vx * G.v.x + G.v.vy * G.v.y < 0;
    if (falling && alt < 30000) t = G.v.parts.some((p) => PARTS[p.type].chute && !p.chute) ? 'Coming down. Keep pressing Stage until the parachute is out.' : 'Parachutes open by themselves when it is slow enough.';
    else if (G.hold === 'climb') t = up < 38000 && alt > 1000 ? 'Climb is steering. Press Stage each time a stage runs dry.' : '';
    else if (alt < 1000) t = 'Climb straight up for now.';
    else if (up < 38000) t = 'Lean over bit by bit with the turn buttons, until you fly almost level near 25 km up.';
    else if (G.thr > 0 && !G.node) t = `High point is ${dist(up)}. Turn engines off and open the map.`;
    else if (!G.node) t = 'On the map, choose Round orbit (high), then Burn for me.';
  }
  else if (leg && !G.v.landed && !G.node && leg.event === 'none' && leg.o.rp > b.low && !G.thr) {
    const shroud = G.v.parts.some((p) => PARTS[p.type].shroud), sat = G.v.parts.some((p) => PARTS[p.type].antenna);
    const lander = G.body !== 'Earth' && G.body !== 'Sun' && !b.gas && G.v.parts.some((p) => PARTS[p.type].leg || PARTS[p.type].wheel);
    if (lander) t = 'To land: tap Backward and burn until Low says ground. Then tap Land.';
    else if (shroud) t = 'You\'re in orbit. Press Stage to open the fairing.';
    else if (sat && nextStage(G.v.secs)?.drop.length) t = 'Press Stage to let the satellite go.';
    else if (sat && panels && !G.v.panels) t = 'Press Panels out to power the satellite.';
    else if (sat) t = 'All set! Open the ☰ menu and choose Leave ship here.';
  }
  if (t !== tipNow) { tipNow = t; tip(t); }
}

/* ---- Autopilot buttons ---- */
const HOLDS = [['steady', 'Steady', 'Stops spinning and stays put'], ['pro', 'Forward', 'Points the way you\'re moving'], ['retro', 'Backward', 'Points against your motion, for slowing down'], ['up', 'Up', 'Points away from the ground'], ['climb', 'Climb', 'Steers up and over towards orbit. You work the stages.'], ['land', 'Land', 'Slows down and lands for you'], ['burn', 'Burn', 'Points along the planned burn']];
function setHold(id) { G.hold = G.hold === id && id === 'steady' ? 'off' : id; holdButtons(); toast(G.hold === 'off' ? 'Autopilot off' : HOLDS.find((h) => h[0] === id)[2], 1500); }
/** Which autopilots make sense right now. */
function helpers() {
  const b = BODIES[G.body], v = G.v, engine = v.parts.some((p) => PARTS[p.type].engine), rising = v.landed || v.vx * v.x + v.vy * v.y > 0;
  return { burn: !!G.node, land: G.hold === 'land' || S.canLand(G), climb: G.hold === 'climb' || (engine && !b.gas && !v.rolls && rising && Math.hypot(v.x, v.y) < b.low && S.ground(G) < b.low - b.R) };
}
const helpKey = () => { const h = helpers(); return `${G.hold}${h.burn}${h.land}${h.climb}`; };
function holdButtons() { const on = helpers(); $('f-hold').replaceChildren(...HOLDS.filter(([id]) => (id === 'up' ? !on.land && !on.climb : id === 'retro' ? !on.climb : on[id] ?? true)).map(([id, name]) => make('button', { class: id === 'climb' || id === 'land' ? 'help' : '', 'aria-pressed': G.hold === id, onclick: () => setHold(id) }, name))); holdButtons.key = helpKey(); }

/* ---- Map and planner ---- */
function setMap(on) {
  mapOn = on;
  $('f-map').setAttribute('aria-pressed', on); $('f-map').textContent = on ? 'Ship' : 'Map';
  $('fly').classList.toggle('mapping', on);
  planKey = '';
  $('f-plan').hidden = !on;
  if (on) { panel(true); lookAt(G.body); }
}
/** Centres the map in the part of the screen the planner leaves free. Returns the room there. */
function place() {
  const r = $('f-plan').getBoundingClientRect(), side = r.left > W * 0.35, top = side ? 116 : 150;
  map.cx = side ? r.left / 2 : W / 2; map.cy = side ? H / 2 : (top + r.top) / 2;
  return side ? Math.min(r.left, H * 0.8) : Math.min(W, Math.max(120, r.top - top));
}
function lookAt(id) {
  map.focus = id; map.x = 0; map.y = 0;
  const b = BODIES[id === 'ship' ? G.body : id], room = place();
  let far = b.R * 1.8;
  if (id === G.body && !G.v.landed) { const o = S.pathOf(G)[0].o; far = Math.max(far, Math.min(o.hyp ? (b.soi < Infinity ? b.soi : b.R * 20) : o.ra * 1.15, b.soi < Infinity ? b.soi : 1e14)); }
  if (id === G.body && G.node && BODIES[G.target].parent === id) far = Math.max(far, BODIES[G.target].a * 1.1);
  if (b.id === 'Sun' && id !== G.body) far = BODIES.Mars.a * 1.1;
  map.zoom = room / 2 / far;
}
function usePlan(plan) {
  if (plan.error) return toast(plan.error, 4200);
  G.node = plan.node; G.auto = false; map.key = '';
  if (map.focus === G.body) lookAt(G.body);
  panel(true);
}
function panel(force) {
  const box = $('f-plan'), n = G.node, key = `${!!n}|${G.target}|${G.auto}|${map.focus}|${G.body}|${G.v.landed}|${G.v.landed || n ? '' : (() => { const o = S.pathOf(G)[0].o, b = BODIES[G.body]; return [o.rp < b.low, o.hyp || o.ra > b.soi, o.ra > b.low]; })()}`;
  if (!mapOn || (!force && key === planKey)) return;
  planKey = key;
  const act = (name, fn, cls = '') => make('button', { class: cls, onclick: fn }, name), rows = [];
  const bend = (name, fn) => { const less = make('button', { 'aria-label': `${name}: less` }, '−'), more = make('button', { 'aria-label': `${name}: more` }, '+'); repeat(less, (k) => fn(-1, k)); repeat(more, (k) => fn(1, k)); return make('div', { class: 'step' }, make('span', {}, name), less, more); };
  rows.push(make('div', { class: 'row' }, act(`Going to: ${G.target}`, pickTarget, 'grow'), act(`Look at: ${map.focus === 'ship' ? 'ship' : map.focus}`, pickFocus, 'grow')));
  if (!n) {
    // Light up the button that helps most right now
    const o = G.v.landed ? null : S.pathOf(G)[0].o, b = BODIES[G.body], low = o && o.rp < b.low, passing = o && (o.hyp || o.ra > b.soi), best = !o ? '' : passing && low && G.body === G.target ? 'fix' : passing && G.body === G.target ? 'pe' : low && !passing && o.ra > b.low ? 'ap' : 'go', hot = (id) => (id === best ? 'grow hot' : 'grow');
    if (G.body !== G.target) rows.push(make('div', { class: 'row' }, act(`Transfer to ${G.target}`, () => usePlan(planTransfer(G)), hot('go'))));
    rows.push(make('div', { class: 'row' }, act('Round orbit (low)', () => usePlan(best === 'fix' ? { error: 'You are heading for the ground. Use Fix my path first.' } : planCircle(G, 'pe')), hot('pe')), act('Round orbit (high)', () => usePlan(planCircle(G, 'ap')), hot('ap'))));
    rows.push(make('div', { class: 'row' }, act('Fix my path', () => usePlan(planFix(G)), hot('fix')), act('My own burn', () => { if (G.v.landed) return toast('Take off first.'); const leg = S.pathOf(G)[0], span = Math.min(leg.t1 - G.t, 1e9); usePlan({ node: { t: G.t + Math.min(span * 0.5, 600), pro: 20, rad: 0 } }); }, 'grow')));
  } else {
    rows.push(make('p', { id: 'plan-text' }));
    const size = (k) => (k > 30 ? 25 : k > 12 ? 5 : 1);
    rows.push(make('div', { class: 'bends' }, bend('Speed', (d, k) => { if (!n.vec) n.pro += d * size(k); }), bend('Angle', (d, k) => { if (!n.vec) n.rad += d * size(k); }), bend('When', (d, k) => { if (n.vec) return; const o = S.pathOf(G)[0].o, step = (o.hyp ? 120 : o.T / 360) * (k > 20 ? 8 : 1); n.t = Math.max(G.t + 5, n.t + d * step); })));
    rows.push(make('div', { class: 'row' }, act(G.auto ? 'Stop' : 'Burn for me', () => { G.auto = !G.auto; if (!G.auto) { G.thr = 0; G.warpTo = null; G.warp = 0; } else if (!S.power(G).a) { G.auto = false; toast('No engine running. Press Stage first.'); } panel(true); }, 'grow hot'), act('Skip ahead', () => { const { a } = S.power(G); skip(n.t - Math.hypot(n.pro, n.rad) / (a || 10) / 2 - 20); }, 'grow'), act('Delete', () => { G.node = null; G.auto = false; if (G.hold === 'burn') G.hold = 'steady'; panel(true); }, 'bad')));
  }
  if (!n && !G.v.landed) {
    const leg = S.pathOf(G)[0], name = { exit: `Skip to leaving ${leg.id}`, enter: `Skip to ${leg.next}`, low: BODIES[leg.id].atm ? 'Skip to the air' : 'Skip to low altitude' }[leg.event];
    if (name) rows.push(make('div', { class: 'row' }, act(name, () => skip(S.pathOf(G)[0].t1 + (leg.event === 'low' ? 0 : 1)), 'grow')));
  }
  box.replaceChildren(...rows);
  if (open) place();
}
function skip(t) { if (!S.canWarp(G)) return toast('Turn engines off and get above the air first.'); if (t - G.t < 2) return toast('It\'s already time.'); G.warpTo = t; }
function choose(title, first, pick) {
  const list = [...first, ...Object.keys(BODIES)];
  const close = sheet(title, [make('div', { class: 'worlds' }, ...list.map((id) => make('button', { class: BODIES[id]?.parent && BODIES[id].parent !== 'Sun' ? 'moon' : '', onclick: () => { close(); pick(id); } }, id === 'ship' ? 'Ship' : id)))]);
}
const pickTarget = () => choose('Where to?', [], (id) => { G.target = id; G.path = null; G.node = null; G.auto = false; panel(true); });
const pickFocus = () => choose('Look at', ['ship'], (id) => { lookAt(id); panel(true); });

/* ---- Buttons ---- */
function doStage() {
  if (G.over) return;
  const go = S.stage(G);
  if (!go) return toast('Nothing left to stage');
  clunk();
  if (go.chutes.length) toast(BODIES[G.body].atm ? 'Parachute ready. It opens when it\'s safe.' : 'No air here, so a parachute won\'t help');
}
function setThr(x) { if (G.over) return; if (G.hold === 'land') G.hold = 'retro'; if (G.auto) { G.auto = false; panel(true); } G.thr = Math.max(0, Math.min(1, x)); if (G.thr && G.warp > 2) G.warp = 0; G.warpTo = null; }
function warp(d) {
  G.warpTo = null;
  const want = G.warp + d;
  if (!S.setWarp(G, want) && d > 0) toast(S.thrusting(G) ? 'Turn engines off for faster time' : 'Too low for faster time');
}
function menu() {
  paused = true; G.warpTo = null;
  let next = null;
  const canLeave = S.canLeave(G);
  const close = sheet('Paused', [
    make('button', { class: 'hot', onclick: () => close() }, 'Continue'),
    G.parked.length ? make('button', { onclick: () => { next = ships; close(); } }, `Switch ship (${G.parked.length})`) : null,
    canLeave ? make('button', { onclick: () => { next = leaveHere; close(); } }, 'Leave ship here', make('small', {}, 'It stays put. Fly it again any time from My ships.')) : null,
    G.design ? make('button', { onclick: () => { next = () => { forget(); launch({ parts: G.design, name: G.name }); }; close(); } }, 'Restart from the launch pad') : null,
    make('button', { onclick: () => { next = () => { forget(); G.started = false; leave('build'); }; close(); } }, canLeave ? 'Scrap ship, go to the yard' : 'End flight, go to the yard'),
    make('button', { onclick: () => { next = () => leave('home'); close(); } }, 'Save and leave'),
  ].filter(Boolean), { onclose: () => { paused = false; last = performance.now(); next?.(); } });
}
function lost() {
  forget();
  const why = G.last ? `${G.last.part} ${G.last.why}.` : '';
  let next = null;
  const close = sheet('Ship lost', [make('p', {}, `${why} ${G.last?.why === 'burned up' ? 'Come in at a gentler angle, or put a heat shield in front.' : G.last?.why === 'crashed' ? 'Land slower than about 7 m/s, or 12 m/s on landing legs.' : ''}`),
    G.design ? make('button', { class: 'hot', onclick: () => { next = () => launch({ parts: G.design, name: G.name }); close(); } }, 'Try again') : null,
    G.parked.length ? make('button', { onclick: () => { next = ships; close(); } }, 'Fly another ship') : null,
    make('button', { onclick: () => { next = () => leave('build'); close(); } }, 'Back to the yard')].filter(Boolean), { onclose: () => (next || (() => leave('build')))(), });
}

/* ---- Every frame ---- */
function loop(now) {
  if (!open) return;
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) {
    time += dt;
    const left = keys.has('ArrowLeft') || keys.has('a') || press.left, right = keys.has('ArrowRight') || keys.has('d') || press.right;
    G.turn = (left ? 1 : 0) - (right ? 1 : 0);
    if (G.turn && G.hold !== 'steady' && G.hold !== 'off') G.hold = 'steady';
    if (G.turn && S.onWheels(G) && G.warp > 2) G.warp = 0;
    if (G.turn && G.auto) { G.auto = false; G.thr = 0; panel(true); }
    if (keys.has('Shift') || keys.has('w') || keys.has('ArrowUp')) setThr(G.thr + dt * 0.6);
    if (keys.has('Control') || keys.has('s') || keys.has('ArrowDown')) setThr(G.thr - dt * 0.6);
    S.advance(G, dt);
    S.markLit(G);
    smoke(dt);
    puffs.move(dt);
    if (S.ground(G) < 400) { const b = BODIES[G.body]; puffs.settle((x, y) => b.R + terrain(b, Math.atan2(y, x)) - Math.hypot(x, y)); }
    for (const e of G.events.splice(0)) event(e);
    if (ending && time > ending) { ending = 0; lost(); }
  }
  let g;
  [g, W, H] = fit(canvas);
  if (mapOn) drawMap(g, W, H, G, map, time); else drawFlight(g, W, H, G, cam, puffs, time);
  if ((tick = (tick + 1) % 6) === 0) hud();
}
function smoke(dt) {
  const v = G.v, b = BODIES[G.body], alt = S.altitude(G), thick = b.atm ? Math.exp(-alt / b.H) * Math.min(1, b.rho) : 0;
  let loud = 0;
  for (const p of v.parts) {
    if (!p.on || !p.lit) continue;
    const P = PARTS[p.type], k = P.solid ? 1 : G.thr;
    if (!k) continue;
    loud += k * Math.min(1, P.thrust / 3e5);
    if (thick > 0.05 && Math.random() < dt * 55) {
      const [x, y] = S.offset(v, p.x + p.w / 2, p.y - p.w), s = Math.sin(v.ang), c = Math.cos(v.ang), sp = 30, j = () => (Math.random() - 0.5) * 8;
      puffs.add(v.x + x, v.y + y, v.vx + s * sp + j(), v.vy - c * sp + j(), 1.4 + Math.random(), p.w * 0.35, 'smoke');
    }
  }
  rumble(Math.min(1, loud), Math.min(1, thick));
}
function event(e) {
  if (e.type === 'boom') { puffs.boom(e); boom(e.size); }
  if (e.type === 'say') { toast(e.text, 3600); panel(true); }
  if (e.type === 'enter') { toast(e.id === 'Sun' ? 'Now orbiting the Sun' : `Entering ${e.id}'s pull`); if (mapOn) lookAt(G.body); }
  if (e.type === 'landed' && G.started) { toast(e.wet ? 'Splashdown!' : `Landed on ${e.id}`); G.thr = 0; }
  if (e.type === 'burned') { toast('Burn complete'); panel(true); if (mapOn) lookAt(map.focus); }
  if (e.type === 'lost') ending = time + 1.8;
  if (e.type === 'goal') goal(e.id);
  if (e.type === 'parked') { keepFleet(); parkedNews(e.craft); }
  if (e.type === 'switched') { keepFleet(); store(); look(); toast(e.text, 3600); }
  if (e.type === 'find') { const finds = load('finds', {}), mine = finds[e.body] ||= {}; if (!mine[e.tool]) chime(); mine[e.tool] = e.text; save('finds', finds); }
}
function goal(id) {
  const log = load('log', {});
  if (!log[id]) { log[id] = Date.now(); save('log', log); chime(); setTimeout(() => toast(`Logbook: ${S.GOALS.find((x) => x[0] === id)[1]}`, 3800), 900); }
}
/** Buttons for whatever this ship can do: legs, panels, instruments, other ships. */
function extras() {
  const v = G.v, has = (k) => v.parts.some((p) => PARTS[p.type][k]), tools = [...new Set(v.parts.map((p) => PARTS[p.type].tool).filter(Boolean))], over = S.toppled(G);
  const key = [has('leg') && v.legs, has('leg'), has('fold'), v.panels, tools, G.parked.length, over, G.over].join();
  if (hud.extra === key) return;
  hud.extra = key;
  $('f-extra').replaceChildren(...(G.over ? [] : [
    over && make('button', { class: 'hot', onclick: () => { S.setDown(G, v); clunk(); } }, 'Flip upright'),
    has('leg') && make('button', { 'aria-pressed': v.legs, onclick: () => { v.legs = !v.legs; } }, v.legs ? 'Legs in' : 'Legs out'),
    has('fold') && make('button', { 'aria-pressed': v.panels, onclick: () => { v.panels = !v.panels; } }, v.panels ? 'Panels in' : 'Panels out'),
    tools.length && make('button', { onclick: () => { const lines = tools.map((t) => S.measure(G, t)); for (const e of G.events.splice(0)) event(e); toast(lines.join('. '), 5200); } }, 'Science'),
    G.parked.length && make('button', { onclick: ships }, `Ships ${G.parked.length + 1}`),
  ].filter(Boolean)));
}
function hud() {
  const v = G.v, b = BODIES[G.body], V = Math.hypot(v.vx, v.vy), alt = S.ground(G), r = Math.hypot(v.x, v.y) || 1, climb = (v.vx * v.x + v.vy * v.y) / r;
  const o = v.landed ? null : S.pathOf(G)[0].o, cells = [['Height', dist(Math.max(0, alt - lowest()))], ['Speed', `${V < 100 ? V.toFixed(1) : Math.round(V).toLocaleString('en')} m/s`], ['High', o ? (o.hyp || o.ra > b.soi ? 'leaving' : dist(o.ra - b.R)) : '–'], ['Low', o ? (o.rp < b.R ? 'ground' : dist(o.rp - b.R)) : '–']];
  if (!v.landed && alt < 5000) cells[3] = ['Climb', `${climb.toFixed(1)} m/s`];
  const wheels = S.onWheels(G) && (G.started || !nextStage(v.secs));
  if (wheels) { cells[0] = ['Driven', dist(v.driven)]; cells[2] = ['Battery', `${Math.round(v.charge * 100)}%`]; cells[3] = ['Power', S.making(G) ? `+${S.making(G).toFixed(1)}` : 'none']; } else if (v.cells && v.parts.some((p) => PARTS[p.type].fold) && v.landed && G.started) cells[2] = ['Battery', `${Math.round(v.charge * 100)}%`];
  if (hud.wheels !== wheels) { hud.wheels = wheels; for (const [id, a, b, n] of [['f-left', '⟲', '←', 'left'], ['f-right', '⟳', '→', 'right']]) { $(id).textContent = wheels ? b : a; $(id).setAttribute('aria-label', wheels ? `Drive ${n}` : `Turn ${n}`); } }
  $('f-read').replaceChildren(...cells.map(([k, x]) => make('div', {}, make('dt', {}, k), make('dd', { class: k === 'Climb' && climb < -8 && alt < 300 ? 'warn' : '' }, x))));
  const rate = S.WARPS[G.warp];
  $('f-rate').textContent = `${rate >= 1e6 ? `${rate / 1e6}M` : rate.toLocaleString('en')}×  ${clock(G.t)}`;
  const t = Math.round(G.thr * 100), slide = $('f-slide');
  slide.style.setProperty('--level', G.thr); slide.setAttribute('aria-valuenow', t); slide.lastElementChild.textContent = `${t}%`;
  const next = nextStage(v.secs), fuel = Math.round(S.fuelLeft(v) * 100), st = $('f-stage');
  st.lastElementChild.textContent = !next ? 'done' : next.chutes.length ? 'parachute' : next.drop.length ? (next.light.length ? 'drop + light' : 'drop') : 'light engines';
  st.disabled = !next || G.over;
  st.classList.toggle('dry', !!next && G.started && fuel === 0);
  $('f-thr').style.setProperty('--fuel', fuel / 100);
  if (holdButtons.key !== helpKey()) holdButtons();
  extras();
  $('fly').classList.toggle('driving', wheels && !next && !v.parts.some((p) => PARTS[p.type].engine));
  listStages($('f-stages'), G.over ? [] : stagePlan(v.secs), doStage, { only: true });
  coach();
  if (mapOn) {
    panel();
    const text = $('plan-text'), n = G.node;
    if (text && n) {
      const dv = n.vec ? Math.hypot(...n.vec) : Math.hypot(n.pro, n.rad), { a, ve } = S.power(G), long = a ? ve / a * (1 - Math.exp(-dv / ve)) : 0, got = map.plan?.find((l) => l.id === G.target && l.id !== G.body);
      text.textContent = `${Math.round(dv).toLocaleString('en')} m/s ${n.t > G.t ? `in ${clock(n.t - G.t)}` : 'now'}${a ? `, takes ${clock(long)}` : ', no engine running'}${got ? `. Reaches ${G.target}, passing ${dist(Math.max(0, got.o.rp - BODIES[G.target].R))} up.` : '.'}`;
    }
  }
}
const lowest = () => { const v = G.v; let y = 0; const r = Math.hypot(v.x, v.y) || 1; for (const p of v.parts) for (const [i, j] of [[0, 0], [p.w, 0], [0, p.h], [p.w, p.h]]) { const [a, b] = S.offset(v, p.x + i, p.y + j); y = Math.min(y, (a * v.x + b * v.y) / r); } return -y; };

/* ---- Input ---- */
const press = { left: false, right: false };
function pickPart(s) {
  const v = G.v, th = Math.atan2(v.y, v.x), turn = Math.PI / 2 - th + v.ang, x = (s.x - W / 2 - cam.x) / cam.zoom, y = (H * 0.46 + cam.y - s.y) / cam.zoom, c = Math.cos(-turn), n = Math.sin(-turn);
  const i = (x * c - y * n + v.cx) * 2, j = (x * n + y * c + v.cy) * 2, pad = 8 / cam.zoom;
  const hit = (p) => i >= p.x && i <= p.x + p.w && j >= p.y && j <= p.y + p.h;
  return v.parts.find((p) => PARTS[p.type].shroud && hit(p)) || v.parts.find(hit) || v.parts.find((p) => i >= p.x - pad && i <= p.x + p.w + pad && j >= p.y - pad && j <= p.y + p.h + pad);
}
export function setup(onLeave) {
  leave = onLeave;
  $('f-menu').onclick = menu; $('f-map').onclick = () => setMap(!mapOn); $('f-stage').onclick = doStage;
  $('f-slow').onclick = () => warp(-1); $('f-fast').onclick = () => warp(1);
  $('f-full').onclick = () => setThr(1); $('f-cut').onclick = () => setThr(0);
  for (const side of ['left', 'right']) {
    const b = $(`f-${side}`);
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); press[side] = true; });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, () => { press[side] = false; });
  }
  const slide = $('f-slide');
  let sliding = null;
  const level = (e) => { const r = slide.getBoundingClientRect(); setThr((r.bottom - 8 - e.clientY) / (r.height - 16)); };
  slide.addEventListener('pointerdown', (e) => { sliding = e.pointerId; slide.setPointerCapture(e.pointerId); level(e); });
  slide.addEventListener('pointermove', (e) => { if (sliding === e.pointerId) level(e); });
  for (const k of ['pointerup', 'pointercancel']) slide.addEventListener(k, () => { sliding = null; });
  gestures(canvas, {
    pan: (dx, dy) => { const c = mapOn ? map : cam; c.x += dx; c.y += dy; if (!mapOn) { const m = Math.max(W, H) * 0.6; c.x = Math.max(-m, Math.min(m, c.x)); c.y = Math.max(-m, Math.min(m, c.y)); } },
    zoom: (k, x, y) => {
      const c = mapOn ? map : cam, lo = mapOn ? 1e-11 : 4e-4, hi = mapOn ? 0.05 : 60, z = Math.max(lo, Math.min(hi, c.zoom * k));
      k = z / c.zoom;
      if (mapOn) { c.x = x - c.cx - (x - c.cx - c.x) * k; c.y = y - c.cy - (y - c.cy - c.y) * k; } else { c.x *= k; c.y *= k; }
      c.zoom = z;
    },
    tap: (s) => {
      if (mapOn) {
        const hit = map.spots.filter((p) => Math.hypot(p.x - s.x, p.y - s.y) < Math.max(26, Math.min(p.r, 200))).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
        if (hit) { G.target = hit.id; G.path = null; if (!G.node) panel(true); toast(`Going to ${hit.id}`, 1400); }
        return;
      }
      const p = pickPart(s);
      if (p) { toast(S.poke(G, p), 1500); if (PARTS[p.type].engine || PARTS[p.type].sep || PARTS[p.type].chute) G.started = true; clunk(); } else { cam.x = 0; cam.y = 0; }
    },
  });
  addEventListener('keydown', (e) => {
    if (!open || paused || $('sheet').open) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.target.id === 'f-slide' && (k === 'Home' || k === 'End')) return setThr(k === 'End' ? 1 : 0);
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k); wake();
    const act = { ' ': () => { document.activeElement?.blur(); doStage(); }, m: () => setMap(!mapOn), z: () => setThr(1), x: () => setThr(0), '.': () => warp(1), ',': () => warp(-1), g: () => { G.v.legs = !G.v.legs; }, p: () => { G.v.panels = !G.v.panels; }, t: () => setHold('steady'), Escape: menu }[k];
    act?.();
  });
  addEventListener('keyup', (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
  addEventListener('blur', () => keys.clear());
  document.addEventListener('visibilitychange', () => { if (!open) return; if (document.hidden) { store(); keys.clear(); rumble(0, 0); } last = performance.now(); });
  setInterval(() => { if (open && !paused) store(); }, 15000);
}
