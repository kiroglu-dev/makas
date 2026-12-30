// The vehicle of another player. Its last picture is a few hundredths of a second old; it is drawn where it must be by now, and
// what the guess got wrong is taken back softly.
import * as THREE from 'three';
import { Hero } from './hero.js';
import { at, place, MAX_S, LOOP } from './road.js';
import { carById, CARS } from './cars.js';
import { tuned } from './tune.js';
import { ahead, F1, F2 } from './net.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), damp = (r, dt) => 1 - Math.exp(-r * dt), v3 = new THREE.Vector3(), PI2 = Math.PI * 2;
// long drives are wound back by whole rounds of the route; whoever has not been yet is found next to the others all the same
export const near = (s, ref) => (Math.abs(s - ref) < MAX_S / 2 ? s : s + LOOP * Math.round((ref - s) / LOOP));

export class Rival {
  constructor(scene, id) { this.id = id; this.name = ''; this.hero = new Hero(scene, true); this.hero.root.visible = false; this.o = null; this.cur = { s: 0, d: 0, psi: 0, vs: 0, vd: 0 }; this.nx = {}; this.es = this.ed = this.ep = 0; this.s = this.d = this.psi = this.vs = this.vd = 0; this.dist = 1e9; this.hw = 0.9; this.hl = 2.3; this.P = { pitch: 0, roll: 0, delta: 0, lean: 0, th: 0, wf: 0, wr: 0, vx: 0, down: false, side: 1, wob: 0 }; this.ghost = true; this.g = 1; this.smoke = 0; this.key = ''; this.ready = Promise.resolve(); this.f = {}; }
  // p: the player as the room knows him or her
  dress(p, stock) {
    this.name = p.ad; this.on = p.bagli && !p.gizli; const id = CARS.some((c) => c.id === p.araba) ? p.araba : 'm4', soft = stock ? {} : p.yazilim, key = JSON.stringify([id, p.renk, soft]); if (key === this.key) return this.ready; this.key = key; const c = carById(id); this.spec = c; const hex = (c.paints[p.renk] ?? c.paints[0])[1];
    this.hex = hex; const now = (this.ready = this.hero.load(id).then(() => { if (this.key !== key || !this.hero.C) return; this.ride = tuned(c, soft); this.hero.paint(hex); this.hw = this.hero.half[0]; this.hl = this.hero.half[1]; this.P.F = this.ride.feel; this.P.spec = this.ride; this.m = c.m + (c.bike ? 78 : 0); }).catch((e) => { console.warn('araç yüklenemedi', id, e); if (this.key === key) this.key = ''; })); return now;
  }
  get up() { return !!this.o && !!this.hero.C && !!this.ride; }
  clear() { this.o = null; this.hero.root.visible = false; this.dist = 1e9; this.ghost = true; this.g = 1; }
  remove() { this.o = null; this.hero.remove(); }

