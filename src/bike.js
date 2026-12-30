// Motorcycles. They share the engine, gearbox and road space with the cars (physics.js), everything else is their own:
// they turn by leaning, the short wheelbase lifts the front under power and the rear under braking, and they can fall over.
// lean: roll of the bike, positive to the right. th: pitch about the wheel on the ground, positive with the front wheel in the air.
import { CarPhysics, ASSIST, tyre } from './physics.js';

const G = 9.81, RIDER = 78, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), LANE_D = [-5.25, -1.75, 1.75, 5.25];

export class BikePhysics extends CarPhysics {
  constructor(spec, wheelR = 0.315) {
    super(spec, wheelR); this.bike = true; this.M = spec.m + RIDER; const b = spec.L * spec.wf, h = spec.h; // b: rear contact -> centre of gravity
    this.bR = b; this.aF = spec.L - b; this.rR = Math.hypot(b, h); this.alR = Math.atan2(h, b); this.rF = Math.hypot(this.aF, h); this.alF = Math.atan2(h, this.aF); this.Iz = this.M * 0.42;
  }
  reset(s = 0, d = 0, v = 0) { super.reset(s, d, v); Object.assign(this, { lean: 0, leanV: 0, th: 0, thV: 0, lift: false, liftA: 0, wheelT: 0, wheelS: 0, stopT: 0, fall: '', risk: 0, land: 0, up: 0, hang: 0, wob: 0, down: false, side: 1, spin: 0, sl: 0, Nf: 1, Nr: 1, air: 0, susF: 0, susR: 0 }); }
  // the bike lies down and slides on its side
  drop(side = Math.sign(this.lean) || 1) { if (this.down) return; this.down = true; this.side = side; this.spin = side * (0.8 + Math.random() * 1.6) * clamp(this.vx / 25, 0.2, 1); this.vy = this.vx * Math.tan(this.sl); this.sl = 0; }
  slide(dt, env) {
    let c = Math.cos(this.psi), s = Math.sin(this.psi), vs = this.vx * c - this.vy * s, vd = this.vx * s + this.vy * c; const v = Math.hypot(vs, vd), k = Math.max(0, 1 - (2.2 + 4.6 * env.grip) * dt / Math.max(v, 0.01)); vs *= k; vd *= k; this.s += vs * dt; this.d += vd * dt; this.psi += this.spin * dt; this.spin *= Math.exp(-dt * (v > 3 ? 0.35 : 4)); c = Math.cos(this.psi); s = Math.sin(this.psi); this.vx = vs * c + vd * s; this.vy = -vs * s + vd * c;
    this.lean += (this.side * 1.2 - this.lean) * Math.min(1, dt * 6.5); this.th += (0 - this.th) * Math.min(1, dt * 5); this.r = 0; this.beta = 0; this.rpm += (0 - this.rpm) * Math.min(1, dt * 3); this.wf *= 0.985; this.wr *= 0.97; this.thr = this.load = this.brk = this.skid = this.slipR = this.slipF = 0; this.ax = this.ay = 0; this.delta = this.side * 0.4;
  }
  step(dt, inp, env) { this.land = 0; if (this.down) return this.slide(dt, env); this.lift = !!inp.hand; super.step(dt, { ...inp, hand: 0 }, env); this.beta = Math.abs(this.sl) > 0.02 ? this.sl : 0; this.wheelT = this.th > 0.12 ? this.wheelT + dt : 0; this.stopT = this.th < -0.08 ? this.stopT + dt : 0; }
  sub(h, inp, env) {
    const sp = this.spec, { R } = this, m = this.M, L = sp.L, F = this.F, v = Math.max(this.vx, 0), mu = sp.mu * env.grip, off = this.assist === ASSIST.OFF, full = this.assist === ASSIST.FULL, sno = env.snow || 0; this.grip = env.grip;
    // ---- steering: the rider leans, the lean turns the bike ----
    const wheelie = Math.max(0, this.th), ayMax = 0.9 * mu * G * clamp(1 - wheelie * 0.7, 0.5, 1), rMax = Math.min(ayMax * 1.15 / Math.max(v, 4), env.free ? 1.7 : 1.25), lane = env.free ? 0 : this.opt.lane, kv = (lane ? 1 : 0) * env.kappa * v / Math.max(0.2, 1 - env.kappa * this.d);
    const psiMax = clamp(17 / Math.max(v, 8), 0.16, 0.8), course = this.psi + this.sl, u = this.steer, au = Math.abs(u), su = Math.sign(u), away = env.free ? 0 : course * su, backing = away < 0, gate = env.free ? 1 : au > 0.01 ? (backing ? 1 : clamp((psiMax - away) / (psiMax * 0.4), 0, 1)) : 0;
    let trim = lane && au < 0.05 && Math.abs(course) < 0.036 ? -course * 4 : 0; this.laneOn = lane && au < 0.05 && v > 8 && Math.abs(course) < 0.12 ? lane : 0;
    if (this.laneOn === 2) { let c = 0, q = 9; for (const x of LANE_D) if (Math.abs(x - this.d) < q) { q = Math.abs(x - this.d); c = x; } trim = (clamp((c - this.d) * 1.8 / Math.max(v, 12), -0.05, 0.05) - course) * 2; }
    // On the road the stick asks for a speed to the side, and letting go sets the bike straight again: a short push is a small step, a long one a whole lane.
    // The rider moves the hips off the seat to do it, so the bike itself leans less than the turn would need (hang).
    let rd; const weave = !env.free && lane && v > 6; if (weave) { const side = Math.min(v * 0.4, 4.9 + v * 0.05), aim = au > 0.02 ? Math.asin(clamp(u * side / v, -0.6, 0.6)) : this.aim ? Math.asin(clamp(this.aim / v, -0.2, 0.2)) : this.laneOn === 2 ? course + trim / 4.6 : 0, k = au > 0.02 ? 5.2 : 4.6, lim = 0.78 * mu * G / Math.max(v, 4); rd = kv + clamp((aim - course) * k, -lim, lim); } else rd = kv + u * rMax * gate * (backing ? 1.2 : 1) + trim;
    this.hang += ((weave ? 1 : 0) - this.hang) * Math.min(1, h * 5); const gain = 1 + 0.62 * this.hang;
    rd = clamp(rd, -rMax * 1.15, rMax * 1.15); const want = Math.atan(clamp(v * rd, -ayMax, ayMax) / (G * gain)) * clamp((v - 1.5) / 5, 0, 1);
    const wn = (weave ? 15 - 3 * clamp(v / 78, 0, 1) : 13 - 4 * clamp(v / 78, 0, 1)) * F.yaw * (1 - 0.35 * sno), LV = weave ? 3.6 : 5.6; this.leanV += ((want - this.lean) * wn * wn - this.leanV * 1.9 * wn) * h; this.leanV = clamp(this.leanV, -LV, LV); this.lean += this.leanV * h;
    const slow = clamp((v - 2) / 4, 0, 1), turn = slow * G * gain * Math.tan(this.lean) / Math.max(v, 3) + (1 - slow) * this.vx * Math.tan(u * 0.55) / L, use = clamp(Math.abs(v * turn) / (mu * G), 0, 1); this.ay = v * turn;
    // ---- engine ----
    const g = (this.rev ? -3 : sp.gears[this.gear - 1]) * sp.final; if (this.lc) this.vx *= 0.8; const wheelRpm = this.wr * g * 9.549, free = this.lc ? sp.red * 0.58 + Math.sin(this.time * 90) * 90 : this.vx < 7 ? sp.idle + this.thr * (sp.red * 0.46 - sp.idle) : sp.idle; this.rpm += (Math.max(wheelRpm, free) - this.rpm) * Math.min(1, h * (this.shiftT > 0 ? 20 : 48));
    let thr = this.thr; this.tc = false; const rho = this.slipR;
    if (this.opt.tc && this.tcOff <= 0) { const lm = full ? 0.85 : 1.1; if (rho > lm) { thr *= clamp(1 - (rho - lm) * (full ? 2.4 : 1.2), 0.08, 1); this.tc = true; } }
    const cap = full ? 0.03 : this.opt.tc ? 0.13 : 9; if (!this.lift && this.th > cap) { thr *= clamp(1 - (this.th - cap) * 5 - this.thV * 0.5, 0.05, 1); this.tc = true; } // the electronics hold the front down
    if (this.lc) { this.limiter = 0.2; thr = 0; } if (this.rpm > sp.red) { this.limiter += h; if (Math.floor(this.time * 40) % 2 === 0 || this.rpm > sp.red * 1.03) thr = 0; } else this.limiter = Math.max(0, this.limiter - h * 2); if (sp.cap) thr *= clamp((sp.cap + 2 - this.vx * 3.6) / 2, 0, 1); if (this.rev && this.vx < -1.2) thr = 0;
    let Te = this.torque(this.rpm) * thr * (sp.turbo ? 0.5 + 0.5 * this.boost : 1); if (this.kick > 0) Te *= 1.35; if (this.shiftT > 0) Te *= 0.15; this.load = thr;
    const eb = (1 - Math.min(1, thr * 3)) * (5 + this.rpm * 0.0016) * (Math.abs(this.vx) > 2 && this.shiftT <= 0 ? 1 : 0), Tw = (Te * 0.94 - eb) * g;
    // ---- loads: with one wheel in the air the bike balances on the other ----
    const hc = sp.h, axp = this.ax + G * (env.slope || 0), Nf = this.th > 0.004 ? 0 : clamp((m * G * this.bR - m * axp * hc) / L, 0, m * G), Nr = this.th < -0.004 ? 0 : m * G * (this.th > 0.004 ? 1 : 1) - Nf; this.Nf = Nf / (m * G); this.Nr = Math.max(0, Nr) / (m * G);
    // ---- brakes: the front does the work. ABS also keeps the rear wheel down ----
    let bk = this.brk, fb = bk * mu * m * G * 1.08; if (this.opt.abs) { const edge = m * G * this.aF / hc * (full ? 0.86 : 0.96); fb = Math.min(fb, edge, mu * m * G * 0.97 * Math.sqrt(Math.max(0.05, 1 - use * use * 0.92))); if (bk > 0.5 && v > 4 && (this.slipF > 0.95 || this.th < -0.01)) this.abs = true; if (this.th < -0.03) fb *= clamp(1 + (this.th + 0.03) * 9, 0, 1); }
    else if (!off && this.th < -0.4) fb *= clamp(1 + (this.th + 0.4) * 4, 0, 1);
    const share = this.th > 0.004 ? 0 : this.th < -0.004 ? 1 : clamp(0.62 + 0.38 * -this.ax / G, 0.62, 0.95), bf = fb * R * share, br = this.th > 0.004 ? bk * mu * m * G * R * 0.5 : fb * R * (1 - share);
    // ---- tyres: what is spent on turning is missing for driving and braking ----
    const left = Math.sqrt(Math.max(0.06, 1 - use * use)), rr = tyre(this.wr * R, this.vx, 0, mu * Math.max(Nr, m * 0.3) * left, 0.12, 1, sno), ff = tyre(this.wf * R, this.vx, 0, mu * Math.max(Nf, 1) * left, 0.12, 1, sno); this.slipR = rr.rho; this.slipF = Nf > 1 ? ff.rho : 0; this.kapR = rr.sx;
    const Ir = 0.75 + (sp.ie ?? 0.012) * g * g * (this.shiftT > 0 ? 0.1 : 1), spin = (w, T, Bk, Fx, K, I) => { const den = I + h * R * R * K; const q = w + h * (T - Fx * R) / den, db = h * Bk / den; return q > 0 ? Math.max(0, q - db) : Math.min(0, q + db); };
    this.wr = spin(this.wr, Tw, br, Nr > 0 ? rr.fx : 0, rr.k, Ir); this.wf = Nf > 1 ? spin(this.wf, 0, bf, ff.fx, ff.k, 0.55) : this.wf * (1 - h * 0.25);
    const drag = 0.6 * (sp.cda ?? 0.33) * (1 + wheelie * 1.1) * this.vx * Math.abs(this.vx) + (Math.abs(this.vx) > 0.2 ? Math.sign(this.vx) * m * G * (0.012 + (env.drag || 0)) : 0), Fx = (Nr > 0 ? rr.fx : 0) + (Nf > 1 ? ff.fx : 0) - drag - m * G * (env.slope || 0); this.ax = Fx / m; this.vx += h * this.ax;
    // ---- pitch: an upside-down pendulum. The rider pulls the front up with clutch and body, and balances it while the button is held ----
    { const Ip = 1.3; let a = 0;
      if (this.th >= 0) { const x = this.rR * Math.cos(this.alR + this.th), y = this.rR * Math.sin(this.alR + this.th), k = 1 / (Ip * this.rR * this.rR); a = (this.ax * y - G * x) * k; if (this.lift && v > 2.5 && this.thr > 0.15) { const power = clamp(this.torque(this.rpm) * g * 0.94 / R * hc / (m * G * this.bR) * 1.5, 0, 1.25); this.liftA = Math.min(1, this.liftA + h * 2.6); this.up += (this.thr - this.up) * Math.min(1, h * 5); const goal = (full ? 0.3 : off ? 0.62 + 0.085 * this.wheelT * (0.4 + this.up) : 0.74) * (0.62 + 0.38 * this.up) * this.liftA; const need = (goal - this.th) * 34 - this.thV * 9.5; const pw = this.th > 0.12 ? Math.max(power, 1) : power; a = need > 0 ? Math.min(need, a + (6.5 + G * x * k) * pw) : Math.max(need, a - 9); } else { this.liftA = Math.max(0, Math.min(this.th / 0.74, this.liftA - h * 1.6)); if (this.th > 0 && !off) a += clamp(-1.1 - 1.6 * this.th - this.thV, 0, 3) * 16; if (this.th > 0) a -= this.thV * (off ? 0.5 : 1.4) + (off ? 0 : clamp(this.th - 0.7, 0, 1) * 30); } }
      else { const f = -this.th, x = this.rF * Math.cos(this.alF + f), y = this.rF * Math.sin(this.alF + f), k = 1 / (Ip * this.rF * this.rF); a = -(-this.ax * y - G * x) * k - this.thV * 0.8; }
      if (this.th === 0) { if ((a > 0 && Nf <= 1 + (this.lift ? 1e9 : 0)) || (a < 0 && -this.ax * hc > G * this.aF)) this.thV = a * h; else { this.thV = 0; a = 0; } } else this.thV += a * h;
      const t1 = this.th + this.thV * h; if (this.th * t1 < 0 || t1 === 0) { if (Math.abs(this.thV) > 0.8) { this.land = Math.max(this.land, Math.abs(this.thV)); this.wob = Math.min(1, this.wob + Math.abs(this.thV) * (0.08 + Math.abs(this.lean) * 0.5)); } if (this.th > 0 && this.wf * R < v) this.wf = v / R; this.th = 0; this.thV = 0; } else this.th = t1; this.air = this.th; }
    this.wob *= Math.exp(-h * 2.2); { const w = 60; this.pitchV += ((this.ax * 1 - this.pitch) * w - this.pitchV * 9) * h; this.pitch += this.pitchV * h; }
    // ---- the rear steps out: too much throttle in a turn, or a locked rear wheel ----
    { const over = clamp((this.slipR - 1.05) * 0.5, 0, 1), side = Math.abs(this.lean) > 0.12 ? Math.sign(this.lean) : Math.abs(u) > 0.2 ? su : Math.sign(this.sl) || 1, goal = -side * over * (off ? 0.42 : 0.2) * (0.25 + 0.75 * clamp(Math.abs(this.lean) * 2, 0, 1)) * clamp(v / 8, 0, 1), ds = (goal - this.sl) * Math.min(1, h * (over > 0.05 ? 5 : 7)); this.sl += ds; this.r = turn - ds / h; }
    this.vy = this.vx * Math.tan(this.sl); this.roll = this.lean * G; this.delta = clamp(Math.atan(L * turn / Math.max(v, 2)) * 1.0 - this.sl * 0.9 + (this.th > 0.05 ? -this.lean * 0.1 : 0), -0.5, 0.5);
    // ---- falling ----
    const lost = !this.opt.abs && this.slipF > 1.6 && v > 6 && (Math.abs(this.lean) > 0.16 || this.brk > 0.9); this.risk = clamp(this.risk + h * (lost ? (Math.abs(this.lean) > 0.16 ? 3.2 : 1.1) : -1.5), 0, 2); if (this.risk > 1) this.fall ||= 'front'; if (this.th > 1.2) this.fall ||= 'loop'; if (this.th < -1.05) this.fall ||= 'over'; if (off && Math.abs(this.sl) > 0.36 && Math.abs(this.lean) > 0.7) this.fall ||= 'low';
    if (Math.abs(this.vx) < 0.25 && this.brk > 0.1) { this.vx *= 0.9; this.r *= 0.9; }
    const cp = Math.cos(this.psi), sn = Math.sin(this.psi), ds = (this.vx * cp - this.vy * sn) / (1 - env.kappa * this.d); this.s += h * ds; this.d += h * (this.vx * sn + this.vy * cp); this.psi += h * (this.r - env.kappa * ds);
    this.skid = Math.max(clamp((this.slipR - 1.05) / 1.6, 0, 1), this.brk > 0.3 ? clamp((this.slipF - 1.1) / 1.6, 0, 1) * 0.8 : 0) * clamp((v + Math.abs(this.wr * R - this.vx)) / 8, 0, 1);
  }
}
// one place that knows which kind of vehicle a spec belongs to
export const makePhys = (spec, r) => (spec.bike ? new BikePhysics(spec, r) : new CarPhysics(spec, r));
