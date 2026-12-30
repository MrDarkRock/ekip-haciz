// Builds the floor plan. Pure data and fully decided by the seed, so host and guests agree without sending it.
import { Rng, clamp } from './core.js';
import { THEMES, FURN } from './defs.js';
import SIZES from './sizes.js';

export const WT = .15;           // half wall thickness
const TRUCK_W = 3.4, TRUCK_D = 6.6;
const fsize = m => { const s = SIZES[m], k = FURN[m]?.s || 1; return [s[0] * k, s[1] * k, s[2] * k]; };

export class Grid { // .5 m walk grid and .25 m sight grid
  constructor(x0, z0, x1, z1) {
    this.x0 = x0; this.z0 = z0; this.nx = Math.ceil((x1 - x0) * 2); this.nz = Math.ceil((z1 - z0) * 2);
    this.nav = new Uint8Array(this.nx * this.nz).fill(1);
    this.sx = this.nx * 2; this.sz = this.nz * 2; this.solid = new Uint8Array(this.sx * this.sz).fill(1); // 1 wall, 2 doorway (open below 2.2 m)
  }
  cell(x, z) { return [Math.floor((x - this.x0) * 2), Math.floor((z - this.z0) * 2)]; }
  pos(i) { return [this.x0 + (i % this.nx + .5) / 2, this.z0 + (Math.floor(i / this.nx) + .5) / 2]; }
  idx(x, z) { const [a, b] = this.cell(x, z); return a < 0 || b < 0 || a >= this.nx || b >= this.nz ? -1 : b * this.nx + a; }
  free(x, z) { const i = this.idx(x, z); return i >= 0 && !this.nav[i]; }
  wall(x, z) { const a = Math.floor((x - this.x0) * 4), b = Math.floor((z - this.z0) * 4); return a < 0 || b < 0 || a >= this.sx || b >= this.sz ? 1 : this.solid[b * this.sx + a]; }
  rectNav(x0, z0, x1, z1, v, grow = 0) {
    for (let b = 0; b < this.nz; b++) { const z = this.z0 + (b + .5) / 2; if (z < z0 - grow || z > z1 + grow) continue; for (let a = 0; a < this.nx; a++) { const x = this.x0 + (a + .5) / 2; if (x >= x0 - grow && x <= x1 + grow) this.nav[b * this.nx + a] = v; } }
  }
  rectSolid(x0, z0, x1, z1, v) {
    for (let b = 0; b < this.sz; b++) { const z = this.z0 + (b + .5) / 4; if (z < z0 || z > z1) continue; for (let a = 0; a < this.sx; a++) { const x = this.x0 + (a + .5) / 4; if (x >= x0 && x <= x1) this.solid[b * this.sx + a] = v; } }
  }
  // straight line without a wall in between
  los(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d * 5) || 1;
    for (let i = 1; i < n; i++) if (this.wall(ax + (bx - ax) * i / n, az + (bz - az) * i / n) === 1) return false;
    return true;
  }
  walkable(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d * 5) || 1;
    for (let i = 0; i <= n; i++) if (!this.free(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false;
    return true;
  }
  nearest(x, z, max = 14) {
    const [a, b] = this.cell(x, z);
    for (let r = 0; r <= max; r++) { let best = -1, bd = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const c = a + i, e = b + j; if (c < 0 || e < 0 || c >= this.nx || e >= this.nz) continue; const k = e * this.nx + c; if (!this.nav[k]) { const [px, pz] = this.pos(k), d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = k; } } } if (best >= 0) return best; }
    return -1;
  }
  // A* with a binary heap, returns [[x,z],...] already straightened
  path(ax, az, bx, bz) {
    const s = this.nearest(ax, az), t = this.nearest(bx, bz); if (s < 0 || t < 0) return null;
    const N = this.nx * this.nz; if (!this.g) { this.g = new Float32Array(N); this.from = new Int32Array(N); this.mark = new Uint32Array(N); this.shut = new Uint32Array(N); this.run = 0; }
    const run = ++this.run, { g, from, mark, nav, nx, nz } = this, tx = t % nx, tz = Math.floor(t / nx);
    const heap = [], key = []; const push = (k, f) => { let i = heap.length; heap.push(k); key.push(f); while (i) { const p = i - 1 >> 1; if (key[p] <= key[i]) break;[heap[p], heap[i]] = [heap[i], heap[p]];[key[p], key[i]] = [key[i], key[p]]; i = p; } };
    const pop = () => { const r = heap[0], k = heap.pop(), f = key.pop(); if (heap.length) { heap[0] = k; key[0] = f; let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && key[c + 1] < key[c]) c++; if (key[i] <= key[c]) break;[heap[c], heap[i]] = [heap[i], heap[c]];[key[c], key[i]] = [key[i], key[c]]; i = c; } } return r; };
    const H = (x, z) => { const dx = Math.abs(x - tx), dz = Math.abs(z - tz); return Math.max(dx, dz) + .414 * Math.min(dx, dz); };
    g[s] = 0; mark[s] = run; from[s] = -1; push(s, H(s % nx, Math.floor(s / nx))); let ok = false, it = 0;
    while (heap.length && it++ < 60000) {
      const k = pop(); if (k === t) { ok = true; break; } if (this.shut[k] === run) continue; this.shut[k] = run; const x = k % nx, z = Math.floor(k / nx);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        if (!i && !j) continue; const c = x + i, e = z + j; if (c < 0 || e < 0 || c >= nx || e >= nz) continue; const m = e * nx + c; if (nav[m]) continue;
        if (i && j && (nav[z * nx + c] || nav[e * nx + x])) continue;
        const q = g[k] + (i && j ? 1.414 : 1); if (mark[m] === run && g[m] <= q) continue; g[m] = q; mark[m] = run; from[m] = k; push(m, q + H(c, e));
      }
    }
    if (!ok) return null;
    const pts = []; for (let k = t; k >= 0; k = from[k]) pts.push(this.pos(k)); pts.reverse();
    const out = []; let i = 0; while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 24); while (j > i + 1 && !this.walkable(...pts[i], ...pts[j])) j--; out.push(pts[j]); i = j; }
    return out.length ? out : [this.pos(t)];
  }
}

