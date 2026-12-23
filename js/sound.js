// Engine rumble and small effects, made from noise so there are no sound files.
let ctx = null, engine = null, on = true, noise = null;

/** Browsers only allow sound after a tap, and iOS pauses it often, so call this on every tap. */
export function wake() {
  if (!on) return;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) { last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 4; }
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = noise; src.loop = true; filter.type = 'lowpass'; filter.frequency.value = 300; gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(ctx.destination); src.start();
      engine = { gain, filter };
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { ctx = null; }
}
export function setSound(value) { on = value; if (!on) rumble(0, 0); }
export function rumble(power, air) {
  if (!ctx || !engine) return;
  engine.gain.gain.setTargetAtTime(on ? power * (0.12 + 0.5 * air) : 0, ctx.currentTime, 0.08);
  engine.filter.frequency.setTargetAtTime(140 + 700 * power * (0.3 + 0.7 * air), ctx.currentTime, 0.1);
}
function burst(freq, time, volume) {
  if (!ctx || !on) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = 'lowpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(volume, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + time);
  s.connect(f).connect(g).connect(ctx.destination); s.start(0, Math.random()); s.stop(ctx.currentTime + time);
}
export const boom = (size = 1) => burst(500, 0.8 + size * 0.2, Math.min(1, 0.4 + size * 0.15));
export const clunk = () => burst(1800, 0.14, 0.5);
export function chime() {
  if (!ctx || !on) return;
  [523, 659, 784].forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.11;
    o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.5);
  });
}
