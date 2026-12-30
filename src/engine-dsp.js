// Engine sound model. Self-contained on purpose: the function is turned into text and loaded into an AudioWorklet,
// so it must not touch anything outside itself.
//
// Per cylinder: blow-down pulse when the exhaust valve opens + the slower push of the rising piston.
// Per bank: header (different length per cylinder) -> exhaust pipe (reflecting waveguide) -> silencer that opens with load.
// Overrun: unburnt fuel left after a hard pull lights up in the hot pipe, always on a firing event, which gives the
// uneven "brap-ap-ap" rhythm. Gear changes cut the ignition and the first refire goes off as one loud bang.
// Turbo engines: the turbine smooths the pulses and the engine stays held back until the boost is there, then shaft whistle and
// dump valve join in. Engines without a turbo answer the pedal at once and let the intake howl through open throttles.
// odd: extra crank offset between the banks (BMW's S85 V10 fires 90/54 degrees apart, not evenly)
export function makeEngine(sr) {
  const TAU = Math.PI * 2, rnd = Math.random, gauss = () => (rnd() + rnd() + rnd() - 1.5) * 0.82;
  const lpk = (f) => 1 - Math.exp(-TAU * Math.min(f, sr * 0.42) / sr);
  class Bank {
    constructor() { this.buf = new Float32Array(8192); this.w = 0; this.refl = 0; this.s1 = 0; this.s2 = 0; this.s3 = 0; this.dc = 0; this.dc2 = 0; this.body = 0; }
  }
  return class Engine {
    constructor(cfg) {
      this.ph = rnd(); this.rpm = 900; this.load = 0; this.boost = 0; this.on = 0; this.trpm = 900; this.tload = 0; this.tboost = 0; this.ton = 1; this.cut = 0; this.lim = 0; this.limT = 0;
      this.fuel = 0; this.over = 0; this.hot = 0; this.wasCut = 0; this.blip = 0; this.wander = 0; this.n1 = 0; this.n2 = 0; this.n3 = 0; this.in1 = 0; this.in2 = 0; this.ib = 0; this.il = 0; this.jb = 0; this.jl = 0; this.tick = 0; this.tkA = 0; this.tw = 0; this.tw2 = 0; this.run = 0; this.peak = 0; this.dump = 0; this.dumpP = 0; this.d1 = 0; this.d2 = 0; this.pops = []; this.events = []; this.sil = 1; this.setup(cfg);
    }
    setup(c) {
      this.c = c; const n = c.cyl; this.banks = [new Bank(), new Bank()]; this.amp = new Float32Array(n).fill(1); this.sharp = new Float32Array(n).fill(1); this.live = new Float32Array(n).fill(1); this.prev = new Float32Array(n).fill(1e3);
      // every cylinder has its own header length and a slightly different filling: the firing order becomes audible
      const seed = (i) => { const x = Math.sin(i * 91.7 + n * 13.1 + c.len * 7) * 43758.5; return x - Math.floor(x); };
      this.hdr = Array.from({ length: n }, (_, i) => 0.0008 + (c.uneq ?? 0.4) * 0.0022 * seed(i)); this.fill = Array.from({ length: n }, (_, i) => 1 + (seed(i + 40) - 0.5) * 0.22); this.dly = [c.len, c.len * 1.09].map((l) => l * 2 / 520 * sr);
    }
    set(m) {
      if (m.cfg) this.setup(m.cfg);
      if (m.r !== undefined) {
        const was = this.peak; this.peak = Math.max(m.l, this.peak * 0.93); this.trpm = m.r; this.tload = m.l; this.tboost = m.b; this.lim = m.lim ? 1 : 0; const R = this.c.red;
        if (m.c && !this.cut) this.cut = 1; else if (!m.c && this.cut) { this.cut = 0; if (m.l > 0.55 && m.r > R * 0.38) this.bang((0.9 + 0.7 * rnd()) * Math.min(1, this.c.pops) * (this.c.sb || 1)); }
        if (was > 0.35 && m.l < 0.12 && !m.c && !m.lim) { this.peak = 0; if (m.r > R * 0.36) { this.over = (0.35 + this.fuel) * this.c.pops; if (rnd() < 0.7) this.run = 2 + Math.floor(rnd() * 4); } if (this.c.turbo && this.boost > 0.45) { this.dump = this.boost; this.dumpP = 0; } }
        if (m.l > 0.2) this.over = 0; else if (this.c.als && m.r > R * 0.34) this.over = Math.max(this.over, 1.1);
      }
      if (m.down) { this.blip = 1; if (this.trpm > this.c.red * 0.5) this.over = Math.max(this.over, 0.35 * this.c.pops); }
      if (m.on !== undefined) this.ton = m.on;
    }
    bang(a) { this.nextBang = a; }
    pop(a) { if (this.pops.length > 7) this.pops.shift(); this.pops.push({ a, t: 0, k: 1 / (sr * (0.00022 + 0.0005 * rnd())), nd: Math.exp(-1 / (sr * (0.004 + 0.010 * a * rnd()))), nz: 1, b: 0, f: 70 + 60 * rnd(), g: 0.6 + rnd() * 0.8 }); this.events.push(a); }
    // electric drive: magnetic hum of the motors, gear mesh, inverter, and the low artificial note the car plays through its speakers
    electric(L, R, n) {
      const c = this.c, kR = 1 - Math.exp(-1 / (sr * 0.02)), kL = 1 - Math.exp(-1 / (sr * 0.05)), kn = lpk(6), kl = lpk(900); this.q ??= [0, 0, 0, 0, 0, 0, 0]; const q = this.q, S = Math.sin;
      for (let i = 0; i < n; i++) {
        this.rpm += (this.trpm - this.rpm) * kR; this.load += (this.tload - this.load) * kL; this.on += (this.ton - this.on) * kL * 0.4; const f = this.rpm / 60, rn = Math.min(1, this.rpm / c.red), ld = this.load, re = (1 - ld) * Math.min(1, rn * 6) * 0.45, a = Math.max(ld, re), w = rnd() * 2 - 1; this.n3 += (w - this.n3) * kn; this.n2 += (w - this.n2) * kl;
        const fs = [f * 6, f * 6.04, f * 23.3, 9600 + 420 * S(q[4] * 0.0007), 46 + f * 0.42, 69.3 + f * 0.63, 92.6 + f * 0.845]; for (let k = 0; k < 7; k++) { q[k] += fs[k] / sr; if (k !== 4 && q[k] > 1) q[k] -= 1; }
        const am = 1 + this.n3 * 3, mo = (S(q[0] * TAU) + 0.6 * S(q[1] * TAU) + 0.35 * S(q[0] * TAU * 2)) * 0.10 * (0.25 + 0.75 * a) * Math.min(1, rn * 5), gm = S(q[2] * TAU) * 0.032 * (0.3 + 0.7 * a) * Math.min(1, rn * 3), iv = S(q[3] * TAU) * 0.005 * a; const sw = (k) => { const p = q[k] % 1 * TAU; return S(p) + 0.42 * S(2 * p) + 0.22 * S(3 * p) + 0.10 * S(4 * p); };
        const snd = (sw(4) + sw(5) * 0.7) * 0.085 * (0.22 + 0.78 * ld) * am, sh = sw(6) * 0.05 * ld, air = this.n2 * 0.25 * rn * a; L[i] = Math.tanh((mo + gm + iv + snd + sh + air) * c.gain * 1.5) * 0.62 * this.on; R[i] = Math.tanh((mo * 0.9 + gm + iv + snd * 0.94 - sh * 0.5 + air) * c.gain * 1.5) * 0.62 * this.on;
      }
    }
    render(L, R, n) {
      if (this.c.ev) return this.electric(L, R, n);
      const c = this.c, N = c.cyl, kR = 1 - Math.exp(-1 / (sr * 0.014)), kL = 1 - Math.exp(-1 / (sr * (c.turbo ? 0.03 : 0.011))), kB = 1 - Math.exp(-1 / (sr * 0.09)), B = this.banks, two = c.banks > 1;
      const T = Math.min(1, c.turbo || 0), na = !c.turbo, odd = c.odd || 0; const kn1 = lpk(3900), kn2 = lpk(900), kn3 = lpk(2.2), dcK = lpk(24), kRad = lpk(520);
      let fR = 0, kS = 0, kS2 = 0, kRf = lpk(1500), kI = 0, kI2 = 0;
      for (let i = 0; i < n; i++) {
        this.rpm += (this.trpm - this.rpm) * kR; this.boost += (this.tboost - this.boost) * kB; this.blip *= 1 - 1 / (sr * 0.07); this.on += (this.ton - this.on) * kB * 0.6;
        let want = Math.max(this.tload, this.blip * 0.45); if (this.lim) { this.limT += 1 / sr; const q = Math.floor(this.limT * (c.lh || 19)) & 1; if (q) want = 0; if (q !== this.limQ) { this.limQ = q; if (!q && c.pops) this.bang((0.35 + 0.5 * rnd()) * Math.min(1, c.pops) * (c.hard ? 2.1 : 1)); } }
        this.load += (want - this.load) * kL; const ld = this.load < 0 ? 0 : this.load * (1 - 0.42 * T * (1 - Math.min(1, this.boost))), rpm = this.rpm, rn = rpm / c.red;
        if ((i & 31) === 0) { kS = lpk(c.tone * (420 + 3900 * ld * ld + 1500 * ld + 1100 * rn)); kS2 = lpk(c.tone * (1500 + 5200 * ld + 2600 * rn)); kI = 2 * Math.sin(Math.PI * Math.min(0.12, (c.ires * (0.8 + 0.5 * rn)) / sr)); fR = 1 / (N); this.wd = (9 + rpm * 0.0021 + 9 * (1 - ld)) * (1 + 0.4 * T); kI2 = 2 * Math.sin(Math.PI * Math.min(0.12, (c.ires * (1.75 + 0.55 * rn)) / sr)); this.fuel += ((ld > 0.3 ? ld * Math.min(1, rn * 1.25) : 0) - this.fuel) * (ld > 0.3 ? 0.0016 : 0.0009); }
        const w = rnd() * 2 - 1; this.n1 += (w - this.n1) * kn1; this.n2 += (w - this.n2) * kn2; this.n3 += (w - this.n3) * kn3; const nz = this.n1 * 1.6, nl = this.n2 * 4;
        this.ph += rpm / 120 / sr * (1 + this.n3 * (rn < 0.22 ? 1.6 : 0.5)); if (this.ph >= 1) this.ph -= 1;
        // --- cylinders ---
        const inp = [0, 0]; let flow = 0;
        for (let j = 0; j < N; j++) {
          let th = this.ph - j * fR - (j & 1 ? odd : 0) - this.hdr[j] * rpm / 120; th -= Math.floor(th); th *= 720;
          if (th < this.prev[j] - 360) { // exhaust valve of cylinder j opens
            const v = 0.045 + 0.10 * (1 - ld) * (1 - Math.min(1, rn)); this.amp[j] = this.fill[j] * (1 + gauss() * v * 2); this.sharp[j] = 1 + gauss() * 0.16; this.live[j] = this.cut ? 0 : 1; if (c.rotary && rn < 0.34) { const q = (0.34 - rn) * 2.9 * (1 - ld); this.amp[j] *= 1 + q * ((j & 1) ? -0.62 : 0.55) + gauss() * 0.35 * q; } if (this.cut) this.fuel = Math.min(1.2, this.fuel + 0.02);
            if (this.nextBang && !this.cut) { this.pop(this.nextBang * 1.5); this.nextBang = 0; }
            if (this.over > 0.02 && ld < 0.2) { const per = 120 / rpm / N; if (this.run > 0) { if (rnd() < 0.42) { this.run--; this.pop((c.popAmp || 1) * (0.22 + Math.pow(rnd(), 1.8) * 0.95) * (0.5 + 0.5 * Math.min(1, this.over))); } } else if (rnd() < 9.5 * Math.min(2.4, this.over + 0.15) * Math.min(1, rn * 1.7) * per) this.run = 1 + Math.floor(rnd() * rnd() * 6); this.over *= Math.exp(-per / 0.75); }
          }
          this.prev[j] = th; if (th > 250) continue;
          const x = th / (this.wd * this.sharp[j] * (c.rotary ? 0.7 : 1)); const blow = x < 9 ? (Math.exp(-x * 1.15) - Math.exp(-x * (5 + 9 * ld))) * 1.25 : 0, push = th < 235 ? Math.sin(th * 0.013368) : 0;
          const e = this.live[j]; const p = this.amp[j] * (blow * (0.16 + 1.0 * ld) * (0.12 + 0.88 * e) + push * push * (0.07 + 0.10 * ld)); flow += p; inp[two ? c.order[j] : 0] += p;
        }
        // --- afterfire ---
        let bg = 0, tail = 0;
        for (let q = this.pops.length - 1; q >= 0; q--) { const o = this.pops[q]; o.t++; const x = o.t * o.k; o.nz *= o.nd; o.b += (o.nz - o.b) * 0.22; const s = o.t / sr; const crack = (x < 12 ? x * Math.exp(1 - x) * (1 - x * 0.32) : 0) * 2.1 + nz * o.b * 1.5 + w * o.nz * o.nz * 0.55, th = Math.sin(TAU * o.f * s) * Math.exp(-s * 34) * 0.6; bg += o.a * (crack * 0.9 + th * 0.5); tail += o.a * crack * o.g; if (s > 0.2) this.pops.splice(q, 1); }
        // --- pipes ---
        const out = [0, 0];
        for (let k = 0; k < (two ? 2 : 1); k++) {
          const b = B[k], raw = inp[k] + (two ? inp[1 - k] * 0.22 : 0); const turb = 1 + nz * c.rasp * (0.25 + 0.75 * ld); let e = raw * turb + (k === 0 || rnd() < 2 ? bg * (two ? 0.62 : 0.8) : 0);
          e = e * 1.35; e = e / (1 + 0.32 * Math.abs(e)) + 0.05 * e * e / (1 + e * e); // shock steepening at high load
          const d = this.dly[k], i0 = d | 0, f = d - i0, r0 = b.buf[(b.w - i0 + 8192) & 8191], r1 = b.buf[(b.w - i0 - 1 + 8192) & 8191], y = r0 + (r1 - r0) * f; b.refl += (y - b.refl) * kRf; const wv = e - b.refl * 0.55; b.buf[b.w] = wv; b.w = (b.w + 1) & 8191;
          const tr = y + b.refl * -0.25 + e * 0.18; b.dc += (tr - b.dc) * dcK; b.dc2 += (tr - b.dc2) * kRad; const h = (tr - b.dc) * c.low * 1.7 + (tr - b.dc2) * 1.5; // open end radiates the change of flow, not the flow
          b.s1 += (h - b.s1) * kS; b.s2 += (b.s1 - b.s2) * kS; b.s3 += (h - b.s3) * kS2; const hi = h - b.s3; // silencer: warm path + leak that carries the bite
          b.body += (b.s2 - b.body) * 0.05; out[k] = b.s2 * 1.15 + (b.s3 - b.s1) * (0.20 + 0.50 * ld) * c.bite + hi * (0.015 + 0.065 * ld) * c.bite + tail * 0.42;
        }
        if (!two) out[1] = out[0];
        // --- intake: resonating airbox excited by the valves, loud only with an open throttle ---
        const iv = (this.ph * N + 0.35) % 1, ip = -Math.exp(-iv * 5) * (0.3 + 0.7 * ld) * (1 + nz * 0.5); this.ib += kI * this.il; const hp = ip - this.ib - 0.32 * this.il; this.il += kI * hp; let intake = this.il * c.intake * (0.08 + 0.92 * ld) * (0.35 + 0.65 * rn); if (na) { this.jb += kI2 * this.jl; const h2 = ip - this.jb - 0.24 * this.jl; this.jl += kI2 * h2; intake += this.jl * c.intake * ld * ld * rn * 0.85; }
        // --- valve gear and injectors ---
        const vt = (this.ph * N * 2) % 1; if (vt < this.tick) this.tkA = 0.5 + rnd() * 0.7; this.tick = vt; this.tkA *= 1 - 1 / (sr * 0.0011); this.d1 += (w * this.tkA - this.d1) * 0.55; this.d2 += (this.d1 - this.d2) * 0.12; const mech = (this.d1 - this.d2) * c.mech * (0.5 + 0.5 * rn);
        // --- turbo: shaft whistle, compressor hiss, dump valve with flutter ---
        let tq = 0; if (c.turbo) { const bs = this.boost; this.tw += (1900 + 6300 * bs * (0.82 + 0.18 * rn)) / sr; if (this.tw > 1) this.tw -= 1; tq = c.turbo * bs * bs * (Math.sin(this.tw * TAU + this.n3 * 9) * 0.017 + (w - this.n1) * 0.022 * (0.4 + rn)); if (this.dump > 0.01) { this.dumpP += (34 - 9 * (1 - this.dump)) / sr; this.dump *= 1 - 1 / (sr * 0.15); const fl = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(this.dumpP * TAU)), 0.7); tq += c.turbo * (w * 0.45 - nl * 0.10 + (w - this.n1) * 0.3) * this.dump * this.dump * fl * 0.40; } }
        const lvl = (0.30 + 0.34 * ld + 0.42 * rn * (0.45 + 0.55 * ld)) * c.gain * (1 + 2.0 * (1 - ld) * (1 - ld) * (1 - ld) * (1 - rn * 0.6)), a = this.on; const mid = intake + mech, sat = (x) => Math.tanh(x * 0.62) * 0.8;
        const sL = out[0] + out[1] * 0.42, sR = out[1] + out[0] * 0.42; L[i] = (sat(sL * lvl + mid) + tq) * a; R[i] = (sat(sR * lvl + mid) + tq) * a;
      }
    }
  };
}

