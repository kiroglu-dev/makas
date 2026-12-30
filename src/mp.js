// Playing together, from the room to the finish line. Every game drives its own vehicle; one of them (the server says which)
// drives the traffic for all. X is what main.js lends out: the state of the game, the car, the screens.
import * as THREE from 'three';
import { Net, packState, readState, packCars, readCars, F1, F2 } from './net.js';
import { Rival, near } from './rival.js';
import { KINDS } from './traffic.js';
import { LANES, PARK, ZONES, place } from './road.js';
import { WALL } from './park.js';
import { VERSION } from './update.js';

export const GAMES = {
  gezi: { t: 'Birlikte gezi', d: 'Süre ve skor yok. İstediğin an arkadaşının yanına geç.', gm: 'tour' },
  makas: { t: 'Makas düellosu', d: 'Aynı trafik, aynı süre. Puanı yüksek olan kazanır.', gm: 'makas' },
  yaris: { t: 'Yarış', d: 'Mesafeyi ilk bitiren kazanır.', gm: 'race' },
  kalkis: { t: 'Kalkış', d: 'Yan yana 400 metre.', gm: 'drag' },
  park: { t: 'Otopark', d: 'Birlikte yanlama, süreli puan.', gm: 'drift' },
};
export const QUICK = ['Selam!', 'Hazır mısın?', 'Beni bekle', 'Arkandayım', 'Bas gaza!', 'Yavaşla', 'Güzel geçiş!', 'Bir daha'];
export const WHY = {
  sifre: 'Şifre yanlış.', yok: 'Böyle bir oda yok.', kilit: 'Oda kilitli, yönetici açmadan girilemez.', dolu: 'Oda dolu.', yasak: 'Bu odaya girişin yönetici tarafından kapatıldı.', atildin: 'Yönetici seni odadan çıkardı.', bekle: 'Çok fazla yanlış deneme. Bir dakika bekle.', izin: 'O bilgisayarda oda kurulamaz.',
  ulasilmadi: 'Odaya ulaşılamadı. İki bilgisayar aynı ağda olmalı ve odayı kuran kişi Windows’un izin sorusuna “İzin ver” demeli.', kapandi: 'Oda kapandı.', koptu: 'Bağlantı koptu ve geri gelmedi.', acilmadi: 'Oda açılamadı. Oyun Makas.exe ile açılmış olmalı.', kod: 'Bu kodla oda bulunamadı. Aynı ağda değilseniz ya da ağ aramayı engelliyorsa oda sahibinin ekranındaki adresi yaz.', adres: 'Dört haneli oda kodunu ya da 192.168.1.20 gibi bir adresi yaz.',
};
const $ = (id) => document.getElementById(id), body = document.body, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), fmt = (n) => Math.round(n).toLocaleString('tr-TR'), nf = (v, d = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }), RUN = ['yukle', 'tur', 'son'], v3 = new THREE.Vector3();
const txt = (e, t) => { if (e.textContent !== t) e.textContent = t; }, clockT = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, lapT = (ms) => (ms > 0 ? `${ms >= 60000 ? Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') : Math.floor(ms / 1000)},${String(Math.floor(ms % 1000 / 10)).padStart(2, '0')}` : '–');

