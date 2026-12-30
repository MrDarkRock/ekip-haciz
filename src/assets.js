// Loads models and textures on demand and keeps them.
import { THREE, patch, mat } from './gfx.js';
import { GLTFLoader, MeshoptDecoder } from '../vendor/lib.js';
import SIZES from './sizes.js';
const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder);
const models = new Map(), texs = new Map(), mats = new Map(), tl = new THREE.TextureLoader();
export const progress = { done: 0, total: 0 };
const track = p => { progress.total++; return p.finally(() => progress.done++); };

export function loadModel(n) {
  if (!models.has(n)) models.set(n, track(gl.loadAsync(new URL(`../assets/models/${n}.glb`, import.meta.url).href).then(g => {
    const s = g.scene; s.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; const m = o.material; if (!m.userData.hz) { if (m.map) m.map.anisotropy = 4; m.envMapIntensity = 0; m.transparent && (m.alphaTest = .4, m.transparent = false, m.depthWrite = true); patch(m); } } });
    s.userData.size = SIZES[n]; models.get(n).v = s; return s;
  })).catch(e => { console.warn('model', n, e); const b = new THREE.Group(); b.add(new THREE.Mesh(new THREE.BoxGeometry(.4, .4, .4), mat({ color: 0x884433 }))); models.get(n).v = b; return b; }));
  return models.get(n);
}
export const loadAll = list => Promise.all([...new Set(list.filter(Boolean))].map(loadModel));
// clone sharing geometry and material; model must be loaded
export function model(n, s = 1) { const p = models.get(n)?.v, g = new THREE.Group(); if (p) { const c = p.clone(); c.scale.multiplyScalar(s); g.add(c); } else loadModel(n).then(p => { const c = p.clone(); c.scale.multiplyScalar(s); g.add(c); }); return g; }
export const size = (n, s = 1) => (SIZES[n] || [.3, .3, .3]).map(v => v * s);

export function tex(n, k) {
  const id = n + '_' + k; if (!texs.has(id)) { let ok; const p = track(new Promise(r => ok = r)), t = tl.load(new URL(`../assets/tex/${id}.webp`, import.meta.url).href, ok, undefined, ok); t.ready = p; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (k === 'diff') t.colorSpace = THREE.SRGBColorSpace; texs.set(id, t); } return texs.get(id);
}
// surface material, uv in metres; tile = metres per repeat
export const TILE = { floral_jacquard: 1.5, dark_paneled_wood: 1.05, herringbone_parquet: 1.9, old_wood_floor: 2, marble_mosaic_tiles: 2.4, ceiling_interior: 2.5, damaged_plaster: 2.6, peeling_painted_wall: 2.4, long_white_tiles: 1.1, old_mosaic_floor: 2, concrete_floor_painted: 2.6, grey_plaster: 3, corrugated_iron: 2.1, concrete_wall_006: 3, factory_wall: 2, rust_coarse_01: 1.6, hangar_concrete_floor: 3, concrete_floor_worn_001: 2.4, metal_plate: 1.2, quatrefoil_jacquard_fabric: .6, dark_wooden_planks: 2 };
export function surf(n, color = [1, 1, 1], o = {}) {
  const id = n + color + JSON.stringify(o); if (!mats.has(id)) { const a = tex(n, 'arm'), m = mat({ map: tex(n, 'diff'), normalMap: tex(n, 'nor'), roughnessMap: a, metalnessMap: a, aoMap: null, roughness: 1, metalness: 1, ...o }); m.color.setRGB(...color); m.userData.tile = TILE[n] || 2; mats.set(id, m); } return mats.get(id);
}
export const surfReady = () => Promise.all([...texs.values()].map(t => t.ready));
