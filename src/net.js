// The line to the room server (launcher/Oda.cs): joining, the shared clock, coming back after a break, and the small binary
// pictures of cars and traffic. Nothing in here knows about graphics, so that it can be tested on its own.
export const PROTO = 1, STATE = 72, CAR = 20, HEAD = 24;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), PI2 = Math.PI * 2, turn = (a) => a - PI2 * Math.round(a / PI2);

export class Net {
  // on: room(state), event(m), chat(m), state(view), cars(view), hit(view), end(reason), line(ok)
  constructor(on) { this.on = on; this.ws = null; this.room = null; this.id = 0; this.key = ''; this.off = 0; this.marks = []; this.rtt = 0; this.lost = 0; this.sent = 0; }
  get live() { return !!this.room && this.ws?.readyState === 1; }
  get me() { return this.room?.oyuncular.find((p) => p.id === this.id) ?? null; }
  get boss() { return !!this.room && this.room.yonetici === this.id; }
  now() { return performance.now() + this.off; } // milliseconds on the clock of the server

  // hello: {t: 'kur' | 'katil', ...}. Settles with the first state of the room, or throws the reason
  open(ip, port, hello) {
    this.close(); this.addr = [ip, port]; this.hello = hello; return this.dial(hello, 6000);
  }
  dial(hello, limit) {
    return new Promise((ok, no) => {
      let ws, done = false; const fail = (k, v) => { if (done) return; done = true; clearTimeout(t); if (this.ws === ws) this.ws = null; try { ws?.close(); } catch { /* never opened */ } no(Object.assign(new Error(k), { k, v })); }, t = setTimeout(() => fail('ulasilmadi'), limit);
      try { ws = new WebSocket(`ws://${this.addr[0]}:${this.addr[1]}/makas`); } catch { return fail('ulasilmadi'); }
      this.ws = ws; ws.binaryType = 'arraybuffer'; ws.onopen = () => ws.send(JSON.stringify({ proto: PROTO, ...hello })); ws.onerror = () => fail('ulasilmadi');
      ws.onclose = () => { if (!done) return fail('ulasilmadi'); if (this.ws === ws) this.broke(); };
      ws.onmessage = (e) => {
        if (this.ws !== ws) return; if (typeof e.data !== 'string') return this.binary(e.data); const m = JSON.parse(e.data);
        if (m.t === 'hata') { if (!done) return fail(m.k, m.surum); this.drop(m.k); return; }
        if (m.t === 'hos') { this.id = m.id; this.key = m.anahtar; this.marks = []; this.off = m.simdi - performance.now(); this.sync(); return; }
        if (m.t === 'z') return this.mark(m); if (m.t === 'oda') { this.room = m; if (!done) { done = true; clearTimeout(t); ok(m); } this.on.room(m); return; } if (m.t === 'olay') return this.on.event(m); if (m.t === 'yaz') return this.on.chat(m);
      };
    });
  }
  say(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  // a picture of the moment is not worth queueing: if the line is full, the next one goes instead
  bin(b) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 65536) this.ws.send(b); }
  leave(all = false) { this.say({ t: 'ayril', kapat: all }); this.close(); }
  close() { clearInterval(this.tick); clearTimeout(this.again); this.lost = 0; const w = this.ws; this.ws = null; this.room = null; if (w) { w.onclose = w.onmessage = null; setTimeout(() => w.close(), 60); } }
  drop(k) { this.close(); this.on.end(k); }

  // ---- coming back ----------------------------------------------------------------------------------------------------
  broke() { clearInterval(this.tick); this.ws = null; if (!this.room) return; this.lost = performance.now(); this.on.line(false); this.retry(); }
  retry() {
    clearTimeout(this.again); this.again = setTimeout(async () => {
      if (!this.room) return; const { ad, kim, araba, renk, yazilim, surum, sifre } = this.hello; try { await this.dial({ t: 'katil', ad, kim, araba, renk, yazilim, surum, sifre, kod: this.room.kod, anahtar: this.key }, 3000); this.lost = 0; this.on.line(true); }
      catch (e) { if (!this.room) return; if (e.k !== 'ulasilmadi') return this.drop(e.k === 'yok' ? 'kapandi' : e.k); if (performance.now() - this.lost > 28000) return this.drop('koptu'); this.retry(); }
    }, 900);
  }

  // ---- the shared clock: the answer that travelled the shortest time tells it best -----------------------------------------
  sync() { clearInterval(this.tick); let n = 0; const ask = () => this.say({ t: 'z', c: performance.now() }); ask(); this.tick = setInterval(() => { n++; if (n < 10 || n % 8 === 0) ask(); }, 150); }
  mark(m) {
    const t = performance.now(), rtt = t - m.c; this.marks.push({ rtt, off: m.s + 0.5 - (m.c + t) / 2 }); if (this.marks.length > 16) this.marks.shift(); const b = this.marks.reduce((a, q) => (q.rtt < a.rtt ? q : a)); this.rtt += (rtt - this.rtt) * (this.rtt ? 0.2 : 1);
    const d = b.off - this.off; this.off += this.marks.length < 6 || Math.abs(d) > 80 ? d : clamp(d, -2, 2);
  }
  binary(b) { const v = new DataView(b), k = v.getUint8(0); if (k === 1 && b.byteLength === STATE) this.on.state(v); else if (k === 2 && b.byteLength >= HEAD) this.on.cars(v); else if (k === 3 && b.byteLength === HEAD + CAR) this.on.hit(v); }

  // ---- the launcher ---------------------------------------------------------------------------------------------------
  static async ask(k) {
    try { const r = await fetch('/api/oda-' + k, { method: 'POST' }); if (r.ok && r.headers.get('content-type')?.includes('json')) return await r.json(); } catch { /* opened without the exe */ }
    return import.meta.env?.DEV ? { ac: { ok: true, port: 5230, ip: ['127.0.0.1'] }, ara: { odalar: [] }, duvar: { duvar: 'izinli' } }[k] ?? {} : null;
  }
}

