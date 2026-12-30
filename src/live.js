// The surroundings as the car sees them right now, for the reflections in its paint, glass and chrome (top level only)
import * as THREE from 'three';
import { U } from './env.js';

export class Live {
  constructor(renderer, scene) { this.r = renderer; this.scene = scene; this.i = 0; this.rt = null; }
  start() {
    if (this.rt) return; this.rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cc = new THREE.CubeCamera(0.25, 700, this.rt); this.cc.coordinateSystem = this.r.coordinateSystem; this.cc.updateCoordinateSystem(); U.tLive.value = this.rt.texture; this.fresh = 6;
  }
  stop() { if (!this.rt) return; this.rt.dispose(); this.rt = null; U.tLive.value = null; U.uLive.value = 0; }
  // one or two sides of the cube per frame; everything in 'hide' stays out of the picture
  update(pos, hide) {
    if (!this.rt) return; const r = this.r, t = this.rt.texture, ac = r.autoClear, sm = r.shadowMap.autoUpdate, was = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false)); const taa = U.uTaa.value, bias = U.uBias.value; U.uTaa.value = U.uBias.value = 0; r.shadowMap.autoUpdate = false; r.autoClear = true; this.cc.position.set(pos.x, pos.y + 0.85, pos.z); this.cc.updateMatrixWorld(true);
    const n = this.fresh ? 6 : 1; for (let k = 0; k < n; k++) { t.generateMipmaps = k === n - 1; r.setRenderTarget(this.rt, this.i); r.render(this.scene, this.cc.children[this.i]); this.i = (this.i + 1) % 6; } this.fresh = 0;
    r.setRenderTarget(null); r.autoClear = ac; r.shadowMap.autoUpdate = sm; hide.forEach((o, i) => (o.visible = was[i])); U.uLive.value = 1; U.uTaa.value = taa; U.uBias.value = bias;
  }
}
