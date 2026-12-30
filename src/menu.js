// Everything on glass: the garage, modes, workshop, settings and the pause screen. One set of panes, a sliding tab bar, and a
// picture or the live car behind them.
import { ZONES, PARK } from './road.js';
import { TUNES, STOCK, tuned, clock, dyno } from './tune.js';
import { GFX, PRESET } from './gfx.js';
import { CARS, BRANDS, MAKER } from './cars.js';
import { WEATHER } from './world.js';
import { SET, SETB, MODE_TEXT, KEYS, PADS, TIPS } from './options.js';
import { CREDITS } from './credits.js';

const $ = (id) => document.getElementById(id), body = document.body, nf = (v, d = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }), n0 = (v) => Math.round(v).toLocaleString('tr-TR'), cl = (v, a, b) => Math.min(b, Math.max(a, v));
export const GAMES = {
  makas: { t: 'Trafikte makas', d: 'Araçların dibinden geç, seriyi bozma.' },
  time: { t: 'İki dakika', d: '120 saniyede toplayabildiğin kadar puan.' },
  tour: { t: 'Serbest gezi', d: 'Bütün haritalar uç uca. Skor, hasar, süre yok.' },
  free: { t: 'Boş yol', d: 'Trafik yok, yol senin.' },
  drag: { t: 'Kalkış', d: '0–100, 100–200 ve 400 metre.' },
  drift: { t: 'Otoparkta gösteri', d: 'Geniş boş alan: yanlama ve lastik dumanı.' },
};
const PLACE = {
  highway: 'Tarlalar ve dinlenme tesisi', bridge: 'Boğaz, iki yakada şehir', city: 'Gökdelenlerin arasında', rain: 'Çam ormanı, kaygan yol', osman: 'Körfez ve yük gemileri', bolu: 'Dağ yolu, uçurum viyadükleri', ova: 'Bozkır ve kavaklar',
  a9: 'Hız sınırı yok, rüzgâr türbinleri', a7: 'Tepeler, derin vadi viyadükleri', a5: 'Frankfurt kuleleri', park: 'Trafik yok, gösteri alanı', uludag: 'Karlı, iki şeritli dağ yolu',
};
const GROUPS = [['Kar', ['uludag']], ['Anadolu', ['osman', 'bolu', 'ova']], ['İstanbul', ['highway', 'bridge', 'city', 'rain']], ['Almanya', ['a9', 'a7', 'a5']], ['Kapalı alan', ['park']]];
export const TRAFFIC = [[0, 'Kapalı'], [0.65, 'Seyrek'], [1, 'Normal'], [1.35, 'Yoğun']];
const nameOf = (z) => (z === 'park' ? PARK : ZONES[z]).name, wxName = (w) => WEATHER.find((q) => q[0] === w)?.[1] ?? '';
export const ICON = {
  auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.4 2"/>', day: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.4 5.4l1.8 1.8M16.8 16.8l1.8 1.8M5.4 18.6l1.8-1.8M16.8 7.2l1.8-1.8"/>',
  sunset: '<path d="M2.5 18.5h19M6.6 15a5.4 5.4 0 0 1 10.8 0M12 3.6v3M4 9.6l2 1.4M20 9.6l-2 1.4"/>', night: '<path d="M19.6 14.4A8.2 8.2 0 1 1 9.6 4.4a6.6 6.6 0 0 0 10 10z"/>', rain: '<path d="M7 14.5a4 4 0 0 1 .4-8 5.2 5.2 0 0 1 9.8 1.2 3.5 3.5 0 0 1-.3 6.8zM8.6 17.4l-1.2 3M12.6 17.4l-1.2 3M16.6 17.4l-1.2 3"/>',
  snow: '<path d="M12 2.8v18.4M4 7.4l16 9.2M20 7.4 4 16.6M9.6 4.4 12 6.6l2.4-2.2M9.6 19.6l2.4-2.2 2.4 2.2"/>',
};
// ready-made software packages
const PACK = [
  ['Orijinal', {}], ['Günlük Stage 1', { st: 1, pop: 2, tcu: 1, gas: 1 }], ['Pop & bang', { st: 1, pop: 3, ex: 1, hard: 1, tcu: 1, gas: 1 }],
  ['Stage 2 tam paket', { st: 2, pop: 3, ex: 2, hard: 1, tcu: 1, gas: 1, fuel: 1, vmax: 1 }], ['Canavar', { st: 3, pop: 4, ex: 3, hard: 1, tcu: 2, gas: 2, fuel: 2, vmax: 1, rev: 1 }],
];
// a list of settings with one row of buttons each. items: {id, t, o: [[value, name, description]]}
export function segs(el, items, get, set) {
  const hold = document.activeElement?.dataset?.k; el.innerHTML = items.map((s) => { const v = get(s.id), cur = s.o.find((o) => o[0] === v) ?? s.o[0]; return `<li><div><b>${s.t}</b><p>${cur[2]}</p></div><div class="seg" role="group" aria-label="${s.t}">${s.o.map(([q, n], i) => `<button data-k="${s.id}-${i}" data-s="${s.id}" data-i="${i}" aria-pressed="${q === cur[0]}">${n}</button>`).join('')}</div></li>`; }).join('');
  el.querySelectorAll('button').forEach((b) => (b.onclick = () => set(b.dataset.s, items.find((q) => q.id === b.dataset.s).o[+b.dataset.i][0]))); if (hold) el.querySelector(`[data-k="${hold}"]`)?.focus();
}
// draws a row of choices once and afterwards only moves the mark, so that nothing loses its focus
export function pick(el, o, v, set, html = ([, n]) => n) { const key = o.map((q) => q[0]).join('|'); if (el.dataset.key !== key) { el.dataset.key = key; el.innerHTML = o.map((q, i) => `<button data-i="${i}">${html(q)}</button>`).join(''); } el.querySelectorAll('button').forEach((b) => { const q = o[+b.dataset.i][0]; b.setAttribute('aria-pressed', q === v); b.onclick = () => set(q); }); }

