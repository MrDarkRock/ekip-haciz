// The one true world. Runs in the browser of whoever opened the room.
import { RAPIER } from '../vendor/lib.js';
import { Rng, clamp, STEP, EYE, EYE_CROUCH, angDiff, lerp } from './core.js';
import { ITEMS, ITEM_IDS, VALUABLES, SHOP_TOOLS, SHOP_UPS, UP_BASE, THEME_IDS } from './defs.js';
import { packSnap, P_CROUCH_F, F_SPRINT, F_AIR, F_TORCH, F_ALIVE, F_MOVE, F_DARK } from './wire.js';
import { Mon, planMonsters } from './mons.js';
import SIZES from './sizes.js';
export const G_WORLD = 0x0001, G_ITEM = 0x0002, G_SOLIDITEM = 0x0004, G_PLAYER = 0x0008;
const rot = (q, v) => { const x = q.y * v[2] - q.z * v[1], y = q.z * v[0] - q.x * v[2], z = q.x * v[1] - q.y * v[0]; return [v[0] + 2 * (q.w * x + q.y * z - q.z * y), v[1] + 2 * (q.w * y + q.z * x - q.x * z), v[2] + 2 * (q.w * z + q.x * y - q.y * x)]; };
const qmul = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z });
export const itemSize = k => { const d = ITEMS[k]; return d.size || (d.m ? SIZES[d.m].map(v => v * (d.s || 1)) : [.24, .3, .24]); };
export const CARTC = [[.46, .03, .72, 0, .2, 0], [.03, .22, .72, -.45, .42, 0], [.03, .22, .72, .45, .42, 0], [.46, .22, .03, 0, .42, -.71], [.46, .22, .03, 0, .42, .71], [.4, .1, .6, 0, .1, 0]];
// collider parts in the item's own frame: origin sits at the bottom centre of the model
export function colliders(k, big) { const s = itemSize(k), d = ITEMS[k], m = v => Math.max(v / 2, .025), g = (G_ITEM | (big ? G_SOLIDITEM : 0)) << 16 | (G_WORLD | G_ITEM); if (d.kind === 'cart') return CARTC.map(c => RAPIER.ColliderDesc.cuboid(c[0], c[1], c[2]).setTranslation(c[3], c[4], c[5]).setCollisionGroups(g).setFriction(.12)); const c = d.shape === 'cyl' ? RAPIER.ColliderDesc.cylinder(m(s[1]), m(s[0]) * .92) : d.shape === 'ball' ? RAPIER.ColliderDesc.ball(m(s[0])) : RAPIER.ColliderDesc.cuboid(m(s[0]), m(s[1]), m(s[2])); return [c.setTranslation(0, m(s[1]), 0).setCollisionGroups(g).setFriction(.85).setRestitution(k === 'duck' ? .75 : .08)]; }
export const isBig = k => ITEMS[k].kg >= 40 && ITEMS[k].kind !== 'cart';

export class Host {
  constructor(emit) { this.emit = emit; this.P = new Map(); this.run = { level: 1, money: 0, best: 1, carts: 0, stash: [] }; this.phase = 'none'; this.t = 0; }
  // ---- players ----
  addPlayer(pid, o) { const p = { pid, name: o.name, col: o.col, hat: o.hat, peer: o.peer, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, f: 0, hp: 100, alive: true, loaded: false, slots: [null, null, null], hand: 0, handK: 255, talk: 0, ups: { ...UP_BASE }, grab: null, cd: 0, darkT: 0, st: { broke: 0, got: 0, kills: 0, deaths: 0, heals: 0 }, seen: 0 }; this.P.set(pid, p); return p; }
  removePlayer(pid) { const p = this.P.get(pid); if (!p) return; this.release(p); if (this.world) for (const s of p.slots) if (s) this.spawn(s.k, p.x, p.y + .8, p.z, { uses: s.uses }); this.P.delete(pid); }
  pub(p) { return { pid: p.pid, name: p.name, col: p.col, hat: p.hat, peer: p.peer, ups: p.ups, slots: p.slots, st: p.st, alive: p.alive }; }
  state() { return { phase: this.phase, level: this.run.level, money: this.run.money, ext: this.ext?.map(e => ({ q: e.q, st: e.st, v: e.v })), pow: this.pow, players: [...this.P.values()].map(p => this.pub(p)) }; }
  sync() { this.emit('state', this.state()); }
  alive() { return [...this.P.values()].filter(p => p.alive && p.loaded); }
  maxHp(p) { return 100 + p.ups.hp * 20; }

