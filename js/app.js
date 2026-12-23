import { $, make, toast, sheet, fit } from './ui.js';
import { load, save, backup, restore } from './store.js';
import { showInstallHelp } from './install.js';
import { hash } from './bodies.js';
import { STARTERS } from './designs.js';
import { report } from './parts.js';
import { GOALS } from './sim.js';
import { drawStars } from './draw.js';
import { drawPart, flame } from './art.js';
import { wake, setSound } from './sound.js';
import * as yard from './build.js';
import * as fly from './fly.js';

/* ---- Screens ---- */
let screen = '';
function show(name, push = true) {
  if (screen === name) return;
  if (screen === 'build') yard.closeYard();
  if (screen === 'fly') fly.closeFlight();
  const was = screen;
  screen = name;
  for (const id of ['home', 'build', 'fly']) $(id).hidden = id !== name;
  if (push && was === 'home') history.pushState({ screen: name }, ''); // lets Android's back gesture return to the menu
  if (name === 'home') home();
  if (name === 'build') yard.openYard();
  if (name === 'fly') fly.openFlight();
}
addEventListener('popstate', () => { if ($('sheet').open) $('sheet').close(); show('home', false); });
const goHome = () => { if (history.state?.screen) history.back(); else show('home', false); };

function home() {
  $('go-resume').hidden = !fly.saved();
  paint();
}
function paint() {
  if (screen !== 'home') return;
  const [g, W, H] = fit($('home-art')), wide = W > 700, R = Math.max(W, H) * 1.1;
  g.fillStyle = '#0a1226'; g.fillRect(0, 0, W, H);
  drawStars(g, W, H, 0.3, 0.8);
  const f = g.createRadialGradient(W * 0.75, H + R * 0.72, R * 0.9, W * 0.75, H + R * 0.72, R * 1.06);
  f.addColorStop(0, '#79acd6'); f.addColorStop(1, 'rgba(60,120,210,0)');
  g.fillStyle = f; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.arc(W * 0.75, H + R * 0.72, R * 0.92, 0, 7); g.clip();
  const sea = g.createLinearGradient(0, H + R * 0.72 - R * 0.92, 0, H); sea.addColorStop(0, '#5d8db5'); sea.addColorStop(0.25, '#1f4f7d'); sea.addColorStop(1, '#0b2442');
  g.fillStyle = sea; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { const x = hash(i, 301) * W * 1.2, y = H + R * 0.72 - R * 0.92 + hash(i, 302) ** 1.4 * H * 0.5 + (x - W * 0.75) ** 2 / R * 0.5, r = 20 + 60 * hash(i, 303), c = g.createRadialGradient(0, 0, 0, 0, 0, r); c.addColorStop(0, 'rgba(240,245,252,.3)'); c.addColorStop(1, 'rgba(240,245,252,0)'); g.save(); g.translate(x, y); g.scale(1.6, 0.22); g.fillStyle = c; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
  g.restore();
  g.fillStyle = '#c9ccd4'; g.beginPath(); g.arc(W * 0.86, H * 0.12, 22, 0, 7); g.fill();
  g.fillStyle = '#a5a8b2'; for (const [x, y, r] of [[-7, -5, 5], [6, 4, 6], [-3, 9, 3]]) { g.beginPath(); g.arc(W * 0.86 + x, H * 0.12 + y, r, 0, 7); g.fill(); }
  g.save(); g.translate(W * (wide ? 0.72 : 0.8), H * (wide ? 0.56 : 0.36)); g.rotate(0.42);
  const k = Math.min(wide ? 15 : 7.5, H / 60);
  g.scale(k, -k); g.translate(0, -16);
  flame(g, STARTERS[1].parts.find((p) => p.type === 'blaze'), 1, 0.25, 0);
  STARTERS[1].parts.forEach((p) => drawPart(g, p));
  g.restore();
}
addEventListener('resize', paint);

/* ---- Menu panels ---- */
function rockets() {
  const mine = yard.rockets(), row = (r, own) => {
    const art = make('canvas', { width: 120, height: 160 }), s = report(r.parts), g = art.getContext('2d');
    if (r.parts.length) {
      const x0 = Math.min(...r.parts.map((p) => p.x)), x1 = Math.max(...r.parts.map((p) => p.x + p.w)), y0 = Math.min(...r.parts.map((p) => p.y)), y1 = Math.max(...r.parts.map((p) => p.y + p.h)), k = Math.min(110 / (x1 - x0), 150 / (y1 - y0), 14);
      g.translate(60 - (x0 + x1) / 2 * k, 80 + (y0 + y1) / 2 * k); g.scale(k, -k); r.parts.forEach((p) => drawPart(g, p));
    }
    return make('div', { class: 'rocket' }, make('button', { class: 'open', onclick: () => { close(); yard.setDesign(r); show('build'); } }, art, make('span', {}, make('strong', {}, r.name), make('small', {}, r.note || `${(s.mass / 1000).toFixed(1)} t · ${Math.round(s.dv).toLocaleString('en')} m/s`))),
      own ? make('button', { class: 'plain bad', 'aria-label': `Delete ${r.name}`, onclick: (e) => { const b = e.currentTarget; if (b.dataset.sure) { save('rockets', yard.rockets().filter((q) => q.name !== r.name)); rockets(); } else { b.dataset.sure = 1; b.textContent = 'Sure?'; } } }, 'Delete') : null);
  };
  const close = sheet('My rockets', [...(mine.length ? mine.map((r) => row(r, true)) : [make('p', {}, 'Nothing saved yet. In the yard, tap the rocket\'s name to save it.')]), make('h3', {}, 'Ready to fly'), ...STARTERS.map((r) => row(r))]);
}
function logbook() {
  const log = load('log', {});
  sheet('Logbook', [make('p', {}, `${GOALS.filter(([id]) => log[id]).length} of ${GOALS.length} done. Nothing is locked; these are just for fun.`),
    make('ul', { class: 'goals' }, ...GOALS.map(([id, name, how]) => make('li', { class: log[id] ? 'done' : '' }, make('strong', {}, name), make('small', {}, log[id] ? new Date(log[id]).toLocaleDateString() : how))))]);
}
function settings() {
  const cheats = load('cheats', {}), row = (label, note, on, set) => { const id = `set-${label.replace(/\W/g, '')}`, box = make('input', { type: 'checkbox', id, checked: on, onchange: () => set(box.checked) }); return make('label', { class: 'switch', for: id }, make('span', {}, label, make('small', {}, note)), box); };
  const cheat = (k) => (v) => { cheats[k] = v; save('cheats', cheats); };
  const file = make('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => { try { restore(await file.files[0].text()); location.reload(); } catch { toast('That file isn\'t an Orbit Yard backup'); } } });
  sheet('Settings', [
    row('Sound', 'Engines and effects', load('sound', true), (v) => { save('sound', v); setSound(v); wake(); }),
    row('Flying tips', 'Hints during your first launches', !load('tips-off', false), (v) => save('tips-off', !v)),
    make('h3', {}, 'Easy mode'), make('p', {}, 'These apply from your next launch.'),
    row('Endless fuel', 'Tanks never run dry', cheats.fuel, cheat('fuel')), row('No heat damage', 'Come home as fast as you like', cheats.heat, cheat('heat')), row('Unbreakable', 'Hard landings do no harm', cheats.crash, cheat('crash')),
    make('h3', {}, 'Your data'), make('p', {}, 'Rockets are saved only on this device.'),
    make('div', { class: 'pair' }, make('button', { onclick: () => { const a = make('a', { href: URL.createObjectURL(new Blob([backup()], { type: 'application/json' })), download: 'orbit-yard-backup.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } }, 'Back up'), make('button', { onclick: () => file.click() }, 'Restore')), file]);
}
function help() {
  const part = (title, ...lines) => [make('h3', {}, title), ...lines.map((x) => make('p', {}, x))];
  sheet('How to play', [
    ...part('Build', 'Drag parts from the shelf and they snap together. A quick tap adds a part for you. Start with a capsule, then a tank, then an engine.', 'Tap a tank to change its size. Put a separator between stages so you can drop empty tanks.'),
    ...part('Reach orbit', 'Press Stage to launch. Go straight up, then lean over slowly so you fly almost level at about 25 km.', 'When High reads about 45 km, turn the engines off. On the map, choose Round orbit (high), then Burn for me.'),
    ...part('Go to the Moon', 'From a round orbit, open the map and choose Transfer to Moon, then Burn for me. If the path misses, use Fix my path.', 'Near the Moon, choose Round orbit (low) to stay. To land, point Backward, slow down, put the legs out, and touch down below 12 m/s.'),
    ...part('Come home', 'Set the target to Earth and choose Transfer. Drop everything but the capsule and heat shield, point Backward, and open the parachute.'),
    ...part('Keyboard', 'A and D turn. W and S change throttle. Z is full, X is off. Space stages. M is the map. Comma and full stop change time speed. G moves the legs.')]);
}

/* ---- Start ---- */
$('go-build').onclick = () => show('build');
$('go-rockets').onclick = rockets; $('go-log').onclick = logbook; $('go-settings').onclick = settings; $('go-help').onclick = help;
$('go-resume').onclick = () => { if (fly.resume()) show('fly'); else { toast('That flight couldn\'t be opened'); home(); } };
yard.setup((design) => { fly.launch(design); show('fly'); }, goHome);
fly.setup((where) => { if (where === 'home') goHome(); else show('build', false); });
for (const k of ['pointerup', 'touchend', 'click']) addEventListener(k, wake, { passive: true });
document.addEventListener('gesturestart', (e) => e.preventDefault()); // Safari's own pinch zoom
setSound(load('sound', true));
if (!load('draft', null)) yard.setDesign(STARTERS[0]);
history.replaceState(null, '');
show('home', false);
showInstallHelp();
navigator.serviceWorker?.register('sw.js').catch((error) => console.warn('Offline copy is off:', error));
