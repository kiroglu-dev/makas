// The screens for playing together: finding and opening a room, the waiting room, and what its admin may do. Lists are only
// redrawn when something in them has changed, so that the focus of the controller and a half-finished click survive.
import { segs, pick, TRAFFIC, ICON } from './menu.js';
import { GAMES, QUICK, WHY } from './mp.js';
import { Net } from './net.js';
import { WEATHER } from './world.js';
import { ZONES } from './road.js';
import { carById } from './cars.js';
import { VERSION } from './update.js';

const $ = (id) => document.getElementById(id), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), RUN = ['yukle', 'tur', 'son'];
const MAPS = ['highway', 'bridge', 'city', 'rain', 'osman', 'bolu', 'ova', 'a9', 'a7', 'a5', 'uludag'], onoff = (id, t, a, b) => ({ id, t, o: [[true, 'Açık', a], [false, 'Kapalı', b]] });
const LIMIT = { id: 'max', t: 'Oyuncu sınırı', o: [[2, '2', 'En fazla iki kişi.'], [3, '3', 'En fazla üç kişi.'], [4, '4', 'En fazla dört kişi.']] };
const ROWS = {
  traf: { id: 'traf', t: 'Trafik', o: TRAFFIC.map(([v, n]) => [v, n, 'Herkes aynı araçların arasında sürer.']) }, min: { id: 'min', t: 'Süre', o: [3, 5, 10, 15].map((v) => [v, `${v} dk`, 'Süre bitince puanlar karşılaştırılır.']) }, km: { id: 'km', t: 'Mesafe', o: [5, 10, 20, 40].map((v) => [v, `${v} km`, 'İlk bitiren kazanır. Son gelene bir dakika tanınır.']) },
  hit: onoff('hit', 'Oyuncular çarpışır', 'Araçlarınız birbirine çarpar.', 'Birbirinizin içinden geçersiniz.'), dmg: onoff('dmg', 'Hasar', 'Sert çarpan kaza yapar, birkaç saniye kaybeder.', 'Çarpsanız da devam edersiniz.'), tune: onoff('tune', 'Atölye yazılımları', 'Herkes kendi yazılımıyla sürer.', 'Bütün araçlar orijinal haliyle.'),
};
const FOR = { gezi: ['traf', 'hit', 'dmg', 'tune'], makas: ['min', 'traf', 'hit', 'dmg', 'tune'], yaris: ['km', 'traf', 'hit', 'dmg', 'tune'], kalkis: ['tune'], park: ['min', 'hit', 'dmg', 'tune'] };
const DEF = { mode: 'gezi', zone: 'highway', wx: 'auto', traf: 1, min: 5, km: 10, hit: true, dmg: true, tune: true, max: 4 };

