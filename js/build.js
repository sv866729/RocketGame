// The yard: drag parts from the shelf, snap them together, launch.
import { $, make, toast, sheet, fit, gestures } from './ui.js';
import { load, save } from './store.js';
import { PARTS, CATS, CELL, overlap, inside, joined, link, flood, rootOf, report, dryMass, maxFuel, sleeve, widthBelow, sections, stagePlan } from './parts.js';
import { listStages } from './stages.js';
import { drawPart, drawSleeve } from './art.js';
import { clunk } from './sound.js';

const canvas = $('yard'), LIMIT = 60; // cells either side of the middle
let design = load('draft', null) || { name: 'New rocket', parts: [] };
let cam = { x: 0, y: 0, zoom: 14 }, sel = null, mirror = true, cat = 'command', drag = null, past = [], sizes = {}, open = false, W = 0, H = 0, stats = null, marked = null; // marked: the stage picked in the list, to show its parts
let launch = () => {};

const copy = (parts) => parts.map(({ links, sec, ...p }) => ({ ...p }));
const X = (x) => W / 2 + cam.x + x * cam.zoom, Y = (y) => H / 2 + cam.y - y * cam.zoom;
const cellAt = (s) => [(s.x - W / 2 - cam.x) / cam.zoom, (H / 2 + cam.y - s.y) / cam.zoom];

export const current = () => ({ name: design.name, parts: copy(design.parts) });
export function setDesign(d) {
  design = { name: d.name, parts: copy(d.parts) }; past = []; sel = null;
  changed(false);
  if (open) frame();
}
function remember() { past.push(JSON.stringify(copy(design.parts))); if (past.length > 80) past.shift(); }
function changed(draw = true) {
  link(design.parts);
  marked = null;
  stats = report(copy(design.parts));
  save('draft', current());
  if (draw) refresh();
}

/* ---- Placing ---- */
const free = (parts, others) => parts.every((p) => p.y >= -200 && p.x >= -LIMIT && p.x + p.w <= LIMIT && !others.some((q) => overlap(p, q)));
const mirrored = (p) => ({ ...p, x: -p.x - p.w, flip: PARTS[p.type].radial ? !p.flip : p.flip });
const oneSide = (parts) => parts.every((p) => p.x >= 0) || parts.every((p) => p.x + p.w <= 0);
/** Side parts face away from whatever they are attached to. */
function face(parts, others) {
  for (const p of parts) if (PARTS[p.type].radial) {
    const host = [...others, ...parts].find((q) => q !== p && !PARTS[q.type].radial && joined(p, q) === 'side');
    if (host) p.flip = host.x > p.x;
  }
}
/** Finds the nearest spot where the held parts join the rocket. Tries matching widths for new parts. */
function snap(held, others, fresh) {
  const reach = Math.max(3, Math.ceil(34 / cam.zoom));
  let best = null;
  const options = [held];
  if (fresh && PARTS[held[0].type].wide) for (const w of new Set(others.filter((q) => !PARTS[q.type].radial).flatMap((q) => [q.w, widthBelow(q, others), q.tw ?? PARTS[q.type].narrow ?? q.w]))) {
    const p = held[0];
    if (w !== p.w && w >= 2) options.push([{ ...p, w, x: Math.round(p.x + (p.w - w) / 2), ...(p.tw ? { tw: Math.max(2, w - 2) } : {}) }]);
  }
  for (const opt of options) for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) {
    const moved = opt.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
    let bonus = 0, touch = false;
    for (const p of moved) for (const q of others) {
      if (Math.abs(p.y + p.h / 2 - q.y - q.h / 2) > (p.h + q.h) / 2 || Math.abs(p.x + p.w / 2 - q.x - q.w / 2) > (p.w + q.w) / 2) continue;
      const how = joined(p, q);
      if (!how) continue;
      touch = true;
      if (how !== 'side') {
        if (p.x + p.w / 2 === q.x + q.w / 2) bonus = Math.max(bonus, 5 + (p.w === (how === 'below' ? widthBelow(q, others) : q.tw ?? PARTS[q.type].narrow ?? q.w) ? 3 : 0));
      } else if (p.y === q.y || p.y + p.h === q.y + q.h) bonus = Math.max(bonus, 0.6);
    }
    if (!touch) continue;
    const score = dx * dx + dy * dy - bonus + (opt === held ? 0 : 0.5);
    if ((best && score >= best.score) || !free(moved, others)) continue;
    best = { score, parts: moved };
  }
  return best?.parts || null;
}
/** The part, plus everything that hangs from it on the side away from the capsule. */
function hanging(p) {
  const root = rootOf(design.parts);
  if (!root || p === root) return [...flood(p)];
  const kept = flood(root, (q) => q === p);
  return kept.has(p) || flood(root).has(p) ? [p, ...[...flood(p)].filter((q) => q !== p && !kept.has(q))] : [...flood(p)];
}
const twins = (parts) => (mirror && oneSide(parts) ? parts.map((p) => design.parts.find((q) => q.type === p.type && q.x === -p.x - p.w && q.y === p.y && q.w === p.w && q.h === p.h && q !== p)) : []).filter(Boolean);
const fresh = (type) => { const s = PARTS[type], z = sizes[type] || {}; return { type, x: 0, y: 0, w: z.w || s.w, h: z.h || s.h, ...(s.tw ? { tw: z.tw || s.tw } : {}) }; };

