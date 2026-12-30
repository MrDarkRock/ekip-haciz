// First-person body: movement, stamina, view, grabbing and picking.
import { THREE } from './gfx.js';
import { RAPIER } from '../vendor/lib.js';
import { clamp, damp, lerp, EYE, EYE_CROUCH, P_RADIUS, P_HEIGHT, P_CROUCH } from './core.js';
import { G_WORLD, G_ITEM, G_SOLIDITEM, G_PLAYER } from './host.js';
import { P_CROUCH_F, F_SPRINT, F_AIR, F_TORCH, F_MOVE } from './wire.js';
import { ITEMS } from './defs.js';
const V3 = THREE.Vector3, Q = THREE.Quaternion, UP = new V3(0, 1, 0), RX = new V3(1, 0, 0);
export class Player {
  constructor(game) { this.G = game; this.pos = new V3(); this.vel = new V3(); this.push = new V3(); this.yaw = 0; this.pitch = 0; this.eye = EYE; this.torch = true; this.hand = 3; this.st = 100; this.keys = new Set(); this.bob = 0; this.shake = 0; this.kick = 0; this.ups = { hp: 0, st: 0, str: 0, rng: 0, spd: 0, jmp: 0 }; this.lagQ = new Q(); this.grab = null; }
  maxSt() { return 100 + this.ups.st * 20; }
  enter(world, at) { // new map
    this.world = world; this.cc = world.createCharacterController(.02); this.cc.enableAutostep(.32, .12, false); this.cc.enableSnapToGround(.3); this.cc.setMaxSlopeClimbAngle(.9); this.cc.setApplyImpulsesToDynamicBodies(false);
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + P_HEIGHT / 2, at.z)); this.shape(false); this.tp(at); this.yaw = at.yaw ?? Math.PI; this.pitch = 0; this.grab = null; this.st = this.maxSt(); this.crouch = false; this.eye = EYE; this.hand = 3;
  }
  shape(cr) { if (this.col) try { if (this.colW === this.world) this.world.removeCollider(this.col, false); } catch { } const h = cr ? P_CROUCH : P_HEIGHT; this.h = h; this.colW = this.world; this.col = this.world.createCollider(RAPIER.ColliderDesc.capsule(h / 2 - P_RADIUS, P_RADIUS).setCollisionGroups(G_PLAYER << 16 | 0), this.body); }
  tp(at) { this.pos.set(at.x, at.y + .02, at.z); this.vel.set(0, 0, 0); this.push.set(0, 0, 0); this.body?.setTranslation({ x: at.x, y: at.y + this.h / 2, z: at.z }, true); this.sm = this.pos.y; }
  look(dx, dy, S) {
    const k = .0021 * S.sens * (this.G.cam.fov / 75); if (this.grab && this.rot) { const c = new Q().setFromAxisAngle(UP, dx * .007), e = new Q().setFromAxisAngle(RX, dy * .007); this.grab.rel.premultiply(c).premultiply(e); return; }
    const heavy = this.grab ? 1 / (1 + Math.max(0, ITEMS[this.grab.k].kg - 15) / 60) : 1; this.yaw -= dx * k * heavy; this.pitch = clamp(this.pitch - dy * k * heavy * (S.inv ? -1 : 1), -1.52, 1.52);
  }
  dir(o = new V3()) { const c = Math.cos(this.pitch); return o.set(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }
  key(...c) { return !this.locked && c.some(k => this.keys.has(k)); }
  jump() { if (this.ground || this.coy > 0) { this.vel.y = 4.7; this.ground = false; this.coy = 0; this.air = 0; this.G.audio.play('swoosh1', null, { g: .12, r: 1.3 }); } else if ((this.air || 0) < this.ups.jmp) { this.air++; this.vel.y = 4.7; this.G.audio.play('servo1', null, { g: .3, r: 1.6 }); this.G.gfx.fx.emit(10, this.pos.x, this.pos.y + .1, this.pos.z, { color: '#bfe8ff', add: 1, s: .1, v: 1.5, g: 2, life: .4 }); } }
  update(dt, alive) {
    if (!this.world) return; const K = this, W = K.key('KeyW', 'ArrowUp') - K.key('KeyS', 'ArrowDown'), D = K.key('KeyD', 'ArrowRight') - K.key('KeyA', 'ArrowLeft'), l = Math.hypot(W, D); let want = K.key('KeyC');
    if (this.crouch && !want) { const h = this.world.castRay(new RAPIER.Ray({ x: this.pos.x, y: this.pos.y + .5, z: this.pos.z }, { x: 0, y: 1, z: 0 }), P_HEIGHT - .45, true, undefined, 0xffff0000 | G_WORLD); if (h) want = true; } if (want !== this.crouch) { this.crouch = want; this.shape(want); }
    const m = this.grab ? ITEMS[this.grab.k].kg : 0, load = this.grab && this.grab.k !== 'cart' ? clamp(1.12 - m / (110 * (1 + this.ups.str * .42)), .42, 1) : this.grab ? .92 : 1; let sprint = !this.crouch && W > 0 && K.key('ShiftLeft', 'ShiftRight') && this.st > 0 && !this.tired; if (this.st <= 0) this.tired = true; if (this.tired && this.st > 25) this.tired = false; if (sprint && l) { this.st = Math.max(0, this.st - 13 * dt); this.rest = .7; } else { this.rest = (this.rest || 0) - dt; if (this.rest <= 0) this.st = Math.min(this.maxSt(), this.st + (l ? 13 : 22) * dt); } this.sprint = sprint && l > 0;
    const sp = (this.crouch ? 1.5 : sprint ? 5.3 + this.ups.spd * .4 : 3) * load, c = Math.cos(this.yaw), s = Math.sin(this.yaw), wx = l ? (D * c - W * s) / l * sp : 0, wz = l ? (-D * s - W * c) / l * sp : 0, k = this.ground ? 13 : 3.5; this.vel.x = damp(this.vel.x, wx, k, dt); this.vel.z = damp(this.vel.z, wz, k, dt); this.push.multiplyScalar(Math.exp(-(this.ground ? 5 : 1.5) * dt)); this.vel.y -= 13.5 * dt; if (this.vel.y < -14) this.vel.y = -14;
    const mv = { x: (this.vel.x + this.push.x) * dt, y: this.vel.y * dt, z: (this.vel.z + this.push.z) * dt }; this.cc.computeColliderMovement(this.col, mv, undefined, 0xffff0000 | G_WORLD | G_SOLIDITEM, q => q !== this.col && !this.G.heldCollider(q)); const o = this.cc.computedMovement(), was = this.ground, vy = this.vel.y; this.ground = this.cc.computedGrounded(); this.pos.x += o.x; this.pos.y += o.y; this.pos.z += o.z; if (this.pos.y < -2) this.pos.y = .1;
    if (this.ground) { this.coy = .1; this.air = 0; if (!was && vy < -3.5) { this.dip = Math.min(.16, -vy * .02); this.G.step(this.pos, 1.5, true); } this.vel.y = Math.max(this.vel.y, -1); } else { this.coy = (this.coy || 0) - dt; if (this.vel.y > 0 && o.y < mv.y * .3) this.vel.y = 0; }
    this.world && this.body.setTranslation({ x: this.pos.x, y: this.pos.y + this.h / 2, z: this.pos.z }, true); this.speed = Math.hypot(o.x, o.z) / Math.max(dt, .001); this.moving = l > 0 && this.speed > .4;
    if (this.ground && this.moving) { const b = this.bob; this.bob += dt * (this.sprint ? 11.5 : this.crouch ? 5.6 : 8.2) * Math.min(1, .5 + load / 2); if (Math.floor(b / Math.PI) !== Math.floor(this.bob / Math.PI)) this.G.step(this.pos, this.sprint ? 1 : this.crouch ? .18 : .5, true); }
    this.dip = damp(this.dip || 0, 0, 9, dt); this.eye = damp(this.eye, this.crouch ? EYE_CROUCH : EYE, 13, dt); this.sm = this.ground ? damp(this.sm ?? this.pos.y, this.pos.y, 18, dt) : this.pos.y;
  }
  flags() { return (this.crouch ? P_CROUCH_F : 0) | (this.sprint ? F_SPRINT : 0) | (this.ground ? 0 : F_AIR) | (this.torch ? F_TORCH : 0) | (this.moving ? F_MOVE : 0); }
  camera(cam, dt, S, t) {
    const amp = Math.min(1, this.speed / 3) * (this.ground ? 1 : 0) * (S.shake ? 1 : .25); this.amp = damp(this.amp || 0, amp, 8, dt); this.shake = Math.max(0, this.shake - dt * 1.7); const sh = this.shake ** 2 * (S.shake ? 1 : .2); cam.rotation.order = 'YXZ';
    cam.position.set(this.pos.x, this.sm + this.eye - this.dip - Math.abs(Math.sin(this.bob)) * .045 * this.amp, this.pos.z); const sx = Math.cos(this.bob) * .022 * this.amp; cam.position.x += Math.cos(this.yaw) * sx; cam.position.z -= Math.sin(this.yaw) * sx; this.kick = damp(this.kick, 0, 9, dt);
    cam.rotation.set(this.pitch + this.kick + Math.sin(t * 47) * .03 * sh, this.yaw + Math.sin(t * 53) * .03 * sh, Math.cos(this.bob) * .004 * this.amp + Math.sin(t * 39) * .05 * sh - (this.key('KeyD') - this.key('KeyA')) * .006); const f = S.fov * (this.sprint ? 1.07 : 1); if (Math.abs(cam.fov - f) > .05) { cam.fov = damp(cam.fov, f, 8, dt); cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  }
  // what is in front of the crosshair
  pick(ids, reach) {
    const o = this.G.cam.position, d = this.dir(), ex = this.grab?.id; let best = null; const F = 0xffff0000 | G_WORLD | G_ITEM, r = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), u = new V3().crossVectors(r, d);
    for (const [a, b] of [[0, 0], [.022, 0], [-.022, 0], [0, .022], [0, -.022], [.04, .04], [-.04, .04], [.04, -.04], [-.04, -.04]]) { const v = new V3().copy(d).addScaledVector(r, a).addScaledVector(u, b).normalize(), h = this.world.castRay(new RAPIER.Ray(o, v), reach, true, undefined, F, undefined, undefined, c => c !== this.col); if (!h) continue; const id = ids.get(h.collider.handle), tm = h.timeOfImpact; if (!best || id && !best.id) { best = { id, t: tm, p: new V3().copy(v).multiplyScalar(tm).add(o) }; if (id && id !== ex) return best; } } return best;
  }
  take(e, p) { // start holding entity e at world point p
    const q = new Q().copy(e.view.quaternion), l = p.clone().sub(e.view.position).applyQuaternion(q.clone().invert()), yq = new Q().setFromAxisAngle(UP, -this.yaw); this.grab = { id: e.id, k: e.k, l: l.toArray(), dist: clamp(p.distanceTo(this.G.cam.position), .9, 2.4 + this.ups.rng * .5), rel: yq.multiply(q), t: 0 };
  }
  wheel(d) { if (this.grab) this.grab.dist = clamp(this.grab.dist - Math.sign(d) * .16, .9, 2.6 + this.ups.rng * .5); }
  target() { return new Q().setFromAxisAngle(UP, this.yaw).multiply(this.grab.rel).normalize(); }
  packet(talk) { const g = this.grab, i = { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, pitch: this.pitch, f: this.flags(), talk, hand: this.hand, grab: g ? g.id : 0 }; if (g) { const q = this.target(); i.l = g.l; i.dist = g.dist; i.q = { x: q.x, y: q.y, z: q.z, w: q.w }; } return i; }
}
