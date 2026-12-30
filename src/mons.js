// Monster minds. Positions are plain numbers, walls come from the walk grid.
import { MONS, VALUABLES } from './defs.js';
import { clamp, angDiff, dampAng, lerp, EYE } from './core.js';
import { P_CROUCH_F, F_TORCH, F_SPRINT, F_MOVE } from './wire.js';
export const ST = { idle: 0, walk: 1, run: 2, wind: 3, stun: 4, spec: 5, dead: 6, hide: 7, hit: 8 };
const COST = { boga: 3, maske: 2.6, bust: 2.8, cuce: 1, tv: 2.4, avize: 1.8, gelin: 2.6, gozcu: 1.6, taklit: 1.4 };

export function planMonsters(H, L, extra) {
  const lv = L.level, rng = H.rng, n = H.P.size; let budget = extra ? 3 : 3.2 + Math.min(lv, 10) * 1.35 + Math.max(0, n - 2) * .7; const cnt = {}; for (const m of H.M) cnt[m.k] = (cnt[m.k] || 0) + 1;
  const pool = Object.keys(MONS).filter(k => MONS[k].min <= lv); let first = !extra && lv <= 3 ? { 1: ['boga', 'maske', 'bust'], 2: ['avize', 'tv', 'gozcu'], 3: ['gelin', 'taklit', 'tv'] }[lv] : null;
  while (budget > .9 && H.M.length < 14) {
    const fit = pool.filter(k => COST[k] <= budget + .5 && (cnt[k] || 0) < (k === 'cuce' ? 3 : lv > 5 && k !== 'gelin' ? 2 : 1)); if (!fit.length) break; const k = first ? rng.pick(first) : rng.weighted(fit, k => MONS[k].w); first = null; cnt[k] = (cnt[k] || 0) + 1; budget -= COST[k];
    const p = farSpot(H, extra ? 16 : 13); addMon(H, k, p[0], p[1]);
  }
}
export function addMon(H, k, x, z) { const m = new Mon(H, k, x, z); H.M.push(m); if (H.phase === 'level') H.emit('mon', m.pub()); return m; }
function farSpot(H, min) { const rooms = H.L.rooms.filter(r => !r.truck && !r.start), T = H.truck, ps = H.phase === 'level' ? H.alive() : []; for (let i = 0; i < 40; i++) { const r = H.rng.pick(rooms), x = H.rng.range(r.x + 1, r.x + r.w - 1), z = H.rng.range(r.z + 1, r.z + r.d - 1); if (!H.grid.free(x, z)) continue; if (Math.hypot(x - T.cx, z) < min - i * .2 || ps.some(p => Math.hypot(p.x - x, p.z - z) < min - i * .25)) continue; return [x, z]; } const r = rooms[rooms.length - 1]; return H.grid.pos(H.grid.nearest(r.cx, r.cz)); }