const inner = r => [r.x + WT, r.z + WT, r.x + r.w - WT, r.z + r.d - WT];

function split(rng, x, z, w, d, depth, out) {
  const max = 8.2 + rng.next() * 2.8;
  if (w <= max && d <= max && w * d <= 86) { out.push({ x, z, w, d }); return; }
  const alongX = w > d * 1.15 ? true : d > w * 1.15 ? false : rng.chance(.5), L = alongX ? w : d;
  if (L < 10) { out.push({ x, z, w, d }); return; }
  if (depth < 2 && L >= 17) { // corridor between two wings
    const c = clamp(Math.round(L * rng.range(.38, .62)) - 1, 6, L - 9);
    if (alongX) { split(rng, x, z, c, d, depth + 1, out); out.push({ x: x + c, z, w: 3, d, corr: 1 }); split(rng, x + c + 3, z, w - c - 3, d, depth + 1, out); }
    else { split(rng, x, z, w, c, depth + 1, out); out.push({ x, z: z + c, w, d: 3, corr: 1 }); split(rng, x, z + c + 3, w, d - c - 3, depth + 1, out); }
    return;
  }
  const c = clamp(Math.round(L * rng.range(.36, .64)), 5, L - 5);
  if (alongX) { split(rng, x, z, c, d, depth + 1, out); split(rng, x + c, z, w - c, d, depth + 1, out); }
  else { split(rng, x, z, w, c, depth + 1, out); split(rng, x, z + c, w, d - c, depth + 1, out); }
}