export function Lobby(mp, store) {
  const own = { ...DEF, ...store.get('oda', {}) }; let list = [], busy = '', err = '', ask = null, wall = '', scan = 0, seen = false; const root = $('mp'); if (!mp.name) mp.name = `Oyuncu ${100 + Math.floor(Math.random() * 900)}`;
  const put = (el, html) => { if (el._h === html) return false; el._h = html; const k = el.contains(document.activeElement) ? document.activeElement.dataset.f : null; el.innerHTML = html; if (k) el.querySelector(`[data-f="${k}"]`)?.focus({ preventScroll: true }); return true; };
  const visible = () => root.classList.contains('on') && ['menu', 'pause'].includes(document.body.dataset.state), set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };

  // ---- actions ------------------------------------------------------------------------------------------------------------------
  async function work(what, f) { if (busy) return; busy = what; err = ''; draw(); try { await f(); ask = null; } catch (e) { err = e.k === 'surum' ? `Odadaki sürüm ${e.v || 'farklı'}, sendeki ${VERSION}. Herkeste aynı sürüm olmalı: Ayarlar, Sürüm bölümünden güncelle.` : WHY[e.k] ?? 'Bağlanılamadı.'; if (e.k === 'sifre' && ask && !ask.tried) { ask.tried = true; err = ''; } if (!e.k) console.error(e); } busy = ''; draw(); }
  const need = (r) => { ask = { r, tried: true }; draw(); $('mpPw').value = ''; $('mpPw').focus(); };
  const enter = (r) => (r.sifreli ? need(r) : work('join', () => mp.join(r.ip, r.port, r.kod)));
  const byText = () => { const t = $('mpAd').value.trim(); if (!t) return $('mpAd').focus(); ask = { t }; work('join', () => mp.reach(t, '')).then(() => { if (ask?.tried && !mp.room) { draw(); $('mpPw').value = ''; $('mpPw').focus(); } else ask = null; draw(); }); };
  const withPw = () => { const a = ask, p = $('mpPw').value; if (!a) return; a.tried = false; work('join', () => (a.r ? mp.join(a.r.ip, a.r.port, a.r.kod, p) : mp.reach(a.t, p))).then(() => { if (!mp.room && !err) err = WHY.sifre; if (ask) ask.tried = true; draw(); }); };
  const open = () => { store.set('oda', own); work('host', () => mp.host({ ...own, ad: $('mpRn').value.trim() || `${mp.name} odası`, sifre: $('mpRp').value })).then(() => { if (mp.room) { wall = ''; guard(); } }); };
  // the Windows firewall decides whether anybody can get in; as long as it does not let them, the room says what to do
  async function guard() { if (!mp.room || !mp.own) return; const r = await Net.ask('duvar'); wall = r?.duvar ?? ''; draw(); if (wall === 'engelli' || wall === 'sorulmadi') setTimeout(guard, 4000); }
  async function look() { if (visible() && !mp.room && !busy) { list = await mp.find(); seen = true; draw(); } clearTimeout(scan); scan = setTimeout(look, 2500); }
  const ACT = {
    host: open, addr: byText, pw: withPw, nopw: () => { ask = null; err = ''; draw(); }, join: (i) => enter(list[+i]), leave: () => mp.leave(), go: () => mp.go(), force: () => mp.start(true), lock: () => mp.say('kilit', { v: !mp.room.kilit }), kick: (i) => mp.say('at', { id: +i }), ban: (i) => mp.say('yasak', { id: +i }), mute: (i) => mp.say('sus', { id: +i }), give: (i) => mp.say('devret', { id: +i }),
    visit: (i) => mp.visit(+i), quick: (i) => mp.quick(+i), send: () => { mp.chat($('mpT').value); $('mpT').value = ''; }, end: () => mp.say('bitir'), all: () => mp.say('lobi'), drop: () => mp.drop(), wall: () => Net.ask('izin'), more: (i) => { more = more === +i ? 0 : +i; draw(); },
  }; let more = 0;
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const [a, i] = b.dataset.a.split(':'); if (!['more', 'mute', 'visit', 'quick', 'send', 'addr', 'pw'].includes(a)) more = 0; ACT[a]?.(i); });
  root.addEventListener('submit', (e) => { e.preventDefault(); ACT[e.target.dataset.s]?.(); }); $('mpN').value = mp.name; $('mpN').onchange = () => { mp.name = $('mpN').value; if (!mp.name) mp.name = 'Oyuncu'; $('mpN').value = mp.name; };
  const change = (m) => { if (mp.room) mp.say('ayar', m); else { Object.assign(own, m); store.set('oda', own); draw(); } };

  // ---- the settings of a room, before and after it is open ---------------------------------------------------------------------------
  let sKey = ''; function settings(a, max, free) {
    const key = JSON.stringify([a, max, free, !!mp.room]); if (key === sKey) return; sKey = key; const nomap = a.mode === 'park'; $('mpS').classList.toggle('ro', !free);
    pick($('mpM'), Object.entries(GAMES), a.mode, (k) => change({ mode: k }), ([, g]) => `<b>${g.t}</b><small>${g.d}</small>`); $('mpZw').hidden = nomap; pick($('mpZ'), MAPS.map((z) => [z, ZONES[z].name]), a.zone, (z) => change({ zone: z })); pick($('mpW'), WEATHER, a.wx, (w) => change({ wx: w }), ([k, n]) => `<svg viewBox="0 0 24 24">${ICON[k]}</svg>${k === 'auto' ? 'Haritanın' : n}`);
    segs($('mpL'), [...FOR[a.mode].map((k) => ROWS[k]), LIMIT], (k) => (k === 'max' ? max : a[k]), (k, v) => change({ [k]: v })); for (const b of $('mpS').querySelectorAll('button')) b.disabled = !free;
  }
  const state = (p, o) => (!p.bagli ? 'bağlantısı koptu' : p.gizli ? 'oyunu küçültmüş' : RUN.includes(o.asama) ? (p.turda ? (p.bitti ? 'bitirdi' : 'yolda') : 'bekliyor') : p.id === o.yonetici ? 'yönetici' : p.hazir ? 'hazır' : 'hazır değil');
  function inside(o) {
    const me = mp.me, boss = mp.boss, run = RUN.includes(o.asama), here = mp.turn > 0, menu = document.body.dataset.state === 'menu'; set('mpRoom', o.ad); set('mpCode', o.kod);
    put($('mpInfo'), [mp.own && mp.at.ip?.length ? `Listede görünmezse adres: <b>${esc(mp.at.ip[0])}${mp.at.port === 5230 ? '' : ':' + mp.at.port}</b>` : '', o.sifreli ? 'Şifreli' : '', o.kilit ? 'Kilitli, yeni kimse giremez' : ''].filter(Boolean).join('<br>'));
    const W = wall === 'engelli' ? ['Windows güvenlik duvarı Makas’ı engelliyor, arkadaşların bağlanamaz.', 'Ayarı aç. “Ayarları değiştir”e bas, listede Makas’ı bul, Özel ve Ortak kutularını işaretle, Tamam de.'] : wall === 'sorulmadi' ? ['Windows izin soruyor olabilir.', 'Açılan pencerede Ortak ağlar kutusu da işaretli olsun, sonra “Erişime izin ver” de.'] : null; $('mpWall').hidden = !W; if (W) put($('mpWall'), `<b>${W[0]}</b><p>${W[1]}</p>${wall === 'engelli' ? '<button data-a="wall" data-f="wall">Windows ayarını aç</button>' : ''}`);
    put($('mpP'), o.oyuncular.map((p) => {
      const c = carById(p.araba), hex = (c.paints[p.renk] ?? c.paints[0])[1], it = p.id === me.id, go = here && !it && p.turda && o.ayar.mode === 'gezi', b = (a, t) => `<button data-a="${a}:${p.id}" data-f="${a}${p.id}">${t}</button>`;
      return `<li class="${p.hazir || p.id === o.yonetici ? 'ok' : ''}${p.bagli ? '' : ' off'}" style="--c:${hex}"><img src="cards/${c.id}.webp" alt=""><div><b>${esc(p.ad)}${it ? ' <small>sen</small>' : ''}</b><span>${esc(c.brand)} ${esc(c.name)}</span></div><div class="st"><span>${state(p, o)}</span><em data-ping="${p.id}"></em></div>${go ? b('visit', 'Yanına git') : ''}${boss && !it ? `<button data-a="more:${p.id}" data-f="more${p.id}" aria-expanded="${more === p.id}">Yönet</button>` : ''}${boss && !it && more === p.id ? `<div class="adm">${b('give', 'Yönetici yap')}${b('mute', p.sus ? 'Sesini aç' : 'Sustur')}${b('kick', 'Odadan at')}${b('ban', 'Yasakla')}</div>` : ''}</li>`;
    }).join('') + (o.oyuncular.length < o.max ? `<li class="free">${o.max - o.oyuncular.length} kişilik yer var</li>` : '')); for (const p of o.oyuncular) { const e = $('mpP').querySelector(`[data-ping="${p.id}"]`), t = p.ping >= 0 && p.id !== o.yonetici ? `${p.ping} ms` : ''; if (e && e.textContent !== t) e.textContent = t; }
    settings(o.ayar, o.max, boss && !run); set('mpSh', boss ? (run ? 'Oda ayarları (tur sürerken değişmez)' : 'Oda ayarları') : 'Oda ayarları (yönetici seçer)');
    const wait = o.oyuncular.filter((p) => !p.hazir && p.id !== o.yonetici && p.bagli), late = o.asama === 'tur' && o.ayar.mode === 'gezi' && !me.turda, B = []; let t = '', note = '';
    if (here) { B.push(['drop', 'Turdan çık']); if (boss) { if (!['gezi'].includes(o.ayar.mode)) B.push(['end', 'Turu bitir']); B.push(['all', 'Herkesi odaya topla']); } }
    else if (late) t = 'Geziye katıl'; else if (run) note = 'Tur sürüyor. Bitince sıradaki tura katılırsın.'; else if (o.asama === 'sonuc' && !boss) { t = me.hazir ? 'Hazırsın' : 'Hazırım'; note = 'Yeni turu yönetici başlatır.'; } else if (boss) { t = 'Başlat'; note = o.oyuncular.length < 2 ? `Arkadaşın Makas’ı açıp “Birlikte” bölümünden odana katılsın. Kod: ${o.kod}` : wait.length ? `Henüz hazır değil: ${wait.map((p) => p.ad).join(', ')}` : 'Herkes hazır.'; if (wait.length && performance.now() - (mp.waiting ?? -1e9) < 60000) B.push(['force', 'Beklemeden başlat']); } else { t = me.hazir ? 'Hazırsın' : 'Hazırım'; note = me.hazir ? 'Yönetici başlatınca yola çıkılır.' : 'Aracını Garaj’dan seç, sonra hazır ol.'; }
    if (boss && !here) { B.push(['lock', o.kilit ? 'Odanın kilidini aç' : 'Odayı kilitle']); if (run) B.push(['all', 'Herkesi odaya topla']); } B.push(['leave', mp.own ? 'Odayı kapat' : 'Odadan ayrıl']);
    put($('mpF'), `${t && menu ? `<button class="go" data-a="go" data-f="go" aria-pressed="${!boss && me.hazir}">${t}</button>` : ''}<p>${esc(note)}</p><div>${B.map(([a, n]) => `<button data-a="${a}" data-f="${a}">${n}</button>`).join('')}</div>`);
  }
  function talk() { const L = $('mpLog'), stay = L.scrollHeight - L.scrollTop - L.clientHeight < 40; if (put(L, mp.log.map((l) => (l.sys ? `<p class="sys">${esc(l.x)}</p>` : `<p><b>${esc(l.ad)}</b>${esc(l.x)}</p>`)).join('')) && stay) L.scrollTop = 1e6; }
  function outside() {
    settings(own, own.max, true); set('mpSh', 'Oda ayarları'); const same = (r) => r.surum === VERSION; $('mpGoH').disabled = !!busy; set('mpGoH', busy === 'host' ? 'Oda açılıyor…' : 'Odayı kur'); $('mpAsk').hidden = !(ask?.tried); $('mpErr').hidden = !(err || mp.note); set('mpErr', err || mp.note);
    put($('mpR'), list.length ? list.map((r, i) => `<li><button data-a="join:${i}" data-f="j${esc(r.ip)}${esc(r.kod)}" ${busy || r.kilit || r.kisi >= r.max || !same(r) ? 'disabled' : ''}><b>${esc(r.ad)}</b><em>${r.kisi}/${r.max}</em><span>${GAMES[r.mode]?.t ?? ''}${r.mode !== 'park' && ZONES[r.zone] ? ', ' + ZONES[r.zone].name : ''}</span><small>${!same(r) ? `sürüm ${esc(r.surum)}` : r.kilit ? 'kilitli' : r.kisi >= r.max ? 'dolu' : RUN.includes(r.asama) ? 'yolda' : r.sifreli ? 'şifreli' : 'bekliyor'}</small></button></li>`).join('') : `<li class="free">${busy === 'join' ? 'Bağlanılıyor…' : seen ? 'Ağda açık oda yok. Arkadaşın oda kurunca burada görünür.' : 'Ağdaki odalar aranıyor…'}</li>`);
  }
  function draw(what) { const o = mp.room; if (what === 'log') return talk(); root.classList.toggle('in', !!o); $('mpTab').textContent = o ? `Birlikte ${o.oyuncular.length}/${o.max}` : 'Birlikte'; document.body.classList.toggle('room', !!o); if (o && !mp.me) return; if (o) { inside(o); talk(); } else { more = 0; outside(); } }
  put($('mpQ'), QUICK.map((q, i) => `<button type="button" data-a="quick:${i}" data-f="q${i}">${q}</button>`).join('')); mp.draw = draw; draw(); look();
  return { draw, shown: () => { clearTimeout(scan); look(); draw(); } };
}