function hold(parts, s, isNew) {
  const [cx, cy] = cellAt(s), first = parts[0];
  drag = { parts: copy(parts), from: isNew ? null : parts, others: design.parts, isNew, lift: 0, dx: first.x - cx, dy: first.y - cy, s };
  if (!isNew) {
    const pair = twins(parts), out = new Set([...parts, ...pair]);
    drag.others = design.parts.filter((p) => !out.has(p));
    drag.pair = pair.length > 0;
  }
  drag.parts.forEach((p) => { p.ox = p.x - first.x; p.oy = p.y - first.y; });
  $('bin').hidden = false;
  moveHeld(s);
}
function moveHeld(s) {
  const [cx, cy] = cellAt({ x: s.x, y: s.y - drag.lift });
  drag.s = s;
  const x = Math.round(cx + drag.dx), y = Math.round(cy + drag.dy), raw = drag.parts.map(({ ox, oy, ...p }) => ({ ...p, x: x + ox, y: y + oy }));
  drag.over = s.y > H - $('palette').offsetHeight && !wide() || (wide() && s.x < $('palette').offsetWidth);
  const near = snap(raw, drag.others, drag.isNew);
  drag.ok = !!near || free(raw, drag.others);
  drag.show = near || raw;
  face(drag.show, drag.others);
  drag.twin = null;
  if (mirror && near && oneSide(drag.show) && (drag.pair || near)) {
    const t = drag.show.map(mirrored);
    if (free(t, [...drag.others, ...drag.show])) drag.twin = t;
  }
}
function drop(cancel) {
  const d = drag;
  drag = null;
  $('bin').hidden = true;
  if (cancel) return;
  if (d.over) { if (!d.isNew) { remember(); design.parts = d.others; sel = null; changed(); } return; }
  if (!d.ok) { toast('No room there'); return; }
  remember();
  design.parts = [...d.others, ...d.show, ...(d.twin || [])];
  sel = d.show[0];
  clunk();
  changed();
}
const wide = () => W > H && H < 560;