export function genLevel({ seed, theme, level = 1 }) {
  const rng = new Rng(seed), T = THEMES[theme], S = 24 + Math.min(level, 7) * 4, rooms = [];
  split(rng, 0, 0, S + rng.int(0, 3), S + rng.int(-2, 2), 0, rooms);
  const W = Math.max(...rooms.map(r => r.x + r.w)), D = Math.max(...rooms.map(r => r.z + r.d));
  const front = rooms.filter(r => r.z === 0 && r.w >= 5 && !r.corr), start = front.sort((a, b) => Math.abs(a.x + a.w / 2 - W / 2) - Math.abs(b.x + b.w / 2 - W / 2))[0] || rooms.find(r => r.z === 0 && r.w >= 5);
  start.start = 1; start.corr = 0;
  const L = shell(rng, rooms, start, T, W, D, theme, level, seed);
  // extraction points: big rooms, far from the truck and from each other
  const nExt = level <= 1 ? 1 : level <= 3 ? 2 : level <= 6 ? 3 : 4, cand = L.rooms.filter(r => !r.corr && !r.start && !r.truck && r.w >= 6 && r.d >= 6), ref = [L.rooms[L.start]];
  L.ext = [];
  for (let i = 0; i < nExt && cand.length; i++) {
    const c = r => ref.reduce((m, q) => Math.min(m, Math.hypot(r.x + r.w / 2 - q.x - q.w / 2, r.z + r.d / 2 - q.z - q.d / 2)), 1e9) * (i ? 1 : 1);
    cand.sort((a, b) => c(b) - c(a)); const r = cand.splice(Math.min(cand.length - 1, i === 0 && level === 1 ? Math.floor(cand.length * .5) : rng.int(0, 1)), 1)[0]; ref.push(r); r.ext = i + 1;
    L.ext.push({ i, x: r.x + r.w / 2, z: r.z + r.d / 2, room: r.i });
  }
  for (const r of L.rooms) if (!r.truck) furnish(rng, L, r, T);
  return finish(rng, L);
}

