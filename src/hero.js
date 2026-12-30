import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { patch, keepAlpha } from './env.js';
import META from './meta.json';
import { carById } from './cars.js';

export const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// undo quantisation and bake the node transform so every vertex is in car space (metres)
export function bakeGeo(g, mtx) {
  const p = g.attributes.position, n = p.count, a = new Float32Array(n * 3), v = new THREE.Vector3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mtx); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) if (k !== 'position') o.setAttribute(k, g.attributes[k]); o.setAttribute('position', new THREE.BufferAttribute(a, 3)); o.setIndex(g.index); o.computeBoundingSphere(); return o;
}
const FALL = { m5: { head: [[-0.72, 0.68, -2.15], [0.72, 0.68, -2.15]], tail: [[-0.74, 0.88, 2.26], [0.74, 0.88, 2.26]] }, m720s: { head: [[-0.72, 0.6, -1.95], [0.72, 0.6, -1.95]] } };
const cache = new Map();
// rear number plates: height of the middle, and whether a blank plate of the model has to be covered
const PLATE = { m3e30: [0.63], m3e46: [0.81], m3gt2: [0.76], m5e60: [0.82, 1], m5: [0.8], m4: [0.78], m4adro: [0.76, 1], m5g90: [0.79], m3cs: [0.79], w190: [0.7], amggt63: [0.56], r8: [0.655, 1], rs6: [0.76], rsetron: [0.745], gt3rs: [0.53], f458: [0.63], aventador: [0.42], m720s: [0.5], c110: [0.395, 1], gtr: [0.59], rx7: [0.48], lc500: [0.47], camaro: [0.65, 1], c8: [0.665, 1], ghost: [0.8] };
let plateMat = null;
function plate(body, y, big) {
  if (!plateMat) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1040; c.height = 224; g.fillStyle = '#e9eae6'; g.fillRect(0, 0, 1040, 224); g.strokeStyle = '#111'; g.lineWidth = 9; g.beginPath(); g.roundRect(9, 9, 1022, 206, 20); g.stroke(); g.fillStyle = '#0a3a9a'; g.beginPath(); g.roundRect(14, 14, 98, 196, [15, 0, 0, 15]); g.fill(); g.fillStyle = '#fff'; g.font = '700 54px Arial'; g.textAlign = 'center'; g.fillText('TR', 63, 192); g.fillStyle = '#101113'; g.font = '700 176px "Arial Narrow", Arial'; g.textBaseline = 'middle'; g.fillText('34 MKS 09', 578, 122, 880);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const P = (o, key) => patch(new THREE.MeshStandardMaterial(o), { mask: 0, live: 1, key }); plateMat = [P({ map: t, roughness: 0.38 }, 'hplate'), P({ color: 0x0a0a0b, roughness: 0.5 }, 'hs')];
  }
  const R = new THREE.Raycaster(), at = (x, h) => { R.set(new THREE.Vector3(x, h, 6), new THREE.Vector3(0, 0, -1)); return R.intersectObject(body, true)[0]?.point.z ?? -9; }; body.updateMatrixWorld(true); const row = (h) => Math.max(...[-0.2, -0.1, 0, 0.1, 0.2].map((x) => at(x, h))), a = row(y + 0.05), b = row(y - 0.05), m = row(y); if (Math.max(a, b, m) < 0) return;
  const tilt = Math.max(-0.5, Math.min(0.5, Math.atan2(b - a, 0.1))), z = Math.max((a + b) / 2, m) + 0.012, M = new THREE.Matrix4().makeRotationX(-tilt).setPosition(0, y, z), put = (geo, mat, dz) => { const o = new THREE.Mesh(geo.translate(0, 0, dz).applyMatrix4(M), mat); o.receiveShadow = true; o.userData.cls = 'plate'; body.add(o); };
  put(new THREE.BoxGeometry(big ? 0.55 : 0.535, big ? 0.185 : 0.124, 0.014), plateMat[1], 0); put(new THREE.PlaneGeometry(0.52, 0.112), plateMat[0], 0.0085);
}