// ---- cars of the players ---------------------------------------------------------------------------------------------------
const i16 = (v, k) => clamp(Math.round(v * k), -32767, 32767), u8 = (v) => clamp(Math.round(v * 255), 0, 255);
export const F1 = { brake: 1, head: 2, horn: 4, far: 8, down: 16, side: 32, ghost: 64, pause: 128 }, F2 = { done: 1, rev: 2, crash: 4, lim: 8, shift: 16, flash: 32 };
// p: physics, x: {t, as, ad, f1, f2, score, hp, trip}
export function packState(p, x) {
  const b = new ArrayBuffer(STATE), v = new DataView(b); v.setUint8(0, 1); v.setUint8(2, x.f1); v.setUint8(3, p.gear); v.setUint32(4, Math.max(0, Math.round(x.t)) >>> 0); v.setFloat64(8, p.s); v.setFloat32(16, p.d); v.setFloat32(20, turn(p.psi)); v.setFloat32(24, p.vx); v.setFloat32(28, p.vy); v.setFloat32(32, p.r); v.setInt16(36, i16(x.as, 100)); v.setInt16(38, i16(x.ad, 100)); v.setFloat32(40, p.pitch); v.setFloat32(44, p.roll);
  v.setUint16(48, clamp(Math.round(p.rpm), 0, 65535)); v.setUint8(50, u8(p.load)); v.setUint8(51, u8(p.thr)); v.setInt16(52, i16(p.delta, 1e4)); v.setInt16(54, i16(p.lean ?? 0, 1e4)); v.setInt16(56, i16(p.th ?? 0, 1e4)); v.setUint8(58, u8(p.skid)); v.setUint8(59, u8(p.boost)); v.setFloat32(60, x.score); v.setUint8(64, clamp(Math.round(x.hp), 0, 100)); v.setUint8(65, x.f2); v.setInt16(66, i16(p.wr, 20)); v.setFloat32(68, x.trip); return b;
}
export function readState(v) {
  const o = { id: v.getUint8(1), f1: v.getUint8(2), gear: v.getUint8(3), t: v.getUint32(4), s: v.getFloat64(8), d: v.getFloat32(16), psi: v.getFloat32(20), vx: v.getFloat32(24), vy: v.getFloat32(28), r: v.getFloat32(32), as: v.getInt16(36) / 100, ad: v.getInt16(38) / 100, pitch: v.getFloat32(40), roll: v.getFloat32(44), rpm: v.getUint16(48), load: v.getUint8(50) / 255, thr: v.getUint8(51) / 255, delta: v.getInt16(52) / 1e4, lean: v.getInt16(54) / 1e4, th: v.getInt16(56) / 1e4, skid: v.getUint8(58) / 255, boost: v.getUint8(59) / 255, score: v.getFloat32(60), hp: v.getUint8(64), f2: v.getUint8(65), wr: v.getInt16(66) / 20, trip: v.getFloat32(68) };
  for (const k in o) if (!Number.isFinite(o[k])) return null; return Math.abs(o.s) < 1e6 && Math.abs(o.d) < 500 && Math.abs(o.vx) < 250 && Math.abs(o.vy) < 250 ? o : null;
}
// where a car is `age` seconds after its picture was taken. curve: bend of the road at its place
export function ahead(o, age, curve, out) {
  const a = clamp(age, -0.12, 0.7), k = Math.min(a, 0.3), c = Math.cos(o.psi), s = Math.sin(o.psi), vs = o.vx * c - o.vy * s, vd = o.vx * s + o.vy * c, q = 1 / Math.max(0.3, 1 - curve * o.d);
  out.s = o.s + (vs * a + 0.5 * o.as * k * k) * q; out.d = o.d + vd * k + 0.5 * o.ad * k * k; out.psi = o.psi + clamp((o.r - curve * vs * q) * k, -0.8, 0.8); out.vs = vs + o.as * k; out.vd = vd + o.ad * k; return out;
}