function shell(rng, rooms, start, T, W, D, theme, level, seed) {
  const tx = start.x + Math.floor(start.w / 2) + (start.w % 2 ? .5 : 0);
  rooms.push({ x: tx - TRUCK_W / 2, z: -TRUCK_D, w: TRUCK_W, d: TRUCK_D, truck: 1, h: 2.6 });
  rooms.forEach((r, i) => { r.i = i; r.doors = []; r.cx = r.x + r.w / 2; r.cz = r.z + r.d / 2; r.area = r.w * r.d; });
  const L = { seed, theme, level, W, D, rooms, start: start.i, truck: rooms.length - 1, doors: [], furn: [], rugs: [], decor: [], lamps: [], spots: [], ext: [], tx };
  const g = L.grid = new Grid(-1, -TRUCK_D - 1, W + 1, D + 1);
  let last = -1;
  for (const r of rooms) {
    if (r.truck) continue;
    const kinds = T.rooms.filter((k, i) => r.area >= k.min && i !== last); const k = r.corr ? null : r.start ? null : rng.weighted(kinds.length ? kinds : T.rooms, k => k.min ? 2 : r.area < 30 ? 2 : .4);
    r.kind = k; if (k) last = T.rooms.indexOf(k);
    r.h = r.corr ? 3 : (r.area > 66 || r.start ? 4.2 : 3.2) + (k?.hi ? 1.2 : 0); r.wall = rng.int(0, T.walls.length - 1); r.floor = r.start || r.area > 74 ? 2 : r.corr ? 0 : rng.int(0, 1); r.plain = !!k?.plain;
  }
  if (rooms.every(r => !r.corr || r.wall !== undefined)) { const cw = rng.int(0, T.walls.length - 1); rooms.forEach(r => { if (r.corr) r.wall = cw; }); }
  // walls and floors into the grids
  g.rectSolid(-9e3, -9e3, 9e3, 9e3, 1);
  for (const r of rooms) { const [a, b, c, d] = inner(r); g.rectSolid(a + .1, b + .1, c - .1, d - .1, 0); g.rectNav(a, b, c, d, 0, -.35); }
  // neighbours
  const E = [];
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
    const a = rooms[i], b = rooms[j]; if (a.truck || b.truck) continue;
    const ox = [Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w)], oz = [Math.max(a.z, b.z), Math.min(a.z + a.d, b.z + b.d)];
    if ((a.x + a.w === b.x || b.x + b.w === a.x) && oz[1] - oz[0] >= 2.5) E.push({ a: i, b: j, axis: 'z', at: a.x + a.w === b.x ? b.x : a.x, s0: oz[0], s1: oz[1] });
    else if ((a.z + a.d === b.z || b.z + b.d === a.z) && ox[1] - ox[0] >= 2.5) E.push({ a: i, b: j, axis: 'x', at: a.z + a.d === b.z ? b.z : a.z, s0: ox[0], s1: ox[1] });
  }
  E.forEach(e => e.k = rng.next() - (rooms[e.a].corr || rooms[e.b].corr ? .45 : 0) - (rooms[e.a].corr && rooms[e.b].corr ? 1 : 0)); E.sort((p, q) => p.k - q.k);
  const up = rooms.map((_, i) => i), find = i => up[i] === i ? i : up[i] = find(up[i]);
  const add = e => {
    const both = rooms[e.a].corr && rooms[e.b].corr, w = both ? Math.min(2.4, e.s1 - e.s0 - .6) : rng.chance(.16) && e.s1 - e.s0 > 4.5 ? 2.2 : 1.4, m = w / 2 + .6;
    const c = Math.round(clamp((e.s0 + e.s1) / 2 + rng.range(-.35, .35) * (e.s1 - e.s0), e.s0 + m, e.s1 - m) * 2) / 2;
    door(L, e.a, e.b, e.axis, e.axis === 'x' ? c : e.at, e.axis === 'x' ? e.at : c, w, !both && w < 2 && rng.chance(.62), 2.2);
  };
  for (const e of E) { const a = find(e.a), b = find(e.b); if (a !== b) { up[a] = b; e.used = 1; add(e); } }
  for (const e of E) if (!e.used && rng.chance(.3)) add(e);
  door(L, start.i, L.truck, 'x', tx, 0, 2.6, false, 2.3).gate = 1;
  return L;
}

function door(L, a, b, axis, x, z, w, leaf, h) {
  const d = { i: L.doors.length, a, b, axis, x, z, w, leaf, h }; L.doors.push(d); L.rooms[a].doors.push(d.i); L.rooms[b].doors.push(d.i);
  const k = w / 2; if (axis === 'x') { L.grid.rectSolid(x - k, z - .3, x + k, z + .3, 2); L.grid.rectNav(x - k, z - .6, x + k, z + .6, 0, -.24); L.grid.rectNav(x - k + .24, z - .6, x + k - .24, z + .6, 0); }
  else { L.grid.rectSolid(x - .3, z - k, x + .3, z + k, 2); L.grid.rectNav(x - .6, z - k + .24, x + .6, z + k - .24, 0); }
  return d;
}

const hit = (list, x0, z0, x1, z1) => list.some(o => x0 < o[2] && x1 > o[0] && z0 < o[3] && z1 > o[1]);
const RY = [0, Math.PI, Math.PI / 2, -Math.PI / 2]; // back to north, south, west, east wall

