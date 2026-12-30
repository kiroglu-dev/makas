// Smart upscaling: the scene is drawn with fewer pixels, shifted by a fraction of a pixel every frame, and put together
// from many frames at full size. Every pixel is followed back to where it was: the road and everything beside it by the
// camera, the player's car and the traffic by their own movement. The alpha channel says what a pixel belongs to
// (0 player's car, .42 traffic, .9 road, 1 the rest).
import * as THREE from 'three';
import { U } from './env.js';

export const CARS_MAX = 14;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const SEQ = Array.from({ length: 24 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

// first pass, small size: contact shadows and road reflections go in (their noise is averaged away with the rest), colours
// are packed for the merge (bright spots tamed, YCoCg), and the movement of every pixel is written beside them
export const PREP = /* glsl */`
  layout(location=0) out highp vec4 oC; layout(location=1) out highp vec2 oV;
  varying vec2 vUv; uniform sampler2D tC,tD; uniform vec2 uLo,uJ; uniform mat4 uInv,uPrev,uHero; uniform vec4 uCar[${CARS_MAX}]; uniform vec3 uCarD[${CARS_MAX}]; uniform int uCars;
  float lz(float d){ return .12*6500./(6500.-d*(6500.-.12)); }
  #ifdef REAL
  uniform sampler2D tG; uniform vec2 uG;
  #endif
  void main(){
    ivec2 ib=ivec2(gl_FragCoord.xy), hi=ivec2(uLo)-1; vec4 c=texelFetch(tC,ib,0);
    #ifdef REAL
    { float z0=lz(texelFetch(tD,ib,0).x); vec4 s=vec4(0.); float w=0.; for(int i=0;i<5;i++){ vec2 o=(i==0?vec2(0.):i==1?vec2(1.,.4):i==2?vec2(-.4,1.):i==3?vec2(-1.,-.4):vec2(.4,-1.))*uG*1.2; float z=lz(textureLod(tD,vUv+o,0.).x); float k=exp(-abs(z-z0)/(.04*z0+.05))+1e-4; s+=textureLod(tG,vUv+o,0.)*k; w+=k; } s/=w; c.rgb=c.rgb*s.a+s.rgb; }
    #endif
    c.rgb=min(max(c.rgb,0.),400.); c.rgb/=1.+max(c.r,max(c.g,c.b)); oC=vec4(dot(c.rgb,vec3(.25,.5,.25)),dot(c.rgb,vec3(.5,0.,-.5)),dot(c.rgb,vec3(-.25,.5,-.25)),c.a);
    // the nearest surface around the pixel decides the movement, so that outlines travel with their object
    ivec2 q=ib; float z=2.; for(int i=0;i<5;i++){ ivec2 p=clamp(ib+(i==0?ivec2(0):i==1?ivec2(-1,-1):i==2?ivec2(1,-1):i==3?ivec2(-1,1):ivec2(1,1)),ivec2(0),hi); float d=texelFetch(tD,p,0).x; if(d<z){ z=d; q=p; } }
    vec2 uq=(vec2(q)+.5)/uLo+uJ; vec4 w4=uInv*vec4(uq*2.-1.,z*2.-1.,1.); vec3 w=w4.xyz/w4.w; float k=q==ib?c.a:texelFetch(tC,q,0).a;
    if(k<.05) w=(uHero*vec4(w,1.)).xyz; else if(abs(k-.42)<.04){ float n=1.; int g=-1; for(int i=0;i<uCars;i++){ vec3 d=w-uCar[i].xyz; float t=dot(d,d)*uCar[i].w; if(t<n){ n=t; g=i; } } if(g>=0) w-=uCarD[g]; }
    vec4 p=uPrev*vec4(w,1.); oV=p.w>0.?uq-(p.xy/p.w*.5+.5):vec2(9.);
  }`;

// second pass, full size: the new samples join the picture gathered so far
export const RESOLVE = /* glsl */`
  varying vec2 vUv; uniform sampler2D tC,tV,tH; uniform vec2 uLo,uOut,uJ; uniform float uKeep;
  vec3 enc(vec3 c){ c=min(max(c,0.),400.); c/=1.+max(c.r,max(c.g,c.b)); return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); }
  vec3 dec(vec3 y){ float t=y.x-y.z; vec3 c=max(vec3(t+y.y,y.x+y.z,t-y.y),0.); return c/max(1.-max(c.r,max(c.g,c.b)),.0025); }
  void main(){
    vec2 st=(vUv-uJ)*uLo, b=floor(st), f=st-b-.5, R=uOut/uLo; ivec2 ib=ivec2(b), hi=ivec2(uLo)-1;
    vec3 m1=vec3(0.), m2=vec3(0.); vec4 cur=vec4(0.); float W=0., best=0.;
    ivec2 sd=ivec2(f.x<0.?-1:1,f.y<0.?-1:1); for(int i=0;i<6;i++){ ivec2 o=i==0?ivec2(0):i==1?ivec2(sd.x,0):i==2?ivec2(0,sd.y):i==3?ivec2(-sd.x,0):i==4?ivec2(0,-sd.y):sd; vec4 s=texelFetch(tC,clamp(ib+o,ivec2(0),hi),0); m1+=s.rgb; m2+=s.rgb*s.rgb; vec2 d=(vec2(o)-f)*R; float w=exp(-1.9*dot(d,d))+1e-5; cur+=s*w; W+=w; best=max(best,w); }
    cur/=W; m1/=6.; vec3 sg=sqrt(max(m2/6.-m1*m1,0.));
    vec2 vel=texelFetch(tV,clamp(ib,ivec2(0),hi),0).xy, h=vUv-vel;
    if(uKeep<.5||h.x<0.||h.x>1.||h.y<0.||h.y>1.){ gl_FragColor=vec4(dec(cur.xyz),cur.a); return; }
    // history, sharp five-tap Catmull-Rom
    vec2 hp=h*uOut, tc=floor(hp-.5)+.5, g=hp-tc, w0=g*(-.5+g*(1.-.5*g)), w1=1.+g*g*(-2.5+1.5*g), w2=g*(.5+g*(2.-1.5*g)), w3=g*g*(-.5+.5*g), wm=w1+w2, tm=(tc+w2/wm)/uOut, t0=(tc-1.)/uOut, t3=(tc+2.)/uOut;
    float k0=wm.x*w0.y,k1=w0.x*wm.y,k2=wm.x*wm.y,k3=w3.x*wm.y,k4=wm.x*w3.y; vec4 a2=textureLod(tH,tm,0.); vec3 lim=a2.rgb*4.+.05;
    vec3 old=enc((min(textureLod(tH,vec2(tm.x,t0.y),0.).rgb,lim)*k0+min(textureLod(tH,vec2(t0.x,tm.y),0.).rgb,lim)*k1+a2.rgb*k2+min(textureLod(tH,vec2(t3.x,tm.y),0.).rgb,lim)*k3+min(textureLod(tH,vec2(tm.x,t3.y),0.).rgb,lim)*k4)/(k0+k1+k2+k3+k4));
    // colours that the pixel's surroundings do not have any more are pulled back in
    float px=length(vel*uOut); vec3 hf=sg*mix(1.35,1.,smoothstep(2.,30.,px))+.0025, dl=old-m1, u=abs(dl/hf); float mu=max(u.x,max(u.y,u.z)); if(mu>1.) old=m1+dl/mu;
    float al=mix(.028,.13,best); al=mix(al,max(al,.12),smoothstep(6.,60.,px)); al=mix(al,.22,clamp((mu-2.)*.12,0.,1.));
    vec3 r=dec(mix(old,cur.xyz,al)); if(any(isnan(r))||any(isinf(r))) r=dec(cur.xyz); gl_FragColor=vec4(r,mix(clamp(a2.a,0.,1.),cur.a,max(al,.15)));
  }`;

const v2 = () => ({ value: new THREE.Vector2() }), m4 = () => ({ value: new THREE.Matrix4() }), nil = () => ({ value: null });
export const prepUniforms = () => ({ tC: nil(), tD: nil(), tG: nil(), uG: v2(), uLo: v2(), uJ: v2(), uInv: m4(), uPrev: m4(), uHero: m4(), uCar: { value: Array.from({ length: CARS_MAX }, () => new THREE.Vector4()) }, uCarD: { value: Array.from({ length: CARS_MAX }, () => new THREE.Vector3()) }, uCars: { value: 0 } });
export const resolveUniforms = () => ({ tC: nil(), tV: nil(), tH: nil(), uLo: v2(), uOut: v2(), uJ: v2(), uKeep: { value: 0 } });

export class Jitter {
  constructor() { this.i = 0; this.x = this.y = 0; }
  // moves the picture by part of a pixel; w, h: size the scene is drawn at
  on(cam, w, h) { const [a, b] = SEQ[(this.i = (this.i + 1) % SEQ.length)], e = cam.projectionMatrix.elements; this.x = a / w; this.y = b / h; this.e8 = e[8]; this.e9 = e[9]; e[8] += this.x * 2; e[9] += this.y * 2; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); U.uTaaF.value = this.i; }
  off(cam) { const e = cam.projectionMatrix.elements; e[8] = this.e8; e[9] = this.e9; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
}

// how the player's car and the traffic moved since the last frame, both in today's coordinates (shift: floating origin)
export class Motion {
  constructor() { this.last = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.t = new THREE.Matrix4(); this.ok = false; this.pos = new WeakMap(); this.v = new THREE.Vector3(); }
  hero(u, root, shift, cut) { const m = root.matrixWorld; if (shift) this.last.premultiply(this.t.makeTranslation(-shift.x, -shift.y, -shift.z)); if (cut || !this.ok) this.last.copy(m); this.ok = true; u.uHero.value.copy(this.last).multiply(this.inv.copy(m).invert()); this.last.copy(m); }
  // list: cars with their distance; at(c, v): where the car is now
  cars(u, list, at, shift, cut) {
    let n = 0; const near = (this.near ??= []); near.length = 0; for (const c of list) if (c.dist < 420) near.push(c); near.sort((a, b) => a.dist - b.dist);
    for (const c of list) { const v = at(c, this.v); let o = this.pos.get(c); if (!o) this.pos.set(c, (o = { p: v.clone(), d: new THREE.Vector3() })); else if (shift) o.p.sub(shift); o.d.copy(v).sub(o.p); if (cut || o.d.lengthSq() > 400) o.d.set(0, 0, 0); o.p.copy(v); }
    for (const c of near) { if (n >= CARS_MAX) break; const o = this.pos.get(c), r = c.hl + 1.6; u.uCar.value[n].set(o.p.x, o.p.y + 1, o.p.z, 1 / (r * r)); u.uCarD.value[n].copy(o.d); n++; } u.uCars.value = n;
  }
}
