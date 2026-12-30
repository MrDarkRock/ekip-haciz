// Small helpers shared by every module. No DOM and no three.js in here, so node can test it.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = t => t * t * (3 - 2 * t);
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// Seeded generator: every player builds the same building from the same number.
export class Rng {
  constructor(seed) { this.s = seed >>> 0 || 1; }
  next() { let t = this.s = this.s + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p) { return this.next() < p; }
  pick(a) { return a[Math.floor(this.next() * a.length)]; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  weighted(list, w) { let s = 0; for (const x of list) s += w(x); let r = this.next() * s; for (const x of list) { r -= w(x); if (r <= 0) return x; } return list[list.length - 1]; }
}

export const money = v => '$' + Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const STEP = 1 / 60;
export const EYE = 1.42, EYE_CROUCH = .78, P_RADIUS = .3, P_HEIGHT = 1.62, P_CROUCH = .95;
export const MAXP = 8;
export const COLORS = ['#f2b632', '#e5533d', '#3fa7d6', '#59b368', '#c86bd6', '#f28c38', '#e8e4da', '#5a6cff'];
