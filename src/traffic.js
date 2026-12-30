import * as THREE from 'three';
import { gltf, bakeGeo } from './hero.js';
import { patch, U } from './env.js';
import { LANES, MED, at, place, origin, locate } from './road.js';
import META from './meta.json';

const mir = (d) => 2 * MED - d;
const COL = ['#f2f2ef', '#f2f2ef', '#d9dbdc', '#8d9196', '#8d9196', '#3a3d41', '#0b0c0e', '#0b0c0e', '#17233f', '#5c0c10', '#7c0f12', '#26415e', '#3e3a33', '#5f6a60', '#a7a39a'];
const TRUCKC = ['#e9e9e6', '#0c3f80', '#8a1014', '#d0a010', '#1d5a3a', '#44484c'];
// w: spawn weight; v: speed range in m/s; fast: may use the left lanes
export const TYPES = {
  a3: { w: 1.5, v: [27, 38], fast: 1 }, civic: { w: 1.7, v: [26, 36], fast: 1 }, crv: { w: 1.3, v: [25, 34], fast: 1 }, tesla: { w: 1.2, v: [28, 38], fast: 1 }, rs6: { w: 0.3, v: [32, 42], fast: 1 }, m3e30: { w: 0.35, v: [25, 33], fast: 1 }, w190: { w: 0.35, v: [25, 32], fast: 1 },
  sprinter: { w: 0.9, v: [24, 31], fast: 0 }, kamaz: { w: 0.35, v: [22, 26], fast: 0 }, truck: { w: 1.0, v: [21, 25], fast: 0 },
};
const LIGHTS = { sprinter: { head: [[-0.82, 0.86, -3.05], [0.82, 0.86, -3.05]] }, kamaz: { head: [[-1.05, 0.75, -6.1], [0.95, 0.75, -6.1]], tail: [[-1.15, 1.2, 6.15], [1.05, 1.2, 6.15]] }, crv: { tail: [[-0.78, 1.05, 2.18], [0.78, 1.05, 2.18]] } };

