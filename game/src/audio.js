// audio.js — procedural WebAudio: market ambience chirps and battle pops, no files.
let ctx = null;
let muted = false;
export function setMuted(v) { muted = v; }
export function isMuted() { return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), c.currentTime + dur);
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start(); o.stop(c.currentTime + dur);
}
export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(330, 0.09, 'triangle', 0.04, 120),
  hit: () => { tone(180, 0.14, 'square', 0.07, -90); tone(720, 0.08, 'triangle', 0.05, -300); },
  chain: () => { tone(880, 0.1, 'triangle', 0.06); setTimeout(() => tone(1174, 0.12, 'triangle', 0.06), 70); },
  miss: () => tone(500, 0.16, 'sine', 0.05, -260),
  heal: () => { tone(523, 0.14, 'sine', 0.05); setTimeout(() => tone(784, 0.18, 'sine', 0.05), 90); },
  burst: () => { tone(120, 0.35, 'sawtooth', 0.09, 500); tone(990, 0.25, 'square', 0.04, -500); },
  coin: () => { tone(988, 0.08, 'square', 0.04); setTimeout(() => tone(1319, 0.14, 'square', 0.04), 70); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.07), i * 130)),
  lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.26, 'triangle', 0.06), i * 160)),
  turn: () => tone(440, 0.06, 'triangle', 0.03),
};
