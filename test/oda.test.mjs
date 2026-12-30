// node test/oda.test.mjs <sunucu.exe>: plays through the room server with made-up players
import { spawn } from 'node:child_process'; import { createSocket } from 'node:dgram'; import net from 'node:net'; import assert from 'node:assert/strict';
const PORT = 5330, exe = process.argv[2], srv = spawn(exe, [String(PORT), '--yerel'], { stdio: 'pipe' }); await new Promise((r) => srv.stdout.once('data', r));
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let n = 0;
class P {
  constructor(ad, o = {}) {
    this.ad = ad; this.kim = o.kim ?? 'kim-' + ad; this.all = []; this.bin = []; this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/makas`, { headers: { origin: o.origin ?? 'http://localhost:5210' } }); this.ws.binaryType = 'arraybuffer';
    this.closed = new Promise((r) => { this.ws.onclose = r; this.ws.onerror = () => {}; }); this.open = new Promise((r) => (this.ws.onopen = () => r(true)));
    this.ws.onmessage = (e) => { if (typeof e.data !== 'string') return this.bin.push(new Uint8Array(e.data)); const m = JSON.parse(e.data); if (m.t === 'oda') this.oda = m; else if (m.t === 'hos') this.hos = m; this.all.push(m); };
  }
  say(o) { this.ws.send(JSON.stringify(o)); }
  async make(oda = {}) { await this.open; this.say({ t: 'kur', proto: 1, surum: '3.0.0', ad: this.ad, kim: this.kim, araba: 'm4', oda }); await this.until((q) => q.oda); return this; }
  async join(kod, o = {}) { await this.open; this.say({ t: 'katil', proto: 1, surum: '3.0.0', ad: this.ad, kim: this.kim, araba: 'r1', kod, ...o }); return this; }
  async until(f, ms = 4000) { const t = Date.now(); while (!f(this)) { if (Date.now() - t > ms) throw new Error(`${this.ad}: beklenen olmadı: ${f}`); await wait(10); } return this; }
  got(t, k) { return this.all.find((m) => m.t === t && (!k || m.k === k)); }
  me() { return this.oda.oyuncular.find((p) => p.id === this.hos.id); }
}
const test = async (name, f) => { try { await f(); n++; console.log('tamam  ' + name); } catch (e) { console.log('HATA   ' + name + '\n' + e.stack); process.exitCode = 1; } };
const pair = async (oda) => { const a = await new P('Ada').make(oda), b = await new P('Can').join(a.oda.kod); await b.until((q) => q.oda); await a.until((q) => q.oda.oyuncular.length === 2); return [a, b]; };
const bye = async (...l) => { for (const p of l) if (p.ws.readyState === 1) p.say({ t: 'ayril' }); await Promise.all(l.map((p) => p.closed)); };
const load = async (...l) => { for (const p of l) { await p.until((q) => q.oda.asama === 'yukle' || q.oda.asama === 'tur'); p.say({ t: 'yuklendi', tur: p.oda.tur }); } for (const p of l) await p.until((q) => q.oda.asama === 'tur'); };

// rooms do not know each other, so these run side by side
const side = [];
side.push(() => test('oda kurma, katılma, kod', async () => {
  const [a, b] = await pair({ ad: 'Bizim oda', mode: 'makas', min: 3 }); assert.match(a.oda.kod, /^\d{4}$/); assert.equal(a.oda.ad, 'Bizim oda'); assert.equal(a.oda.ayar.mode, 'makas'); assert.equal(a.oda.yonetici, a.hos.id); assert.equal(b.oda.oyuncular.length, 2); assert.equal(b.me().araba, 'r1'); await bye(a, b);
}));
side.push(() => test('yabancı sayfa giremez', async () => {
  for (const origin of ['https://kotu.example', 'http://localhost.kotu.example']) { const x = new P('X', { origin }); assert.equal(await Promise.race([x.open, x.closed.then(() => 'kapali')]), 'kapali'); }
}));
side.push(() => test('şifre, kilit, dolu, sürüm, olmayan oda', async () => {
  const a = await new P('Ada').make({ sifre: 'cokgizli', max: 2 }), kod = a.oda.kod, no = async (o, k, c = kod) => { const p = await new P('Q').join(c, o); await p.closed; assert.equal(p.got('hata')?.k, k); };
  await no({}, 'sifre'); await no({ sifre: 'yanlis' }, 'sifre'); await no({ sifre: 'cokgizli', surum: '2.0.0' }, 'surum'); await no({}, 'yok', '0001');
  a.say({ t: 'kilit', v: true }); await a.until((q) => q.oda.kilit); await no({ sifre: 'cokgizli' }, 'kilit'); a.say({ t: 'kilit', v: false }); await a.until((q) => !q.oda.kilit);
  const b = await new P('Can').join(kod, { sifre: 'cokgizli' }); await b.until((q) => q.oda); assert.ok(!JSON.stringify(b.all).includes('cokgizli')); await no({ sifre: 'cokgizli' }, 'dolu'); await bye(a, b);
}));
side.push(() => test('yalnızca yönetici yönetir', async () => {
  const [a, b] = await pair(); b.say({ t: 'ayar', mode: 'yaris' }); b.say({ t: 'at', id: a.hos.id }); b.say({ t: 'basla', zorla: true }); b.say({ t: 'lobi' }); await wait(200); assert.equal(a.oda.ayar.mode, 'gezi'); assert.equal(a.oda.asama, 'lobi'); assert.equal(a.oda.oyuncular.length, 2);
  a.say({ t: 'devret', id: b.hos.id }); await b.until((q) => q.oda.yonetici === b.hos.id); b.say({ t: 'ayar', mode: 'yaris', km: 999, traf: 'x', wx: 'yok' }); await a.until((q) => q.oda.ayar.mode === 'yaris'); assert.equal(a.oda.ayar.km, 60); assert.equal(a.oda.ayar.traf, 1); assert.equal(a.oda.ayar.wx, 'auto'); await bye(a, b);
}));
side.push(() => test('atma ve yasaklama', async () => {
  const [a, b] = await pair(); a.say({ t: 'at', id: b.hos.id }); await b.closed; assert.equal(b.got('hata').k, 'atildin'); const c = await new P('Can').join(a.oda.kod); await c.until((q) => q.oda);
  a.say({ t: 'yasak', id: c.hos.id }); await c.closed; const d = await new P('Can').join(a.oda.kod); await d.closed; assert.equal(d.got('hata').k, 'yasak'); await bye(a);
}));
side.push(() => test('kuran kapatınca oda herkese kapanır', async () => {
  const [a, b] = await pair(); b.say({ t: 'ayril', kapat: true }); await b.closed; await a.until((q) => q.oda.oyuncular.length === 1); const c = await new P('Efe').join(a.oda.kod); await c.until((q) => q.oda); a.say({ t: 'ayril', kapat: true }); await Promise.all([a.closed, c.closed]); assert.equal(c.got('hata').k, 'kapandi'); await wait(120); const d = await new P('Su').join(a.oda.kod); await d.closed; assert.equal(d.got('hata').k, 'yok');
}));
side.push(() => test('hazır olmadan başlamaz, sonra başlar', async () => {
  const [a, b] = await pair({ mode: 'makas' }); a.say({ t: 'basla' }); await a.until((q) => q.got('olay', 'bekle')); assert.equal(a.oda.asama, 'lobi'); b.say({ t: 'hazir', v: true }); await a.until((q) => q.oda.oyuncular.find((p) => p.id === b.hos.id).hazir);
  a.say({ t: 'basla' }); await a.until((q) => q.oda.asama === 'yukle'); await load(a, b); assert.ok(a.oda.bas > a.oda.simdi); assert.equal(a.oda.son - a.oda.bas, 5 * 60000); assert.notEqual(a.me().yer, b.me().yer); assert.equal(a.oda.trafikci, a.hos.id); await bye(a, b);
}));
side.push(() => test('durum ve trafik iletimi, trafik görevinin devri', async () => {
  const [a, b] = await pair(); a.say({ t: 'basla', zorla: true }); await load(a, b); const s = new Uint8Array(72); s[0] = 1; s[1] = 99; a.ws.send(s); await b.until((q) => q.bin.length === 1); assert.equal(b.bin[0][1], a.hos.id); assert.equal(b.bin[0].length, 72);
  a.ws.send(new Uint8Array(50).fill(1)); const t = new Uint8Array(40); t[0] = 2; b.ws.send(t); await wait(150); assert.equal(a.bin.length, 0); assert.equal(b.bin.length, 1);
  a.ws.send(t); await b.until((q) => q.bin.length === 2); const h = new Uint8Array(30); h[0] = 3; b.ws.send(h); await a.until((q) => q.bin.length === 1); assert.equal(a.bin[0][0], 3);
  a.say({ t: 'gizli', v: true }); await b.until((q) => q.oda.trafikci === b.hos.id); b.ws.send(t); await a.until((q) => q.bin.length === 2); await bye(a, b);
}));
side.push(() => test('yarış sırası ve tablo', async () => {
  const [a, b] = await pair({ mode: 'yaris', km: 1 }); a.say({ t: 'basla', zorla: true }); await load(a, b); b.say({ t: 'sonuc', tur: b.oda.tur, ms: 9e6 }); await wait(100); assert.equal(b.me().bitti, false); await wait(4600);
  b.say({ t: 'sonuc', tur: b.oda.tur, ms: 300, hiz: 250 }); await a.until((q) => q.got('olay', 'bitirdi')); await a.until((q) => q.oda.son - q.oda.simdi < 61000); a.say({ t: 'sonuc', tur: a.oda.tur, ms: 350 }); await a.until((q) => q.oda.asama === 'sonuc', 6000); assert.deepEqual(a.oda.tablo.map((r) => r.ad), ['Can', 'Ada']); assert.equal(b.me().galip, 1);
  a.say({ t: 'lobi' }); await b.until((q) => q.oda.asama === 'lobi'); await bye(a, b);
}));
side.push(() => test('puanlı tur: yönetici bitirir, sonuçlar toplanır, yeniden başlar', async () => {
  const [a, b] = await pair({ mode: 'makas' }); a.say({ t: 'basla', zorla: true }); await load(a, b); a.say({ t: 'bitir' }); await a.until((q) => q.oda.asama === 'son'); await b.until((q) => q.oda.asama === 'son'); a.say({ t: 'sonuc', tur: a.oda.tur, puan: 100 }); b.say({ t: 'sonuc', tur: b.oda.tur, puan: 250, makas: 4 });
  await a.until((q) => q.oda.asama === 'sonuc'); assert.equal(a.oda.tablo[0].ad, 'Can'); assert.equal(a.oda.tablo[0].makas, 4); a.say({ t: 'basla', zorla: true }); await b.until((q) => q.oda.tur === 2); await bye(a, b);
}));
side.push(() => test('gezide sonradan katılma, çıkma', async () => {
  const a = await new P('Ada').make(); a.say({ t: 'basla' }); await load(a); const b = await new P('Can').join(a.oda.kod); await b.until((q) => q.oda); assert.equal(b.me().turda, false); b.say({ t: 'gir' }); await b.until((q) => q.me().turda); assert.notEqual(b.me().yer, a.me().yer); b.say({ t: 'cik' }); await b.until((q) => !q.me().turda); await bye(a, b);
}));
side.push(() => test('kopan oyuncu yerine döner', async () => {
  const [a, b] = await pair(); a.say({ t: 'basla', zorla: true }); await load(a, b); b.ws.close(); await a.until((q) => q.got('olay', 'koptu')); assert.equal(a.oda.oyuncular.length, 2); const c = await new P('Can').join(a.oda.kod, { anahtar: b.hos.anahtar }); await c.until((q) => q.oda); assert.equal(c.hos.id, b.hos.id); assert.equal(c.me().turda, true); await a.until((q) => q.got('olay', 'dondu')); await bye(a, c);
}));
side.push(() => test('yönetici çıkınca devrolur', async () => { const [a, b] = await pair(); await bye(a); await b.until((q) => q.oda.yonetici === b.hos.id && q.oda.oyuncular.length === 1); await bye(b); }));
side.push(() => test('saat eşleme ve sohbet sınırı', async () => {
  const [a, b] = await pair(); a.say({ t: 'z', c: 123.5 }); await a.until((q) => q.got('z')); assert.equal(a.got('z').c, 123.5); assert.ok(Math.abs(a.got('z').s - a.oda.simdi) < 5000); for (let i = 0; i < 9; i++) a.say({ t: 'yaz', x: `<b>${i}</b>\u0007` }); await wait(300);
  const l = b.all.filter((m) => m.t === 'yaz'); assert.equal(l.length, 5); assert.equal(l[0].x, '<b>0</b>'); await bye(a, b);
}));
side.push(() => test('aynı ad numara alır, eşya temizlenir', async () => {
  const a = await new P('Ada').make(), b = await new P('Ada', { kim: 'z' }).join(a.oda.kod, { araba: '<x>', yazilim: { st: 3, 'kötü': 1, x: 'a' } }); await b.until((q) => q.oda); assert.equal(b.me().ad, 'Ada 2'); assert.equal(b.me().araba, 'm4'); assert.deepEqual(b.me().yazilim, { st: 3 }); await bye(a, b);
}));
side.push(() => test('bozuk veri yalnızca göndereni düşürür', async () => {
  const [a, b] = await pair(); b.ws.send('{bozuk'); await b.closed;
  const raw = (bytes) => new Promise((r) => { const s = net.connect(PORT, '127.0.0.1', () => { s.write('GET /makas HTTP/1.1\r\nHost: x\r\nOrigin: http://localhost\r\nUpgrade: websocket\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n'); s.once('data', (d) => { assert.match(String(d), /s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/); s.write(Buffer.from(bytes)); }); }); s.on('close', r); s.on('error', r); });
  await raw([0x81, 0xff, 255, 255, 255, 255, 255, 255, 255, 255, 1, 2, 3, 4]); await raw([0x81, 0x05, 1, 2, 3, 4, 5]); await raw([0x80, 0x80, 1, 2, 3, 4]); for (let i = 0; i < 40; i++) net.connect(PORT, '127.0.0.1').on('error', () => {}).end(Buffer.from(Array.from({ length: 300 }, () => Math.random() * 256)));
  await wait(200); a.say({ t: 'z', c: 1 }); await a.until((q) => q.got('z')); await a.until((q) => q.oda.oyuncular.length === 1, 14000); await bye(a);
}));
await Promise.all(side.map((f) => f()));
// these two need the server for themselves
await test('ağda bulma', async () => {
  const a = await new P('Ada').make({ ad: 'Bulunan', sifre: 'cokgizli' }), u = createSocket('udp4'), m = await new Promise((r) => { u.on('message', (d) => r(JSON.parse(d))); u.send('makas-oda?', 5229, '127.0.0.1'); }); u.close(); assert.equal(m.port, PORT); assert.equal(m.odalar[0].ad, 'Bulunan'); assert.equal(m.odalar[0].sifreli, true); assert.ok(!JSON.stringify(m).includes('cokgizli')); await bye(a);
});
await test('hızlı veri altında gecikme', async () => {
  const [a, b] = await pair(); a.say({ t: 'basla', zorla: true }); await load(a, b); const lat = []; b.ws.addEventListener('message', (e) => { if (typeof e.data !== 'string') { const v = new DataView(e.data); if (v.getUint8(0) === 1) lat.push(performance.now() - v.getFloat64(8)); } });
  for (let i = 0; i < 300; i++) { const v = new DataView(new ArrayBuffer(72)); v.setUint8(0, 1); v.setFloat64(8, performance.now()); a.ws.send(v.buffer); const t = new Uint8Array(1800); t[0] = 2; if (i % 3 === 0) a.ws.send(t); await wait(15); } await wait(100); lat.sort((x, y) => x - y);
  console.log(`       ${lat.length}/300 paket, ortanca ${lat[lat.length >> 1].toFixed(2)} ms, %99 ${lat[(lat.length * 0.99) | 0].toFixed(2)} ms`); assert.ok(lat.length >= 295 && lat[lat.length >> 1] < 8); await bye(a, b);
});
console.log(`${n} sınama geçti`); srv.kill(); process.exit();