function furnish(rng, L, r, T) {
  const [x0, z0, x1, z1] = inner(r), busy = [], mine = [], k = r.kind;
  for (const di of r.doors) { const d = L.doors[di], w = d.w / 2 + .25, q = 1.5; if (d.axis === 'x') busy.push([d.x - w, d.z - q, d.x + w, d.z + q]); else busy.push([d.x - q, d.z - w, d.x + q, d.z + w]); }
  if (r.ext) busy.push([r.cx - 2.1, r.cz - 2.1, r.cx + 2.1, r.cz + 2.1]);
  if (r.start) busy.push([L.tx - 2, 0, L.tx + 2, 4.6]);
  const put = (m, x, z, ry, y = 0, pad = .08, force) => {
    const s = fsize(m), sw = Math.abs(Math.sin(ry)) > .5, w = (sw ? s[2] : s[0]) / 2, d = (sw ? s[0] : s[2]) / 2, b = [x - w - pad, z - d - pad, x + w + pad, z + d + pad];
    if (!force && (x - w < x0 || x + w > x1 || z - d < z0 || z + d > z1 || s[1] + y > r.h - .1 || hit(busy, ...b))) return null;
    if (!y) busy.push(b); const f = { m, x, y, z, ry, room: r.i, w, d, h: s[1] }; mine.push(f); return f;
  };
  const wall = m => {
    const s = fsize(m);
    for (let t = 0; t < 10; t++) {
      const side = rng.int(0, 3), hor = side < 2, L0 = (hor ? x1 - x0 : z1 - z0) - s[0]; if (L0 < .1) continue; const p = (hor ? x0 : z0) + s[0] / 2 + rng.next() * L0, off = s[2] / 2 + .03;
      const f = put(m, hor ? p : side === 2 ? x0 + off : x1 - off, hor ? side === 0 ? z0 + off : z1 - off : p, RY[side]); if (f) { f.side = side; return f; }
    }
  };
  const corner = m => {
    const s = fsize(m), h = Math.max(s[0], s[2]) / 2 + .06;
    for (const c of rng.shuffle([0, 1, 2, 3])) { const x = c & 1 ? x1 - h : x0 + h, z = c & 2 ? z1 - h : z0 + h, ry = FURN[m].col === 'chair' ? Math.atan2(r.cx - x, r.cz - z) : RY[c & 2 ? 1 : 0]; const f = put(m, x, z, FURN[m].col === 'chair' ? Math.round(ry / (Math.PI / 2)) * Math.PI / 2 + (c & 1 ^ c >> 1 ? -.5 : .5) * .7 : ry); if (f) return f; }
  };
  if (r.corr) { const n = Math.floor(Math.max(r.w, r.d) / 5); for (let i = 0; i < n; i++) if (rng.chance(.75)) { const m = rng.pick(T.corr), s = fsize(m); if (s[2] <= .75) wall(m); } }
  else if (r.start) { for (const m of rng.shuffle([...T.corr]).slice(0, 4)) wall(m); }
  else {
    if (k.need) wall(k.need);
    const mid = !r.ext && r.w > 5.5 && r.d > 5.5;
    if (k.set && mid) {
      const [tm, cm, n] = k.set, ts = fsize(tm), cs = fsize(cm), rot = r.d > r.w ? Math.PI / 2 : 0, t = put(tm, r.cx + rng.range(-.3, .3), r.cz + rng.range(-.3, .3), rot, 0, .02);
      if (t) {
        const sp = []; const a = ts[0] / 2 + cs[2] * .42, b = ts[2] / 2 + cs[2] * .42, e = ts[0] / 4;
        if (n >= 6) sp.push([-e, b, Math.PI], [e, b, Math.PI], [-e, -b, 0], [e, -b, 0], [a, 0, -Math.PI / 2], [-a, 0, Math.PI / 2]); else sp.push([0, b, Math.PI], [0, -b, 0], [a, 0, -Math.PI / 2], [-a, 0, Math.PI / 2]);
        for (const [px, pz, pr] of sp.slice(0, n)) { if (rng.chance(.1)) continue; const c = Math.cos(rot), s = Math.sin(rot), q = pr + rot + (rng.chance(.25) ? rng.range(-.6, .6) : 0); put(cm, t.x + px * c + pz * s, t.z - px * s + pz * c, q, 0, .0, true); }
        busy.push([t.x - Math.max(a, b) - .3, t.z - Math.max(a, b) - .3, t.x + Math.max(a, b) + .3, t.z + Math.max(a, b) + .3]);
      }
      if (k.rug) L.rugs.push({ x: t ? t.x : r.cx, z: t ? t.z : r.cz, w: rot ? 3 : 4.2, d: rot ? 4.2 : 3, room: r.i });
    } else if (k.rug && !r.ext) L.rugs.push({ x: r.cx, z: r.cz, w: Math.min(3.4, r.w - 2), d: Math.min(2.4, r.d - 2), room: r.i });
    if (k.grid && mid) for (let z = z0 + 2; z < z1 - 1.4; z += 1.75) for (let x = x0 + 1.5; x < x1 - 1; x += 1.6) if (rng.chance(.72)) { const j = rng.chance(.2) ? rng.range(-.5, .5) : 0, t = put(k.grid[0], x, z, Math.PI + j, 0, .02); if (t) put(k.grid[1], x + rng.range(-.1, .1), z + .62, Math.PI + j + (rng.chance(.3) ? rng.range(-1, 1) : 0), 0, 0, true); }
    if (k.center && mid) put(k.center, r.cx, r.cz, rng.pick(RY));
    if (k.pile && mid) for (let c = 0; c < (r.area > 60 ? 4 : r.area > 34 ? 2 : 1); c++) {
      const px = rng.range(x0 + 1.6, x1 - 1.6), pz = rng.range(z0 + 1.6, z1 - 1.6);
      for (let i = 0, n = rng.int(3, 6); i < n; i++) { const m = rng.pick(k.pile), f = put(m, px + rng.range(-1.1, 1.1), pz + rng.range(-1.1, 1.1), rng.pick(RY)); if (f && rng.chance(.4) && /crate|box/.test(m)) { const q = put(rng.pick(['cardboard_box_01', 'wooden_crate_01']), f.x, f.z, rng.pick(RY) + rng.range(-.2, .2), f.h, 0, true); if (q) f.covered = 1; } }
    }
    const n = clamp(Math.round((r.w + r.d) / 2.3), 3, 10); for (let i = 0; i < n; i++) wall(rng.pick(k.wall));
    for (let i = 0; i < (r.area > 50 ? 3 : 2); i++) if (rng.chance(.8)) corner(rng.pick(k.corner));
  }
  // every door must stay reachable from every other one
  const g = L.grid, mark = v => { for (const f of mine) if (!f.y) g.rectNav(f.x - f.w, f.z - f.d, f.x + f.w, f.z + f.d, v, .17); };
  const reopen = () => { g.rectNav(x0, z0, x1, z1, 0, -.35); for (const di of r.doors) { const d = L.doors[di], q = d.w / 2 - .24; d.axis === 'x' ? g.rectNav(d.x - q, d.z - .6, d.x + q, d.z + .6, 0) : g.rectNav(d.x - .6, d.z - q, d.x + .6, d.z + q, 0); } };
  const pts = r.doors.map(i => L.doors[i]).map(d => d.axis === 'x' ? [d.x, d.z + (d.z < r.cz ? .75 : -.75)] : [d.x + (d.x < r.cx ? .75 : -.75), d.z]); if (r.ext || r.start) pts.push([r.cx, r.cz]);
  mark(1); while (mine.length && pts.length > 1 && !pts.every(p => flood(g, pts[0], p, x0, z0, x1, z1))) { const f = mine.pop(); while (mine.length && mine.some(q => q.y && q.x === f.x && q.z === f.z)) mine.pop(); reopen(); mark(1); }
  // loot spots on furniture, on walls and on the floor
  for (const f of mine) {
    if (f.covered || f.y) continue; const F = FURN[f.m]; for (const [h, w, d, xo = 0, room] of F.top || []) {
      const n = w > 1.2 ? 2 : 1; for (let i = 0; i < n; i++) { const o = (xo + (n > 1 ? (i ? .27 : -.27) * w : 0)) * F.s; L.spots.push({ t: 'top', x: f.x + Math.cos(f.ry) * o, y: h * F.s + .01, z: f.z - Math.sin(f.ry) * o, ry: f.ry, w: w * F.s / n, d: d * F.s, mh: F.col === 'shelf' ? (Math.min(fsize(f.m)[1] / F.s, ...F.top.filter(q => q[0] > h && (!q[3] || !xo || q[3] === xo)).map(q => q[0])) - h - .05) * F.s : room ? room * F.s : 1.2, room: r.i }); }
    }
  }
  if (!r.start) for (let t = 0, c = 0; t < 26 && c < 5; t++) { const x = rng.range(x0 + .7, x1 - .7), z = rng.range(z0 + .7, z1 - .7), s = rng.range(.3, .85); if (hit(busy, x - s, z - s, x + s, z + s)) continue; busy.push([x - s, z - s, x + s, z + s]); L.spots.push({ t: 'floor', x, y: .02, z, ry: rng.range(0, 6.28), w: s * 2, d: s * 2, mh: 2.6, room: r.i }); c++; }
  if (T.pics && !r.plain) for (let t = 0, c = 0; t < 14 && c < (r.corr ? 3 : 4); t++) {
    const side = rng.int(0, 3), hor = side < 2, p = hor ? rng.range(x0 + .8, x1 - .8) : rng.range(z0 + .8, z1 - .8), x = hor ? p : side === 2 ? x0 + .03 : x1 - .03, z = hor ? side === 0 ? z0 + .03 : z1 - .03 : p;
    if (mine.some(f => f.h > 1.25 && Math.abs(f.x - x) < f.w + .6 && Math.abs(f.z - z) < f.d + .6) || L.decor.some(f => Math.hypot(f.x - x, f.z - z) < 1.7) || r.doors.some(i => { const d = L.doors[i]; return Math.hypot(d.x - x, d.z - z) < d.w / 2 + .7; })) continue;
    const o = { x, y: 1.75, z, ry: RY[side], room: r.i }; c++; if (rng.chance(.38) && !r.start) L.spots.push({ t: 'wall', ...o, w: 1, d: .1, mh: 1.2 }); L.decor.push({ m: 'hanging_picture_frame_03', s: rng.range(1.1, 1.7), ...o, spot: L.spots[L.spots.length - 1]?.t === 'wall' && L.spots[L.spots.length - 1].x === x ? 1 : 0 });
  }
  L.decor = L.decor.filter(d => !d.spot || (d.skip = 1)).filter(d => !d.skip || d.keep);
  L.furn.push(...mine);
}

