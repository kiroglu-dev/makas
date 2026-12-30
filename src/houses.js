import * as THREE from 'three';
import { U, patch } from './env.js';
import { FACADE } from './materials.js';

// one house drawn thousands of times: walls with a facade, and a hipped roof over the eaves (flat when the roof height is 0)
let unit;
function house() {
  if (unit) return unit; const p = [], n = [], k = [], ix = [], face = (q, m, r) => { const b = p.length / 3; for (const v of q) { p.push(...v); n.push(...m); k.push(r); } ix.push(b, b + 1, b + 2); if (q.length > 3) ix.push(b, b + 2, b + 3); };
  const h = 0.5, e = 0.53, r = 0.27; face([[-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h]], [0, 0, 1], 0); face([[h, 0, -h], [-h, 0, -h], [-h, 1, -h], [h, 1, -h]], [0, 0, -1], 0); face([[h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h]], [1, 0, 0], 0); face([[-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h]], [-1, 0, 0], 0);
  face([[-e, 1, e], [e, 1, e], [r, 2, 0], [-r, 2, 0]], [0, 0, 1], 1); face([[e, 1, -e], [-e, 1, -e], [-r, 2, 0], [r, 2, 0]], [0, 0, -1], 1); face([[e, 1, e], [e, 1, -e], [r, 2, 0]], [1, 0, 0], 1); face([[-e, 1, -e], [-e, 1, e], [-r, 2, 0]], [-1, 0, 0], 1);
  return (unit = { p: new THREE.Float32BufferAttribute(p, 3), n: new THREE.Float32BufferAttribute(n, 3), k: new THREE.Float32BufferAttribute(k, 1), i: new THREE.Uint16BufferAttribute(ix, 1) });
}
// pre: GLSL that sets hP (where the house stands) and hK (0 hides it)
export function houseMat(key, pre = 'vec3 hP=iP.xyz; float hK=1.;', pars = '', uniforms = {}) {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.78 }), {
    ...FACADE, key, real: 0, uniforms: { ...FACADE.uniforms, ...uniforms }, fPars: FACADE.fPars + ' varying vec3 vHC;',
    vPars: `attribute float aK; attribute vec4 iP,iS,iB; attribute vec3 iC; varying vec2 vF; varying vec4 vB; varying vec3 vHC; ${pars}`,
    vNormal: `${pre} float hc=cos(iP.w), hs=sin(iP.w); { vec3 o=normal; if(aK>.5) o=normalize(vec3(normal.x*iS.w/(iS.x*.25),1.,normal.z*iS.w/(iS.z*.5))); objectNormal=vec3(o.x*hc-o.z*hs,o.y,o.x*hs+o.z*hc); }`,
    vBegin: `{ vec3 q=vec3(position.x*iS.x,min(position.y,1.)*iS.y+max(position.y-1.,0.)*iS.w,position.z*iS.z)*hK; transformed=vec3(q.x*hc-q.z*hs,q.y,q.x*hs+q.z*hc)+hP; vF=vec2(abs(normal.x)>.5?position.z*iS.z:position.x*iS.x,position.y*iS.y); vB=vec4(iB.x,iB.y,aK,iB.z); vHC=aK>.5?(iB.w<0.?vec3(.17,.165,.16):mix(vec3(.30,.105,.058),vec3(.42,.17,.09),iB.w)):iC; }`,
    vEnd: '', post: (f) => FACADE.post(f).replaceAll('vColor', 'vHC').replace('vec3(.16,.155,.15)', 'vHC').replace('mix(t.rgb*vHC.rgb,t.rgb*.55,t.a)', 'mix(mix(t.rgb,vec3(.86),.72)*vHC,t.rgb*.55+.03,t.a*.82)'),
  });
}
// list: [x, y, z, yaw, length, height, width, roof height, facade, seed, lit, roof tint (-1: flat grey), [r, g, b]]
export function houseMesh(list, mat) {
  const u = house(), g = new THREE.InstancedBufferGeometry(), n = list.length, P = new Float32Array(n * 4), S = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 3), box = new THREE.Box3(), v = new THREE.Vector3();
  g.index = u.i; g.setAttribute('position', u.p); g.setAttribute('normal', u.n); g.setAttribute('aK', u.k); list.forEach((q, i) => { P.set([q[0], q[1], q[2], q[3]], i * 4); S.set([q[4], q[5], q[6], q[7]], i * 4); B.set([q[8], q[9], q[10], q[11]], i * 4); C.set(q[12], i * 3); box.expandByPoint(v.set(q[0], q[1], q[2])); });
  for (const [k, a, m] of [['iP', P, 4], ['iS', S, 4], ['iB', B, 4], ['iC', C, 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, m)); g.instanceCount = n; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 90; return new THREE.Mesh(g, mat);
}
