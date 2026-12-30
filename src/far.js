// The land beyond the road: 6 km of hills, woods, fields and villages all around, cut out where the detailed road scenery stands.
import * as THREE from 'three';
import { CH, MED, at, origin } from './road.js';
import { U, COMMON, patch } from './env.js';
import { rng } from './geo.js';
import { T, M } from './materials.js';
import { houseMat, houseMesh } from './houses.js';

const FT = 16384, N = 512, NEAR = 3700; // size of the repeating tile (m), its samples, how far single trees and houses are drawn
// a: height of the ranges (m); f: share of woods; g, w: colours of meadow and wood; c: colours of the fields, k: how much is farmed; v: villages; roof: walls and roofs; city: blocks of flats everywhere
const ZONE = {
  highway: { a: 430, f: 0.50, g: [0.205, 0.215, 0.075], w: [0.050, 0.078, 0.026], c: [[0.33, 0.255, 0.115], [0.150, 0.170, 0.055]], k: 0.8, v: 1, tall: 1 },
  bolu: { a: 1150, f: 0.30, g: [0.150, 0.185, 0.066], w: [0.034, 0.060, 0.024], c: [[0.2, 0.2, 0.08], [0.13, 0.17, 0.05]], k: 0.2, v: 0.7 },
  ova: { a: 620, f: 0.80, g: [0.330, 0.270, 0.140], w: [0.085, 0.088, 0.036], c: [[0.39, 0.30, 0.155], [0.25, 0.180, 0.105]], k: 1, v: 0.7 },
  a9: { a: 260, f: 0.52, g: [0.125, 0.180, 0.052], w: [0.036, 0.064, 0.024], c: [[0.36, 0.28, 0.12], [0.120, 0.165, 0.045]], k: 1, v: 1 },
  a7: { a: 520, f: 0.44, g: [0.130, 0.185, 0.056], w: [0.034, 0.062, 0.024], c: [[0.34, 0.27, 0.115], [0.120, 0.170, 0.050]], k: 0.8, v: 1 },
  city: { a: 210, f: 0.72, g: [0.14, 0.15, 0.08], w: [0.045, 0.07, 0.03], c: [[0.2, 0.19, 0.15], [0.16, 0.16, 0.12]], k: 0.3, v: 0, city: 1 },
  a5: { a: 230, f: 0.62, g: [0.13, 0.17, 0.06], w: [0.036, 0.064, 0.024], c: [[0.2, 0.19, 0.15], [0.14, 0.16, 0.08]], k: 0.4, v: 0, city: 1 },
};
const LAND = /* glsl */`
uniform sampler2D tL; uniform vec2 uFO; uniform vec4 uFA; uniform vec2 uFN;
vec4 land(vec2 p,float l){ return textureLod(tL,p/${FT}.,l); }
float farAmp(float r){ return uFA.x*smoothstep(500.,4600.,r)+16.; }
float farH(vec2 p,float r,float l){ return uFA.y-24.*(1.-smoothstep(640.,1700.,r))+land(p,l).r*farAmp(r)+(land(p*7.3+300.,l+1.).r-.4)*46.*smoothstep(620.,1300.,r); }
// 1 outside the strip that the road scenery covers
float farOut(vec2 g,float m){ vec3 q=roadCoord(vec3(g.x,uPP.y,g.y)); float w=(q.x>uTun.x-40.&&q.x<uTun.y+40.?270.:610.)+m; return abs(q.y-(${MED.toFixed(1)}))<w&&q.x>uFN.x-m&&q.x<uFN.y+m?0.:1.; }
`;
export class Far {
  constructor(scene, quad) { this.scene = scene; this.quad = quad; this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g); this.id = null; this.prime = 2; this.u = { tL: { value: null }, uFO: { value: new THREE.Vector2() }, uFA: { value: new THREE.Vector4() }, uFN: { value: new THREE.Vector2(0, 0) }, uG: { value: new THREE.Color() }, uW: { value: new THREE.Color() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uFK: { value: new THREE.Vector4() } }; }
  async load() {
    const b = await (await fetch('far/land.bin')).arrayBuffer(), h = new Uint16Array(b, 0, N * N), q = new Uint8Array(b, N * N * 2), d = new Uint16Array(N * N * 4), H = THREE.DataUtils.toHalfFloat, by = Array.from({ length: 256 }, (_, i) => H(i / 255)); this.vil = q.subarray(N * N, N * N * 2);
    for (let i = 0; i < N * N; i++) { d[i * 4] = H(h[i] / 65535); d[i * 4 + 1] = by[q[i]]; d[i * 4 + 2] = by[this.vil[i]]; d[i * 4 + 3] = by[q[N * N * 2 + i]]; }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; this.u.tL.value = t; this.ground(); this.woods(); this.villages();
  }
  ground() {
    const u = { ...this.u, tN: { value: T.noise } }; this.mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.97 }), {
      key: 'farland', snow: [0.4, 0.8], uniforms: u, vPars: COMMON + LAND + 'varying float vR;', vBegin: '{ vec2 g=(modelMatrix*vec4(position.x,0.,position.z,1.)).xz; float c=length(modelMatrix[0].xyz), r=distance(g,uPP.xz); vR=r; transformed.y=farH(g+uFO,r,log2(max(c,33.)/32.)); vec2 e=abs(g-uPP.xz); if(c>90.&&max(e.x,e.y)<1500.) transformed.y-=90.; }',
      fPars: `${LAND} uniform sampler2D tN; uniform vec3 uG,uW,uC1,uC2; uniform vec4 uFK; varying float vR; float fh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } vec3 fN;`,
      fColor: `if(farOut(vWP.xz,0.)<.5) discard; { vec2 p=vWP.xz+uFO; float l=clamp(log2(fwidth(p.x)+fwidth(p.y))-5.,0.,4.), A=farAmp(vR); vec4 L=land(p,l); float n1=texture2D(tN,p/900.).r,n2=texture2D(tN,p/210.).g,n3=texture2D(tN,p/47.).b;
        float e=34.*exp2(l); fN=normalize(vec3((land(p-vec2(e,0.),l).r-land(p+vec2(e,0.),l).r)*A,2.*e,(land(p-vec2(0.,e),l).r-land(p+vec2(0.,e),l).r)*A)); float st=1.-fN.y;
        vec3 c=uG*(.72+.38*n1+.24*n2); { vec2 q=vec2(p.x+p.y*.23,p.y-p.x*.17)/vec2(260.,170.); q+=.10*vec2(n1,n2); vec2 id=floor(q), f=fract(q); float a=fh(id), b=fh(id.yx+7.); vec3 fc=mix(uC1,uC2,step(.5,a))*(.72+.5*b); vec2 bd=min(f,1.-f)*vec2(260.,170.); float ed=smoothstep(3.,9.+vR*.004,min(bd.x,bd.y)); fc=mix(uW*1.5,fc,ed); c=mix(c,fc,uFK.y*step(a*.6+b*.4,.78)*smoothstep(.11,.03,st)); }
        float wd=smoothstep(uFK.x-.05,uFK.x+.05,L.g+(n2-.5)*.22+(n3-.5)*.12); c=mix(c,uW*(.62+.55*n3+.35*n2),wd); c=mix(c,vec3(.30,.27,.225)*(.7+.5*n2),smoothstep(.30,.46,st+(n3-.5)*.16)*.8);
        float v=max(smoothstep(.45,.75,L.b)*uFK.z,uFK.w*(1.-wd*.7)); float hh=fh(floor(p/19.)); c=mix(c,mix(vec3(.30,.27,.23),mix(vec3(.46,.42,.36),vec3(.36,.17,.11),step(.5,fract(hh*7.))),step(.42,hh)),v*.62*smoothstep(900.,1500.,vR)); diffuseColor.rgb=c*mix(.55,1.12,L.a);
        totalEmissiveRadiance+=mix(vec3(1.,.62,.28),vec3(1.,.86,.66),fract(hh*13.))*step(.80,hh)*v*smoothstep(.35,1.,uNight)*(1.5+.0011*vR); }`,
      fNormal: 'normal=normalize((viewMatrix*vec4(fN,0.)).xyz);',
    });
    const grid = (n) => { const g = new THREE.BufferGeometry(), p = [], i = []; for (let z = 0; z <= n; z++) for (let x = 0; x <= n; x++) p.push(x - n / 2, 0, z - n / 2); for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const a = z * (n + 1) + x; i.push(a, a + n + 1, a + n + 2, a, a + n + 2, a + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); g.setIndex(i); return g; };
    this.lv = [[56, 64], [110, 116]].map(([c, n]) => { const m = new THREE.Mesh(grid(n), this.mat); m.scale.set(c, 1, c); m.frustumCulled = false; m.userData.c = c; this.g.add(m); return m; });
  }
  woods() {
    const R = rng(4711), n = 21000, W = 8192, P = new Float32Array(n * 4), A = new Float32Array(n * 4), C = new Float32Array(n * 3), g = new THREE.InstancedBufferGeometry(), K = [[3, 3], [3, 3], [3, 2], [3, 2], [0, 0], [0, 1], [2, 2], [3, 0], [1, 1]]; g.index = this.quad.index; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, this.quad.attributes[k]);
    for (let i = 0; i < n; i++) { const k = K[(R() * K.length) | 0], t = 0.62 + R() * 0.34; P.set([R() * W, R() * W, R(), 0], i * 4); A.set([k[0], k[1], k[0] === 3 && k[1] > 1 ? 17 + R() * 12 : 12 + R() * 8, R() < 0.5 ? 1 : -1], i * 4); C.set([t, t, t * 0.94], i * 3); }
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n;
    const mat = M.card('fartree', T.ta, T.tnn, true, { uniforms: { ...this.u }, pars: `${COMMON}${LAND} uniform vec4 uFK; attribute vec4 aP;`, base: `vec2 fq=aP.xy+${W}.*floor((uPP.xz+uFO-aP.xy)/${W}.+.5), fg=fq-uFO; float fr=distance(fg,uPP.xz), fs=(1.-smoothstep(${(NEAR * 0.8).toFixed(1)},${NEAR}.,fr))*farOut(fg,20.)*step(uFK.x+aP.z*.42-.20,land(fq,0.).g); vec3 tb=vec3(fg.x,fs>0.?farH(fq,fr,.8)-1.6:0.,fg.y);`, size: 'aT.z*fs' });
    this.trees = new THREE.Mesh(g, mat); this.trees.frustumCulled = false; this.g.add(this.trees);
  }
  villages() {
    const pre = (lim) => `vec2 fq=iP.xz+${FT}.*floor((uPP.xz+uFO-iP.xz)/${FT}.+.5), fg=fq-uFO; float fr=distance(fg,uPP.xz); float hK=step(fr,${lim}.)*farOut(fg,20.); vec3 hP=vec3(fg.x,hK>0.?farH(fq,fr,.8)-2.5:0.,fg.y);`, wall = [[0.72, 0.69, 0.62], [0.66, 0.58, 0.45], [0.62, 0.62, 0.62], [0.74, 0.66, 0.54], [0.56, 0.44, 0.36]];
    const R = rng(99), L = [], C = [], c = FT / N, put = (x, z, l, h, w, r, f, flat) => [x, 0, z, R() * 6.28, l, h, w, r, f, R(), 0.34, flat ? -1 : R(), wall[(R() * 5) | 0]];
    for (let i = 0; i < 60000 && L.length < 7000; i++) { const x = R() * FT, z = R() * FT, v = this.vil[((z / c) | 0) * N + ((x / c) | 0)] / 255; if (v < 0.45 || R() > v) continue; const big = v > 0.93 && R() < 0.10; L.push(big ? put(x, z, 20 + R() * 12, 26 + R() * 34, 16 + R() * 6, 0.01, 2 + ((R() * 2) | 0), true) : put(x, z, 11 + R() * 8, 7 + R() * 7, 9 + R() * 3, 2.6 + R(), 2 + ((R() * 2) | 0))); }
    for (let i = 0; i < 26000; i++) { const x = R() * FT, z = R() * FT, d = R(); C.push(d < 0.045 ? put(x, z, 28 + R() * 12, 80 + R() * 120, 26 + R() * 8, 0.01, (R() * 2) | 0, true) : put(x, z, 24 + R() * 30, 16 + R() * 34, 18 + R() * 12, d < 0.5 ? 3 : 0.01, 2 + ((R() * 2) | 0), d >= 0.5)); }
    this.vill = houseMesh(L, houseMat('farhouse', pre(NEAR), COMMON + LAND, this.u)); this.town = houseMesh(C, houseMat('fartown', pre(2700), COMMON + LAND, this.u)); for (const m of [this.vill, this.town]) { m.frustumCulled = false; this.g.add(m); }
  }
  // zone, its look, place on the road, first and last metre of the detailed scenery
  update(id, L, s, lo, hi, tun, veg) {
    const z = ZONE[id], on = (this.g.visible = !!z && L.fog[0] < 0.0013 && !tun); if (!on) return; const u = this.u, f = (this.f ??= {});
    if (this.id !== id) { this.id = id; u.uG.value.setRGB(...z.g); u.uW.value.setRGB(...z.w); u.uC1.value.setRGB(...z.c[0]); u.uC2.value.setRGB(...z.c[1]); u.uFK.value.set(z.f, z.k, z.v, z.city ?? 0); } const all = this.prime > 0 && !!this.prime--; this.vill.visible = !!z.v || all; this.town.visible = !!z.city || all;
    this.trees.geometry.instanceCount = Math.round(21000 * Math.min(1, veg ?? 1)); let y = 0; for (let k = 0; k < 6; k++) y += at(s + k * 300, f).y / 6; u.uFA.value.set(z.a, y - origin.y, 0, 0); u.uFN.value.set(lo - s + 40, hi - s - 50); const m = (v) => ((v % FT) + FT) % FT; u.uFO.value.set(m(origin.x), m(origin.z));
    for (const q of this.lv) { const c = q.userData.c * 2; q.position.set(Math.round((U.uPP.value.x + origin.x) / c) * c - origin.x, 0, Math.round((U.uPP.value.z + origin.z) / c) * c - origin.z); q.updateMatrixWorld(); }
  }
}
