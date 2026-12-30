// Mixer for everything you hear. Engine and tyres run sample by sample in an AudioWorklet (see engine-dsp.js);
// this file adds the car body, wind, road, rain, traffic, horns, crashes and the tunnel.
import { makeEngine, makeTyres, bodyIR } from './engine-dsp.js';
import { makeRain } from './rain-dsp.js';

const WORKLET = () => `
const Engine=(${makeEngine.toString()})(sampleRate), Tyres=(${makeTyres.toString()})(sampleRate), Rain=(${makeRain.toString()})(sampleRate);
class EngineNode extends AudioWorkletProcessor{ constructor(o){ super(); this.e=new Engine(o.processorOptions); this.port.onmessage=(m)=>this.e.set(m.data); }
  process(_,out){ const o=out[0]; this.e.render(o[0],o[1],o[0].length); const v=this.e.events; if(v.length){ this.port.postMessage(v.slice()); v.length=0; } return true; } }
class TyreNode extends AudioWorkletProcessor{ constructor(){ super(); this.e=new Tyres(); this.port.onmessage=(m)=>this.e.set(m.data); } process(_,out){ const o=out[0]; this.e.render(o[0],o[1],o[0].length); return true; } }
class RainNode extends AudioWorkletProcessor{ constructor(){ super(); this.e=new Rain(); this.port.onmessage=(m)=>this.e.set(m.data); } process(_,out){ const o=out[0]; this.e.render(o[0],o[1],o[0].length); return true; } }
registerProcessor('engine',EngineNode); registerProcessor('tyres',TyreNode); registerProcessor('rain',RainNode);`;

// engines of the other traffic, rendered once into loops
const TRAFFIC = {
  petrol: { rpm: 2600, load: 0.5, cfg: { cyl: 4, banks: 1, red: 6500, order: [0, 0, 0, 0], len: 3.2, uneq: 0.3, low: 0.7, tone: 0.45, bite: 0.5, rasp: 0.4, turbo: 0, pops: 0, intake: 0.05, ires: 190, mech: 0.12, gain: 1.6 } },
  diesel: { rpm: 2000, load: 0.55, cfg: { cyl: 4, banks: 1, red: 4500, order: [0, 0, 0, 0], len: 3.4, uneq: 0.6, low: 0.9, tone: 0.4, bite: 0.6, rasp: 0.6, turbo: 0, pops: 0, intake: 0.04, ires: 150, mech: 0.6, gain: 1.6 } },
  truck: { rpm: 1350, load: 0.85, cfg: { cyl: 6, banks: 1, red: 2300, order: [0, 0, 0, 0, 0, 0], len: 4.6, uneq: 0.8, low: 1.3, tone: 0.42, bite: 0.7, rasp: 0.9, turbo: 0, pops: 0, intake: 0.08, ires: 110, mech: 0.7, gain: 1.7 } },
};
const BIG = new Set(['truck', 'kamaz', 'bus']);

