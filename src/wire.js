// Compact binary packets for everything that is sent many times per second.
export const P_CROUCH_F = 1, F_SPRINT = 2, F_AIR = 4, F_TORCH = 8, F_ALIVE = 16, F_MOVE = 32, F_DARK = 64;
const Q = 200;
export class W { constructor(n = 8192) { this.b = new ArrayBuffer(n); this.v = new DataView(this.b); this.o = 0; } u8(x) { this.v.setUint8(this.o++, x); } u16(x) { this.v.setUint16(this.o, x, true); this.o += 2; } u32(x) { this.v.setUint32(this.o, x, true); this.o += 4; } i16(x) { this.v.setInt16(this.o, Math.max(-32768, Math.min(32767, Math.round(x))), true); this.o += 2; } pos(x) { this.i16(x * Q); } ang(a) { this.i16((a % 6.283185307) * 5000); } q(q) { this.i16(q.x * 32767); this.i16(q.y * 32767); this.i16(q.z * 32767); this.i16(q.w * 32767); } done() { return this.b.slice(0, this.o); } }
export class Rd { constructor(b) { this.v = new DataView(b); this.o = 0; } u8() { return this.v.getUint8(this.o++); } u16() { const r = this.v.getUint16(this.o, true); this.o += 2; return r; } u32() { const r = this.v.getUint32(this.o, true); this.o += 4; return r; } i16() { const r = this.v.getInt16(this.o, true); this.o += 2; return r; } pos() { return this.i16() / Q; } ang() { return this.i16() / 5000; } q() { return { x: this.i16() / 32767, y: this.i16() / 32767, z: this.i16() / 32767, w: this.i16() / 32767 }; } }

export function packInput(i) { const w = new W(64); w.u8(2); w.pos(i.x); w.pos(i.y); w.pos(i.z); w.ang(i.yaw); w.ang(i.pitch); w.u8(i.f); w.u8(Math.min(255, i.talk * 255)); w.u8(i.hand); w.u16(i.grab); if (i.grab) { for (const v of i.l) w.i16(v * 2000); w.u8(i.dist * 50); w.q(i.q); } return w.done(); }
export function readInput(b) { const r = new Rd(b); r.u8(); const i = { x: r.pos(), y: r.pos(), z: r.pos(), yaw: r.ang(), pitch: r.ang(), f: r.u8(), talk: r.u8() / 255, hand: r.u8(), grab: r.u16() }; if (i.grab) { i.l = [r.i16() / 2000, r.i16() / 2000, r.i16() / 2000]; i.dist = r.u8() / 50; i.q = r.q(); } return i; }

export function packSnap(t, ps, ms, es, doors) {
  const w = new W(16 + ps.length * 32 + ms.length * 16 + es.length * 16 + doors.length * 2 + 8); w.u8(1); w.u32(t); w.u8(ps.length);
  for (const p of ps) { w.u8(p.pid); w.pos(p.x); w.pos(p.y); w.pos(p.z); w.ang(p.yaw); w.ang(p.pitch); w.u8(p.f); w.u8(Math.max(0, Math.min(255, Math.ceil(p.hp)))); w.u8(Math.min(255, p.talk * 255)); w.u8(p.handK); w.u16(p.grab ? p.grab.id : 0); if (p.grab) for (const v of p.grab.l) w.i16(v * 2000); }
  w.u8(ms.length); for (const m of ms) { w.u8(m.id); w.pos(m.x); w.pos(m.y); w.pos(m.z); w.ang(m.yaw); w.u8(m.st); w.u8(m.ex & 255); }
  w.u8(doors.length); for (const d of doors) { w.u8(d.i); w.u8(Math.round((d.a + 2) * 60)); }
  w.u16(es.length); for (const e of es) { const p = e.body.translation(); w.u16(e.id); w.pos(p.x); w.pos(p.y); w.pos(p.z); w.q(e.body.rotation()); } return w.done();
}
export function readSnap(b) {
  const r = new Rd(b); r.u8(); const s = { t: r.u32(), ps: [], ms: [], ds: [], es: [] }; for (let n = r.u8(); n--;) { const p = { pid: r.u8(), x: r.pos(), y: r.pos(), z: r.pos(), yaw: r.ang(), pitch: r.ang(), f: r.u8(), hp: r.u8(), talk: r.u8() / 255, hand: r.u8(), grab: r.u16() }; if (p.grab) p.l = [r.i16() / 2000, r.i16() / 2000, r.i16() / 2000]; s.ps.push(p); }
  for (let n = r.u8(); n--;) s.ms.push({ id: r.u8(), x: r.pos(), y: r.pos(), z: r.pos(), yaw: r.ang(), st: r.u8(), ex: r.u8() });
  for (let n = r.u8(); n--;) s.ds.push({ i: r.u8(), a: r.u8() / 60 - 2 }); for (let n = r.u16(); n--;) s.es.push({ id: r.u16(), x: r.pos(), y: r.pos(), z: r.pos(), q: r.q() }); return s;
}