// ---- traffic. One player drives it for everybody; the list goes out whole, a car that is missing is gone -------------------------
export function packCars(t, epoch, list, types, kind = 2) {
  const base = list.length ? list[0].s : 0, b = new ArrayBuffer(HEAD + list.length * CAR), v = new DataView(b); v.setUint8(0, kind); v.setUint16(2, list.length); v.setUint32(4, Math.max(0, Math.round(t)) >>> 0); v.setFloat64(8, base); v.setUint32(16, epoch); let i = HEAD;
  for (const c of list) {
    const ind = c.ind < 0 ? 1 : c.ind > 0 ? 2 : 0; v.setUint16(i, c.n); v.setUint8(i + 2, types.indexOf(c.k) | (c.opp ? 32 : 0) | (c.hit ? 64 : 0)); v.setUint8(i + 3, (c.brake ? 1 : 0) | ind << 1 | (c.free > 0 ? 8 : 0) | c.tgt << 4); v.setFloat32(i + 4, c.s - base); v.setInt16(i + 8, i16(c.d, 1000)); v.setInt16(i + 10, i16(turn(c.psi), 1e4)); v.setInt16(i + 12, i16(c.v, 100)); v.setInt16(i + 14, i16(c.vd || 0, 1000)); v.setInt16(i + 16, i16(c.w || 0, 1000)); v.setUint8(i + 18, c.ci); v.setInt8(i + 19, clamp(Math.round((c.free > 0 ? c.free * 10 : c.a * 10)), -127, 127)); i += CAR;
  } return b;
}
export function readCars(v, types) {
  const n = v.getUint16(2), base = v.getFloat64(8), out = { t: v.getUint32(4), epoch: v.getUint32(16), from: v.getUint8(1), list: [] }; if (v.byteLength !== HEAD + n * CAR || !Number.isFinite(base)) return null;
  for (let j = 0, i = HEAD; j < n; j++, i += CAR) { const a = v.getUint8(i + 2), f = v.getUint8(i + 3), x = v.getInt8(i + 19) / 10, ds = v.getFloat32(i + 4), k = types[a & 31]; if (!k || !Number.isFinite(ds)) return null; out.list.push({ n: v.getUint16(i), k, opp: !!(a & 32), hit: a & 64 ? 1 : 0, brake: f & 1, ind: [0, -1, 1, 0][f >> 1 & 3], free: f & 8 ? Math.max(0.1, x) : 0, tgt: f >> 4 & 3, s: base + ds, d: v.getInt16(i + 8) / 1000, psi: v.getInt16(i + 10) / 1e4, v: v.getInt16(i + 12) / 100, vd: v.getInt16(i + 14) / 1000, w: v.getInt16(i + 16) / 1000, ci: v.getUint8(i + 18), a: f & 8 ? 0 : x }); } return out;
}