/** Tapping a shelf item puts it in the most sensible free spot. */
function autoPlace(type) {
  const p = fresh(type), s = PARTS[type], all = design.parts;
  if (!all.length) { p.x = -p.w / 2; return add([p]); }
  const middle = all.filter((q) => !PARTS[q.type].radial && Math.abs(q.x + q.w / 2) < 0.6), base = sel && all.includes(sel) ? sel : null, spots = [];
  const stack = (q, up) => { const w = s.wide ? (up ? q.tw ?? PARTS[q.type].narrow ?? q.w : widthBelow(q, all)) : p.w, n = { ...p, w, x: q.x + (q.w - w) / 2, y: up ? q.y + q.h : (s.sep && all.find((r) => PARTS[r.type].wheel && r.y + r.h === q.y) || q).y - p.h, ...(s.tw ? { tw: Math.max(2, w - 2) } : {}) }; spots.push(n); };
  if (s.shroud) { // cover everything above the highest separator
    const seat = middle.filter((q) => q.type === 'sep' && all.some((r) => r.y >= q.y + q.h)).sort((a, b) => b.y - a.y)[0];
    if (!seat) return toast('Put a separator under your cargo first, then add the fairing.');
    const load = all.filter((q) => q.y >= seat.y + seat.h), half = Math.max(seat.w / 2, ...load.map((q) => Math.max(q.x + q.w, -q.x))), w = 2 * Math.ceil(half), n = { ...p, w, x: -w / 2, y: seat.y + seat.h };
    n.h = Math.max(6, Math.ceil(Math.max(...load.map((q) => q.y + q.h)) - n.y + w * 0.4));
    return w <= 12 && free([n], all) ? add([n]) : toast('The cargo is too wide for a fairing');
  }
  if (s.wheel) for (const q of [...(base ? [base, ...base.links] : []), ...middle].filter((r) => PARTS[r.type].bottom && !PARTS[r.type].wheel && !PARTS[r.type].engine && r.w >= p.w * 2)) for (let x = q.x + q.w - p.w; x >= 0; x--) spots.push({ ...p, x, y: q.y - p.h });
  if (s.radial) {
    const near = base && PARTS[base.type].radial ? base.links.filter((q) => PARTS[q.type].side) : [];
    const hosts = [...(base ? [base] : []), ...near, ...middle.filter((q) => PARTS[q.type].side).sort((a, b) => a.y - b.y)];
    for (const q of hosts) for (let y = type === 'sidechute' ? q.y + q.h - p.h : q.y; y >= q.y && y + p.h <= Math.max(q.y + q.h, q.y + p.h); y += type === 'sidechute' ? -1 : 1) spots.push({ ...p, x: q.x + q.w, y });
  } else {
    const order = [...middle].sort((a, b) => a.y - b.y), low = order[0], high = order[order.length - 1];
    if (base && !PARTS[base.type].radial) stack(base, !!(s.bottom && !s.top));
    if (base) { if (s.side && PARTS[base.type].sep && PARTS[base.type].radial) for (let y = base.y - 2; y > base.y - p.h; y--) spots.push({ ...p, x: base.x >= 0 ? base.x + base.w : base.x - p.w, y }, { ...p, x: base.x >= 0 ? base.x + base.w : base.x - p.w, y: 2 * base.y - y - 2 }); if (!PARTS[base.type].radial) stack(base, !(s.bottom && !s.top)); }
    if (low) stack(low, false);
    if (high) stack(high, true);
  }
  for (const n of spots) {
    if (!Number.isInteger(n.x) || !free([n], all) || !all.some((q) => joined(n, q))) continue;
    face([n], all);
    const t = mirror && oneSide([n]) ? mirrored(n) : null;
    return add(t && free([t], [...all, n]) ? [n, t] : [n]);
  }
  toast(PARTS[type].radial ? 'Needs a part with free space on its side' : 'No free spot. Drag it where you want it.');
}
function add(parts) { remember(); design.parts = [...design.parts, ...parts]; sel = parts[0]; clunk(); changed(); reveal(parts[0]); }
/** Zooms out if a part ended up behind the panels. */
function reveal(p) { const r = $('inspect').getBoundingClientRect(); if (Y(p.y) > r.top || Y(p.y + p.h) < 120) frame(); }

