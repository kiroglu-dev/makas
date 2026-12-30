// HDR scene target -> (smart upscaling) -> bloom chain -> camera motion blur, tone mapping, lens effects
import * as THREE from 'three';
import { U } from './env.js';
import { PREP, RESOLVE, prepUniforms, resolveUniforms, Jitter, Motion } from './taa.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });

export class Post {
  constructor(renderer) {
    this.r = renderer; this.scale = 1; this.samples = 4; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.tri); this.sc.matrixAutoUpdate = false;
    this.down = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first,uF; uniform sampler2D tF; vec3 S(vec2 o){ vec3 c=texture2D(t,vUv+o*px).rgb; if(uF*first>.5){ vec4 q=textureLod(tF,vUv+o*px,0.); c=c*q.a+q.rgb; } if(any(isnan(c))||any(isinf(c))) c=vec3(0.); return clamp(c,0.,400.); } float L(vec3 c){ return max(c.r,max(c.g,c.b)); }
      void main(){ vec3 a=S(vec2(-1.,-1.)),b=S(vec2(1.,-1.)),c=S(vec2(-1.,1.)),d=S(vec2(1.,1.)),e=S(vec2(0.)); if(first>.5){ float wa=1./(1.+L(a)),wb=1./(1.+L(b)),wc=1./(1.+L(c)),wd=1./(1.+L(d)),we=1./(1.+L(e)); vec3 r=(a*wa+b*wb+c*wc+d*wd+e*we)/(wa+wb+wc+wd+we); r=min(r,vec3(90.)); gl_FragColor=vec4(r,1.); } else gl_FragColor=vec4((a+b+c+d)*.2+e*.2,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 }, tF: { value: null }, uF: { value: 0 } });
    this.up = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0.); c+=texture2D(t,vUv).rgb*4.; c+=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*2.; c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(c/16.*k,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.up.blending = THREE.CustomBlending; this.up.blendSrc = this.up.blendDst = THREE.OneFactor; this.up.transparent = true;
    this.fin = mat(/* glsl */`
      #ifndef N_MB
      #define N_MB 5
      #endif
      varying vec2 vUv; uniform sampler2D tC,tB,tD; uniform mat4 uInv,uPrev; uniform float uExp,uBloom,uMB,uTime,uVig,uDesat,uRain,uSpeed,uFlashW,uAsp; uniform vec2 uRes; uniform vec2 uLook;
      #ifdef TAA
      uniform sampler2D tV,tF; uniform float uF;
      #define SHARPEN .95
      #else
      #define SHARPEN .55
      #endif
      #ifdef REAL
      uniform sampler2D tG; uniform vec2 uG,uDof; float coc(float z){ return clamp((z-uDof.y-2.2)/z*1.5,0.,1.); } float lz(float d){ return .12*6500./(6500.-d*(6500.-.12)); }
      vec4 gi(vec2 p){ float z0=lz(textureLod(tD,p,0.).x); vec4 s=vec4(0.); float w=0.; for(int i=0;i<9;i++){ vec2 o=vec2(float(i%3)-1.,float(i/3)-1.)*uG*1.2; float z=lz(textureLod(tD,p+o,0.).x); float k=exp(-abs(z-z0)/(.04*z0+.05))+1e-4; s+=textureLod(tG,p+o,0.)*k; w+=k; } return s/w; }
      #endif
      vec4 T(vec2 p){ return min(max(textureLod(tC,p,0.),0.),400.); }
      float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 h32(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
      // AgX (Troy Sobotka, polynomial fit by B. Wrensch) with a light punchy look
      vec3 agx(vec3 c){ const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); c=M*c; c=clamp(log2(max(c,1e-10)),-12.47393,4.026069); c=(c+12.47393)/16.5; vec3 x=c,x2=x*x,x4=x2*x2; return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232; }
      vec3 agxInv(vec3 c){ const mat3 M=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); c=M*c; return c; }
      vec2 drops(vec2 uv,float t){ vec2 o=vec2(0.); for(int i=0;i<2;i++){ float s=i==0?9.:17.; vec2 g=uv*vec2(s*uAsp,s); vec2 id=floor(g); vec3 h=h32(id+float(i)*31.); vec2 p=fract(g)-.5-(h.xy-.5)*.55; float life=fract(t*(.18+h.z*.22)+h.x*7.); float r=(.09+.16*h.y)*smoothstep(0.,.08,life)*smoothstep(1.,.6,life); float d=length(p); float m=smoothstep(r,r*.55,d)*step(h.z,.32); o+=p/max(r,.01)*m*.022; } return o; }
      void main(){
        vec2 uv=vUv; if(uRain>.01) uv+=drops(uv,uTime)*uRain;
        vec4 c0=T(uv);
        #ifdef TAA
        vec2 v=textureLod(tV,uv,0.).xy; v*=uMB*smoothstep(.02,.35,c0.a);
        #else
        float dp=texture2D(tD,uv).x; vec4 w=uInv*vec4(uv*2.-1.,dp*2.-1.,1.); w/=w.w; vec4 q=uPrev*w; vec2 v=(uv*2.-1.-q.xy/q.w)*.5*uMB; float m=c0.a; v*=m;
        #endif
        float l=length(v*vec2(uAsp,1.)); if(l>.045) v*=.045/l;
        vec3 c=c0.rgb; float ws=1.; if(l>.0012){ float j=h12(gl_FragCoord.xy+fract(uTime)*61.); for(int i=0;i<N_MB;i++){ float f=(float(i)+j)/float(N_MB)-.5; vec4 s=T(uv+v*f); float a=step(.12,s.a); c+=min(s.rgb,vec3(30.))*a; ws+=a; } c/=ws; }
        #ifdef TAA
        if(uF>.5){ vec4 o=textureLod(tF,uv,0.); c=c*o.a+o.rgb; }
        #endif
        #if defined(REAL)&&!defined(TAA)
        if(uDof.x>0.){ float z=lz(dp),cz=coc(z),an0=h12(gl_FragCoord.xy)*6.2832; vec3 a=c; float w=1.; for(int i=0;i<26;i++){ float fi=float(i)+.5, r=sqrt(fi/26.), an=fi*2.39996+an0; vec2 o=vec2(cos(an)/uAsp,sin(an))*r*uDof.x; float zs=lz(textureLod(tD,uv+o,0.).x); float k=zs>z+1.?step(r,cz):step(r,coc(zs)); a+=min(T(uv+o).rgb,vec3(18.))*k; w+=k; } c=a/w; }
        
        { vec4 g=gi(uv); c=c*g.a+g.rgb; }
        #endif
        vec2 cc=uv-.5; float r2=dot(cc*vec2(uAsp*.75,1.),cc*vec2(uAsp*.75,1.)); vec3 b=texture2D(tB,uv).rgb; { vec2 px=1./uRes; vec3 nb=(min(T(uv+vec2(px.x,0.)).rgb,8.)+min(T(uv-vec2(px.x,0.)).rgb,8.)+min(T(uv+vec2(0.,px.y)).rgb,8.)+min(T(uv-vec2(0.,px.y)).rgb,8.))*.25; vec3 c1=min(c0.rgb,8.); vec3 sh=(c1-nb)*SHARPEN; sh=clamp(sh,-c1*.3,c1*.35); c+=sh*(1.-smoothstep(.0012,.006,l)); } c=mix(c,b,uBloom);
        c*=uExp*(1.-uVig*smoothstep(.12,.95,r2*1.55)); c+=uFlashW*vec3(1.,.98,.95);
        c=agx(c); float lu=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(uLook.x)); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,uLook.y*(1.-uDesat)); c=agxInv(c); c=clamp(c,0.,1.);
        #ifdef REAL
        { float l2=dot(c,vec3(.2126,.7152,.0722)); c*=mix(vec3(1.),vec3(.95,1.,1.07),smoothstep(.34,.02,l2)); c*=mix(vec3(1.),vec3(1.025,1.,.955),smoothstep(.45,.95,l2)); }
        #endif
        c+=(h12(gl_FragCoord.xy+fract(uTime*7.)*113.)-.5)*(.012+.014*(1.-lu)); gl_FragColor=vec4(c,1.); }`, {
      tC: { value: null }, tB: { value: null }, tD: { value: null }, uInv: { value: new THREE.Matrix4() }, uPrev: { value: new THREE.Matrix4() }, uExp: { value: 1 }, uBloom: { value: 0.055 }, uMB: { value: 1 }, uTime: { value: 0 }, uVig: { value: 0.42 }, uDesat: { value: 0 }, uRain: { value: 0 }, uSpeed: { value: 0 }, uFlashW: { value: 0 }, uAsp: { value: 1.7 }, uRes: { value: new THREE.Vector2() }, tV: { value: null }, tF: { value: null }, uF: { value: 0 }, uLook: { value: new THREE.Vector2(1.36, 1.34) }, tG: { value: null }, uG: { value: new THREE.Vector2() }, uDof: { value: new THREE.Vector2() },
    });
    // half resolution: contact shadows between nearby surfaces, and the road mirroring what stands on it. Composite: colour * a + rgb
    this.gi = mat(/* glsl */`
      varying vec2 vUv; uniform sampler2D tC,tD; uniform mat4 uP,uPi; uniform vec3 uUp; uniform vec2 uPx; uniform float uT,uWetS,uAsp; uniform vec3 uSh,uShC;
      vec3 pos(vec2 p){ float d=textureLod(tD,p,0.).x; vec4 v=uPi*vec4(p*2.-1.,d*2.-1.,1.); return v.xyz/v.w; }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){
        vec3 p=pos(vUv); float z=-p.z; float j=ign(gl_FragCoord.xy+uT*5.588);
        vec3 sh=vec3(0.); if(uSh.z>0.){ vec2 st=(uSh.xy-vUv); float far=length(st*vec2(uAsp,1.)); vec2 q=vUv; float s=0.; st*=.92/16.; for(int i=0;i<16;i++){ vec2 a=q+st*(float(i)+j); if(a.x>0.&&a.x<1.&&a.y>0.&&a.y<1.) s+=step(.99995,textureLod(tD,a,0.).x)*(1.-float(i)/28.); } sh=uShC*uSh.z*(s/16.)*(exp(-far*2.6)+.25*exp(-far*.9)); }
        if(z>900.){ gl_FragColor=vec4(sh*.35,1.); return; }
        vec3 r=pos(vUv+vec2(uPx.x,0.)),l=pos(vUv-vec2(uPx.x,0.)),u=pos(vUv+vec2(0.,uPx.y)),d=pos(vUv-vec2(0.,uPx.y)); vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l, dy=abs(u.z-p.z)<abs(d.z-p.z)?u-p:p-d; vec3 n=normalize(cross(dx,dy)); if(dot(n,p)>0.) n=-n;
        float ao=0.; float R=.55+min(z,40.)*.03; float sr=min(R*uP[1][1]*.5/z,.16);
        if(z<140.){ for(int i=0;i<10;i++){ float f=(float(i)+.5+j*.9)/10.; float a=float(i)*2.39996+j*6.2832; vec2 o=vec2(cos(a)/uAsp,sin(a))*f*sr; vec3 v=pos(vUv+o)-p; float vv=dot(v,v); ao+=max(0.,dot(v,n)-.012*z*.12-.012)/(vv+.02*R)*smoothstep(R*R*2.2,R*R*.3,vv); } ao=clamp(1.-ao*R*.17,0.,1.); ao=mix(1.,ao,smoothstep(140.,50.,z)); } else ao=1.;
        vec3 rf=vec3(0.); float w=0.; float m=textureLod(tC,vUv,0.).a;
        if(m>.865&&m<.935&&z<160.){ vec3 V=normalize(p); vec3 h=vec3(ign(gl_FragCoord.yx+uT*3.1)-.5,j-.5,ign(gl_FragCoord.xy*1.7+uT)-.5); vec3 nn=normalize(uUp+h*mix(.03,.014,smoothstep(.1,.6,uWetS))); float c=max(-dot(V,nn),0.); vec3 D=reflect(V,nn); float F=.03+.97*pow(1.-c,5.); w=F*mix(.05,.92,smoothstep(.1,1.,uWetS));
          if(w>.012){ float t=.25+j*.3,pt=0.; bool hit=false; vec2 q=vec2(0.); for(int i=0;i<28;i++){ vec3 s=p+uUp*.03+D*t; if(s.z>-.2) break; vec4 k=uP*vec4(s,1.); q=k.xy/k.w*.5+.5; if(q.x<0.||q.x>1.||q.y>1.||q.y<0.) break; float sz=pos(q).z; float df=sz-s.z; if(df>0.&&df<max(.9,(t-pt)*1.6)){ float a=pt,b=t; for(int e=0;e<4;e++){ float mt=(a+b)*.5; vec3 g=p+uUp*.03+D*mt; vec4 kk=uP*vec4(g,1.); vec2 qq=kk.xy/kk.w*.5+.5; if(pos(qq).z>g.z) b=mt; else a=mt; q=qq; } hit=true; break; } pt=t; t*=1.22; }
            if(hit){ vec2 e=smoothstep(vec2(0.),vec2(.07),q)*smoothstep(vec2(1.),vec2(.93),q); w*=e.x*e.y*smoothstep(160.,90.,z); rf=min(textureLod(tC,q,0.).rgb,vec3(mix(.5,24.,smoothstep(.1,.9,uWetS))))*w; } else w=0.; } else w=0.; }
        if(any(isnan(rf))||isnan(ao)||isnan(w)){ rf=vec3(0.); ao=1.; w=0.; } gl_FragColor=vec4(rf+sh,ao*(1.-w)); }`, { tC: { value: null }, tD: { value: null }, uP: { value: new THREE.Matrix4() }, uPi: { value: new THREE.Matrix4() }, uUp: { value: new THREE.Vector3() }, uPx: { value: new THREE.Vector2() }, uT: { value: 0 }, uWetS: { value: 0 }, uAsp: { value: 1.7 }, uSh: { value: new THREE.Vector3() }, uShC: { value: new THREE.Vector3() } });
    this.prep = mat(PREP, prepUniforms()); this.prep.glslVersion = THREE.GLSL3; this.res = mat(RESOLVE, resolveUniforms()); this.jit = new Jitter(); this.mot = new Motion(); this.taa = false; this.move = null; // move: {root, cars(), at(car, v)}
    this.real = false;
    this.vp = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.first = true;
  }
  resize(w, h, scale = this.scale, samples = this.samples) {
    // samples 1: smart upscaling. The full picture (OW x OH) then lives on when the size of the scene below it changes
    this.lw = w; this.lh = h; this.scale = scale; const taa = samples === 1, big = Math.min(1, 1920 / w), W = Math.max(320, Math.round(w * scale)), H = Math.max(180, Math.round(h * scale)), OW = taa ? Math.max(W, Math.round(w * big)) : 0, OH = taa ? Math.max(H, Math.round(h * big)) : 0; if (this.rt && this.W === W && this.H === H && this.samples === samples && this.OW === OW && this.OH === OH) return; this.W = W; this.H = H; this.samples = samples; this.rt?.dispose(); this.mix?.dispose(); this.mix = null; this.over?.dispose(); this.over = null; this.chain?.forEach((t) => t.dispose()); const T = (a, b) => new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false });
    if (this.OW !== OW || this.OH !== OH) { this.hist?.forEach((t) => t.dispose()); this.hist = taa ? [T(OW, OH), T(OW, OH)] : null; this.keep = false; } this.OW = OW; this.OH = OH; if (this.taa !== taa) { this.taa = taa; this.defs(); } U.uTaa.value = taa ? 1 : 0; U.uBias.value = taa ? Math.max(-1, Math.log2(W / OW) - 0.25) : 0; samples = taa ? 0 : samples;
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.chain = []; let a = W >> 1, b = H >> 1; for (let i = 0; i < 6 && b > 6; i++) { this.chain.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false })); a >>= 1; b >>= 1; }
    this.g?.dispose(); this.g = null; if (this.real) { this.g = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { type: THREE.HalfFloatType, depthBuffer: false }); this.fin.uniforms.uG.value.set(2 / W, 2 / H); this.gi.uniforms.uPx.value.set(1 / W, 1 / H); this.gi.uniforms.uAsp.value = W / H; } if (taa) { this.mix = new THREE.WebGLRenderTarget(W, H, { count: 2, type: THREE.HalfFloatType, depthBuffer: false }); this.mix.textures[1].format = THREE.RGFormat; } this.fin.uniforms.uAsp.value = W / H; this.fin.uniforms.uRes.value.set(OW || W, OH || H); if (!taa) this.first = true;
  }
  defs() { this.fin.defines = { ...(this.real && { REAL: 1, N_MB: 9 }), ...(this.taa && { TAA: 1, N_MB: 6 }) }; this.fin.needsUpdate = true; this.prep.defines = this.real ? { REAL: 1 } : {}; this.prep.needsUpdate = true; }
  setReal(on) { if (this.real === on) return; this.real = on; this.defs(); if (on) this.fin.uniforms.uLook.value.set(1.56, 1.4); else this.fin.uniforms.uLook.value.set(1.36, 1.34); const W = this.W, H = this.H; this.W = 0; if (W) this.resize(this.lw, this.lh); }
  pass(m, target) { this.tri.material = m; this.r.setRenderTarget(target); this.r.render(this.sc, this.cam); }
  // shift: how far the floating origin moved this frame
  render(scene, camera, dt, shift) {
    const r = this.r, taa = this.taa, cut = this.first; this.scene = scene; if (this.fx && this.fx.quickOn !== taa) this.fx.setQuick(taa); if (!taa) this.fin.uniforms.uF.value = this.down.uniforms.uF.value = 0; if (taa) this.jit.on(camera, this.W, this.H); r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera); const sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; const ac = r.autoClear; r.autoClear = false;
    if (taa) { this.occlude(camera); this.jit.off(camera); this.upscale(camera, shift, cut); } const full = taa ? this.hist[0] : this.rt;
    let src = full, sw = this.W, sh = this.H; this.chain.forEach((t, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / sw, 1 / sh); u.first.value = i ? 0 : 1; this.pass(this.down, t); src = t; sw = t.width; sh = t.height; });
    for (let i = this.chain.length - 1; i > 0; i--) { const u = this.up.uniforms, s = this.chain[i], d = this.chain[i - 1]; u.t.value = s.texture; u.px.value.set(1 / s.width, 1 / s.height); u.k.value = 0.86; this.pass(this.up, d); }
    if (!taa) this.occlude(camera);
    const u = this.fin.uniforms; this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.uInv.value.copy(this.vp).invert(); this.past(shift); u.uPrev.value.copy(this.prev); u.tC.value = full.texture; u.tB.value = this.chain[0].texture; u.tD.value = this.rt.depthTexture; u.uTime.value = (u.uTime.value + dt) % 1000; u.uMB.value = Math.min(1.5, 0.014 / Math.max(dt, 0.004)) * (this.blur ?? 1) * (this.mb ?? 1);
    this.pass(this.fin, null); this.prev.copy(this.vp); this.moved = false; r.autoClear = ac; r.shadowMap.autoUpdate = sm;
  }
  // last frame's camera in today's coordinates, once per frame
  past(shift) { if (this.moved) return; this.moved = true; if (this.first) { this.prev.copy(this.vp); this.first = false; } if (shift) this.prev.multiply(new THREE.Matrix4().makeTranslation(shift.x, shift.y, shift.z)); }
  // this frame joins the picture gathered so far
  upscale(camera, shift, cut) {
    const p = this.prep.uniforms, q = this.res.uniforms, M = this.move; this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); p.uInv.value.copy(this.vp).invert(); this.past(shift); p.uPrev.value.copy(this.prev); if (M) { this.mot.hero(p, M.root, shift, cut); this.mot.cars(p, M.cars(), M.at, shift, cut); }
    p.tC.value = this.rt.texture; p.tD.value = this.rt.depthTexture; p.tG.value = this.g?.texture ?? null; p.uG.value.copy(this.fin.uniforms.uG.value); p.uLo.value.set(this.W, this.H); p.uJ.value.set(this.jit.x, this.jit.y); this.pass(this.prep, this.mix);
    q.tC.value = this.mix.textures[0]; q.tV.value = this.fin.uniforms.tV.value = this.mix.textures[1]; q.tH.value = this.hist[0].texture; q.uLo.value.copy(p.uLo.value); q.uOut.value.set(this.OW, this.OH); q.uJ.value.copy(p.uJ.value); q.uKeep.value = this.keep && !cut ? 1 : 0; this.pass(this.res, this.hist[1]); this.hist.reverse(); this.keep = true;
    // the short-lived things on top, see fx.js
    const on = this.fx?.quick ? 1 : 0, f = this.fin.uniforms, d = this.down.uniforms; f.uF.value = d.uF.value = on; if (!on) return; if (!this.over) this.over = new THREE.WebGLRenderTarget(this.W, this.H, { type: THREE.HalfFloatType, depthBuffer: false });
    f.tF.value = d.tF.value = this.over.texture; U.tZ.value = this.rt.depthTexture; const r = this.r, sc = this.scene, a = r.getClearAlpha(), c = r.getClearColor(this.cc ??= new THREE.Color()).clone(); r.setRenderTarget(this.over); r.setClearColor(0, 1); r.clear(); camera.layers.set(1); r.render(sc, camera); camera.layers.set(0); r.setClearColor(c, a);
  }
  // half resolution: contact shadows, light shafts, reflections on the road
  occlude(camera) {
    if (this.g) { const q = this.gi.uniforms; q.tC.value = this.rt.texture; q.tD.value = this.rt.depthTexture; q.uP.value.copy(camera.projectionMatrix); q.uPi.value.copy(camera.projectionMatrixInverse); q.uUp.value.copy(this.up3 ?? camera.up).transformDirection(camera.matrixWorldInverse); q.uT.value = (q.uT.value + 1) % 64; q.uWetS.value = this.wet ?? 0; { const s = q.uSh.value.set(0, 0, 0), L = this.sun; if (L) { const v = (this.sv ??= new THREE.Vector3()).copy(L.dir).transformDirection(camera.matrixWorldInverse); if (v.z < -0.1) { const e = camera.projectionMatrix.elements, x = -v.x * e[0] / v.z, y = -v.y * e[5] / v.z, edge = Math.max(Math.abs(x), Math.abs(y)); s.set(x * 0.5 + 0.5, y * 0.5 + 0.5, Math.min(1, Math.max(0, (1.9 - edge) / 0.7)) * L.k); q.uShC.value.set(...L.col); } } } this.fin.uniforms.uDof.value.copy(this.dof ?? (this.dof = new THREE.Vector2())); this.pass(this.gi, this.g); this.fin.uniforms.tG.value = this.g.texture; }
  }
}