  // ---- loading a map; the caller builds level + colliders from this and then calls begin() ----
  plan(phase) { this.phase = 'load'; const seed = Math.random() * 1e9 | 0; for (const p of this.P.values()) { p.loaded = false; this.release(p); } if (phase === 'garage') return this.map = { garage: 1, seed, level: this.run.level }; let th = THEME_IDS[(this.run.level - 1) % 3]; if (this.run.level > 3) th = THEME_IDS[Math.random() * 3 | 0]; if (this.force) th = this.force; return this.map = { seed, theme: th, level: this.run.level }; }
  begin(L, world) {
    this.L = L; this.world = world; this.grid = L.grid; this.E = new Map(); this.nextId = 1; this.M = []; this.mid = 1; this.noises = []; this.doors = L.doors.filter(d => d.leaf).map(d => ({ i: d.i, d, a: 0, v: 0, shut: true })); this.doors.forEach(d => this.doorSolid(d, true)); this.t = 0; this.acc = 0; this.pow = 1; this.gateT = 14; this.gate = 1; this.live = []; this.rng = new Rng(L.seed ^ 991); this.full = 0; this.leaveT = 0; this.overT = 0; this.dirT = 0; this.forceT = -99; this.ext = L.ext.map(e => ({ ...e, st: 0, v: 0, q: 0, t: 0 }));
    const T = L.rooms[L.truck]; this.truck = T; for (const p of this.P.values()) { p.alive = true; p.hp = this.maxHp(p); p.darkT = 0; p.grab = null; Object.assign(p, this.spot(p.pid)); }
    if (L.garage) this.fillShop(L); else { this.fillLoot(L); planMonsters(this, L); }
    for (let i = 0; i < 1 + this.run.carts; i++) if (!L.garage) this.spawn('cart', L.tx + (i ? (i % 2 ? 1.5 : -1.5) : 0), .05, 2.6 + (i > 2 ? 2 : 0), { ry: Math.PI });
    this.run.stash.forEach((s, i) => this.spawn(s.k, T.cx - .5 + i % 3 * .5, .7, T.z + 3.4 + (i / 3 | 0) * .4, { uses: s.uses })); this.run.stash = []; this.phase = L.garage ? 'garage' : 'level';
  }
  spot(pid) { const T = this.truck, i = (pid - 1) % 8; return { x: T.cx + (i % 2 ? .55 : -.55), y: .05, z: T.z + 1.6 + (i >> 1) * .85, yaw: Math.PI, pitch: 0 }; }
  ready(pid) { const p = this.P.get(pid); if (!p) return; p.loaded = true; const s = this.spot(pid); Object.assign(p, s); return { ents: [...this.E.values()].map(e => this.entPub(e)), mons: this.M.map(m => m.pub()), at: s, gate: this.gate, state: this.state() }; }
  entPub(e) { const p = e.body.translation(), q = e.body.rotation(); return { id: e.id, k: e.k, v: Math.round(e.v), mv: e.mv, p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w], price: e.price, uses: e.uses, owner: e.owner, foam: e.foam }; }

  spawn(k, x, y, z, o = {}) {
    const d = ITEMS[k], hang = !!o.hang, big = isBig(k), bd = (hang ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic()).setTranslation(x, y, z).setLinearDamping(.12).setAngularDamping(d.shape === 'cyl' ? 1.6 : .7); if (o.ry !== undefined) bd.setRotation({ x: 0, y: Math.sin(o.ry / 2), z: 0, w: Math.cos(o.ry / 2) }); if (d.kind === 'cart') bd.enabledRotations(false, true, false).setLinearDamping(3).setAngularDamping(4).setCanSleep(false);
    const body = this.world.createRigidBody(bd), cs = colliders(k, big), id = this.nextId++; const cols = cs.map(c => this.world.createCollider(c.setMass(d.kg / cs.length), body));
    const e = { id, k, d, body, cols, v: o.v ?? 0, mv: o.v ?? 0, uses: o.uses ?? d.uses, price: o.price, owner: o.owner, born: this.t, g: [], hang, foam: 0, calm: o.calm ?? 2.5, r: Math.max(...itemSize(k)) / 2 }; this.E.set(id, e); if (o.vel) body.setLinvel({ x: o.vel[0], y: o.vel[1], z: o.vel[2] }, true); if (o.fuse) { e.fuse = o.fuse; e.by = o.by; }
    if (this.phase === 'level' || this.phase === 'garage') this.emit('ent', this.entPub(e)); return e;
  }
  remove(e, why, o = {}) { if (!this.E.delete(e.id)) return; for (const p of this.P.values()) if (p.grab?.id === e.id) p.grab = null; for (const m of this.M) if (m.loot === e) m.loot = null; const p = e.body.translation(); this.world.removeRigidBody(e.body); this.emit('gone', { id: e.id, why, p: [p.x, p.y, p.z], ...o }); }

  fillLoot(L) {
    const n = Math.max(1, this.P.size), lv = L.level, key = L.theme[0], rng = this.rng, spots = rng.shuffle(L.spots.filter(s => !L.rooms[s.room].start)), goal = (58000 + 13000 * (lv - 1)) * (1 + (n - 1) * .22), pool = VALUABLES.filter(i => i.t.includes(key)); let sum = 0; const used = {};
    for (const s of spots) {
      if (sum > goal) break; if (s.t !== 'floor' && rng.chance(.3)) continue; const fit = pool.filter(i => { const z = itemSize(i.id), wall = i.id === 'paint1' || i.id === 'paint2' || i.id === 'mirror'; if (s.t === 'wall') return wall; if (wall && s.t !== 'floor') return false; const w = Math.max(z[0], z[2]); return z[1] < s.mh && (s.t === 'floor' ? w < s.w * 1.1 : z[0] < s.w * 1.02 && z[2] < s.d * 1.05) && (s.t === 'floor' ? i.kg > 8 : i.kg < 34) && !(lv < 2 && i.kg > 50) && (used[i.id] || 0) < 3; }); if (!fit.length) continue;
      const d = rng.weighted(fit, i => i.w * (s.t === 'floor' && i.kg > 25 ? 1.8 : 1) / (1 + (used[i.id] || 0))), v = Math.round(rng.range(...d.v) / 50) * 50, z = itemSize(d.id); used[d.id] = (used[d.id] || 0) + 1; sum += v;
      this.spawn(d.id, s.x + (s.t === 'wall' ? Math.sin(s.ry) * (z[2] / 2 + .01) : 0), s.t === 'wall' ? s.y - z[1] / 2 : s.y + .01, s.z + (s.t === 'wall' ? Math.cos(s.ry) * (z[2] / 2 + .01) : 0), { v, ry: s.ry, hang: s.t === 'wall' });
    }
    this.total = sum; const q = sum * Math.min(.42 + lv * .025, .62); this.ext.forEach(e => e.q = Math.round(q / this.ext.length / 100) * 100); this.mimicSpots = spots.filter(s => s.t === 'floor' || s.t === 'top' && s.mh > 1).slice(-6);
  }
  fillShop(L) {
    const rng = this.rng, tools = rng.shuffle([...SHOP_TOOLS]), ups = rng.shuffle([...SHOP_UPS]), inf = 1 + (this.run.level - 1) * .07, pr = k => Math.round(ITEMS[k].price * inf * rng.range(.88, 1.12) / 100) * 100;
    if (!tools.slice(0, L.shop.length).some(k => k.startsWith('med'))) tools.unshift('med1'); L.shop.forEach((s, i) => { const k = tools[i % tools.length], z = itemSize(k); if (z[1] > .7) this.spawn(k, s.x, s.y + .1, s.z, { price: pr(k), ry: s.ry }).body.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, true); else this.spawn(k, s.x, s.y, s.z, { price: pr(k), ry: s.ry }); }); L.ups.forEach((s, i) => { const k = ups[i % ups.length]; this.spawn(k, s.x, s.y, s.z, { price: pr(k), ry: s.ry }); });
  }

  // ---- input ----
  input(pid, i) {
    const p = this.P.get(pid); if (!p || !p.loaded) return; p.seen = this.t; p.talk = i.talk; p.hand = i.hand; p.handK = i.hand < 3 && p.slots[i.hand] ? ITEM_IDS.indexOf(p.slots[i.hand].k) : 255; if (!p.alive) return;
    p.vx = (i.x - p.x) * 30; p.vz = (i.z - p.z) * 30; p.x = i.x; p.y = i.y; p.z = i.z; p.yaw = i.yaw; p.pitch = i.pitch; p.f = i.f & ~(F_ALIVE | F_DARK) | F_ALIVE | (p.darkT > 0 ? F_DARK : 0);
    if (i.grab) { const e = this.E.get(i.grab); if (!e || e.price) { p.grab = null; return; } if (p.grab?.id !== i.grab) { if (p.noGrab > this.t) return; this.release(p); const q = e.body.translation(); if (Math.hypot(q.x - p.x, q.y - p.y - 1, q.z - p.z) > 5 + p.ups.rng) return; p.grab = { id: i.grab, e }; e.g.push(p); e.last = p; for (const m of this.M) if (m.loot === e) m.dropLoot(); if (e.hang) { e.hang = false; e.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); } } p.grab.l = i.l; p.grab.dist = i.dist; p.grab.q = i.q; } else if (p.grab) this.release(p);
  }
  release(p) { if (!p.grab) return; const e = p.grab.e; e.g = e.g.filter(q => q !== p); p.grab = null; }
  eye(p) { return [p.x, p.y + (p.f & P_CROUCH_F ? EYE_CROUCH : EYE), p.z]; }
  dir(p) { const c = Math.cos(p.pitch); return [-Math.sin(p.yaw) * c, Math.sin(p.pitch), -Math.cos(p.yaw) * c]; }

  // ---- actions sent reliably ----
  act(pid, m) {
    const p = this.P.get(pid); if (!p) return; if (m.a === 'chat') { this.emit('chat', { pid, s: String(m.s).slice(0, 140) }); if (p.alive) this.noise(p.x, p.z, 7); return; } if (m.a === 'look') { p.name = String(m.name).slice(0, 14) || p.name; p.col = m.col; p.hat = m.hat; this.sync(); return; }
    if (!p.alive || !p.loaded || !this.world) return; const near = (x, z, r = 3.4) => Math.hypot(p.x - x, p.z - z) < r;
    if (m.a === 'door') { const d = this.doors.find(d => d.i === m.i); if (d && near(d.d.x, d.d.z)) { const side = d.d.axis === 'x' ? Math.sign(p.z - d.d.z) : -Math.sign(p.x - d.d.x); if (Math.abs(d.a) > .3) { d.goal = 0; } else d.goal = 1.75 * (side || 1); d.v = 0; this.noise(d.d.x, d.d.z, 5); this.emit('snd', { n: d.goal ? 'door_open' : 'door_close', p: [d.d.x, 1, d.d.z], g: .8 }); } }
    else if (m.a === 'take') { const e = this.E.get(m.id); if (!e) return; const q = e.body.translation(); if (!near(q.x, q.z, 4.5)) return; this.take(p, e); }
    else if (m.a === 'drop') { const s = p.slots[m.i]; if (!s) return; p.slots[m.i] = null; const d = this.dir(p), y = this.eye(p); this.spawn(s.k, y[0] + d[0] * .6, y[1] - .2, y[2] + d[2] * .6, { uses: s.uses, vel: [d[0] * 3, 1 + d[1] * 3, d[2] * 3] }); this.sync(); }
    else if (m.a === 'use') this.use(p, m);
    else if (m.a === 'ext') this.press(p, this.ext[m.i], near); else if (m.a === 'lever') this.lever(p, near); else if (m.a === 'poke') this.M.find(q => q.id === m.id)?.poke?.(p);
  }
  take(p, e) {
    const k = e.d.kind; if (e.price) { if (this.run.money < e.price) { this.emit('say', { pid: p.pid, k: 'poor' }); return; } this.run.money -= e.price; e.price = 0; this.emit('bought', { pid: p.pid, k: e.k, p: e.body.translation() }); if (k === 'buy') { this.run.carts++; this.remove(e, 'take'); this.sync(); return; } }
    if (k === 'up') { p.ups[e.d.up]++; if (e.d.up === 'hp') p.hp += 20; this.remove(e, 'up', { pid: p.pid }); this.sync(); return; }
    if (k === 'tool') { const i = !p.slots[p.hand] && p.hand < 3 ? p.hand : p.slots.findIndex(s => !s); if (i < 0) { this.emit('say', { pid: p.pid, k: 'full' }); this.sync(); return; } p.slots[i] = { k: e.k, uses: e.uses }; this.remove(e, 'take', { pid: p.pid, slot: i }); } this.sync();
  }
  use(p, m) {
    const s = p.slots[p.hand]; if (!s || p.cd > this.t) return; const d = ITEMS[s.k], o = this.eye(p), v = this.dir(p); p.cd = this.t + (d.cd || .5); const spend = () => { if (--s.uses <= 0) { p.slots[p.hand] = null; if (d.use === 'melee' || d.use === 'gun') this.emit('say', { pid: p.pid, k: d.use === 'gun' ? 'empty' : 'worn' }); } this.sync(); };
    if (d.use === 'melee') {
      let hit = false; this.emit('swing', { pid: p.pid, k: s.k }); this.later(.16, () => {
        for (const q of this.M) { if (q.gone) continue; const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz), dy = q.y + q.d.h * .5 - o[1]; if (l < d.reach + q.d.r && Math.abs(dy) < 1.7 && (l < .7 || (dx * v[0] + dz * v[2]) / l / Math.hypot(v[0], v[2]) > .5)) { q.hurt(d.dmg * (1 + p.ups.str * .1), p, dx / (l || 1), dz / (l || 1), s.k === 'sledge' ? 1.4 : .5); hit = true; } }
        for (const e of this.E.values()) { const c = e.body.translation(), dx = c.x - o[0], dy = c.y - o[1], dz = c.z - o[2], l = Math.hypot(dx, dy, dz); if (l < d.reach && (dx * v[0] + dy * v[1] + dz * v[2]) / l > .86) { if (e.hang) continue; e.body.applyImpulse({ x: v[0] * e.d.kg * 3.5, y: e.d.kg * 1.5, z: v[2] * e.d.kg * 3.5 }, true); if (e.d.kind === 'val') this.harm(e, .16 + e.d.f * .3, p); hit = true; } }
        for (const q of this.alive()) if (q !== p) { const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); if (l < d.reach && (dx * v[0] + dz * v[2]) / l > .7) { this.hurt(q, 6, 'friend', dx / l * 5, dz / l * 5); hit = true; } }
        if (!hit) { const r = this.ray(o, v, d.reach); if (r) { hit = true; this.emit('spark', { p: r }); } } if (hit) { this.noise(p.x, p.z, 9); spend(); }
      });
    } else if (d.use === 'gun') {
      let best = 40, tgt = null; const wall = this.rayT(o, v, 40); if (wall) best = wall; for (const q of this.M) { if (q.gone) continue; const t = capsule(o, v, q.x, q.y, q.z, q.d.r + .08, q.d.h); if (t !== null && t < best) { best = t; tgt = q; } } for (const q of this.alive()) if (q !== p) { const t = capsule(o, v, q.x, q.y, q.z, .3, 1.5); if (t !== null && t < best) { best = t; tgt = q; } }
      this.emit('shot', { pid: p.pid, a: o, b: [o[0] + v[0] * best, o[1] + v[1] * best, o[2] + v[2] * best], hit: !!tgt }); if (tgt?.pid) this.hurt(tgt, 20, 'friend', v[0] * 4, v[2] * 4); else tgt?.hurt(d.dmg, p, v[0], v[2], .35); this.noise(p.x, p.z, 24); spend();
    } else if (d.use === 'throw') { const k = s.k; this.spawn(k, o[0] + v[0] * .5, o[1] + v[1] * .5, o[2] + v[2] * .5, { vel: [v[0] * 11, v[1] * 11 + 2, v[2] * 11], fuse: 2.6, by: p }); this.emit('snd', { n: 'swoosh2', p: o, g: .7 }); spend(); }
    else if (d.use === 'heal') { let t = p; for (const q of this.alive()) if (q !== p) { const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); if (l < 2.6 && (dx * v[0] + dz * v[2]) / l > .8) t = q; } if (t.hp >= this.maxHp(t)) { this.emit('say', { pid: p.pid, k: 'healthy' }); return; } t.hp = Math.min(this.maxHp(t), t.hp + d.heal); p.st.heals++; this.emit('heal', { pid: t.pid, by: p.pid }); spend(); }
    else if (d.use === 'foam') { let b = null, bl = 4; for (const e of this.E.values()) { if (e.d.kind !== 'val') continue; const c = e.body.translation(), dx = c.x - o[0], dy = c.y + .15 - o[1], dz = c.z - o[2], l = Math.hypot(dx, dy, dz); if (l < bl && (dx * v[0] + dy * v[1] + dz * v[2]) / l > .9) { bl = l; b = e; } } if (b) { b.foam = 4; this.emit('foam', { id: b.id, n: 4 }); spend(); } }
  }
  press(p, e, near) {
    if (!e || !near(e.x + 1.6, e.z, 3)) return; const say = k => this.emit('say', { pid: p.pid, k });
    if (e.st === 0) { if (this.ext.some(q => q.st === 1 || q.st === 2)) return say('oneext'); e.st = 1; this.emit('ext', { i: e.i, st: 1 }); this.noise(e.x, e.z, 14); this.sync(); }
    else if (e.st === 1) { if (e.v < e.q) return say('quota'); e.st = 2; e.t = 4; this.emit('ext', { i: e.i, st: 2 }); this.sync(); }
  }
  lever(p, near) {
    const T = this.truck; if (!near(T.x + T.w - .3, T.z + T.d - 1.3, 2.4)) return; if (this.leaveT) return; const out = this.alive().filter(q => !this.inTruck(q)); this.emit('snd', { n: 'lever', p: [T.x + T.w, 1.3, T.z + T.d - 1.3], g: 1 });
    if (this.phase === 'level' && this.ext.some(e => e.st !== 3)) return this.emit('say', { pid: p.pid, k: 'notdone' });
    if (out.length && !(this.phase === 'garage' && p.pid === 1 && this.t - (this.forceT || -99) < 6)) { this.forceT = this.t; return this.emit('say', { k: this.phase === 'garage' && p.pid === 1 ? 'missinghost' : 'missing', n: out.map(q => q.name).join(', ') }); }
    this.leaveT = 3.2; this.gate = 1; this.emit('gate', { v: 1 }); this.emit('leave', {});
  }
  inTruck(q) { const T = this.truck; return q.x > T.x - .3 && q.x < T.x + T.w + .3 && q.z > T.z - .3 && q.z < T.z + T.d + .15; }

  // ---- helpers ----
  later(s, f) { this.live.push({ t: this.t + s, f }); }
  noise(x, z, r, p) { this.noises.push({ x, z, r, t: this.t, p }); if (this.noises.length > 40) this.noises.shift(); }
  rayT(o, d, len) { const h = this.world.castRay(new RAPIER.Ray({ x: o[0], y: o[1], z: o[2] }, { x: d[0], y: d[1], z: d[2] }), len, true, undefined, 0xffff0000 | G_WORLD); return h ? h.timeOfImpact ?? h.toi : null; }
  ray(o, d, len) { const t = this.rayT(o, d, len); return t === null ? null : [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]; }
  hurt(p, dmg, by, kx = 0, kz = 0) { if (!p.alive || this.phase !== 'level' && by !== 'friend') return; if (this.phase !== 'level') dmg = 0; if (this.god) dmg = 0; p.hp -= dmg; this.emit('hurt', { pid: p.pid, d: Math.round(dmg), by, k: [kx, kz], hp: p.hp }); if (p.hp <= 0) this.die(p, by); else if (Math.hypot(kx, kz) > 4) { this.release(p); p.noGrab = this.t + .6; } }
  die(p, by) { p.alive = false; p.hp = 0; p.f &= ~F_ALIVE; p.st.deaths++; this.release(p); p.slots.forEach((s, i) => { if (s) this.spawn(s.k, p.x + (i - 1) * .2, p.y + .9, p.z, { uses: s.uses }); }); p.slots = [null, null, null]; this.spawn('head', p.x, p.y + 1.1, p.z, { owner: p.pid, vel: [(Math.random() - .5) * 3, 3, (Math.random() - .5) * 3] }); this.emit('died', { pid: p.pid, by }); this.sync(); }
  revive(p, x, z, hp = 40) { p.alive = true; p.hp = hp; p.x = x; p.z = z; p.y = .1; p.f |= F_ALIVE; this.emit('revive', { pid: p.pid, at: { x, y: .1, z } }); this.sync(); }
  harm(e, frac, p) { // damage to loot
    if (e.d.kind !== 'val' || e.dead) return; if (e.foam > 0) { e.foam--; this.emit('foam', { id: e.id, n: e.foam }); return; } if (e.inCart) frac *= .3; const loss = Math.min(e.v, Math.round(e.mv * frac / 10) * 10); if (loss < 10) return; e.v -= loss; const w = p || e.g[0]; if (w) w.st.broke += loss; const c = e.body.translation();
    if (e.v < e.mv * .1) { e.dead = true; this.later(0, () => { this.remove(e, 'broke', { k: e.k, loss }); this.noise(c.x, c.z, 13); if (e.d.quirk === 'boom') this.blast(c.x, c.y, c.z, 4.2, 70, w); }); } else this.emit('dmg', { id: e.id, v: e.v, loss });
  }
  blast(x, y, z, R, dmg, by, stun) {
    this.emit(stun ? 'zap' : 'blast', { p: [x, y, z], R }); this.noise(x, z, 30); for (const m of this.M) { if (m.gone) continue; const d = Math.hypot(m.x - x, m.z - z); if (d < R + m.d.r && this.grid.los(x, z, m.x, m.z)) m.hurt(stun ? 5 : dmg * (1.6 - d / R), by, (m.x - x) / (d || 1), (m.z - z) / (d || 1), stun ? 6 : 1.2); }
    for (const q of this.alive()) { const d = Math.hypot(q.x - x, q.z - z); if (d < R && this.grid.los(x, z, q.x, q.z)) { const k = 1 - d / R; this.hurt(q, stun ? 4 : dmg * k * .9, 'blast', (q.x - x) / (d || 1) * 9 * k, (q.z - z) / (d || 1) * 9 * k); if (stun) this.emit('blind', { pid: q.pid, k }); } }
    for (const e of [...this.E.values()]) { const c = e.body.translation(), dx = c.x - x, dy = c.y - y + .4, dz = c.z - z, d = Math.hypot(dx, dy, dz) || .1; if (d > R || e.hang) continue; const k = (1 - d / R) * e.d.kg * (stun ? 3 : 8); e.body.applyImpulse({ x: dx / d * k, y: dy / d * k + k * .5, z: dz / d * k }, true); if (!stun) this.harm(e, (1 - d / R) * .8, by); }
  }
  doorSolid(d, shut) { d.shut = shut; const D = d.d, g = this.grid, w = D.w / 2; D.axis === 'x' ? g.rectSolid(D.x - w, D.z - .1, D.x + w, D.z + .1, shut ? 1 : 2) : g.rectSolid(D.x - .1, D.z - w, D.x + .1, D.z + w, shut ? 1 : 2); }

  // ---- main loop ----
  update(dt) { if (!this.world || this.phase === 'load') return; this.acc = Math.min(this.acc + dt, .12); while (this.acc >= STEP) { this.acc -= STEP; this.step(); if (this.phase === 'load') return; } }
  step() {
    const h = STEP; this.t += h; const n = this.n = (this.n || 0) + 1; for (let i = this.live.length - 1; i >= 0; i--) if (this.live[i].t <= this.t) this.live.splice(i, 1)[0].f(); if (this.phase !== 'level' && this.phase !== 'garage') return;
    this.grabs(h); const pre = []; for (const e of this.E.values()) if (!e.hang && !e.body.isSleeping()) pre.push([e, e.body.linvel()]); this.world.timestep = h; this.world.step(); for (const [e, a] of pre) if (this.E.has(e.id)) this.impact(e, a, h);
    this.doorsStep(h); if (this.phase === 'level') for (const m of this.M) m.step(h); this.M = this.M.filter(m => !m.remove);
    for (const e of [...this.E.values()]) { if (e.fuse && (e.fuse -= h) <= 0) { const c = e.body.translation(); this.remove(e, 'boom'); this.blast(c.x, c.y, c.z, e.k === 'stun' ? 6 : 4.6, 120, e.by, e.k === 'stun'); } else if (e.body.translation().y < -3) e.body.setTranslation({ x: this.L.tx, y: 1, z: 2 }, true); }
    if (n % 6 === 0) this.slow(.1);
  }
  grabs(h) {
    for (const p of this.P.values()) {
      const g = p.grab; if (!g) continue; const e = g.e, b = e.body, m = e.d.kg, o = this.eye(p), d = this.dir(p), c = b.translation(), q = b.rotation(), v = b.linvel(); b.wakeUp();
      if (e.k === 'cart') { const T = [p.x - Math.sin(p.yaw) * 1.6, p.z - Math.cos(p.yaw) * 1.6], ex = T[0] - c.x, ez = T[1] - c.z, l = Math.hypot(ex, ez); if (l > 3.2) { this.drop(p); continue; } const s = Math.min(l * 9, 5.6) / (l || 1), y = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x)); b.setLinvel({ x: lerp(v.x, ex * s, .3), y: v.y, z: lerp(v.z, ez * s, .3) }, true); const a = b.angvel().y; b.setAngvel({ x: 0, y: lerp(a, clamp(angDiff(y, p.yaw) * 7, -4, 4), .3), z: 0 }, true); continue; }
      const a = rot(q, g.l), T = [o[0] + d[0] * g.dist, o[1] + d[1] * g.dist, o[2] + d[2] * g.dist], ex = T[0] - c.x - a[0], ey = T[1] - c.y - a[1], ez = T[2] - c.z - a[2], l = Math.hypot(ex, ey, ez); if (l > 2.6 + p.ups.rng * .3) { this.drop(p); continue; }
      const k = Math.min(12, 8.5 / (l || 1)), F = 235 * (1 + p.ups.str * .42), share = 1 / e.g.length; let fx = m * (ex * k - v.x) * 17 * share, fy = m * ((ey * k - v.y) * 17 + 9.81) * share, fz = m * (ez * k - v.z) * 17 * share; const f = Math.hypot(fx, fy, fz), s = f > F ? F / f : 1; b.applyImpulse({ x: fx * s * h, y: fy * s * h, z: fz * s * h }, true);
      const w = b.angvel(); if (e.g[0] === p && g.q) { let r = qmul(g.q, { x: -q.x, y: -q.y, z: -q.z, w: q.w }); if (r.w < 0) r = { x: -r.x, y: -r.y, z: -r.z, w: -r.w }; const an = 2 * Math.acos(clamp(r.w, -1, 1)), sn = Math.sqrt(1 - r.w * r.w) || 1, u = clamp(F / (m * 10), .02, 1), gk = u * u * .3, sp = an > .02 ? Math.min(an * 9, 9) / sn : 0; b.setAngvel({ x: lerp(w.x, r.x * sp, gk), y: lerp(w.y, r.y * sp, gk), z: lerp(w.z, r.z * sp, gk) }, true); }
    }
  }
  drop(p) { this.release(p); this.emit('letgo', { pid: p.pid }); p.noGrab = this.t + .25; }
  impact(e, a, h) {
    const v = e.body.linvel(), dv = Math.hypot(v.x - a.x, v.y - a.y + 9.81 * h, v.z - a.z); if (dv > .9 && this.t - (e.hitT || 0) > .09 && this.t - e.born > .8) {
      e.hitT = this.t; const c = e.body.translation(); this.emit('hit', { id: e.id, i: Math.min(1, dv / 7), p: [c.x, c.y, c.z] }, true); if (dv > 1.6 && e.k !== 'cart') this.noise(c.x, c.z, Math.min(16, 2.5 + dv * 1.7));
      const thr = 2.3 + (1 - e.d.f) * 2.4 + (e.g.length ? .5 : 0); if (dv > thr && this.t - e.born > e.calm) this.harm(e, Math.min(.6, (dv - thr) * (.03 + e.d.f * .13)));
    }
    const sp = Math.hypot(a.x, a.y, a.z); if (sp > 5 && e.d.kg > 1.5 && this.t - (e.monT || 0) > .5 && e.k !== 'cart') { const c = e.body.translation(); for (const m of this.M) if (!m.gone && Math.hypot(m.x - c.x, m.z - c.z) < m.d.r + e.r + .1 && c.y > m.y - .2 && c.y < m.y + m.d.h) { e.monT = this.t; m.hurt(Math.min(110, e.d.kg * sp * .55), e.g[0], a.x / sp, a.z / sp, .8); } }
    if (e.inCart) { const c = e.inCart.body.linvel(), f = .2; e.body.setLinvel({ x: v.x + (c.x - v.x) * f, y: v.y, z: v.z + (c.z - v.z) * f }, true); }
  }
  doorsStep(h) {
    const who = [...this.alive().map(p => [p.x, p.z]), ...this.M.filter(m => !m.gone && m.k !== 'gelin' && !(m.y > 1.5)).map(m => [m.x, m.z, 1])]; for (const p of this.P.values()) if (p.grab) { const c = p.grab.e.body.translation(); who.push([c.x, c.z]); }
    for (const d of this.doors) {
      const D = d.d, X = D.axis === 'x', w = D.w; if (d.goal !== undefined) { d.a += clamp(d.goal - d.a, -4.5 * h, 4.5 * h); if (Math.abs(d.goal - d.a) < .01) d.goal = undefined; }
      for (const [x, z, mon] of who) { const u = X ? x - D.x : z - D.z, n = X ? z - D.z : -(x - D.x); if (Math.abs(u) > w / 2 + .25 || Math.abs(n) > w) continue; const c = u + w / 2, r = Math.hypot(c, n); if (r > w + .25) continue; const t = Math.atan2(-n, c), g = angDiff(t, d.a), lim = Math.min(1.2, .42 / Math.max(r, .35)); if (Math.abs(g) < lim) { const s = d.side && Math.abs(n) < .3 ? d.side : (Math.abs(n) > .06 ? Math.sign(n) : 1); d.side = s; const goal = clamp(t + s * lim, -1.9, 1.9); d.v = clamp((goal - d.a) * 14, -7, 7); d.goal = undefined; if (d.shut && this.t - (d.sT || 0) > 1) { d.sT = this.t; this.emit('snd', { n: mon ? 'creak3' : 'door_open', p: [D.x, 1, D.z], g: mon ? .9 : .5 }, true); } } }
      if (d.v) { d.a = clamp(d.a + d.v * h, -1.9, 1.9); d.v *= Math.exp(-5 * h); if (Math.abs(d.v) < .02) d.v = 0; } if (!who.some(q => Math.hypot(q[0] - D.x, q[1] - D.z) < 1.6)) d.side = 0; const shut = Math.abs(d.a) < .22; if (shut !== d.shut) this.doorSolid(d, shut); if (d.a !== d.la) { d.la = d.a; d.dirty = 3; }
    }
  }
  slow(dt) {
    const ents = [...this.E.values()], carts = ents.filter(e => e.k === 'cart');
    for (const e of ents) { if (e.k === 'cart') continue; e.inCart = null; if (e.g.length) continue; const c = e.body.translation(); for (const k of carts) { const q = k.body.translation(), r = k.body.rotation(), l = rot({ x: -r.x, y: -r.y, z: -r.z, w: r.w }, [c.x - q.x, c.y - q.y, c.z - q.z]); if (Math.abs(l[0]) < .5 && Math.abs(l[2]) < .76 && l[1] > .1 && l[1] < 1.3) e.inCart = k; } }
    for (const k of carts) { const v = ents.reduce((s, e) => s + (e.inCart === k ? e.v : 0), 0); if (v !== k.v) { k.v = v; this.emit('val', { id: k.id, v }); } }
    const live = this.alive(); for (const p of live) { p.darkT = Math.max(0, p.darkT - dt); if (p.f & F_MOVE && !(p.f & F_AIR)) { if (p.f & F_SPRINT) this.noise(p.x, p.z, 10, p); else if (!(p.f & P_CROUCH_F)) this.noise(p.x, p.z, 4.2, p); } if (p.talk > .06) this.noise(p.x, p.z, 5 + Math.min(1, p.talk * 3) * 12, p); if (p.handK < 255 && ITEM_IDS[p.handK] === 'tracker') { p.trk = (p.trk || 0) + dt; if (p.trk > 2) { p.trk = 0; const s = p.slots[p.hand]; if (s && --s.uses <= 0) p.slots[p.hand] = null; this.sync(); } } }
    for (const e of ents) if (e.g.length && e.d.quirk && (e.qt = (e.qt || 0) + dt) > (e.d.quirk === 'duck' ? 2.6 : 3.4)) { e.qt = 0; if (e.d.quirk === 'boom') continue; const c = e.body.translation(); this.emit('quirk', { id: e.id, k: e.d.quirk }); this.noise(c.x, c.z, e.d.quirk === 'duck' ? 13 : 9); }
    if (this.gate && this.phase === 'garage' && !this.leaveT && this.t > .6) { this.gate = 0; this.emit('gate', { v: 0 }); }
    if (this.phase === 'garage') { if (this.leaveT && (this.leaveT -= dt) <= 0) this.go('level'); return; }
    if (this.gate && !this.leaveT) { this.gateT -= dt; if ([...this.P.values()].every(p => p.loaded)) this.gateT = Math.min(this.gateT, 3); if (this.gateT <= 0) { this.gate = 0; this.emit('gate', { v: 0 }); } }
    for (const x of this.ext) {
      if (x.st !== 1 && x.st !== 2) continue; const inZ = e => { const c = e.body.translation(); return Math.abs(c.x - x.x) < 1.42 && Math.abs(c.z - x.z) < 1.42 && c.y < 2.2; }, z = ents.filter(e => e.d.kind === 'val' && inZ(e)), v = z.reduce((s, e) => s + e.v, 0); if (v !== x.v) { x.v = v; this.emit('extv', { i: x.i, v }); }
      if (x.st === 2) { const b = Math.ceil(x.t); x.t -= dt; if (x.t > 0 && Math.ceil(x.t) !== b) this.emit('snd', { n: 'beep', p: [x.x, 1.5, x.z], g: 1.4 }); if (x.t <= 0) { x.st = 3; for (const e of z) { if (e.last) e.last.st.got += e.v; this.remove(e, 'sold'); } this.run.money += v; this.emit('ext', { i: x.i, st: 3, v }); for (const e of ents) if (e.k === 'head' && inZ(e)) { const p = this.P.get(e.owner); this.remove(e, 'take'); if (p) this.revive(p, x.x + 1.9, x.z); } for (const p of live) if (Math.abs(p.x - x.x) < 1.25 && Math.abs(p.z - x.z) < 1.25) this.hurt(p, 999, 'press'); this.noise(x.x, x.z, 26); if (this.ext.every(e => e.st === 3)) { this.pow = .16; this.emit('power', { v: .16 }); for (const m of this.M) m.rage = true; } this.sync(); } }
    }
    for (const e of ents) if (e.k === 'head' && this.E.has(e.id)) { const c = e.body.translation(), T = this.truck; if (Math.abs(c.x - T.x - .6) < .55 && Math.abs(c.z - (T.z + T.d - 1.1)) < .55 && c.y > .3) { const p = this.P.get(e.owner); this.remove(e, 'take'); if (p) this.revive(p, T.cx, T.cz); } }
    this.dirT = (this.dirT || 0) + dt; if (this.dirT > 200 && this.M.length < 11) { this.dirT = 0; planMonsters(this, this.L, 1); }
    if (this.leaveT) { if ((this.leaveT -= dt) <= 0) this.finish(); return; }
    if (this.P.size && [...this.P.values()].some(p => p.loaded) && !live.length && !this.overT) { this.overT = 7; this.emit('over', { level: this.run.level, players: [...this.P.values()].map(p => this.pub(p)) }); } if (this.overT && (this.overT -= dt) <= 0) { this.overT = 0; this.run = { level: 1, money: 0, best: Math.max(this.run.best, this.run.level), carts: 0, stash: [] }; for (const p of this.P.values()) { p.ups = { ...UP_BASE }; p.slots = [null, null, null]; p.st = { broke: 0, got: 0, kills: 0, deaths: 0, heals: 0 }; } this.go('garage'); }
  }
  finish() { for (const e of this.E.values()) if (e.d.kind === 'tool' && !e.fuse) { const c = e.body.translation(); if (this.inTruck(c)) this.run.stash.push({ k: e.k, uses: e.uses }); } this.run.level++; this.go('garage'); }
  go(ph) { this.leaveT = 0; if (ph === 'level') for (const e of this.E.values()) if (e.d.kind === 'tool' && !e.price) this.run.stash.push({ k: e.k, uses: e.uses }); this.onTravel(ph); }

  snapshot() {
    const es = []; const ids = [...this.E.values()]; for (const e of ids) if (!e.hang && (!e.body.isSleeping() || e.sleepN > 0)) { e.sleepN = e.body.isSleeping() ? (e.sleepN || 0) - 1 : 4; es.push(e); } for (let i = 0; i < 5 && ids.length; i++) { const e = ids[this.full++ % ids.length]; if (!es.includes(e)) es.push(e); }
    const ds = this.doors.filter((d, i) => (d.dirty > 0 && d.dirty--) || (this.full + i) % 40 === 0); return packSnap(this.t * 1000 | 0, [...this.P.values()].filter(p => p.loaded), this.M.filter(m => !m.hidden), es, ds);
  }
}
// ray against an upright capsule, returns distance or null
function capsule(o, d, x, y, z, r, h) { let best = null; for (let i = 0; i < 6; i++) { const cy = y + r + (h - 2 * r) * i / 5, ox = o[0] - x, oy = o[1] - cy, oz = o[2] - z, b = ox * d[0] + oy * d[1] + oz * d[2], c = ox * ox + oy * oy + oz * oz - r * r * 1.15, q = b * b - c; if (q > 0) { const t = -b - Math.sqrt(q); if (t > 0 && (best === null || t < best)) best = t; } } return best; }