// Tyres: rubber sticks and slips. Two contact patches with wandering pitch, run through tread resonances, plus scrub noise.
export function makeTyres(sr) {
  const TAU = Math.PI * 2, rnd = Math.random;
  return class Tyres {
    constructor() { this.a = 0; this.v = 0; this.k = 0; this.ta = 0; this.tv = 0; this.tk = 0; this.wet = 0; this.p = [0, 0.4]; this.w = [0, 0]; this.fl = [0, 0]; this.r = [0, 1, 2, 3, 4, 5].map(() => [0, 0]); this.n = 0; this.g = [0, 0]; }
    set(m) { this.ta = m.a; this.tv = m.v; this.tk = m.k; this.wet = m.w; }
    render(L, R, n) {
      const ka = 1 - Math.exp(-1 / (sr * 0.035)), kw = 1 - Math.exp(-TAU * 9 / sr), kf = 1 - Math.exp(-TAU * 26 / sr); const F = [920, 1480, 2350], Q = [0.10, 0.09, 0.13], G = [1, 0.62, 0.34];
      for (let i = 0; i < n; i++) {
        this.a += (this.ta - this.a) * ka; this.v += (this.tv - this.v) * ka; this.k += (this.tk - this.k) * ka; if (this.a < 0.004) { L[i] = R[i] = 0; continue; }
        const w0 = rnd() * 2 - 1; this.n += (w0 - this.n) * 0.16; const o = [0, 0];
        for (let s = 0; s < 2; s++) {
          this.w[s] += ((rnd() * 2 - 1) - this.w[s]) * kw; this.fl[s] += ((rnd() * 2 - 1) - this.fl[s]) * kf; const f = (s ? 640 : 735) * (0.80 + 0.30 * Math.min(1, this.v / 45) + 0.16 * this.k) * (1 + this.w[s] * 2.2);
          this.p[s] += f / sr; if (this.p[s] >= 1) this.p[s] -= 1; const p = this.p[s]; // slow stick, quick slip
          const saw = p < 0.82 ? p / 0.82 * 2 - 1 : 1 - (p - 0.82) / 0.18 * 2; const am = Math.max(0, 0.62 + this.fl[s] * 5.5); let y = 0; const x = saw * am * 0.55 + (rnd() * 2 - 1) * 0.42;
          for (let q = 0; q < 3; q++) { const z = this.r[s * 3 + q], kk = 2 * Math.sin(Math.PI * F[q] * (s ? 0.93 : 1) * (0.92 + 0.16 * Math.min(1, this.v / 50)) / sr); z[0] += kk * z[1]; const h = x - z[0] - Q[q] * z[1]; z[1] += kk * h; y += z[1] * Q[q] * G[q]; }
          o[s] = y;
        }
        const dry = 1 - this.wet, sq = Math.pow(this.a, 1.5) * dry * 1.05, sc = this.a * (0.55 + 0.5 * this.wet) * 0.42; const nn = this.n * sc; L[i] = Math.tanh((o[0] + o[1] * 0.5) * sq + nn); R[i] = Math.tanh((o[1] + o[0] * 0.5) * sq + nn * 0.8 + w0 * sc * 0.04);
      }
    }
  };
}

// Impulse response of the car seen from outside: tail pipe, cavity modes of the silencer, reflection from the road under the car.
export function bodyIR(sr, cfg, k) {
  const n = Math.floor(sr * 0.11), d = new Float32Array(n); let s = 7 + k * 131 + cfg.cyl * 17; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1; const m = cfg.modes;
  for (let i = 0; i < n; i++) { const t = i / sr; for (const [f, a, tau] of m) d[i] += Math.sin(Math.PI * 2 * f * (1 + k * 0.013) * t) * a * Math.exp(-t / tau) * 1.5 / (tau * sr); }
  let lp = 0; for (let i = 0; i < n; i++) { const t = i / sr; lp += (rnd() - lp) * (0.10 + 0.5 * Math.exp(-t * 90)); d[i] += lp * 0.085 * Math.exp(-t / 0.016); }
  d[0] += 0.9; const g = Math.floor(sr * (0.0016 + k * 0.0003)), g2 = Math.floor(sr * (0.0041 + k * 0.0007)); for (let j = 0; j < 14; j++) { d[g + j] += 0.36 * Math.exp(-j / 4) / 3.2; d[g2 + j] -= 0.22 * Math.exp(-j / 5) / 4; }
  return d;
}
