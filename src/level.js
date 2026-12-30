// Turns the floor plan into meshes and static colliders, and decides which rooms are visible.
import { THREE, mat, bakeVolume, useVolume, U, shaftMat, glowSprite } from './gfx.js';
import { mergeGeometries, RoundedBoxGeometry, RAPIER } from '../vendor/lib.js';
import { surf, model, size, loadAll, surfReady, loadModel } from './assets.js';
import { THEMES, FURN } from './defs.js';
import { WT } from './gen.js';
import { Rng } from './core.js';
const V3 = THREE.Vector3;

// box whose uv is measured in metres, so textures never stretch
export function ubox(w, h, d, x = 0, y = 0, z = 0, r = 0) {
  const g = r ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return boxUV(g);
}
export function boxUV(g, t = 1) { const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (ay >= ax && ay >= az) { u[i * 2] = x; u[i * 2 + 1] = -z; } else if (ax > az) { u[i * 2] = z * -Math.sign(n.getX(i)); u[i * 2 + 1] = y; } else { u[i * 2] = x * Math.sign(n.getZ(i)); u[i * 2 + 1] = y; } } if (t !== 1) for (let i = 0; i < u.length; i++) u[i] /= t; g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; }
const quad = (a, b, c, d, n, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([...n, ...n, ...n, ...n], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export class Batch { // collects geometry per material and per room
  constructor() { this.m = new Map(); }
  add(material, g) { const t = material.userData.tile || 1; if (t !== 1) { const u = g.attributes.uv; for (let i = 0; i < u.array.length; i++) u.array[i] /= t; } if (!this.m.has(material)) this.m.set(material, []); this.m.get(material).push(g.index ? g.toNonIndexed() : g); }
  flush(parent, shadow = false) { for (const [m, l] of this.m) { for (const g of l) for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); const o = new THREE.Mesh(mergeGeometries(l), m); o.receiveShadow = true; o.castShadow = shadow; o.matrixAutoUpdate = false; parent.add(o); } this.m.clear(); }
}

export class Level {
  constructor(L, scene, world) { this.L = L; this.scene = scene; this.world = world; this.root = new THREE.Group(); this.rooms = []; this.anim = []; this.flick = []; this.lampObjs = []; scene.add(this.root); }
  static assets(L) { const T = THEMES[L.theme]; return [...L.furn.map(f => f.m), ...L.decor.map(d => d.m), ...(T.lamp === 'chandelier' ? ['Chandelier_01', 'Chandelier_03'] : T.lamp === 'industrial' ? ['hanging_industrial_lamp'] : []), 'industrial_wall_lamp', 'large_castle_door', 'medical_box']; }
  async build(onStep) {
    const { L } = this, T = THEMES[L.theme], load = loadAll(Level.assets(L)), rng = new Rng(L.seed ^ 77), next = () => new Promise(r => setTimeout(r));
    U.uBounce.value.set(...T.bounce); U.uFill.value.set(...(L.garage ? [.03, .03, .034] : T.fill.map(v => v * 3.2))); this.scene.fog.color.set(T.fog); this.scene.background.set(T.fog); this.scene.fog.density = L.garage ? .018 : .04;
    const trim = T.key === 'k' ? surf('old_wood_floor', [.62, .36, .22], { roughness: .7 }) : T.key === 's' ? surf('concrete_wall_006', [.62, .74, .72]) : surf('rust_coarse_01', [.55, .5, .46]), floors = [...T.floors, T.hall].map(n => surf(n)), ceil = surf(...T.ceil), wains = surf(T.wains[0], T.wains[1]);
    for (const r of L.rooms) {
      const g = new THREE.Group(); g.userData.room = r.i; this.root.add(g); this.rooms.push(g);
      if (r.truck) { this.truck(r, g); continue; }
      const B = new Batch(), [x0, z0, x1, z1] = [r.x + WT, r.z + WT, r.x + r.w - WT, r.z + r.d - WT], h = r.h, wm = r.plain ? surf(...T.plainWall) : surf(...T.walls[r.wall]), wh = r.plain ? 0 : T.wains[2];
      B.add(floors[r.floor], quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0], [x0, -z1, x1, -z1, x1, -z0, x0, -z0]));
      B.add(ceil, quad([x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1], [0, -1, 0], [x0, z0, x1, z0, x1, z1, x0, z1]));
      const side = (axis, at, a, b, s) => { // wall along axis at coordinate, s = direction into the room
        const ds = r.doors.map(i => L.doors[i]).filter(d => d.axis === axis && Math.abs((axis === 'x' ? d.z : d.x) - (at - s * WT)) < .01).map(d => [(axis === 'x' ? d.x : d.z) - d.w / 2, (axis === 'x' ? d.x : d.z) + d.w / 2, d.h]).sort((p, q) => p[0] - q[0]);
        const P = (u, y, o = 0) => axis === 'x' ? [u, y, at + s * o] : [at + s * o, y, u], n = axis === 'x' ? [0, 0, s] : [s, 0, 0], flip = axis === 'x' ? s > 0 : s < 0;
        const q = (m, u0, u1, y0, y1) => { if (u1 - u0 < .001) return; const [l, rr] = flip ? [u0, u1] : [u1, u0]; B.add(m, quad(P(l, y0), P(rr, y0), P(rr, y1), P(l, y1), n, [0, y0, u1 - u0, y0, u1 - u0, y1, 0, y1].map((v, i) => i % 2 ? v : v + u0))); };
        const bar = (u0, u1, y, hh, dd, m = trim) => { const w = u1 - u0; if (w < .02) return; const c = P((u0 + u1) / 2, y, dd / 2); B.add(m, axis === 'x' ? ubox(w, hh, dd, ...c) : ubox(dd, hh, w, ...c)); };
        const seg = (u0, u1) => { if (u1 - u0 < .001) return; if (wh) { q(wains, u0, u1, 0, wh); q(wm, u0, u1, wh, h); if (T.key !== 'd') bar(u0, u1, wh, .06, .035); } else q(wm, u0, u1, 0, h); if (T.key !== 'd') { bar(u0, u1, .07, .14, .025); bar(u0, u1, h - .06, .12, .06); } this.box(axis, at, s, u0, u1, 0, h); };
        let u = a; for (const [d0, d1, dh] of ds) {
          seg(u, d0); q(wm, d0, d1, dh, h); if (T.key !== 'd') bar(d0, d1, h - .06, .12, .06); this.box(axis, at, s, d0, d1, dh, h); u = d1;
          for (const e of [d0 - .045, d1 + .045]) { const c = P(e, dh / 2 + .02, -.05); B.add(trim, axis === 'x' ? ubox(.13, dh + .04, .28, ...c, .012) : ubox(.28, dh + .04, .13, ...c, .012)); }
          const c = P((d0 + d1) / 2, dh + .06, -.05); B.add(trim, axis === 'x' ? ubox(d1 - d0 + .3, .16, .3, ...c, .012) : ubox(.3, .16, d1 - d0 + .3, ...c, .012));
        } seg(u, b);
      };
      side('x', z0, x0, x1, 1); side('x', z1, x0, x1, -1); side('z', x0, z0, z1, 1); side('z', x1, z0, z1, -1);
      // floor under the doorways
      for (const i of r.doors) { const d = L.doors[i]; if (d.a !== r.i && !L.rooms[d.a].truck) continue; const w = d.w / 2, X = d.axis === 'x' ? [d.x - w, d.x + w, d.z - WT, d.z + WT] : [d.x - WT, d.x + WT, d.z - w, d.z + w]; B.add(floors[r.floor], quad([X[0], .001, X[3]], [X[1], .001, X[3]], [X[1], .001, X[2]], [X[0], .001, X[2]], [0, 1, 0], [X[0], -X[3], X[1], -X[3], X[1], -X[2], X[0], -X[2]])); }
      if (r.h > 4 && T.key === 'd') for (let x = x0 + 2; x < x1; x += 3) { B.add(trim, ubox(.16, .3, r.d - .3, x, h - .16, r.cz)); B.add(trim, ubox(.34, .03, r.d - .3, x, h - .32, r.cz)); }
      if (r.h > 4 && T.key === 'k') for (let x = x0 + 1.4; x < x1 - .5; x += 2.2) B.add(trim, ubox(.2, .22, r.d - .3, x, h - .1, r.cz, .01));
      this.pipes(rng, r, B, T); B.flush(g);
    }
    for (const r of L.rugs) this.rug(r); const cb = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()); this.fixed = cb;
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(80, .5, 80).setTranslation(L.W / 2, -.5, L.D / 2).setFriction(.8), cb);
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(80, .5, 80).setTranslation(L.W / 2, 7, L.D / 2), cb);
    await next(); onStep?.(.3); useVolume(bakeVolume(L)); await next(); onStep?.(.5);
    await load; onStep?.(.85); await next();
    for (const f of L.furn) { const F = FURN[f.m], o = model(f.m, F.s); o.position.set(f.x, f.y, f.z); o.rotation.y = f.ry; o.traverse(q => { q.updateMatrix(); q.matrixAutoUpdate = false; }); o.updateMatrixWorld(true); this.rooms[f.room].add(o); this.furnCol(f, F); }
    for (const d of L.decor) { const o = model(d.m, d.s), s = size(d.m, d.s); o.position.set(d.x + Math.sin(d.ry) * .02, d.y - s[1] / 2, d.z + Math.cos(d.ry) * .02); o.rotation.y = d.ry; this.rooms[d.room].add(o); }
    this.lamps(T); await surfReady(); onStep?.(1);
  }
  box(axis, at, s, u0, u1, y0, y1) { const w = (u1 - u0) / 2 + (y0 ? 0 : .0), c = (u0 + u1) / 2, o = at - s * WT / 2, d = axis === 'x' ? RAPIER.ColliderDesc.cuboid(w, (y1 - y0) / 2, WT / 2).setTranslation(c, (y0 + y1) / 2, o) : RAPIER.ColliderDesc.cuboid(WT / 2, (y1 - y0) / 2, w).setTranslation(o, (y0 + y1) / 2, c); this.world.createCollider(d.setFriction(.5)); }
  furnCol(f, F) {
    const W = this.world, s = size(f.m, F.s), c = Math.cos(f.ry), n = Math.sin(f.ry), q = { x: 0, y: Math.sin(f.ry / 2), z: 0, w: Math.cos(f.ry / 2) };
    const add = (w, h, d, x, y, z) => W.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(f.x + x * c + z * n, f.y + y, f.z - x * n + z * c).setRotation(q).setFriction(.8));
    const [w, h, d] = s;
    if (F.col === 'table') { const t = F.top[0][0] * F.s; add(w * .96, .1, d * .96, 0, t - .05, 0); for (const i of [-1, 1]) for (const j of [-1, 1]) add(.1, t, .1, i * (w / 2 - .12), t / 2, j * (d / 2 - .12)); }
    else if (F.col === 'chair') { const t = F.seat * F.s; add(w * .9, t, d * .9, 0, t / 2, 0); add(w * .9, h - t, d * .2, 0, t + (h - t) / 2, -d * .36); }
    else if (F.col === 'shelf') { for (const [t, , , o] of F.top) add(w * (o ? .48 : .96), .05, d * .92, (o || 0) * F.s, t * F.s - .025, 0); add(w, h, .04, 0, h / 2, -d / 2 + .02); for (const i of [-1, 1]) add(.05, h, d, i * w / 2, h / 2, 0); add(w, .06, d, 0, h - .03, 0); }
    else add(w * .97, (F.colH || h / F.s) * F.s, d * .97, 0, (F.colH || h / F.s) * F.s / 2, 0);
    if (F.colH) add(w * .97, h - F.colH * F.s, d * .3, 0, (h + F.colH * F.s) / 2, -d * .34);
  }
  rug(r) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512 * r.d / r.w | 0; const c = cv.getContext('2d'), W = cv.width, H = cv.height, rng = new Rng(r.x * 100 + r.z * 7), pal = rng.pick([['#5d1417', '#c49a55', '#1d2433'], ['#1d2f3a', '#b98f52', '#5d1a1a'], ['#33402a', '#c0a062', '#4a1717']]);
    c.fillStyle = pal[0]; c.fillRect(0, 0, W, H); for (const [k, w, col] of [[10, 8, pal[1]], [26, 26, pal[2]], [58, 5, pal[1]]]) { c.strokeStyle = col; c.lineWidth = w; c.strokeRect(k + w / 2, k + w / 2, W - 2 * k - w, H - 2 * k - w); }
    c.fillStyle = pal[1]; for (let x = 40; x < W - 30; x += 22) for (const y of [39, H - 39]) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); } for (let y = 60; y < H - 50; y += 22) for (const x of [39, W - 39]) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
    c.translate(W / 2, H / 2); for (const [R, col, n] of [[H * .3, pal[2], 12], [H * .24, pal[1], 12], [H * .2, pal[0], 8], [H * .13, pal[1], 8], [H * .09, pal[2], 6]]) { c.fillStyle = col; c.beginPath(); for (let i = 0; i <= n * 8; i++) { const a = i / (n * 8) * 6.283, q = R * (1 + .16 * Math.cos(a * n)); c.lineTo(Math.cos(a) * q * 1.5, Math.sin(a) * q); } c.fill(); }
    c.strokeStyle = pal[1]; c.lineWidth = 2; for (let k = 0; k < 26; k++) { const x = rng.range(-W * .36, W * .36), y = rng.range(-H * .32, H * .32); c.beginPath(); c.arc(x, y, 9, 0, 4); c.arc(x + 9, y - 6, 5, 2, 6); c.stroke(); }
    c.setTransform(1, 0, 0, 1, 0, 0); const im = c.getImageData(0, 0, W, H), D = im.data; for (let i = 0; i < D.length; i += 4) { const y = i / 4 / W | 0, k = .72 + .2 * ((i / 4 % 3 + y % 3) / 4) + Math.random() * .16; D[i] *= k; D[i + 1] *= k; D[i + 2] *= k; } c.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const base = surf('quatrefoil_jacquard_fabric'), g = ubox(r.w, .016, r.d, 0, .008, 0), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / r.w + .5, .5 - p.getZ(i) / r.d);
    const n = base.normalMap.clone(); n.repeat.set(7, 5); n.needsUpdate = true; const o = new THREE.Mesh(g, mat({ map: t, roughness: .95, normalMap: n })); o.position.set(r.x, 0, r.z); o.receiveShadow = true; this.rooms[r.room].add(o);
  }
  pipes(rng, r, B, T) {
    if (T.key === 'k' || !(r.corr || rng.chance(.5))) return; const m = T.key === 'd' ? surf('rust_coarse_01', [.8, .8, .8]) : mat({ color: 0x59615e, roughness: .5, metalness: .6 }), al = r.w > r.d, n = rng.int(2, 3);
    for (let i = 0; i < n; i++) { const R = rng.range(.04, .09), g = new THREE.CylinderGeometry(R, R, (al ? r.w : r.d) - .3, 10); g.rotateZ(Math.PI / 2); if (!al) g.rotateY(Math.PI / 2); const o = .35 + i * .24, y = r.h - .22 - R; g.translate(al ? r.cx : r.x + o, y, al ? r.z + o : r.cz); B.add(m, boxUV(g)); }
  }
  lamps(T) {
    const { L } = this, tube = new RoundedBoxGeometry(1.25, .05, .1, 2, .02), shell = new RoundedBoxGeometry(1.36, .09, .24, 2, .02), white = mat({ color: 0xcfd6d4, roughness: .5 }), bulb = new THREE.SphereGeometry(.055, 12, 8), cone = new THREE.CylinderGeometry(.2, 1.75, 2.3, 28, 1, true), tc = new THREE.CylinderGeometry(.5, 1.7, 2.5, 28, 1, true);
    for (const l of L.lamps) {
      const g = new THREE.Group(), par = this.rooms[l.room], col = new THREE.Color(...l.col), em = l.on ? new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(3.4) }) : mat({ color: 0x9a9a95, roughness: .3 }); g.position.set(l.x, l.y, l.z); par.add(g); const top = L.rooms[l.room].h - l.y;
      if (l.kind === 'chandelier') {
        const n = top > 1 ? 'Chandelier_03' : 'Chandelier_01', s = top > 1 ? 1.35 : .95, o = model(n, s), sz = size(n, s); o.position.y = -sz[1] * .42; g.add(o); const c = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, Math.max(.05, top - sz[1] * .5)), mat({ color: 0x3a2c1a, metalness: .8, roughness: .5 })); c.position.y = sz[1] * .55 + (top - sz[1] * .5) / 2; g.add(c); l.obj = o;
        const R = top > 1 ? .4 : .26, k = top > 1 ? 8 : 6; if (l.on) for (let i = 0; i < k; i++) { const q = glowSprite(col, .34); q.position.set(Math.cos(i / k * 6.283) * R, top > 1 ? -.02 : -.04, Math.sin(i / k * 6.283) * R); q.material.opacity = .55; g.add(q); const f = new THREE.Mesh(bulb, em); f.scale.set(.35, .7, .35); f.position.copy(q.position); g.add(f); }
      } else if (l.kind === 'tube') { const s = new THREE.Mesh(shell, white); s.position.y = .06; g.add(s); for (const z of [-.055, .055]) { const t = new THREE.Mesh(tube, em); t.scale.z = .5; t.position.set(0, 0, z); g.add(t); } if (L.rooms[l.room].d > L.rooms[l.room].w) g.rotation.y = Math.PI / 2; }
      else if (l.kind === 'industrial') { const o = model('hanging_industrial_lamp'); o.position.y = -.12; g.add(o); const b = new THREE.Mesh(bulb, em); b.position.y = .02; b.scale.setScalar(1.6); g.add(b); }
      else { const s = new THREE.Mesh(new RoundedBoxGeometry(.5, .08, .2, 2, .03), em); s.position.y = .1; g.add(s); }
      if (l.on) { const s = glowSprite(col, l.kind === 'chandelier' ? 1.9 : 1.3); s.material.opacity = .32; g.add(s); if (l.kind !== 'chandelier' && l.kind !== 'bulkhead') { const c = new THREE.Mesh(l.kind === 'tube' ? tc : cone, shaftMat(l.col)); c.position.y = -1.18; c.renderOrder = 3; g.add(c); l.shaft = c; } l.sprites = g.children.filter(c => c.isSprite); l.em = em; }
      if (l.flick) this.flick.push(l); this.lampObjs.push(l);
    }
  }
  truck(r, g) { // the van the crew arrives with
    const B = new Batch(), steel = surf('metal_plate', [1.1, 1.1, 1.1]), skin = mat({ color: 0x2b3f4a, roughness: .45, metalness: .5 }), frame = mat({ color: 0x15181a, roughness: .5, metalness: .7 }), pad = mat({ color: 0x3b2a1e, roughness: .85 }), x0 = r.x + .1, x1 = r.x + r.w - .1, z0 = r.z + .1, z1 = r.z + r.d, h = r.h, cx = r.cx, cz = r.cz;
    B.add(steel, quad([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], [x0, 0, z0], [0, 1, 0], [x0, -z1, x1, -z1, x1, -z0, x0, -z0])); B.add(skin, ubox(r.w, .06, r.d, cx, h, cz));
    for (const s of [-1, 1]) { const x = s < 0 ? x0 : x1; B.add(skin, ubox(.06, h, r.d, x, h / 2, cz)); for (let z = z0 + .3; z < z1; z += .95) B.add(frame, ubox(.1, h, .08, x - s * .05, h / 2, z, .01)); B.add(frame, ubox(.08, .1, r.d, x - s * .06, 1.05, cz, .02)); this.world.createCollider(RAPIER.ColliderDesc.cuboid(.1, h / 2, r.d / 2).setTranslation(x + s * .05, h / 2, cz)); }
    B.add(skin, ubox(r.w, h, .06, cx, h / 2, z0)); this.world.createCollider(RAPIER.ColliderDesc.cuboid(r.w / 2, h / 2, .1).setTranslation(cx, h / 2, z0)); this.world.createCollider(RAPIER.ColliderDesc.cuboid(r.w / 2, .1, r.d / 2).setTranslation(cx, h + .1, cz));
    for (const s of [-1, 1]) { const x = cx + s * (r.w / 2 - .42); B.add(frame, ubox(.5, .08, 2.6, x, .46, z0 + 2.2, .02)); B.add(pad, ubox(.5, .1, 2.6, x, .54, z0 + 2.2, .04)); B.add(pad, ubox(.1, .5, 2.6, x + s * .2, .95, z0 + 2.2, .04)); for (const z of [1.1, 3.3]) B.add(frame, ubox(.08, .46, .08, x, .23, z0 + z)); this.world.createCollider(RAPIER.ColliderDesc.cuboid(.25, .29, 1.3).setTranslation(x, .29, z0 + 2.2)); }
    B.add(frame, ubox(2, 1.18, .1, cx, 1.72, z0 + .1, .03)); B.add(frame, ubox(r.w + .2, .14, .14, cx, h - .1, z1 - .1)); B.flush(g);
    this.truckScreen = this.screen(1.86, 1.04, 640, 360); this.truckScreen.m.position.set(cx, 1.72, z0 + .16); g.add(this.truckScreen.m);
    // departure lever
    const base = new THREE.Mesh(new RoundedBoxGeometry(.26, .4, .14, 2, .02), mat({ color: 0xc9a227, roughness: .5 })); base.position.set(x1 - .12, 1.25, z1 - 1.3); base.rotation.y = -Math.PI / 2; const arm = new THREE.Group(); const rod = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .32), frame); rod.position.y = .16; const knob = new THREE.Mesh(new THREE.SphereGeometry(.045, 14, 10), mat({ color: 0xb3201a, roughness: .3 })); knob.position.y = .33; arm.add(rod, knob); arm.position.set(x1 - .2, 1.27, z1 - 1.3); arm.rotation.z = .6; this.lever = arm; g.add(base, arm); this.leverPos = new V3(x1 - .22, 1.4, z1 - 1.3);
    // medical bay: heads placed on it come back to life
    const bay = new THREE.Mesh(new THREE.CylinderGeometry(.36, .42, .5, 24), mat({ color: 0xd8dcd8, roughness: .35, metalness: .3 })), ring = new THREE.Mesh(new THREE.TorusGeometry(.35, .025, 10, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(.2, 2.4, 1.1) })); this.bay = new V3(x0 + .5, .5, z1 - 1.1); bay.position.set(this.bay.x, .25, this.bay.z); ring.rotation.x = Math.PI / 2; ring.position.set(this.bay.x, .51, this.bay.z); g.add(bay, ring); this.world.createCollider(RAPIER.ColliderDesc.cylinder(.25, .38).setTranslation(this.bay.x, .25, this.bay.z));
    // shutter towards the building
    const sh = new THREE.Group(), sm = surf('corrugated_iron', [.5, .5, .52]); const sb = new THREE.Mesh(boxUV(new THREE.BoxGeometry(2.7, 2.36, .06), 2), sm); sb.position.y = 1.18; sh.add(sb); sh.position.set(cx, 0, .02); g.add(sh); this.shutter = sh; this.shutCol = this.world.createCollider(RAPIER.ColliderDesc.cuboid(1.4, 1.2, .08).setTranslation(cx, 1.2, 0)); this.shut(1);
  }
  shut(k) { this.shutK = k; this.shutter.position.y = (1 - k) * 2.3; this.shutter.scale.y = Math.max(.06, k); this.shutter.visible = k > .02; this.shutCol.setEnabled(k > .35); }
  screen(w, h, pw, ph) { const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.35, 1.35, 1.35) })); return { m, cv, c: cv.getContext('2d'), t }; }
  roomAt(x, z) { for (const r of this.L.rooms) if (x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.d) return r.i; return -1; }
  // portal culling in plan view: only rooms seen through a chain of doorways are drawn
  cull(cam) {
    const vis = this.vis ||= new Uint8Array(this.L.rooms.length); vis.fill(0); const px = cam.position.x, pz = cam.position.z, s = this.roomAt(px, pz); if (s < 0) { vis.fill(1); this.rooms.forEach(r => r.visible = true); return; }
    const d = cam.getWorldDirection(this.v ||= new V3()), wide = Math.abs(d.y) > .8, f = Math.atan2(d.x, d.z), half = wide ? Math.PI : Math.min(Math.PI, Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect / Math.max(.2, Math.cos(Math.asin(d.y)))) + .12), rel = (x, z) => { let a = Math.atan2(x - px, z - pz) - f; while (a > Math.PI) a -= 6.28318; while (a < -Math.PI) a += 6.28318; return a; };
    const go = (i, a0, a1, from, n) => {
      vis[i] = 1; if (n > 9) return; for (const k of this.L.rooms[i].doors) {
        if (k === from) continue; const D = this.L.doors[k]; if (D.gate && this.shutK > .97) continue; const w = D.w / 2 + .1, o = D.a === i ? D.b : D.a, X = D.axis === 'x'; if (Math.hypot(D.x - px, D.z - pz) < w + .5) { go(o, a0, a1, k, n + 1); continue; }
        let b0 = rel(D.x - (X ? w : 0), D.z - (X ? 0 : w)), b1 = rel(D.x + (X ? w : 0), D.z + (X ? 0 : w)); if (b0 > b1) [b0, b1] = [b1, b0]; if (b1 - b0 > Math.PI) { if (half >= 3) go(o, a0, a1, k, n + 1); continue; } b0 = Math.max(b0, a0); b1 = Math.min(b1, a1); if (b1 > b0) go(o, b0, b1, k, n + 1);
      }
    }; go(s, -half, half, -1, 0); this.rooms.forEach((r, i) => r.visible = !!vis[i]);
  }
  update(t, gfx, pow) { for (const l of this.flick) { const n = Math.sin(t * 13 + l.x) * Math.sin(t * 7.3 + l.z) * Math.sin(t * 31), k = n > .32 || Math.sin(t * .9 + l.x) > .82 ? .08 : 1 - Math.random() * .12; l.em.color.setRGB(...l.col).multiplyScalar(3.4 * k * pow); for (const s of l.sprites) s.material.opacity = .35 * k * pow; if (l.shaft) l.shaft.visible = k > .5 && pow > .5; if (this.vis?.[l.room]) gfx.glow(l.x, l.y - .15, l.z, new THREE.Color(...l.col), 9 * k * pow, 9); } if (this.powK !== pow) { this.powK = pow; for (const l of this.lampObjs) if (l.on && !l.flick) { l.em.color.setRGB(...l.col).multiplyScalar(3.4 * pow + .05); for (const s of l.sprites) s.material.opacity = .35 * pow; } } }
  dispose() { this.scene.remove(this.root); this.root.traverse(o => { if (o.isMesh && !o.geometry.userData?.keep && o.parent?.userData.room !== undefined) o.geometry.dispose(); }); }
}