export class Together {
  constructor(X) {
    this.X = X; this.room = null; this.riv = new Map(); this.turn = 0; this.log = []; this.note = ''; this.ghostT = 0; this.acc = this.accT = this.accH = 0; this.draw = () => {};
    this.net = new Net({ room: (o) => this.onRoom(o), event: (m) => this.onEvent(m), chat: (m) => this.onChat(m), state: (v) => this.onState(v), cars: (v) => this.onCars(v), hit: (v) => this.onHit(v), end: (k) => this.quit(WHY[k] ?? 'Bağlantı kapandı.'), line: (ok) => this.onLine(ok) });
    addEventListener('beforeunload', () => { if (this.room) this.net.leave(this.own); }); $('mpi').addEventListener('keydown', (e) => { if (e.code === 'Escape') this.typing(false); if (e.code === 'Enter' || e.code === 'NumpadEnter') { this.chat($('mpi').value); this.typing(false); } }); $('mpi').addEventListener('blur', () => this.typing(false));
    $('mGo').onclick = () => this.go(); $('mBack').onclick = () => this.back(); $('mOut').onclick = () => this.leave();
  }
  get name() { return this.X.store.get('ad', '') || ''; } set name(v) { this.X.store.set('ad', v.trim().slice(0, 16)); }
  get kim() { let k = this.X.store.get('kim', ''); if (!k) { k = crypto.randomUUID(); this.X.store.set('kim', k); } return k; }
  get boss() { return this.net.boss; }
  get racing() { return this.X.G.mp?.mode === 'yaris' || this.X.G.mp?.mode === 'kalkis'; }
  hi() { return { surum: VERSION, ad: this.name || 'Oyuncu', kim: this.kim, ...this.X.car() }; }

  // the moment the picture on the screen shows, on the shared clock. Everything that says where a car is refers to it, not to the
  // moment a line of code happens to run: on a slow computer that differs by metres
  shown() { return (this.X.G.now ?? performance.now()) + this.net.off; }
  get at0() { return this.F ?? this.shown(); }

