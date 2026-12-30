// Renderer, baked light volume, material patch, post effects, particles.
import * as Lib from '../vendor/lib.js';
import { clamp, lerp } from './core.js';
export const { THREE } = Lib;
const { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, Effect, N8AOPostPass } = Lib;
const V3 = THREE.Vector3;

// ---- light volume: every lamp of the building is baked into two small 3D textures ----
const one3 = (type, val) => { const t = new THREE.Data3DTexture(type === THREE.HalfFloatType ? new Uint16Array(val) : new Uint8Array(val), 1, 1, 1); t.format = THREE.RGBAFormat; t.type = type; t.needsUpdate = true; return t; };
export const U = {
  uVolA: { value: one3(THREE.HalfFloatType, [0, 0, 0, 0]) }, uVolB: { value: one3(THREE.UnsignedByteType, [128, 255, 128, 0]) },
  uVolMin: { value: new V3() }, uVolInv: { value: new V3(1, 1, 1) }, uPow: { value: new V3(1, 1, 1) }, uBounce: { value: new V3(1, 1, 1) }, uFill: { value: new V3(.01, .01, .012) }, uTime: { value: 0 },
};
const HEAD = `
uniform sampler3D uVolA,uVolB; uniform vec3 uVolMin,uVolInv,uPow,uBounce,uFill; varying vec3 vWp;
void hzLight(vec3 N, vec3 Ng, vec3 V, vec3 dif, vec3 f0, float rough, inout vec3 oD, inout vec3 oS){
  vec3 p=(vWp+Ng*.26-uVolMin)*uVolInv; vec4 a=texture(uVolA,p); vec3 D=texture(uVolB,p).xyz*2.-1.; float dl=length(D); D/=max(dl,1e-3);
  float nd=dot(N,D); vec3 L=a.rgb*uPow; float dirn=clamp(dl,0.,1.);
  vec3 E=L*mix(.55,max(nd,0.)*1.15+.06,dirn)+a.a*uBounce*uPow*(.8+.2*N.y)+uFill;
  oD+=E*dif;
  float al=max(rough*rough,.02); vec3 H=normalize(D+V); float nh=max(dot(N,H),0.),nv=max(dot(N,V),.05); float q=nh*nh*(al*al-1.)+1.;
  vec3 F=f0+(1.-f0)*pow(1.-max(dot(V,H),0.),5.); oS+=L*max(nd,0.)*dirn*F*min(al*al/(3.1416*q*q),24.)*.35;
  vec3 R=reflect(-V,N); vec4 r=texture(uVolA,(vWp+Ng*.2+R*mix(1.3,.4,rough)-uVolMin)*uVolInv);
  vec4 t=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a4=min(t.x*t.x,exp2(-9.28*nv))*t.x+t.y; vec2 ab=vec2(-1.04,1.04)*a4+t.zw;
  oS+=((r.rgb*(.6+.4*R.y)+r.a*uBounce)*uPow+uFill)*(f0*ab.x+ab.y);
}`;
export function patch(m) {
  if (m.userData.hz) return m; m.userData.hz = 1; const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        q=instanceMatrix*q;
      #endif
      vWp=(modelMatrix*q).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 wN=normalize((vec4(normal,0.)*viewMatrix).xyz), wG=normalize((vec4(nonPerturbedNormal,0.)*viewMatrix).xyz);
        hzLight(wN,wG,normalize(cameraPosition-vWp),diffuseColor.rgb*(1.-metalnessFactor),mix(vec3(.04),diffuseColor.rgb,metalnessFactor),clamp(roughnessFactor,.05,1.),reflectedLight.indirectDiffuse,reflectedLight.indirectSpecular); }`);
  };
  m.customProgramCacheKey = () => 'hz' + (prev ? prev.toString().length : '');
  return m;
}
export const mat = o => patch(new THREE.MeshStandardMaterial({ roughness: .7, metalness: 0, ...o }));

export function bakeVolume(L) {
  const g = L.grid, C = .25, CY = .4, x0 = g.x0, z0 = g.z0, nx = g.sx, nz = g.sz, ny = Math.ceil(6 / CY), N = nx * nz;
  const dir = new Float32Array(N * ny * 3), wsum = new Float32Array(N * ny), rgb = new Float32Array(N * ny * 3), solid = g.solid;
  for (const l of L.lamps) {
    if (!l.on || l.flick) continue;
    const R = l.r, a0 = Math.max(0, Math.floor((l.x - R - x0) / C)), a1 = Math.min(nx - 1, Math.floor((l.x + R - x0) / C)), b0 = Math.max(0, Math.floor((l.z - R - z0) / C)), b1 = Math.min(nz - 1, Math.floor((l.z + R - z0) / C));
    const la = (l.x - x0) / C, lb = (l.z - z0) / C, down = l.kind === 'industrial' ? 1 : 0;
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const k = b * nx + a; if (solid[k] === 1) continue;
      const dx = l.x - (x0 + (a + .5) * C), dz = l.z - (z0 + (b + .5) * C), h2 = dx * dx + dz * dz; if (h2 > R * R) continue;
      // walk to the lamp once per column; doorways only pass light below 2.2 m
      const n = Math.ceil(Math.sqrt(h2) / C * 1.4) || 1; let open = true, cut = 0, lo = 9; // cut: largest fraction where a lintel is crossed
      const lintels = [];
      for (let i = 1; i < n; i++) { const t = i / n, q = Math.floor(b + .5 + (lb - b - .5) * t) * nx + Math.floor(a + .5 + (la - a - .5) * t), s = solid[q]; if (s === 1) { open = false; break; } if (s === 2) lintels.push(t); }
      if (!open) continue;
      for (let y = 0; y < ny; y++) {
        const wy = (y + .5) * CY, dy = l.y - wy; if (lintels.some(t => wy + dy * t > 2.2)) continue;
        const d2 = h2 + dy * dy, d = Math.sqrt(d2), f = Math.max(0, 1 - (d / R) ** 4); let w = l.p * f * f / (d2 + .8) * .55;
        if (down) { const c = dy / (d + .001); w *= .05 + 1.5 * clamp((c - .25) / .45, 0, 1); } else if (l.kind === 'tube') w *= .35 + .9 * clamp(dy / (d + .001), 0, 1);
        const i = (y * N + k), j = i * 3; rgb[j] += w * l.col[0]; rgb[j + 1] += w * l.col[1]; rgb[j + 2] += w * l.col[2]; wsum[i] += w; dir[j] += w * dx / (d + .01); dir[j + 1] += w * dy / (d + .01); dir[j + 2] += w * dz / (d + .01);
      }
    }
  }
  // bounced light: floor brightness spread through the open plan
  const mx = nx >> 1, mz = nz >> 1, M = mx * mz; let cur = new Float32Array(M), src = new Float32Array(M), nxt = new Float32Array(M); const wall = new Uint8Array(M);
  for (let b = 0; b < mz; b++) for (let a = 0; a < mx; a++) { const k = b * 2 * nx + a * 2; wall[b * mx + a] = solid[k] === 1 && solid[k + 1] === 1 && solid[k + nx] === 1 && solid[k + nx + 1] === 1 || solid[k + nx + 1] === 1 && solid[k] === 1 ? 1 : 0; src[b * mx + a] = (wsum[N + k] + wsum[N * 2 + k + nx + 1]) * .05; }
  for (let it = 0; it < 60; it++) {
    for (let b = 1; b < mz - 1; b++) for (let a = 1; a < mx - 1; a++) { const k = b * mx + a; if (wall[k]) { nxt[k] = 0; continue; } let s = 0, c = 0; for (const q of [k - 1, k + 1, k - mx, k + mx]) if (!wall[q]) { s += cur[q]; c++; } nxt[k] = (c ? s / 4 + (4 - c) / 4 * cur[k] * .8 : 0) * .985 + src[k] * .16; }
    [cur, nxt] = [nxt, cur];
  }
  const A = new Uint16Array(N * ny * 4), B = new Uint8Array(N * ny * 4), hf = THREE.DataUtils.toHalfFloat;
  const near = new Int32Array(N); // wall cells borrow the closest open cell so filtering does not darken edges
  for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) { const k = b * nx + a; near[k] = k; if (solid[k] !== 1) continue; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const c = a + i, e = b + j; if (c >= 0 && e >= 0 && c < nx && e < nz && solid[e * nx + c] !== 1) { near[k] = e * nx + c; break; } } }
  for (let y = 0; y < ny; y++) for (let k = 0; k < N; k++) {
    const i = y * N + near[k], o = (y * N + k) * 4, j = i * 3, w = wsum[i] + 1e-6, a = near[k] % nx >> 1, b = Math.floor(near[k] / nx) >> 1;
    A[o] = hf(rgb[j]); A[o + 1] = hf(rgb[j + 1]); A[o + 2] = hf(rgb[j + 2]); A[o + 3] = hf(cur[Math.min(M - 1, b * mx + a)]);
    B[o] = 127.5 + 127.5 * dir[j] / w; B[o + 1] = 127.5 + 127.5 * dir[j + 1] / w; B[o + 2] = 127.5 + 127.5 * dir[j + 2] / w; B[o + 3] = 255;
  }
  const mk = (d, type) => { const t = new THREE.Data3DTexture(d, nx, nz, ny); t.format = THREE.RGBAFormat; t.type = type; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  return { A: swiz(A, nx, ny, nz, Uint16Array, THREE.HalfFloatType), B: swiz(B, nx, ny, nz, Uint8Array, THREE.UnsignedByteType), min: new V3(x0, 0, z0), inv: new V3(1 / (nx * C), 1 / (ny * CY), 1 / (nz * C)) };
}
function swiz(src, nx, ny, nz, Arr, type) { // texture axes become x, y, z
  const d = new Arr(src.length); for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { const s = (y * nz * nx + z * nx) * 4; d.set(src.subarray(s, s + nx * 4), (z * ny * nx + y * nx) * 4); }
  const t = new THREE.Data3DTexture(d, nx, ny, nz); t.format = THREE.RGBAFormat; t.type = type; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
export function useVolume(v) { for (const k of ['uVolA', 'uVolB']) { const o = U[k].value; U[k].value = k === 'uVolA' ? v.A : v.B; if (o !== U[k].value) o.dispose(); } U.uVolMin.value.copy(v.min); U.uVolInv.value.copy(v.inv); }

// ---- post processing ----
class Grade extends Effect {
  constructor() {
    super('Grade', `uniform float hurt,stat,dead,flash,fear; uniform vec3 tint;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+time*3.1)*43758.5453); }
    void mainImage(const in vec4 c,const in vec2 uv,out vec4 o){
      vec2 d=uv-.5; float r2=dot(d,d); vec3 q=c.rgb; float ca=(.0016+hurt*.008+stat*.012+fear*.004)*r2*4.;
      vec2 s=uv; if(stat>.01){ s.x+=(h(vec2(floor(uv.y*90.),1.))-.5)*.03*stat; q=texture2D(inputBuffer,s).rgb; }
      q.r=texture2D(inputBuffer,s+d*ca).r; q.b=texture2D(inputBuffer,s-d*ca).b;
      q+=stat*(h(uv*vec2(320.,240.))-.4)*.35;
      float v=1.-smoothstep(.12,.62,r2*(1.+fear*.8))*.72; q*=v;
      q=mix(q,vec3(dot(q,vec3(.3,.6,.1)))*vec3(.8,.9,1.1),dead*.85);
      q+=vec3(.55,.02,.01)*hurt*smoothstep(.04,.4,r2);
      q=mix(q,vec3(1.6),flash); q*=tint;
      float g=h(uv*resolution*.5)-.5; q+=q*g*.09+g*.0035;
      o=vec4(max(q,0.),c.a);
    }`, { uniforms: new Map([['hurt', new THREE.Uniform(0)], ['stat', new THREE.Uniform(0)], ['dead', new THREE.Uniform(0)], ['flash', new THREE.Uniform(0)], ['fear', new THREE.Uniform(0)], ['tint', new THREE.Uniform(new V3(1, 1, 1))]]) });
  }
}

export class Gfx {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x020202); this.scene.fog = new THREE.FogExp2(0x060606, .045);
    this.cam = new THREE.PerspectiveCamera(75, 1, .05, 70); this.scene.add(this.cam);
    this.grade = new Grade(); this.scale = 1; this.fps = 60; this.auto = true;
    // fixed set of moving lights, so shaders never have to be rebuilt mid-game
    const sp = this.torch = new THREE.SpotLight(0xffe2b8, 0, 26, .6, .5, .95); sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.camera.near = .15; sp.shadow.bias = -.002; sp.shadow.normalBias = .02; sp.shadow.radius = 2.5; this.scene.add(sp, sp.target);
    this.spots = [0, 1].map(() => { const s = new THREE.SpotLight(0xffe2b8, 0, 18, .5, .6, .95); this.scene.add(s, s.target); return s; });
    this.points = [0, 1, 2].map(() => { const s = new THREE.PointLight(0xffffff, 0, 9, 1.8); this.scene.add(s); return s; }); this.glows = [];
    this.fx = new Particles(this.scene); this.dust = new Dust(this.scene, this);
    this.quality(2); addEventListener('resize', () => this.size());
  }
  cookie(tex) { this.torch.map = tex; }
  quality(q) {
    this.q = q; this.comp?.dispose(); const c = this.comp = new EffectComposer(this.r, { frameBufferType: THREE.HalfFloatType, multisampling: 0 }); c.addPass(new RenderPass(this.scene, this.cam));
    if (q >= 1) { const ao = this.ao = new N8AOPostPass(this.scene, this.cam, 4, 4); ao.configuration.aoRadius = .9; ao.configuration.distanceFalloff = .6; ao.configuration.intensity = 2.6; ao.configuration.halfRes = q < 3; ao.configuration.gammaCorrection = false; ao.setQualityMode(q >= 3 ? 'Medium' : q >= 2 ? 'Low' : 'Performance'); c.addPass(ao); }
    const bloom = this.bloom = new BloomEffect({ intensity: 1.1, luminanceThreshold: .62, luminanceSmoothing: .35, mipmapBlur: true, radius: .72, levels: q >= 2 ? 7 : 5 });
    c.addPass(new EffectPass(this.cam, this.grade, bloom, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));
    if (q >= 1) c.addPass(new EffectPass(this.cam, new SMAAEffect({ preset: q >= 3 ? SMAAPreset.HIGH : SMAAPreset.MEDIUM })));
    const sm = [512, 768, 1024, 2048][q]; if (this.torch.shadow.mapSize.x !== sm) { this.torch.shadow.mapSize.set(sm, sm); this.torch.shadow.map?.dispose(); this.torch.shadow.map = null; }
    this.maxPR = [.75, 1, 1.25, 2][q]; this.scale = 1; this.size();
  }
  size() { const w = innerWidth, h = innerHeight; this.r.setPixelRatio(Math.min(devicePixelRatio, this.maxPR) * this.scale); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.comp.setSize(w, h); }
  glow(x, y, z, color, power, range = 9) { this.glows.push({ x, y, z, color, power, range }); }
  render(dt, scene, cam) {
    // the three strongest requests near the camera get the real lights this frame
    const c = this.cam.position; this.glows.sort((a, b) => b.power / (1 + (b.x - c.x) ** 2 + (b.z - c.z) ** 2) - a.power / (1 + (a.x - c.x) ** 2 + (a.z - c.z) ** 2));
    this.points.forEach((p, i) => { const g = this.glows[i]; if (g) { p.position.set(g.x, g.y, g.z); p.color.set(g.color); p.intensity = g.power; p.distance = g.range; } else p.intensity = 0; }); this.glows.length = 0;
    U.uTime.value += dt; this.r.info.reset(); this.comp.render(dt);
    if (dt > 0 && dt < .5 && !document.hidden) { this.fps = lerp(this.fps, 1 / dt, .03); this.tick = (this.tick || 0) + dt; if (this.auto && this.tick > 2.5) { this.tick = 0; const f = this.fps; const s = f < 42 ? this.scale * .88 : f > 57 ? this.scale * 1.05 : this.scale, n = clamp(s, .55, 1); if (Math.abs(n - this.scale) > .02) { this.scale = n; this.size(); } } }
  }
}

// ---- particles ----
export const softTex = (() => { const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.4, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); return new THREE.CanvasTexture(c); })();
class Particles {
  constructor(scene) {
    const N = this.N = 700, g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(N * 3); this.c = new Float32Array(N * 4); this.s = new Float32Array(N); this.l = []; this.free = [...Array(N).keys()];
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('aS', new THREE.BufferAttribute(this.s, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: { value: softTex }, h: { value: 700 } }, vertexShader: 'attribute vec4 aC;attribute float aS;varying vec4 vC;uniform float h;void main(){vC=aC;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(aS*h/max(-v.z,.1),400.);}', fragmentShader: 'uniform sampler2D t;varying vec4 vC;void main(){float a=texture2D(t,gl_PointCoord).a;gl_FragColor=vC*a;}' });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = 5; scene.add(this.pts);
    const sg = new THREE.TetrahedronGeometry(1, 0); this.shN = 160; this.sh = new THREE.InstancedMesh(sg, mat({ roughness: .35 }), this.shN); this.sh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.shN * 3).fill(1), 3); this.sh.frustumCulled = false; this.sh.count = this.shN; this.shards = []; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.shN; i++) this.sh.setMatrixAt(i, z); scene.add(this.sh); this.si = 0;
  }
  // add: 1 glows, 0 smoke
  emit(n, x, y, z, o) { const c = new THREE.Color(o.color || '#fff'); for (let i = 0; i < n; i++) { const k = this.free.pop(); if (k === undefined) return; const a = Math.random() * 6.283, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), v = (o.v || 1) * (.3 + Math.random() * .7), sp = o.spread || 0; this.l.push({ k, x: x + (Math.random() - .5) * sp, y: y + (Math.random() - .5) * sp, z: z + (Math.random() - .5) * sp, vx: Math.cos(a) * q * v + (o.dx || 0), vy: u * v + (o.up || 0), vz: Math.sin(a) * q * v + (o.dz || 0), g: o.g ?? 6, t: 0, life: (o.life || .6) * (.6 + Math.random() * .6), s: (o.s || .05) * (.6 + Math.random() * .8), grow: o.grow || 0, r: c.r * (o.i || 1), gg: c.g * (o.i || 1), b: c.b * (o.i || 1), a: o.add ? 0 : (o.a ?? .5), drag: o.drag || 0 }); } }
  shatter(x, y, z, n, size, color) { const c = new THREE.Color(color); for (let i = 0; i < n; i++) { const k = this.si++ % this.shN, a = Math.random() * 6.283, v = 1 + Math.random() * 2.6; this.shards[k] = { p: new V3(x + (Math.random() - .5) * size, y + (Math.random() - .3) * size, z + (Math.random() - .5) * size), v: new V3(Math.cos(a) * v, 1 + Math.random() * 3, Math.sin(a) * v), q: new THREE.Quaternion().random(), w: new V3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(14), s: new V3(1, .35, .7).multiplyScalar(size * (.05 + Math.random() * .13)), t: 0 }; this.sh.setColorAt(k, c); } this.sh.instanceColor.needsUpdate = true; }
  update(dt) {
    for (let i = this.l.length - 1; i >= 0; i--) {
      const p = this.l[i]; p.t += dt; const u = p.t / p.life; if (u >= 1) { this.s[p.k] = 0; this.free.push(p.k); this.l[i] = this.l[this.l.length - 1]; this.l.pop(); continue; }
      p.vy -= p.g * dt; if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; p.vz *= f; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .02 && p.g > 0) { p.y = .02; p.vy *= -.35; p.vx *= .6; p.vz *= .6; }
      const k = p.k, f = u < .15 ? u / .15 : 1 - (u - .15) / .85, e = p.a ? f * p.a : f; this.p[k * 3] = p.x; this.p[k * 3 + 1] = p.y; this.p[k * 3 + 2] = p.z; this.s[k] = p.s * (1 + p.grow * u); this.c[k * 4] = p.r * e; this.c[k * 4 + 1] = p.gg * e; this.c[k * 4 + 2] = p.b * e; this.c[k * 4 + 3] = p.a * f;
    }
    this.pts.material.uniforms.h.value = innerHeight * .8; for (const k of ['position', 'aC', 'aS']) this.g.attributes[k].needsUpdate = true;
    const m = new THREE.Matrix4(), dq = new THREE.Quaternion(); let any = false;
    this.shards.forEach((s, k) => { if (!s) return; any = true; s.t += dt; if (s.t > 9) { this.shards[k] = null; this.sh.setMatrixAt(k, m.makeScale(0, 0, 0)); return; } if (s.v) { s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < .015) { s.p.y = .015; s.v.y *= -.3; s.v.x *= .5; s.v.z *= .5; s.w.multiplyScalar(.4); if (s.v.lengthSq() < .05) s.v = null; } if (s.v) s.q.multiply(dq.set(s.w.x * dt / 2, s.w.y * dt / 2, s.w.z * dt / 2, 1).normalize()); } this.sh.setMatrixAt(k, m.compose(s.p, s.q, s.t > 8 ? s.s.clone().multiplyScalar(9 - s.t) : s.s)); });
    if (any) this.sh.instanceMatrix.needsUpdate = true;
  }
}
class Dust { // floating motes that only show up where light falls
  constructor(scene, gfx) {
    const N = 900, p = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) p[i] = Math.random(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.u = { uC: { value: new V3() }, uTp: { value: new V3() }, uTd: { value: new V3(0, 0, -1) }, uTi: { value: 0 }, ...U, h: { value: 700 } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: `uniform vec3 uC,uTp,uTd,uVolMin,uVolInv,uPow;uniform sampler3D uVolA;uniform float uTime,uTi,h;varying vec3 vC;
      void main(){ vec3 B=vec3(11.,3.2,11.); vec3 p=position*B+vec3(sin(uTime*.21+position.y*40.)*.35,uTime*-.035*(.4+position.x),cos(uTime*.17+position.x*50.)*.35);
        vec3 w; w.xz=uC.xz+mod(p.xz-uC.xz,B.xz)-B.xz*.5; w.y=mod(p.y,B.y); vec4 a=texture(uVolA,(w-uVolMin)*uVolInv);
        vec3 t=w-uTp; float d=length(t),k=smoothstep(.86,.97,dot(t/d,uTd))*uTi/(1.+d*d*.35); vC=(a.rgb*uPow*.28+vec3(1.,.88,.7)*k*.5)*smoothstep(5.5,3.,length(w.xz-uC.xz));
        vec4 v=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*v; gl_PointSize=clamp(.011*(.5+position.z)*h/-v.z,1.,7.); }`,
      fragmentShader: 'varying vec3 vC;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(vC*smoothstep(.5,.1,r),1.);}' });
    const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; scene.add(o); this.o = o;
  }
}

// ---- grab beam: a glowing ribbon bent towards the point the player drags ----
export class Beam {
  constructor(scene, color) {
    const n = 28, g = new THREE.BufferGeometry(), p = new Float32Array((n + 1) * 6), ix = []; for (let i = 0; i <= n; i++) { p.set([i / n, -1, 0, i / n, 1, 0], i * 6); if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(ix); this.u = { a: { value: new V3() }, b: { value: new V3() }, c: { value: new V3() }, col: { value: new THREE.Color(color) }, uTime: U.uTime, k: { value: 1 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `uniform vec3 a,b,c;uniform float uTime;varying vec2 q;void main(){float t=position.x;q=position.xy;vec3 p=mix(mix(a,b,t),mix(b,c,t),t),T=normalize(mix(b-a,c-b,t)+1e-4);p+=vec3(sin(t*22.-uTime*17.),cos(t*19.-uTime*13.),sin(t*15.+uTime*11.))*.012*sin(t*3.14);vec3 s=normalize(cross(T,cameraPosition-p)+1e-5);p+=s*position.y*mix(.022,.05,t);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform vec3 col;uniform float uTime,k;varying vec2 q;void main(){float e=1.-abs(q.y);float w=.65+.35*sin(q.x*38.-uTime*26.);gl_FragColor=vec4((col*e*e*1.5+vec3(1.)*pow(e,9.)*.9)*w*k,1.);}` }));
    this.m.frustumCulled = false; this.m.renderOrder = 6; this.m.visible = false; scene.add(this.m);
  }
  set(a, mid, c) { this.u.a.value.copy(a); this.u.b.value.copy(mid); this.u.c.value.copy(c); this.m.visible = true; }
  hide() { this.m.visible = false; }
}

// light shaft under a lamp
export const shaftMat = color => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { col: { value: new THREE.Color(...color) }, uPow: U.uPow }, vertexShader: 'varying vec3 n,v;varying float y;void main(){y=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);v=-p.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 col,uPow;varying vec3 n,v;varying float y;void main(){float f=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(col*uPow*pow(f,2.2)*pow(y,1.7)*.075,1.);}' });
export const glowSprite = (color, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.scale.setScalar(s); return m; };
export const ghostMat = (color, pow = 2.2) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { col: { value: new THREE.Color(color) }, k: { value: 1 } }, vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;gl_Position.z-=.0006*gl_Position.w;}', fragmentShader: `uniform vec3 col;uniform float k;varying vec3 n,v;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),${pow.toFixed(1)});gl_FragColor=vec4(col*(f+.07)*k,1.);}` });
