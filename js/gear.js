// The look of satellite and rover parts. Same rules as art.js: grid cells, bottom-left corner at 0, 0.
import { hash } from './bodies.js';

const TAU = Math.PI * 2, { sin, cos, max, PI } = Math;
export function gear({ box, poly, line, fade, seam, rivets, ribs, wear, words, motor, STEEL, SPACE }) {
  const disc = (g, x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  /** Crinkled gold foil. */
  const foil = (g, x, y, w, h, seed) => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); box(g, x, y, w, h, '#b08a3e');
    for (let i = 0; i < w * h * 12; i++) { const a = x + hash(i, seed) * w, b = y + hash(i, seed + 1) * h, s = 0.12 + 0.35 * hash(i, seed + 2), t = hash(i, seed + 3) * TAU; poly(g, [[a, b], [a + s * cos(t), b + s * sin(t)], [a + s * 0.7 * cos(t + 1), b + s * 0.7 * sin(t + 1)]], ['rgba(255,236,176,.4)', 'rgba(74,44,8,.34)', 'rgba(222,168,74,.4)'][i % 3]); }
    g.restore();
  };
  const tube = (g, pts, wd, color = '#9ba1a9') => { g.lineCap = 'round'; g.lineJoin = 'round'; line(g, pts, '#262a30', wd); line(g, pts, color, wd * 0.62); g.lineCap = 'butt'; g.lineJoin = 'miter'; };
  /** Glass that reflects the sky. */
  const pane = (g, pts) => { const ys = pts.map((p) => p[1]); poly(g, pts, fade(g, Math.min(...ys), max(...ys), '#0a1119', '#3a5a74')); const [a, b] = pts; line(g, [[a[0] + 0.08, a[1] + 0.1], [a[0] + (b[0] - a[0]) * 0.3, max(...ys) - 0.12]], 'rgba(200,228,245,.5)', 0.07); };
  const lens = (g, x, y, r) => { disc(g, x, y, r * 1.3, '#2b2f35'); disc(g, x, y, r * 1.1, '#8b9097'); disc(g, x, y, r, '#0b1018'); disc(g, x, y, r * 0.62, '#1f3a5c'); disc(g, x - r * 0.3, y + r * 0.35, r * 0.2, 'rgba(210,232,250,.85)'); };
  const hub = (g, w, r) => { // a rover wheel: open metal rim with cleats and springy spokes
    const c = w / 2;
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; g.save(); g.translate(c, c); g.rotate(a); box(g, r - 0.1, -0.055, 0.12, 0.11, '#565b62'); g.restore(); }
    g.strokeStyle = '#33373d'; g.lineWidth = r * 0.26; g.beginPath(); g.arc(c, c, r * 0.83, 0, TAU); g.stroke();
    g.strokeStyle = '#989ea6'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(c, c, r * 0.8, 0, TAU); g.stroke();
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.strokeStyle = '#b2b7bd'; g.lineWidth = r * 0.09; g.beginPath(); g.moveTo(c, c); g.quadraticCurveTo(c + r * 0.55 * cos(a), c + r * 0.55 * sin(a), c + r * 0.76 * cos(a + 0.45), c + r * 0.76 * sin(a + 0.45)); g.stroke(); }
    disc(g, c, c, r * 0.27, '#4a4e55'); disc(g, c, c, r * 0.17, '#b08a3e');
  };
  const halfShell = (g, w, h, plain) => { // the whole fairing outline; callers clip to the half they want
    const k = Math.min(h * 0.55, w * 0.95);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, h - k); g.bezierCurveTo(0, h - k * 0.45, w * 0.28, h - k * 0.08, w / 2, h); g.bezierCurveTo(w * 0.72, h - k * 0.08, w, h - k * 0.45, w, h - k); g.lineTo(w, 0); g.closePath();
    g.fillStyle = '#e3e2dd'; g.fill(); g.save(); g.clip();
    for (let y = 2.2; y < h; y += 2.4) { seam(g, 0, y, w); rivets(g, 0, y + 0.1, w); }
    wear(g, w, h, 120 + w, 0.6);
    box(g, 0, h - k - 0.2, w, 0.22, '#a3461f'); box(g, 0, 0, w, 0.34, '#80868e'); ribs(g, 0, 0, w, 0.34, w * 5);
    if (h - k > 3 && !plain) words(g, 'ORBIT YARD', w * 0.5, (h - k) * 0.5 + 0.3, Math.min(0.55, w * 0.1));
    box(g, w / 2 - 0.05, 0, 0.1, h, 'rgba(20,24,30,.6)'); box(g, w / 2 + 0.05, 0, 0.05, h, 'rgba(255,255,255,.5)'); // the line it splits along
    g.restore();
  };
  return {
    satbus(g, { w, h }) {
      foil(g, 0.1, 0.1, w - 0.2, h - 0.2, 301);
      for (const x of [0, w - 0.16]) box(g, x, 0, 0.16, h, '#7b8189');
      for (const y of [0, h - 0.24]) { box(g, 0, y, w, 0.24, '#7b8189'); rivets(g, 0, y + 0.12, w); }
      box(g, w * 0.16, h * 0.5, w * 0.68, h * 0.34, '#cfd1d1'); for (let i = 1; i < 7; i++) box(g, w * 0.16, h * (0.5 + i * 0.048), w * 0.68, 0.035, 'rgba(30,36,46,.4)'); // radiator
      box(g, w * 0.18, h * 0.14, w * 0.3, h * 0.26, '#23272d'); for (let i = 0; i < 3; i++) disc(g, w * (0.23 + i * 0.09), h * 0.3, 0.07, ['#6fe39f', '#ffb04a', '#6fd3ff'][i]); box(g, w * 0.21, h * 0.17, w * 0.24, 0.12, '#50565e');
      lens(g, w * 0.68, h * 0.27, 0.34);
      seam(g, 0, h * 0.46, w);
    },
    solar(g, { h, open = 0, type }) { wing(g, h, open, type === 'bigsolar' ? 18 : 9); },
    battery(g, { w, h }) {
      box(g, 0, 0, w, h, '#4d535b'); const n = max(2, Math.round(w * 1.2));
      for (let i = 0; i < n; i++) { const x = w * (i + 0.12) / n, q = w * 0.76 / n; box(g, x, h * 0.16, q, h * 0.68, '#2d4a66'); box(g, x, h * 0.66, q, h * 0.18, '#3f6890'); box(g, x + q * 0.36, h * 0.24, q * 0.28, h * 0.3, '#d9b23c'); }
      seam(g, 0, h * 0.1, w); seam(g, 0, h * 0.9, w); rivets(g, 0, h * 0.95, w);
    },
    rtg(g, { w, h }) {
      box(g, 0, h * 0.3, w * 0.3, h * 0.4, '#6b7077'); box(g, w * 0.28, h * 0.06, w * 0.56, h * 0.88, '#3b3f46');
      for (let i = 0; i < 9; i++) { box(g, w * 0.2, h * (0.1 + i * 0.095), w * 0.76, 0.07, '#686e76'); box(g, w * 0.2, h * (0.1 + i * 0.095) + 0.07, w * 0.76, 0.04, '#17191d'); }
      box(g, w * 0.38, h * 0.42, w * 0.36, h * 0.16, '#d9b23c'); disc(g, w * 0.56, h * 0.5, 0.09, '#23262b');
    },
    dish(g, { w, h }) {
      box(g, w * 0.36, 0, w * 0.28, 0.2, '#6b7077'); tube(g, [[w * 0.42, 0.15], [w * 0.5, h * 0.42], [w * 0.58, 0.15]], 0.16);
      const bowl = () => { g.beginPath(); g.moveTo(0.05, h * 0.74); g.quadraticCurveTo(w / 2, -h * 0.06, w - 0.05, h * 0.74); g.quadraticCurveTo(w / 2, h * 0.58, 0.05, h * 0.74); g.closePath(); };
      bowl(); g.fillStyle = '#dcdcd8'; g.fill(); g.save(); g.clip(); for (let i = 1; i < 12; i++) { const c = -cos(PI * i / 12); line(g, [[w / 2 + c * w / 2, h * 0.76], [w / 2 + c * w * 0.12, h * 0.2]], 'rgba(30,36,46,.28)', 0.04); } g.restore();
      g.fillStyle = '#eeeeea'; g.beginPath(); g.ellipse(w / 2, h * 0.735, w / 2 - 0.05, 0.14, 0, 0, TAU); g.fill(); g.strokeStyle = '#7b8189'; g.lineWidth = 0.05; g.stroke();
      for (const x of [w * 0.14, w * 0.86, w * 0.5]) line(g, [[x, h * 0.72], [w / 2, h * 0.96]], '#4a4e55', 0.07); box(g, w / 2 - 0.16, h * 0.91, 0.32, h * 0.09, '#b08a3e');
    },
    whip(g, { w, h }) {
      box(g, w * 0.2, 0, w * 0.6, 0.35, '#5c6169'); rivets(g, w * 0.2, 0.17, w * 0.6, 6);
      for (const [x, k, t] of [[0.5, 1, 0], [0.32, 0.72, -0.2], [0.68, 0.8, 0.2]]) { line(g, [[w * x, 0.3], [w * x + t, h * k - 0.1]], '#b9bdc2', 0.08); disc(g, w * x + t, h * k - 0.1, 0.09, '#a3461f'); }
      for (const y of [0.45, 0.62, 0.79]) line(g, [[w * 0.36, h * y], [w * 0.64, h * y]], '#80868e', 0.05);
    },
    scope(g, { w, h }) {
      box(g, 0, 0, w, h, '#d6d7d5'); foil(g, 0, 0.3, w, h * 0.2, 340); for (const y of [0, h - 0.28]) { box(g, 0, y, w, 0.28, '#80868e'); rivets(g, 0, y + 0.14, w); }
      seam(g, 0, h * 0.31, w); box(g, w * 0.08, h * 0.36, w * 0.84, h * 0.5, '#383c43'); lens(g, w * 0.5, h * 0.61, h * 0.19); for (const x of [0.17, 0.83]) { disc(g, w * x, h * 0.5, 0.12, '#0b1018'); disc(g, w * x, h * 0.72, 0.09, '#7b2f22'); }
    },
    sensor(g, { w, h }) { box(g, 0, h * 0.2, w * 0.5, h * 0.6, '#cfd1d1'); box(g, 0, h * 0.2, w * 0.12, h * 0.6, '#575c64'); line(g, [[w * 0.4, h * 0.5], [w * 0.95, h * 0.5]], '#7b8189', 0.08); line(g, [[w * 0.92, h * 0.16], [w * 0.92, h * 0.84]], '#b08a3e', 0.1); disc(g, w * 0.28, h * 0.5, 0.1, '#1f3a5c'); },
    rover(g, { w, h }) {
      tube(g, [[w * 0.16, 0.1], [w * 0.3, h * 0.36], [w * 0.7, h * 0.36], [w * 0.84, 0.1]], 0.24, '#8b9097'); disc(g, w * 0.5, h * 0.36, 0.2, '#4a4e55'); // rocker arms
      poly(g, [[w * 0.03, h * 0.42], [w * 0.97, h * 0.42], [w, h * 0.58], [w, h * 0.9], [0, h * 0.9], [0, h * 0.58]], '#d9d9d4');
      foil(g, w * 0.05, h * 0.45, w * 0.36, h * 0.38, 360); box(g, w * 0.45, h * 0.48, w * 0.24, h * 0.32, '#2d3138'); for (let i = 0; i < 4; i++) box(g, w * 0.47, h * (0.52 + i * 0.07), w * 0.2, 0.05, '#5b616a');
      box(g, w * 0.73, h * 0.48, w * 0.2, h * 0.32, '#c4c6c5'); words(g, 'OY-1', w * 0.83, h * 0.58, 0.32); box(g, 0, h * 0.86, w, h * 0.14, '#6b7077'); rivets(g, 0, h * 0.93, w); seam(g, 0, h * 0.85, w);
      for (const x of [0.02, 0.945]) { box(g, w * x, h * 0.64, w * 0.035, h * 0.14, '#f3e7b0'); }
    },
    cab(g, { w, h }) {
      const body = [[0.05, 0], [w - 0.05, 0], [w - 0.05, h * 0.46], [w * 0.8, h * 0.93], [w * 0.2, h * 0.93], [0.05, h * 0.46]]; poly(g, body, '#d4d5d1'); wear(g, w * 0.9, h * 0.8, 380);
      box(g, w * 0.17, h * 0.9, w * 0.66, h * 0.1, '#6b7077');
      for (const s of [0, 1]) { const m = (x) => (s ? w - x : x); pane(g, [[m(w * 0.09), h * 0.47], [m(w * 0.46), h * 0.47], [m(w * 0.46), h * 0.84], [m(w * 0.235), h * 0.84]]); }
      line(g, [[w * 0.05, h * 0.46], [w * 0.95, h * 0.46]], '#575c64', 0.1); box(g, w * 0.08, h * 0.08, w * 0.3, h * 0.28, '#b9bbb8'); box(g, w * 0.32, h * 0.2, 0.1, 0.24, '#33373d'); box(g, w * 0.5, h * 0.12, w * 0.4, 0.12, '#a3461f'); box(g, 0, 0, w, 0.2, '#575c64'); rivets(g, 0, 0.1, w);
    },
    wheel(g, { w }) { hub(g, w, w * 0.49); }, bigwheel(g, { w }) { hub(g, w, w * 0.495); },
    mast(g, { w, h }) { box(g, w * 0.3, 0, w * 0.4, 0.25, '#575c64'); tube(g, [[w * 0.5, 0.2], [w * 0.5, h * 0.7]], 0.2, '#c9ccd0'); box(g, w * 0.08, h * 0.68, w * 0.84, h * 0.27, '#e0e0db'); box(g, w * 0.08, h * 0.68, w * 0.84, 0.07, '#80868e'); lens(g, w * 0.3, h * 0.82, 0.18); lens(g, w * 0.7, h * 0.82, 0.18); },
    arm(g, { w, h }) { box(g, 0, h * 0.5, w * 0.24, h * 0.42, '#575c64'); tube(g, [[w * 0.2, h * 0.72], [w * 0.72, h * 0.9], [w * 0.78, h * 0.36]], 0.17, '#d9d9d4'); disc(g, w * 0.72, h * 0.9, 0.12, '#a3461f'); box(g, w * 0.62, h * 0.24, w * 0.3, h * 0.18, '#4a4e55'); poly(g, [[w * 0.68, h * 0.24], [w * 0.86, h * 0.24], [w * 0.77, 0]], '#9ba1a9'); for (let i = 1; i < 4; i++) line(g, [[w * 0.7, h * 0.06 * i], [w * 0.85, h * (0.06 * i + 0.03)]], '#33373d', 0.04); },
    room(g, { w, h }) {
      box(g, 0, 0, w, h, '#dddcd6'); for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) box(g, w / 2 - cos(PI * i / 6) * w / 2, h * r / 4, w * 0.2, h / 4, `rgba(60,66,76,${0.09 * hash(r * 6 + i, 390)})`);
      for (const y of [0, h - 0.36]) { box(g, 0, y, w, 0.36, '#80868e'); ribs(g, 0, y, w, 0.36, w * 5); } for (const y of [0.36, h * 0.35, h * 0.82]) { seam(g, 0, y, w); rivets(g, 0, y + 0.1, w); }
      for (const x of [0.24, 0.5, 0.76]) { disc(g, w * x, h * 0.6, 0.44, '#6b7077'); disc(g, w * x, h * 0.6, 0.33, '#15202c'); disc(g, w * x, h * 0.6, 0.28, 'rgba(255,206,120,.55)'); } // lit windows
      box(g, w * 0.34, h * 0.1, w * 0.32, h * 0.22, '#c2c3bf'); box(g, w * 0.58, h * 0.19, 0.08, 0.22, '#33373d'); wear(g, w, h, 391);
    },
    shroud(g, { w, h }) { halfShell(g, w, h); },
    shell(g, { w, h }) { g.save(); g.beginPath(); g.rect(0, -1, w + 1, h + 2); g.clip(); g.translate(-w, 0); halfShell(g, w * 2, h, true); g.restore(); },
    colossus(g, { w, h }) { for (const k of [0, 2, 1]) motor(g, w * k / 3, w / 3, h, STEEL); box(g, 0, h * 0.9, w, h * 0.1, '#5a6069'); ribs(g, 0, h * 0.9, w, h * 0.1, w * 4); },
    nudge(g, { w, h }) { box(g, 0, h * 0.52, w * 0.3, h * 0.4, '#575c64'); poly(g, [[w * 0.12, h * 0.98], [w * 0.86, h * 0.9], [w * 0.86, h * 0.5], [w * 0.12, h * 0.46]], '#c9cac7'); g.save(); g.translate(w * 0.08, 0); g.scale(0.92, 0.56); motor(g, 0, w, h, SPACE); g.restore(); },
  };
  /** A folding wing of solar cells: an accordion that slides out along an arm. */
  function wing(g, h, open, reach) {
    const n = Math.round(reach / 3), wide = (reach - 1) / n * open, y0 = h * 0.06, tall = h * 0.88;
    box(g, 0, h * 0.3, 0.3, h * 0.4, '#575c64');
    if (open < 0.04) { for (let i = 0; i < 4; i++) { box(g, 0.28 + i * 0.15, y0, 0.12, tall, i % 2 ? '#8b9097' : '#28486f'); } box(g, 0.26, h * 0.47, 0.66, 0.12, '#b08a3e'); return; }
    tube(g, [[0.2, h * 0.5], [1 + (reach - 1) * open, h * 0.5]], 0.14);
    for (let i = 0; i < n; i++) {
      const x = 0.9 * open + 0.2 + i * wide, w = max(0.08, wide - 0.14 * open);
      box(g, x, y0, w, tall, '#9da3ab'); box(g, x + 0.05, y0 + 0.06, max(0, w - 0.1), tall - 0.12, fade(g, y0, y0 + tall, '#142c4e', '#3c6ea6'));
      const cols = 4, rows = Math.round(h * 1.4);
      g.strokeStyle = 'rgba(178,206,236,.42)'; g.lineWidth = 0.035; g.beginPath(); for (let c = 1; c < cols; c++) { g.moveTo(x + w * c / cols, y0); g.lineTo(x + w * c / cols, y0 + tall); } for (let r = 1; r < rows; r++) { g.moveTo(x, y0 + tall * r / rows); g.lineTo(x + w, y0 + tall * r / rows); } g.stroke();
      poly(g, [[x + w * 0.1, y0 + tall], [x + w * 0.42, y0 + tall], [x + w * 0.2, y0], [x, y0], [x, y0 + tall * 0.6]], 'rgba(205,228,250,.13)');
    }
  }
}