/** Changes the size of a part, and moves what hangs below it to match. */
function resize(p, key, by) {
  const before = JSON.stringify(copy(design.parts)), group = [p, ...twins([p])];
  for (const q of group) {
    const below = new Set();
    if (key === 'h') {
      const rest = (start) => flood(start, (r) => r === q), root = rootOf(design.parts);
      for (const r of q.links) if (r.y + r.h === q.y) { const g = rest(r); if (!g.has(root) || r === root) g.forEach((k) => below.add(k)); }
      if (root && below.has(root)) below.clear();
      q.h += by;
      if (!PARTS[q.type].shroud) { q.y -= by; for (const r of below) r.y -= by; }
    } else if (key === 'w') {
      const side = q.links.find((r) => PARTS[r.type].radial && PARTS[r.type].sep), dir = side ? Math.sign(q.x - side.x) : 0;
      q.x += dir > 0 ? 0 : dir < 0 ? -by : -by / 2;
      q.w += by;
      for (const r of q.links) if (PARTS[r.type].radial && !PARTS[r.type].sep) r.x += r.x > q.x ? (r.x >= q.x + q.w - by ? by / 2 : 0) : -by / 2; // fins and legs stay on the surface
      for (const r of q.links) if (PARTS[r.type].sep && PARTS[r.type].radial && !dir) for (const k of flood(r, (z) => z === q)) k.x += r.x > q.x ? by / 2 : -by / 2;
    } else q.tw += by;
  }
  const clash = design.parts.some((a, i) => design.parts.some((b, j) => j > i && overlap(a, b)));
  if (clash) { const at = design.parts.indexOf(p); design.parts = JSON.parse(before); sel = design.parts[at]; changed(); toast('Not enough room'); return; }
  past.push(before);
  sizes[p.type] = { w: p.w, h: p.h, tw: p.tw };
  changed();
  reveal(design.parts.reduce((a, b) => (b.y < a.y ? b : a)));
}

/* ---- Panels ---- */
function inspect() {
  const box = $('inspect'), p = sel;
  box.hidden = !p;
  if (!p) return;
  const s = PARTS[p.type], step = (name, key, by, lo, hi, value) => make('div', { class: 'step' }, make('span', {}, name),
    make('button', { 'aria-label': `${name} smaller`, disabled: p[key] <= lo, onclick: () => resize(p, key, -by) }, '−'), make('b', {}, `${value * CELL} m`), make('button', { 'aria-label': `${name} bigger`, disabled: p[key] >= hi, onclick: () => resize(p, key, by) }, '+'));
  const mass = dryMass(p) + maxFuel(p);
  box.replaceChildren(...[
    make('div', { class: 'what' }, make('strong', {}, s.name), make('small', {}, `${s.sun || s.watts ? `${s.sun ? 'Solar power' : 'Steady power'} ${s.sun || s.watts} · ` : s.cell ? `Battery ${s.cell} · ` : ''}${mass < 1000 ? `${Math.round(mass)} kg` : `${(mass / 1000).toFixed(1)} t`}${s.thrust ? ` · ${Math.round(s.thrust / 1000)} kN · efficiency ${s.sea}/${s.vac} s` : ''}`), s.note && (s.cat === 'sat' || s.cat === 'rover') && !s.wide ? make('small', {}, s.note) : null),
    s.wide && step('Width', 'w', 2, p.tw ? Math.max(2, 2) : 2, 12, p.w), p.tw !== undefined && step('Top', 'tw', 2, 2, 12, p.tw), s.tall && step('Height', 'h', 1, 1, 60, p.h),
    make('button', { class: 'plain bad', onclick: () => { remember(); const out = new Set([p, ...twins([p])]); design.parts = design.parts.filter((q) => !out.has(q)); sel = null; changed(); } }, 'Remove'),
  ].filter(Boolean));
}
function refresh() {
  $('b-name').textContent = design.name;
  $('b-undo').disabled = !past.length;
  const t = stats.twr, label = !stats.mass ? 'Add a capsule or probe to begin' : null;
  $('b-stats').replaceChildren(...(label ? [label] : [
    make('span', {}, make('b', {}, `${(stats.mass / 1000).toFixed(1)} t`), ' mass'),
    make('span', { class: t < 1.05 ? 'warn' : '' }, make('b', {}, t.toFixed(2)), ' lift'),
    make('span', {}, make('b', {}, Math.round(stats.dv).toLocaleString('en')), ' m/s'),
  ]));
  inspect();
  stages();
}
/** The stage list. Tapping one outlines its parts on the rocket. */
function stages() {
  const root = rootOf(design.parts), plan = root ? stagePlan(sections([...flood(root)], root)) : [];
  listStages($('b-stages'), plan, (s, i) => { marked = marked?.i === i ? null : { i, parts: new Set([...s.drop.flatMap((d) => [...d.seps]), ...s.light, ...s.chutes]) }; sel = null; refresh(); }, { chosen: marked?.i ?? -1 });
  const foot = $('inspect').hidden ? $('palette') : $('inspect');
  $('b-stages').style.setProperty('--floor', `${Math.round(wide() && $('inspect').hidden ? canvas.clientHeight - 10 : foot.getBoundingClientRect().top - 8)}px`);
}
function details() {
  const go = (dv) => (dv > 5400 ? 'Enough for a Moon landing and the trip home.' : dv > 3300 ? 'Enough to fly around the Moon.' : dv > 2500 ? 'Enough to reach orbit.' : 'Enough for a hop. Orbit takes about 2,500 m/s.');
  sheet(design.name, stats.mass ? [
    make('p', {}, `Lift ${stats.twr.toFixed(2)}: engine push compared with weight at lift-off. ${stats.twr < 1.05 ? 'Below 1 it can\'t leave the ground. Add engines or remove fuel.' : 'Between 1.3 and 2 works well.'}`),
    make('p', {}, `Total speed change ${Math.round(stats.dv).toLocaleString('en')} m/s. ${go(stats.dv)}`),
    make('h3', {}, 'What each press of Stage does'),
    make('ol', { class: 'stages' }, ...stats.stages.map((s) => make('li', {}, s.text, s.dv > 1 ? make('b', {}, `${Math.round(s.dv).toLocaleString('en')} m/s`) : null))),
    ...(stats.loose ? [make('p', { class: 'warn' }, `${stats.loose} part${stats.loose > 1 ? 's aren\'t' : ' isn\'t'} attached and will be left behind.`)] : []),
  ] : [make('p', {}, 'Every rocket needs a capsule, probe core, satellite core or rover body to fly it.')]);
}
export const rockets = () => load('rockets', []);
function saveRocket() {
  const name = make('input', { value: design.name, maxlength: 30, 'aria-label': 'Rocket name', id: 'rocket-name', autocomplete: 'off' });
  const keep = () => {
    design.name = name.value.trim() || 'My rocket';
    const list = rockets().filter((r) => r.name !== design.name);
    const ok = save('rockets', [{ ...current(), saved: Date.now() }, ...list]);
    close(); changed(); toast(ok ? `Saved ${design.name}` : 'Couldn\'t save. This device\'s storage may be full.');
  };
  const close = sheet('Save rocket', [make('form', { onsubmit: (e) => { e.preventDefault(); keep(); } }, name, make('button', { class: 'hot', type: 'submit' }, 'Save')),
    make('button', { onclick: () => { close(); remember(); design = { name: 'New rocket', parts: [] }; sel = null; changed(); frame(); } }, 'Clear and start a new one')]);
}