function truckGeo() { // tractor + curtain-side semi trailer, lofted from rounded rings
  const p = [], n = [], c = [], m = [], ix = []; const push = (x, y, z, nx, ny, nz, col, mt) => { p.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; n.push(nx / l, ny / l, nz / l); c.push(Math.sqrt(col[0]), Math.sqrt(col[1]), Math.sqrt(col[2]), col[3] || 0); m.push(mt[0], mt[1], (mt[2] || 0) / 5, (mt[3] || 0) / 5); return p.length / 3 - 1; };
  const ring = (x0, x1, y0, y1, r, k = 4) => { const o = []; for (const [cx, cy, a0] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]]) for (let i = 0; i <= k; i++) { const a = (a0 + 90 * i / k) * Math.PI / 180; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); } return o; };
  const loft = (st, col, mt) => { let prev = null; const N = st[0][1].length; st.forEach(([z, R], j) => { const cur = R.map(([x, y, a, b]) => push(x, y, z, a, b, 0, col, mt)); if (prev) for (let i = 0; i < N; i++) { const q = (i + 1) % N; ix.push(prev[i], prev[q], cur[q], prev[i], cur[q], cur[i]); } prev = cur; }); for (const [e, s] of [[0, -1], [st.length - 1, 1]]) { const [z, R] = st[e], v = R.map(([x, y]) => push(x, y, z, 0, 0, s, col, mt)); for (let i = 1; i + 1 < v.length; i++) s < 0 ? ix.push(v[0], v[i + 1], v[i]) : ix.push(v[0], v[i], v[i + 1]); } };
  const box = (x0, x1, y0, y1, z0, z1, col, mt, r = 0.02) => loft([[z0, ring(x0, x1, y0, y1, r, 1)], [z1, ring(x0, x1, y0, y1, r, 1)]], col, mt);
  const W = [1, 1, 1, 1], K = [0.02, 0.02, 0.022], GR = [0.25, 0.26, 0.27], GL = [0.015, 0.02, 0.025]; const pm = [0.3, 0.1], km = [0.7, 0], gm = [0.05, 0.3];
  // cab
  loft([[-8.25, ring(-1.18, 1.18, 0.55, 2.1, 0.16)], [-8.18, ring(-1.23, 1.23, 0.45, 2.3, 0.18)], [-7.95, ring(-1.25, 1.25, 0.45, 3.2, 0.2)], [-7.6, ring(-1.25, 1.25, 0.45, 3.72, 0.24)], [-6.9, ring(-1.25, 1.25, 0.45, 3.86, 0.24)], [-6.15, ring(-1.25, 1.25, 0.6, 3.9, 0.22)]], W, pm);
  loft([[-8.235, ring(-1.1, 1.1, 2.0, 2.1, 0.03)], [-8.0, ring(-1.17, 1.17, 2.0, 3.08, 0.08)], [-7.7, ring(-1.17, 1.17, 2.0, 3.1, 0.08)]], GL, gm); for (const q of [-1, 1]) { box(q * 1.255 - 0.012, q * 1.255 + 0.012, 2.05, 2.95, -7.65, -6.95, GL, gm); box(q * 1.45 - 0.1, q * 1.45 + 0.1, 2.0, 2.85, -8.05, -7.9, K, km, 0.05); box(Math.min(q * 0.72, q * 1.12), Math.max(q * 0.72, q * 1.12), 0.78, 1.0, -8.3, -8.2, [0.9, 0.92, 0.95], [0.1, 0.2, 1], 0.04); box(Math.min(q * 1.0, q * 1.2), Math.max(q * 1.0, q * 1.2), 0.66, 0.75, -8.29, -8.2, [0.9, 0.35, 0.02], [0.2, 0, 3], 0.03); box(q * 1.22 - 0.05, q * 1.22 + 0.05, 0.4, 1.05, -5.9, -3.4, GR, [0.5, 0.4]); }
  box(-0.95, 0.95, 1.05, 1.9, -8.29, -8.2, K, [0.4, 0.3], 0.06); for (let i = 0; i < 4; i++) box(-0.9, 0.9, 1.15 + i * 0.19, 1.2 + i * 0.19, -8.32, -8.28, GR, [0.3, 0.8]); box(-1.2, 1.2, 0.35, 0.62, -8.32, -8.0, K, km, 0.05); box(-0.26, 0.26, 0.5, 0.61, -8.34, -8.31, [0.85, 0.85, 0.82], [0.5, 0]);
  // chassis, trailer
  box(-0.45, 0.45, 0.75, 1.15, -7, 8.1, K, km); loft([[-5.75, ring(-1.27, 1.27, 1.28, 3.98, 0.05, 2)], [8.22, ring(-1.27, 1.27, 1.28, 3.98, 0.05, 2)]], W, [0.5, 0]); box(-1.29, 1.29, 1.1, 1.32, -5.76, 8.24, GR, [0.4, 0.7]); box(-1.285, 1.285, 3.9, 4.0, -5.77, 8.24, GR, [0.4, 0.7]);
  for (let z = -4.6; z < 8; z += 1.55) for (const q of [-1, 1]) box(q * 1.274 - 0.008, q * 1.274 + 0.008, 1.3, 3.9, z - 0.03, z + 0.03, [0.12, 0.12, 0.13], [0.6, 0]); for (const q of [-1, 1]) { box(q * 1.2 - 0.03, q * 1.2 + 0.03, 0.5, 1.0, -2.2, 3.2, GR, [0.4, 0.6]); box(Math.min(q * 0.02, q * 1.2), Math.max(q * 0.02, q * 1.2), 1.4, 3.86, 8.21, 8.25, [0.8, 0.8, 0.79, 1], [0.45, 0.1]); box(Math.min(q * 0.72, q * 1.2), Math.max(q * 0.72, q * 1.2), 0.86, 1.04, 8.2, 8.27, [0.35, 0.01, 0.01], [0.25, 0, 2]); box(Math.min(q * 0.55, q * 0.7), Math.max(q * 0.55, q * 0.7), 0.86, 1.04, 8.2, 8.27, [0.6, 0.22, 0.01], [0.25, 0, 3]); box(q * 0.62 - 0.03, q * 0.62 + 0.03, 1.4, 3.86, 8.24, 8.29, GR, [0.3, 0.8]); }
  box(-1.2, 1.2, 0.45, 0.62, 8.1, 8.22, [0.75, 0.05, 0.04], [0.5, 0]); box(-0.26, 0.26, 0.66, 0.77, 8.22, 8.26, [0.85, 0.85, 0.82], [0.5, 0]);
  const wheel = (x, z, id, r = 0.51, w = 0.3) => { const N = 22, s = Math.sign(x); const pr = [[x - s * w, r * 0.95], [x - s * w * 0.9, r], [x - s * 0.03, r], [x, r * 0.94], [x - s * 0.02, r * 0.6]]; let prev = null; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, cy = Math.sin(a), cz = Math.cos(a); const cur = pr.map(([X, R], j) => push(X, 0.51 + cy * R, z + cz * R, j === 0 ? -s : j >= 3 ? s : 0, j < 3 ? cy : 0.001, j < 3 ? cz : 0, K, [0.92, 0, 0, id])); if (prev) for (let j = 0; j + 1 < pr.length; j++) s > 0 ? ix.push(prev[j], prev[j + 1], cur[j + 1], prev[j], cur[j + 1], cur[j]) : ix.push(prev[j], cur[j + 1], prev[j + 1], prev[j], cur[j], cur[j + 1]); prev = cur; } const o = push(x - s * 0.05, 0.51, z, s, 0, 0, [0.45, 0.46, 0.48], [0.4, 0.7, 0, id]); let q = null; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2, v = push(x - s * (i % 2 ? 0.02 : 0.07), 0.51 + Math.sin(a) * r * 0.62, z + Math.cos(a) * r * 0.62, s, 0, 0, i % 2 ? [0.6, 0.61, 0.63] : [0.3, 0.3, 0.32], [0.4, 0.7, 0, id]); if (q !== null) s > 0 ? ix.push(o, v, q) : ix.push(o, q, v); q = v; } };
  for (const q of [-1, 1]) { wheel(q * 1.22, -7.0, 1); wheel(q * 1.24, -3.9, 2, 0.51, 0.6); for (const z of [3.9, 5.2, 6.5]) wheel(q * 1.24, z, 2, 0.51, 0.36); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setAttribute('_mat', new THREE.Float32BufferAttribute(m, 4)); g.setIndex(ix); g.computeBoundingSphere(); return g;
}
META.traffic.truck = { size: [2.58, 4.0, 16.5], fz: -7.0, rz: null, wy: 0.51, r: 0.51, head: [[-0.92, 0.89, -8.3], [0.92, 0.89, -8.3]], tail: [[-0.96, 0.95, 8.27], [0.96, 0.95, 8.27]] };

