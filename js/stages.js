// The stage list on the right of the screen: what each press of Stage will do, next one at the bottom.
import { make } from './ui.js';
import { PARTS, cargo } from './parts.js';
import { drawPart } from './art.js';

function icon(part, count) {
  const c = make('canvas', { width: 72, height: 72 }), g = c.getContext('2d'), p = { ...part, ...(part.type === 'sep' ? { w: 2 } : part.type === 'shroud' ? { w: 4, h: 7 } : {}), x: 0, y: 0, flip: false, heat: 0, char: 0, open: 0 }, k = Math.min(66 / p.w, 66 / p.h);
  g.translate(36 - p.w * k / 2, 36 + p.h * k / 2); g.scale(k, -k); drawPart(g, p);
  return make('span', { class: 'pic' }, c, count > 1 ? make('b', {}, `×${count}`) : null);
}
const words = (s) => [s.drop.length && 'drop', s.light.length && 'light engines', s.chutes.length && 'parachute'].filter(Boolean).join(' and ');

/** Fills the box, but only when something changed. onpick(stage, index) runs when one is tapped. */
export function listStages(box, plan, onpick, { only, chosen = -1 } = {}) {
  const key = plan.map((s) => `${s.drop.length}/${s.light.map((p) => p.type + p.w)}/${s.chutes.length}`).join('|') + `#${chosen}`;
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.hidden = !plan.length;
  box.replaceChildren(...plan.map((s, i) => {
    const pics = [], group = (parts) => { const kinds = new Map(); for (const p of parts) kinds.set(p.type, [...(kinds.get(p.type) || []), p]); for (const ps of kinds.values()) pics.push(icon(ps[0], ps.length)); };
    group(s.drop.flatMap((d) => { const core = cargo(d) && [...d.parts].find((p) => PARTS[p.type].command); return core ? [core] : [...d.seps]; })); group(s.light); group(s.chutes);
    return make('button', { class: i ? 'stage' : 'stage next', 'aria-label': `Stage ${i + 1}: ${words(s)}`, 'aria-pressed': chosen === i, disabled: !!only && i > 0, onclick: () => onpick(s, i) }, make('i', {}, i + 1), ...pics);
  }));
}