function flood(g, a, b, x0, z0, x1, z1) {
  const s = g.nearest(a[0], a[1], 2), t = g.nearest(b[0], b[1], 2); if (s < 0 || t < 0) return false; const seen = new Set([s]), q = [s];
  while (q.length) { const k = q.pop(); if (k === t) return true; for (const m of [k - 1, k + 1, k - g.nx, k + g.nx]) { if (seen.has(m) || g.nav[m]) continue; const [x, z] = g.pos(m); if (x < x0 || x > x1 || z < z0 || z > z1) continue; seen.add(m); q.push(m); } }
  return false;
}

function finish(rng, L) {
  const T = THEMES[L.theme];
  for (const r of L.rooms) {
    if (r.truck) { L.lamps.push({ x: r.cx, y: 2.42, z: r.cz + 1.2, room: r.i, col: [1, .86, .66], p: 5.5, r: 8, kind: 'bulkhead', on: 1 }, { x: r.cx, y: 2.42, z: r.cz - 1.6, room: r.i, col: [1, .86, .66], p: 4, r: 7, kind: 'bulkhead', on: 1 }); continue; }
    const nx = Math.max(1, Math.round(r.w / 7.5)), nz = Math.max(1, Math.round(r.d / 7.5)), on = r.start || r.ext || r.garage || rng.chance(r.corr ? .6 : .7);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const y = T.lamp === 'tube' ? r.h - .1 : T.lamp === 'chandelier' ? (r.corr || r.h < 3.4 ? r.h - .75 : r.h - 1.35) : r.h - 1.15, alive = on && (r.garage || rng.chance(.86));
      L.lamps.push({ x: r.x + r.w * (i + .5) / nx, y, z: r.z + r.d * (j + .5) / nz, room: r.i, col: T.lampCol, p: (T.lamp === 'tube' ? 8 : 8.5) * (r.h > 4 ? 1.7 : 1) * rng.range(.75, 1.15), r: 10, kind: T.lamp, on: alive ? 1 : 0, flick: alive && !r.garage && !r.start && rng.chance(.13) ? 1 : 0 });
    }
  }
  // pockets nobody can walk into do not count as floor
  const g = L.grid, t = L.rooms[L.truck], q = [g.nearest(t.cx, t.cz)], seen = new Uint8Array(g.nav.length); seen[q[0]] = 1;
  while (q.length) { const k = q.pop(); for (const m of [k - 1, k + 1, k - g.nx, k + g.nx]) if (!seen[m] && g.nav[m] === 0) { seen[m] = 1; q.push(m); } }
  for (let i = 0; i < seen.length; i++) if (!seen[i]) g.nav[i] = 1;
  return L;
}