export class Hero {
  constructor(scene) { this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.tilt); this.tilt.add(this.body); this.fork = new THREE.Group(); this.q = new THREE.Vector3(); scene.add(this.root); this.id = null; this.lights = 0; this.brake = 0; this.wheelA = [0, 0]; this.susp = [0, 0, 0, 0]; }
  mats(id) {
    const T = carById(id).trim, RM = T.rim ?? [0x8d9196, 0.28, 0.85];
    const P = (o) => new THREE.MeshPhysicalMaterial(o), S = (o) => new THREE.MeshStandardMaterial(o), O = { mask: 0, live: 1, fColor: 'gAmb*=mix(.42,1.,smoothstep(.02,.75,gRC.z));' };
    const flake = { ...O, key: 'paint', vPars: 'varying vec3 vOp;', vEnd: 'vOp=position;', fPars: 'varying vec3 vOp; float hf(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }', fRough: '{ float ds=length(vWP-cameraPosition); float fl=hf(floor(vOp*900.)); diffuseColor.rgb*=1.+(fl-.5)*.35*smoothstep(7.,2.,ds); float nv=saturate(abs(dot(normalize(vNormal),normalize(vViewPosition)))); float lu=dot(diffuseColor.rgb,vec3(.3,.6,.1)); diffuseColor.rgb*=mix(mix(.42,.86,smoothstep(.35,.75,lu)),1.04,pow(nv,.65)); }', fLight: 'clearcoatRadiance*=1.65; radiance*=1.25;' };
    const bars = { fEmissive: 'totalEmissiveRadiance*=.16+1.5*pow(.5+.5*sin(gRC.z*150.),5.);' };
    const m = {
      paint: patch(P({ color: 0x777777, metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.03 }), flake), gloss: patch(P({ color: 0x050506, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.05 }), { ...O, key: 'hgl' }), matte: patch(S({ color: 0x0c0c0d, roughness: 0.75 }), { ...O, key: 'hs' }), chrome: patch(S({ color: 0xc8cbd0, roughness: 0.12, metalness: 1 }), { ...O, key: 'hs' }), satin: patch(S({ color: 0x3c3e42, roughness: 0.38, metalness: 0.8 }), { ...O, key: 'hs' }), mirror: patch(S({ color: 0xbfc4ca, roughness: 0.03, metalness: 1 }), { ...O, key: 'hs' }), interior: patch(S({ color: 0x141416, roughness: 0.8, side: THREE.DoubleSide }), { ...O, key: 'hsd' }),
      rim: patch(S({ color: RM[0], roughness: RM[1], metalness: RM[2] }), { ...O, key: 'hs' }), tire: patch(S({ color: 0x0b0b0c, roughness: 0.92 }), { ...O, key: 'hs' }), disc: patch(S({ color: 0x74777b, roughness: 0.35, metalness: 0.9 }), { ...O, key: 'hs' }), caliper: patch(S({ color: T.cal ?? 0xa80d10, roughness: 0.4 }), { ...O, key: 'hs' }), amber: patch(S({ color: 0x8a3b02, roughness: 0.2 }), { ...O, key: 'hs' }),
      head: patch(S({ color: 0xbfc6cc, roughness: 0.15, metalness: 0.4, emissive: 0xdfeaff, emissiveIntensity: 0 }), { ...O, key: 'hs' }), tail: patch(S({ color: 0x4a0305, roughness: 0.1, emissive: 0xff0b05, emissiveIntensity: 0 }), { ...O, ...bars, key: 'htl' }), lensred: patch(S({ color: 0x3a0305, roughness: 0.08, emissive: 0xff0b05, emissiveIntensity: 0 }), { ...O, key: 'hs' }),
    };
    const glass = (op, col) => { const g = patch(S({ color: 0x000000, roughness: 0.03, metalness: 0, transparent: true, opacity: op, envMapIntensity: 1 }), { ...O, key: 'hglass', blend: true, fOut: '{ float fr=pow(1.-saturate(dot(geometryNormal,geometryViewDir)),4.); gl_FragColor.a=mix(opacity,1.,fr*.6); }' }); keepAlpha(g); g.blendSrc = THREE.OneFactor; g.userData.op = op; return g; };
    m.glass = glass(T.glass ?? 0.62); m._col = (q) => patch(S({ color: q.color.clone(), roughness: q.roughness, metalness: q.metalness }), { ...O, key: 'hs' }); m.lens = glass(0.12); m.lens.depthWrite = false; m._tex = (cls, map) => { const o = { map, roughness: 0.6 }; if (cls === 'paint') return patch(P({ map, metalness: 0.2, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03 }), flake); if (cls === 'rim') Object.assign(o, { metalness: 0.7, roughness: 0.35 }); if (cls === 'gloss' || cls === 'grille') o.roughness = 0.3; if (cls === 'tire') o.roughness = 0.92; if (cls === 'disc') Object.assign(o, { metalness: 0.8, roughness: 0.4 }); if (cls === 'head') Object.assign(o, { roughness: 0.2, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0 }); if (cls === 'tail') Object.assign(o, { roughness: 0.2, emissiveMap: map, emissive: 0xff2a1a, emissiveIntensity: 0 }); return patch(S(o), { ...O, key: 'hst' + cls }); };
    return m;
  }
  async load(id) {
    if (this.id === id) return; const token = (this.token = {}); let C = cache.get(id);
    if (!C) {
      const g = await gltf.loadAsync(`cars/${id}.glb`); const ms = this.mats(id), body = new THREE.Group(), wheels = [], cal = []; g.scene.updateMatrixWorld(true); const made = new Map();
      const take = (src, dst, pivot) => { const inv = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z); src.traverse((o) => { if (!o.isMesh) return; const nm = o.material.name || 'matte', raw = nm.split('_')[0], isT = raw.startsWith('tex') || !!o.material.map, cls = raw.replace(/^tex/, ''); let mat = made.get(nm); if (!mat) { const map = o.material.map; mat = cls === 'col' ? ms._col(o.material) : isT && map ? ms._tex(cls, map) : ms[cls] || ms.matte; mat.name = cls || 'tex'; if (map) map.anisotropy = 4; if (isT && o.material.transparent && cls === 'lens') mat = ms.lens; made.set(nm, mat); }
        const m = new THREE.Mesh(bakeGeo(o.geometry, inv.clone().multiply(o.matrixWorld)), mat); m.receiveShadow = cls !== 'glass'; m.castShadow = ['paint', 'glass', 'tire', 'rim', 'matte', ''].includes(cls); if (mat.transparent) m.renderOrder = cls === 'lens' ? 21 : 20; m.userData.cls = cls; dst.add(m); }); };
      const find = (n) => { let r = null; g.scene.traverse((o) => { if (o.name === n) r = o; }); return r; };
      take(find('body'), body, new THREE.Vector3()); const wm = META.hero[id].wheels; for (const k of Object.keys(wm)) { const c = new THREE.Vector3(...wm[k].c), hub = new THREE.Group(), spin = new THREE.Group(); hub.position.copy(c); hub.add(spin); const w = find('wheel_' + k); take(w, spin, c); const q = find('caliper_' + k); if (q) take(q, hub, c); hub.userData = { spin, r: wm[k].r, c, w: wm[k].w }; wheels.push(hub); }
      const st = META.hero[id].steer; let fork = null; if (st) { const p = new THREE.Vector3(...st.p); fork = new THREE.Group(); fork.position.copy(p); take(find('fork'), fork, p); wheels[0].position.sub(p); fork.add(wheels[0]); fork.userData.axis = new THREE.Vector3(0, Math.cos(st.rake), Math.sin(st.rake)); }
      if (!st && PLATE[id]) plate(body, ...PLATE[id]); C = { ms, body, wheels, fork, made: [...made.values()], orig: null }; cache.set(id, C);
    } else { cache.delete(id); cache.set(id, C); }
    if (this.token !== token) return; this.C && (this.body.remove(this.C.body), this.C.wheels.forEach((w) => this.tilt.remove(w)), this.C.fork && this.tilt.remove(this.C.fork)); this.C = C; this.id = id; this.evict(); this.body.add(C.body); C.wheels.forEach((w, i) => { if (!(C.fork && i === 0)) this.tilt.add(w); }); if (C.fork) this.tilt.add(C.fork); this.bike = !!C.fork; this.tilt.rotation.set(0, 0, 0); this.tilt.position.set(0, 0, 0); this.meta = META.hero[id]; this.rear = this.bike ? [1] : [2, 3]; this.rearR = C.wheels[this.rear[0]].userData.r; const F = FALL[id]; this.headPos = (this.meta.head[0] ? this.meta.head : F.head).map((v) => new THREE.Vector3(...v)); this.tailPos = (this.meta.tail[0] ? this.meta.tail : F.tail).map((v) => new THREE.Vector3(...v)); this.half = [this.meta.size[0] / 2 - 0.08, this.meta.size[2] / 2 - 0.05]; this.repair();
  }
  // keep the last few cars in graphics memory, throw the rest away
  evict() { for (const [k, C] of cache) { if (cache.size <= 4) break; if (C === this.C) continue; cache.delete(k); for (const r of [C.body, ...C.wheels, ...(C.fork ? [C.fork] : [])]) r.traverse((o) => o.geometry?.dispose()); for (const m of C.made) { m.map?.dispose(); m.dispose(); } } }
  paint(hex) { const c = new THREE.Color(hex); this.hex = hex; for (const m of [...this.C.made, this.C.ms.paint]) if (m.name === 'paint' || m === this.C.ms.paint) { m.color.copy(c); const l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1; m.metalness = l > 0.6 ? 0.05 : 0.3; m.roughness = l > 0.6 ? 0.5 : 0.4; } }
  // push body panels in around a contact point (car space), only runs at the moment of a hit
  dent(px, pz, dx, dz, amt, rad = 1.1) {
    if (this.bike) return;
    const C = this.C; if (!C.orig) C.orig = new Map(); const py = 0.6;
    C.body.children.forEach((m) => { const cl = m.userData.cls; const p = m.geometry.attributes.position, a = p.array; if (!C.orig.has(m)) C.orig.set(m, a.slice()); let ch = false; for (let i = 0; i < a.length; i += 3) { const x = a[i] - px, y = a[i + 1] - py, z = a[i + 2] - pz, r2 = (x * x + y * y * 0.8 + z * z) / (rad * rad); if (r2 > 1) continue; const f = (1 - r2) ** 2 * amt, w = 0.65 + 0.5 * Math.sin(a[i] * 13 + a[i + 1] * 17) * Math.sin(a[i + 2] * 11 + a[i + 1] * 7); a[i] += dx * f * w; a[i + 2] += dz * f * w; a[i + 1] -= f * 0.12 * w; ch = true; } if (ch) p.needsUpdate = true; });
  }
  repair() { const o = this.C?.orig; if (!o) return; o.forEach((a, m) => { m.geometry.attributes.position.array.set(a); m.geometry.attributes.position.needsUpdate = true; }); this.C.orig = null; }
  setLights(on, brake) { const C = this.C; const all = [...C.made, C.ms.tail, C.ms.head, C.ms.lensred]; for (const m of all) { if (m.name === 'head' || m === C.ms.head) m.emissiveIntensity = on ? 7 : 1.6; else if (m.name === 'tail' || m === C.ms.tail) m.emissiveIntensity = brake ? 9 : on ? 1.7 : 0.05; else if (m.name === 'lensred' || m === C.ms.lensred) m.emissiveIntensity = brake ? 2.4 : on ? 0.4 : 0; } }
  setInside(v) { for (const m of this.C.made) if (m.name === 'glass') { m.opacity = v ? 0.05 : m.userData.op; } }
  // p: physics; spin angles integrate wheel speed
  // a motorcycle: pitch about the wheel that stays on the ground, then lean about the line where the tyres touch the road
  poseBike(p, dt) {
    const W = this.C.wheels, th = p.th ?? 0, z0 = th >= 0 ? W[1].userData.c.z : W[0].userData.c.z, lean = p.lean ?? 0, wob = (p.wob ?? 0) * Math.sin((this.wt = (this.wt || 0) + dt * 48)); const cT = Math.cos(th), sT = Math.sin(th), dive = p.F ? Math.max(-1, Math.min(1, p.pitch / 9.81)) : 0, r = W[1].userData.w * 0.4 * (1 - Math.cos(lean));
    const T = this.tilt; T.rotation.set(th + dive * 0.022, 0, -lean - wob * 0.03, 'ZYX'); const py = z0 * sT, pz = z0 - z0 * cT; T.position.set(Math.sin(lean) * py, Math.cos(lean) * py + r * 0 - 0.004 * Math.abs(dive), pz); this.bumpT = (this.bumpT || 0) * 0.8 + (Math.random() - 0.5) * 0.0012 * Math.min(1, p.vx / 60); this.bump = (this.bump || 0) + (this.bumpT - (this.bump || 0)) * 0.35; this.body.position.set(0, this.bump, 0);
    this.wheelA[0] = (this.wheelA[0] - (p.wf || 0) * dt) % 6.28318; this.wheelA[1] = (this.wheelA[1] - (p.wr || 0) * dt) % 6.28318; W.forEach((w, i) => { w.userData.spin.rotation.x = this.wheelA[i]; }); this.C.fork.quaternion.setFromAxisAngle(this.C.fork.userData.axis, -(p.delta || 0) + wob * 0.12);
  }
  pose(p, dt, rough = 0) {
    if (this.bike) return this.poseBike(p, dt);
    const F = p.F, sp = p.spec, acc = F ? Math.max(-1.3, Math.min(1.1, p.pitch * sp.L / (sp.m * sp.h * 9.81))) : 0, lat = Math.max(-1.7, Math.min(1.7, p.roll / 9.81)); const pit = F ? acc * F.pitch * 0.0118 : 0, rol = F ? lat * F.roll * 0.0122 : 0; this.bumpT = (this.bumpT || 0) * 0.8 + (Math.random() - 0.5) * 0.0011 * Math.min(1, p.vx / 60) * (1 + rough * 14); this.bump = (this.bump || 0) + (this.bumpT - (this.bump || 0)) * 0.35; this.body.rotation.set(pit, 0, rol); this.body.position.set(0, this.bump - Math.abs(rol) * 0.12, 0);
    this.wheelA[0] = (this.wheelA[0] - p.wf * dt) % 6.28318; this.wheelA[1] = (this.wheelA[1] - p.wr * dt) % 6.28318; this.C.wheels.forEach((w, i) => { w.userData.spin.rotation.x = this.wheelA[i >> 1]; if (i < 2) w.rotation.y = -p.delta; });
  }
}
