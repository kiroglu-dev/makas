// Single-track vehicle model with combined-slip tyres, wheel spin, load transfer, turbo and gearbox.
// State lives in road space: s = distance along road, d = offset to the right, psi = heading relative to the road.
// Body frame: x forward, y right, yaw rate r positive to the right.
const G = 9.81, C = 1.42, B = Math.tan(Math.PI / (2 * C)); // tyre curve: peak at rho = 1, ~0.79 when fully sliding
const curve = (r) => Math.sin(C * Math.atan(B * r));
const invCurve = (f) => Math.tan(Math.asin(Math.min(0.985, Math.abs(f))) / C) / B * Math.sign(f);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LAT = 1.9; // sideways grip bonus: quick lane changes without shorter braking distances
export const ASSIST = { FULL: 2, SPORT: 1, OFF: 0 };
// Drive modes. thr: how fast the throttle opens, steer: how fast the wheel turns, shift: shift time, up: when the automatic changes up
export const MODES = {
  comfort: { name: 'Konfor', esp: 2, thr: 2.4, steer: 0.86, shift: 1.7, up: [0.38, 0.5] },
  sport: { name: 'Spor', esp: 1, thr: 4.5, steer: 1, shift: 1, up: [0.56, 0.41] },
  track: { name: 'Pist', esp: 1, thr: 9, steer: 1.08, shift: 0.6, up: [0.7, 0.28] },
  makas: { name: 'Makas', esp: 0, thr: 9, steer: 1.15, shift: 0.7, up: [0.66, 0.32] },
};
export const OPT = { mode: 'sport', abs: 1, tc: 1, lane: 0 }; // lane: 0 off, 1 follows the bend, 2 also keeps the middle of the lane
const LANE_D = [-5.25, -1.75, 1.75, 5.25];