const TV = `attribute vec4 _mat; attribute vec3 iP; attribute vec4 iL; attribute vec4 iW; varying vec4 vC4, vM4; varying vec3 vPc; varying vec4 vIL; varying vec3 vLp; uniform vec3 uPiv; mat3 wR; `;
const matFor = (key, multi) => patch(new THREE.MeshStandardMaterial({ roughness: 0.4 }), {
  key: 'traf', mask: 0.42, uniforms: { uPiv: { value: new THREE.Vector3(META.traffic[key].fz, multi ? 999 : META.traffic[key].rz, META.traffic[key].wy) } }, vPars: `${TV} attribute vec4 color;`,
  vNormal: `wR=mat3(1.); int wid=int(floor(_mat.a*5.+.5)); if(wid>0){ float a=iW.x, c=cos(a), s=sin(a); wR=mat3(1.,0.,0., 0.,c,s, 0.,-s,c); if(wid==1){ float q=iW.y, cc=cos(q), ss=sin(q); wR=mat3(cc,0.,-ss, 0.,1.,0., ss,0.,cc)*wR; } objectNormal=wR*objectNormal; }`,
  vBegin: `if(wid>0){ float pz=wid==1?uPiv.x:uPiv.y; if(pz>900.) pz=position.z<0.?-3.9:position.z<4.55?3.9:position.z<5.85?5.2:6.5; vec3 pv=vec3(wid==1?sign(position.x)*.75:0.,uPiv.z,pz); transformed=wR*(position-pv)+pv; }`, vEnd: 'vC4=color; vM4=_mat; vPc=iP; vIL=iL; vLp=position;',
  fPars: 'varying vec4 vC4, vM4; varying vec3 vPc; varying vec4 vIL; varying vec3 vLp;',
  post: (f) => f.replace('#include <color_fragment>', 'gAmb*=mix(.4,1.,smoothstep(.02,.8,gRC.z)); { vec3 b=vC4.rgb*vC4.rgb; diffuseColor.rgb=mix(b,b*vPc,vC4.a); }').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor=mix(vM4.r,min(vM4.r,.2),vC4.a); metalnessFactor=vM4.g;')
    .replace('#include <emissivemap_fragment>', '{ int l=int(floor(vM4.b*5.+.5)); if(l==1) totalEmissiveRadiance+=vec3(1.,.97,.92)*(vIL.w*9.); else if(l==2) totalEmissiveRadiance+=vec3(1.,.025,.012)*(vIL.x*8.+vIL.w*.9+.02); else if(l==3) totalEmissiveRadiance+=vec3(1.,.32,.02)*(vLp.x<0.?vIL.y:vIL.z)*9.; }'),
});

