// Workshop: engine and gearbox software. tuned(spec, t) returns a changed copy of a car; the original data stays untouched.
import { makePhys } from './bike.js';

export const STOCK = { st: 0, pop: 1, ex: 0, lc: 1, tcu: 0, gas: 0, hard: 0, vmax: 0, rev: 0, fuel: 0 };
const kind = (c) => (c.ev ? 'ev' : c.turbo ? 'turbo' : 'na');
// power and torque gain per stage
const GAIN = { turbo: [[1, 1], [1.18, 1.2], [1.33, 1.34], [1.66, 1.5]], na: [[1, 1], [1.04, 1.05], [1.1, 1.08], [1.46, 1.38]], ev: [[1, 1], [1.05, 1.04], [1.09, 1.07], [1.14, 1.1]] };
const STAGE = {
  turbo: ['Fabrika yazılımı.', 'Yalnızca yazılım: turbo basıncı, ateşleme ve tork sınırları açılır.', 'Yazılım, downpipe, açık emiş ve büyük intercooler.', 'Büyük turbo, yakıt pompası ve enjektör. Geç dolar, dolunca bırakmaz.'],
  na: ['Fabrika yazılımı.', 'Yalnızca yazılım: ateşleme avansı ve gaz haritası, 98 oktan.', 'Yazılım, kam mili, açık emiş ve serbest egzoz.', 'Kompresör kiti: atmosferik motora baskı gelir.'],
  ev: ['Fabrika yazılımı.', 'Güç sınırı biraz açılır.', 'Batarya ve sürücü akımı yükselir.', 'Sınır yok: soğutma ve invertör yazılımı.'],
};
export const TUNES = (c) => [
  { id: 'st', t: 'Motor yazılımı', o: [0, 1, 2, 3].map((i) => [i, i ? `Stage ${i}` : 'Orijinal', STAGE[kind(c)][i]]) },
  ...(c.ev ? [] : [
    { id: 'fuel', t: 'Yakıt haritası', o: [[0, '95 oktan', 'Pompadaki normal benzin.'], [1, '100 oktan', 'Daha fazla avans, biraz daha güç.'], [2, 'E85', c.turbo ? 'Etanol karışımı: basınç artar, turbo motorda büyük fark.' : 'Etanol karışımı: serin yanar, küçük kazanç.']] },
    { id: 'pop', t: 'Pop & bang', o: [[0, 'Kapalı', 'Gaz kesince ses yok.'], [1, 'Orijinal', 'Fabrikadan ne kadarsa o kadar.'], [2, 'Hafif', 'Gaz kesince birkaç patlama.'], [3, 'Sert', 'Her gaz kesişte tüfek gibi, alevli.'], [4, 'Anti-lag', 'Gazı kessen de turbo dolu kalır, egzoz susmaz.']] },
    { id: 'ex', t: 'Egzoz', o: [[0, 'Orijinal', 'Fabrika susturucusu.'], [1, 'Valf açık', 'Susturucu valfleri hep açık.'], [2, 'Downpipe', 'Katalizörsüz ön boru: daha kalın, daha sert.'], [3, 'Düz boru', 'Susturucu yok.']] },
    { id: 'hard', t: 'Devir kesici', o: [[0, 'Yumuşak', 'Fabrika kesicisi.'], [1, 'Hard cut', 'Ateşlemeyi keser, kesicide dayak yer gibi patlatır.']] },
    { id: 'rev', t: 'Devir sınırı', o: [[0, 'Orijinal', `${c.red.toLocaleString('tr-TR')} d/dk, ${c.bike ? 'motorun' : 'arabanın'} kendi sınırı.`], [1, '+300', `${(c.red + 300).toLocaleString('tr-TR')} d/dk'ya kadar çevirir.`]] },
  ]),
  { id: 'lc', t: 'Launch control', o: [[0, 'Kapalı', 'Kalkış tamamen sende.'], [1, 'Açık', 'Dururken fren ve gaza birlikte bas, devir sabitlenince freni bırak.']] },
  { id: 'tcu', t: 'Şanzıman yazılımı', o: [[0, 'Orijinal', 'Fabrika vites süreleri.'], [1, 'Hızlı', 'Vites süresi %40 kısa.'], [2, 'Yarış', 'Vites süresi %65 kısa, büyütürken patlatır.']] },
  { id: 'gas', t: 'Gaz tepkisi', o: [[0, 'Orijinal', 'Fabrika pedal haritası.'], [1, 'Spor', 'Pedala daha çabuk cevap verir.'], [2, 'Yarış', 'Dokununca açılır.']] },
  { id: 'vmax', t: 'Hız sınırı', o: c.cap ? [[0, 'Orijinal', `${c.cap} km/sa'te elektronik olarak keser.`], [1, 'Kaldırıldı', 'Motor ve hava ne kadar izin verirse.']] : [[0, 'Orijinal', c.bike ? 'Bu motorda elektronik sınır yok.' : 'Bu arabada elektronik sınır yok.']] },
];
export function tuned(c, t0) {
  const t = { ...STOCK, ...t0 }, k = kind(c), [g0, g1] = GAIN[k][t.st], fu = c.ev ? 1 : (k === 'turbo' ? [1, 1.03, 1.1] : [1, 1.015, 1.04])[t.fuel], gp = g0 * fu, gt = g1 * fu, red = c.red + (t.rev && !c.ev ? 300 : 0), sup = k === 'na' && t.st === 3; let tq = c.tq.map(([r, n]) => [r, n * (gt + (gp - gt) * Math.min(1, r / c.red))]);
  if (red !== c.red) { const at = tq.findIndex(([r]) => r >= c.red), n = at < 0 ? tq.at(-1)[1] : tq[at][1]; tq = [...tq.filter(([r]) => r <= c.red), [red, n * 0.9], [red + 300, n * 0.55]]; }
  const base = Math.max(c.snd.pops, t.pop > 1 ? 0.7 : 0), pops = [base * 0.06, c.snd.pops, base * 1.6, base * 2.6, base * 3][t.pop], E = t.ex, s = c.snd;
  return { ...c, src: c, tune: t, red, tq, hp: Math.round(c.hp * gp), nm: Math.round(c.nm * gt), turbo: k === 'turbo' ? c.turbo * (t.st === 3 ? 1.45 : 1) * (t.pop === 4 ? 0.45 : 1) : c.turbo, cap: t.vmax ? 0 : c.cap, lc: t.lc, als: t.pop === 4, gas: [1, 1.5, 2.3][t.gas], hard: t.hard, feel: { ...c.feel, shift: c.feel.shift * [1, 0.6, 0.35][t.tcu] },
    snd: { ...s, red, pops, popAmp: [0.5, 1, 1.05, 1.4, 1.5][t.pop], als: t.pop === 4 ? 1 : 0, hard: t.hard, lh: t.hard ? 9 : s.lh, sb: t.tcu === 2 ? 1.35 : 1, gain: s.gain * [1, 1.1, 1.2, 1.34][E], bite: s.bite * [1, 1.14, 1.3, 1.55][E], rasp: s.rasp * [1, 1.05, 1.25, 1.5][E], tone: s.tone * [1, 1.05, 1.1, 1.22][E], low: s.low * [1, 1.08, 1.2, 1.26][E], turbo: sup ? 0.55 : s.turbo * (t.st >= 2 ? 1.35 : 1) * (E >= 2 ? 1.15 : 1) } };
}
export const power = (c, r) => { const t = c.tq; if (r <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (r < t[i][0]) return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (r - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return t.at(-1)[1]; };
// the stopwatch: the game's own physics driven in a straight line
const memo = new Map();
export function clock(c) {
  const key = c.id + JSON.stringify(c.tune ?? 0); if (memo.has(key)) return memo.get(key); const p = makePhys(c), h = 1 / 60, env = { kappa: 0, grip: 1, slope: 0 }; p.reset(0, 0, 0); p.opt.tc = 1; let t = 0; const o = {};
  if (c.lc) for (let i = 0; i < 90; i++) p.step(h, { throttle: 1, brake: 1, steer: 0 }, env);
  for (; t < 75; t += h) { p.step(h, { throttle: 1, brake: 0, steer: 0 }, env); const v = p.vx * 3.6; if (v >= 100) o.a ??= t; if (v >= 200) o.b ??= t; if (p.s >= 402.3) o.q ??= [t, v]; if (t > 24 && Math.abs(p.ax) < 0.02 && p.shiftT <= 0) break; }
  const r = { z100: o.a, z200: o.b, h12: o.b && o.b - o.a, quarter: o.q, top: p.vx * 3.6 }; memo.set(key, r); return r;
}
// dyno sheet: power (solid) and torque (dashed), before and after
export function dyno(a, b, w = 520, h = 250) {
  const X0 = 40, X1 = w - 44, Y0 = h - 26, Y1 = 14, r0 = a.ev ? 0 : 1000, r1 = Math.max(a.red, b.red), P = [a, b].map((c) => { const o = []; for (let i = 0; i <= 70; i++) { const r = r0 + (c.red - r0) * i / 70, n = power(c, r); o.push([r, n * r / 7127, n]); } return o; });
  const mp = Math.ceil(Math.max(...P.flat().map((q) => q[1])) / 100) * 100, mt = Math.ceil(Math.max(...P.flat().map((q) => q[2])) / 100) * 100, m = Math.max(mp, mt), x = (r) => X0 + (X1 - X0) * (r - r0) / (r1 - r0), y = (v) => Y0 - (Y0 - Y1) * v / m, line = (p, k) => p.map((q, i) => `${i ? 'L' : 'M'}${x(q[0]).toFixed(1)} ${y(q[k]).toFixed(1)}`).join(''); const st = m > 1200 ? 400 : m > 500 ? 200 : 100; let g = '';
  for (let v = 0; v <= m; v += st) g += `<path class="gr" d="M${X0} ${y(v)}H${X1}"/><text x="${X0 - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`; const rs = a.ev ? 4000 : 1000; for (let r = Math.ceil(r0 / rs) * rs; r <= r1; r += rs) g += `<text x="${x(r)}" y="${h - 7}" text-anchor="middle">${r / 1000}</text>`;
  const top = (p, k) => p.reduce((q, z) => (z[k] > q[k] ? z : q)), yb = y(P[1].at(-1)[1]), yn = y(P[1].at(-1)[2]), dy = Math.max(0, 15 - Math.abs(yb - yn)) / 2 * (yb < yn ? -1 : 1), end = (p, k, s, c) => `<text class="${c}" x="${X1 + 5}" y="${(k === 1 ? yb + dy : yn - dy) + 4}">${s}</text>`, same = a.red === b.red && a.hp === b.hp;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Dinamometre: ${a.hp} beygirden ${b.hp} beygire, ${a.nm} Nm'den ${b.nm} Nm'ye">${g}${same ? '' : `<path class="s0" d="${line(P[0], 1)}"/><path class="s0 dash" d="${line(P[0], 2)}"/>`}<path class="s1" d="${line(P[1], 1)}"/><path class="s1 dash" d="${line(P[1], 2)}"/>${end(P[1], 1, 'bg', 'k')}${end(P[1], 2, 'Nm', 'k')}</svg>`;
}