  // ---- in and out of rooms ------------------------------------------------------------------------------------------------
  async host(oda) { const r = await Net.ask('ac'); if (!r?.ok) throw Object.assign(new Error('acilmadi'), { k: 'acilmadi' }); this.at = r; this.own = true; await this.net.open('127.0.0.1', r.port, { t: 'kur', ...this.hi(), oda }); }
  async join(ip, port, kod, sifre = '') { this.own = false; this.at = { ip: [ip], port }; await this.net.open(ip, port, { t: 'katil', ...this.hi(), kod, sifre }); }
  async find() { return (await Net.ask('ara'))?.odalar ?? []; }
  // a four-digit code or an address
  async reach(t, sifre) { t = t.trim(); const a = t.match(/^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{2,5}))?$/); if (a) return this.join(a[1], +(a[2] ?? 5230), '', sifre); if (!/^\d{4}$/.test(t)) throw Object.assign(new Error('adres'), { k: 'adres' }); const r = (await this.find()).find((q) => q.kod === t); if (!r) throw Object.assign(new Error('kod'), { k: 'kod' }); return this.join(r.ip, r.port, r.kod, sifre); }
  say(t, m = {}) { this.net.say({ t, ...m }); }
  wear() { if (this.room && !this.turn) { clearTimeout(this.wt); this.wt = setTimeout(() => { Object.assign(this.net.hello, this.X.car()); this.say('ben', this.X.car()); }, 250); } }
  // the room lives in the game of whoever opened it: if that one goes, it closes for everybody
  leave() { if (!this.room) return; this.net.leave(this.own); this.quit(''); }
  quit(why) {
    const run = !!this.X.G.mp; this.room = null; this.turn = 0; this.table_ = false; this.net.close(); for (const r of this.riv.values()) r.remove(); this.riv.clear(); this.X.sound.rivals([], { s: 0, d: 0, v: 0 }); this.log = []; this.note = why; this.typing(false); $('tags').replaceChildren(); $('mpc').replaceChildren();
    if (run) this.X.fade(() => this.home()); else { delete body.dataset.mp; this.draw(true); if (why) this.X.menu().show('mp'); }
  }
  home() { this.X.G.mp = null; this.X.G.lock = null; this.X.traffic.follow = false; delete body.dataset.mp; for (const r of this.riv.values()) r.clear(); this.X.toMenu(); this.X.menu().show('mp', false); this.draw(true); }

  onRoom(o) {
    const first = !this.room; this.room = o; const me = (this.me = o.oyuncular.find((p) => p.id === this.net.id)); if (!me) return; const ids = new Set(); if (first) this.note = '';
    for (const p of o.oyuncular) { if (p.id === me.id) continue; ids.add(p.id); let r = this.riv.get(p.id); if (!r) this.riv.set(p.id, (r = new Rival(this.X.scene, p.id))); r.slot = p.yer % 4; r.in = p.turda; r.dress(p, !o.ayar.tune); if (!p.turda) r.clear(); }
    for (const [id, r] of this.riv) if (!ids.has(id)) { r.remove(); this.riv.delete(id); $('tags').querySelector(`[data-id="${id}"]`)?.remove(); }
    const inside = me.turda && RUN.includes(o.asama); if (inside && this.turn !== o.tur) this.enter(o); else if (!inside && this.turn) this.exit(o); else if (this.table_ && o.asama === 'lobi') { this.table_ = false; this.X.fade(() => this.home()); }
    if (this.turn && this.X.G.mp && !this.loading) { this.role(); if (o.asama === 'son') this.report(0); } if (this.table_) this.foot(); this.draw();
  }
  onEvent(m) {
    const n = m.ad, me = m.id === this.net.id, T = { geldi: `${n} odaya geldi`, gitti: `${n} ayrıldı`, koptu: `${n} bağlantısını kaybetti, bekleniyor`, dondu: `${n} geri döndü`, atildi: `${n} odadan çıkarıldı`, yasaklandi: `${n} yasaklandı`, birakti: `${n} turdan çıktı`, bitirdi: `${n} bitirdi`, yonetici: me ? 'Artık yönetici sensin' : `Yeni yönetici: ${n}`, bekle: `${n} henüz hazır değil` }[m.k];
    if (!T || (me && m.k !== 'yonetici' && m.k !== 'bitirdi')) return; if (m.k === 'bekle') { this.waiting = performance.now(); this.draw(); } this.line({ sys: true, x: T }); if (m.k === 'geldi') this.X.sound.chime?.(1);
  }
  onChat(m) { this.line({ ad: m.ad, me: m.id === this.net.id, x: m.h >= 0 ? QUICK[m.h] ?? '' : m.x }); if (m.id !== this.net.id) this.X.sound.chime?.(1); }
  line(l) {
    if (!l.x) return; this.log.push(l); if (this.log.length > 60) this.log.shift(); this.draw('log'); const d = document.createElement('p'), C = $('mpc'); if (l.sys) d.className = 'sys'; else { const b = document.createElement('b'); b.textContent = l.ad; d.append(b); } d.append(l.x); C.append(d); while (C.children.length > 5) C.firstChild.remove(); setTimeout(() => d.remove(), 7500);
  }
  chat(x) { x = x.trim(); if (x) this.say('yaz', { x }); } quick(i) { if (QUICK[i]) this.say('yaz', { h: i }); }
  typing(on) { const e = $('mpi'); if (on === !e.hidden) return; e.hidden = !on; this.menuQ(on ? -1 : null); if (on) { e.value = ''; e.focus(); } else e.blur(); }
  // the ready-made messages: null closes, -1 shows them with their numbers, otherwise the marked one
  menuQ(i) { this.q = i === null || i < 0 ? null : (i + QUICK.length) % QUICK.length; this.qT = 5; const L = $('mpq'); L.hidden = i === null; if (i === null) return; if (!L.children.length) L.replaceChildren(...QUICK.map((t, k) => { const e = document.createElement('li'); const b = document.createElement('kbd'); b.textContent = k + 1; e.append(b, t); return e; })); [...L.children].forEach((e, k) => e.classList.toggle('on', k === this.q)); }
  // the controller while driving; true: the press is used up
  pad(p, dt) { if (this.q == null) { if (p.hit('UP')) { this.menuQ(0); return true; } return false; } if ((this.qT -= dt) < 0 || p.hit('B')) this.menuQ(null); else if (p.hit('A')) { this.quick(this.q); this.menuQ(null); p.eat(); } else if (p.hit('UP')) this.menuQ(this.q - 1); else if (p.hit('DOWN')) this.menuQ(this.q + 1); return true; }
  onLine(ok) { if (ok) { this.X.hint('Bağlantı geri geldi', 2); this.ghostT = this.net.now() + 1500; } else { this.X.hint('Bağlantı koptu, yeniden bağlanılıyor', 30); if (this.turn && this.drive === false) this.X.traffic.adopt(); this.drive = null; } this.draw(); }
  hide(v) { this.say('gizli', { v }); if (!v) this.ghostT = this.net.now() + 2500; }

  // ---- a round --------------------------------------------------------------------------------------------------------------
  async enter(o) {
    const t = (this.turn = o.tur), X = this.X; this.loading = true; this.F = null; this.table_ = false; this.told = false; this.drive = null; this.seen = false; this.cnt = 9; this.sent = 0; this.typing(false); X.sound.start(); const l = [...this.riv.values()].filter((r) => r.in); for (const r of l) r.clear();
    await Promise.race([Promise.allSettled([X.hero.load(X.spec().id), ...l.map((r) => r.ready.then(() => r.hero.C && X.warm(r.hero.root)))]), new Promise((r) => setTimeout(r, 16000))]); if (this.turn !== t || !this.room) return;
    X.fade(() => { if (this.turn !== t || !this.room) return; this.begin(); this.loading = false; this.say('yuklendi', { tur: t }); this.role(); if (this.room.asama === 'yukle') X.hint('Diğer oyuncular bekleniyor', 20); });
  }
  begin() {
    const X = this.X, G = X.G, a = this.room.ayar, zone = a.mode === 'park' ? 'park' : ZONES[a.zone] && a.zone !== 'tunnel' ? a.zone : 'highway', k = this.me.yer, n = this.room.oyuncular.filter((p) => p.turda).length, nr = ZONES[zone]?.narrow; body.dataset.mp = a.mode; G.mp = { ...a, zone, traf: a.mode === 'kalkis' || a.mode === 'park' ? 0 : a.traf }; X.traffic.follow = true;
    // side by side where the road is wide enough, otherwise one behind the other
    const slot = zone === 'park' ? { ds: 0, d: (k - (n - 1) / 2) * 7 } : nr ? { ds: -k * 12, d: 1.75 } : { ds: a.mode === 'gezi' ? -k * 13 : 0, d: LANES[[2, 1, 3, 0][k % 4]] }; X.begin(zone, GAMES[a.mode].gm, slot); const p = X.phys(); G.lock = { s: p.s, d: p.d }; G.run.kaza = 0; this.done = false; this.ghostT = 0; this.pv = null; this.as = this.ad = 0; this.want = false; this.board(true);
  }
  // who drives the traffic
  role() {
    const T = this.X.traffic, o = this.room; if (!this.X.G.mp || this.X.noTraffic() || !o.trafikci) return; const mine = o.trafikci === this.net.id; if (mine && this.drive !== true) { this.drive = true; T.follow = false; if (this.seen || T.cars.length) T.adopt(); else { T.others = [this.self(), ...this.others()]; T.off = false; T.fill(this.X.phys().s, true, 95); } } else if (!mine && this.drive !== false) { this.drive = false; T.follow = true; }
  }
  exit(o) {
    this.turn = 0; const X = this.X; X.traffic.adopt(); this.drive = null; for (const r of this.riv.values()) if (o.asama !== 'sonuc') r.clear(); if (this.loading) { this.loading = false; } if (!X.G.mp) return this.draw();
    if (o.asama === 'sonuc' && o.tablo.some((r) => r.id === this.net.id)) { X.G.lock = null; this.table_ = true; X.setState('result'); X.sound.mute(true); this.typing(false); this.table(o); } else { if (o.asama !== 'lobi' && !this.left) this.note = 'Turdan çıktın.'; this.left = false; X.fade(() => this.home()); }
  }
  // out of the round but still in the room
  drop() { this.left = true; this.say('cik'); }
  back() { if (this.boss) this.say('lobi'); else { this.table_ = false; this.X.fade(() => this.home()); } }
  start(force = false) { this.say('basla', { zorla: force }); }
  ready() { this.say('hazir', { v: !this.me?.hazir }); }
  // the one button that goes on, on every screen
  go() {
    const s = this.X.G.state; if (s === 'run') return this.again(); if (s === 'pause') { this.X.pause(false); return this.again(); } if (s === 'result') return this.boss ? this.start(true) : this.ready(); if (s === 'crash' || this.turn) return; this.X.menu().show('mp');
    if (this.room.asama === 'tur' && this.room.ayar.mode === 'gezi') this.say('gir'); else if (this.boss) this.start(); else this.ready();
  }
  // back on the road at the same place
  again(crash = false) {
    const X = this.X, G = X.G, now = this.net.now(); if (!G.mp || G.lock || (!crash && now < (this.nextR ?? 0))) return; this.nextR = now + 4000; const p = X.phys(), v = crash ? 14 : clamp(p.vx, 0, 14), park = G.park, s = park ? clamp(p.s, WALL.s0 + 6, WALL.s1 - 6) : Math.max(30, p.s), d = park ? clamp(p.d, WALL.d0 + 6, WALL.d1 - 6) : this.lane(s, p.d); X.put(s, d, park ? 0 : v); G.run.combo = 0; this.ghostT = now + 3000;
  }
  // after a crash
  rise() { const X = this.X, R = X.G.run; R.kaza = (R.kaza ?? 0) + 1; R.hp = 100; $('hp').classList.remove('bad'); X.setState('run'); this.again(true); }
  lane(s, d) { if (this.X.G.narrow) return 1.75; let best = 1.75, q = -1e9; for (const L of LANES) { let g = 60; for (const c of this.X.traffic.cars) if (Math.abs(c.d - L) < 2.2) g = Math.min(g, Math.abs(c.s - s) - c.hl); for (const r of this.riv.values()) if (r.up && Math.abs(r.d - L) < 2.2) g = Math.min(g, Math.abs(r.s - s) - 2); const w = g - Math.abs(L - d) * 1.5; if (w > q) { q = w; best = L; } } return best; }
  visit(id) { const r = this.riv.get(id), X = this.X; if (!r?.up || X.G.mp?.mode !== 'gezi') return; X.fade(() => { if (!r.up || !X.G.mp) return; const s = Math.max(30, r.s - 18); X.put(s, this.lane(s, r.d), Math.max(0, r.vs), true); this.ghostT = this.net.now() + 3500; if (X.G.state === 'pause') X.pause(false); }); }
  get ghosted() { const G = this.X.G; return !!G.mp && (this.done || G.state === 'pause' || G.state === 'result' || this.net.now() < this.ghostT); }

  // ---- every picture ----------------------------------------------------------------------------------------------------------
  self() { const p = this.X.phys(), h = this.X.hero.half; return { s: p.s, d: p.d, v: p.vx, hw: h[0], hl: h[1], flash: this.X.G.flashOn, ghost: this.ghosted }; }
  others() { const l = []; for (const r of this.riv.values()) if (r.in && r.o) l.push(r); return l; }
  // after the own car has moved
  step(dt, inp) {
    const X = this.X, G = X.G, p = X.phys(), o = this.room, prev = this.at0, now = (this.F = this.shown()); if (!o) return; const R = G.run;
    if (G.lock && o.asama !== 'yukle' && o.bas) { const left = (o.bas - now) / 1000, n = Math.ceil(left); if (left <= 0) { G.lock = null; const cruise = o.ayar.mode === 'gezi'; X.hush(); if (cruise) { X.put(p.s, p.d, 25); this.want = now - o.bas > 6000; this.ghostT = now + 2500; X.hint('Mola menüsünden arkadaşının yanına geçebilirsin', 5); } else { X.big('Bas!'); X.sound.beep(true); } R.time = 0; } else if (n <= 3 && n < this.cnt) { this.cnt = n; X.hush(); X.big(String(n)); X.sound.beep(false); } }
    for (const r of this.riv.values()) if (r.in) r.step(dt, now, p.s); if (this.want) { const r = this.others().find((q) => q.up && !q.ghost); if (r) { this.want = false; this.visit(r.id); } }
    if (this.ghostT && now >= this.ghostT) { const h = X.hero.half, on = (c) => Math.abs(c.s - p.s) < h[1] + c.hl + 1.2 && Math.abs(c.d - p.d) < h[0] + c.hw + 0.3; if (X.traffic.cars.some(on) || (o.ayar.hit && this.others().some((r) => !r.ghost && on(r)))) this.ghostT = now + 250; else this.ghostT = 0; }
    if (o.ayar.hit && !this.ghosted && G.state !== 'result') for (const r of this.others()) if (r.up && !r.ghost) X.bump(r, now);
    const [vs, vd] = X.vel(); if (this.pv && dt > 0) { const k = 1 - Math.exp(-dt * 14); this.as += (clamp((vs - this.pv[0]) / dt, -25, 25) - this.as) * k; this.ad += (clamp((vd - this.pv[1]) / dt, -25, 25) - this.ad) * k; } this.pv = [vs, vd]; G.flashOn = !!inp.flash;
    if (this.racing && !this.done && !G.lock && o.asama === 'tur') { const goal = this.goalM(), run = p.s - R.s0; if (run >= goal) { this.done = true; const ms = Math.max(1, now - o.bas - (run - goal) / Math.max(vs, 5) * 1000), pos = 1 + this.others().filter((r) => r.done).length; this.report(ms); X.big(`${pos}. oldun`, true); X.hint(`${lapT(ms)} sn. Diğerleri bitirene kadar sürebilirsin.`, 5); } }
    this.acc += dt; if (this.acc >= 1 / 32) { this.acc = Math.min(this.acc - 1 / 32, 1 / 32); this.push(now, inp); } this.accT += dt; if (this.drive === true && this.accT >= 1 / 13) { this.accT = 0; const T = X.traffic; if (this.others().length) this.net.bin(packCars(prev, this.net.id, [...T.cars, ...T.opp], KINDS)); /* the traffic moves after this */ }
  }
  push(now, inp) {
    const X = this.X, G = X.G, p = X.phys(), R = G.run, cr = G.state === 'crash'; if (!this.others().length && !this.room.oyuncular.some((q) => q.turda && q.id !== this.net.id)) return;
    this.net.bin(packState(p, { t: now, as: this.as, ad: this.ad, score: R.score, hp: R.hp, trip: R.trip, f1: (inp.brake > 0.1 ? F1.brake : 0) | (G.lit ? F1.head : 0) | (inp.horn ? F1.horn : 0) | (G.far || inp.flash ? F1.far : 0) | (p.down ? F1.down : 0) | (p.side > 0 ? F1.side : 0) | (this.ghosted ? F1.ghost : 0) | (G.state === 'pause' ? F1.pause : 0), f2: (this.done ? F2.done : 0) | (p.rev ? F2.rev : 0) | (cr ? F2.crash : 0) | (p.limiter > 0.02 ? F2.lim : 0) | (p.shiftT > 0 ? F2.shift : 0) | (inp.flash ? F2.flash : 0) }));
  }
  onState(v) { const o = readState(v), r = o && this.riv.get(o.id); if (!r?.in || !this.X.G.mp || !this.X.phys()) return; r.push(o, this.at0, this.X.phys().s); }
  onCars(v) { if (this.drive === true || !this.turn || !this.X.G.mp || !this.X.phys()) return; const m = readCars(v, KINDS); if (!m) return; const now = this.at0, s = this.X.phys().s; this.seen = true; for (const c of m.list) c.s = near(c.s, s); this.X.traffic.take(m.list, clamp((now - m.t) / 1000, -0.12, 0.6), now); }
  onHit(v) { if (this.drive !== true || !this.X.phys()) return; const m = readCars(v, KINDS); if (m?.list[0]) { m.list[0].s = near(m.list[0].s, this.X.phys().s); this.X.traffic.struck(m.list[0], clamp((this.at0 - m.t) / 1000, -0.12, 0.4)); } }
  // the own car pushed a car of the traffic; if somebody else drives the traffic, he has to know
  hit(c) { if (this.drive === true) return; const now = this.at0; c.mine = now + 700; if (now - (c.told ?? 0) < 70) return; c.told = now; this.net.bin(packCars(now, 0, [c], KINDS, 3)); }
  wind(ds) { this.X.traffic.wind(ds); const G = this.X.G; if (G.run) G.run.s0 += ds; for (const r of this.riv.values()) { r.s += ds; if (r.o) r.o.s += ds; } }
  goalM() { const m = this.X.G.mp; return m.mode === 'yaris' ? m.km * 1000 : 402.3; }
  // the line under the name of the road
  goal(trip) { const o = this.room, m = this.X.G.mp; if (!o || !m) return ''; if (this.net.lost) return 'yeniden bağlanılıyor'; if (o.asama === 'yukle') return 'oyuncular bekleniyor'; if (m.mode === 'makas' || m.mode === 'park') return `${clockT(o.son - Math.max(o.bas, this.net.now()))} kaldı`; if (this.racing) { if (this.done) return `bitiş için ${clockT(o.son - this.net.now())}`; const q = Math.max(0, this.goalM() - (this.X.phys().s - this.X.G.run.s0)); return q > 2000 ? `${nf(q / 1000)} km kaldı` : `${Math.round(q)} m kaldı`; } return `${nf(trip / 1000)} km`; }

  render(dt, L, dark) {
    const X = this.X, G = X.G, cam = X.camera; for (const r of this.riv.values()) if (r.in) r.draw(dt, cam.position, X.fx(), L, dark, G.park, X.gfx()); else r.hero.root.visible = false;
    const show = G.state === 'run' || G.state === 'crash', T = $('tags'); for (const r of this.riv.values()) {
      let e = T.querySelector(`[data-id="${r.id}"]`); const on = show && r.in && r.up && r.dist < 900; if (!on) { if (e) e.hidden = true; continue; } if (!e) { e = document.createElement('div'); e.dataset.id = r.id; e.append(document.createElement('b'), document.createElement('span')); T.append(e); }
      place(r.s, r.d, r.hero.bike ? 1.95 : 1.75, v3); v3.project(cam); if (v3.z > 1 || Math.abs(v3.x) > 1.05 || Math.abs(v3.y) > 1.1) { e.hidden = true; continue; } e.hidden = false; const k = clamp(1.1 - r.dist / 500, 0.62, 1); e.style.transform = `translate(${((v3.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - v3.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%) scale(${k.toFixed(3)})`; e.style.opacity = r.ghost ? 0.55 : 1; e.style.setProperty('--c', r.hex); txt(e.firstChild, r.name); txt(e.lastChild, r.dist < 12 ? '' : `${r.dist < 100 ? Math.round(r.dist) : Math.round(r.dist / 10) * 10} m`);
    }
    if ((this.accH += dt) > 0.2) { this.accH = 0; this.board(); }
  }
  // the standings while driving
  board(clear) {
    const B = $('mpb'), G = this.X.G, m = G.mp; if (clear || !m || !this.room) { B.replaceChildren(); if (clear !== true) return; } const p = this.X.phys(), pts = m.mode === 'makas' || m.mode === 'park', me = { me: true, name: this.me.ad, score: G.run.score, s: p.s, done: this.done }, l = [me]; for (const r of this.riv.values()) if (r.in) l.push({ name: r.name, score: r.o?.score ?? 0, s: r.o ? r.s : -1e9, done: r.done, off: !r.on, has: !!r.o });
    l.sort(pts ? (a, b) => b.score - a.score : (a, b) => (b.done ? 1 : 0) - (a.done ? 1 : 0) || b.s - a.s); while (B.children.length > l.length) B.lastChild.remove(); while (B.children.length < l.length) { const e = document.createElement('li'); e.append(...['i', 'b', 'span'].map((t) => document.createElement(t))); B.append(e); }
    l.forEach((r, i) => { const e = B.children[i], ds = r.s - p.s, far = Math.abs(ds); e.className = r.me ? 'me' : r.off ? 'off' : ''; txt(e.children[0], m.mode === 'gezi' ? '' : String(i + 1)); txt(e.children[1], r.name); txt(e.children[2], pts ? fmt(r.score) : r.done ? 'bitirdi' : r.me ? (m.mode === 'gezi' ? '' : 'sen') : !r.has ? '…' : `${ds < 0 ? '−' : '+'}${far > 1500 ? nf(far / 1000) + ' km' : Math.round(far) + ' m'}`); });
  }

  // ---- the end of a round -------------------------------------------------------------------------------------------------------
  report(ms) { if (this.told || this.net.ws?.readyState !== 1 || !this.X.G.run) return; this.told = true; const R = this.X.G.run, D = R.drag; this.say('sonuc', { tur: this.turn, ms, puan: R.score, makas: R.makas, seri: R.best, hiz: R.vmax, yol: R.trip, kaza: R.kaza ?? 0, yan: R.driftBest, a: D?.a ?? 0, b: D?.b ? D.b - D.a : 0, q: D?.q ?? 0 }); }
  table(o) {
    const l = o.tablo, m = o.ayar.mode, race = m === 'yaris' || m === 'kalkis', w = l[0], win = w && (race ? w.ms > 0 : w.puan > 0), C = { makas: [['Puan', (r) => fmt(r.puan ?? 0)], ['Makas', (r) => fmt(r.makas ?? 0)], ['Seri', (r) => fmt(r.seri ?? 0)], ['Azami hız', (r) => fmt(r.hiz ?? 0)], ['Kaza', (r) => fmt(r.kaza ?? 0)]], park: [['Puan', (r) => fmt(r.puan ?? 0)], ['En uzun yanlama', (r) => nf(r.yan ?? 0) + ' sn'], ['Kaza', (r) => fmt(r.kaza ?? 0)]], yaris: [['Süre', (r) => lapT(r.ms)], ['Fark', (r) => (r === w || !(r.ms > 0) || !win ? '' : '+' + lapT(r.ms - w.ms))], ['Azami hız', (r) => fmt(r.hiz ?? 0)], ['Kaza', (r) => fmt(r.kaza ?? 0)]], kalkis: [['Süre', (r) => lapT(r.ms)], ['0–100', (r) => (r.a ? nf(r.a, 2) : '–')], ['100–200', (r) => (r.b ? nf(r.b, 2) : '–')], ['Bitiş hızı', (r) => fmt(r.hiz ?? 0)]], gezi: [['Mesafe', (r) => nf((r.yol ?? 0) / 1000) + ' km']] }[m];
    $('mTitle').textContent = !win ? 'Tur bitti' : l.length < 2 ? 'Tur tamam' : w.id === this.net.id ? 'Kazandın' : `${w.ad} kazandı`; const T = $('mTab'), row = (tag, cells, cls) => { const r = document.createElement('tr'); if (cls) r.className = cls; r.append(...cells.map((c) => { const e = document.createElement(tag); e.textContent = c; return e; })); return r; };
    T.replaceChildren(row('th', ['', 'Oyuncu', ...C.map((c) => c[0])]), ...l.map((r, i) => row('td', [String(i + 1), r.ad, ...C.map((c) => c[1](r))], r.id === this.net.id ? 'me' : ''))); this.foot(); if (body.classList.contains('pad')) requestAnimationFrame(() => $('mGo').focus());
  }
  foot() { const b = this.boss; txt($('mOut'), this.own ? 'Odayı kapat' : 'Odadan ayrıl'); txt($('mGo'), b ? 'Tekrar' : this.me.hazir ? 'Hazırsın' : 'Hazırım'); txt($('mBack'), b ? 'Herkesi odaya döndür' : 'Odaya dön'); const w = this.room.oyuncular.filter((p) => !p.hazir && p.id !== this.room.yonetici && p.bagli).map((p) => p.ad); txt($('mNote'), b ? (w.length ? `Henüz hazır değil: ${w.join(', ')}` : this.room.oyuncular.length > 1 ? 'Herkes hazır.' : '') : 'Yeni turu yönetici başlatır.'); }
}