function shelf() {
  $('cats').replaceChildren(...Object.entries(CATS).map(([id, name]) => make('button', { 'aria-pressed': id === cat, onclick: () => { cat = id; shelf(); } }, name)));
  $('shelf').replaceChildren(...Object.entries(PARTS).filter(([, s]) => s.cat === cat).map(([type, s]) => {
    const art = make('canvas', { width: 128, height: 128 }), item = make('button', { class: 'item', title: s.note, 'data-part': type }, art, make('span', {}, s.name)), g = art.getContext('2d'), p = fresh(type);
    const k = Math.min(108 / (p.w + (type === 'leg' ? 0.5 : 0)), 112 / p.h, 26);
    g.translate(64 - p.w * k / 2, 64 + p.h * k / 2); g.scale(k, -k); drawPart(g, p);
    let start = null;
    item.addEventListener('pointerdown', (e) => { if (!e.button) start = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
    item.addEventListener('pointermove', (e) => {
      if (!start || start.id !== e.pointerId) return;
      if (!drag && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
        item.setPointerCapture(e.pointerId);
        const n = fresh(type), s0 = { x: e.clientX, y: e.clientY }, [cx, cy] = cellAt(s0);
        n.x = cx - n.w / 2; n.y = cy - n.h / 2;
        hold([n], s0, true);
        drag.lift = e.pointerType === 'touch' ? 60 : 0; // keep the part visible above the finger
      }
      if (drag) moveHeld({ x: e.clientX, y: e.clientY });
    });
    const end = (e) => { start = null; if (drag) { item.dragged = true; drop(e.type !== 'pointerup'); setTimeout(() => { item.dragged = false; }, 50); } };
    item.addEventListener('pointerup', end); item.addEventListener('pointercancel', end);
    item.addEventListener('click', () => { if (!item.dragged) autoPlace(type); });
    return item;
  }));
  $('shelf').scrollLeft = 0;
}

/* ---- Canvas ---- */
function frame() {
  W = canvas.clientWidth; H = canvas.clientHeight;
  const ps = design.parts, side = wide() ? $('palette').offsetWidth : 0, card = Math.max(wide() ? 0 : 74, $('inspect').hidden ? 0 : $('inspect').offsetHeight + 10), foot = (wide() ? 0 : $('palette').offsetHeight) + card, roomH = H - foot - (wide() ? 140 : 190), roomW = W - side - 90;
  if (!ps.length) { cam = { x: side / 2, y: -foot / 2 + 40, zoom: 16 }; return; }
  const x0 = Math.min(...ps.map((p) => p.x)), x1 = Math.max(...ps.map((p) => p.x + p.w)), y0 = Math.min(...ps.map((p) => p.y)), y1 = Math.max(...ps.map((p) => p.y + p.h));
  const zoom = Math.max(3, Math.min(20, Math.max(60, roomH) / (y1 - y0 + 4), roomW / (x1 - x0 + 4)));
  cam = { zoom, x: side / 2 - (x0 + x1) / 2 * zoom, y: (120 + H - foot - 40) / 2 - H / 2 + (y0 + y1) / 2 * zoom };
}
function pick(s) {
  const [x, y] = cellAt(s), pad = Math.min(1.2, 10 / cam.zoom);
  const hit = (p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
  return design.parts.findLast((p) => hit(p) && !PARTS[p.type].shroud) || design.parts.findLast(hit) || design.parts.find((p) => x >= p.x - pad && x <= p.x + p.w + pad && y >= p.y - pad && y <= p.y + p.h + pad);
}
let grabbed = null;
gestures(canvas, {
  down: (s) => { grabbed = pick(s); return !!grabbed; },
  move: (s, e, moved) => { if (!drag && moved > 6 && grabbed) hold([grabbed, ...hanging(grabbed).filter((p) => p !== grabbed)], s, false); if (drag) moveHeld(s); },
  up: (s) => { if (drag) drop(!s); grabbed = null; },
  tap: (s) => { sel = pick(s) || null; marked = null; refresh(); },
  pan: (dx, dy) => { cam.x += dx; cam.y += dy; },
  zoom: (k, x, y) => { const z = Math.max(2.5, Math.min(60, cam.zoom * k)); k = z / cam.zoom; cam.x = x - W / 2 - (x - W / 2 - cam.x) * k; cam.y = y - H / 2 - (y - H / 2 - cam.y) * k; cam.zoom = z; },
});
function draw() {
  if (!open) return;
  requestAnimationFrame(draw);
  let g;
  [g, W, H] = fit(canvas);
  g.fillStyle = '#12244a'; g.fillRect(0, 0, W, H);
  const z = cam.zoom, x0 = Math.floor(-(W / 2 + cam.x) / z), x1 = Math.ceil((W / 2 - cam.x) / z), y0 = Math.floor((cam.y - H / 2) / z), y1 = Math.ceil((H / 2 + cam.y) / z);
  for (const [n, a] of [[2, z > 9 ? 0.07 : 0], [10, 0.13]]) {
    if (!a) continue;
    g.strokeStyle = `rgba(170,205,255,${a})`; g.lineWidth = 1; g.beginPath();
    for (let x = Math.ceil(x0 / n) * n; x <= x1; x += n) { g.moveTo(X(x), 0); g.lineTo(X(x), H); }
    for (let y = Math.ceil(y0 / n) * n; y <= y1; y += n) { g.moveTo(0, Y(y)); g.lineTo(W, Y(y)); }
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,154,85,.4)'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(X(0), 0); g.lineTo(X(0), H); g.stroke(); g.setLineDash([]);
  g.save(); g.translate(X(0), Y(0)); g.scale(z, -z);
  const root = rootOf(design.parts), whole = root ? flood(root) : new Set(design.parts), out = drag && !drag.isNew ? new Set(design.parts.filter((p) => !drag.others.includes(p))) : null;
  for (const p of design.parts) {
    if (out?.has(p)) continue;
    if (!PARTS[p.type].shroud) drawPart(g, p);
    if (!whole.has(p) && !drag) { g.strokeStyle = '#ff5a4a'; g.lineWidth = 2 / z; g.setLineDash([4 / z, 3 / z]); g.strokeRect(p.x, p.y, p.w, p.h); g.setLineDash([]); }
  }
  // Sleeves are see-through here so the engine inside can still be picked
  const shown = drag ? [...design.parts.filter((p) => !out?.has(p)), ...drag.show, ...(drag.twin || [])] : design.parts;
  for (const p of shown) { const s = sleeve(p, shown); if (s) { g.globalAlpha = s.solid ? 1 : 0.6; drawSleeve(g, p, s); g.globalAlpha = 1; } }
  for (const p of design.parts) if (PARTS[p.type].shroud && !out?.has(p)) { g.globalAlpha = 0.45; drawPart(g, p); g.globalAlpha = 1; } // so you can see your cargo
  if (sel && !drag && design.parts.includes(sel)) { g.strokeStyle = '#ffe27a'; g.lineWidth = 2.5 / z; for (const p of [sel, ...twins([sel])]) g.strokeRect(p.x - 0.12, p.y - 0.12, p.w + 0.24, p.h + 0.24); }
  if (marked && !drag) { g.strokeStyle = '#7cf0b1'; g.lineWidth = 3 / z; for (const p of marked.parts) g.strokeRect(p.x - 0.15, p.y - 0.15, p.w + 0.3, p.h + 0.3); }
  if (drag) {
    for (const p of [...drag.show, ...(drag.twin || [])]) { g.globalAlpha = drag.over ? 0.35 : PARTS[p.type].shroud ? 0.5 : 0.9; drawPart(g, p); if (!drag.over) { g.strokeStyle = drag.ok ? '#7cf0b1' : '#ff5a4a'; g.lineWidth = 2 / z; g.strokeRect(p.x, p.y, p.w, p.h); } }
    g.globalAlpha = 1;
  }
  g.restore();
}
function undo() { if (!past.length) return; design.parts = JSON.parse(past.pop()); sel = null; changed(); }
export function openYard() { open = true; W = canvas.clientWidth; H = canvas.clientHeight; shelf(); changed(); frame(); requestAnimationFrame(draw); }
export function closeYard() { open = false; if (drag) drop(true); }
export function setup(onLaunch, onHome) {
  launch = onLaunch;
  $('b-home').onclick = onHome; $('b-name').onclick = saveRocket; $('b-stats').onclick = details; $('b-undo').onclick = undo; $('b-fit').onclick = frame;
  $('b-mirror').onclick = () => { mirror = !mirror; $('b-mirror').setAttribute('aria-pressed', mirror); toast(mirror ? 'Mirror on: side parts come in pairs' : 'Mirror off'); };
  $('b-launch').onclick = () => {
    if (!stats.mass) return toast('Add a capsule, probe core, satellite core or rover body first');
    if (stats.loose) toast(`${stats.loose} loose part${stats.loose > 1 ? 's' : ''} left behind`);
    launch(current());
  };
  addEventListener('resize', () => { if (open) setTimeout(() => { frame(); stages(); }, 60); });
  addEventListener('keydown', (e) => {
    if (!open || $('sheet').open || e.target.tagName === 'INPUT') return;
    if ((e.key === 'z' && (e.ctrlKey || e.metaKey)) || e.key === 'u') { e.preventDefault(); undo(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { remember(); const gone = new Set([sel, ...twins([sel])]); design.parts = design.parts.filter((p) => !gone.has(p)); sel = null; changed(); }
    if (e.key === 'm') $('b-mirror').click();
  });
}