export class Traffic {
  constructor(scene) { this.scene = scene; this.cars = []; this.opp = []; this.sets = {}; this.g = new THREE.Group(); scene.add(this.g); this.t = 0; this.density = 1; this.maxOwn = 26; this.maxOpp = 14; this.lod = [26, 70]; this.keys = Object.keys(TYPES); }
  async load() {
    const G = {}; await Promise.all(['ta', 'tb', 'tc'].map(async (f) => { const g = await gltf.loadAsync(`cars/${f}.glb`); g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh) { let n = o; while (n && !/_L\d$/.test(n.name)) n = n.parent; G[n.name] = bakeGeo(o.geometry, o.matrixWorld); } }); })); const t = truckGeo(); G.truck_L0 = G.truck_L1 = G.truck_L2 = t;
    const CAP = 20, ST = 28, pool = (this.pool = new THREE.InstancedInterleavedBuffer(new Float32Array(this.keys.length * 3 * CAP * ST), ST)); pool.setUsage(THREE.DynamicDrawUsage); let slot = 0; // one shared buffer: a single upload per frame for the whole traffic
    for (const k of this.keys) { const mat = matFor(k, k === 'truck'); this.sets[k] = [0, 1, 2].map((l) => { const cap = CAP, base = slot++ * CAP * ST, g = new THREE.BufferGeometry(), src = G[`${k}_L${l}`]; for (const a in src.attributes) g.setAttribute(a, src.attributes[a]); g.setIndex(src.index); const at_ = (n, s, o) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(pool, s, base + o)); at_('iP', 3, 16); at_('iL', 4, 19); at_('iW', 4, 23); const m = new THREE.InstancedMesh(g, mat, cap); m.instanceMatrix = new THREE.InterleavedBufferAttribute(pool, 16, base); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.count = 0; this.g.add(m); return { m, base, n: 0 }; }); }
  }
  half(k) { const s = META.traffic[k].size; return [s[0] / 2 - (k === 'truck' ? 0.02 : 0.09), s[2] / 2 - 0.05]; }
  lightsOf(k) { const m = META.traffic[k], f = LIGHTS[k] || {}; return { head: m.head?.[0] ? m.head : f.head, tail: m.tail?.[0] ? m.tail : f.tail }; }
  pick(slow) { let tot = 0; for (const k of this.keys) tot += TYPES[k].fast || slow ? TYPES[k].w * (slow && !TYPES[k].fast ? 2.4 : 1) : 0; let r = Math.random() * tot; for (const k of this.keys) { const q = TYPES[k].fast || slow ? TYPES[k].w * (slow && !TYPES[k].fast ? 2.4 : 1) : 0; if ((r -= q) <= 0 && q) return k; } return 'civic'; }
  make(s, lane, opp) { const slow = lane >= 2, k = this.pick(slow), T = TYPES[k]; const base = T.v[0] + Math.random() * (T.v[1] - T.v[0]) + (slow ? -2 : 2.5), sp = opp && this.narrow ? 13 : base * (this.pace ?? 1); const c = new THREE.Color((k === 'truck' ? TRUCKC : k === 'sprinter' ? ['#f0f0ee', '#f0f0ee', '#e8e8e4', '#9a9da0', '#1a1c20'] : COL)[(Math.random() * (k === 'truck' ? 6 : k === 'sprinter' ? 5 : COL.length)) | 0]); const h = this.half(k); return { k, s, lane, d: opp ? (this.narrow ? LANES[1] : mir(LANES[lane])) : LANES[lane], v: sp, v0: sp, a: 0, hw: h[0], hl: h[1], col: [c.r, c.g, c.b], brake: 0, ind: 0, indT: 0, spin: 0, psi: 0, vd: 0, w: 0, free: 0, opp, flash: 0, seen: false, nerv: Math.random(), lcT: 3 + Math.random() * 12, tgt: lane, side: 0, wob: Math.random() * 9, L: this.lightsOf(k) }; }
  reset(s, menu = false) { this.cars = []; this.opp = []; this.menu = menu; if (this.off) return; this.fill(s, true, menu ? 40 : 95); }
  fill(s, init = false, from = 95) {
    const mn = this.menu, far = 620, nr = this.narrow, want = Math.round(this.maxOwn * this.density * (mn ? 0.4 : nr ? 0.3 : 1)); let tries = 0; while (this.cars.length < want && tries++ < (init ? 400 : 6)) { const q = mn && !init ? s - 125 : init ? s + from + Math.random() * (far - from) : s + far * (0.86 + Math.random() * 0.3), lane = nr ? 2 : (Math.random() * (mn ? 2 : 4)) | 0; if (!this.cars.some((c) => c.tgt === lane && Math.abs(c.s - q) < c.hl + 14 + (init ? 6 : 9)) && !this.wall(q)) this.cars.push(this.make(q, lane, false)); }
    tries = 0; while (this.opp.length < (nr ? 7 * this.density : this.maxOpp) && tries++ < (init ? 300 : 4)) { const q = init ? s - 60 + Math.random() * 760 : s + 700 + Math.random() * 120, lane = nr ? 1 : (Math.random() * 4) | 0; if (!this.opp.some((c) => c.lane === lane && Math.abs(c.s - q) < c.hl + (nr ? 48 : 26))) this.opp.push(this.make(q, lane, true)); }
  }
  // avoid spawning four cars abreast: there must always be a way through
  wall(q) { const near = this.cars.filter((c) => Math.abs(c.s - q) < c.hl + 11); return new Set(near.map((c) => c.tgt)).size >= 3; }
  update(dt, pl) { // pl: {s, d, v, hw, hl, flash, horn}
    if (this.off) { this.cars.length = this.opp.length = 0; return; }
    this.t += dt; const cs = this.cars; cs.sort((a, b) => a.s - b.s);
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i]; if (c.free > 0) { // knocked loose by a hit
        c.free -= dt; const f = Math.exp(-dt * 0.9); c.v *= f; c.vd *= Math.exp(-dt * 1.6); c.w *= Math.exp(-dt * 1.1); c.psi += c.w * dt; c.d += c.vd * dt; c.s += c.v * dt; c.brake = 1; c.spin -= c.v / 0.34 * dt; const lim = this.narrow ? [-4.4 + c.hw, 4.4 - c.hw] : [-8.3 + c.hw, 9.7 - c.hw]; if (c.d < lim[0]) { c.d = lim[0]; c.vd = Math.abs(c.vd) * 0.3; } if (c.d > lim[1]) { c.d = lim[1]; c.vd = -Math.abs(c.vd) * 0.3; } if (c.free <= 0) c.free = c.v > 2 ? 0.5 : 1e9; continue; }
      let gap = 1e9, vl = c.v0; const see = (o, os, ohl, od, ohw, ov) => { const g = os - c.s - ohl - c.hl; if (os > c.s && g < gap && Math.abs(od - c.d) < ohw + c.hw + 0.25) { gap = Math.max(0.5, g); vl = ov; } };
      for (let j = i + 1; j < cs.length && cs[j].s < c.s + 160; j++) { const o = cs[j]; see(o, o.s, o.hl, o.d, o.hw, o.v); if (o.tgt === c.tgt && Math.abs(o.d - c.d) > 1) { const g = o.s - c.s - o.hl - c.hl; if (g < gap && g > -2) { gap = Math.max(1, g); vl = o.v; } } } see(pl, pl.s, pl.hl, pl.d, pl.hw, pl.v);
      const Tm = 1.15 + c.nerv * 0.5, sst = 3 + Math.max(0, c.v * Tm + c.v * (c.v - vl) / (2 * Math.sqrt(1.4 * 2.6))); let a = 1.4 * (1 - (c.v / c.v0) ** 4 - (gap < 200 ? (sst / gap) ** 2 : 0)); a = Math.max(-8, a); c.a += (a - c.a) * Math.min(1, dt * 6); c.v = Math.max(0, c.v + c.a * dt); c.s += c.v * dt; const wantB = c.a < -0.9 ? 1 : c.a > -0.4 ? 0 : c.brake; c.brake = wantB; c.spin = (c.spin - c.v / 0.34 * dt) % 6.28318;
      // lane changes
      const settled = Math.abs(c.d - LANES[c.tgt]) < 0.15; c.flash = Math.max(0, c.flash - dt); c.lcT -= dt; const slowTruck = !TYPES[c.k].fast;
      if (settled) { c.lane = c.tgt; if (c.indT <= 0) c.ind = 0; }
      const behind = c.s - pl.s, same = Math.abs(pl.d - c.d) < 1.6; if (pl.flash && same && behind > 6 && behind < 110 && !slowTruck && c.nerv < 0.8) c.yield_ = 1.0; c.yield_ = Math.max(0, (c.yield_ || 0) - dt);
      if (settled && c.ind === 0 && (c.lcT <= 0 || (c.yield_ && c.yield_ < 0.7))) { const block = gap < 45 && vl < c.v0 - 2; const opts = c.yield_ ? [1, -1] : block ? [-1, 1] : c.lane < 2 && Math.random() < 0.4 ? [1] : []; c.lcT = 4 + Math.random() * 10; for (const o of opts) { const L = c.lane + o; if (this.narrow || L < (slowTruck ? 2 : 0) || L > (this.menu ? 1 : 3)) continue; if (this.clear(c, L, pl)) { c.ind = o; c.indT = 1.25 + Math.random() * 0.5; c.want = L; break; } } }
      if (c.ind && settled && c.indT > 0) { c.indT -= dt; if (c.indT <= 0) { if (this.clear(c, c.want, pl)) { c.tgt = c.want; c.indT = -1; } else c.ind = 0; } }
      const dd = LANES[c.tgt] + Math.sin(this.t * 0.35 + c.wob) * 0.14 - c.d, vmax = slowTruck ? 0.95 : 1.35; const td = Math.max(-vmax, Math.min(vmax, dd * 0.95)); c.vd += (td - c.vd) * Math.min(1, dt * 2.2); c.d += c.vd * dt; c.psi = Math.atan2(c.vd, Math.max(8, c.v));
      // drivers get nervous when somebody dives past
      if (c.fear > 0) { c.fear -= dt; c.d += Math.sin(c.fear * 9) * 0.25 * dt * c.fearDir; }
    }
    for (const c of this.opp) { c.s -= c.v * dt; c.spin = (c.spin - c.v / 0.34 * dt) % 6.28318; }
    this.cars = cs.filter((c) => c.s > pl.s - 130 && c.s < pl.s + 900); this.opp = this.opp.filter((c) => c.s > pl.s - 90); this.fill(pl.s);
  }
  clear(c, L, pl) { const d = LANES[L]; for (const o of this.cars) { if (o === c) continue; if (Math.abs(o.d - d) < o.hw + c.hw + 0.5 || o.tgt === L) { const g = o.s - c.s; if (g > 0 ? g < o.hl + c.hl + 9 + Math.max(0, c.v - o.v) * 2 : -g < o.hl + c.hl + 7 + Math.max(0, o.v - c.v) * 3) return false; } } const g = c.s - pl.s; if (Math.abs(pl.d - d) < 3 && g > -14 && g < 12 + Math.max(0, pl.v - c.v) * (c.nerv > 0.9 ? 1.3 : 2.4)) return false; return true; }
  render(camPos, camS, night, glow, decal) {
    for (const k in this.sets) for (const l of this.sets[k]) l.n = 0; const M = (this.m4 ??= new THREE.Matrix4()), q = (this.q ??= new THREE.Quaternion()), e = (this.e ??= new THREE.Euler(0, 0, 0, 'YXZ')), v = (this.v ??= new THREE.Vector3()), one = (this.one ??= new THREE.Vector3(1, 1, 1)); const blink = this.t % 0.72 < 0.4 ? 1 : 0;
    const all = this.all ??= []; all.length = 0; for (const c of this.cars) all.push(c); for (const c of this.opp) all.push(c);
    for (const c of all) {
      const f = place(c.s, c.d, 0, v), dist = Math.hypot(v.x - camPos.x, v.z - camPos.z); c.dist = dist; if (dist > 760) continue; const tun = locate(c.s).seg.id === 'tunnel'; const on = night || tun ? 1 : c.k === 'tesla' || c.k === 'a3' || c.k === 'truck' ? 0.35 : 0; e.set(Math.atan(f.sl) * (c.opp ? -1 : 1) + (c.brake && !c.free ? -0.008 : 0), -(f.th + c.psi) + (c.opp ? Math.PI : 0), -(c.vd || 0) * 0.008); q.setFromEuler(e); M.compose(v, q, one);
      const big = c.k === 'truck' || c.k === 'kamaz'; const lv = dist < this.lod[0] * (big ? 1.4 : 1) ? 0 : dist < this.lod[1] * (big ? 1.4 : 1) ? 1 : 2; const S = this.sets[c.k][lv]; if (S.n >= 20) continue; const A = this.pool.array, i = S.base + S.n++ * 28; M.toArray(A, i); A[i + 16] = c.col[0]; A[i + 17] = c.col[1]; A[i + 18] = c.col[2]; const hz = c.free > 0 ? blink : 0; A[i + 19] = c.brake ? 1 : 0; A[i + 20] = c.ind < 0 || hz ? blink : 0; A[i + 21] = c.ind > 0 || hz ? blink : 0; A[i + 22] = on; A[i + 23] = c.spin; A[i + 24] = -(c.vd || 0) * 0.02;
      const F = c.opp ? -1 : 1; if (glow) { const cy = Math.cos(e.y), sy = Math.sin(e.y); const P = (p) => [v.x + p[0] * cy + p[2] * sy, v.y + p[1], v.z - p[0] * sy + p[2] * cy]; const facing = (c.s - camS) * F; const faceTail = facing > 0; const LS = faceTail ? c.L.tail : c.L.head;
        if (LS) for (const p of LS) { const w = P(p); if (faceTail) { const I = c.brake ? 1 : on * 0.24; if (I > 0.02) glow(w, [I * 1.0, I * 0.03, I * 0.015], (c.brake ? 0.72 : 0.42) * (big ? 1.2 : 1), dist, 0.7); } else if (on > 0.3) { const dip = night || tun ? 0.26 + 0.3 * Math.exp(-dist / 40) : 1; glow(w, [on * dip, on * 0.95 * dip, on * 0.86 * dip], night || tun ? 0.62 : 0.4, dist, 0.7); } if (faceTail ? (c.ind || hz) && blink : 0) { const sd = Math.sign(p[0]); if (hz || sd === c.ind) glow(w, [1, 0.33, 0.03], 0.75, dist, 0.6); } }
        if (decal) { decal.ao(v, e.y, c.hw, c.hl, f.sl); if (on === 1 && dist < 260) decal.beam(P([0, 0, -c.hl]), e.y, night ? 1 : 0.4, big); if (c.brake && (night || tun) && dist < 140) decal.red(P([0, 0, c.hl]), e.y); } }
    }
    for (const k in this.sets) for (const l of this.sets[k]) { l.m.count = l.n; l.m.visible = l.n > 0; } this.pool.needsUpdate = true;
  }
}
