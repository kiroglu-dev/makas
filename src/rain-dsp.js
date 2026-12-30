// Rain, one drop at a time. Three distances are mixed: single drops close by (each with its own splash, bubble or
// panel ring), the crackle of thousands of drops on the road around the car, and the far wash that swells with the wind.
// Written as one self-contained function because its source text is sent to the audio worklet.
export function makeRain(sr) {
  const TAU = Math.PI * 2, R = Math.random, CK = Math.exp(-1 / sr / 0.0011);
  const bp = (f, q) => { const w = TAU * f / sr, a = Math.sin(w) / (2 * q), n = 1 / (1 + a); return { b: a * n, a1: -2 * Math.cos(w) * n, a2: (1 - a) * n, x1: 0, x2: 0, y1: 0, y2: 0 }; };
  const run = (s, x) => { const y = s.b * (x - s.x2) - s.a1 * s.y1 - s.a2 * s.y2; s.x2 = s.x1; s.x1 = x; s.y2 = s.y1; s.y1 = y; return y; };
  const lp = (f) => 1 - Math.exp(-TAU * f / sr);
  return class {
    constructor() {
      this.p = { a: 0, i: 0, v: 0 }; this.c = { a: 0, i: 0, v: 0 }; this.v = []; for (let k = 0; k < 40; k++) this.v.push({ on: 0 }); this.n = 0;
      this.mid = [0, 1].map(() => [bp(780, 0.7), bp(2300, 0.8), bp(5600, 0.9)]); this.sheet = [0, 1].map((k) => [bp(148 + k * 9, 7), bp(262 - k * 7, 6), bp(415 + k * 12, 6), bp(690, 4)]); // car roof
      this.pk = [[0, 0, 0], [0, 0, 0]]; this.far = [0, 0]; this.hp = [0, 0]; this.cab = [0, 0]; this.g = 0; this.gT = 0; this.gN = 0; this.drip = 0; this.wet = 0;
    }
    set(m) { Object.assign(this.p, m); }
    // kind 0: splash on wet asphalt, 1: bubble in a puddle, 2: hit on glass or roof
    drop(kind, amp, pan) {
      if (this.n >= this.v.length) return; const s = this.v[this.n++], big = R() ** 2; s.k = kind; s.t = 0; s.ph = 0; s.lz = 0; s.l = Math.sqrt(0.5 - 0.5 * pan); s.r = Math.sqrt(0.5 + 0.5 * pan);
      if (kind === 0) { s.f = 1300 + R() * 3600; s.d = 0.0016 + big * 0.005; s.a = amp * 1.1; s.lpk = lp(s.f); s.w = 0; s.up = 0; }
      else if (kind === 1) { s.f = 1100 + R() ** 1.5 * 5200; s.d = 0.004 + R() * 0.016; s.a = amp * 0.55; s.w = 0.006 + R() * 0.02; s.up = 0.10 + R() * 0.35; } // the note climbs as the bubble closes
      else { s.f = 260 + R() * 820 + (R() < 0.35 ? 1300 : 0); s.d = 0.006 + big * 0.022; s.a = amp; s.w = 0; s.up = -0.05; s.lpk = lp(2600 + R() * 3500); }
      s.e = s.ck = 1; s.m = Math.exp(-1 / sr / s.d);
    }
    render(L, Q, n) {
      const c = this.c, p = this.p, kS = 1 - Math.exp(-n / sr / 0.09); c.a += (p.a - c.a) * kS; c.i += (p.i - c.i) * kS; c.v += (p.v - c.v) * kS; if (c.a < 0.002 && this.wet < 0.002) { L.fill(0); Q.fill(0); return; } this.wet = c.a;
      this.gN -= n / sr; if (this.gN <= 0) { this.gN = 0.8 + R() * 3.4; this.gT = R() * 2 - 1; } this.g += (this.gT - this.g) * (1 - Math.exp(-n / sr / 1.1)); // wind gusts
      const A = c.a, ins = c.i, out = 1 - ins, I = A * (1 + 0.38 * this.g), run_ = Math.min(1.8, c.v / 32), near = (55 + 70 * out) * I / sr, hit = (26 + 60 * ins) * (0.6 + run_) * I / sr, dens = (900 + 2100 * I) / sr;
      const kf = lp(4200 + 900 * this.g), kh = lp(420), kc = lp(2300);
      for (let i = 0; i < n; i++) {
        if (R() < near) { const z = R(); this.drop(R() < 0.36 ? 1 : 0, (0.05 + 0.5 * z ** 5) * (0.35 + 0.65 * out), R() * 1.8 - 0.9); }
        if (R() < hit) { const z = R(); this.drop(2, (0.05 + 0.62 * z ** 4) * (0.30 + 0.9 * ins), R() * 1.5 - 0.75); }
        let l = 0, r = 0, pl = 0, pr = 0;
        for (let q = this.n - 1; q >= 0; q--) { const s = this.v[q], t = s.t / sr, e = s.e; s.e *= s.m; if (e < 0.012) { this.n--; this.v[q] = this.v[this.n]; this.v[this.n] = s; continue; } let x;
          if (s.k === 1) { const at = Math.min(1, t / 0.0006); s.ph += TAU * s.f * (1 + s.up * Math.min(1, t / s.d * 0.4)) / sr; x = Math.sin(s.ph) * e * at * s.a; if (t < 0.0012) x += (R() * 2 - 1) * s.a * 0.35; }
          else if (s.k === 0) { s.lz += ((R() * 2 - 1) - s.lz) * s.lpk; x = s.lz * e * s.a; }
          else { s.ph += TAU * s.f * (1 + s.up * t / s.d) / sr; s.lz += ((R() * 2 - 1) - s.lz) * s.lpk; const ck = s.ck; s.ck *= CK; x = (Math.sin(s.ph) * 0.42 * e + s.lz * ck * 1.0) * s.a; pl += x * s.l; pr += x * s.r; }
          s.t++; l += x * s.l; r += x * s.r; }
        // crackle around the car: random impulses with a long tail of loud ones, coloured by the road surface
        for (let k = 0; k < 2; k++) { let q = 0; if (R() < dens) { const z = R(); q = (R() < 0.5 ? -1 : 1) * (0.25 + 2.6 * z ** 7); } const m = this.mid[k], y = (run(m[0], q) * 0.55 + run(m[1], q) * 1.0 + run(m[2], q) * 0.42) * 1.6;
          const wn = R() * 2 - 1, pk = this.pk[k]; pk[0] = 0.99765 * pk[0] + wn * 0.099; pk[1] = 0.963 * pk[1] + wn * 0.2965; pk[2] = 0.57 * pk[2] + wn * 1.0527; const pink = (pk[0] + pk[1] + pk[2] + wn * 0.1848) * 0.11; this.far[k] += (pink - this.far[k]) * kf; this.hp[k] += (this.far[k] - this.hp[k]) * kh; const wash = (this.far[k] - this.hp[k]) * (0.62 + 0.3 * this.g);
          // inside: the roof panel rings under the hits and the glass keeps the hiss out
          const sh = this.sheet[k], hitq = (k ? pr : pl) + q * 0.10, roof = ins > 0.02 ? (run(sh[0], hitq) * 2.0 + run(sh[1], hitq) * 1.7 + run(sh[2], hitq) * 1.2 + run(sh[3], hitq) * 0.7) * ins : 0; const o = y * I * 0.62 + wash * I * 1.15; this.cab[k] += (o - this.cab[k]) * kc; const bg = o * out + this.cab[k] * ins * 0.5; if (k) r += bg + roof; else l += bg + roof; }
        L[i] = l * 0.5; Q[i] = r * 0.5;
      }
    }
  };
}
