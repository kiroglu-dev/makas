import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { CH, MED, EDGE_L, EDGE_R, LOOP, LOOP_C, BRIDGE, SEGS, at, place, origin, locate, segAtChunk, PARK, NARROW, inPark, viaAt, block, setRoute, route } from './road.js';
import { buildPark } from './park.js';
import { Geo, rng, vn, fbm, sm } from './geo.js';
import { U, LAMP_P } from './env.js';
import { M, SIGN, loadMaterials } from './materials.js';
import META from './meta.json';
import { Far } from './far.js';
import { buildBogaz, bogazLand } from './bogaz.js';

const mir = (d) => 2 * MED - d;
const greyTex = (c) => { const t = new THREE.DataTexture(new Float32Array([...c, 1, ...c, 1]), 2, 1, THREE.RGBAFormat, THREE.FloatType); t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
const deg = Math.PI / 180;
// Look of each zone. az: compass angle of the light relative to straight ahead (+ = right)
export const LOOK = {
  highway: { sky: 'day', az: 128, el: 47.9, sun: [1, 0.94, 0.84], sunI: 5.8, envI: 1.55, exp: 0.84, gain: 1.35, fog: [0.00038, 1.42, 0], hor: 0.92, wet: 0, night: 0, sf: [0.5, 0.42, 0.3], shadow: 1, grass: [0.40, 0.56, 0.46], sat: 1.08, ridge: [0.030, 0.075, 0.095, 0.085], field: [0.75, 1] },
  bridge: { sky: 'sunset', az: -38, el: 5.5, sun: [1, 0.55, 0.26], sunI: 6.0, envI: 1.25, exp: 0.66, fog: [0.00021, 1.35, 0.004], hor: 0.95, wet: 0, night: 0.1, sf: [1.6, 0.8, 0.32], shadow: 1, grass: [0.42, 0.55, 0.46], sat: 0.92, ridge: [0, 0, 0, 0], field: [0, 0] },
  city: { sky: 'night', az: 30, el: 42, sun: [0.6, 0.74, 1], sunI: 0.14, envI: 0.78, exp: 1.65, fog: [0.0009, 1.25, 0.004], hor: 0.055, gain: 0.36, wet: 0.16, night: 1, lamp: 170, sf: [0, 0, 0], shadow: 0, grass: [0.4, 0.5, 0.4], sat: 1, ridge: [0, 0, 0, 0], field: [0, 0] },
  rain: { sky: 'rain', az: 20, el: 55, sun: [0.8, 0.88, 1], sunI: 0.12, envI: 1.0, exp: 1.12, fog: [0.0034, 1.15, 0.0016], hor: 1.0, over: 1, grey: [0.27, 0.295, 0.325], wet: 1, night: 0.22, sf: [0, 0, 0], shadow: 0, grass: [0.36, 0.56, 0.42], sat: 1, ridge: [0, 0, 0, 0], field: [0, 0] },
  osman: { sky: 'clear', az: -62, el: 28, sun: [1, 0.92, 0.80], sunI: 5.6, envI: 3.6, exp: 0.82, gain: 3.2, fog: [0.00022, 1.35, 0.003], hor: 1.9, wet: 0, night: 0, sf: [0.5, 0.45, 0.36], shadow: 1, grass: [0.46, 0.54, 0.47], sat: 1.05, ridge: [0.030, 0.07, 0.085, 0.10], field: [0, 0] },
  bolu: { sky: 'day', az: 128, el: 47.9, sun: [1, 0.94, 0.84], sunI: 5.6, envI: 1.6, exp: 0.88, gain: 1.35, fog: [0.00060, 1.35, 0], hor: 0.92, wet: 0, night: 0, sf: [0.4, 0.36, 0.28], shadow: 1, grass: [0.34, 0.55, 0.42], sat: 1.05, ridge: [0.085, 0.04, 0.065, 0.06], field: [0, 0] },
  ova: { sky: 'gold', az: 40, el: 18.4, sun: [1, 0.82, 0.6], sunI: 6.2, envI: 3.3, exp: 0.80, gain: 3.2, fog: [0.00036, 1.32, 0], hor: 1.8, wet: 0, night: 0, sf: [1.0, 0.72, 0.42], shadow: 1, grass: [0.76, 0.74, 0.76], sat: 1.05, ridge: [0.034, 0.13, 0.10, 0.075], field: [1, 2] },
  a9: { sky: 'clear', az: -62, el: 28, sun: [1, 0.92, 0.80], sunI: 5.6, envI: 3.6, exp: 0.82, gain: 3.2, fog: [0.00036, 1.4, 0], hor: 1.9, wet: 0, night: 0, sf: [0.45, 0.42, 0.34], shadow: 1, grass: [0.33, 0.56, 0.40], sat: 1.05, ridge: [0.014, 0.05, 0.075, 0.07], field: [1, 0] },
  a7: { sky: 'day', az: 128, el: 47.9, sun: [1, 0.94, 0.84], sunI: 5.6, envI: 1.55, exp: 0.85, gain: 1.35, fog: [0.00048, 1.36, 0], hor: 0.92, wet: 0, night: 0, sf: [0.45, 0.4, 0.3], shadow: 1, grass: [0.32, 0.56, 0.40], sat: 1.05, ridge: [0.042, 0.045, 0.07, 0.065], field: [0.85, 0] },
  park: { sky: 'day', az: 128, el: 47.9, sun: [1, 0.94, 0.84], sunI: 5.8, envI: 1.55, exp: 0.84, gain: 1.35, fog: [0.00038, 1.42, 0], hor: 0.92, wet: 0, night: 0, sf: [0.5, 0.42, 0.3], shadow: 1, grass: [0.40, 0.56, 0.46], sat: 1.08, ridge: [0.030, 0.075, 0.095, 0.085], field: [0, 0] },
  uludag: { sky: 'rain', az: 20, el: 50, sun: [0.9, 0.95, 1], sunI: 0.5, envI: 1.7, exp: 0.86, fog: [0.0040, 1.25, 0], hor: 1.0, over: 1, grey: [0.50, 0.545, 0.61], wet: 0, night: 0.17, sf: [0, 0, 0], shadow: 0, grass: [0.40, 0.46, 0.42], sat: 1, ridge: [0, 0, 0, 0], field: [0, 0], snow: 1, fall: 1, amb: [0.80, 0.85, 0.92] },
};
// the player's choice of weather. 'auto' keeps what belongs to the place
export const WEATHER = [['auto', 'Haritanın havası'], ['day', 'Gündüz'], ['sunset', 'Gün batımı'], ['night', 'Gece'], ['rain', 'Yağmur'], ['snow', 'Kar']];
const SRC = { day: 'highway', sunset: 'bridge', night: 'city', rain: 'rain', snow: 'uludag' }, mixes = {};
export function lookOf(zone, wx = 'auto') {
  const own = LOOK[zone]; if (!SRC[wx] || SRC[wx] === zone) return own; return (mixes[zone + wx] ??= (() => { const b = LOOK[SRC[wx]], snow = wx === 'snow' || own.snow ? 1 : 0; return { ...b, grass: own.grass, field: own.field, snow, ridge: !b.shadow ? b.ridge : own.snow ? [0.11, 0.34, 0.40, 0.50] : own.ridge[0] || zone === 'bridge' ? own.ridge : b.ridge, ...(snow && wx === 'day' && { exp: 0.60, envI: 1.7 }), ...(snow && wx === 'night' && { exp: 1.25 }) }; })());
}
LOOK.a5 = { ...LOOK.city };
// boards over the road: [chunk, left, right]; overpasses; first speed sign; k: what the zone is decorated with
const FURN = {
  highway: { w: ['hava', 'ist', 'sagdan', 'kopru', 'ank', 'sehir'], g: [[4, 'ist', 'hava'], [16, 'ist', 'sagdan'], [22, 'kopru', 'hava']], o: [8, 26], l: 'l120', rast: 'park' }, bridge: { g: [[4, 'kopru', 'sagdan'], [35, 'avrupa', 'sehir'], [40, 'ist', 'hava']], o: [], l: 'l90' },
  city: { w: ['sehir', 'ank', 'hava', 'kopru', 'ist', 'ad1'], g: [[3, 'ank', 'sehir'], [13, 'hava', 'orman'], [21, 'ank', 'ad1']], o: [28], l: 'l90' }, rain: { w: ['park', 'ist', 'orman', 'hava'], g: [[3, 'orman', 'park'], [24, 'ist', 'orman']], o: [17], l: 'l90' },
  osman: { g: [[4, 'osm', 'bursa'], [36, 'bursa', 'sagdan']], hgs: [[39, 45]], o: [], l: 'l120' }, bolu: { w: ['bolu', 'anka', 'sagdan', 'duzce'], g: [[3, 'bolu', 'duzce'], [15, 'bolu', 'sagdan'], [29, 'boltun', 'anka']], o: [], l: 'l90' },
  ova: { w: ['esk', 'anka', 'sagdan'], g: [[4, 'anka', 'esk'], [24, 'anka', 'sagdan']], hgs: [[97, 45]], o: [9, 20], l: 'l120', rast: 'park' }, a9: { w: ['ausf', 'nbg', 'muc'], g: [[5, 'muc', 'ausf'], [20, 'nbg', 'muc']], o: [8, 28], gb: [23], l: 'ende', rast: 'rast' },
  a7: { w: ['ausf', 'ksl', 'wue'], g: [[4, 'ksl', 'ausf'], [19, 'wue', 'ksl']], o: [7, 21], l: 'l120' }, a5: { w: ['ausf', 'ffm', 'bas', 'flug'], g: [[3, 'ffm', 'bas'], [13, 'flug', 'ffm'], [21, 'bas', 'ausf']], o: [27], l: 'l100' },
};
// tree picture atlas: [column, row]
const V = { oak: [[0, 0], [0, 1]], linden: [[1, 0], [1, 1]], poplar: [[2, 0], [2, 1]], fir: [[3, 0], [3, 1]], bush: [[0, 2], [0, 3]], birch: [[1, 2], [1, 3]], pine: [[2, 2], [2, 3]], firs: [[3, 2]], wood: [[3, 3]] };
const SIZE = { oak: [9, 7], linden: [8, 7], poplar: [12, 9], fir: [11, 12], bush: [3.2, 3], birch: [9, 6], pine: [10, 8], firs: [16, 9], wood: [15, 7] };
// strip: planting close to the road; open: single trees in the country; woods: closed forest where the noise says so
const VEG = {
  highway: { strip: [16, { bush: 6, oak: 2, pine: 2, linden: 2 }], open: [16, { oak: 3, bush: 3, poplar: 1, linden: 1 }], woods: [40, 0.53, { wood: 5, oak: 2, pine: 2, bush: 1 }] },
  bridge: { strip: [14, { bush: 4, pine: 3, oak: 2 }], open: [12, { oak: 2, pine: 2, bush: 2 }], woods: [22, 0.5, { wood: 3, pine: 3 }] },
  rain: { strip: [10, { bush: 5, birch: 2, fir: 3 }], open: [6, { fir: 1 }], woods: [78, 0.12, { firs: 6, fir: 4, birch: 1 }] },
  bolu: { strip: [12, { bush: 5, fir: 3, birch: 1, pine: 1 }], open: [8, { fir: 2, pine: 2, oak: 1 }], woods: [96, 0.26, { firs: 6, fir: 3, wood: 3, pine: 1 }] },
  ova: { strip: [7, { pine: 4, bush: 3 }], open: [7, { bush: 5, oak: 1, poplar: 1 }], woods: [8, 0.7, { poplar: 4, oak: 1 }] },
  a9: { strip: [30, { bush: 9, birch: 3, linden: 3, oak: 1 }], open: [7, { oak: 2, linden: 1, bush: 2 }], woods: [44, 0.58, { wood: 6, firs: 3, birch: 1 }] },
  a7: { strip: [24, { bush: 7, birch: 2, fir: 2, linden: 2 }], open: [8, { oak: 2, linden: 1, bush: 2 }], woods: [64, 0.44, { firs: 5, wood: 5, fir: 2 }] },
};
const pickW = (o, r) => { let t = 0; for (const k in o) t += o[k]; r *= t; for (const k in o) if ((r -= o[k]) <= 0) return k; return Object.keys(o)[0]; };

export class World {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.chunks = new Map(); this.look = null; this.lookId = null; this.ahead = 11; this.group = new THREE.Group(); scene.add(this.group); this.queue = [];
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(2048, 2048); s.camera.near = 1; s.camera.far = 420; s.bias = -0.0004; s.normalBias = 0.035; s.radius = 1.6; scene.add(this.sun, this.sun.target);
    this.env = {}; this.skyTex = {}; this.horTex = {}; this.quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  }
  async load(progress) {
    await loadMaterials((p) => progress(p * 0.5)); let k = 0; const pm = new THREE.PMREMGenerator(this.r), tl = new THREE.TextureLoader(), hl = new HDRLoader();
    await Promise.all(['day', 'sunset', 'night', 'rain', 'clear', 'gold'].map(async (id) => {
      const [t, h] = await Promise.all([tl.loadAsync(`sky/${id}.webp`), hl.loadAsync(`sky/${id}.hdr`)]); t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; this.skyTex[id] = t; this.prepEnv(id, h, pm); progress(0.5 + (++k) / 12);
    })); pm.dispose();
    this.makeSky(); this.far = new Far(this.scene, this.quad); await this.far.load(); this.bridges = {}; this.bridge = null; this.prime = 2;
  }
  // another set of roads: throw the old chunks away and bring the matching bridge in
  setRoute(id) { if (!setRoute(id) && this.lookId) return; for (const [, g] of this.chunks) this.dispose(g); this.chunks.clear(); this.lookId = null; BR = null; if (this.bridge) this.bridge.visible = false; this.bridge = null; this.prime = 2; }
  // the bridges of a route are built and drawn once, far below the ground, while the screen is still dark: nothing is left to do when one comes into view
  warm(id) {
    for (const [g, l] of this.warmed ?? []) { g.visible = g === this.bridge; for (const o of l) o.frustumCulled = true; } this.warmed = []; if (!(this.prime > 0)) return; this.prime--; const br = BR, now = this.bridge; if (now) now.visible = false;
    for (const sg of SEGS) if (LOOK[sg.id]) { const k = lookOf(sg.id, this.force ? 'auto' : this.weather ?? 'auto').sky; for (const x of [this.skyTex[k], this.horTex[k], this.env[k]]) if (x && !x.isRenderTargetTexture) this.r.initTexture(x); }
    for (const sg of SEGS) { if (sg.kind !== 'bridge' || sg.id === id) continue; BR = sg; this.bridge = null; this.needBridge(); const g = this.bridge, l = []; g.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; l.push(o); } }); g.position.y = -20000; g.visible = true; this.warmed.push([g, l]); }
    BR = br; this.bridge = now; if (now) { now.visible = true; this.boats = now.userData.boats; }
  }
  needBridge() { const k = route + BR.id; if (this.bridge && this.bridge === this.bridges[k]) return; if (this.bridge) this.bridge.visible = false; if (!this.bridges[k]) { const g = this.makeBridge(SEGK('bridge').id); g.userData.boats = this.boats; this.bridges[k] = g; this.scene.add(g); } this.bridge = this.bridges[k]; this.boats = this.bridge.userData.boats; }
  zoneAz(id) { const L = Object.values(LOOK).find((l) => l.sky === id), m = META.sky[id]; const az = (-90 + L.az) * deg; return id === 'day' || id === 'sunset' || id === 'clear' || id === 'gold' ? az - (m.sunU - 0.5) * Math.PI * 2 : id === 'night' ? az - (m.sunU - 0.5) * Math.PI * 2 - 1.1 : 0; }
  // clamp the sun, lay a road-grey ground below the horizon and bake the sky rotation in, then prefilter
  prepEnv(id, tex, pm) {
    const { data, width: w, height: h } = tex.image, half = data instanceof Uint16Array, D = new Float32Array(w * h * 4), get = half ? THREE.DataUtils.fromHalfFloat : (x) => x, rot = this.zoneAz(id), sh = Math.round(rot / (Math.PI * 2) * w), hz = Math.round(h * META.sky[id].cut), cap = id === 'day' ? 9 : id === 'sunset' ? 12 : id === 'clear' || id === 'gold' ? 2.6 : 6;
    const mean = [0, 0, 0]; let n = 0; for (let y = 0; y < hz; y += 4) for (let x = 0; x < w; x += 4) { const o = (y * w + x) * 4, c = Math.cos((0.5 - y / h) * Math.PI); for (let k = 0; k < 3; k++) mean[k] += Math.min(cap, get(data[o + k])) * c * Math.sin((0.5 - y / h) * Math.PI); n += c; } const gnd = mean.map((m) => m / n * 2 * 0.2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + ((x + sh) % w + w) % w) * 4, i = (y * w + x) * 4; const f = sm(hz - 2, hz + 3, y), b = sm(hz, hz + h * 0.06, y); const sa = id === 'clear' || id === 'gold' ? 0.5 : id === 'day' ? 0.6 : 1, lu = Math.min(cap, get(data[i])) * 0.25 + Math.min(cap, get(data[i + 1])) * 0.6 + Math.min(cap, get(data[i + 2])) * 0.15; for (let k = 0; k < 3; k++) { const v = lu + (Math.min(cap, get(data[i + k])) - lu) * sa; const hzv = Math.min(cap, get(data[((hz - 3) * w + x) * 4 + k])) * 0.55; D[o + k] = v * (1 - f) + (hzv * (1 - b) + gnd[k] * b) * f; } D[o + 3] = 1; }
    const t = new THREE.DataTexture(D, w, h, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.flipY = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; if (tex.flipY) { for (let y = 0; y < h >> 1; y++) { const a = D.slice(y * w * 4, (y + 1) * w * 4); D.copyWithin(y * w * 4, (h - 1 - y) * w * 4, (h - y) * w * 4); D.set(a, (h - 1 - y) * w * 4); } } t.needsUpdate = true;
    this.env[id] = pm.fromEquirectangular(t).texture; t.dispose(); tex.dispose();
    const H = META.sky[id].horizon, hd = new Float32Array(32 * 4); const hm = [0, 1, 2].map((k) => H.reduce((q, c) => q + c[k], 0) / H.length), flat = id === 'night' ? 0.85 : 0; H.forEach((c, i) => { hd.set([...c.map((v, k) => v + (hm[k] - v) * flat), 1], i * 4); }); const ht = new THREE.DataTexture(hd, 32, 1, THREE.RGBAFormat, THREE.FloatType); ht.wrapS = THREE.RepeatWrapping; ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.needsUpdate = true; this.horTex[id] = ht;
  }
  makeSky() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { tS: { value: null }, uCut: { value: 0.5 }, uScale: { value: 1 }, uGain: { value: 1 }, uOver: { value: new THREE.Vector4() }, uSat: { value: 1 }, uLow: { value: 0.08 }, uRidge: { value: new THREE.Vector4() }, uSun: { value: new THREE.Color() }, ...U },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform float uSat; uniform vec4 uRidge; float rh(float i,float n,float s){ i=mod(i,n); return fract(sin(i*127.1+s)*43758.5453); } float rn(float a,float n,float s){ float x=a*n,i=floor(x),f=x-i; f=f*f*(3.-2.*f); return mix(rh(i,n,s),rh(i+1.,n,s),f); } uniform sampler2D tS,uHor; uniform vec4 uOver; uniform float uLow,uCut,uScale,uGain,uHorRot,uHorGain; uniform vec3 uSun,uSunDir,uSunFog; uniform float uNight; void main(){ vec3 d=normalize(vD); float a=(atan(d.z,d.x)-uHorRot)*.15915494+.5; float el=asin(clamp(d.y,-1.,1.)); el=el<uLow?uLow+(uLow-max(el,0.))*.35:el; float v=.5-el/3.14159265; float vv=clamp(v/uCut,0.,1.); vec2 dx=dFdx(vec2(a,vv)),dy=dFdy(vec2(a,vv)); dx.x-=floor(dx.x+.5); dy.x-=floor(dy.x+.5);
        vec3 c=textureGrad(tS,vec2(a,1.-vv*.998),dx,dy).rgb; c=c*c*uScale*uGain; c=max(mix(vec3(dot(c,vec3(.25,.6,.15))),c,uSat),0.); { float lu=dot(c,vec3(.3,.5,.2)); c=mix(c,uOver.rgb*(.82+.55*smoothstep(.0,.9,d.y))*(.80+.30*smoothstep(.05,.6,min(lu,.35))),uOver.a); } vec3 h=texture2D(uHor,vec2(a,.5)).rgb*uHorGain; float s=max(dot(d,uSunDir),0.); h+=uSunFog*pow(s,12.); c=mix(c,h,smoothstep(.055,-.005,d.y)*.9); { float l=dot(c,vec3(.3,.55,.15)); c=mix(c,l*mix(vec3(1.30,.94,.66),vec3(.86,.98,1.28),smoothstep(.0,.55,d.y)),step(.5,uNight)*.85); } if(uRidge.x>0.){ float e=asin(clamp(d.y,-1.,1.)), fw=max(fwidth(e),1e-4); for(int k=0;k<3;k++){ float q=float(k), sd=q*17.3; float hh=rn(a,7.+q*4.,sd)*.55+rn(a,23.+q*11.,sd+3.)*.27+rn(a,71.+q*30.,sd+5.)*.12+rn(a,240.+q*80.,sd+9.)*.06; float top=uRidge.x*(1.-q*.27)*(hh*1.5-.18); float in_=clamp((top-e)/fw+.5,0.,1.); vec3 hc=mix(uRidge.yzw*(.75+.5*rn(a,190.,sd+2.))*(.55+.75*smoothstep(-.02,.0,e-top+.02)),h,.80-q*.17); c=mix(c,hc,in_); } } c+=uSun*(smoothstep(.99985,.99993,s)*60.+pow(s,900.)*1.2+pow(s,60.)*.07); gl_FragColor=vec4(c,1.); }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), this.skyMat); this.sky.frustumCulled = false; this.sky.renderOrder = 5; this.scene.add(this.sky);
  }
  setLook(id) {
    const wx = this.force ? 'auto' : this.weather ?? 'auto'; if (this.lookId === id + wx) return; this.lookId = id + wx; const L = (this.look = lookOf(id, wx)); U.uSnow.value = L.snow ? 1 : 0; const m = META.sky[L.sky]; this.scene.environment = this.env[L.sky]; this.scene.environmentIntensity = L.envI * (this.real && L.shadow ? 0.56 : 1);
    const u = this.skyMat.uniforms; u.tS.value = this.skyTex[L.sky]; u.uCut.value = 1; u.uScale.value = m.scale; u.uCut.value = m.cut; u.uGain.value = L.gain || 1; u.uOver.value.set(...(L.grey || [0, 0, 0]), L.over || 0); u.uSat.value = L.sat ?? 1; u.uLow.value = L.sky === 'night' ? 0.42 : L.sky === 'sunset' ? 0.085 : 0.05; u.uRidge.value.set(...(L.ridge || [0, 0, 0, 0])); M.uField.value.set(...(L.field || [0, 0])); U.uHor.value = L.over ? (this.greyHor ??= greyTex(L.grey)) : this.horTex[L.sky]; U.uHorRot.value = this.zoneAz(L.sky); U.uHorGain.value = L.hor;
    const az = (-90 + L.az) * deg, el = L.el * deg; U.uSunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); u.uSun.value.set(...L.sun).multiplyScalar(L.shadow ? 1 : 0); this.sun.color.setRGB(...L.sun); this.sun.intensity = L.sunI * (this.real && L.shadow ? 2.15 : 1); this.r.shadowMap.autoUpdate = !!L.shadow; this.sun.shadow.intensity = L.shadow ? 1 : 0; if (!L.shadow) this.r.shadowMap.needsUpdate = false;
    U.uFog.value.set(L.fog[0], L.fog[1], L.fog[2], 0); U.uSunFog.value.setRGB(...L.sf); U.uWet.value = L.wet; U.uNight.value = L.night; U.uLampI.value = L.lamp || 0; M.uGrass.value.setRGB(...L.grass); this.onLook?.(id, L);
  }
  // ---- terrain ------------------------------------------------------------------------------------------------------
  height(s, d, L) { // height relative to the road at s; d outside the paved area
    if (L.seg.kind === 'snow') return this.slope(s, d);
    const e = d > MED ? d - 11.5 : mir(11.5) - d, seg = L.seg, id = seg.kind, side = d > MED ? 1 : 0; let h; const n = fbm(s / 170 + side * 50, d / 150 + 9), f = vn(s / 23, d / 23);
    const E = Math.max(0, e), rise = 27 * (1 - Math.exp(-E * 0.26 / 27)) - 24 * sm(130, 300, E); if (id === 'tunnel') { const q = Math.max(0, Math.min(L.x, L.seg.len - L.x)), w = sm(0, 90, q), bump = fbm(s / 62 + 3, d / 74); return 12.6 + rise + (64 * sm(-22, 140, q) - 3.2) * (1 - 0.8 * sm(90, 300, E)) - 26 * sm(140, 180, q) + (n - 0.4) * 22 * sm(0, 60, q + E) + (bump - 0.5) * 34 * w + (f - 0.5) * 5 * w; }
    if (seg.id === 'bridge' && viaAt(seg, L.x)) return bogazLand(L.x, d) - roadY(L.x); let va = 0; if (seg.via && id !== 'bridge') { const w = 300 * sm(18, 240, e); for (const [a, b] of seg.via) if (L.x > a - w && L.x < b + w) va = Math.max(va, sm(a - w, a + 85, L.x) * (1 - sm(b - 85, b + w, L.x))); } const deep = 50 + 18 * n;
    if (e < 0) return -0.12 - deep * va; const far = E > 130 ? fbm(s / 430 + side * 7, d / 380 + 2) : 0;
    if (id === 'rain') h = -0.5 * sm(0, 4, e) + sm(4, 40, e) * (n - 0.3) * 26 + e * 0.16 * (0.4 + vn(s / 300 + side * 9, 4)) + f * 0.9 * sm(2, 10, e);
    else if (id === 'city') h = -7.5 + 0.4 * f;
    else if (seg.id === 'bridge') { h = -0.5 * sm(0, 4, e) + sm(6, 60, e) * (n - 0.42) * 22 + f * 0.6 * sm(3, 10, e); const q = Math.max(sm(BRIDGE.a - 430, BRIDGE.a - 285, L.x) * (L.x < BRIDGE.a ? 1 : 0), (1 - sm(BRIDGE.b + 285, BRIDGE.b + 430, L.x)) * (L.x > BRIDGE.b ? 1 : 0)); h += (-2.4 * sm(0, 6, e) - h) * q; }
    else if (id === 'bridge') { h = -0.5 * sm(0, 4, e) + sm(6, 60, e) * (n - 0.42) * 22 + f * 0.6 * sm(3, 10, e); const w = 40 * (vn(d / 130, 3) - 0.5); const sea = sm(BRIDGE.a - 130 + w, BRIDGE.a + 30 + w, L.x) * (1 - sm(BRIDGE.b - 30 + w, BRIDGE.b + 130 + w, L.x)); h = h * (1 - sea) - 78 * sea; }
    else if (id === 'bolu') { const u = sm(0.36, 0.62, vn(s / 240 + side * 17, 2.5) + (side ? -0.1 : 0.1)); h = -0.6 * sm(0, 4, e) + u * (sm(2.5, 12, e) * (8 + 7 * vn(s / 31, 7 + side)) + E * 0.36) - (1 - u) * sm(3, 70, e) * 24 + sm(10, 90, e) * (n - 0.4) * 62 + f * 1.5 * sm(3, 10, e) + sm(150, 620, e) * (far - 0.22) * 210; }
    else if (id === 'ova') h = -0.5 * sm(0, 4, e) + sm(8, 90, e) * (n - 0.45) * 15 + f * 0.35 * sm(3, 10, e) + sm(150, 640, e) * (far - 0.36) * 95;
    else if (id === 'a9') h = -0.7 * sm(0, 4, e) + sm(8, 90, e) * (n - 0.46) * 9 + f * 0.3 * sm(3, 10, e) + sm(200, 660, e) * (far - 0.4) * 60;
    else if (id === 'a7') h = -0.7 * sm(0, 4, e) + sm(6, 120, e) * (n - 0.4) * 48 + f * 0.6 * sm(3, 10, e) + sm(170, 650, e) * (far - 0.32) * 130;
    else h = -0.7 * sm(0, 5, e) + sm(7, 75, e) * (n - 0.44) * 30 + f * 0.5 * sm(3, 12, e) + (vn(s / 210 + side * 31, 1.5) - 0.5) * 5 * sm(3, 16, e) + sm(220, 660, e) * (far - 0.38) * 75;
    const pa = side && seg.pads?.find((q) => L.x > q - 72 && L.x < q + 162); if (side && pa >= 0) { const a = pa, k = sm(a - 70, a - 5, L.x) * (1 - sm(a + 95, a + 160, L.x)) * (1 - sm(64, 105, e)); h += (-0.3 * sm(0, 1.5, e) - h) * k; }
    h += (-deep - h) * va;
    const p = Math.min(L.x, L.seg.len - L.x), up = 1 - sm(0, id === 'city' ? 80 : 150, p); if (up > 0) { const H = 12.6 + rise + (n - 0.4) * 22 * sm(0, 60, e); h += (H * sm(1.5, 13, e) + -0.4 * (1 - sm(1.5, 13, e)) - h) * up * up; } return h;
  }
  terrain(g, c, L0, seg) {
    const right = [EDGE_R, 11.5, 13.5, 17, 22, 29, 39, 54, 75, 105, 150, 215, 310, 440, 680], tun = seg.kind === 'tunnel', via = !!viaAt(seg, c * CH + 0.01 - L0.s0x), cols = via ? [...right.map(mir).reverse(), -23, -16, MED, -4, 4, ...right] : [...right.map(mir).reverse(), ...right]; const far = [EDGE_R, 13.5, 20, 29, 39, 52, 66, 82, 100, 120, 145, 175, 210, 255, 310], D = tun ? [...far.map(mir).reverse(), -23, -16, MED, -4, 4, ...far] : cols, R = 12, eps = 1.5; const cc = []; const s0 = c * CH; const Lat = (s) => { const L = locate(s0 + 0.01); return { seg: L.seg, x: s - L.s0 }; };
    for (let r = 0; r <= R; r++) {
      const s = s0 + r * CH / R, f = g.frame(s), L = Lat(s), L2 = Lat(s + eps); D.forEach((d) => {
        const h = this.height(s, d, L), hs = (this.height(s + eps, d, L2) - h) / eps, hd = (this.height(s, d + eps, L) - h) / eps, l = 1 / Math.hypot(hs, 1, hd), steep = 1 - l; const e = d > MED ? d - 11.5 : mir(11.5) - d;
        const rock = Math.min(1, steep * 2.6), grass = tun ? 1 : 0.25 + sm(0.5, 5, e) * 0.75, ao = seg.kind === 'rain' && e > 12 ? 0.62 : 1; g.v(f, d, h, -hd * l, l, -hs * l, d, s, [rock, grass, ao]); });
    }
    const n = D.length; for (let r = 0; r < R; r++) for (let k = 0; k < n - 1; k++) { if (!tun && !via && k === right.length - 1) continue; const a = r * n + k; g.quad(a, a + 1, a + n + 1, a + n); }
  }
  // the snow road: a ploughed bank on both sides, then the mountain up on one side and down on the other
  slope(s, d) {
    const e = Math.max(0, Math.abs(d) - NARROW), up = sm(0.38, 0.62, vn(s / 390 + 3, 7.7)), q = d > 0 ? up : 1 - up, n = fbm(s / 95 + (d > 0 ? 40 : 0), d / 70 + 5), f = vn(s / 9, d / 7);
    const bank = (0.95 + 0.75 * vn(s / 21 + (d > 0 ? 9 : 0), 1.3)) * sm(0, 1.25, e) * (1 - 0.55 * sm(2.2, 7, e)) + 0.16 * (f - 0.5) * sm(0.3, 1.2, e);
    return -0.03 + bank + q * (sm(2.5, 11, e) * (3 + 5 * vn(s / 37, 4)) + Math.max(0, e - 5) * (0.42 + 0.3 * n)) - (1 - q) * Math.max(0, e - 3.5) * (0.36 + 0.3 * n) + sm(8, 50, e) * (n - 0.45) * 22;
  }
  buildSnow(c) {
    const seg = segAtChunk(c), s0 = c * CH, base = { ...at(s0) }, R = rng(c * 11 + 5), L = { seg, x: 0 }, G = {}, geo = (k) => (G[k] ??= new Geo(base)), N = 18, m = ((s0 % 1800) + 1800) % 1800;
    { const g = geo('road'), D = [-5, -2.5, 0, 2.5, 5]; for (let i = 0; i <= N; i++) { const f = g.frame(s0 + i * CH / N); D.forEach((d) => g.v(f, d, 0, 0, 1, 0, d, m + i * CH / N, [0, 0, 0])); if (i) for (let k = 0; k < 4; k++) { const a = (i - 1) * 5 + k; g.quad(a, a + 1, a + 6, a + 5); } } }
    { const g = geo('terrain'), E = [NARROW, 4.6, 5, 5.5, 6.3, 7.6, 9.4, 12, 16, 22, 30, 41, 56, 76, 102, 136, 176, 215], ep = 0.8; for (const side of [1, -1]) { const n = E.length, b0 = g.count, D = side > 0 ? E : E.slice().reverse().map((v) => -v); for (let i = 0; i <= N; i++) { const s = s0 + i * CH / N, f = g.frame(s); for (const d of D) { const h = this.slope(s, d), hs = (this.slope(s + ep, d) - h) / ep, hd = (this.slope(s, d + ep) - h) / ep, l = 1 / Math.hypot(hs, 1, hd); g.v(f, d, h, -hd * l, l, -hs * l, d, s, [Math.min(1, (1 - l) * 2.6), 1, 0.8]); } if (i) for (let k = 0; k < n - 1; k++) { const a = b0 + (i - 1) * n + k; g.quad(a, a + 1, a + n + 1, a + n); } } } }
    const P = geo('prop'); for (let s = Math.ceil(s0 / 18) * 18; s < s0 + CH; s += 18) for (const q of [1, -1]) { const d = q * (NARROW + 0.75), h = this.slope(s, d); for (let i = 0; i < 4; i++) P.box(s, d, h - 0.3 + i * 0.5, h + 0.2 + i * 0.5, 0.07, 0.07, i % 2 ? [0.9, 0.9, 0.88] : [0.75, 0.05, 0.03]); }
    if (Math.abs(at(s0 + 45).k) > 0.0014) { const sg = geo('sign'); for (let s = s0 + 9; s < s0 + CH; s += 18) { const right = at(s).k > 0, d = (right ? -1 : 1) * (NARROW + 1.5), h = this.slope(s, d), uv = SIGN.chev; P.box(s + 0.05, d, h - 0.4, h + 1.5, 0.07, 0.07, [0.4, 0.4, 0.4]); sg.sign(s, d - 0.4, d + 0.4, h + 0.85, h + 1.65, right ? uv : [uv[2], uv[1], uv[0], uv[3]]); } }
    const T = []; for (let i = 0; i < 300 * (this.veg ?? 1); i++) { const s = s0 + R() * CH, e = 7 + R() ** 1.5 * 190, d = (R() < 0.5 ? 1 : -1) * (NARROW + e); if (vn(s / 70 + (d > 0 ? 9 : 0), e / 60) < 0.34) continue; const kind = R() < 0.72 ? 'fir' : e > 40 ? 'firs' : 'pine', v = V[kind], q = v[(R() * v.length) | 0], [a, b] = SIZE[kind], size = (a + R() * b) * (e < 14 ? 0.62 : 0.95), t = 0.72 + R() * 0.28; T.push([s, d, this.slope(s, d) - 0.05 * size, q[0], q[1], size, R() < 0.5 ? 1 : -1, [t, t, t]]); }
    if (((c % 6) + 6) % 6 === 2) { const s = s0 + 45, q = this.slope(s, 26) < this.slope(s, -26) ? 1 : -1, d = q * 19; this.house(geo, s, d, this.slope(s, d) + 0.8, 11, 9, 4.2, R); }
    const group = new THREE.Group(); group.userData = { base, c }; for (const k in G) { const g = G[k]; if (!g.count) continue; const o = new THREE.Mesh(g.build(), M[k]); o.receiveShadow = true; o.castShadow = k !== 'road'; if (k === 'road') o.renderOrder = -10; group.add(o); }
    if (T.length) group.add(this.trees(T, base)); this.placeGroup(group); group.traverse((o) => { o.matrixAutoUpdate = o === group; }); this.group.add(group); this.chunks.set(c, group); return group;
  }
  // ---- one 90 m piece of road ------------------------------------------------------------------------------------------
  buildPark(c) {
    const base = { ...at(PARK.s0 + PARK.len / 2) }, G = {}, geo = (k) => (G[k] ??= new Geo(base)), { trees, tufts } = buildPark(this, geo), group = new THREE.Group(); group.userData = { base, c };
    for (const k in G) { const g = G[k]; if (!g.count) continue; const m = new THREE.Mesh(g.build(), M[k]); m.receiveShadow = true; m.castShadow = k !== 'lot' && k !== 'terrain'; if (k === 'lot') m.renderOrder = -10; group.add(m); }
    group.add(this.trees(trees, base)); if (tufts.length) { const m = this.trees(tufts, base, M.tuft); m.castShadow = false; group.add(m); }
    this.placeGroup(group); group.traverse((o) => { o.matrixAutoUpdate = o === group; }); this.group.add(group); this.chunks.set(c, group); return group;
  }
  buildChunk(c) {
    if (c === PARK.c0) return this.buildPark(c); if (segAtChunk(c).kind === 'snow') return this.buildSnow(c); const seg = segAtChunk(c), s0 = c * CH, s1 = s0 + CH, loop = Math.floor(c / LOOP_C), x0 = s0 - (loop * LOOP + seg.s0), id = seg.kind, de = seg.land === 'de', fu = FURN[seg.id], base = { ...at(s0) }, R = rng(c * 7 + 13), L = { seg, x: x0, s0x: s0 - x0 }; const G = {}, geo = (k) => (G[k] ??= new Geo(base)); const list = []; for (let i = 0; i <= 12; i++) list.push(s0 + i * CH / 12);
    const inDeck = id === 'bridge' && x0 >= BRIDGE.a && x0 < BRIDGE.b, via = viaAt(seg, x0 + 1), viaduct = id === 'city' || !!via, pad = seg.pads?.includes(x0); this.spinners = []; const tun = id === 'tunnel', grey = [0.8, 0.79, 0.77], w = { ws: 4, us: 4, w0: Math.floor(s0 / 360) * 360 };
    // surface
    { const g = geo('road'); const prof = [[mir(EDGE_R + 0.3), 0], [mir(5), 0], [MED, 0], [5, 0], [EDGE_R + 0.3, 0]]; const kk = inDeck || viaduct ? [1, 0, 0] : [0, id === 'a9' ? 1 : 0, 0]; const m = s0 % 1800; for (const [i, s] of list.entries()) { const f = g.frame(s); prof.forEach(([d]) => g.v(f, d, 0, 0, 1, 0, d, m + i * CH / 12, kk)); if (i) for (let k = 0; k < 4; k++) { const a = (i - 1) * 5 + k; g.quad(a, a + 1, a + 6, a + 5); } } }
    // median: concrete barrier both faces
    const C = geo('concrete'); const nj = (d, q) => [[d + 0.32 * q, 0], [d + 0.3 * q, 0.09], [d + 0.16 * q, 0.34], [d + 0.08 * q, 0.95], [d - 0.08 * q, 0.95], [d - 0.16 * q, 0.34], [d - 0.3 * q, 0.09], [d - 0.32 * q, 0]]; const rev = (p) => p.slice().reverse();
    if (!tun) { C.sweep(rev(nj(EDGE_L - 0.33, 1)), list, { ...w, c: [0.95, 0.94, 0.9] }); C.sweep(rev(nj(mir(EDGE_L - 0.33), 1)), list, { ...w, c: [0.9, 0.89, 0.86] }); }
    const mt = geo('metal'), pr = geo('prop'), sg = geo('sign'), gl = geo('glow');
    const wbeam = (d, q) => [[d, 0.46], [d - 0.05 * q, 0.5], [d - 0.05 * q, 0.56], [d + 0.02 * q, 0.61], [d - 0.05 * q, 0.66], [d - 0.05 * q, 0.72], [d, 0.77]];
    if (tun) this.tunnel(geo, c, seg, s0, x0, list, w);
    else if (inDeck || viaduct) {
      const o = EDGE_R + 0.42; for (const q of [1, -1]) { const D = (d) => (q > 0 ? d : mir(d)); const P = [[D(o + 0.26), -0.5], [D(o + 0.26), 0.86], [D(o + 0.02), 0.86], [D(o - 0.08), 0.35], [D(o - 0.2), 0.1], [D(o - 0.22), 0]]; C.sweep(q > 0 ? rev(P) : P, list, { ...w, c: [0.92, 0.91, 0.88] }); for (const h of [1.12, 1.36]) { const hw = 0.045; mt.sweep(q < 0 ? [[D(o + 0.2), h - hw], [D(o + 0.2), h + hw], [D(o + 0.08), h + hw], [D(o + 0.08), h - hw]] : [[D(o + 0.08), h - hw], [D(o + 0.08), h + hw], [D(o + 0.2), h + hw], [D(o + 0.2), h - hw]], list, { c: [0.75, 0.77, 0.8] }); } for (let s = s0 + 1.5; s < s1; s += 3) pr.box(s, D(o + 0.14), 0.8, 1.42, 0.07, 0.07, [0.2, 0.21, 0.22]); }
      const y = viaduct ? -2.2 : -3.4, a = EDGE_R + 0.68, bb = mir(a); C.sweep([[bb, 0.8], [bb, -0.6], [bb + 3, y], [a - 3, y], [a, -0.6], [a, 0.8]].reverse(), list, { ...w, c: [0.62, 0.62, 0.62] });
      if (via) { const l = { seg, x: x0 + 45 }; for (const d of [0.3, mir(0.3)]) { const b = this.height(s0 + 45, d, l) - 4; if (b < -9) { C.box(s0 + 45, d, b, -4.2, 3.2, 8.4, [0.72, 0.71, 0.68], { uv: 4, taper: 0.86 }); C.box(s0 + 45, d, -4.3, -2.1, 3.4, 12.5, [0.7, 0.69, 0.66], { uv: 4, bottom: true }); } } }
      else if (viaduct) for (const s of [s0 + 22.5, s0 + 67.5]) for (const d of [2, mir(2)]) C.box(s, d, -8, -2, 2.4, 3.4, [0.6, 0.6, 0.58], { uv: 4 });
    } else for (const q of [1, -1]) { const d = q > 0 ? EDGE_R + 0.12 : mir(EDGE_R + 0.12); const P = wbeam(d, q); mt.sweep(q > 0 ? P : rev(P), list, { c: [0.72, 0.74, 0.76], smooth: true }); const B = P.map(([a, h]) => [a + 0.012 * q, h]); mt.sweep(q > 0 ? rev(B) : B, list, { c: [0.5, 0.52, 0.54] }); for (let s = s0 + 2; s < s1; s += 4) mt.box(s, d + 0.1 * q, -0.4, 0.74, 0.12, 0.07, [0.6, 0.62, 0.64], { noTop: false }); }
    // ground
    const p = Math.min(x0, seg.len - x0 - CH); if (!inDeck && !(via && seg.id === 'bridge') && (!tun || p < CH * 1.5)) this.terrain(geo('terrain'), c, L, seg);
    if (id === 'city') this.city(geo, c, s0, x0, R, seg); else if (!tun) { this.nature(geo, c, s0, x0, R, seg, inDeck); if (!inDeck && !via) this.country(geo, c, s0, x0, R, seg, pad); }
    else if (p < CH * 1.5) { // forest on the mountain the tunnel goes through
      const Tr = (this.treeList = []), l = { seg, x: 0 }; for (let i = 0; i < 520; i++) { const s = s0 + R() * CH, d = MED + (R() - 0.5) * 540; l.x = x0 + s - s0; const q = Math.min(l.x, seg.len - l.x); if (q < 5) continue; const pine = R() < 0.4, t = 0.62 + R() * 0.4; const v = V[pine ? (R() < 0.5 ? 'firs' : 'fir') : R() < 0.6 ? 'wood' : 'oak'], vc = v[(R() * v.length) | 0]; Tr.push([s, d, this.height(s, d, l) - 0.5, vc[0], vc[1], 11 + R() * 9, R() < 0.5 ? 1 : -1, [t, t * 1.06, t * 0.78]]); }
    }
    // furniture
    if (id === 'city') { const ph = Math.ceil(s0 / LAMP_P); for (let k = ph; k * LAMP_P < s1; k++) this.lamp(geo, k * LAMP_P); }
    const sc = Math.round(x0 / CH), n = seg.n, [bk, lc] = block(seg, sc); const gantry = (s, a, b) => this.gantry(geo, s, a, b);
    if (!tun) {
      fu.g.forEach(([k, a, b], i) => { if (lc !== k) return; const w = fu.w, q = (i + bk * 2) % (w?.length || 1); gantry(s0 + 40, bk && w ? w[q] : a, bk && w ? w[(q + 1) % w.length] : b); }); for (const [k, x] of fu.hgs || []) if (sc === k) this.toll(geo, s0 + x); if (fu.o.includes(lc)) this.overpass(geo, s0 + 45, sc); if (fu.gb?.includes(lc)) this.greenBridge(geo, s0 + 45, R);
      const post = (s, name, size = 1.1, h = 2.1) => { pr.box(s + 0.06, EDGE_R + 1.3, -0.8, h + size, 0.08, 0.09, [0.55, 0.57, 0.58]); sg.sign(s, EDGE_R + 1.3 - size / 2, EDGE_R + 1.3 + size / 2, h, h + size, SIGN[name]); };
      if (!inDeck) { if (sc === 1) post(s0 + 30, fu.l, 1.2); if (sc === n - 7) post(s0 + 20, de ? 'tunelde' : 'tunel', 2.4, 2.2); if (id === 'rain' && sc === 2) post(s0 + 10, 'kaygan', 1.3); if (!de && seg.radars?.includes(sc + 2)) post(s0 + 20, 'eds', 1.5); if (seg.pads?.includes(x0 + 6 * CH)) post(s0 + 20, fu.rast, 2.6, 2.2); if (seg.pads?.includes(x0 + CH)) post(s0 + 60, fu.rast, 2.6, 2.2); }
      if (!inDeck && id !== 'city') for (let s = Math.ceil(s0 / 50) * 50; s < s1; s += 50) for (const q of [1, -1]) { const d = q > 0 ? EDGE_R + (de ? 0.75 : 0.45) : mir(EDGE_R + (de ? 0.75 : 0.45)); if (de) { pr.box(s, d, 0.55, 1.02, 0.12, 0.12, [0.93, 0.93, 0.91]); pr.box(s, d, 0.82, 0.94, 0.124, 0.124, [0.02, 0.02, 0.02]); } else pr.box(s, d - 0.32 * q, 0.76, 0.9, 0.05, 0.1, [0.95, 0.35, 0.03]); }
      if (Math.abs(at(s0 + 45).k) > 0.0005 && !inDeck) for (let s = s0 + 10; s < s1; s += 20) { const right = at(s).k > 0; const d = right ? EDGE_L - 0.33 : EDGE_R + 1.1; const uv = SIGN.chev, q = right ? uv : [uv[2], uv[1], uv[0], uv[3]]; pr.box(s + 0.05, d, right ? 0.9 : -0.6, 1.9, 0.06, 0.06, [0.4, 0.4, 0.4]); sg.sign(s, d - 0.32, d + 0.32, 1.35, 1.99, q); }
      if (seg.radars?.includes(sc)) this.radar(geo, s0 + 45);
    }
    const group = new THREE.Group(); group.userData = { base, c };
    for (const k in G) { const g = G[k]; if (!g.count) continue; const m = new THREE.Mesh(g.build(), M[k]); m.receiveShadow = k !== 'glow'; m.castShadow = k === 'concrete' || k === 'metal' || k === 'prop' || k === 'sign' || k === 'facade'; if (k === 'road') m.renderOrder = -10; group.add(m); }
    const tr = this.treeList; if (tr?.length) group.add(this.trees(tr, base)); this.treeList = null;
    if (this.real && !tun && !viaduct && !inDeck) { // grass along the verge
      const list = [], Q = rng(c * 31 + 5), gt = LOOK[seg.id].grass.map((v, i) => v * [1.5, 1.42, 0.9][i]), l = { seg, x: 0 }; for (let i = 0; i < 1500; i++) { const s = s0 + Q() * CH, e = 0.35 + Q() ** 1.6 * 15, d = EDGE_R + 0.5 + e; l.x = x0 + s - s0; if (Math.min(l.x, seg.len - l.x) < 26 || (pad && e > 0.8)) continue; if (id === 'bolu' && e > 3.5 && this.height(s, d + 1, l) - this.height(s, d, l) > 0.62) continue; const t = 0.8 + Q() * 0.5, big = Q() < 0.3; list.push([s, d, this.height(s, d, l) - 0.06, (Q() * 4) | 0, big ? 0 : 1, big ? 0.6 + Q() * 0.55 : 0.4 + Q() * 0.4, Q() < 0.5 ? 1.35 : -1.35, [gt[0] * 0.92 * t, gt[1] * 0.60 * t, gt[2] * 0.72 * t]]); }
      if (list.length) { const m = this.trees(list, base, M.tuft); m.castShadow = false; group.add(m); }
    }
    for (const [s, d, h, r] of this.spinners) { const f = at(s, {}), m = new THREE.Mesh(this.blades ??= bladeGeo(), M.prop); m.userData.keep = true; m.position.set(f.x + Math.cos(f.th) * d - base.x, f.y + h - base.y, f.z + Math.sin(f.th) * d - base.z); m.rotation.set(0, r + 0.0, d + s); m.scale.setScalar(1); m.updateMatrix(); (group.userData.spin ??= []).push(m); group.add(m); }
    this.placeGroup(group); group.traverse((o) => { o.matrixAutoUpdate = o === group; }); this.group.add(group); this.chunks.set(c, group); return group;
  }
  placeGroup(g) { const b = g.userData.base; g.position.set(b.x - origin.x, b.y - origin.y, b.z - origin.z); g.updateMatrix(); g.updateMatrixWorld(true); }
  tunnel(geo, c, seg, s0, x0, list, w) {
    const T = geo('tile'), C = geo('concrete'), gl = geo('glow'), pr = geo('prop'); const wl = [0.86, 0.85, 0.8], up = [0.30, 0.29, 0.28];
    for (const [a, b] of [[EDGE_L - 0.6, EDGE_R + 0.45], [mir(EDGE_R + 0.45), mir(EDGE_L - 0.6)]]) {
      const own = a > MED; if (!own && x0 > 100 && x0 < seg.len - 190) continue; const mid = (a + b) / 2, hw = (b - a) / 2;
      C.sweep([[b - 0.5, 0], [b - 0.45, 0.5], [b, 0.5]], list, { ...w, c: [0.7, 0.7, 0.68] }); C.sweep([[a, 0.5], [a + 0.45, 0.5], [a + 0.5, 0]], list, { ...w, c: [0.7, 0.7, 0.68] });
      T.sweep([[b, 3.4], [b, 0.5]].reverse(), list, { ws: 1, us: 1, w0: Math.floor(s0 / 1800) * 1800, c: wl }); T.sweep([[a, 0.5], [a, 3.4]].reverse(), list, { ws: 1, us: 1, w0: Math.floor(s0 / 1800) * 1800, c: wl });
      const arch = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * Math.PI; arch.push([mid + hw * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.72, 3.4 + 4.3 * Math.sin(t) ** 0.72]); } C.sweep(arch, list, { ...w, c: up, smooth: true });
      if (own) { for (let s = Math.ceil((s0 + 0.01 - 3) / 6) * 6 + 3; s < s0 + CH; s += 6) for (const d of [mid - 4.1, mid + 4.1]) { gl.box(s, d, 6.93, 7.03, 4.2, 0.5, [1, 0.86, 0.68], { bottom: true }); pr.box(s, d, 7.03, 7.35, 4.4, 0.6, [0.25, 0.25, 0.25]); }
        for (let s = s0 + 7.5; s < s0 + CH; s += 15) for (const q of [a + 0.03, b - 0.03]) gl.box(s, q, 0.95, 1.05, 0.14, 0.1, [0.1, 0.9, 0.25]);
        if (Math.round(x0 / CH) % 2 === 1) for (const d of [mid - 3, mid + 3]) { const n = 12; const pts = []; for (let k = 0; k <= 1; k++) pts.push([s0 + 43 + k * 4, d, 6.2]); pr.tube(pts, 0.62, [0.5, 0.52, 0.55], n); }
        if (Math.round(x0 / CH) % 2 === 0) { pr.box(s0 + 30, b - 0.1, 0.9, 2.3, 0.9, 0.2, [0.55, 0.03, 0.03]); gl.box(s0 + 30, b - 0.15, 2.45, 2.75, 1.0, 0.12, [0.05, 0.5, 0.15]); } }
    }
    // portals
    const first = x0 < 1, last = x0 > seg.len - CH - 1; if (first || last) {
      const s = first ? s0 : s0 + CH, f = C.frame(s), dir = first ? -1 : 1, q = first ? 1 : -1; const holes = [[EDGE_L - 0.6, EDGE_R + 0.45], [mir(EDGE_R + 0.45), mir(EDGE_L - 0.6)]]; const A = mir(25), B = 25, H = 13.2; const col = [0.92, 0.9, 0.86], rim = [0.75, 0.74, 0.72];
      const top = (d) => { for (const [a, b] of holes) { if (d > a && d < b) { const mid = (a + b) / 2, hw = (b - a) / 2, u = Math.abs(d - mid) / hw; const t = Math.acos(Math.min(1, u ** (1 / 0.72))); return 3.4 + 4.3 * Math.sin(t) ** 0.72; } } return -1; };
      const ds = []; for (let i = 0; i <= 90; i++) ds.push(A + (B - A) * i / 90); for (const [a, b] of holes) ds.push(a + 0.001, b - 0.001, a - 0.001, b + 0.001); ds.sort((a, b) => a - b); const V = (d, h, cc = col, bk = 0) => C.v(f, d, h, 0, 0, dir, d / 4, h / 4, cc, bk);
      const wl0 = { seg, x: first ? 0 : seg.len }, wall = (d) => Math.max(H, this.height(s, d, wl0) + 0.3);
      for (let i = 0; i + 1 < ds.length; i++) { const a = ds[i], b = ds[i + 1]; if (b - a < 1e-4) continue; const m = (a + b) / 2, inside = top(m) > 0, la = inside ? Math.max(3.4, top(a)) - 0.14 : -9, lb = inside ? Math.max(3.4, top(b)) - 0.14 : -9; const v = [V(a, la), V(b, lb), V(b, wall(b)), V(a, wall(a))]; first ? C.quad(...v) : C.quad(v[1], v[0], v[3], v[2]); }
      const pr2 = [A, mir(20), mir(16), mir(13.5), mir(11.5), 11.5, 13.5, 16, 20, B].map((d) => [d, wall(d)]); C.sweep(pr2.slice().map(([d, h]) => [d, h + 0.35]), first ? [s - 0.7, s + 0.6] : [s - 0.6, s + 0.7], { ...w, c: rim });
      for (let i = 0; i + 1 < pr2.length; i++) { const [a, ha] = pr2[i], [b, hb] = pr2[i + 1]; const bk = first ? 0.7 : -0.7, v = [V(a, ha - 0.3, rim, bk), V(b, hb - 0.3, rim, bk), V(b, hb + 0.35, rim, bk), V(a, ha + 0.35, rim, bk)]; first ? C.quad(...v) : C.quad(v[1], v[0], v[3], v[2]); }
      if (first && seg.land === 'tr') { for (const d of [-5.2, -1.7, 1.8, 5.3]) { pr.box(s - 0.6, d, 8.55, 9.55, 0.3, 1.0, [0.03, 0.03, 0.03]); gl.box(s - 0.78, d, 8.75, 9.35, 0.06, 0.6, [0.004, 0.2, 0.045]); } }
    }
  }
  lamp(geo, s) {
    const pr = geo('prop'), gl = geo('glow'), col = [0.42, 0.44, 0.47]; pr.box(s, MED, 0, 10.6, 0.2, 0.2, col, { taper: 0.6 });
    for (const q of [1, -1]) { pr.tube([[s, MED, 10.2], [s, MED + q * 1.2, 10.7], [s, MED + q * 3.2, 10.85]], 0.055, col, 5); pr.box(s, MED + q * 3.7, 10.78, 10.92, 0.34, 1.15, [0.3, 0.31, 0.33]); gl.box(s, MED + q * 3.75, 10.72, 10.78, 0.26, 0.9, [1, 0.72, 0.42], { bottom: true }); }
  }
  gantry(geo, s, a, b) {
    const pr = geo('metal'), sg = geo('sign'), c = [0.62, 0.64, 0.66]; pr.box(s, EDGE_R + 1.5, -1, 8.4, 0.36, 0.36, c); pr.box(s, MED, 0, 8.4, 0.36, 0.36, c);
    for (const [h, z] of [[6.5, 0.3], [8.2, 0.3], [6.5, -0.3], [8.2, -0.3]]) pr.box(s + z, (MED + EDGE_R + 1.5) / 2, h, h + 0.14, 0.12, EDGE_R + 1.5 - MED, c, { bottom: true });
    for (let i = 0; i < 11; i++) { const d = MED + 0.6 + i * 1.75; pr.tube([[s - 0.3, d, 6.55], [s - 0.3, d + 1.6, 8.25]], 0.05, c, 4); }
    const put = (n, d) => { const w = 6.4, h = 2.56; sg.sign(s - 0.42, d - w / 2, d + w / 2, 6.15, 6.15 + h, SIGN[n]); sg.sign(s - 0.38, d - w / 2, d + w / 2, 6.15, 6.15 + h, SIGN.back, [1, 1, 1], true); }; put(a, -3.6); put(b, 4.6);
  }
  overpass(geo, s, k) {
    const C = geo('concrete'), c = [0.86, 0.85, 0.81], wd = 9, D0 = mir(34), D1 = 34, mid = (D0 + D1) / 2, len = D1 - D0;
    C.box(s, mid, 6.3, 7.5, wd - 1.6, len, [0.62, 0.61, 0.59], { uv: 4, bottom: true }); C.box(s, mid, 7.5, 7.85, wd, len + 6, c, { uv: 4, bottom: true }); for (const q of [-1, 1]) { C.box(s + q * (wd / 2 - 0.15), mid, 7.85, 8.75, 0.3, len + 6, c, { uv: 4 }); geo('metal').box(s + q * (wd / 2 - 0.15), mid, 9.05, 9.13, 0.06, len, [0.7, 0.7, 0.72]); }
    for (const d of [MED, EDGE_R + 3.2, mir(EDGE_R + 3.2)]) { for (const q of [-2.4, 2.4]) C.box(s + q, d, -9, 5.6, 0.95, 0.95, c, { uv: 4 }); C.box(s, d, 5.5, 6.3, 7.4, 1.4, c, { uv: 4, bottom: true }); }
    for (const q of [1, -1]) C.box(s, q > 0 ? 36 : mir(36), -9, 7.8, wd + 1, 6, [0.75, 0.74, 0.7], { uv: 4 });
  }
  radar(geo, s) { const pr = geo('prop'); pr.box(s, EDGE_R + 1.2, -1, 6.6, 0.18, 0.18, [0.5, 0.52, 0.54]); pr.box(s, EDGE_R - 2.2, 6.45, 6.6, 0.14, 7, [0.5, 0.52, 0.54]); for (const d of [-3.5, 0, 3.5]) { pr.box(s - 0.2, d + 2, 6.0, 6.42, 0.6, 0.34, [0.85, 0.85, 0.84]); pr.box(s - 0.52, d + 2, 6.08, 6.32, 0.05, 0.22, [0.02, 0.02, 0.03]); } }
  nature(geo, c, s0, x0, R, seg, inDeck) {
    if (inDeck) return; const T = (this.treeList = []), G = VEG[seg.id] ?? VEG[seg.kind] ?? VEG.bridge, den = this.veg ?? 1, dark = seg.kind === 'rain'; const L = (s) => ({ seg, x: s - (s0 - x0) }), overs = FURN[seg.id].o.includes(block(seg, Math.round(x0 / CH))[1]), padA = seg.pads?.find((q) => x0 + CH > q - 40 && x0 < q + 135) ?? -1e9, thick = seg.per ? 0.45 + 1.15 * sm(0.2, 0.8, vn(c * 0.083, 3.3 + seg.i)) : 1; if (seg.id === 'bridge' && viaAt(seg, x0 + 1)) return;
    const add = (s, d, kind, k = 1) => {
      const l = L(s), h = this.height(s, d, l); if (h < -14 && seg.kind === 'bridge') return; const e = d > MED ? d - 11.5 : mir(11.5) - d, p = Math.min(l.x, seg.len - l.x); if (p < 45 && e < 14) return; if (overs && Math.abs(s - s0 - 45) < 12 && e < 34) return; if (d > MED && e < 72 && l.x > padA - 40 && l.x < padA + 135) return; if (viaAt(seg, l.x) && e < 6 && h > -26) return;
      const v = V[kind], q = v[(R() * v.length) | 0], [a, b] = SIZE[kind], size = (a + R() * b) * k, t = (dark ? 0.72 : 0.82) + R() * 0.3, w = R() * 0.16; T.push([s, d, h - 0.03 * size, q[0], q[1], size, R() < 0.5 ? 1 : -1, [t * (0.96 + w), t, t * (0.98 - w)]]);
    };
    for (const side of [1, -1]) {
      const D = (e) => (side > 0 ? 11.5 + e : mir(11.5 + e)); const hedge = vn(c * 0.31 + side * 11, 2.2);
      { const [n, kinds] = G.strip; for (let i = 0; i < n * den * (0.35 + 1.3 * hedge); i++) { const k = pickW(kinds, R()); add(s0 + R() * CH, D(k === 'bush' ? 4 + R() ** 1.4 * 12 : 8 + R() * 13), k, k === 'bush' ? 1 : 0.85); } }
      { const [n, kinds] = G.open; for (let i = 0; i < n * den; i++) add(s0 + R() * CH, D(20 + R() ** 1.4 * 420), pickW(kinds, R())); }
      { const [n, thr, kinds] = G.woods; for (let i = 0; i < n * den * thick; i++) { const s = s0 + R() * CH, e = 24 + R() ** 1.25 * 620, m = vn(s / 150 + side * 9, e / 105 + 3) * 0.7 + vn(s / 47, e / 40 + side * 5) * 0.3; if (m > thr) add(s, D(e), pickW(kinds, R()), 1 + e / 1500); } }
    }
  }
  // what people have built in the country: villages, farms, wind and solar power, power lines, noise walls, rest areas
  country(geo, c, s0, x0, R, seg, pad) {
    const id = seg.kind, de = seg.land === 'de', L = (s) => ({ seg, x: s - (s0 - x0) }), hh = (s, d) => this.height(s, d, L(s)), rc = Math.round(x0 / CH), sc = block(seg, rc)[1], P = geo('prop'), edge = Math.min(rc, seg.n - 1 - rc) < 3; if (id === 'bridge' || edge) return;
    if (pad) this.restArea(geo, s0 + 45, R, de);
    if (['highway', 'ova', 'a9', 'a7'].includes(id) && c % 4 === 1) this.pylon(geo, s0 + 30, 92, hh(s0 + 30, 92));
    if (id !== 'rain' && id !== 'bolu') { for (const side of [1, -1]) if (vn(c * 0.71 + side * 5, 8) > 0.72) for (let i = 0; i < 3; i++) { const d = side > 0 ? 70 + R() * 120 : mir(70 + R() * 120), s = s0 + R() * CH; if (!(side > 0 && pad)) this.house(geo, s, d, hh(s, d), 9 + R() * 5, 8 + R() * 3, 4 + R() * 2.4, R); } }
    const town = { highway: [6, 24], bolu: [], ova: [7, 18, 28], a9: [5, 17, 30], a7: [6, 20, 30] }[id]; if (town?.includes(sc)) { const side = sc % 2 ? 1 : -1, c0 = 190 + R() * 60, D = (e) => (side > 0 ? 11.5 + e : mir(11.5 + e)); for (let i = 0; i < 30; i++) { const a = R() * 6.28, r = 18 + R() ** 0.7 * 88, s = s0 + 45 + Math.cos(a) * r * 0.9, d = D(c0 + Math.sin(a) * r); this.house(geo, s, d, hh(s, d), 9 + R() * 5, 8 + R() * 3, 3.4 + R() * 3, R); } const d = D(c0); if (de) this.church(geo, s0 + 45, d, hh(s0 + 45, d)); else this.mosque(geo, s0 + 45, d, hh(s0 + 45, d) - 1, 0.62); }
    if (id === 'a9' || id === 'ova' || (id === 'a7' && sc % 3 === 0)) { const n = id === 'a9' ? (sc > 9 && sc < 16) || sc > 24 : sc > 18; if (n || id === 'a7') { const side = R() < 0.6 ? 1 : -1, d = side > 0 ? 170 + R() * 330 : mir(170 + R() * 330), s = s0 + R() * CH; this.turbine(geo, s, d, hh(s, d)); } }
    if ((id === 'a9' && (sc === 10 || sc === 11)) || (id === 'ova' && (sc === 11 || sc === 12))) for (let r = 0; r < 9; r++) for (let k = 0; k < 5; k++) { const s = s0 + 9 + k * 18, d = mir(52 + r * 7.5), h = hh(s, d), f = P.frame(s), q = [0.012, 0.02, 0.05], v = (z, x, y) => P.v(f, d + x, h + y, 0.45, 0.89, 0, 0, 0, q, z); P.quad(v(8.4, -1.7, 2.5), v(8.4, 1.7, 0.8), v(-8.4, 1.7, 0.8), v(-8.4, -1.7, 2.5)); for (const z of [-6, 0, 6]) P.box(s + z, d, h - 0.4, h + 1.6, 0.1, 0.1, [0.5, 0.52, 0.54]); }
    if (id === 'a9' && sc >= 3 && sc <= 6) { const g = geo('concrete'), l = []; for (let i = 0; i <= 12; i++) l.push(s0 + i * CH / 12); const o = EDGE_R + 3.1; g.sweep([[o + 0.12, -1], [o + 0.12, 4.2], [o - 0.12, 4.2], [o - 0.12, -1]], l, { ws: 4, us: 4, w0: s0, c: [0.62, 0.68, 0.58] }); for (let s = s0 + 2.5; s < s0 + CH; s += 5) P.box(s, o, -1, 4.35, 0.2, 0.34, [0.3, 0.34, 0.32]); }
    if (id === 'bolu' && sc % 5 === 2) { const s = s0 + 20, d = mir(60); const h = hh(s, d); P.box(s, d, h, h + 38, 0.9, 0.9, [0.75, 0.2, 0.16], { taper: 0.3 }); P.box(s, d, h + 14, h + 24, 0.8, 0.8, [0.9, 0.9, 0.9], { taper: 0.75 }); geo('beacon').box(s, d, h + 38, h + 38.6, 0.5, 0.5, [1, 0.05, 0.03]); }
    if (de && sc % 6 === 4) { P.box(s0 + 70, EDGE_R + 1.7, -1, 1.55, 0.35, 0.4, [0.95, 0.42, 0.02]); P.box(s0 + 70, EDGE_R + 1.7, 1.55, 1.65, 0.4, 0.45, [0.9, 0.9, 0.88]); } // emergency telephone
  }
  restArea(geo, s, R, de) {
    const C = geo('concrete'), P = geo('prop'), gl = geo('glow'), sg = geo('sign'), X = (e) => 11.5 + e, main = de ? [0.02, 0.09, 0.36] : [0.75, 0.03, 0.03], white = [0.88, 0.88, 0.86];
    C.box(s + 10, X(33), -1.4, -0.14, 128, 58, [0.36, 0.365, 0.37], { uv: 4 }); C.box(s, X(19), -0.14, 0.02, 26, 4.2, [0.8, 0.79, 0.75], { uv: 4 }); for (const x of [-12, 12]) for (const e of [14, 24]) P.box(s + x, X(e), -0.2, 5.1, 0.5, 0.5, white); P.box(s, X(19), 5.0, 6.1, 32, 15, white, { bottom: true }); P.box(s, X(19), 5.25, 5.85, 32.1, 15.1, main); for (const x of [-9, 0, 9]) for (const e of [16, 22]) { gl.box(s + x, X(e), 4.95, 5.0, 1.6, 1.2, [1, 0.96, 0.9], { bottom: true }); } for (const x of [-7, 0, 7]) { P.box(s + x, X(19), 0, 1.9, 0.9, 0.6, main); P.box(s + x, X(19), 1.1, 1.6, 0.92, 0.5, [0.02, 0.02, 0.03]); }
    C.box(s + 2, X(42), -0.3, 4.6, 34, 13, white, { uv: 4 }); P.box(s + 2, X(35.4), 0.5, 3.3, 31, 0.2, [0.03, 0.04, 0.05]); P.box(s + 2, X(35.2), 3.6, 4.4, 34, 0.3, main); P.box(s - 26, X(9), -0.2, 11, 0.5, 2.6, white); P.box(s - 26, X(9), 6.5, 10.8, 0.6, 2.8, main); sg.sign(s - 26.4, X(7.75), X(10.25), 7.2, 10.2, SIGN.park0);
    for (let i = 0; i < 5; i++) { const z = s + 34 + i * 6.2, e = 40, col = [[0.85, 0.85, 0.83], [0.05, 0.16, 0.4], [0.4, 0.04, 0.05], [0.8, 0.55, 0.05], [0.2, 0.36, 0.25]][(R() * 5) | 0]; P.box(z, X(e), 1.1, 3.95, 2.5, 13.4, col); P.box(z, X(e), 0.35, 1.1, 2.1, 12.4, [0.05, 0.05, 0.05]); P.box(z, X(e - 8.7), 0.45, 3.6, 2.4, 2.3, [0.85, 0.85, 0.84]); P.box(z, X(e - 9.88), 1.9, 2.9, 2.2, 0.06, [0.02, 0.03, 0.04]); }
    if (!de) { P.box(s - 34, X(14), -0.3, 24, 0.24, 0.24, [0.8, 0.8, 0.8], { taper: 0.6 }); const f = sg.frame(s - 34), u = SIGN.flag, q = (x, y, a, b) => sg.v(f, X(14) + x, y, 0, 0, -1, a, b, [1, 1, 1]); sg.quad(q(0.1, 19.6, u[0], u[1]), q(6.2, 19.2, u[2], u[1]), q(6.2, 23.2, u[2], u[3]), q(0.1, 23.6, u[0], u[3])); sg.quad(q(6.2, 19.2, u[2], u[1]), q(0.1, 19.6, u[0], u[1]), q(0.1, 23.6, u[0], u[3]), q(6.2, 23.2, u[2], u[3])); }
    for (const x of [-40, 20, 62]) { P.box(s + x, X(29), -0.2, 11, 0.18, 0.18, [0.45, 0.47, 0.5], { taper: 0.6 }); P.box(s + x, X(29), 11, 11.15, 0.4, 2.6, [0.3, 0.31, 0.33]); }
  }
  turbine(geo, s, d, h) { const P = geo('prop'), w = [0.86, 0.87, 0.88], H = 96; P.tube([[s, d, h - 1], [s, d, h + 1]], 2.6, [0.6, 0.6, 0.58], 12); for (let i = 0; i < 6; i++) P.tube([[s, d, h + H * i / 6], [s, d, h + H * (i + 1) / 6]], 2.1 - i * 0.2, i === 4 ? [0.7, 0.12, 0.08] : w, 12); P.box(s + 1.5, d, h + H - 0.4, h + H + 3.4, 9, 3.4, w, { bottom: true }); geo('beacon').box(s + 4, d, h + H + 3.4, h + H + 4, 0.6, 0.6, [1, 0.05, 0.03]); this.spinners.push([s - 3.6, d, h + H + 1.6, -at(s).th]); }
  church(geo, s, d, h) { const P = geo('prop'), w = [0.86, 0.83, 0.74], r = [0.3, 0.09, 0.06], sl = [0.1, 0.11, 0.13]; P.box(s, d, h - 2, h + 9, 22, 10, w); const f = P.frame(s), V2 = (x, z, y, nx, ny, nz = 0) => P.v(f, d + x, h + y, nx, ny, nz, 0, 0, r, -z); P.quad(V2(0, -11.4, 15.4, -0.7, 0.7), V2(0, 11.4, 15.4, -0.7, 0.7), V2(-5.7, 11.4, 8.7, -0.7, 0.7), V2(-5.7, -11.4, 8.7, -0.7, 0.7)); P.quad(V2(5.7, -11.4, 8.7, 0.7, 0.7), V2(5.7, 11.4, 8.7, 0.7, 0.7), V2(0, 11.4, 15.4, 0.7, 0.7), V2(0, -11.4, 15.4, 0.7, 0.7)); P.i.push(V2(-5, -11, 8.9, 0, 0, -1), V2(5, -11, 8.9, 0, 0, -1), V2(0, -11, 15, 0, 0, -1)); P.box(s - 13, d, h - 2, h + 21, 6, 6, w); P.box(s - 13, d, h + 15.5, h + 18.5, 6.06, 2.2, sl); P.box(s - 13, d, h + 21, h + 40, 6.4, 6.4, sl, { taper: 0.03 }); }
  // free-flow toll: a steel frame with cameras and antennas over every lane
  toll(geo, s) { const P = geo('metal'), sg = geo('sign'), c = [0.86, 0.87, 0.88]; for (const x of [0, 9]) { for (const d of [EDGE_R + 1.6, MED]) P.box(s + x, d, -1, 8, 0.5, 0.5, c); P.box(s + x, (EDGE_R + 1.6 + MED) / 2, 7.3, 8.1, 0.6, EDGE_R + 1.6 - MED, c, { bottom: true }); } const pr = geo('prop'); for (const l of [-5.25, -1.75, 1.75, 5.25]) for (const x of [0, 9]) { pr.box(s + x - 0.5, l - 0.6, 6.75, 7.25, 0.5, 0.35, [0.1, 0.1, 0.11]); pr.box(s + x - 0.5, l + 0.5, 6.9, 7.3, 0.7, 0.5, [0.92, 0.92, 0.9]); } sg.sign(s - 0.4, -2.6, 3.8, 8.15, 10.7, SIGN.hgs); }
  // a wide bridge for deer, planted like the land around it
  greenBridge(geo, s, R) { const C = geo('concrete'), c = [0.8, 0.79, 0.74], w = 34, D0 = mir(17), D1 = 17, mid = MED; for (const d of [MED, D0, D1]) C.box(s, d, -9, 6.4, w, 1.2, c, { uv: 4 }); C.box(s, mid, 6.4, 8.2, w, D1 - D0 + 30, c, { uv: 4, bottom: true }); const g = geo('terrain'), rows = []; for (let i = 0; i <= 6; i++) { const f = g.frame(s - w / 2 + 0.4 + (w - 0.8) * i / 6), row = []; for (let j = 0; j <= 10; j++) { const d = D0 - 15 + (D1 - D0 + 30) * j / 10; row.push(g.v(f, d, 8.3 + 0.5 * R(), 0, 1, 0, d, s + i * 5, [0, 1, 1])); } rows.push(row); if (i) for (let j = 0; j < 10; j++) g.quad(rows[i - 1][j], rows[i - 1][j + 1], row[j + 1], row[j]); } for (let i = 0; i < 26; i++) { const v = V[R() < 0.8 ? 'bush' : 'birch'], q = v[(R() * v.length) | 0], t = 0.85 + R() * 0.3; this.treeList.push([s - w / 2 + 3 + R() * (w - 6), D0 - 12 + R() * (D1 - D0 + 24), 8.2, q[0], q[1], 3 + R() * 3, 1, [t, t, t]]); } for (const q of [-1, 1]) for (let d = D0 - 14; d < D1 + 14; d += 2.5) geo('prop').box(s + q * (w / 2 - 0.3), d + 1.2, 8.2, 10, 0.12, 2.44, [0.22, 0.15, 0.08]); }
  house(geo, s, d, h, ls, wd, H, R) { const wall = [[0.86, 0.84, 0.77], [0.8, 0.72, 0.57], [0.74, 0.76, 0.77]][(R() * 3) | 0]; this.building(geo, s, d, h - 2, H + 2, ls, wd, 5, R(), wall, 0.3, (R(), 0), true); const P = geo('prop'), y = h + H, yaw = 0; const f = P.frame(s), rr = [0.45, 0.13, 0.07]; const a = wd / 2 + 0.6, l = ls / 2 + 0.6, k = 2.2, n = a / Math.hypot(a, k), m = k / Math.hypot(a, k); const V = (x, z, hh, nx, ny, nz = 0) => P.v(f, d + x, hh, nx, ny, nz, 0, 0, rr, -z); P.quad(V(0, -l, y + k, -m, n), V(0, l, y + k, -m, n), V(-a, l, y - 0.2, -m, n), V(-a, -l, y - 0.2, -m, n)); P.quad(V(a, -l, y - 0.2, m, n), V(a, l, y - 0.2, m, n), V(0, l, y + k, m, n), V(0, -l, y + k, m, n)); P.i.push(V(-a, -l, y - 0.2, 0, 0, -1), V(a, -l, y - 0.2, 0, 0, -1), V(0, -l, y + k, 0, 0, -1)); P.i.push(V(a, l, y - 0.2, 0, 0, 1), V(-a, l, y - 0.2, 0, 0, 1), V(0, l, y + k, 0, 0, 1)); }
  pylon(geo, s, d, h) { const m = geo('prop'), c = [0.5, 0.52, 0.54], t = (a, b, r = 0.09) => m.tube([a, b], r, c, 4); const H = 34; for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { t([s + z * 3, d + x * 3, h - 1], [s + z * 0.6, d + x * 0.6, h + 24], 0.13); t([s + z * 0.6, d + x * 0.6, h + 24], [s, d, h + H], 0.1); } for (let i = 0; i < 6; i++) { const u = i / 6, r = 3 - 2.4 * u, r2 = 3 - 2.4 * (u + 1 / 6), y = h + u * 24, y2 = h + (u + 1 / 6) * 24; for (const q of [-1, 1]) { t([s + r * q, d - r, y], [s + r2 * q, d + r2, y2], 0.05); t([s + r * q, d + r, y], [s + r2 * q, d - r2, y2], 0.05); } } for (const [y, w] of [[21, 8], [26, 6.5], [31, 5]]) { t([s, d - w, h + y], [s, d + w, h + y], 0.1); for (const q of [-1, 1]) { t([s, d + q * w, h + y], [s, d + q * w, h + y - 1.8], 0.07); const pts = []; for (let k = 0; k <= 12; k++) { const u = k / 12, S = s + u * CH * 4; pts.push([S, d + q * w, h + y - 1.8 - 46 * u * (1 - u) * 0.9 + 0]); } if (at(s).k !== null) m.tube(pts, 0.03, [0.12, 0.12, 0.12], 3); } } }
  building(geo, s, d, h, H, ls, wd, fac, seed, col, lit, yaw = 0, small = false) {
    const g = geo('facade'); g.x ??= { aB: { n: 4, a: [] } }; const a = g.x.aB.a, n0 = g.count; g.box(s, d, h, h + H, ls, wd, col, { yaw }); const n = g.count - n0; for (let i = 0; i < n; i++) a.push(fac, seed, i >= 16 ? 1 : 0, lit);
    for (let i = n0; i < g.count; i++) g.uv[i * 2 + 1] -= h; if (small) return; const P = geo('prop'); if (seed > 0.35) P.box(s + (seed - 0.5) * ls * 0.4, d + (seed * 7 % 1 - 0.5) * wd * 0.4, h + H, h + H + 2.6, ls * 0.25, wd * 0.3, [0.3, 0.3, 0.3]);
  }
  city(geo, c, s0, x0, R, seg) {
    const p = Math.min(x0, seg.len - x0 - CH); const near = p < 60; const cols = [[0.92, 0.9, 0.84], [0.85, 0.75, 0.62], [0.74, 0.78, 0.8], [0.9, 0.82, 0.74], [0.66, 0.6, 0.56]];
    for (const side of [1, -1]) {
      const D = (e) => (side > 0 ? 11.5 + e : mir(11.5 + e)); let s = s0 + 2;
      if (!near) while (s < s0 + CH - 8) { const ls = Math.min(14 + R() * 16, s0 + CH - s), wd = 14 + R() * 8; if (R() < 0.9) { const fl = 5 + ((R() * 8) | 0), e = 11 + R() * 5 + wd / 2; this.building(geo, s + ls / 2, D(e), -7.6, fl * 3.17 + 1.2, ls - 1.2, wd, 2 + ((R() * 2) | 0), R(), cols[(R() * 5) | 0], 0.32 + R() * 0.2); } s += ls; }
      for (let i = 0; i < 3; i++) { const e = 48 + R() * 60, wd = 18 + R() * 14, ls = 18 + R() * 14; const gl = R() < 0.45; if (near && e < 60) continue; this.building(geo, s0 + 12 + i * 30, D(e), -7.6, gl ? 50 + R() * 90 : 24 + R() * 30, ls, wd, gl ? (R() * 2) | 0 : 1 + ((R() * 3) | 0), R(), gl ? [1, 1, 1] : cols[(R() * 5) | 0], 0.26 + R() * 0.25); }
      if (seg.land === 'de' && !near && Math.abs(x0 / seg.len - 0.5) < 0.24) { const h = 150 + R() * 110, d = D(70 + R() * 210), ls = 26 + R() * 14, sd = R(), P = geo('prop'); this.building(geo, s0 + 25, d, -7.6, h, ls, ls * 0.9, (R() * 2) | 0, 0.1, [1, 1, 1], 0.45, R()); if (sd < 0.35) P.box(s0 + 25, d, h - 7.6, h + 26, ls, ls * 0.9, [0.2, 0.17, 0.15], { taper: 0.02 }); else if (sd < 0.7) { this.building(geo, s0 + 25, d, h - 7.6, 24, ls * 0.6, ls * 0.5, 0, 0.1, [1, 1, 1], 0.5); P.tube([[s0 + 25, d, h + 15], [s0 + 25, d, h + 62]], 0.7, [0.5, 0.5, 0.52], 6); geo('beacon').box(s0 + 25, d, h + 62, h + 63.4, 1.3, 1.3, [1, 0.06, 0.03]); } geo('glow').box(s0 + 25, d, h - 9, h - 7.8, ls + 0.3, ls * 0.9 + 0.3, sd < 0.5 ? [0.5, 0.36, 0.05] : [0.1, 0.22, 0.6]); }
      if (R() < 0.6) { const h = 90 + R() * 110; this.building(geo, s0 + 45, D(150 + R() * 120), -7.6, h, 30, 30, (R() * 2) | 0, R(), [1, 1, 1], 0.35 + R() * 0.2); geo('beacon').box(s0 + 45, D(200), h - 6, h - 4.6, 1.2, 1.2, [1, 0.06, 0.03]); }
      const gl = geo('glow'); for (let k = 0; k < 4; k++) gl.box(s0 + 10 + k * 23, D(4.5), -1.6, -1.45, 0.3, 0.6, [1, 0.7, 0.4], { bottom: true });
      if (R() < 0.3 && !near) { const e = 9, ss = s0 + 40; geo('prop').box(ss + 0.3, D(e), -7, 7, 0.5, 0.5, [0.3, 0.3, 0.32]); const sg = geo('sign'); if (side > 0) { sg.sign(ss, D(e) - 5, D(e) + 5, 5, 10, SIGN.ad1); sg.sign(ss + 0.1, D(e) - 5, D(e) + 5, 5, 10, SIGN.back, [1, 1, 1], true); } }
    }
  }
  trees(list, base, mat = M.tree) {
    const g = new THREE.InstancedBufferGeometry(); g.index = this.quad.index; g.setAttribute('position', this.quad.attributes.position); g.setAttribute('normal', this.quad.attributes.normal); g.setAttribute('uv', this.quad.attributes.uv); const n = list.length, a = new Float32Array(n * 4), cc = new Float32Array(n * 3), m = new THREE.InstancedMesh(g, mat, n), X = new THREE.Matrix4(), f = {}; let maxd = 0;
    list.forEach(([s, d, h, col, row, size, flip, tint], i) => { at(s, f); const x = f.x + Math.cos(f.th) * d - base.x, z = f.z + Math.sin(f.th) * d - base.z, y = f.y + h - base.y; X.makeTranslation(x, y, z); m.setMatrixAt(i, X); a.set([col, row, size, flip], i * 4); cc.set(tint, i * 3); maxd = Math.max(maxd, Math.hypot(x, y, z) + size); });
    g.setAttribute('aT', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(cc, 3)); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), maxd); m.castShadow = true; m.customDepthMaterial = M.treeDepth; m.receiveShadow = false; return m;
  }
  // ---- the Bosphorus bridge, its water and both shores ------------------------------------------------------------------
  makeBridge(zid) {
    const osm = zid === 'osman', base = { x: 0, y: 0, z: 0 }, G = {}, geo = (k) => (G[k] ??= new FlatGeo(base)); if (zid === 'bridge') { const g = buildBogaz(this, base); this.boats = g.userData.ships; return g; } const { a, b, t1, t2, sea } = BRIDGE, R = rng(77), mid = (t1 + t2) / 2, off = EDGE_R + 1.9, top = osm ? 128 : 92, tc = osm ? [0.72, 0.73, 0.74] : [0.6, 0.62, 0.65]; this.bridgeSpan = [a, b];
    const P = geo('prop'), st = [0.55, 0.57, 0.6]; const deckY = (x) => bridgeY(x);
    const cable = (x) => { if (x < t1) { const u = (x - a) / (t1 - a); return deckY(x) + 1.5 + (top - 1.5) * u * u * 0.55 + (top - 1.5) * u * 0.45; } if (x > t2) { const u = (b - x) / (b - t2); return deckY(x) + 1.5 + (top - 1.5) * u * u * 0.55 + (top - 1.5) * u * 0.45; } const u = (x - mid) / ((t2 - t1) / 2); return deckY(x) + 5 + (top - 5) * u * u; };
    for (const d of [off, mir(off)]) {
      const pts = []; for (let x = a; x <= b + 0.1; x += 15) pts.push([x, d, cable(x)]); P.tube(pts, 0.34, [0.62, 0.64, 0.66], 8); for (let x = a + 30; x < b; x += 15) if (Math.abs(x - t1) > 8 && Math.abs(x - t2) > 8) P.tube([[x, d, deckY(x) - 1], [x, d, cable(x)]], 0.055, [0.4, 0.42, 0.44], 4);
      for (const x of [t1, t2]) { const y = deckY(x), dd = d + (d > MED ? 1.4 : -1.4); for (let i = 0; i < 6; i++) { const y0 = sea - 4 + (y + top - sea + 4) * i / 6, y1 = sea - 4 + (y + top - sea + 4) * (i + 1) / 6, w = 5.6 - i * 0.35; P.box(x, dd, y0, y1, w, w * 0.72, tc); } geo('beacon').box(x, dd, y + top, y + top + 1.4, 1, 1, [1, 0.05, 0.03]); }
    }
    for (const x of [t1, t2]) for (const h of osm ? [-9, top * 0.52, top - 7] : [-9, 34, 66, top - 5]) { const y = deckY(x) + h; P.box(x, MED, y, y + (h < 0 ? 4 : 5), 3.6, off * 2 - 2 * MED + 1.5, [0.56, 0.58, 0.61], { bottom: true }); }
    for (const x of [t1, t2]) geo('concrete').box(x, MED, sea - 4, sea + 5, 26, 66, [0.7, 0.69, 0.66], { uv: 5 });
    // shores with hills and houses
    const cols = [[0.95, 0.92, 0.85], [0.88, 0.78, 0.64], [0.9, 0.86, 0.8], [0.8, 0.62, 0.5], [0.78, 0.8, 0.82]];
    for (const q of [1, -1]) {
      const T = geo('terrain'), shore = (z) => (q > 0 ? b + 40 : a - 40) + q * (260 * (vn(z / 900 + q, 5) - 0.35) + Math.abs(z) * 0.02), hill = (z, e) => { if (e < 0) return sea - 6; const n = fbm(z / 420 + q * 7, e / 380 + 3); return sea + 1.5 + sm(0, 30, e) * 5 + sm(osm ? 260 : 10, osm ? 1000 : 520, e) * ((osm ? 20 : 30) + n * (osm ? 150 : 120)); }; const nx = 26, nz = 90, row = [];
      for (let j = 0; j <= nz; j++) { const z = -4200 + 8400 * j / nz, l = []; for (let i = 0; i <= nx; i++) { const e = -30 + 1300 * (i / nx) ** 1.7, h = hill(z, e), hx = (hill(z, e + 8) - h) / 8 * q, hz = (hill(z + 8, e) - h) / 8, k = 1 / Math.hypot(hx, 1, hz); let y = h; if (Math.abs(z - MED) < 340) y = Math.min(y, sea - 6 - 0); T.p.push(z, y, -(shore(z) + q * e)); T.n.push(-hz * k, k, hx * k); T.uv.push(z, e); T.c.push(0.1, 0.9, 0.85); l.push(T.p.length / 3 - 1); } row.push(l); if (j) for (let i = 0; i < nx; i++) { const A = row[j - 1], B = l; q > 0 ? T.i.push(A[i], B[i], B[i + 1], A[i], B[i + 1], A[i + 1]) : T.i.push(A[i], B[i + 1], B[i], A[i], A[i + 1], B[i + 1]); } }
      for (let i = 0; i < (osm ? 560 : 1250); i++) { const z = (R() < 0.5 ? -1 : 1) * (330 + R() ** 1.4 * 3300), e = 8 + R() ** 1.6 * 900, x = shore(z) + q * e, h = hill(z, e) - 4, far = R(); const tall = e > 420 && R() < (osm ? 0.02 : 0.12); this.building(geo, x, z, h, tall ? 60 + R() * 90 : 11 + R() * 16, 10 + R() * 14, 10 + R() * 14, tall ? (R() * 2) | 0 : 4 + ((R() * 2) | 0), R(), cols[(R() * 5) | 0], 0.3, R() * 0.8 - 0.4, true); }
      if (osm) { const F = (z, e) => [shore(z) + q * e, z, hill(z, e) - 2]; for (let i = 0; i < 26; i++) { const g = i % 2 ? 1 : -1, [x, z, h] = F(g * (420 + (i >> 1) * 74 + R() * 20), 40 + R() * 90), r = 13 + R() * 9; P.tube([[x, z, h], [x, z, h + 13 + R() * 6]], r, [0.82, 0.82, 0.79], 20); P.tube([[x, z, h + 13], [x, z, h + 19.4]], r * 0.985, [0.7, 0.7, 0.68], 20); P.box(x, z, h + 18.6, h + 19.6, r * 1.5, r * 1.5, [0.74, 0.74, 0.72], { yaw: 0.78 }); } for (let i = 0; i < 9; i++) { const [x, z, h] = F(-640 - i * 150, 12); const cr = i % 3 ? [0.05, 0.2, 0.5] : [0.75, 0.2, 0.04]; for (const a of [-9, 9]) for (const b of [-12, 12]) P.box(x + a, z + b, h, h + 38, 1.6, 1.6, cr); P.box(x, z, h + 36, h + 40, 20, 27, cr); P.box(x - q * 22, z, h + 38, h + 41, 78, 3.4, cr); P.box(x, z, h + 40, h + 62, 2, 2, cr); } for (let i = 0; i < 7; i++) { const [x, z, h] = F(700 + i * 210, 190 + R() * 130); P.tube([[x, z, h], [x, z, h + 95]], 3.6, [0.75, 0.74, 0.72], 14); for (const y of [70, 84]) P.tube([[x, z, h + y], [x, z, h + y + 6]], 3.75, [0.7, 0.08, 0.05], 14); this.building(geo, x + 40, z, h, 18 + R() * 14, 70, 44, 3, R(), [0.7, 0.72, 0.74], 0.2, 0, true); } }
      for (const [z, e] of osm ? [[-900, 300]] : [[-560, 60], [900, 150], [-1700, 210]]) this.mosque(geo, shore(z) + q * e, z, hill(z, e) - 3, z === -560 ? 1.5 : 1.1);
    }
    // ferries
    this.boats = []; const mk = (len) => { const g = new FlatGeo(base); g.box(0, 0, 0, 3, len, len * 0.2, [0.9, 0.9, 0.88]); g.box(0, 0, 3, 5.6, len * 0.8, len * 0.18, [0.92, 0.9, 0.82]); g.box(0, 0, 5.6, 8, len * 0.62, len * 0.16, [0.93, 0.92, 0.88]); g.box(-len * 0.05, 0, 8, 12.5, 3.4, 2.6, [0.75, 0.55, 0.05]); g.box(-len * 0.05, 0, 12.5, 13.6, 3.4, 2.6, [0.05, 0.05, 0.05]); for (let i = 0; i < 2; i++) g.box(0, 0, 3.8 + i * 2.6, 4.9 + i * 2.6, len * (0.78 - i * 0.18), len * (0.184 - i * 0.02), [0.04, 0.05, 0.07]); return new THREE.Mesh(g.build(), M.prop); };
    const group = new THREE.Group(); for (const k in G) { const m = new THREE.Mesh(G[k].build(), M[k]); m.castShadow = k === 'prop' && false; m.receiveShadow = false; m.frustumCulled = false; group.add(m); }
    const cargo = (len) => { const g = new FlatGeo(base), Rb = rng(len), w = len * 0.15; g.box(0, 0, -1, 9, len, w, len % 2 ? [0.03, 0.07, 0.16] : [0.28, 0.03, 0.03]); g.box(len * 0.51, 0, 3, 11, len * 0.05, w * 0.6, [0.03, 0.07, 0.16]); g.box(0, 0, -2, 0.4, len * 0.99, w * 0.98, [0.3, 0.05, 0.04]); g.box(-len * 0.36, 0, 9, 30, len * 0.06, w * 0.96, [0.88, 0.88, 0.86]); g.box(-len * 0.36, 0, 26, 28, len * 0.062, w * 1.1, [0.03, 0.04, 0.05]); g.box(-len * 0.42, 0, 9, 33, len * 0.03, w * 0.3, [0.05, 0.2, 0.45]); const cc = [[0.55, 0.06, 0.04], [0.05, 0.2, 0.45], [0.75, 0.75, 0.72], [0.1, 0.33, 0.2], [0.75, 0.36, 0.04], [0.35, 0.36, 0.38]]; for (let x = -0.29; x < 0.46; x += 0.047) for (let k = -2; k <= 2; k++) { const n = 2 + (Rb() * 5 | 0); for (let y = 0; y < n; y++) g.box(len * x, k * w * 0.19, 9 + y * 2.7, 11.6 + y * 2.7, len * 0.044, w * 0.18, cc[(Rb() * 6) | 0]); } return new THREE.Mesh(g.build(), M.prop); };
    if (osm) for (const [x, z, l, v] of [[2050, -520, 210, 3], [2520, 760, 171, -4], [1880, 1700, 240, 2.5], [2400, -1900, 190, -3]]) { const m = cargo(l); m.rotation.y = (v > 0 ? 0 : Math.PI) - Math.PI / 2; m.position.set(z, sea, -x); group.add(m); this.boats.push([m, v, z]); }
    for (const [x, z, l, v] of [[2200, -300, 62, 6]]) { const m = mk(l); m.rotation.y = v > 0 ? 0 : Math.PI; m.position.set(z, sea, -x); group.add(m); this.boats.push([m, v, z]); m.rotation.y += Math.PI / 2; }
    const w = new THREE.Mesh(new THREE.PlaneGeometry(9000, 3200, 1, 1).rotateX(-Math.PI / 2), M.water); w.position.set(0, sea, -(a + b) / 2); group.add(w); return group;
  }
  mosque(geo, s, d, h, k) {
    const P = geo('prop'), c = [0.74, 0.72, 0.68], lead = [0.33, 0.37, 0.4]; P.box(s, d, h, h + 16 * k, 34 * k, 34 * k, c); P.box(s, d, h + 16 * k, h + 21 * k, 24 * k, 24 * k, c); const f = P.frame(s);
    const dome = (dd, bk, y, r, sq = 0.85) => { const n = 18, m = 8, b0 = P.count; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, e = j / m * Math.PI / 2, x = Math.cos(a) * Math.cos(e), z = Math.sin(a) * Math.cos(e), yy = Math.sin(e); P.v(f, d + dd + x * r, y + yy * r * sq, x, yy, -z, 0, 0, lead, z * r + bk); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = b0 + j * (n + 1) + i; P.i.push(a, a + n + 1, a + n + 2, a, a + n + 2, a + 1); } };
    dome(0, 0, h + 21 * k, 11.5 * k); for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dome(x * 12 * k, z * 12 * k, h + 14 * k, 8 * k); for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { P.tube([[s + z * 20 * k, d + x * 20 * k, h], [s + z * 20 * k, d + x * 20 * k, h + 46 * k]], 1.3 * k, c, 8); P.tube([[s + z * 20 * k, d + x * 20 * k, h + 32 * k], [s + z * 20 * k, d + x * 20 * k, h + 33.5 * k]], 2.1 * k, c, 8); P.i.push(...[]); const pt = P.count; P.box(s + z * 20 * k, d + x * 20 * k, h + 46 * k, h + 57 * k, 2.6 * k, 2.6 * k, lead, { taper: 0.03 }); }
  }
  // ---- per frame ------------------------------------------------------------------------------------------------------
  reset(s) { for (const [, g] of this.chunks) this.dispose(g); this.chunks.clear(); this.lookId = null; this.update(s, 0, true); }
  dispose(g) { this.group.remove(g); g.traverse((o) => { if (o.isMesh && !o.userData.keep) { o.geometry.dispose(); o.dispose?.(); } }); }
  update(s, dt, all = false) {
    const park = inPark(s), c0 = Math.floor(s / CH), lo = park ? PARK.c0 : Math.max(0, c0 - 2), hi = park ? PARK.c0 : c0 + this.ahead; for (const [c, g] of this.chunks) if (c < lo || c > hi) { this.dispose(g); this.chunks.delete(c); }
    let n = all ? 99 : 1; for (let c = lo; c <= hi && n > 0; c++) if (!this.chunks.has(c)) { this.buildChunk(c); n--; }
    // the look changes in the middle of each tunnel, out of sight
    const L = locate(s); let id = L.seg.id; if (id === 'tunnel') { const nx = locate(L.x < L.seg.len / 2 ? L.s0 - 5 : L.s1 + 5); id = s < 0 ? SEGS[0].id : nx.seg.id; } this.setLook(this.force ?? id); const kd = park ? 'park' : SEGS.find((g) => g.id === id)?.kind; for (const [, g] of this.chunks) if (g.userData.spin) for (const m of g.userData.spin) { m.rotation.z -= dt * 1.35; m.updateMatrix(); }
    // shader frame of reference
    M.uOY.value = origin.y; const f = at(s, this.f ??= {}); U.uPP.value.set(f.x - origin.x, f.y - origin.y, f.z - origin.z); U.uPT.value.set(Math.sin(f.th), -Math.cos(f.th)); const k = at(s + 25, {}).k * 0.5 + f.k * 0.5; U.uPK.value = Math.abs(k) < 2e-5 ? 2e-5 : k; U.uPS.value = f.sl; U.uTime.value += dt; U.uTunPh.value = s % 12; U.uLampPh.value = s % LAMP_P;
    const T = L.seg.id === 'tunnel' ? L : L.x < 60 && L.s0 > 60 ? locate(L.s0 - 1) : locate(L.s1 + 1); if (park || T.seg.id !== 'tunnel') U.uTun.value.set(1e5, 1e5 + 1); else U.uTun.value.set(T.s0 - s, T.s1 - s);
    if (kd === 'city') { const z = L.seg.kind === 'city' ? L : locate(L.x < L.seg.len / 2 ? L.s0 - 5 : L.s1 + 5); U.uLamp.value.set(z.s0 - s - 2, z.s1 - s + 2); } else U.uLamp.value.set(1e5, 1e5 + 1);
    U.uEnd.value = park ? 1e5 : this.ahead * CH; this.far.update(kd === 'park' ? '' : id, this.look, s, lo * CH, (hi + 1) * CH, U.uTun.value.x < -120 && U.uTun.value.y > 160, this.veg);
    // bridge set piece
    if (this.prime > 0 || this.warmed?.length) this.warm(id);
    const m = ((s % LOOP) + LOOP) % LOOP, B = kd === 'bridge' ? (BR = SEGS.find((g) => g.id === id)) : null; if (kd === 'bridge') this.needBridge(); if (this.bridge) this.bridge.visible = kd === 'bridge'; if (kd === 'bridge') { const bs = Math.floor(s / LOOP) * LOOP + B.s0, q = at(bs + BRIDGE.a, {}); const g = this.bridge; g.rotation.y = -q.th; const back = BRIDGE.a; g.position.set(q.x - Math.sin(q.th) * back - origin.x, q.y - bridgeY(BRIDGE.a) - origin.y, q.z + Math.cos(q.th) * back - origin.z); for (const b of this.boats) { const p = b[0].position, w = b[3] ?? 4000; p.x += b[1] * dt; if (p.x > w) p.x -= 2 * w; else if (p.x < -w) p.x += 2 * w; } M.uOrg.value.set(origin.x, origin.z); }
    // sun shadow follows the car
    const sd = U.uSunDir.value; this.sun.target.position.copy(U.uPP.value).addScaledVector(this.tmp ??= new THREE.Vector3(), 0); const fw = park ? 0 : this.shadowFwd ?? 34; this.sun.target.position.x += Math.sin(f.th) * fw; this.sun.target.position.z -= Math.cos(f.th) * fw; const ex = this.shadowHalf ?? 58, cam = this.sun.shadow.camera; if (cam.right !== ex) { cam.left = -ex; cam.right = ex; cam.top = ex; cam.bottom = -ex; cam.updateProjectionMatrix(); }
    // snap to texels to stop shimmering
    const tx = 2 * ex / this.sun.shadow.mapSize.x, t = this.sun.target.position, rt = new THREE.Vector3(-sd.z, 0, sd.x).normalize(), up = rt.clone().cross(sd).normalize(), ox = (t.dot(rt) + origin.x * rt.x + origin.z * rt.z) % tx, oy = (t.dot(up) + origin.x * up.x + origin.y * up.y + origin.z * up.z) % tx; t.addScaledVector(rt, -ox).addScaledVector(up, -oy); this.sun.position.copy(t).addScaledVector(sd, 210); this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld();
  }
  shift() { for (const [, g] of this.chunks) this.placeGroup(g); }
}
let BR = null; // the bridge in sight; the tour has two of them
const ry0 = {}; const roadY = (x) => { const B = SEGS.find((g) => g.id === 'bridge'); return at(B.s0 + x, ry0).y - at(B.s0 + BRIDGE.a, {}).y; };
export const deckLine = (x) => roadY(x);
const SEGK = (k) => (k === 'bridge' && BR && SEGS.includes(BR) ? BR : SEGS.find((g) => g.kind === k));
// three blades of a wind turbine, hub at the origin, turning around z
function bladeGeo() { const g = new FlatGeo({ x: 0, y: 0, z: 0 }), w = [0.88, 0.89, 0.9]; for (let k = 0; k < 3; k++) { const a = k * 2.0944, c = Math.cos(a), s = Math.sin(a), n0 = g.count, st = [[0, 0.9, 0.9], [6, 1.9, 0.6], [22, 1.35, 0.3], [40, 0.75, 0.16], [52, 0.15, 0.06]]; st.forEach(([r, b, t], i) => { for (const [x, z, nz] of [[-b * 0.35, t, 1], [b, t * 0.3, 1], [b, -t * 0.3, -1], [-b * 0.35, -t, -1]]) { g.p.push(x * c - r * s, x * s + r * c, z); g.n.push(0, 0, nz); g.uv.push(0, 0); g.c.push(...(i > 2 ? [0.75, 0.14, 0.1] : w)); } if (i) for (let j = 0; j < 4; j++) { const p = n0 + (i - 1) * 4, q = n0 + i * 4, m = (j + 1) % 4; g.i.push(p + j, p + m, q + m, p + j, q + m, q + j); } }); } g.box(0, 0, -1.3, 1.3, 2.6, 2.6, w); return g.build(); }
// deck height inside the bridge segment (matches road.js integration; bridge is straight there)
const by0 = {}; function bridgeY(x) { const B = SEGK('bridge'); const y0 = at(B.s0 + BRIDGE.a, by0).y, o = {}; return at(B.s0 + Math.max(BRIDGE.a - 60, Math.min(BRIDGE.b + 60, x)), o).y - y0; }
// straight-road version of Geo used for the static bridge scene: s runs along -Z
export class FlatGeo extends Geo { frame(s) { return { X: 0, Y: 0, Z: -s, c: 1, s: 0, sl: 0 }; } }