// The garage between jobs: lobby and shop in one
export function genGarage({ seed, level = 1 }) {
  const rng = new Rng(seed), T = THEMES.depo, rooms = [{ x: 0, z: 0, w: 15, d: 12, garage: 1 }], L = shell(rng, rooms, Object.assign(rooms[0], { start: 1 }), T, 15, 12, 'depo', level, seed);
  const r = L.rooms[0]; r.h = 4.4; r.wall = 1; r.floor = 0; L.garage = 1;
  const add = (m, x, z, ry, y = 0) => { const s = fsize(m), sw = Math.abs(Math.sin(ry)) > .5, w = (sw ? s[2] : s[0]) / 2, d = (sw ? s[0] : s[2]) / 2; L.furn.push({ m, x, y, z, ry, room: 0, w, d, h: s[1] }); if (!y) L.grid.rectNav(x - w, z - d, x + w, z + d, 1, .17); };
  const N = 0, S = Math.PI, Wt = Math.PI / 2, E = -Math.PI / 2;
  L.shop = [];
  const shelf = (x, z, ry, n) => { add('steel_frame_shelves_03', x, z, ry); for (let i = 0; i < n; i++) { const o = (i % 2 ? .52 : -.52), h = i < 2 ? 1.2 : .42; if (h < 1 && o > 0) continue; L.shop.push({ x: x + Math.cos(ry) * o, y: h + .02, z: z - Math.sin(ry) * o, ry }); } };
  shelf(3.2, 11.45, S, 3); shelf(6.2, 11.45, S, 3); shelf(9.2, 11.45, S, 3);
  add('metal_office_desk', 1, 8, Wt); add('metal_office_desk', 1, 5.4, Wt); L.ups = []; for (const z of [4.75, 5.4, 6.05, 7.4, 8.4]) L.ups.push({ x: 1, y: .81, z, ry: Wt });
  add('metal_tool_chest', 14.45, 8.4, E); add('drill_press_01', 14.4, 6.9, E); add('Barrel_01', 14.3, 11.3, N); add('barrel_03', 13.6, 11.4, N); add('wooden_crate_02', 13.9, 2, N); add('old_military_crate', 13.9, 2, .3, .65); add('utility_box_01', 11.6, 11.6, S); add('hand_truck', 1, 1.2, .6); add('cement_bag', 2, .8, 0); add('Barrel_01', 3, .7, 0);
  add('BarberShopChair_01', 12.6, 5.2, E + .4); add('metal_stool_01', 12.4, 9.6, 0);
  L.buy = { x: 5.2, z: 6.8, w: 2.6, d: 2 }; L.sign = { x: 7.5, y: 3.1, z: 11.8 };
  return finish(rng, L);
}