export class Sound {
  constructor() { this.ready = false; this.vol = +(localStorage.getItem('makas.vol') ?? 0.8); this.onPop = null; this.gust = 0; this.joint = 0; }
  start() { if (this.ctx) { this.ctx.resume(); return this.boot; } return (this.boot = this.init()); }
  async init() {
    const c = (this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' })), sr = c.sampleRate; c.resume();
    this.master = this.gain(this.vol); const comp = c.createDynamicsCompressor(); comp.threshold.value = -9; comp.knee.value = 10; comp.ratio.value = 2.5; comp.attack.value = 0.006; comp.release.value = 0.22; const lim = c.createDynamicsCompressor(); lim.threshold.value = -2.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    this.bus = this.gain(1); this.bus.connect(comp).connect(this.master).connect(lim).connect(c.destination);
    const url = URL.createObjectURL(new Blob([WORKLET()], { type: 'text/javascript' })); await c.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    const seed = this.cfg ?? { ...TRAFFIC.petrol.cfg, modes: [] };
    // engine -> body response -> listener (outside or in the cabin)
    this.eng = new AudioWorkletNode(c, 'engine', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: seed }); this.eng.port.onmessage = (m) => { if (this.onPop) for (const a of m.data) this.onPop(a); };
    this.body = c.createConvolver(); this.body.normalize = false; this.cab = this.bq('lowpass', 16000, 0, 0.5); this.boom = this.bq('peaking', 95, 0, 1.1); this.engG = this.gain(0); this.eng.connect(this.body).connect(this.cab).connect(this.boom).connect(this.engG).connect(this.bus);
    this.tyr = new AudioWorkletNode(c, 'tyres', { numberOfInputs: 0, outputChannelCount: [2] }); this.tyrG = this.gain(0.8); this.tyr.connect(this.tyrG).connect(this.bus);
    this.rainN = new AudioWorkletNode(c, 'rain', { numberOfInputs: 0, outputChannelCount: [2] }); this.rainG = this.gain(1); this.rainN.connect(this.rainG).connect(this.bus);
    // tunnel: dense, dark, with the first slaps off both walls
    const ir = c.createBuffer(2, sr * 2.8, sr); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, q = 0.62 * Math.exp(-t * 1.9) + 0.05; lp += (Math.random() * 2 - 1 - lp) * q; d[i] = lp * Math.exp(-t * 2.3) * Math.min(1, t / 0.02) * 0.8; } for (let e = 1; e < 10; e++) { const i = Math.floor(sr * (0.021 * e + k * 0.0037 * (e % 3))); for (let j = 0; j < 9; j++) d[i + j] += (e % 2 ? 0.5 : -0.42) * Math.exp(-e * 0.33) / 3; } }
    this.conv = c.createConvolver(); this.conv.buffer = ir; this.send = this.gain(0); this.bus.connect(this.send).connect(this.conv).connect(this.master);
    // open road: the guard rail and the ground throw a faint copy of every bang back
    const dl = c.createDelay(0.3), dg = this.gain(0.16), df = this.bq('lowpass', 1500); dl.delayTime.value = 0.085; this.engG.connect(dl).connect(df).connect(dg).connect(this.bus); this.slap = dg.gain;
    // noise material
    const mk = (f) => { const b = c.createBuffer(2, sr * 4, sr), F = 4000; for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); f(d); for (let i = 0; i < F; i++) { const u = i / F; d[i] = d[i] * Math.sqrt(u) + d[d.length - F + i] * Math.sqrt(1 - u); } } b.F = F; return b; };
    const white = (this.nb = mk((d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; })), brown = (this.bn = mk((d) => { let b = 0; for (let i = 0; i < d.length; i++) { b = (b + (Math.random() * 2 - 1) * 0.02) / 1.0016; d[i] = b * 3; } }));
    const bed = (buf, ...fs) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.loopEnd = 4 - buf.F / sr; const g = this.gain(0); let n = s; for (const f of fs) n = n.connect(f); n.connect(g).connect(this.bus); s.start(0, Math.random() * 3); return { g: g.gain, f: fs }; };
    this.wind = bed(white, this.bq('bandpass', 420, 0, 0.45), this.bq('lowpass', 1500, 0, 0.3)); this.whis = bed(white, this.bq('bandpass', 2300, 0, 1.4)); this.rumb = bed(brown, this.bq('lowpass', 180, 0, 0.7)); this.roar = bed(white, this.bq('bandpass', 850, 0, 0.9)); this.spray = bed(white, this.bq('highpass', 1900, 0, 0.4), this.bq('lowpass', 7500, 0, 0.3)); this.under = bed(brown, this.bq('bandpass', 420, 0, 0.8)); this.scr = bed(white, this.bq('bandpass', 1900, 0, 2.2), this.bq('peaking', 3400, 13, 6), this.bq('peaking', 5200, 9, 7)); this.scrL = bed(brown, this.bq('bandpass', 310, 0, 1));
    // rumble strip outside the edge line
    { const o = (this.strip = c.createOscillator()); o.type = 'sawtooth'; o.frequency.value = 60; const f = this.bq('lowpass', 420, 0, 1.2); this.stripG = this.gain(0); o.connect(f).connect(this.stripG).connect(this.bus); o.start(); }
    // traffic
    const loops = {}; const E = makeEngine(sr); for (const k in TRAFFIC) { const q = TRAFFIC[k], n = Math.floor(sr * 1.7), F = 3000, e = new E({ ...q.cfg, modes: [] }), L = new Float32Array(n + F), R = new Float32Array(n + F); e.rpm = q.rpm; e.load = q.load; e.on = 1; e.set({ r: q.rpm, l: q.load, b: 0 }); for (let i = 0; i + 256 <= n + F; i += 256) e.render(L.subarray(i, i + 256), R.subarray(i, i + 256), 256); let m = 0; for (const x of L) m += x * x; const g = 0.16 / Math.sqrt(m / L.length); const b = c.createBuffer(1, n, sr), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = L[i] * g; for (let i = 0; i < F; i++) { const u = i / F; d[i] = (L[i] * Math.sqrt(u) + L[n + i] * Math.sqrt(1 - u)) * g; } loops[k] = b; }
    this.loops = loops; this.voices = Array.from({ length: 5 }, () => { const g = this.gain(0), p = c.createStereoPanner(), far = this.bq('lowpass', 9000, 0, 0.4), n = c.createBufferSource(), nf = this.bq('bandpass', 950, 0, 0.55), ng = this.gain(0.4), eg = this.gain(1); n.buffer = white; n.loop = true; n.connect(nf).connect(ng).connect(far); eg.connect(far); far.connect(g).connect(p).connect(this.bus); n.start(0, Math.random() * 3); return { g: g.gain, p: p.pan, far: far.frequency, nf: nf.frequency, ng: ng.gain, eg, src: null, kind: '', car: null }; });
    // our own horn: two discs, a fourth apart, overdriven
    this.hornG = this.gain(0); this.hornNet([412, 508], this.hornG); this.hornG.connect(this.bus);
    this.ready = true; if (this.cfg) this.setCar(this.cfg); this.mute(!!this.muted);
  }
  gain(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  bq(type, f, g = 0, q = 0.7) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = g; b.Q.value = q; return b; }
  set(p, v, t = 0.04) { p.setTargetAtTime(v, this.ctx.currentTime, t); }
  hornNet(fs, out, stop) {
    const c = this.ctx, ws = c.createWaveShaper(), cv = new Float32Array(513); for (let i = 0; i < 513; i++) { const x = i / 256 - 1; cv[i] = Math.tanh(x * 3.2 + 0.35) - 0.34; } ws.curve = cv; const hp = this.bq('highpass', 330), r1 = this.bq('peaking', 1450, 8, 1.6), r2 = this.bq('peaking', 2700, 10, 2), lp = this.bq('lowpass', 4600, 0, 0.6), os = [];
    for (const f of fs) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = this.gain(0.34); o.connect(g).connect(ws); o.start(); if (stop) o.stop(stop); os.push(o); } ws.connect(hp).connect(r1).connect(r2).connect(lp).connect(out); return os;
  }
  setCar(cfg) { this.cfg = cfg; if (!this.ready) return; const sr = this.ctx.sampleRate, b = this.ctx.createBuffer(2, Math.floor(sr * 0.11), sr); for (let k = 0; k < 2; k++) b.copyToChannel(bodyIR(sr, cfg, k), k); const n = this.ctx.createConvolver(); n.normalize = false; n.buffer = b; this.eng.disconnect(); this.body.disconnect(); this.body = n; this.eng.connect(n).connect(this.cab); this.eng.port.postMessage({ cfg }); }
  volume(v) { this.vol = v; localStorage.setItem('makas.vol', v); if (this.master) this.set(this.master.gain, v); }
  mute(on) { this.muted = on; if (this.ready) { this.set(this.bus.gain, on ? 0 : 1, 0.08); if (on) this.eng.port.postMessage({ on: 0 }); } }
  // st: {rpm, load, lim, boost, v, skid, kap, tunnel(0..1), wet, inside, scrape, alive, shift, down, zone, s, d, wb}
  update(st, cars, pl) {
    if (!this.ready) return; const v = st.v, k = Math.min(1.15, v / 80), ins = st.inside, out = ins ? 0.4 : 1, S = (p, x, t) => this.set(p, x, t); this.eng.port.postMessage({ r: st.rpm, l: st.load, b: st.boost, c: st.shift ? 1 : 0, lim: st.lim ? 1 : 0, down: st.down ? 1 : 0, on: st.alive ? 1 : 0 });
    S(this.cab.frequency, ins ? 1500 : 16000, 0.08); S(this.boom.gain, ins ? 7 : 1.5, 0.08); S(this.engG.gain, ins ? 1.15 : 1.08); S(this.slap, st.tunnel > 0.3 || ins ? 0 : 0.16, 0.1); S(this.send.gain, 0.55 * st.tunnel * (ins ? 0.5 : 1), 0.15);
    // gusts: slow random walk, stronger with speed
    this.gust += (Math.random() - 0.5) * 0.16 - this.gust * 0.05; const gu = 1 + this.gust * 0.55; S(this.wind.g, 0.30 * k * k * out * gu, 0.09); S(this.wind.f[0].frequency, (260 + 520 * k) * (1 + this.gust * 0.2), 0.1); S(this.whis.g, 0.035 * k ** 3 * (ins ? 0.6 : 1) * gu, 0.1); S(this.whis.f[0].frequency, 1700 + 900 * k + this.gust * 300, 0.1);
    const con = st.zone === 'bridge' || st.zone === 'city' || st.zone === 'tunnel'; S(this.rumb.g, 0.38 * Math.min(1, v / 38) * (ins ? 1.3 : 0.8)); S(this.rumb.f[0].frequency, 80 + 170 * k); S(this.roar.g, (con ? 0.085 : 0.055) * Math.min(1, v / 40) * out * (1 - 0.4 * st.wet)); S(this.roar.f[0].frequency, (con ? 780 : 620) + 420 * k); S(this.spray.g, st.wet * (1 - st.tunnel * 0.8) * 0.17 * Math.min(1, v / 45) * out); // rain: silent under the tunnel roof; the tyres throw water into the arches, heard as a low rush under the hiss
    const wetR = st.wet > 0.6 ? 1 - st.tunnel : 0; this.rainN.port.postMessage({ a: wetR, i: ins ? 1 : 0, v }); S(this.rainG.gain, ins ? 1.15 : 0.62, 0.1); S(this.under.g, wetR * Math.min(1, v / 40) * (ins ? 0.55 : 0.3) * (1 + this.gust * 0.3), 0.1);
    if (wetR > 0.9) { this.thT = (this.thT ?? 14 + Math.random() * 20) - (this.thL ? Math.min(0.1, this.ctx.currentTime - this.thL) : 0); if (this.thT <= 0) { this.thT = 26 + Math.random() * 40; this.thunder(out); } } this.thL = this.ctx.currentTime;
    this.tyr.port.postMessage({ a: Math.min(1, st.skid), v, k: Math.min(1, Math.abs(st.kap || 0) * 3), w: Math.min(0.92, st.wet * (1 - st.tunnel)) }); S(this.tyrG.gain, ins ? 0.42 : 0.72); const sc = st.scrape * (0.75 + Math.random() * 0.5); S(this.scr.g, sc * 0.42, 0.02); S(this.scr.f[0].frequency, 1500 + Math.random() * 1100, 0.04); S(this.scrL.g, sc * 1.5, 0.03);
    // expansion joints of bridge and viaduct: front axle, then rear axle
    if ((st.zone === 'bridge' || st.zone === 'city') && v > 5) { const j = Math.floor(st.s / 30); if (j !== this.joint) { if (this.joint && Math.abs(j - this.joint) < 3) { this.thump(0, v, out); this.thump(st.wb / v, v, out * 0.85); } this.joint = j; } }
    const strip = (st.d > 6.35 && st.d < 8.1) || (st.d < -6.35 && st.d > -7.6) ? 1 : 0; S(this.strip.frequency, Math.max(20, v / 0.42), 0.03); S(this.stripG.gain, strip * Math.min(1, v / 25) * 0.12, 0.03);
    // the five nearest vehicles
    const near = cars.filter((c) => Math.abs(c.s - pl.s) < 90).sort((a, b) => Math.abs(a.s - pl.s) - Math.abs(b.s - pl.s)).slice(0, 5), free = this.voices.filter((V) => !near.includes(V.car));
    for (const c of near) { let V = this.voices.find((q) => q.car === c); if (!V) { V = free.pop(); V.car = c; const kind = BIG.has(c.k) ? 'truck' : (c.snd ??= Math.random() < 0.45 ? 'diesel' : 'petrol'); V.src?.stop(); const b = (V.src = this.ctx.createBufferSource()); b.buffer = this.loops[kind]; b.loop = true; b.connect(V.eg); b.start(0, Math.random()); V.kind = kind; V.g.cancelScheduledValues(this.ctx.currentTime); V.g.setValueAtTime(0, this.ctx.currentTime); }
      const big = V.kind === 'truck', ds = c.s - pl.s, dd = c.d - pl.d, r = Math.hypot(ds, dd, 1.5), vc = c.opp ? -c.v : c.v, rel = (vc - v) * ds / r, dop = Math.max(0.6, Math.min(1.6, 343 / (343 + rel))), rush = Math.min(1, Math.abs(v - vc) / 45); S(V.src.playbackRate, dop * (0.72 + c.v / (big ? 85 : 80)), 0.04); S(V.nf, (520 + c.v * 14 + rush * 500) * dop * (1 + 1.1 * wetR), 0.04); S(V.ng, 0.22 + 0.5 * rush + 0.45 * wetR * Math.min(1, c.v / 28), 0.05); S(V.far, 9000 / (1 + r * 0.09), 0.05); S(V.g, (big ? 1.5 : 0.85) * (0.35 + 0.65 * rush) * Math.min(1, 3.4 / r) * out, 0.03); S(V.p, Math.max(-0.95, Math.min(0.95, dd / Math.max(2.4, r * 0.7))), 0.03); }
    for (const V of free) { V.car = null; S(V.g, 0, 0.08); }
  }
  // ---- the engines of the other players: the two nearest are heard, each with its own sound, distance and Doppler shift ----
  second() {
    const c = this.ctx, e = new AudioWorkletNode(c, 'engine', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { ...TRAFFIC.petrol.cfg, modes: [] } }), far = this.bq('lowpass', 9000, 0, 0.5), g = this.gain(0), p = c.createStereoPanner(), n = c.createBufferSource(), nf = this.bq('bandpass', 1150, 0, 2.4), ng = this.gain(0), hg = this.gain(0); n.buffer = this.nb; n.loop = true; n.connect(nf).connect(ng).connect(far); n.start(0, Math.random() * 3); this.hornNet([392, 494], hg); hg.connect(far); far.connect(g).connect(p).connect(this.bus); return { e, far, g: g.gain, p: p.pan, ng: ng.gain, hg: hg.gain, id: 0, snd: null, body: null };
  }
  wear(V, cfg) { V.snd = cfg; const sr = this.ctx.sampleRate, b = this.ctx.createBuffer(2, Math.floor(sr * 0.11), sr); for (let k = 0; k < 2; k++) b.copyToChannel(bodyIR(sr, cfg, k), k); const n = this.ctx.createConvolver(); n.normalize = false; n.buffer = b; V.e.disconnect(); V.body?.disconnect(); V.body = n; V.e.connect(n).connect(V.far); V.e.port.postMessage({ cfg }); }
  // l: what Rival.voice() says, pl: {s, d, v} of the listener
  rivals(l, pl, ins) {
    if (!this.ready) return; const S = (p, x, t) => this.set(p, x, t), R = (this.rv ??= []), r = (c) => Math.hypot(c.s - pl.s, c.d - pl.d, 1.5), near = l.filter((c) => c.on && c.snd && r(c) < 170).sort((a, b) => r(a) - r(b)).slice(0, 2), free = R.filter((V) => !near.some((c) => c.id === V.id));
    for (const c of near) {
      let V = R.find((q) => q.id === c.id); if (!V) { V = free.pop(); if (!V) { if (R.length >= 2) continue; R.push((V = this.second())); } V.id = c.id; } if (V.snd !== c.snd) this.wear(V, c.snd);
      const q = r(c), rel = (c.v - pl.v) * (c.s - pl.s) / q, dop = Math.max(0.6, Math.min(1.6, 343 / (343 + rel))); V.e.port.postMessage({ r: c.rpm * dop, l: c.lim ? 1 : c.load, b: c.boost, c: c.shift ? 1 : 0, lim: c.lim ? 1 : 0, down: 0, on: 1 }); S(V.far.frequency, 12000 / (1 + q * 0.07), 0.05); S(V.g, 1.05 * Math.min(1, 6.5 / (q + 3)) * (ins ? 0.45 : 1), 0.04); S(V.p, Math.max(-0.9, Math.min(0.9, (c.d - pl.d) / Math.max(3, q * 0.8))), 0.04); S(V.ng, Math.min(1, c.skid) * 1.1, 0.04); S(V.hg, c.horn ? 0.5 : 0, 0.012);
    }
    for (const V of free) if (V.id) { V.id = 0; S(V.g, 0, 0.06); S(V.hg, 0, 0.02); V.e.port.postMessage({ on: 0 }); }
  }
  beep(go) { this.shot((c, t) => { this.tone(t, go ? 1175 : 587, 0, 0.2, go ? 0.5 : 0.16, 'triangle'); this.tone(t, go ? 2350 : 1174, 0, 0.05, go ? 0.4 : 0.12); }); }
  horn(on) { if (this.ready && on !== this.hornOn) { this.hornOn = on; this.set(this.hornG.gain, on ? 0.30 : 0, 0.012); } }
  shot(build) { if (!this.ready) return; build(this.ctx, this.ctx.currentTime); }
  // short burst of filtered noise
  burst(t, type, f, q, a, d, { to = 0, pan = 0, at = 0.002, buf = this.nb } = {}) { const c = this.ctx, s = c.createBufferSource(), F = this.bq(type, f, 0, q), g = this.gain(0); s.buffer = buf; if (to) { F.frequency.setValueAtTime(f, t); F.frequency.exponentialRampToValueAtTime(to, t + d); } g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, a), t + at); g.gain.exponentialRampToValueAtTime(0.0004, t + at + d); let n = s.connect(F).connect(g); if (pan) { const p = c.createStereoPanner(); p.pan.value = pan; n = n.connect(p); } n.connect(this.bus); s.start(t, Math.random() * 3, d + at + 0.05); }
  tone(t, f, to, a, d, type = 'sine') { const c = this.ctx, o = c.createOscillator(), g = this.gain(0); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0004, t + d); o.connect(g).connect(this.bus); o.start(t); o.stop(t + d + 0.03); }
  thump(dl, v, a) { this.shot((c, t) => { const p = Math.min(1, v / 45) * a; this.burst(t + dl, 'lowpass', 340, 1, 1.0 * p, 0.05); this.tone(t + dl, 92, 54, 0.34 * p, 0.07); }); }
  whoosh(side, big, gap) { this.shot((c, t) => { const a = 1.25 - Math.min(1, gap * 0.55); this.burst(t, 'bandpass', big ? 700 : 1250, 0.7, (big ? 1.5 : 0.8) * a, big ? 0.45 : 0.28, { to: big ? 150 : 300, pan: side * 0.85, at: 0.06 }); if (big) this.burst(t + 0.02, 'lowpass', 120, 0.7, 2.6 * a, 0.4, { pan: side * 0.4, at: 0.09, buf: this.bn }); }); }
  honk(side) { this.shot((c, t) => { const L = 0.45 + Math.random() * 0.8, f = 350 + Math.random() * 90, g = this.gain(0), p = c.createStereoPanner(); p.pan.value = side * 0.7; for (const o of this.hornNet([f, f * 1.24], g, t + L + 0.2)) { const q = o.frequency.value; o.frequency.setValueAtTime(q * 1.11, t); o.frequency.exponentialRampToValueAtTime(q * 0.88, t + 0.45); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.17, t + 0.02); g.gain.exponentialRampToValueAtTime(0.012, t + L); g.gain.linearRampToValueAtTime(0, t + L + 0.06); g.connect(p).connect(this.bus); }); }
  hit(power) {
    this.shot((c, t) => { const P = Math.min(1, power), R = Math.random; this.tone(t, 105, 34, 1.1 * P, 0.26); this.burst(t, 'lowpass', 190, 0.8, 4.5 * P, 0.2);
      const n = 6 + Math.floor(P * 20); for (let i = 0; i < n; i++) { const u = R() ** 1.7 * (0.08 + 0.26 * P); this.burst(t + u, 'bandpass', 350 + R() * 1900, 1.5 + R() * 3, (2.6 * P * (1 - u * 2)) * (0.3 + R()), 0.018 + R() * 0.05); } // sheet metal folding
      for (const f of [227, 341, 583, 912, 1370, 2210]) this.tone(t + R() * 0.02, f * (0.93 + R() * 0.14), 0, 0.10 * P, 0.07 + R() * 0.2);
      if (P > 0.5) for (let i = 0; i < 40 * P; i++) this.burst(t + 0.04 + R() ** 2 * 1.3, 'bandpass', 3500 + R() * 6500, 16, 1.1 * R() * P, 0.02 + R() * 0.07); }); // glass and bits on the road
  }
  // far away thunder: a few overlapping low rolls
  thunder(a) { this.shot((c, t) => { const n = 4 + (Math.random() * 4 | 0), pan = Math.random() * 1.4 - 0.7; for (let i = 0; i < n; i++) this.burst(t + i * (0.25 + Math.random() * 0.5), 'lowpass', 150 - i * 10, 0.5, (1.5 - i * 0.16) * a * (0.6 + Math.random() * 0.6), 1.4 + Math.random() * 1.8, { to: 55, pan: pan + (Math.random() - 0.5) * 0.4, at: 0.12 + Math.random() * 0.3, buf: this.bn }); }); }
  // cluster sounds: soft chime for a mode change, fast beeps for the collision warning
  chime(up = 1) { this.shot((c, t) => { this.tone(t, 880, 0, 0.055, 0.16); this.tone(t + 0.07, up ? 1320 : 660, 0, 0.055, 0.22); }); }
  alarm() { if (!this.ready || this.ctx.currentTime < (this.alT ?? 0)) return; this.alT = this.ctx.currentTime + 0.17; this.shot((c, t) => this.tone(t, 1960, 0, 0.13, 0.09, 'square')); }
  shutter() { this.shot((c, t) => { for (const d of [0, 0.085]) this.burst(t + d, 'highpass', 3200, 0.7, 0.35, 0.03); }); }
}