export class Mon {
  constructor(H, k, x, z) { this.H = H; this.k = k; this.d = MONS[k]; this.id = H.mid++ % 250 + 1; this.x = x; this.y = 0; this.z = z; this.yaw = Math.random() * 6; this.hp = this.d.hp * (1 + Math.max(0, H.L.level - 4) * .08); this.st = 0; this.ex = 0; this.t = 0; this.think = Math.random(); this.mood = 'wander'; this.path = null; this.stunT = 0; this.cool = 0; this.heard = H.t; this['init_' + k]?.(); }
  pub() { return { id: this.id, k: this.k, x: this.x, y: this.y, z: this.z, item: this.item }; }
  snd(n, g = 1, o) { this.H.emit('msnd', { id: this.id, n, g, ...o }, true); }
  set(m, t = 0) { this.mood = m; this.t = t; }
  // ---- senses ----
  sees(p, range, fov = 2) { const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), r = range * (p.f & P_CROUCH_F ? .55 : 1) * (p.f & F_TORCH ? 1.15 : 1) * (this.rage ? 1.6 : 1); return d < r && (d < 1.6 || Math.abs(angDiff(this.yaw, Math.atan2(dx, dz))) < fov / 2 || this.rage) && this.H.grid.los(this.x, this.z, p.x, p.z); }
  closest(range, fov) { let b = null, bd = 1e9; for (const p of this.H.alive()) { if (this.H.inTruck(p) && this.H.gate) continue; const d = Math.hypot(p.x - this.x, p.z - this.z); if (d < bd && this.sees(p, range, fov)) { bd = d; b = p; } } return b; }
  dist(p) { return Math.hypot(p.x - this.x, p.z - this.z); }
  // ---- moving ----
  face(x, z, k, dt) { this.yaw = dampAng(this.yaw, Math.atan2(x - this.x, z - this.z), k, dt); }
  slide(vx, vz, dt) { const g = this.H.grid, nx = this.x + vx * dt, nz = this.z + vz * dt; let ok = true; if (g.free(nx, this.z) || !g.free(this.x, this.z)) this.x = nx; else ok = false; if (g.free(this.x, nz) || !g.free(this.x, this.z)) this.z = nz; else ok = false; return ok; }
  go(x, z, sp, dt) { // true when there
    const H = this.H; if (Math.hypot(x - this.x, z - this.z) < .35) return true; this.rp = (this.rp || 0) - dt;
    if (!this.path || this.rp <= 0 && Math.hypot(x - this.px, z - this.pz) > .7) { this.path = H.grid.path(this.x, this.z, x, z); this.px = x; this.pz = z; this.rp = .35 + Math.random() * .2; if (!this.path) return true; }
    const w = this.path[0]; if (!w) { this.path = null; return true; } const dx = w[0] - this.x, dz = w[1] - this.z, l = Math.hypot(dx, dz); if (l < .22) { this.path.shift(); return !this.path.length; }
    const s = Math.min(sp, l / dt); this.slide(dx / l * s, dz / l * s, dt); this.yaw = dampAng(this.yaw, Math.atan2(dx, dz), 7, dt); this.moved = sp; const m = Math.hypot(this.x - (this.lx ?? 0), this.z - (this.lz ?? 0)); this.stuckT = m < sp * dt * .2 ? (this.stuckT || 0) + dt : 0; this.lx = this.x; this.lz = this.z; if (this.stuckT > .7) { this.stuckT = 0; this.path = null; const k = H.grid.nearest(this.x, this.z); if (k >= 0) [this.x, this.z] = H.grid.pos(k); } return false;
  }
  wander(dt, sp = this.d.walk) {
    const H = this.H; this.st = ST.walk; if (!this.goal || this.go(this.goal[0], this.goal[1], sp, dt)) { this.st = ST.idle; this.wait = (this.wait || 0) - dt; if (this.wait <= 0) { this.wait = 1 + Math.random() * 3.5; const ps = H.alive(); let rooms = H.L.rooms.filter(r => !r.truck && !(r.start && H.t < 60)); if (ps.length && Math.random() < .42) { const p = ps[Math.random() * ps.length | 0]; const n = rooms.filter(r => Math.hypot(r.cx - p.x, r.cz - p.z) < 14); if (n.length) rooms = n; } const r = rooms[Math.random() * rooms.length | 0]; for (let i = 0; i < 12; i++) { const x = r.x + 1 + Math.random() * (r.w - 2), z = r.z + 1 + Math.random() * (r.d - 2); if (H.grid.free(x, z)) { this.goal = [x, z]; this.path = null; break; } } if (Math.random() < .3) this.snd(({ boga: 'giant_eff', maske: 'breath', cuce: 'troll_laugh3', tv: 'static', gozcu: 'servo1' })[this.k] || 'creep_far2', .8); } }
  }
  lure(x, z) { this.goal = [x + Math.random() * 2 - 1, z + Math.random() * 2 - 1]; this.path = null; if (this.mood === 'wander') this.wait = 0; }
  bite(p, dmg = this.d.dmg, kick = 7) { const dx = p.x - this.x, dz = p.z - this.z, l = Math.hypot(dx, dz) || 1; this.H.hurt(p, dmg, this.k, dx / l * kick, dz / l * kick); }
  dropLoot() { if (this.loot) { this.loot = null; this.set('flee', 3); } }
  hurt(dmg, by, kx = 0, kz = 0, stun = 0) {
    if (this.gone || this.hidden) return; if (this.k === 'gelin') { this.snd('whisper2', 1); return; } this.hp -= dmg; this.stunT = Math.max(this.stunT, stun); this.slide(kx * 14, kz * 14, .04); this.H.emit('mhit', { id: this.id, d: Math.round(dmg), hp: Math.max(0, this.hp / this.d.hp) }); if (this.loot) this.dropLoot(); if (by && this.mood === 'wander' && this.k !== 'cuce') { this.goal = [by.x, by.z]; this.path = null; this.yaw = Math.atan2(by.x - this.x, by.z - this.z); }
    this.wake?.(by); if (this.hp <= 0) { this.gone = true; this.st = ST.dead; if (by?.st) by.st.kills++; this.H.emit('mdie', { id: this.id, by: by?.pid }); const H = this.H, v = Math.round((2500 + this.d.hp * 14) / 100) * 100; H.later(1.6, () => { this.remove = true; H.spawn('soul', this.x, .6, this.z, { v, vel: [0, 3, 0] }); H.emit('mgone', { id: this.id }); }); H.later(170, () => { if (H.phase === 'level' && H.L === this.H.L && H.t > 100) { const p = farSpot(H, 15); addMon(H, this.k, p[0], p[1]); } }); }
  }
  step(dt) {
    if (this.gone) return; this.moved = 0; this.cool = Math.max(0, this.cool - dt); this.t -= dt; if (this.stunT > 0) { this.stunT -= dt; this.st = ST.stun; return; } this['ai_' + this.k](dt);
  }

  // Bull: roars, then charges in a nearly straight line until something stops it
  ai_boga(dt) {
    if (this.mood === 'wander') { this.wander(dt, this.rage ? 2.6 : this.d.walk); const p = !this.cool && this.closest(15, 2.3); if (p) { this.tgt = p; this.set('roar', 1.05); this.snd('giant_roar', 1.6); this.H.noise(this.x, this.z, 9); } }
    else if (this.mood === 'roar') { this.st = ST.wind; const p = this.tgt; this.face(p.x, p.z, 7, dt); if (this.t <= 0) { this.set('charge', 2.7); this.hitSet = new Set(); this.dirA = this.yaw; } }
    else if (this.mood === 'charge') {
      this.st = ST.run; const p = this.tgt, want = Math.atan2(p.x - this.x, p.z - this.z), d = angDiff(this.dirA, want); if (p.alive && Math.abs(d) < 1.3) this.dirA += clamp(d, -1.15 * dt, 1.15 * dt); this.yaw = this.dirA; const sp = this.d.run * (this.rage ? 1.2 : 1), vx = Math.sin(this.dirA) * sp, vz = Math.cos(this.dirA) * sp, ox = this.x, oz = this.z, H = this.H; this.slide(vx, vz, dt);
      for (const q of H.alive()) if (!this.hitSet.has(q) && this.dist(q) < 1.05) { this.hitSet.add(q); this.bite(q, this.d.dmg, 11); this.snd('punch3', 1.4); } for (const e of H.E.values()) { if (e.hang || this.hitSet.has(e)) continue; const c = e.body.translation(); if (Math.hypot(c.x - this.x, c.z - this.z) < .95 && c.y < 2) { this.hitSet.add(e); const k = Math.min(e.d.kg, 40) * 5; e.body.applyImpulse({ x: Math.sin(this.dirA) * k, y: k * .45, z: Math.cos(this.dirA) * k }, true); } }
      const got = Math.hypot(this.x - ox, this.z - oz); if (got < sp * dt * .45) { this.block = (this.block || 0) + dt; if (this.block > .07) { this.block = 0; this.stunT = 2.4; this.set('wander'); this.cool = 1; this.goal = null; this.snd('boom1', 1.5); H.emit('shake', { p: [this.x, 1.4, this.z], g: 1 }); H.noise(this.x, this.z, 12); } } else this.block = 0; if (this.t <= 0 && this.mood === 'charge') { this.set('wander'); this.cool = .9; this.goal = [p.x, p.z]; this.path = null; this.wait = .3; }
    }
  }
  // Blind Mask: follows the loudest noise it can hear
  ai_maske(dt) {
    const H = this.H; let best = null, bs = 0; for (const n of H.noises) { if (n.t <= this.heard) continue; const d = Math.hypot(n.x - this.x, n.z - this.z), wall = H.grid.los(this.x, this.z, n.x, n.z) ? 1 : 1.55, s = n.r * (this.rage ? 1.5 : 1.15) / (d * wall + .5); if (s > 1 && s > bs) { bs = s; best = n; } } this.heard = H.t;
    const touch = H.alive().find(p => this.dist(p) < 1.15 && !(H.gate && H.inTruck(p))); if (touch && !this.cool && this.mood !== 'grab') { this.set('grab', .42); this.tgt = touch; this.snd('groan_m', 1.3); }
    if (this.mood === 'grab') { this.st = ST.wind; this.face(this.tgt.x, this.tgt.z, 12, dt); if (this.t <= 0) { if (this.dist(this.tgt) < 1.75) { this.bite(this.tgt); this.snd('bone1', 1.2); } this.cool = 1.6; this.set('search', 3); } return; }
    if (best) { if (this.mood === 'wander') this.snd('scratch1', 1.2, { r: .8 }); this.goal = [best.x, best.z]; this.path = null; this.rp = 0; this.set('hunt', 9); this.fast = bs > 1.5 || this.rage; }
    if (this.mood === 'hunt') { this.st = this.fast ? ST.run : ST.walk; if (this.go(this.goal[0], this.goal[1], this.fast ? this.d.run : 2.6, dt) || this.t <= 0) { this.set('search', 4.5); } }
    else if (this.mood === 'search') { this.st = ST.spec; this.yaw += Math.sin(H.t * 1.7 + this.id) * 1.6 * dt; if (this.t <= 0) { this.set('wander'); this.goal = null; } } else this.wander(dt);
  }
  // Marble Lady: statue while anybody looks
  ai_bust(dt) {
    const H = this.H, ps = H.alive().filter(p => !(H.gate && H.inTruck(p))); let seen = false, near = null, nd = 1e9;
    for (const p of ps) { const dx = this.x - p.x, dz = this.z - p.z, d = Math.hypot(dx, dz); if (d < nd) { nd = d; near = p; } if (d < 26 && Math.abs(angDiff(p.yaw, Math.atan2(-dx, -dz))) < .92 + (d < 2 ? .4 : 0) && Math.abs(p.pitch) < 1.15 && H.grid.los(p.x, p.z, this.x, this.z)) seen = true; }
    if (this.mood === 'wander') { this.st = ST.idle; if (nd < 13 && near && H.grid.los(this.x, this.z, near.x, near.z) || this.rage) { this.awake = (this.awake || 0) + dt; if (this.awake > 1.5) this.set('stalk'); } return; }
    if (seen) { this.st = ST.idle; if (!this.froze) { this.froze = true; this.ex = Math.random() * 6 | 0; if (nd < 7) this.snd('creak1', .8); } this.path = null; return; } this.froze = false;
    if (!near || this.cool) { this.st = ST.idle; return; } this.st = ST.run; if (nd < 1.25) { this.bite(near, this.d.dmg, 6); this.snd('skull', 1.4); this.cool = 5; const p = farSpot(H, 12); H.later(.5, () => { this.x = p[0]; this.z = p[1]; this.path = null; this.awake = 0; this.set('wander'); }); return; }
    if (nd < 30) { this.scr = (this.scr || 0) - dt; if (this.scr <= 0) { this.scr = 1.1; this.snd('drag', .9, { r: 1.25 }); } this.go(near.x, near.z, this.d.run * (nd > 9 ? .55 : .85), dt); } else this.set('wander');
  }
  // Gnome: takes something light, runs off with it, giggling
  ai_cuce(dt) {
    const H = this.H, p = this.closest(6, 6.3); if (this.loot) { const e = this.loot; if (!H.E.has(e.id) || e.g.length) { this.loot = null; this.set('flee', 3); return; } e.body.setTranslation({ x: this.x, y: 1.12, z: this.z }, true); e.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.st = ST.spec; this.gig = (this.gig || 0) - dt; if (this.gig <= 0) { this.gig = 2.2 + Math.random() * 2; this.snd(['troll_laugh1', 'troll_laugh2', 'troll_laugh3'][Math.random() * 3 | 0], 1, { r: 1.5 }); H.noise(this.x, this.z, 7); } if (!this.goal || this.go(this.goal[0], this.goal[1], this.d.run * .86, dt)) { if (this.t <= 0) { this.loot = null; this.set('wander'); this.cool = 12; this.goal = null; } else this.goal = farSpot(H, 14); } return; }
    if (this.mood === 'flee') { this.st = ST.run; if (!this.goal || this.go(this.goal[0], this.goal[1], this.d.run, dt)) this.goal = farSpot(H, 12); if (this.t <= 0) this.set('wander'); return; }
    if (this.mood === 'steal') { const e = this.want; if (!e || !H.E.has(e.id) || e.g.length || this.t <= 0) { this.set('wander'); return; } const c = e.body.translation(); this.st = ST.run; const there = this.go(c.x, c.z, 3.4, dt); if (Math.hypot(c.x - this.x, c.z - this.z) < .95 || there && Math.hypot(c.x - this.x, c.z - this.z) < 1.6) { this.loot = e; if (e.hang) { e.hang = false; e.body.setBodyType(0, true); } this.set('carry', 14); this.goal = farSpot(H, 16); this.snd('evil2', 1.1, { r: 1.7 }); } return; }
    this.wander(dt); if (p && this.dist(p) < 1 && !this.cool) { this.bite(p, this.d.dmg, 3); this.cool = 1.4; this.snd('knife', .8, { r: 1.3 }); this.set('flee', 3); this.goal = null; return; } this.think -= dt; if (this.think <= 0 && !this.cool) { this.think = 1; let b = null, bs = 0; for (const e of H.E.values()) { if (e.d.kind !== 'val' || e.g.length || e.d.kg > 16) continue; const c = e.body.translation(), d = Math.hypot(c.x - this.x, c.z - this.z); if (c.y > 1.7 || d > 11) continue; const s = e.v * (e.inCart ? 3 : 1) / (3 + d); if (s > bs && H.grid.los(this.x, this.z, c.x, c.z)) { bs = s; b = e; } } if (b && (b.inCart || Math.random() < .25)) { this.want = b; this.set('steal', 9); this.path = null; } }
  }
  // Screen: burns whoever stays in its sight
  ai_tv(dt) {
    const H = this.H, p = this.closest(this.mood === 'stare' ? 15 : 12, this.mood === 'stare' ? 6.3 : 2.4); if (this.mood === 'stare') { this.st = ST.spec; if (p) { this.tgt = p; this.t = 2; this.face(p.x, p.z, 5, dt); this.warm = Math.min(1, (this.warm || 0) + dt); if (this.dist(p) > 3.2) this.go(p.x, p.z, this.rage ? this.d.run : this.d.walk, dt); this.st = ST.spec; this.tk = (this.tk || 0) + dt; if (this.tk > .5 && this.warm >= 1) { this.tk = 0; for (const q of H.alive()) if (this.dist(q) < 13 && H.grid.los(this.x, this.z, q.x, q.z) && Math.abs(angDiff(this.yaw, Math.atan2(q.x - this.x, q.z - this.z))) < .8) { H.hurt(q, this.d.dmg / 2, 'tv'); H.emit('stare', { pid: q.pid, id: this.id }, true); } } } else if (this.t <= 0) { this.set('wander'); this.cool = 5; this.warm = 0; } else if (this.tgt) this.go(this.tgt.x, this.tgt.z, this.d.run, dt); return; }
    this.wander(dt); if (p && !this.cool) { this.set('stare', 2); this.warm = -.4; this.snd('switch_on', 1.4); this.snd('strings1', .8); }
  }
  // Chandelier: hangs still, drops on whoever passes below, then crawls
  init_avize() { this.y = this.roof(); this.st = ST.hide; }
  roof() { const r = this.H.L.rooms.find(r => this.x >= r.x && this.x < r.x + r.w && this.z >= r.z && this.z < r.z + r.d); return (r?.h || 3) - .95; }
  wake(by) { if (this.k === 'avize' && this.mood === 'wander') { this.set('fall', 1); this.vy = 0; } if (this.k === 'taklit' && this.st === ST.hide) this.poke(by); }
  ai_avize(dt) {
    const H = this.H, ps = H.alive(); if (this.mood === 'wander') { this.st = ST.hide; const u = ps.find(p => this.dist(p) < (p.f & P_CROUCH_F ? 1.1 : 1.9) && H.grid.los(this.x, this.z, p.x, p.z)); if (u && !this.cool) { this.set('fall', 1); this.vy = 0; this.tgt = u; this.snd('chain1', 1.6, { r: 1.3 }); return; } const seen = ps.some(p => this.dist(p) < 16 && H.grid.los(p.x, p.z, this.x, this.z)); if (!seen) { if (!this.goal || this.go(this.goal[0], this.goal[1], this.d.walk, dt)) { this.wait = (this.wait || 0) - dt; if (this.wait <= 0) { this.wait = 14 + Math.random() * 14; const p = ps[Math.random() * ps.length | 0], rs = H.L.rooms.filter(r => !r.truck && !r.start), n = p ? rs.filter(r => Math.hypot(r.cx - p.x, r.cz - p.z) < 16) : rs, r = (n.length ? n : rs)[Math.random() * (n.length || rs.length) | 0]; this.goal = [r.cx, r.cz]; this.path = null; } } this.y = lerp(this.y, this.roof(), .1); } return; }
    if (this.mood === 'fall') { this.st = ST.wind; this.vy -= 16 * dt; this.y += this.vy * dt; if (this.y <= 0) { this.y = 0; this.snd('glass1', 1.4); this.snd('metaldrop1', 1.4); H.noise(this.x, this.z, 13); H.emit('shake', { p: [this.x, .5, this.z], g: .7 }); for (const p of ps) if (this.dist(p) < 1.35) this.bite(p); this.set('chase', 13); this.cool = .9; } return; }
    if (this.mood === 'chase') { this.st = ST.run; const p = this.closest(14, 6.3) || this.tgt; if (p?.alive && this.t > 0) { this.tgt = p; if (this.dist(p) < 1.15) { if (!this.cool) { this.bite(p, 18, 5); this.cool = 1.3; this.snd('sword', 1); } } else if (!(this.cool > .6)) this.go(p.x, p.z, this.d.run * (this.rage ? 1.1 : .84), dt); } else this.set('climb', 2); return; }
    this.st = ST.spec; this.y = Math.min(this.roof(), this.y + 1.5 * dt); if (this.y >= this.roof() - .02) { this.set('wander'); this.cool = 4; this.goal = null; }
  }
  // Bride: drifts through walls towards one victim, cannot stand light
  init_gelin() { this.hidden = true; this.back = this.H.t + 25; }
  ai_gelin(dt) {
    const H = this.H, ps = H.alive().filter(p => !H.inTruck(p)); if (this.hidden) { if (H.t > this.back && ps.length) { this.tgt = ps[Math.random() * ps.length | 0]; const p = farSpot(H, 9); this.x = p[0]; this.z = p[1]; this.hidden = false; this.burn = 0; this.snd('scream_f2', .9, { r: .7, far: 60 }); } return; }
    if (!this.tgt?.alive || H.inTruck(this.tgt)) { this.tgt = ps[Math.random() * ps.length | 0]; if (!this.tgt) { this.hidden = true; this.back = H.t + 20; return; } } let lit = false; for (const p of ps) { const dx = this.x - p.x, dz = this.z - p.z, d = Math.hypot(dx, dz); if (p.f & F_TORCH && !(p.darkT > 0) && d < 10 && Math.abs(angDiff(p.yaw, Math.atan2(-dx, -dz))) < .24 && Math.abs(p.pitch) < .6 && H.grid.los(p.x, p.z, this.x, this.z)) lit = true; }
    this.burn = Math.max(0, this.burn + (lit ? dt : -dt * .4)); this.ex = Math.min(255, this.burn / 2.1 * 255) | 0; if (this.burn > 2.1) { this.snd('scream_f', 1.5); H.emit('ghost', { p: [this.x, 1.2, this.z] }); this.hidden = true; this.back = H.t + 38 + Math.random() * 25; return; }
    const t = this.tgt, d = this.dist(t); this.st = lit ? ST.wind : d < 6 ? ST.run : ST.walk; const sp = lit ? .45 : (d < 6 ? this.d.run : this.d.walk) * (this.rage ? 1.35 : 1); this.face(t.x, t.z, 3, dt); this.x += Math.sin(this.yaw) * sp * dt; this.z += Math.cos(this.yaw) * sp * dt; this.wh = (this.wh || 0) - dt; if (this.wh <= 0) { this.wh = 5.5; this.snd('whisper2', 1.1); }
    if (d < .85) { this.bite(t, this.d.dmg, 4); t.darkT = 14; this.snd('scream_f', 1.4); H.emit('dark', { pid: t.pid }); this.hidden = true; this.back = H.t + 22 + Math.random() * 15; }
  }
  // Watcher: harmless itself, but it calls everyone
  ai_gozcu(dt) {
    const H = this.H; this.y = .0; if (this.mood === 'alarm') { this.st = ST.spec; const p = this.tgt; if (p.alive && this.sees(p, 14, 6.3)) { this.face(p.x, p.z, 6, dt); this.last = [p.x, p.z]; } this.al = (this.al || 0) - dt; if (this.al <= 0) { this.al = 1.9; this.snd('siren', 1.1, { far: 60 }); H.noise(this.last[0], this.last[1], 34); for (const m of H.M) if (m !== this && Math.hypot(m.x - this.x, m.z - this.z) < 40) m.lure(...this.last); } if (this.t <= 0) { this.set('flee', 6); this.goal = null; this.cool = 14; } return; }
    if (this.mood === 'flee') { this.st = ST.run; if (!this.goal || this.go(this.goal[0], this.goal[1], this.d.run, dt)) this.goal = farSpot(H, 10); if (this.t <= 0) this.set('wander'); return; }
    this.wander(dt); const p = !this.cool && this.closest(9.5, 1.05); this.sus = clamp((this.sus || 0) + (p ? dt * 1.5 : -dt), 0, 1); this.ex = this.sus * 255 | 0; if (p && this.sus >= 1) { this.tgt = p; this.last = [p.x, p.z]; this.sus = 0; this.al = 0; this.set('alarm', 6); }
  }
  // Mimic: sits there looking expensive
  init_taklit() { const s = this.H.mimicSpots?.pop(); if (s) { const k = this.H.grid.nearest(s.x, s.z);[this.x, this.z] = this.H.grid.pos(k); } const c = VALUABLES.filter(i => i.kg < 25 && i.kg > 4 && i.t.includes(this.H.L.theme[0])); this.item = c[Math.random() * c.length | 0].id; this.st = ST.hide; }
  poke(p) { if (this.st !== ST.hide || this.gone) return; this.set('chase', 11); this.st = ST.wind; this.tgt = p; this.snd('squeal', 1.4, { r: .6 }); if (p && this.dist(p) < 3.2) this.H.later(.12, () => this.bite(p, this.d.dmg, 6)); this.cool = 1; }
  ai_taklit(dt) {
    const H = this.H; if (this.mood !== 'chase' && this.mood !== 'flee') { this.st = ST.hide; const u = H.alive().find(p => this.dist(p) < 1.05 && !(p.f & P_CROUCH_F)); if (u) { this.near = (this.near || 0) + dt; if (this.near > 1.2) this.poke(u); } else this.near = 0; return; }
    if (this.mood === 'chase') { this.st = ST.run; const p = this.closest(13, 6.3) || this.tgt; if (!p?.alive || this.t <= 0) { this.set('flee', 9); this.goal = null; return; } if (this.dist(p) < .95) { if (!this.cool) { this.bite(p, 14, 4); this.cool = 1.2; this.snd('creep2', 1, { r: 1.4 }); } } else if (this.cool < .7) this.go(p.x, p.z, this.d.run, dt); return; }
    this.st = ST.run; if (!this.goal || this.go(this.goal[0], this.goal[1], this.d.run, dt)) { if (!H.alive().some(p => H.grid.los(p.x, p.z, this.x, this.z))) { this.set('wander'); this.near = 0; } else this.goal = farSpot(H, 9); }
  }
}