export class CarPhysics {
  constructor(spec, wheelR = 0.35) {
    this.spec = spec; this.R = wheelR; this.b = spec.L * spec.wf; this.a = spec.L - this.b; // a: cg->front axle
    this.Iz = spec.m * this.a * this.b * 1.05; this.assist = ASSIST.SPORT; this.opt = { ...OPT }; this.auto = true; this.F = spec.feel ?? { yaw: 1, roll: 2.5, pitch: 1.5, hz: 2, slide: 1, shift: 0.1 }; this.reset();
  }
  reset(s = 0, d = 0, v = 0) {
    Object.assign(this, { s, d, psi: 0, vx: v, vy: 0, r: 0, wf: v / this.R, wr: v / this.R, gear: 1, rpm: this.spec.idle, boost: 0, shiftT: 0, shiftCd: 0, thr: 0, brk: 0, steer: 0, delta: 0,
      pitch: 0, pitchV: 0, roll: 0, rollV: 0, ax: 0, ay: 0, slipR: 0, slipF: 0, kapR: 0, skid: 0, beta: 0, kick: 0, liftT: 9, tcOff: 0, tc: false, Fyr: 0, limiter: 0, load: 0, popReq: 0, justShift: 0, drift: 0, time: 0, prevIn: 0, loose: 0, over: 0, arm: 0, FyrS: 0, looseDir: 0, looseEv: 0, deny: 0, manT: 0, downT: 0, revd: false, bend: 0, hold: 0, swingT: 9, swing: 0, rev: false, revT: 0, abs: false, laneOn: 0, lc: false, lcT: 0 });
    const sp = this.spec; while (this.gear < sp.gears.length && this.rpmAt(this.gear, v) > sp.red * 0.62) this.gear++;
  }
  rpmAt(g, v) { return (v / this.R) * this.spec.gears[g - 1] * this.spec.final * 9.549; }
  torque(rpm) { const t = this.spec.tq; if (rpm <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (rpm < t[i][0]) { const k = (rpm - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * k; } return 0; }

  // inp: {throttle, brake, steer, hand, up, down}; env: {kappa, grip, slope}
  step(dt, inp, env) {
    const n = Math.max(1, Math.ceil(dt / (1 / 360))), h = dt / n; this.abs = false; this.free = !!env.free;
    // reverse: hold the brake at a standstill; the pedals swap over while the car goes backwards
    if (!this.rev) { this.revT = inp.brake > 0.5 && inp.throttle < 0.1 && !inp.hand && Math.abs(this.vx) < 0.6 ? this.revT + dt : 0; if (this.revT > 0.22) { this.rev = true; this.wr = this.wf = 0; } } else if (inp.throttle > 0.1 && this.vx > -0.6) { this.rev = false; this.revT = 0; this.gear = 1; }
    if (this.rev) inp = { ...inp, throttle: inp.brake * clamp((12.5 + this.vx) / 3, 0, 1), brake: inp.throttle, up: 0, down: 0 };
    this.controls(dt, inp);
    for (let i = 0; i < n; i++) this.sub(h, inp, env);
    const sp = Math.hypot(this.vx, this.vy); this.beta = sp > 3 ? Math.atan2(this.vy, Math.abs(this.vx)) : 0;
    this.drift = Math.abs(this.beta) > 0.1 && sp > 9 ? this.drift + dt : Math.max(0, this.drift - dt * 3);
  }
  controls(dt, inp) {
    const sp = this.spec; this.time += dt; this.popReq = 0; this.justShift = 0; this.looseEv = 0; this.deny = 0; const F = this.F;
    // launch control: both pedals at a standstill hold the revs and fill the turbo, letting go of the brake sends the car off
    { const on = !!sp.lc && !this.rev && Math.abs(this.vx) < 1.2 && inp.brake > 0.5 && inp.throttle > 0.5; if (on) { this.lc = true; this.gear = 1; this.rev = false; } else if (this.lc) { this.lc = false; if (inp.throttle > 0.5 && inp.brake < 0.5) this.lcT = 4; } this.lcT = inp.throttle > 0.8 && inp.brake < 0.1 ? Math.max(0, this.lcT - dt) : 0; }
    // "bas-cek": lifting and stamping the throttle again shocks the driveline and unloads the rear tyres
    // only a real stamp counts: a trigger that hovers half way must not shake the car
    if (inp.throttle > 0.55) this.revd = true; if (inp.throttle < 0.3) { if (this.revd && this.rpm > sp.red * 0.45) this.popReq = 1; this.revd = false; if (this.liftT !== 9) this.liftT = 0; } else {
      if (this.liftT === 9) this.liftT = 1; if (this.prevIn < 0.7 && inp.throttle >= 0.7 && this.liftT < 0.16 && this.vx > 9 && this.assist !== ASSIST.FULL) { this.kick = 0.42; this.tcOff = 1.5; this.arm = 0.7; }
      this.liftT += dt;
    }
    if (inp.throttle < 0.3) this.liftSince = (this.liftSince ?? 0) + dt; else this.liftSince = 0;
    if (inp.throttle < 0.3 && this.liftSince > 0.9) this.liftT = 9;
    // engine behind the rear axle: a sudden lift in the middle of a turn swings the tail out
    if (F.lift && inp.throttle < 0.2 && this.prevIn > 0.7 && Math.abs(this.steer) > 0.7 && this.vx > 22 && this.assist !== ASSIST.FULL && this.loose < 0.2) { this.loose = 0.6; this.looseDir = Math.sign(this.steer); this.looseEv = 1; }
    this.prevIn = inp.throttle; this.kick = Math.max(0, this.kick - dt); this.tcOff = Math.max(0, this.tcOff - dt); this.arm = Math.max(0, this.arm - dt);
    // the rear lets go: either from a throttle stab while turning, or from holding full power through a hard weave
    const turning = Math.max(Math.abs(this.steer), Math.abs(inp.steer)) > 0.3 && this.vx > 9, dir = Math.sign(Math.abs(inp.steer) > 0.2 ? inp.steer : this.steer), off = this.assist === ASSIST.OFF, wet = this.grip < 0.85, md = MODES[this.opt.mode] ?? MODES.sport;
    // Stability control off = makas mode: a quick left-right on the throttle, or a turn held on the throttle, swings the tail out and it stays out
    const is = Math.abs(inp.steer) > 0.3 ? Math.sign(inp.steer) : 0; this.swingT += dt; if (is && is !== this.swing) { if (off && this.swing && this.swingT < 0.75 && inp.throttle > 0.4 && this.vx > 8) { if (this.loose < 0.3) this.looseEv = 1; this.loose = Math.max(this.loose, 1.1); this.looseDir = is; this.tcOff = 1.5; } this.swing = is; } if (is) this.swingT = 0;
    this.hold = is && inp.throttle > 0.4 && this.vx > (this.free ? 4 : 8) ? this.hold + dt : 0;
    if (off && this.hold > (wet ? 0.18 : 0.3) && this.loose < 0.9) { if (this.loose < 0.2) this.looseEv = 1; this.loose = 1.05; this.looseDir = is; this.tcOff = 1; }
    if ((off || this.free) && inp.hand && is && this.vx > 5) { if (this.loose < 0.2) this.looseEv = 1; this.loose = Math.max(this.loose, 0.9); this.looseDir = is; }
    const keep = off && is && inp.throttle > 0.4;
    if (this.arm > 0 && turning && inp.throttle > 0.5) { this.arm = 0; this.loose = clamp(0.35 + 0.65 * F.slide, 0.5, 1.3); this.looseDir = dir; this.looseEv = 1; this.tcOff = 1.5; }
    if (this.assist !== ASSIST.FULL && this.thr > 0.92 && turning && this.boost > 0.6) this.over += dt * Math.min(1.5, (sp.hp / sp.m) * 3.6) * (1.25 - sp.awd) * (off ? 1.5 : 1) * (wet ? 1.7 : 1) * F.slide; else this.over = Math.max(0, this.over - dt * 0.9);
    if (this.over > 0.95 && this.loose < 0.3) { this.over = 0; this.loose = off || wet ? 0.85 : 0.66; this.looseDir = dir; this.looseEv = 2; this.tcOff = 0.9; }
    this.loose = Math.max(0, this.loose - (keep ? 0 : dt * (off ? 2.4 : inp.throttle < 0.4 ? 1.7 : 0.72)));
    if (this.loose > 0 && Math.abs(inp.steer) > 0.2 && Math.sign(inp.steer) !== this.looseDir) { this.looseDir = -this.looseDir; if (!off) this.loose *= 0.93; }
    this.thr += clamp(inp.throttle - this.thr, -dt * 9, dt * (this.kick > 0 ? 14 : inp.ana ? Math.max(12, md.thr * 2) : md.thr * (sp.gas || 1))); this.brk += clamp(inp.brake - this.brk, -dt * 9, dt * 6);
    // hands on the wheel: turning in takes time, more of it at speed; the wheel runs back by itself
    const fast = clamp(this.vx / 70, 0, 1), rate = Math.sign(inp.steer) !== Math.sign(this.steer) || Math.abs(inp.steer) < Math.abs(this.steer) ? 13 : (9.5 - 2 * fast) * F.yaw * md.steer; this.steer += clamp(inp.steer - this.steer, -dt * rate, dt * rate);
    this.boost += ((this.lc ? 1 : this.thr > 0.2 && this.rpm > 1500 ? this.thr : sp.als && this.rpm > sp.red * 0.35 ? 0.85 : 0) - this.boost) * Math.min(1, dt / (sp.turbo || 0.05) * (this.thr > this.boost ? 1 : 2.2));
    // gearbox
    this.shiftT = Math.max(0, this.shiftT - dt); this.shiftCd = Math.max(0, this.shiftCd - dt);
    const N = sp.gears.length, shift = F.shift * md.shift; let want = 0;
    // the automatic lets the driver change gear and takes over again a few seconds later
    if (inp.up || inp.down) this.manT = 5; this.manT = Math.max(0, this.manT - dt); this.downT = inp.up ? 0 : inp.down ? 0.45 : Math.max(0, this.downT - dt); const self = this.auto && this.manT <= 0, low = this.gear > 1 && this.shiftT <= 0 && this.rpmAt(this.gear, Math.max(0, this.vx)) < sp.idle * 1.15;
    if (this.rev) { this.gear = 1; } else if (self) {
      const road = this.rpmAt(this.gear, Math.max(0, this.vx)), upAt = sp.red * (md.up[0] + md.up[1] * Math.max(this.thr, this.boost * 0.9));
      if (this.shiftCd <= 0 && this.gear < N && (road > upAt || (this.limiter > 0.35 && this.kick <= 0 && road > sp.red * 0.72))) want = 1;
      else if (this.shiftCd <= 0 && this.gear > 1) { const lo = this.rpmAt(this.gear - 1, this.vx); if (lo < sp.red * (0.3 + 0.52 * this.thr + 0.3 * this.brk)) want = -1; }
    } else if (inp.up) want = 1; else if (this.downT > 0) want = -1; else if (low) want = -1; else if (this.auto && this.limiter > 0.5 && this.shiftCd <= 0) want = 1;
    if (want > 0 && this.gear < N) { this.gear++; this.shiftT = shift; this.shiftCd = 0.34 + shift; this.justShift = 1; } else if (want < 0 && this.gear > 1 && this.rpmAt(this.gear - 1, this.vx) < sp.red * 1.02) { this.gear--; this.shiftT = shift * 0.85; this.shiftCd = 0.14 + shift; this.justShift = -1; this.downT = 0; } else if (want < 0 && this.gear > 1 && !self && inp.down) this.deny = 1;
  }
  sub(h, inp, env) {
    const sp = this.spec, { a, b, R } = this, m = sp.m, L = sp.L, v = Math.max(this.vx, 0), va = Math.max(Math.abs(this.vx), 3);
    const mu = sp.mu * env.grip, lo = Math.min(1, this.loose), F = this.F, sno = env.snow || 0, lat = LAT - 0.5 * sno, w = 6.283 * F.hz * 1.3; this.grip = env.grip;
    // --- vertical loads (pitch spring gives the delayed transfer) ---
    const target = this.ax * m * sp.h / L; this.pitchV += ((target - this.pitch) * w * w * 1.2 - this.pitchV * w * 1.9) * h; this.pitch += this.pitchV * h;
    const df = 0.35 * v * v * 0.5; const Fzf = Math.max(m * G * b / L - this.pitch + df * 0.4, m * 0.8), Fzr = Math.max(m * G * a / L + this.pitch + df * 0.6, m * 0.8);
    this.rollV += ((this.ay - this.roll) * w * w - this.rollV * w * 1.72) * h; this.roll += this.rollV * h;
    // --- steering: point the wheels where the front axle travels, plus the slip angle needed for the wanted yaw rate ---
    const off = this.assist === ASSIST.OFF, lane = env.free ? 0 : this.opt.lane, kv = (lane ? 1 : 0) * env.kappa * v / Math.max(0.2, 1 - env.kappa * this.d), sliding = Math.abs(this.beta) > 0.09 && this.slipR > 0.9;
    const ayMax = 0.86 * mu * lat * G, rMax = Math.min(ayMax / Math.max(v, 5), env.free ? 1.5 : 1.15);
    const psiMax = clamp(12.5 / Math.max(v, 8), 0.13, 0.75) * (sliding ? (off ? 1.5 : 1.25) : 1);
    const course = this.psi + this.beta; // direction the car actually travels relative to the road
    const u = this.steer; let rd;
    this.FyrS += (this.Fyr - this.FyrS) * Math.min(1, h / (0.004 + 0.16 * lo));
    // turning the wheel bends the path into an arc; the further the car already points away from the road, the less it keeps turning.
    // Letting go centres the wheel and nothing else: the car carries on exactly where it points until the driver steers back.
    // Only the last two degrees are trimmed off, and a sliding car brings its nose back in line with its direction of travel.
    const au = Math.abs(u), su = Math.sign(u), away = env.free ? 0 : course * su, backing = away < 0, gate = env.free ? 1 : au > 0.01 ? (backing ? 1 : clamp((psiMax - away) / (psiMax * 0.4), 0, 1)) : 0;
    { let trim = lane && au < 0.05 && Math.abs(course) < 0.036 ? -course * 5 : 0; this.laneOn = lane && au < 0.05 && v > 8 && Math.abs(course) < 0.12 ? lane : 0;
      if (this.laneOn === 2) { let c = 0, m = 9; for (const q of LANE_D) if (Math.abs(q - this.d) < m) { m = Math.abs(q - this.d); c = q; } trim = (clamp((c - this.d) * 2.2 / Math.max(v, 12), -0.05, 0.05) - course) * 2.6; } // lane keeping: steers gently towards the middle
      const align = clamp(this.beta * 5.5, -1, 1) * clamp((Math.abs(this.beta) - 0.03) * 25, 0, 1) * (1 - au); rd = kv + clamp(u * rMax * gate * (backing ? 1.25 : 1) + trim + align, -rMax * 1.25, rMax * 1.25); }
    this.bend = v > 8 ? lo * env.grip * (u * (backing ? (off ? 16 : 13) : (off ? 7 : 5.5) * gate) - (env.free ? 0 : su) * clamp((away - psiMax * 0.6) * 12, 0, 1) * 8) : 0; // swaps sides at once, and never runs off across the road
    if (lo > 0) { // sliding: the car settles at a slip angle set by speed, throttle and steering input
      const bt = off ? clamp(18 / Math.max(v, 12), 0.2, env.free ? 0.72 : 0.56) * (0.8 + 0.2 * F.slide) * (0.6 + 0.4 * this.thr) : clamp(9.5 / Math.max(v, 12), 0.13, 0.42) * (0.55 + 0.45 * this.thr), be0 = Math.atan2(this.vy, va), hold = clamp(Math.abs(u) * 1.6, 0, 1);
      const rs = this.ay / Math.max(v, 8) + (backing ? 12 : 8.5) * (be0 + this.looseDir * bt * Math.min(1, lo * 1.5) * hold), w = Math.min(1, lo * 1.7); rd += (clamp(rs, -2.1, 2.1) - rd) * w * hold;
    }
    const gain = 13.5 * F.yaw, rdd = (rd - this.r) * (gain + (9 - gain) * lo); const Fyf = (this.Iz * rdd + b * this.FyrS) / a; const f = clamp(Fyf / (mu * lat * Fzf), -0.97, 0.97);
    const tf = Math.atan2(this.vy + a * this.r, va), sat = this.vx > 4 ? tf + invCurve(f) * 0.12 : clamp(u * 0.5, -0.5, 0.5);
    const lim = 0.68, sr = (this.assist === 0 ? 9 : 13) * h; this.delta += clamp(clamp(sat, -lim, lim) - this.delta, -sr, sr); const dl = this.delta;
    // --- engine ---
    const g = (this.rev ? -3.4 : sp.gears[this.gear - 1]) * sp.final, wd = this.wr * (1 - sp.awd) + this.wf * sp.awd; if (this.lc) { this.vx *= 0.8; } const wheelRpm = wd * g * 9.549;
    const free = sp.ev ? 0 : this.lc ? sp.red * (sp.turbo ? 0.5 : 0.62) + Math.sin(this.time * 90) * 90 : this.vx < 6 ? sp.idle + this.thr * (sp.red * 0.42 - sp.idle) : sp.idle; const trg = Math.max(wheelRpm, free); this.rpm += (trg - this.rpm) * Math.min(1, h * (this.shiftT > 0 ? 18 : 45));
    let thr = this.thr; this.tc = false;
    const rho = this.slipR; // traction control
    if (!this.opt.tc) { } else if (this.assist === ASSIST.FULL && rho > 0.85) { thr *= clamp(1 - (rho - 0.85) * 2.6, 0.05, 1); this.tc = true; }
    else if (this.assist !== ASSIST.FULL && this.tcOff <= 0) { const lm = 1.12 + 0.75 * Math.min(1, Math.abs(this.steer)); if (rho > lm) { thr *= clamp(1 - (rho - lm) * 1.1, 0.18, 1); this.tc = true; } }
    if (this.lc) { this.limiter = 0.2; thr = 0; } else if (this.lcT > 0 && rho > 0.92) thr *= clamp(1 - (rho - 0.92) * 1.5, 0.22, 1);
    if (this.rpm > sp.red) { this.limiter += h; if (Math.floor(this.time * (sp.hard ? 18 : 38)) % 2 === 0 || this.rpm > sp.red * 1.03) thr = 0; } else this.limiter = Math.max(0, this.limiter - h * 2); if (sp.cap) thr *= clamp((sp.cap + 2 - this.vx * 3.6) / 2, 0, 1); // electronic top speed
    let Te = this.torque(this.rpm) * thr * (sp.turbo ? 0.42 + 0.58 * this.boost : 1); if (this.kick > 0) Te *= 1.75;
    if (this.shiftT > 0) Te *= 0.12; this.load = thr;
    const eb = (1 - Math.min(1, thr * 3)) * (22 + this.rpm * 0.011) * (Math.abs(this.vx) > 2 && this.shiftT <= 0 ? 1 : 0); // engine braking
    const Tw = (Te * 0.93 - eb) * g;
    // --- brakes (ABS on the fronts and rears unless hand brake) ---
    const Bt = this.brk * mu * m * G * R * 1.18; let bf = Bt * 0.64, br = Bt * 0.36; if (this.opt.abs) { if (this.slipF > 1.05) { bf *= 0.35; if (this.brk > 0.1 && v > 3) this.abs = true; } if (this.slipR > 1.0 && this.brk > 0) br *= 0.3; }
    if (inp.hand) br += mu * m * G * R * 0.9;
    // --- tyres ---
    const cd = Math.cos(dl), sd = Math.sin(dl), vyf = this.vy + a * this.r, vyr = this.vy - b * this.r;
    const fx = this.vx * cd + vyf * sd, fy = -this.vx * sd + vyf * cd;
    const muR = mu * (1 - (0.42 - 0.1 * sp.awd) * lo * (1 - 0.55 * sno));
    const F_ = tyre(this.wf * R, fx, fy, mu * Fzf, 0.12, lat, sno), Rr = tyre(this.wr * R, this.vx, vyr, muR * Fzr, 0.115, lat, sno);
    this.slipF = F_.rho; this.slipR = Rr.rho; this.kapR = Rr.sx; this.Fyr = Rr.fy;
    // wheel spin (semi implicit)
    const Ie = (sp.ie ?? 0.14) * g * g * (this.shiftT > 0 ? 0.1 : 1), If = 2.6 + Ie * sp.awd, Ir = 2.8 + Ie * (1 - sp.awd);
    const spin = (w, T, Bk, Fx, K, I) => { const den = I + h * R * R * K; let q = w + h * (T - Fx * R) / den; const db = h * Bk / den; return q > 0 ? Math.max(0, q - db) : Math.min(0, q + db); };
    this.wf = spin(this.wf, Tw * sp.awd, bf, F_.fx, F_.k, If); this.wr = spin(this.wr, Tw * (1 - sp.awd), br, Rr.fx, Rr.k, Ir);
    // --- body ---
    const drag = 0.5 * 1.2 * sp.cd * 2.3 * this.vx * Math.abs(this.vx) + (Math.abs(this.vx) > 0.2 ? Math.sign(this.vx) * m * G * (0.011 + (env.drag || 0)) : 0) - (off ? m * lo * this.thr * clamp(Math.abs(this.beta) * 7, 0, 3.4) * (v > 6 ? 1 : 0) : 0); // makas mode: a slide on the throttle keeps its pace
    const Fx = F_.fx * cd - F_.fy * sd + Rr.fx - drag - m * G * (env.slope || 0), Fy = F_.fx * sd + F_.fy * cd + Rr.fy + m * this.bend; // bend: a sliding car still follows the wheel, see below
    let Mz = a * (F_.fx * sd + F_.fy * cd) - b * Rr.fy;
    // stability net: only fights extreme angles so a slide stays catchable
    const be = Math.atan2(this.vy, va), cap = this.assist === 2 ? 0.05 : this.assist === 1 ? 0.42 : env.free ? 1.05 : 0.8; if (v > 6 && Math.abs(be) > cap) { const over = Math.abs(be) - cap; Mz += Math.sign(be) * over * this.Iz * 26 - this.r * this.Iz * Math.min(1, over * 6) * 2.2; }
    this.ax = Fx / m; this.ay = Fy / m;
    this.vx += h * (Fx / m + this.r * this.vy); this.vy += h * (Fy / m - this.r * this.vx); this.r += h * Mz / this.Iz;
    if (Math.abs(this.vx) < 0.25 && this.brk > 0.1) { this.vx *= 0.9; this.vy *= 0.9; this.r *= 0.9; }
    if (this.vx < 3) { this.vy *= 1 - h * 6; this.r *= 1 - h * 4; }
    const cp = Math.cos(this.psi), sn = Math.sin(this.psi), ds = (this.vx * cp - this.vy * sn) / (1 - env.kappa * this.d);
    this.s += h * ds; this.d += h * (this.vx * sn + this.vy * cp); this.psi += h * (this.r - env.kappa * ds);
    this.skid = Math.max(clamp((this.slipR - 1.05) / 1.6, 0, 1), clamp((this.slipF - 1.15) / 1.6, 0, 1) * 0.8) * clamp((Math.hypot(this.vx, this.vy) + Math.abs(this.wr * R - this.vx)) / 8, 0, 1);
  }
}
export function tyre(wR, vx, vy, D, ap, lat, sno = 0) {
  const ref = Math.max(Math.abs(vx), Math.abs(wR) * 0.6, 2.5), kp = 0.1 * (1 + 0.8 * sno), sx = (wR - vx) / ref, sy = -vy / Math.max(Math.abs(vx), 2.5), x = sx / kp, y = sy / (ap * (1 + 0.45 * sno)), rho = Math.hypot(x, y);
  if (rho < 1e-5) return { fx: 0, fy: 0, rho: 0, sx, k: D * B * C / kp / ref };
  const cv = curve(rho), f = D * (sno && rho > 1 ? cv + (0.97 - cv) * 0.8 * sno : cv) / rho; return { fx: f * x * 1.27, fy: f * y * lat, rho, sx, k: Math.max(0, f * 1.27 / kp / ref) };
}
