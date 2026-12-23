// The look of every part, flame and puff of smoke. Parts are painted once in detail, then reused as pictures.
import { hash } from './bodies.js';
import { PARTS, sleeve } from './parts.js';
import { gear } from './gear.js';

const { min, max, sin, cos, ceil, hypot, PI } = Math, TAU = PI * 2;
const box = (g, x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
const poly = (g, pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); };
const line = (g, pts, color, width) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const fade = (g, y0, y1, a, b) => { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; };

/** A seam all the way round: a dark groove with a bright lower lip. */
const seam = (g, x, y, w) => { box(g, x, y, w, 0.05, 'rgba(20,24,30,.55)'); box(g, x, y - 0.045, w, 0.045, 'rgba(255,255,255,.4)'); };
/** Rivets sit closer together near the edges, which is what makes a flat drawing look round. */
function rivets(g, x, y, w, n = max(6, w * 4)) {
  for (let i = 0; i <= n; i++) { const u = x + w / 2 - cos(PI * i / n) * w * 0.485; box(g, u - 0.025, y - 0.03, 0.05, 0.06, 'rgba(25,29,36,.55)'); box(g, u - 0.025, y + 0.015, 0.05, 0.02, 'rgba(255,255,255,.35)'); }
}
/** Vertical ribs, bunched towards the edges in the same way. */
function ribs(g, x, y, w, h, n, dark = 'rgba(20,24,30,.3)') { for (let i = 1; i < n; i++) { const u = x + w / 2 - cos(PI * i / n) * w / 2; box(g, u, y, 0.05, h, dark); box(g, u + 0.05, y, 0.04, h, 'rgba(255,255,255,.18)'); } }
/** Streaks of grime and scuffs. */
function wear(g, w, h, seed, amount = 1) {
  for (let i = 0; i < w * h * 0.9 * amount + 3; i++) {
    const x = hash(i, seed) * w, len = (0.3 + 1.6 * hash(i, seed + 1)) * min(1.4, h / 3), y = hash(i, seed + 2) * h;
    g.fillStyle = fade(g, y, y - len, `rgba(58,50,42,${0.05 + 0.11 * hash(i, seed + 3)})`, 'rgba(58,50,42,0)');
    g.fillRect(x, y - len, 0.03 + 0.11 * hash(i, seed + 4), len);
  }
}
function words(g, text, x, y, size, color = '#22262d') { g.save(); g.translate(x, y); g.scale(size / 20, -size / 20); g.font = '700 20px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.fillStyle = color; g.fillText(text, 0, 0); g.restore(); }

/** Pumps, pipes and a ribbed nozzle that shows burn colours near its lip. */
function motor(g, x, w, h, { metal, lip, ring, gold }) {
  g.save(); g.translate(x, 0);
  box(g, w * 0.14, h * 0.87, w * 0.72, h * 0.13, '#5a6069'); rivets(g, w * 0.14, h * 0.93, w * 0.72); seam(g, w * 0.14, h * 0.88, w * 0.72);
  poly(g, [[w * 0.2, h * 0.87], [w * 0.28, h * 0.87], [w * 0.44, h * 0.6], [w * 0.38, h * 0.6]], '#43484f'); poly(g, [[w * 0.8, h * 0.87], [w * 0.72, h * 0.87], [w * 0.56, h * 0.6], [w * 0.62, h * 0.6]], '#43484f');
  box(g, w * 0.38, h * 0.56, w * 0.24, h * 0.31, '#7b8189'); seam(g, w * 0.38, h * 0.72, w * 0.24);
  g.fillStyle = gold ? '#a8894c' : '#8b8f95'; g.beginPath(); g.ellipse(w * 0.25, h * 0.68, w * 0.075, h * 0.1, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(w * 0.75, h * 0.7, w * 0.065, h * 0.085, 0, 0, TAU); g.fill();
  g.lineCap = 'round';
  for (const [a, b, c, d, e, f] of [[0.25, 0.6, 0.2, 0.46, 0.34, 0.44], [0.75, 0.62, 0.83, 0.5, 0.68, 0.42], [0.32, 0.84, 0.2, 0.84, 0.25, 0.76]]) { for (const [col, wd] of [['#2b2f35', 0.17], ['#9ba1a9', 0.08]]) { g.strokeStyle = col; g.lineWidth = wd * min(1, w / 4); g.beginPath(); g.moveTo(w * a, h * b); g.quadraticCurveTo(w * c, h * d, w * e, h * f); g.stroke(); } }
  g.lineCap = 'butt';
  const wide = (u) => 0.13 + 0.33 * (1 - u) ** 0.62, bell = () => { g.beginPath(); for (let i = 0; i <= 14; i++) { const u = i / 14; g.lineTo(w * (0.5 - wide(u)), h * 0.58 * u); } for (let i = 14; i >= 0; i--) { const u = i / 14; g.lineTo(w * (0.5 + wide(u)), h * 0.58 * u); } g.closePath(); };
  bell(); g.fillStyle = metal; g.fill(); g.save(); g.clip();
  g.fillStyle = fade(g, 0, h * 0.58, lip, 'rgba(0,0,0,0)'); g.fillRect(0, 0, w, h * 0.58);
  box(g, 0, h * 0.05, w, h * 0.05, 'rgba(120,96,160,.28)'); box(g, 0, h * 0.1, w, h * 0.06, 'rgba(196,150,84,.25)');
  const n = max(10, w * 5); g.lineWidth = 0.03;
  for (let i = 1; i < n; i++) { const c = -cos(PI * i / n); g.strokeStyle = i % 2 ? 'rgba(12,14,18,.4)' : 'rgba(255,255,255,.13)'; g.beginPath(); for (let k = 0; k <= 12; k++) { const u = k / 12; g.lineTo(w * (0.5 + c * wide(u)), h * 0.58 * u); } g.stroke(); }
  for (const u of ring) { box(g, 0, h * 0.58 * u, w, 0.1, 'rgba(18,20,25,.6)'); box(g, 0, h * 0.58 * u + 0.1, w, 0.04, 'rgba(255,255,255,.3)'); }
  g.restore();
  g.fillStyle = '#0c0d10'; g.beginPath(); g.ellipse(w * 0.5, 0.05, w * 0.455, 0.09, 0, 0, TAU); g.fill();
  g.restore();
}
const STEEL = { metal: '#767b83', lip: 'rgba(24,20,20,.75)', ring: [0.3, 0.62] }, COPPER = { metal: '#8b6248', lip: 'rgba(22,14,12,.8)', ring: [0.35, 0.7] }, SPACE = { metal: '#4a4e57', lip: 'rgba(120,70,40,.35)', ring: [0.72], gold: 1 };

const ART = {
  capsule(g, { w, h }) {
    const L = (y) => w * 0.25 * (y - 0.35) / (h - 0.35), cone = [[0, 0.35], [w, 0.35], [w * 0.75, h], [w * 0.25, h]];
    poly(g, cone, '#b9bbbc');
    g.save(); g.beginPath(); cone.forEach(([x, y]) => g.lineTo(x, y)); g.clip();
    for (let r = 0; r < 9; r++) for (let i = 0; i < 13; i++) { const y = 0.35 + r * 0.3, a = L(y), ww = w - 2 * a, u = a + ww / 2 - cos(PI * i / 13) * ww / 2, v = a + ww / 2 - cos(PI * (i + 1) / 13) * ww / 2; box(g, u, y, v - u, 0.3, `rgba(${hash(r * 20 + i, 5) > 0.5 ? '255,255,255' : '40,46,54'},${0.09 * hash(r * 20 + i, 6)})`); }
    for (const y of [0.75, 1.35, 2.05, 2.6]) { const a = L(y); seam(g, a, y, w - 2 * a); rivets(g, a, y + 0.1, w - 2 * a, 18); }
    for (const k of [0.18, 0.34, 0.66, 0.82]) line(g, [[w * k, 0.35], [w * (0.25 + k * 0.5), h]], 'rgba(20,24,30,.4)', 0.04);
    g.restore();
    const glass = (x0, x1, y0, y1, t) => { poly(g, [[x0 - 0.09, y0 - 0.09], [x1 + 0.09, y0 - 0.09], [x1 - t + 0.09, y1 + 0.09], [x0 + t - 0.09, y1 + 0.09]], '#33373d'); poly(g, [[x0, y0], [x1, y0], [x1 - t, y1], [x0 + t, y1]], fade(g, y0, y1, '#0a1119', '#2f4a60')); poly(g, [[x0 + 0.06, y0 + 0.1], [x0 + (x1 - x0) * 0.4, y0 + 0.1], [x0 + t + 0.1, y1 - 0.05]], 'rgba(190,220,240,.5)'); };
    glass(w * 0.41, w * 0.59, 1.45, 2, 0.08); glass(w * 0.24, w * 0.33, 1.5, 1.92, -0.02); glass(w * 0.67, w * 0.76, 1.5, 1.92, 0.05);
    for (const x of [0.13, 0.8]) { box(g, w * x, 0.95, 0.3, 0.2, '#2a2d32'); g.fillStyle = '#08090b'; for (const d of [0.08, 0.22]) { g.beginPath(); g.arc(w * x + d, 1.05, 0.05, 0, TAU); g.fill(); } }
    words(g, 'ORBIT YARD', w / 2, 0.98, 0.26);
    box(g, 0, 0, w, 0.35, '#3a3530'); seam(g, 0, 0.33, w); ribs(g, 0, 0, w, 0.3, 22);
    box(g, w * 0.25, h - 0.14, w * 0.5, 0.14, '#6b7077');
  },
  probe(g, { w, h }) {
    box(g, 0.05, 0.08, w - 0.1, h - 0.16, '#a98440');
    for (let i = 0; i < 46; i++) { const x = hash(i, 71) * w, y = 0.1 + hash(i, 72) * (h - 0.2), s = 0.1 + 0.22 * hash(i, 73); poly(g, [[x, y], [x + s, y + s * 0.4], [x + s * 0.3, y + s]], i % 2 ? 'rgba(255,232,170,.35)' : 'rgba(70,42,8,.35)'); } // crinkled foil
    box(g, 0, 0, w, 0.12, '#70757d'); box(g, 0, h - 0.12, w, 0.12, '#70757d'); rivets(g, 0, 0.06, w); rivets(g, 0, h - 0.06, w);
    box(g, w * 0.36, h * 0.27, w * 0.28, h * 0.46, '#23262b'); g.fillStyle = '#6fe39f'; g.beginPath(); g.arc(w * 0.45, h * 0.5, 0.05, 0, TAU); g.fill(); g.fillStyle = '#10151b'; g.beginPath(); g.arc(w * 0.56, h * 0.5, 0.1, 0, TAU); g.fill();
  },
  gyro(g, { w, h }) { box(g, 0, 0, w, h, '#7d838b'); box(g, 0, h * 0.24, w, h * 0.52, '#2d3036'); ribs(g, 0, h * 0.24, w, h * 0.52, w * 3, 'rgba(150,158,168,.6)'); rivets(g, 0, h * 0.12, w); rivets(g, 0, h * 0.88, w); seam(g, 0, h * 0.24, w); seam(g, 0, h * 0.76, w); },
  tank(g, { w, h }) {
    const end = min(0.6, h * 0.2);
    box(g, 0, 0, w, h, '#e4e3df');
    for (let r = 0; r < h / 2; r++) for (let i = 0; i < 6; i++) { const u = w / 2 - cos(PI * i / 6) * w / 2, v = w / 2 - cos(PI * (i + 1) / 6) * w / 2; box(g, u, r * 2, v - u, 2, `rgba(${hash(r * 9 + i, 13) > 0.5 ? '255,255,255' : '70,74,82'},${0.07 * hash(r * 9 + i, 14)})`); if (i) box(g, u, r * 2, 0.025, min(2, h - r * 2), 'rgba(30,34,42,.18)'); }
    for (let y = 2; y < h - 0.9; y += 2) { seam(g, 0, y, w); rivets(g, 0, y + 0.1, w); }
    if (h >= 6) { // black roll markings, like the ones used to track spin on film
      box(g, 0, h - end - 1.5, w, 0.9, '#23252a'); box(g, w * 0.27, h - end - 1.5, w * 0.46, 0.9, '#e4e3df'); box(g, 0, h - end - 0.5, w, 0.16, '#a3461f');
    }
    wear(g, w, h, 31 + w + h);
    if (h >= 8 && w >= 4) for (let i = 0; i < 5; i++) words(g, 'ORBIT'[i], w * 0.5, h * 0.5 + 1.1 - i * 0.62, 0.62, 'rgba(32,36,44,.85)');
    box(g, w * 0.86, 0, 0.13, h, '#c3c4c3'); box(g, w * 0.86 + 0.13, 0, 0.05, h, 'rgba(20,24,30,.4)'); // cable duct
    for (const y of [0, h - end]) { box(g, 0, y, w, end, '#8a8f96'); ribs(g, 0, y, w, end, w * 5); seam(g, 0, y + (y ? 0 : end), w); }
    g.fillStyle = fade(g, 0, min(2.4, h * 0.5), 'rgba(28,24,22,.5)', 'rgba(28,24,22,0)'); g.fillRect(0, 0, w, min(2.4, h * 0.5)); // soot from the engine
  },
  srb(g, { w, h }) {
    const a = w * 0.03;
    poly(g, [[w * 0.36, 1.2], [w * 0.64, 1.2], [w * 0.88, 0], [w * 0.12, 0]], '#3b3d42'); for (const u of [0.35, 0.75]) box(g, w * 0.16, u, w * 0.68, 0.06, 'rgba(255,255,255,.12)');
    poly(g, [[a, 1.6], [w - a, 1.6], [w * 0.93, 0.95], [w * 0.07, 0.95]], '#777c84'); ribs(g, w * 0.07, 0.95, w * 0.86, 0.65, w * 6);
    box(g, a, 1.6, w - 2 * a, h - 1.6, '#dedcd5');
    for (let y = 1.6; y < h - 1; y += (h - 2.6) / max(2, Math.round(h / 4))) { box(g, 0, y - 0.13, w, 0.32, '#979b9f'); seam(g, 0, y - 0.13, w); seam(g, 0, y + 0.19, w); rivets(g, 0, y + 0.03, w); }
    wear(g, w, h, 57 + h, 1.3);
    box(g, a, h - 1, w - 2 * a, 1, '#8f2f20'); seam(g, a, h - 1, w - 2 * a); rivets(g, 0, h - 0.12, w); box(g, w * 0.78, 1.6, 0.1, h - 2.6, 'rgba(90,94,100,.8)');
    g.fillStyle = fade(g, 0.6, 5, 'rgba(20,17,15,.6)', 'rgba(20,17,15,0)'); g.fillRect(a, 0.6, w - 2 * a, 4.4);
    g.fillStyle = '#0c0d10'; g.beginPath(); g.ellipse(w / 2, 0.05, w * 0.37, 0.09, 0, 0, TAU); g.fill();
  },
  ember(g, { w, h }) { motor(g, 0, w, h, COPPER); }, blaze(g, { w, h }) { motor(g, 0, w, h, STEEL); }, furnace(g, { w, h }) { motor(g, 0, w, h, COPPER); },
  inferno(g, { w, h }) { motor(g, 0, w / 2, h, STEEL); motor(g, w / 2, w / 2, h, STEEL); box(g, 0, h * 0.9, w, h * 0.1, '#5a6069'); ribs(g, 0, h * 0.9, w, h * 0.1, w * 4); },
  spark(g, { w, h }) { motor(g, 0, w, h, SPACE); }, beacon(g, { w, h }) { motor(g, 0, w, h, SPACE); }, lantern(g, { w, h }) { motor(g, 0, w, h, SPACE); },
  glow(g, { w, h }) { box(g, w * 0.06, h * 0.4, w * 0.88, h * 0.6, '#80868e'); rivets(g, 0.1, h * 0.92, w - 0.2); box(g, w * 0.12, 0.04, w * 0.76, h * 0.38, '#34373d'); ribs(g, w * 0.12, 0.04, w * 0.76, h * 0.36, 12); box(g, w * 0.18, 0, w * 0.64, 0.08, '#7182c9'); },
  sep(g, { w, h }) { box(g, 0, 0, w, h, '#62676f'); ribs(g, 0, h * 0.28, w, h * 0.44, w * 6); box(g, 0, h * 0.46, w, 0.08, '#121418'); for (const y of [0.12, 0.88]) rivets(g, 0, h * y, w); seam(g, 0, h * 0.27, w); seam(g, 0, h * 0.73, w); for (let i = 0; i < 3; i++) { const x = w * (0.22 + 0.28 * i) - 0.14; box(g, x, h * 0.34, 0.28, h * 0.32, '#c9a02e'); box(g, x + 0.09, h * 0.34, 0.1, h * 0.32, '#1b1c1f'); } },
  sidesep(g, { w, h }) { for (const y of [h * 0.12, h * 0.68]) { poly(g, [[0, y], [w, y + 0.12], [w, y + 0.34], [0, y + 0.4]], '#5c6169'); box(g, w * 0.4, y + 0.08, w * 0.2, 0.26, '#c9a02e'); } line(g, [[0.12, h * 0.25], [w - 0.12, h * 0.8]], '#7f858d', 0.12); box(g, 0, 0, w * 0.18, h, '#80868e'); box(g, w * 0.82, 0, w * 0.18, h, '#80868e'); for (const y of [0.15, 0.5, 0.85]) for (const x of [0.09, 0.91]) { g.fillStyle = '#2b2f35'; g.beginPath(); g.arc(w * x, h * y, 0.05, 0, TAU); g.fill(); } },
  cone(g, { w, h }) {
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(0, h * 0.5, w * 0.3, h * 0.93, w / 2, h); g.bezierCurveTo(w * 0.7, h * 0.93, w, h * 0.5, w, 0); g.closePath(); g.fillStyle = '#dfded9'; g.fill(); g.save(); g.clip();
    for (const k of [0.33, 0.62]) { seam(g, 0, h * k, w); rivets(g, w * k * 0.22, h * k + 0.1, w * (1 - k * 0.44)); }
    for (const c of [-0.6, 0, 0.6]) { g.strokeStyle = 'rgba(25,29,36,.35)'; g.lineWidth = 0.04; g.beginPath(); g.moveTo(w / 2 + c * w / 2, 0); g.bezierCurveTo(w / 2 + c * w / 2, h * 0.5, w / 2 + c * w * 0.2, h * 0.93, w / 2, h); g.stroke(); }
    wear(g, w, h, 91); box(g, 0, h * 0.86, w, h * 0.14, '#3a3c41'); box(g, 0, 0, w, 0.3, '#8a8f96'); ribs(g, 0, 0, w, 0.3, w * 5); g.restore();
  },
  adapter(g, { w, h, tw = w }) {
    const a = (w - tw) / 2; poly(g, [[0, 0], [w, 0], [w - a, h], [a, h]], '#cfcfcb');
    const n = max(8, w * 3); for (let i = 1; i < n; i++) { const c = -cos(PI * i / n) / 2; line(g, [[w / 2 + c * w, 0], [w / 2 + c * tw, h]], 'rgba(25,29,36,.35)', 0.04); line(g, [[w / 2 + c * w + 0.05, 0], [w / 2 + c * tw + 0.05, h]], 'rgba(255,255,255,.35)', 0.03); }
    g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w - a, h); g.lineTo(a, h); g.clip(); wear(g, w, h, 23); g.restore();
    box(g, 0, 0, w, 0.26, '#80868e'); rivets(g, 0, 0.13, w); box(g, a, h - 0.26, tw, 0.26, '#80868e'); rivets(g, a, h - 0.13, tw);
  },
  strut(g, { w, h }) {
    const n = max(1, Math.round(h / w)), bar = (p, wd) => { line(g, p, '#33383f', wd); line(g, p, '#a3a9b1', wd * 0.5); };
    for (let i = 0; i < n; i++) { const a = h * i / n, b = h * (i + 1) / n; bar([[0.12, a + 0.1], [w - 0.12, b - 0.1]], 0.14); bar([[w - 0.12, a + 0.1], [0.12, b - 0.1]], 0.14); bar([[0.1, b - 0.1], [w - 0.1, b - 0.1]], 0.16); }
    bar([[0.1, 0.1], [w - 0.1, 0.1]], 0.2); bar([[0.12, 0], [0.12, h]], 0.24); bar([[w - 0.12, 0], [w - 0.12, h]], 0.24);
  },
  fin(g, { w, h }) {
    const edge = [[0, h * 0.96], [0, h * 0.08], [w * 0.55, 0], [w * 0.98, 0], [w * 0.98, h * 0.34]];
    poly(g, edge, '#c4c6c6'); g.save(); g.beginPath(); edge.forEach(([x, y]) => g.lineTo(x, y)); g.clip();
    for (const k of [0.25, 0.45, 0.65]) line(g, [[0, h * k], [w, h * (k - 0.28)]], 'rgba(25,29,36,.35)', 0.04); for (const x of [0.36, 0.7]) line(g, [[w * x, 0], [w * x, h]], 'rgba(25,29,36,.3)', 0.04);
    wear(g, w, h, 67, 1.5); poly(g, [[w * 0.55, 0], [w, 0], [w, h * 0.17], [w * 0.5, h * 0.17]], '#8f2f20'); line(g, [[0, h * 0.96], [w * 0.98, h * 0.34]], '#4a4e55', 0.3);
    g.fillStyle = fade(g, 0, h * 0.5, 'rgba(24,20,18,.45)', 'rgba(24,20,18,0)'); g.fillRect(0, 0, w, h * 0.5); g.restore(); box(g, 0, h * 0.07, 0.16, h * 0.86, '#575c64');
  },
  chute(g, { w, h }) {
    g.beginPath(); g.moveTo(0.06, 0.2); g.bezierCurveTo(0.1, h * 0.95, w * 0.35, h, w / 2, h); g.bezierCurveTo(w * 0.65, h, w - 0.1, h * 0.95, w - 0.06, 0.2); g.closePath(); g.fillStyle = '#a9aaa8'; g.fill();
    for (const c of [-0.5, 0, 0.5]) { g.strokeStyle = 'rgba(25,29,36,.4)'; g.lineWidth = 0.04; g.beginPath(); g.moveTo(w / 2 + c * w * 0.9, 0.2); g.quadraticCurveTo(w / 2 + c * w * 0.8, h * 0.9, w / 2, h); g.stroke(); }
    box(g, w * 0.44, h * 0.9, w * 0.12, h * 0.1, '#8f2f20'); box(g, 0, 0, w, 0.22, '#575c64'); rivets(g, 0, 0.11, w);
  },
  sidechute(g, { w, h }) { poly(g, [[0, 0], [w * 0.7, h * 0.12], [w * 0.8, h * 0.25], [w * 0.8, h * 0.68], [w * 0.55, h * 0.9], [0, h]], '#b6b7b4'); line(g, [[w * 0.05, h * 0.5], [w * 0.8, h * 0.48]], 'rgba(20,24,30,.5)', 0.05); poly(g, [[w * 0.3, h * 0.55], [w * 0.62, h * 0.54], [w * 0.56, h * 0.74], [w * 0.3, h * 0.78]], '#8f2f20'); box(g, 0, 0, w * 0.14, h, '#575c64'); },
  leg(g, { h, open = 0 }) {
    const a = max(0, open - 0.05), foot = [0.5 + 3 * a, h * 0.08 - open * (h * 0.08 + 4)], knee = [0.5 + 1.3 * open, h * 0.45 - open * 1.6], top = [0.38, h * 0.88];
    const tube = (p, q, wd, c) => { g.lineCap = 'round'; line(g, [p, q], '#23262b', wd); line(g, [p, q], c, wd * 0.72); line(g, [[p[0] - wd * 0.12, p[1]], [q[0] - wd * 0.12, q[1]]], 'rgba(255,255,255,.5)', wd * 0.16); g.lineCap = 'butt'; }, mid = [top[0] + (foot[0] - top[0]) * 0.6, top[1] + (foot[1] - top[1]) * 0.6];
    tube([0.3, h * 0.2], knee, 0.24, '#6b7077'); tube(mid, foot, 0.24, '#c9ccd0'); tube(top, mid, 0.42, '#92979e');
    const r = 0.26 + 0.5 * open; poly(g, [[foot[0] - r, foot[1]], [foot[0] + r, foot[1]], [foot[0] + r * 0.55, foot[1] + 0.24], [foot[0] - r * 0.55, foot[1] + 0.24]], '#4a4e55'); box(g, foot[0] - r, foot[1], r * 2, 0.07, '#a98440');
    box(g, 0, h * 0.1, 0.26, h * 0.85, '#575c64'); g.fillStyle = '#23262b'; for (const y of [0.18, 0.5, 0.88]) { g.beginPath(); g.arc(0.13, h * y, 0.06, 0, TAU); g.fill(); }
  },
  shield(g, { w, h }) {
    g.beginPath(); g.moveTo(0, h * 0.62); g.quadraticCurveTo(w / 2, -h * 0.58, w, h * 0.62); g.closePath(); g.fillStyle = '#4b3526'; g.fill(); g.save(); g.clip();
    for (let i = 0; i < w * 7; i++) for (let r = 0; r < 5; r++) { g.fillStyle = hash(i * 7 + r, 41) > 0.5 ? 'rgba(150,110,76,.25)' : 'rgba(10,6,4,.3)'; g.beginPath(); g.arc((i + (r % 2) / 2) / 7, r * 0.15, 0.055, 0, TAU); g.fill(); } g.restore();
    box(g, 0, h * 0.58, w, h * 0.42, '#6f757d'); rivets(g, 0, h * 0.8, w); seam(g, 0, h * 0.6, w);
  },
};
ART.sleeve = (g, { w, h, bw, tw }) => {
  const a = (w - bw) / 2, b = (w - tw) / 2, side = [[a, 0], [w - a, 0], [w - b, h], [b, h]];
  poly(g, side, '#c6c7c5'); g.save(); g.beginPath(); side.forEach(([x, y]) => g.lineTo(x, y)); g.clip();
  const n = max(8, w * 4);
  for (let i = 1; i < n; i++) { const c = -cos(PI * i / n) / 2; line(g, [[w / 2 + c * bw, 0], [w / 2 + c * tw, h]], 'rgba(25,29,36,.4)', 0.05); line(g, [[w / 2 + c * bw + 0.05, 0], [w / 2 + c * tw + 0.05, h]], 'rgba(255,255,255,.35)', 0.03); }
  if (h > 1) { wear(g, w, h, 37); box(g, 0, 0, w, 0.2, '#80868e'); seam(g, 0, 0.2, w); rivets(g, a, 0.1, w - 2 * a); seam(g, 0, h * 0.5, w); }
  box(g, 0, h - 0.16, w, 0.16, '#80868e'); rivets(g, b, h - 0.08, w - 2 * b);
  g.restore();
};
ART.srb2 = ART.srb;
Object.assign(ART, gear({ box, poly, line, fade, seam, rivets, ribs, wear, words, motor, STEEL, SPACE }));
ART.bigsolar = ART.solar;

/* ---- Painting once, reusing after ---- */
const pictures = new Map(), PAD = 0.3, FLAT = { fin: 0.35, leg: 0, strut: 0.5, sidesep: 0.4, sidechute: 0.6, dish: 0.3, whip: 0, sensor: 0.3, wheel: 0, bigwheel: 0, mast: 0.35, arm: 0.2, rover: 0.4, cab: 0.55, rtg: 0.7, nudge: 0.6, shell: 0 };
function picture(p, res, tint = '') {
  const key = `${p.type}|${p.w}|${p.h}|${p.tw ?? ''}|${p.bw ?? ''}|${res}|${tint}`;
  let c = pictures.get(key);
  if (c) return c;
  if (pictures.size > 160) pictures.clear();
  c = document.createElement('canvas');
  c.width = ceil((p.w + PAD * 2) * res); c.height = ceil((p.h + PAD * 2) * res);
  const g = c.getContext('2d');
  if (tint) { g.drawImage(picture(p, res), 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height); } else {
    g.setTransform(res, 0, 0, -res, PAD * res, (p.h + PAD) * res);
    ART[p.type](g, p);
    // Sunlight from the left, dark far side, and a little light bounced back along the right edge
    g.globalCompositeOperation = 'source-atop';
    const k = FLAT[p.type] ?? 1, twin = PARTS[p.type]?.bells || 1;
    for (let i = 0; i < twin; i++) {
      const w = p.w / twin, f = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
      for (const [at, tone, a] of [[0, 0, 0.5], [0.09, 0, 0.2], [0.2, 255, 0.1], [0.3, 255, 0.42], [0.4, 255, 0.1], [0.52, 0, 0.06], [0.74, 0, 0.36], [0.92, 0, 0.66], [1, 0, 0.5]]) f.addColorStop(at, `rgba(${tone},${tone},${tone ? tone : 12},${a * k})`);
      g.fillStyle = f; g.fillRect(i * w - (i ? 0 : PAD), -PAD, w + (i && i < twin - 1 ? 0 : PAD), p.h + PAD * 2);
    }
    if (p.type === 'shell') { const f = g.createLinearGradient(0, 0, p.w, 0); f.addColorStop(0, 'rgba(0,0,12,0)'); f.addColorStop(1, 'rgba(0,0,12,.6)'); g.fillStyle = f; g.fillRect(0, -PAD, p.w + PAD, p.h + PAD * 2); }
  }
  pictures.set(key, c);
  return c;
}
export function drawPart(g, p) {
  g.save();
  g.translate(p.x + (p.flip ? p.w : 0), p.y);
  if (p.flip) g.scale(-1, 1);
  if (p.spin) { g.translate(p.w / 2, p.h / 2); g.rotate(p.spin); g.translate(-p.w / 2, -p.h / 2); }
  if (p.type === 'leg' || PARTS[p.type]?.fold) ART[p.type](g, p); else {
    const m = g.getTransform(), size = hypot(m.a, m.b), most = max(8, min(64, 2000 / max(p.w, p.h)));
    let res = 8; while (res < size * 0.9 && res < most) res *= 2;
    res = min(res, most);
    const stamp = (tint, alpha) => { const c = picture(p, res, tint); g.save(); g.globalAlpha *= alpha; g.translate(-PAD, p.h + PAD); g.scale(1 / res, -1 / res); g.drawImage(c, 0, 0); g.restore(); };
    stamp('', 1);
    if (p.char > 0.02) stamp('#15100c', min(0.6, p.char));
    if (p.heat > 650) stamp('#ff5a1c', min(0.8, (p.heat - 650) / 1300));
  }
  g.restore();
}

/** Draws a sleeve on its separator. */
export function drawSleeve(g, p, s) { if (s) drawPart(g, { ...s, x: p.x + s.x, y: p.y + s.y, heat: p.heat, char: p.char }); }
/** A whole rocket, for menus. */
export function drawRocket(g, parts) { for (const p of parts) if (!PARTS[p.type].shroud) drawPart(g, p); for (const p of parts) drawSleeve(g, p, sleeve(p, parts)); for (const p of parts) if (PARTS[p.type].shroud) drawPart(g, p); }

/** Exhaust. Thick air squeezes it into a bright column with shock diamonds; in space it spreads wide and faint. */
export function flame(g, p, power, thin, time) {
  const P = PARTS[p.type], n = P.bells || 1, w = p.w / n * (P.solid ? 0.74 : 0.9), space = P.sea < 150, shake = 1 + 0.05 * sin(time * 71 + p.x) + 0.04 * sin(time * 113);
  g.save(); if (thin > 0.6) g.globalCompositeOperation = 'lighter'; // adding light only looks right against a dark sky
  for (let bell = 0; bell < n; bell++) {
    const cx = p.w * (bell + 0.5) / n;
    g.save(); g.translate(p.x + cx, p.y + 0.06);
    const len = (w * (P.solid ? 4.6 : 3.9) + 2) * (0.35 + 0.65 * power) * shake * (1 + thin * 0.7);
    const plume = (k, l, spread, stops) => { // a soft-edged tongue, built from layers
      const f = g.createLinearGradient(0, 0, 0, -len * l); for (const [at, c] of stops) f.addColorStop(at, c);
      g.fillStyle = f;
      for (let i = 0; i < 4; i++) { const a = w * 0.5 * k * (1 - i * 0.17), b = a * spread; g.beginPath(); g.moveTo(-a, 0); g.bezierCurveTo(-b, -len * l * 0.25, -b * 0.8, -len * l * 0.62, 0, -len * l * (1 - i * 0.07)); g.bezierCurveTo(b * 0.8, -len * l * 0.62, b, -len * l * 0.25, a, 0); g.fill(); }
    };
    if (p.type === 'glow') { plume(0.8, 1.2, 1.1, [[0, 'rgba(110,140,255,.3)'], [1, 'rgba(70,90,255,0)']]); g.restore(); continue; }
    const wide = 1.05 + thin * 2.3, dim = 1 - thin * 0.72;
    if (space) { plume(1, 1, wide, [[0, `rgba(120,150,215,${0.2 * dim + 0.05})`], [0.4, `rgba(90,110,190,${0.12 * dim + 0.02})`], [1, 'rgba(60,70,160,0)']]); plume(0.7, 0.45, 1 + thin, [[0, 'rgba(225,235,255,.34)'], [1, 'rgba(110,130,220,0)']]); } else {
      plume(1.05, 1, wide, [[0, `rgba(255,140,50,${0.3 * dim + 0.03})`], [0.45, `rgba(238,92,26,${0.22 * dim + 0.02})`], [1, 'rgba(150,40,10,0)']]);
      plume(0.8, 0.72, 1 + thin * 1.2, [[0, `rgba(255,214,140,${0.32 * dim + 0.06})`], [0.6, `rgba(255,150,60,${0.2 * dim})`], [1, 'rgba(255,110,30,0)']]);
      plume(0.5, P.solid ? 0.6 : 0.42, 1, [[0, 'rgba(255,250,232,.5)'], [1, 'rgba(255,200,110,0)']]);
    }
    if (!P.solid && thin < 0.75) for (let i = 1; i < 6; i++) { // shock diamonds
      const y = -len * 0.115 * i * (1 + thin), r = w * 0.17 * (1 - i * 0.12), f = g.createRadialGradient(0, y, 0, 0, y, r * 1.7);
      f.addColorStop(0, `rgba(255,248,225,${(0.75 - i * 0.1) * power * (1 - thin)})`); f.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = f; g.beginPath(); g.ellipse(0, y, r * 1.5, r * 1.9, 0, 0, TAU); g.fill();
    }
    const f = g.createRadialGradient(0, -w * 0.3, 0, 0, -w * 0.3, w * (P.solid ? 2.4 : 1.7)), c = space ? '150,175,255' : '255,170,90'; // glow on everything around
    f.addColorStop(0, `rgba(${c},${0.3 * power * dim})`); f.addColorStop(1, `rgba(${c},0)`); g.fillStyle = f; g.beginPath(); g.arc(0, -w * 0.3, w * 2.4, 0, TAU); g.fill();
    g.restore();
  }
  g.restore();
}

/* ---- Smoke and fire ---- */
const clouds = new Map();
function cloud(kind, n) { // lumpy, lit from above
  const key = kind + n;
  if (clouds.has(key)) return clouds.get(key);
  const c = document.createElement('canvas'), g = c.getContext('2d'), fire = kind !== 'smoke';
  c.width = c.height = 96;
  for (let i = 0; i < 26; i++) {
    const a = hash(i, 200 + n) * TAU, d = Math.sqrt(hash(i, 210 + n)) * 27, x = 48 + cos(a) * d, y = 48 + sin(a) * d, r = 9 + 13 * hash(i, 220 + n), up = max(0, min(1, (78 - y) / 60)), f = g.createRadialGradient(x, y, 0, x, y, r);
    const tone = fire ? (kind === 'hot' ? [255, 226, 160] : [236, 104, 30]) : [150 + 85 * up, 146 + 84 * up, 142 + 84 * up];
    f.addColorStop(0, `rgba(${tone.map(Math.round)},${fire ? 0.35 : 0.26})`); f.addColorStop(1, `rgba(${tone.map(Math.round)},0)`); g.fillStyle = f; g.fillRect(0, 0, 96, 96);
  }
  clouds.set(key, c);
  return c;
}
export class Puffs {
  list = [];
  add(x, y, vx, vy, life, size, kind) { if (this.list.length > 420) this.list.shift(); this.list.push({ x, y, vx, vy, life, age: 0, size, kind, n: Math.floor(Math.random() * 4), turn: Math.random() * TAU }); }
  boom(e) {
    const n = min(40, 12 + e.size * 6);
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = Math.random() * (4 + e.size * 4), smoke = i % 2 === 0; this.add(e.x, e.y, e.vx * 0.6 + cos(a) * s, e.vy * 0.6 + sin(a) * s, (smoke ? 1.6 : 0.5) + Math.random() * 1.4, e.size * (0.6 + Math.random() * 0.8), smoke ? 'smoke' : 'fire'); }
  }
  /** Smoke that reaches the ground spreads along it. floor(x, y) gives the depth below ground. */
  settle(floor) {
    for (const p of this.list) {
      const d = floor(p.x, p.y);
      if (d <= 0) continue;
      const r = hypot(p.x, p.y), ux = p.x / r, uy = p.y / r, down = p.vx * ux + p.vy * uy, side = p.side ??= (Math.random() - 0.5) * 2.2;
      p.x += ux * d; p.y += uy * d;
      if (down < 0) { p.vx += -ux * down - uy * down * side; p.vy += -uy * down + ux * down * side; }
    }
  }
  move(dt) { for (const p of this.list) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.kind === 'smoke') { p.vx *= 1 - dt; p.vy *= 1 - dt; } } this.list = this.list.filter((p) => p.age < p.life); }
  draw(g, x, y) {
    for (const fire of [false, true]) {
      g.save();
      for (const p of this.list) {
        if ((p.kind !== 'smoke') !== fire) continue;
        const k = p.age / p.life, r = p.size * (fire ? 1.1 + k * 0.9 : 0.8 + k * 3.2);
        g.globalAlpha = fire ? (1 - k) ** 1.3 : min(1, k * 8) * (1 - k) ** 1.4 * 0.9;
        g.drawImage(cloud(fire ? (k < 0.3 ? 'hot' : 'fire') : 'smoke', p.n), p.x - x - r, p.y - y - r, r * 2, r * 2);
      }
      g.restore();
    }
  }
}
