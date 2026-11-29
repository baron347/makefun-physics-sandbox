// TUMBLEYARD — shared constants, seeded random, palette.
// One job: every number and colour the rest of the game agrees on.

export const WORLD = {
  width: 1280,
  height: 800,
  groundY: 640,
  gapStart: 520,
  gapEnd: 760,
  gravity: 0.45,
  damping: 0.999,
  iterations: 5,
};

export const PALETTE = {
  skyTop: '#1d2b4a',
  skyBottom: '#4a6b8a',
  ground: '#5b4632',
  groundTop: '#7a5c40',
  wood: '#b07a3f',
  woodDark: '#8a5c2c',
  metal: '#9aa7b5',
  metalDark: '#6b7a89',
  wheel: '#2e3440',
  wheelHub: '#d8b13c',
  ball: '#e2574c',
  spring: '#7ec8e3',
  rope: '#d9c08a',
  ghost: 'rgba(255,255,255,0.55)',
  stressLow: '#ffd23c',
  stressHigh: '#ff3b30',
  ui: '#f2ede4',
  accent: '#ffb02e',
};

// Deterministic random: mulberry32. Same seed -> same scene, every run.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
