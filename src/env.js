// Shared lighting: every material is patched so that it understands the tunnel, the street lamps, the hero's
// headlights and a fog that melts into the colour of the photographed sky at each azimuth.
import * as THREE from 'three';
import { MED } from './road.js';

export const U = {
  uPP: { value: new THREE.Vector3() }, uPT: { value: new THREE.Vector2(0, -1) }, uPK: { value: 1e-4 }, uPS: { value: 0 },
  uTun: { value: new THREE.Vector2(1e5, 1e5 + 1) }, uTunCol: { value: new THREE.Color(1, 0.86, 0.68) }, uTunPh: { value: 0 },
  uLamp: { value: new THREE.Vector2(1e5, 1e5 + 1) }, uLampCol: { value: new THREE.Color(1, 0.72, 0.42) }, uLampPh: { value: 0 }, uLampI: { value: 0 },
  uHor: { value: null }, uHorRot: { value: 0 }, uHorGain: { value: 1 }, uFog: { value: new THREE.Vector4(0.0008, 1.4, 0, 0) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunFog: { value: new THREE.Color(0, 0, 0) },
  uHeadP: { value: new THREE.Vector3() }, uHeadD: { value: new THREE.Vector3(0, 0, -1) }, uHeadI: { value: 0 },
  uHeadB: { value: 0.5 }, tLive: { value: null }, uLive: { value: 0 }, uTime: { value: 0 }, uWet: { value: 0 }, uNight: { value: 0 }, uFlash: { value: 0 },
  uTaa: { value: 0 }, uTaaF: { value: 0 }, uBias: { value: 0 }, tZ: { value: null }, uEnd: { value: 990 }, uSnow: { value: 0 }, // smart upscaling: on/off, frame number, sharper textures to make up for the smaller picture
};
export const SINK = 'float sinkAt(vec3 w){ vec2 r=w.xz-uPP.xz; return max(0.,w.y-uPP.y-22.)*smoothstep(uEnd-330.,uEnd-10.,length(r)*step(0.,dot(r,uPT))); }';
export const LAMP_P = 36, TUN_P = 12;

export const COMMON = /* glsl */`
uniform vec3 uPP; uniform vec2 uPT; uniform float uPK, uPS; uniform vec2 uTun, uLamp; uniform vec3 uTunCol, uLampCol, uSunDir, uSunFog; uniform float uTunPh, uLampPh, uLampI;
uniform sampler2D uHor; uniform float uHorRot, uHorGain; uniform vec4 uFog; uniform vec3 uHeadP, uHeadD; uniform float uHeadI, uHeadB, uTime, uWet, uNight, uFlash, uSnow;
// world -> road space (s relative to the player, d to the right, h above the road)
vec3 roadCoord(vec3 w){ vec2 r=w.xz-uPP.xz; vec2 n=vec2(-uPT.y,uPT.x); float u=dot(r,uPT), v=dot(r,n), k=uPK, den=1.-k*v; float s=atan(k*u,den)/k; float d=(1.-sqrt(k*k*u*u+den*den))/k; return vec3(s,d,w.y-uPP.y-uPS*s); }
float inTunnel(vec3 rc){ return step(uTun.x,rc.x)*step(rc.x,uTun.y)*step(rc.z,9.)*step(-29.,rc.y)*step(rc.y,11.5); }
vec3 horizonCol(vec3 dir){ float a=atan(dir.z,dir.x)-uHorRot; return texture2D(uHor,vec2(a*.15915494+.5,.5)).rgb*uHorGain; }
vec4 fogAt(vec3 w, vec3 cam, float tun){ vec3 v=w-cam; float dist=length(v); vec3 dir=v/max(dist,1e-3); float f=1.-exp(-pow(dist*uFog.x,uFog.y)); f*=mix(1.,exp(-max(w.y-uPP.y,0.)*uFog.z),step(1e-6,uFog.z));
  vec3 c=horizonCol(dir)+uSunFog*pow(clamp(dot(dir,uSunDir),0.,1.),12.); c=mix(c,uTunCol*.16,tun); return vec4(c,f*mix(1.,.55,tun)); }
`;
const LIGHT = /* glsl */`
{
  vec3 rc=gRC; float sIn=rc.x; vec3 lampW;
  bool tn=gTun>.5; bool lp=!tn && uLampI>0. && rc.x>uLamp.x && rc.x<uLamp.y && abs(rc.y-(${MED.toFixed(1)}))<60.;
  irradiance*=gAmb; radiance*=gAmb;
  #ifdef USE_CLEARCOAT
  clearcoatRadiance*=gAmb;
  #endif
  if(tn||lp){
    float P=tn?${TUN_P.toFixed(1)}:${LAMP_P.toFixed(1)}, ph=tn?uTunPh:uLampPh, H=tn?7.0:10.6; bool own=rc.y>${MED.toFixed(1)};
    float ld=tn?(own?.6:-18.8):(own?-5.4:-12.8); vec3 col=tn?uTunCol*30.:uLampCol*uLampI;
    float k0=floor((rc.x+ph)/P); float a=uPK*rc.x; vec2 T=vec2(uPT.x*cos(a)-uPT.y*sin(a),uPT.y*cos(a)+uPT.x*sin(a)); vec2 Nn=vec2(-T.y,T.x);
    for(int i=0;i<2;i++){ float ds=(k0+float(i))*P-ph-rc.x, dd=ld-rc.y, dh=H-rc.z; float w=1.-ds*ds/(P*P); w*=w;
      vec3 L=vec3(T.x*ds+Nn.x*dd,dh,T.y*ds+Nn.y*dd); float r2=dot(L,L); L/=sqrt(r2);
      float spot=tn?1.:smoothstep(.12,.55,L.y); directLight.direction=normalize((viewMatrix*vec4(L,0.)).xyz); directLight.color=col*w*spot/(r2+4.); directLight.visible=true;
      if(rc.z<H) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
    irradiance+=tn?uTunCol*(1.1+.25*rc.z*.1):uLampCol*uLampI*.0022;
    #ifdef STANDARD
    { vec3 V=normalize(vWP-cameraPosition);
      #ifdef USE_CLEARCOAT
      vec3 nW=inverseTransformDirection(geometryClearcoatNormal,viewMatrix); float rg=.04;
      #else
      vec3 nW=inverseTransformDirection(geometryNormal,viewMatrix); float rg=material.roughness;
      #endif
      if(rg<.6){ vec3 R=reflect(V,nW); vec3 q=vec3(dot(R.xz,T),dot(R.xz,Nn),R.y); vec3 e=vec3(0.); float bl=.12+rg*2.5;
        if(tn){ float cw=own?.45:-18.65; float yd=rc.y-cw; float tc=q.z>0.?(7.3-rc.z)/max(q.z,1e-3):(rc.z)/max(-q.z,1e-3), tw=(9.4*sign(q.y)-yd)/(abs(q.y)<1e-3?1e-3:q.y); float t=min(tc,tw); vec3 h=vec3(rc.x,yd,rc.z)+q*t;
          e=uTunCol*(tw<tc?mix(.5,.16,smoothstep(1.,6.,h.z)):q.z>0.?.10:.07);
          if(tc<=tw&&q.z>0.){ float x=abs(abs(h.y)-4.1); float zz=abs(fract((h.x+uTunPh)/6.)-.5)*6.; e+=uTunCol*9.*smoothstep(.35+bl,.35-bl*.3,x)*smoothstep(2.1+bl,2.1-bl,zz); } e*=1./(1.+t*.012);
        } else if(q.z>.02){ float t=(H-rc.z)/q.z; vec2 h=rc.xy+q.xy*t; float zz=(fract((h.x+uLampPh)/P+.5)-.5)*P; float x=min(abs(h.y+5.4),abs(h.y+12.8)); e+=uLampCol*uLampI*.05*exp(-(zz*zz+x*x*4.)/(.5+rg*30.))/(1.+t*.01); }
        #ifdef USE_CLEARCOAT
        clearcoatRadiance+=e; radiance+=e*.5;
        #else
        radiance+=e*(1.-rg);
        #endif
      } }
    #endif
  }
  if(uHeadI>0.){ vec3 v=vWP-uHeadP; float r2=dot(v,v); if(r2<32000.){ float r=sqrt(r2); vec3 L=v/r; float f=dot(L,uHeadD);
    if(f>.35){ vec3 rt=normalize(vec3(-uHeadD.z,0.,uHeadD.x)); float az=dot(L,rt)/f, el=L.y/f-uHeadD.y;
      float cut=.004+.02*smoothstep(0.,.25,az)+uHeadB*.05; float beam=smoothstep(cut,cut-.026,el)*exp(-az*az*3.4)*(.30+.70*exp(min(el,0.)*7.)); beam+=uHeadB*.75*exp(-az*az*26.-el*el*260.); beam+=.02*exp(-az*az*3.);
      directLight.direction=normalize((viewMatrix*vec4(-L,0.)).xyz); vec3 hc=vec3(.93,.97,1.)*uHeadI*beam/(r2*.42+46.)*smoothstep(32000.,9000.,r2); directLight.color=hc; irradiance+=hc*.085; directLight.visible=true;
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } } }
  irradiance+=vec3(uFlash);
}
`;
const SC = THREE.ShaderChunk;
export const LIGHTS_BEGIN = SC.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= gSun;');
const PRE = /* glsl */`
vec3 gRC=roadCoord(vWP); float gTun=inTunnel(gRC); float gIn=min(gRC.x-uTun.x,uTun.y-gRC.x); float gSun=1.-gTun*smoothstep(-1.,3.,gIn); float gAmb=mix(1.,.55*exp(-max(gIn,0.)/14.)+.004,gTun);
`;
// materials with extra detail at the "true to life" level; the switch is a shader define, so the other levels pay nothing
const realMats = new Set(); let realOn = false;
export function setRealMats(on) { if (realOn === on) return; realOn = on; for (const m of realMats) { if (on) m.defines.REAL = ''; else delete m.defines.REAL; m.needsUpdate = true; } }
const LIVE = /* glsl */`
#ifdef REAL
{ vec3 lv=normalize(vWP-cameraPosition); vec3 ln=inverseTransformDirection(geometryNormal,viewMatrix); float lk=mix(.35,1.,smoothstep(.02,.7,gRC.z))*uLive;
  radiance=mix(radiance,textureLod(tLive,reflect(lv,ln),min(sqrt(material.roughness)*7.,6.)).rgb*lk,uLive);
  #ifdef USE_CLEARCOAT
  vec3 lc=inverseTransformDirection(geometryClearcoatNormal,viewMatrix); clearcoatRadiance=mix(clearcoatRadiance,textureLod(tLive,reflect(lv,lc),0.).rgb*lk,uLive);
  #endif
}
#endif
`;
// textures one step sharper while upscaling; soft edges of leaves are spread over the frames instead of over the samples
const SHARP = `#undef texture2D
#define texture2D(t,p) texture(t,p,uBias)
uniform float uBias,uTaa,uTaaF;
`;
const LEAF = `#ifdef ALPHA_TO_COVERAGE
if(uTaa>.5){ if(diffuseColor.a<fract(52.9829189*fract(dot(gl_FragCoord.xy+uTaaF*5.588238,vec2(.06711056,.00583715))))) discard; diffuseColor.a=1.; }
#endif
#include <alphatest_fragment>`;
// snow lies on whatever faces the sky. o.snow: [from, to] of the upward part of the normal, how much of it stays
const SNOW = ([a, b, k = 1]) => `if(uSnow>0.){ float ny=inverseTransformDirection(normal,viewMatrix).y; float sn=uSnow*(1.-gTun)*${k.toFixed(2)}*smoothstep(${a.toFixed(2)},${b.toFixed(2)},ny); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.83,.90),sn); roughnessFactor=mix(roughnessFactor,.82,sn); metalnessFactor*=1.-sn; }
#include <emissivemap_fragment>`;
export function patch(mat, o = {}) {
  mat.fog = false; if (o.real || o.live) { mat.defines ??= {}; realMats.add(mat); if (realOn) mat.defines.REAL = ''; mat.addEventListener('dispose', () => realMats.delete(mat)); }
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    let v = sh.vertexShader, f = sh.fragmentShader;
    v = v.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${o.vPars || ''}`);
    if (o.vBegin) v = v.replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vBegin}`);
    if (o.vNormal) v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vNormal}`);
    v = v.replace('#include <project_vertex>', o.vProject || `#include <project_vertex>\n{ vec4 wp_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp_=instanceMatrix*wp_;\n#endif\nvWP=(modelMatrix*wp_).xyz; }`);
    if (o.vEnd) v = v.replace('#include <fog_vertex>', `#include <fog_vertex>\n${o.vEnd}`);
    f = f.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${COMMON}\n${o.live ? '#ifdef REAL\nuniform samplerCube tLive; uniform float uLive;\n#endif\n' : ''}${o.fPars || ''}`);
    f = f.replace('#include <map_fragment>', `#include <map_fragment>\n${PRE}\n${o.fColor || ''}`);
    if (o.fRough) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.fRough}`);
    if (o.fNormal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.fNormal}`);
    if (o.snow) f = f.replace('#include <emissivemap_fragment>', SNOW(o.snow));
    if (o.fEmissive) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.fEmissive}`);
    f = f.replace('#include <lights_fragment_begin>', LIGHTS_BEGIN).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${o.noLamps ? '' : LIGHT}${o.live ? LIVE : ''}${o.fLight || ''}`);
    f = f.replace('#include <fog_fragment>', `${o.fOut || ''}\n vec4 fg_=fogAt(vWP,cameraPosition,gTun); gl_FragColor.rgb=mix(gl_FragColor.rgb,fg_.rgb,fg_.a); if(any(isnan(gl_FragColor.rgb))||any(isinf(gl_FragColor.rgb))) gl_FragColor.rgb=fg_.rgb; gl_FragColor.rgb=clamp(gl_FragColor.rgb,0.,400.); ${o.blend ? '' : `gl_FragColor.a=${(o.mask ?? 1).toFixed(2)};`}`);
    if (o.post) f = o.post(f); f = SHARP + f.replace('#include <alphatest_fragment>', LEAF);
    sh.vertexShader = v; sh.fragmentShader = f; mat.userData.shader = sh;
  };
  mat.customProgramCacheKey = () => o.key || mat.uuid;
  return mat;
}
// transparent materials must leave the motion-blur mask (alpha) alone
export function keepAlpha(mat, additive = false) {
  mat.transparent = true; mat.blending = THREE.CustomBlending; mat.blendEquation = THREE.AddEquation; mat.blendSrc = THREE.SrcAlphaFactor; mat.blendDst = additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor; mat.depthWrite = false; return mat;
}
export const uniformsWith = (o) => Object.assign({}, U, o);
