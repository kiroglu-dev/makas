// The garage: a dark photo studio. Long soft lights overhead draw clean lines along the body, the floor is polished and the wall
// behind takes a breath of the paint's colour. A scene of its own, so the road outside costs nothing meanwhile.
import * as THREE from 'three';
import { U } from './env.js';

const WALL = /* glsl */`
uniform vec3 uTint; uniform vec2 uAz;
vec3 wall(vec3 d){ float h=d.y, f=dot(normalize(d.xz+1e-5),uAz); vec3 base=mix(vec3(.030,.034,.041),vec3(.0055,.0065,.009),smoothstep(-.02,.42,h));
  float pool=exp(-pow(max(0.,1.-f)*4.4,1.2))*exp(-pow(abs(h-.05)*4.2,1.5)); return base+(vec3(.075,.084,.098)+uTint*.055)*pool; }`;

export class Studio {
  constructor(renderer) {
    this.r = renderer; this.on = false; this.scene = new THREE.Scene(); this.at = new THREE.Group(); this.scene.add(this.at);
    const u = (this.u = { uTint: { value: new THREE.Color(0.2, 0.2, 0.2) }, uAz: { value: new THREE.Vector2(0, -1) }, tR: { value: null }, uM: { value: new THREE.Matrix4() }, uCar: { value: new THREE.Vector4(0, 0, 0.9, 2.3) }, uYaw: { value: 0 }, uOn: { value: 1 } });
    this.wall = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 vD; void main(){ vD=(modelMatrix*vec4(position,0.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec3 vD; ${WALL} void main(){ gl_FragColor=vec4(wall(normalize(vD)),1.); }` })); this.wall.renderOrder = -5; this.at.add(this.wall);
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(58, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec3 vW; varying vec4 vR; uniform mat4 uM; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vR=uM*w; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: /* glsl */`
      varying vec3 vW; varying vec4 vR; uniform sampler2D tR; uniform vec4 uCar; uniform float uYaw,uOn; ${WALL}
      void main(){ vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; vec2 q=vW.xz-uCar.xy; float r=length(q), c=cos(uYaw), s=sin(uYaw); vec2 p=vec2(q.x*c-q.y*s,q.x*s+q.y*c);
        vec2 e=abs(p)-uCar.zw+.28; float sd=length(max(e,0.))+min(max(e.x,e.y),0.)-.28; float ao=mix(.05,1.,smoothstep(-.32,.75,sd)); ao*=mix(.72,1.,smoothstep(0.,2.4,sd));
        vec3 far=wall(vec3(V.x,.0,V.z)); vec3 lit=vec3(.050,.055,.063)*(exp(-r*r*.045)+.16); vec3 col=mix(lit*ao,far,smoothstep(5.,30.,r));
        float cs=clamp(-V.y,0.,1.), F=.12+.70*pow(1.-cs,2.6); vec2 uv=vR.xy/vR.w; float lod=clamp(1.1+sd*1.1,1.,4.2); vec3 m=textureLod(tR,uv,lod).rgb*.6+textureLod(tR,uv,lod+1.3).rgb*.4;
        col=mix(col,min(m,vec3(3.)),F*uOn*smoothstep(26.,7.,r)); gl_FragColor=vec4(col,1.); }` })); this.at.add(this.floor);
    // the lights over the car: seen in the reflections, never by the camera itself
    this.soft = new THREE.Group(); const panel = (x, y, z, w, l, I, c = [1, 1, 1], look) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Vector3(...c).multiplyScalar(I) } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform vec3 c; void main(){ vec2 e=smoothstep(vec2(0.),vec2(.16,.05),v)*smoothstep(vec2(1.),vec2(.84,.95),v); gl_FragColor=vec4(c*e.x*e.y,1.); }' })); m.position.set(x, y, z); if (look) m.lookAt(...look); else m.rotation.x = Math.PI / 2; this.soft.add(m); return m; };
    panel(-1.55, 3.7, 0.1, 0.75, 8.4, 19, [0.95, 0.98, 1]); panel(1.55, 3.7, 0.1, 0.75, 8.4, 19, [0.95, 0.98, 1]); panel(0, 4.6, 0, 1.3, 6, 6);
    panel(-7.5, 1.9, -1.5, 6.5, 2.2, 5.5, [0.8, 0.9, 1], [0, 0.6, 0]); panel(7.5, 1.9, -1.5, 6.5, 2.2, 5.5, [0.8, 0.9, 1], [0, 0.6, 0]); panel(0, 2.4, -8.5, 7, 2.2, 5, [1, 0.97, 0.92], [0, 0.6, 0]); panel(0, 2.6, 8.5, 6, 1.8, 4, [1, 0.97, 0.92], [0, 0.6, 0]); this.at.add(this.soft);
    this.key = new THREE.DirectionalLight(0xffffff, 1.7); this.key.castShadow = true; const s = this.key.shadow; s.mapSize.set(2048, 2048); s.bias = -0.0004; s.normalBias = 0.02; s.radius = 4; Object.assign(s.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 24 }); this.key.position.set(-3.5, 9, -4); this.at.add(this.key, this.key.target);
    this.mir = new THREE.PerspectiveCamera(); this.rt = null; this.n = new THREE.Vector3(0, 1, 0);
  }
  // the light of the studio for every quality level; the live reflections come on top of it
  bake() { if (this.scene.environment) return; const pm = new THREE.PMREMGenerator(this.r); this.floor.visible = false; this.soft.visible = true; const p = this.at.position.clone(); this.at.position.set(0, -0.6, 0); this.at.updateMatrixWorld(true); this.scene.environment = pm.fromScene(this.scene, 0, 0.1, 100).texture; this.scene.environmentIntensity = 1; this.at.position.copy(p); this.at.updateMatrixWorld(true); this.floor.visible = true; pm.dispose(); }
  enter(hero) { this.bake(); this.on = true; this.scene.add(hero.root); }
  leave(hero, scene) { if (!this.on) return; this.on = false; scene.add(hero.root); this.rt?.dispose(); this.rt = null; }
  tint(hex) { const c = new THREE.Color(hex), h = c.getHSL({}); if (h.s < 0.12) c.setRGB(0.16, 0.18, 0.21); else c.setHSL(h.h, Math.min(0.85, h.s), 0.34); (this.goal ??= new THREE.Color()).copy(c); }
  update(hero, camera, live, dt) {
    const P = hero.root.position, u = this.u, r = this.r; this.at.position.copy(P); this.at.rotation.y = hero.root.rotation.y; if (this.goal) u.uTint.value.lerp(this.goal, 1 - Math.exp(-4 * dt)); u.uAz.value.set(P.x - camera.position.x, P.z - camera.position.z).normalize(); u.uCar.value.set(P.x, P.z, hero.half[0] + (hero.bike ? -0.12 : 0.06), hero.half[1]); u.uYaw.value = hero.root.rotation.y; this.at.updateMatrixWorld(true); hero.root.updateMatrixWorld(true);
    // what the paint sees
    this.soft.visible = true; if (live.rt) { const was = live.scene; live.scene = this.scene; live.fresh = 6; live.update(P, [hero.root, this.floor]); live.scene = was; } this.soft.visible = false;
    // the floor as a mirror
    const W = Math.min(1280, innerWidth), H = Math.round(W * innerHeight / innerWidth); if (!this.rt || this.rt.width !== W || this.rt.height !== H) { this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); u.tR.value = this.rt.texture; }
    const m = this.mir, y = P.y; camera.updateMatrixWorld(); m.projectionMatrix.copy(camera.projectionMatrix); m.projectionMatrixInverse.copy(camera.projectionMatrixInverse); m.position.set(camera.position.x, 2 * y - camera.position.y, camera.position.z); const d = camera.getWorldDirection(this.d ??= new THREE.Vector3()); m.up.set(0, -1, 0); m.lookAt(m.position.x + d.x, m.position.y - d.y, m.position.z + d.z); m.updateMatrixWorld(true);
    u.uM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const taa = U.uTaa.value, bias = U.uBias.value; U.uTaa.value = U.uBias.value = 0; this.floor.visible = false; u.tR.value = null; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, m); r.setRenderTarget(null); u.tR.value = this.rt.texture; this.floor.visible = true; U.uTaa.value = taa; U.uBias.value = bias;
  }
}