  // both games work out a collision for themselves; until the other one's answer is here, its car is pushed on this side too
  kick(vs, vd, now) { const o = this.o, a = clamp((now - o.t) / 1000, 0, 0.3); if (this.kk && now < this.kk.t) { this.kk.vs += vs; this.kk.vd += vd; } else this.kk = { vs, vd, t: now + 45 }; Rival.nudge(o, vs, vd); this.es -= vs * a; this.ed -= vd * a; this.vs += vs; this.vd += vd; }
  static nudge(o, vs, vd) { const c = Math.cos(o.psi), s = Math.sin(o.psi); o.vx += vs * c + vd * s; o.vy += -vs * s + vd * c; }
  // a new picture; now: milliseconds on the shared clock
  push(o, now, ref) {
    if (this.o && o.t < this.o.t - 2) return; const had = this.o; o.s = near(o.s, ref); if (this.kk && o.t < this.kk.t) Rival.nudge(o, this.kk.vs, this.kk.vd); this.o = o; const n = ahead(o, (now - o.t) / 1000, at(o.s, this.f).k, this.nx);
    if (!had) { this.es = this.ed = this.ep = 0; this.sm = null; } else { this.es = near(this.s, n.s) - n.s; this.ed = this.d - n.d; let e = this.psi - n.psi; e -= PI2 * Math.round(e / PI2); this.ep = e; if (Math.abs(this.es) > 14 || Math.abs(this.ed) > 5) this.es = this.ed = this.ep = 0; }
  }
  step(dt, now, ref) {
    const o = this.o; if (!o) return; o.s = near(o.s, ref); this.age = (now - o.t) / 1000; const n = ahead(o, this.age, at(o.s, this.f).k, this.nx), k = Math.exp(-dt * 8); this.es *= k; this.ed *= k; this.ep *= Math.exp(-dt * 11); this.s = n.s + this.es; this.d = n.d + this.ed; this.psi = n.psi + this.ep; const stale = this.age > 1.2; this.vs = stale ? 0 : n.vs; this.vd = stale ? 0 : n.vd;
    this.ghost = !this.on || stale || !!(o.f1 & (F1.ghost | F1.pause)); const want = this.ghost ? 0.55 : 0; this.g += clamp(want - this.g, -dt * 2.5, dt * 2.5); this.hero.gh.value = this.g; this.flash = !!(o.f2 & F2.flash); this.horn = !!(o.f1 & F1.horn) && !stale; this.done = !!(o.f2 & F2.done); this.rpm = o.rpm; this.v = this.vs;
    const P = this.P, q = damp(16, dt); if (!this.sm) { this.sm = true; for (const w of ['pitch', 'roll', 'delta', 'lean', 'th']) P[w] = o[w]; } else for (const w of ['pitch', 'roll', 'delta', 'lean', 'th']) P[w] += (o[w] - P[w]) * q; P.vx = stale ? 0 : o.vx; P.wf = P.vx / (this.hero.rearR || 0.34); P.wr = stale ? 0 : o.wr; P.down = !!(o.f1 & F1.down); P.side = o.f1 & F1.side ? 1 : -1;
  }
  // camS: where the camera is along the road, L: the look of the world, park: flat ground without lanes
  draw(dt, cam, fx, L, dark, park, gfx) {
    const h = this.hero, r = h.root; if (!this.up) { r.visible = false; return; } const f = place(this.s, this.d, 0, v3); this.dist = Math.hypot(v3.x - cam.x, v3.z - cam.z); r.visible = this.dist < 900; if (!r.visible) return;
    const bk = h.bike, y = -(f.th + this.psi * (park || bk ? 1 : 1.15) + (park || bk ? 0 : this.o.r * 0.05)), sl = Math.atan(f.sl), th = f.th, slope = f.sl; r.position.copy(v3); r.rotation.set(sl * Math.cos(this.psi), y, 0, 'YXZ'); h.man.visible = true; h.pose(this.P, dt, 0); h.setLod(this.dist < 15 ? 0 : this.dist < 55 ? 1 : 2);
    const o = this.o, br = !!(o.f1 & F1.brake), on = dark || !!(o.f1 & F1.head); h.setLights(on ? 1 : 0, br); if (this.g > 0.4) return; if (bk) r.updateMatrixWorld(true); const c = Math.cos(y), s = Math.sin(y), P = bk ? (q) => { v3.set(q.x, q.y, q.z).applyMatrix4(h.tilt.matrixWorld); return [v3.x, v3.y, v3.z]; } : (q) => [r.position.x + q.x * c + q.z * s, r.position.y + q.y, r.position.z - q.x * s + q.z * c];
    fx.decals.ao(r.position, y, this.hw, this.hl, slope); const behind = (cam.x - r.position.x) * s + (cam.z - r.position.z) * c > 0, far = !!(o.f1 & F1.far);
    if (behind) for (const t of h.tailPos) { const I = br ? 1 : on ? 0.24 : 0; if (I) fx.glow(P(t), [I, I * 0.03, I * 0.015], br ? 0.66 : 0.38, this.dist, 0.6); } else if (on || far) for (const t of h.headPos) { const I = dark ? 0.3 + 0.3 * Math.exp(-this.dist / 40) + (far ? 0.4 : 0) : 0.9; fx.glow(P(t), [I * 0.9, I * 0.95, I], dark ? 0.6 : 0.45, this.dist, 0.7); }
    if (dark && this.dist < 260) { fx.decals.beam(P({ x: 0, y: 0, z: -this.hl }), y, L.night > 0.15 ? 1 : 0.4, false); if (br) fx.decals.red(P({ x: 0, y: 0, z: this.hl }), y); }
    // tyres: marks and smoke, as with the own car but fewer
    const sk = o.skid, dry = L.wet < 0.6, w = h.C.wheels, cp = Math.cos(this.psi), sp = Math.sin(this.psi); for (const [j, i] of h.rear.entries()) { const q = w[i].userData, dx = q.c.x, dz = -q.c.z; fx.skidMark(2 + this.slot * 2 + j, this.s + dz * cp - dx * sp, this.d + dz * sp + dx * cp, q.w * 0.92, this.dist < 200 && dry && gfx.skid && !L.snow ? clamp(sk * 0.75, 0, 0.62) : 0); }
    if (this.dist > 160 || !gfx.smoke) return; this.smoke += dt; const vx = Math.sin(th) * this.vs + Math.cos(th) * this.vd, vz = -Math.cos(th) * this.vs + Math.sin(th) * this.vd; while (this.smoke > 0.03) { this.smoke -= 0.03; const wet = !dry && this.vs > 14, sn = L.snow && (this.vs > 6 || sk > 0.2); if (L.snow ? !sn : sk < 0.15 && !wet) continue; for (const i of h.rear) { if (Math.random() > (wet || sn ? 0.5 : sk * 0.8)) continue; const q = P({ x: w[i].userData.c.x, y: 0.18, z: w[i].userData.c.z + 0.25 }), a = (0.14 + 0.3 * sk) * (park ? 0.5 : 1); if (sn) fx.puff(q[0], q[1], q[2], vx * 0.22 + (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * (0.6 + sk), vz * 0.22 + (Math.random() - 0.5) * 1.6, 0.2, 0.8 + sk * clamp(this.vs / 8, 0.3, 1.6), 0.6, 1.1, 0.04 + sk * 0.14 * clamp(this.vs / 12, 0.25, 1)); else if (wet) fx.puff(q[0], q[1], q[2], vx * 0.5, 0.8 + Math.random(), vz * 0.5, 0.3, 2.2, 0.55, 1, 0.1); else fx.puff(q[0], q[1], q[2], vx * 0.42 + (Math.random() - 0.5) * 2, 0.7 + Math.random(), vz * 0.42 + (Math.random() - 0.5) * 2, 0.32, (2.6 + sk * 2.2) * (park ? 0.5 : 1), 0.9 + Math.random() * 0.8, 0.92, a); } }
  }
  // what the ear needs, see audio.js
  voice() { const o = this.o; return { id: this.id, snd: this.ride?.snd, s: this.s, d: this.d, v: this.vs, rpm: o.rpm, load: o.load, boost: o.boost, lim: !!(o.f2 & F2.lim), shift: !!(o.f2 & F2.shift), horn: this.horn, skid: o.skid, on: this.up && this.age < 1.2 && !(o.f1 & F1.down) }; }
}
