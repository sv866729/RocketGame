// Small helpers shared by every screen.
export const $ = (id) => document.getElementById(id);

/** make('button', { class: 'hot', onclick }, 'Text', child...) */
export function make(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  if (tag === 'button') el.type = 'button';
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'disabled' || k === 'hidden' || k === 'checked' || k === 'value') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
let timer = 0;
export function toast(text, ms = 2600) {
  const t = $('toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('on'), ms);
}
/** A panel over the game. Returns a function that closes it. */
export function sheet(title, content, { onclose, locked } = {}) {
  const d = $('sheet');
  if (d.open) d.close();
  d.replaceChildren(make('header', {}, make('h2', {}, title), locked ? null : make('button', { class: 'plain', 'aria-label': 'Close', onclick: () => d.close() }, '✕')), make('div', { class: 'body' }, ...content));
  d.onclose = () => onclose?.();
  d.oncancel = (e) => { if (locked) e.preventDefault(); };
  d.onclick = (e) => { if (e.target === d && !locked) d.close(); };
  d.showModal();
  return () => { if (d.open) d.close(); };
}
/** Sizes a canvas to the screen and returns its drawing context, in CSS pixels. */
export function fit(canvas) {
  const k = Math.min(3, devicePixelRatio || 1), W = canvas.clientWidth, H = canvas.clientHeight, w = Math.round(W * k), h = Math.round(H * k);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d');
  g.setTransform(k, 0, 0, k, 0, 0);
  return [g, W, H];
}
/** Calls fn once, then again and again while the button is held. */
export function repeat(button, fn) {
  let wait = 0, n = 0;
  const stop = () => { clearTimeout(wait); wait = 0; }, tick = () => { fn(++n); wait = setTimeout(tick, n > 12 ? 45 : 90); };
  button.addEventListener('pointerdown', (e) => { if (e.button) return; stop(); n = 0; fn(0); wait = setTimeout(tick, 380); });
  for (const k of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(k, stop);
  button.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(0); } });
}
/** Drag, pinch and wheel for a canvas. */
export function gestures(canvas, { down, move, up, tap, pan, zoom }) {
  const live = new Map();
  let moved = 0, own = false;
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    live.set(e.pointerId, spot(e));
    if (live.size === 1) { moved = 0; own = !!down?.(spot(e), e); } else if (own) { own = false; up?.(null); } // a second finger turns a drag into a pinch
    if (live.size > 1) moved = 99;
  });
  canvas.addEventListener('pointermove', (e) => {
    const a = live.get(e.pointerId);
    if (!a) return;
    const b = spot(e);
    if (live.size === 1) {
      moved += Math.hypot(b.x - a.x, b.y - a.y);
      if (own) move?.(b, e, moved); else if (moved > 6) pan?.(b.x - a.x, b.y - a.y);
    } else {
      const other = [...live].find(([id]) => id !== e.pointerId)[1], was = Math.hypot(a.x - other.x, a.y - other.y), now = Math.hypot(b.x - other.x, b.y - other.y);
      if (was > 10 && now > 10) zoom?.(now / was, (b.x + other.x) / 2, (b.y + other.y) / 2);
      pan?.((b.x - a.x) / 2, (b.y - a.y) / 2);
    }
    live.set(e.pointerId, b);
  });
  const end = (e) => {
    if (!live.delete(e.pointerId)) return;
    const s = spot(e), quick = moved <= 6 && e.type === 'pointerup';
    if (own && !live.size) { own = false; up?.(e.type === 'pointerup' && !quick ? s : null); }
    if (quick && !live.size) tap?.(s);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); const s = spot(e); zoom?.(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), s.x, s.y); }, { passive: false });
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
}
export const dist = (m) => { const a = Math.abs(m); return a < 10000 ? `${Math.round(m).toLocaleString('en')} m` : a < 1e6 ? `${(m / 1000).toFixed(1)} km` : a < 1e9 ? `${Math.round(m / 1000).toLocaleString('en')} km` : `${(m / 1e9).toFixed(2)}M km`; };
export const clock = (s) => {
  if (s < 0) return `-${clock(-s)}`;
  if (s >= 86400 * 2) return `${(s / 86400).toFixed(s > 864000 ? 0 : 1)} days`;
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, q = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${q}` : `${m}:${q}`;
};