// X: what the screens may ask of the game, see main.js
export function Menu(X) {
  const img = (k) => `shots/${k}.webp`; let tab = 'gar', kind = X.car().bike ? 'bike' : 'car', brand = '', part = 'drive', setAt = '';
  const TABS = { menu: ['gar', 'mode', 'mp', 'tune', 'set'], pause: ['rest', 'mp', 'tune', 'set'] }, list = () => (TABS[body.dataset.state] ?? TABS.menu).filter((t) => t !== 'mp' || body.dataset.state !== 'pause' || body.dataset.mp);
  const stageName = (c, t) => (Object.keys(STOCK).every((k) => t[k] === STOCK[k]) ? 'Orijinal yazılım' : [t.st ? `Stage ${t.st}` : 'Stok güç', t.pop === 4 ? 'anti-lag' : t.pop > 1 ? 'pop & bang' : ''].filter(Boolean).join(', '));

  function blob() { const b = $('tabs').querySelector(`[data-tab="${tab}"]`); if (!b?.offsetWidth) return; const s = $('blob').style; s.width = b.offsetWidth + 'px'; s.transform = `translateX(${b.offsetLeft}px)`; }
  new MutationObserver(() => requestAnimationFrame(blob)).observe(body, { attributes: true, attributeFilter: ['class'] });
  function show(t, focus = true) {
    const l = list(); if (!l.includes(t)) t = l[0]; const dir = Math.sign(l.indexOf(t) - l.indexOf(tab)) || 1, old = tab; tab = t; body.dataset.tab = t; $('ui').style.setProperty('--dir', dir);
    $('tabs').querySelectorAll('button').forEach((b) => { b.hidden = !l.includes(b.dataset.tab); b.setAttribute('aria-current', b.dataset.tab === t); }); document.querySelectorAll('.pane').forEach((p) => { const on = p.dataset.pane === t; p.classList.toggle('on', on); p.classList.toggle('off', !on && p.dataset.pane === old && old !== t); p.inert = !on; });
    blob(); draw(); backdrop(); X.moved(t);
    if (focus && body.classList.contains('pad')) requestAnimationFrame(first);
  }
  const step = (d) => { const l = list(); show(l[(l.indexOf(tab) + d + l.length) % l.length]); };
  function first() { const p = document.querySelector('.pane.on'); (p?.querySelector('#garL [aria-current=true], #gModes [aria-pressed=true], #setN [aria-current=true], .go:not(:disabled)') ?? p?.querySelector('button:not(:disabled)'))?.focus({ preventScroll: false }); }
  // the picture behind the modes fades from map to map
  let bi = 0, bsrc = ''; function backdrop() { const on = tab === 'mode' && body.dataset.state === 'menu', s = X.sel, z = s.mode === 'drift' ? 'park' : s.zone; $('back').classList.toggle('on', on); if (!on) return; const src = img(z); $('back').dataset.wx = s.wx; if (src === bsrc) return; bsrc = src; const [a, b] = $('back').children, im = bi ? a : b, ot = bi ? b : a; bi ^= 1; im.onload = () => { im.className = 'on'; ot.className = ''; }; im.src = src; }

  // ---- garage --------------------------------------------------------------------------------------------------------
  function gar() {
    const c = X.car(), r = X.ride(), z = clock(r).z100; $('sBrand').textContent = [c.brand, c.code, c.year].filter(Boolean).join('  '); $('sName').textContent = c.name; $('sName').className = c.name.length > 11 ? 'long' : ''; $('sSoul').textContent = c.feel.soul;
    $('sNums').innerHTML = [[r.hp, 'beygir'], [n0(r.nm), 'Nm'], [z ? nf(z) : '–', 'sn, 0–100']].map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('');
    const b = c.bike, bar = (t, v, q) => `<div><dt>${t}</dt><dd><i style="--q:${cl(q, 0.04, 1).toFixed(3)}"></i><b>${v}</b></dd></div>`, wh = clock(r).lift; $('sBars').innerHTML = bar('Son hız', `${c.top} km/sa`, c.top / 350) + bar('Ağırlık', `${n0(c.m)} kg`, b ? c.m / 300 : c.m / 2700) + bar('Beygir / ton', n0(r.hp / c.m * 1000), r.hp / c.m / (b ? 1.2 : 0.45)) + (b ? bar('Ön kaldırma', ['Zor', 'Orta', 'Kolay', 'Tetikte'][cl(Math.floor((r.nm * c.gears[0] * c.final / c.m - 3) / 1.3), 0, 3)], (r.nm * c.gears[0] * c.final / c.m - 2) / 9) : bar('Arkayı atma', ['Zor', 'Orta', 'Kolay', 'Hazır'][cl(Math.floor((c.feel.slide * (1 - c.awd * 0.6) - 0.55) * 5), 0, 3)], (c.feel.slide * (1 - c.awd * 0.6)) / 1.35)); void wh;
    const P = $('paints'), k = c.id; if (P.dataset.k !== k) { P.dataset.k = k; P.innerHTML = c.paints.map(([n, hex], i) => `<button role="radio" data-i="${i}" title="${n}" aria-label="${n}" style="--c:${c.id === 'm5' && i === 0 ? '#5d6267' : hex}"></button>`).join(''); P.querySelectorAll('button').forEach((q) => (q.onclick = () => { X.setPaint(+q.dataset.i); gar(); })); } P.querySelectorAll('button').forEach((q) => q.setAttribute('aria-checked', +q.dataset.i === X.paint()));
    const bikes = CARS.some((q) => q.bike); pick($('kindS'), bikes ? [['car', 'Arabalar'], ['bike', 'Motorlar']] : [['car', 'Arabalar']], kind, (v) => { kind = v; brand = ''; gar(); $('garL').scrollLeft = 0; });
    const all = CARS.filter((q) => !!q.bike === (kind === 'bike')), br = BRANDS.filter((q) => all.some((e) => MAKER(e) === q)); pick($('brandS'), [['', 'Hepsi'], ...br.map((q) => [q, q])], brand, (v) => { brand = v; gar(); $('garL').scrollLeft = 0; });
    const l = all.filter((q) => !brand || MAKER(q) === brand), key = kind + brand + l.length; if ($('garL').dataset.k !== key) { $('garL').dataset.k = key; $('garL').innerHTML = l.map((q, i) => `<li style="--i:${Math.min(i, 12)}"><button value="${q.id}"><img src="cards/${q.id}.webp" alt="" loading="lazy" width="320" height="180"><span><small>${q.brand}</small><b>${q.name}</b></span><em>${q.hp} bg</em></button></li>`).join(''); $('garL').querySelectorAll('button').forEach((q) => (q.onclick = () => X.choose(q.value))); setTimeout(() => $('garL').querySelector('[aria-current=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }), 30); }
    $('garL').querySelectorAll('button').forEach((q) => q.setAttribute('aria-current', q.value === c.id)); ticket();
  }
  function ticket() { const M = X.together(); if (M) { const z = M.mode === 'park' ? 'park' : M.zone, p = img(z); if ($('tkI').getAttribute('src') !== p) $('tkI').src = p; $('tkMode').textContent = M.t; $('tkZone').textContent = nameOf(z); $('tkWx').textContent = M.note; return; } const s = X.sel, z = s.mode === 'drift' ? 'park' : s.zone; const p = img(z); if ($('tkI').getAttribute('src') !== p) $('tkI').src = p; $('tkMode').textContent = GAMES[s.mode].t; $('tkZone').textContent = s.mode === 'tour' ? `${nameOf(z)} ve ötesi` : nameOf(z); $('tkWx').textContent = s.wx === 'auto' ? '' : wxName(s.wx); }
  // ---- modes ---------------------------------------------------------------------------------------------------------
  const wx = (el, after) => pick(el, WEATHER, X.sel.wx, (v) => { X.setWx(v); after?.(); }, ([k, n]) => `<svg viewBox="0 0 24 24">${ICON[k]}</svg>${k === 'auto' ? 'Haritanın' : n}`);
  function modes() {
    const s = X.sel, z = s.mode === 'drift' ? 'park' : s.zone; pick($('gModes'), Object.entries(GAMES).map(([k, g]) => [k, g]), s.mode, (k) => X.setSel({ mode: k }), ([k, g]) => `<img src="${img('m-' + k)}" alt=""><span><b>${g.t}</b><small>${g.d}</small></span>`);
    const L = $('zonL'); if (!L.dataset.k) { L.dataset.k = 1; L.innerHTML = GROUPS.map(([g, l]) => `<div class="grp" style="--n:${l.length}"><h3>${g}</h3><div>${l.map((q, i) => `<button value="${q}" style="--i:${i}"><img src="${img(q)}" alt="" loading="lazy"><span><b>${nameOf(q)}</b><small>${PLACE[q]}</small></span></button>`).join('')}</div></div>`).join(''); L.querySelectorAll('button').forEach((b) => (b.onclick = () => { const q = b.value; X.setSel(q === 'park' ? { mode: 'drift' } : { zone: q, ...(X.sel.mode === 'drift' && { mode: 'makas' }) }); })); }
    L.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.value === z)); const no = ['drift', 'drag', 'free'].includes(s.mode); pick($('trafS'), TRAFFIC, no ? 0 : s.traf, (v) => X.setSel({ traf: v })); $('trafS').querySelectorAll('button').forEach((b) => (b.disabled = no)); wx($('wxS'), modes); backdrop();
  }
  function rest() { const M = !!X.together(), no = M || X.quiet(); $('pHava').hidden = M; $('pRoom').hidden = !M; $('pRe').textContent = M ? 'Yola dön' : 'Baştan başla'; $('pMenu').textContent = M ? 'Turdan çık' : 'Ana ekran'; $('pTraf').hidden = no; pick($('pTrafS'), TRAFFIC, X.sel.traf, (v) => { X.setSel({ traf: v }); X.easy(); }); wx($('pWx')); }
  // ---- workshop ------------------------------------------------------------------------------------------------------
  function tune() {
    const c = X.car(), t = { ...STOCK, ...X.tune() }, r = tuned(c, t), a = clock(tuned(c, STOCK)), b = clock(r); $('tunT').textContent = `${c.brand} ${c.name}`;
    const packs = PACK.map((q, i) => [i, q[0]]).filter(([, n]) => !(c.ev && n === 'Pop & bang')), at = packs.find(([i]) => { const w = { ...STOCK, ...PACK[i][1] }; return TUNES(c).every((q) => t[q.id] === (q.o.some((z) => z[0] === w[q.id]) ? w[q.id] : STOCK[q.id])); }); pick($('tunP'), packs, at?.[0], (i) => { const v = PACK[i][1], o = {}; for (const T of TUNES(c)) if (v[T.id] !== undefined && T.o.some((z) => z[0] === v[T.id])) o[T.id] = v[T.id]; X.setTune(o); tune(); });
    segs($('tunL'), TUNES(c), (k) => t[k], (k, v) => { X.setTune({ ...X.tune(), [k]: v }); tune(); });
    const row = (n, x, y, u, d = 1) => `<tr><th>${n}</th><td>${x === undefined ? '–' : nf(x, d)}</td><td>${y === undefined ? '–' : nf(y, d)} ${u}</td></tr>`;
    $('tunD').innerHTML = `<h2>${stageName(c, t)}</h2>${dyno(c, r)}<p class="key"><i class="k0"></i>orijinal <i class="k1"></i>şu an <i class="k2"></i>tork</p><table><thead><tr><th></th><td>Orijinal</td><td>Şu an</td></tr></thead><tbody>${row('Güç', c.hp, r.hp, 'beygir', 0)}${row('Tork', c.nm, r.nm, 'Nm', 0)}${row('0–100', a.z100, b.z100, 'sn')}${row('100–200', a.h12, b.h12, 'sn')}${row('400 metre', a.quarter?.[0], b.quarter?.[0], 'sn')}${row('Son hız', a.top, b.top, 'km/sa', 0)}</tbody></table>`;
  }
  // ---- settings ------------------------------------------------------------------------------------------------------
  const PARTS = [['drive', 'Sürüş ve güvenlik'], ['gfx', 'Görüntü'], ['ctl', 'Kontroller'], ['snd', 'Ses ve titreşim'], ['ver', 'Sürüm'], ['cred', 'Künye']];
  function set() {
    const N = $('setN'); if (!N.children.length) { N.innerHTML = PARTS.map(([k, n]) => `<button value="${k}">${n}</button>`).join(''); N.querySelectorAll('button').forEach((b) => (b.onclick = () => { part = b.value; set(); })); } N.querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', b.value === part));
    const B = $('setB'), c = X.car(), fresh = setAt !== part + (c.bike ? 'b' : 'c'); setAt = part + (c.bike ? 'b' : 'c'); if (fresh) { B.scrollTop = 0; B.innerHTML = { drive: '<h2>Sürüş ve güvenlik</h2><div id="setM" role="group" aria-label="Sürüş modu"></div><ul id="setL" class="rows"></ul>', gfx: '<h2>Görüntü</h2><div class="pack" id="gfxP" role="group" aria-label="Hazır ayar"></div><p class="note" id="gfxN"></p><ul id="gfxL" class="rows"></ul>', ctl: '', snd: '<h2>Ses ve titreşim</h2><label class="vol"><span>Ses</span><input id="vol" type="range" min="0" max="1" step="0.05"></label><ul id="sndL" class="rows"></ul>', ver: '<div id="verB"></div>', cred: '' }[part]; B.getAnimations().forEach((a) => a.cancel()); B.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.25,1)' }); }
    if (part === 'drive') { const o = X.opt(); pick($('setM'), Object.entries(X.modes), o.mode, (k) => { X.setMode(k); set(); }, ([k, m]) => `<b>${m.name}</b><small>${MODE_TEXT[c.bike ? k + 'B' : k]}</small>`); segs($('setL'), c.bike ? SETB : SET, (k) => o[k], (k, v) => { X.setOpt(k, v); set(); }); }
    else if (part === 'gfx') { const p = X.preset(), v = X.gfx(); pick($('gfxP'), Object.entries(PRESET).map(([k, q]) => [k, q.t]), p, (k) => { X.setPreset(k); set(); }); $('gfxN').textContent = PRESET[p]?.d ?? 'Kendi ayarın. Hazır ayarlardan birine basınca hepsi değişir.'; segs($('gfxL'), GFX, (k) => v[k], (k, q) => { X.setGfx(k, q); set(); }); }
    else if (part === 'ctl') { if (fresh) { const bk = CARS.some((q) => q.bike), say = (s) => (bk ? s : s.replace('Arabada el freni, motorda ön kaldırma', 'El freni').replace(', motorda yatma', '')), T = (h, l) => `<div><h3>${h}</h3><dl>${l.map(([a, b]) => `<dt>${a.split(' ').map((q) => `<kbd>${q}</kbd>`).join('')}</dt><dd>${say(b)}</dd>`).join('')}</dl></div>`; B.innerHTML = `<h2>Kontroller</h2><div id="padT" class="padt" aria-live="off"><b></b><p></p><div><span>Fren</span><i></i><span>Gaz</span><i></i><span>Yön</span><i class="c"></i></div></div><div class="ctl">${T('ROG Ally ve oyun kolu', PADS)}${T('Klavye', KEYS)}</div>${TIPS.filter(([a]) => bk || !a.startsWith('Motorda')).map(([a, b]) => `<h3>${a}</h3><p>${b}</p>`).join('')}`; tester(); } }
    else if (part === 'snd') { $('vol').value = X.vol(); $('vol').oninput = (e) => X.setVol(+e.target.value); segs($('sndL'), [{ id: 'rumble', t: 'Titreşim', o: [[1, 'Açık', 'Kol çarpmada, kaymada ve devir kesicide titrer.'], [0, 'Kapalı', 'Titreşim yok.']] }], (k) => X.opt()[k], (k, v) => { X.setOpt(k, v); set(); }); }
    else if (part === 'ver') version();
    else if (fresh) B.innerHTML = `<h2>Künye</h2><p>3B modeller Sketchfab’da CC BY 4.0 ile paylaşılmış çalışmalardır. Oyun için sadeleştirildi, yeniden boyandı ve düzenlendi. Marka adları sahiplerine aittir, oyunun bu markalarla bir bağı yoktur.</p><ul class="cred">${CREDITS.map(([a, b, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${a}</a>, ${b}</li>`).join('')}</ul>`;
  }
  // shows live what the game receives from the controller
  const BN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', '⧉', '☰', 'L3', 'R3', '▲', '▼', '◀', '▶'];
  function tester() {
    const el = $('padT'); if (!el || part !== 'ctl' || tab !== 'set') return; const p = X.pad(), [b, t, d] = el.children, i = d.querySelectorAll('i'); b.textContent = p.id ? 'Kol bağlı' : 'Kol görünmüyor'; const dn = BN.filter((_, k) => p.down[k]);
    t.textContent = !p.id ? 'ROG Ally’de Armoury Crate’i aç, kumanda modunu Gamepad yap, sonra bir tuşa bas. Masaüstü modunda tetikler fare tuşu gibi çalışır.' : dn.length ? 'Basılan: ' + dn.join(' ') : 'Tuşlara ve tetiklere basıp dene.'; i[0].style.setProperty('--v', p.brake); i[1].style.setProperty('--v', p.gas); i[2].style.setProperty('--v', p.x); requestAnimationFrame(tester);
  }
  function version() { const v = X.ver(), el = $('verB'); if (!el) return; el.innerHTML = `<h2>Sürüm ${v.v}</h2><p>${v.text}</p>${v.can ? '<ul id="verL" class="rows"></ul><button id="verGo" class="go">Şimdi denetle</button>' : ''}`; if (v.can) { segs($('verL'), [{ id: 'up', t: 'Otomatik güncelleme', o: [[1, 'Açık', 'Oyun açılırken yeni sürüm varsa kendi indirir, kurar ve yeniden açılır.'], [0, 'Kapalı', 'Yeni sürüm yalnızca sen isteyince kurulur.']] }], () => v.auto, (k, q) => X.setAuto(q).then(version)); $('verGo').textContent = v.next ? `Sürüm ${v.next}’i kur` : 'Şimdi denetle'; $('verGo').onclick = () => X.check().then(version); } }

  const draw = () => ({ gar, mode: modes, tune, set, rest, mp: X.lobby })[tab](), tiles = () => { if (['menu', 'pause'].includes(body.dataset.state)) draw(); };
  $('tabs').querySelectorAll('button').forEach((b) => (b.onclick = () => show(b.dataset.tab))); document.querySelectorAll('[data-go]').forEach((b) => (b.onclick = X.go)); addEventListener('resize', blob); document.fonts?.ready.then(blob);
  // panes lean a little towards the pointer, the light on the glass follows it
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { const s = $('ui').style; s.setProperty('--mx', (e.clientX / innerWidth - 0.5).toFixed(3)); s.setProperty('--my', (e.clientY / innerHeight - 0.5).toFixed(3)); } }, { passive: true });
  return { tiles, show, step, first, version, stageName, get tab() { return tab; }, open(t, p) { if (p) part = p; const c = X.car(); kind = c.bike ? 'bike' : 'car'; show(t, false); }, kindOf(c) { const k = c.bike ? 'bike' : 'car'; if (k !== kind) { kind = k; brand = ''; } } };
}
