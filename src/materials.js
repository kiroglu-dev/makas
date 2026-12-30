import * as THREE from 'three';
import { U, patch, COMMON, SINK, keepAlpha } from './env.js';
import { MED, EDGE_L, EDGE_R } from './road.js';

const f1 = (x) => x.toFixed(3);
export let T = {}, M = {};
export const FACADE = {}; // shader of the building fronts, shared with the instanced houses
// tufts of grass, seed heads and a few flowers, drawn once at start (4 x 2 cells)
function tuftTex() {
  const t = canvasTex(1024, 512, (g) => { g.clearRect(0, 0, 1024, 512); for (let k = 0; k < 8; k++) { const ox = (k % 4) * 256, oy = (k >> 2) * 256; g.save(); g.beginPath(); g.rect(ox + 3, oy + 3, 250, 253); g.clip(); const n = 120, tall = k >= 4;
    for (let i = 0; i < n; i++) { const u = i / n, x = ox + 128 + (Math.random() - 0.5) * 150, h = (tall ? 120 : 70) + Math.random() * (tall ? 118 : 120), bend = (Math.random() - 0.5) * 110 + (x - ox - 128) * 0.35, w = 1.6 + Math.random() * 3.2, dry = Math.random() < 0.28, l = 26 + u * 34, hue = dry ? 44 + Math.random() * 10 : 72 + Math.random() * 26; const X = x + bend, Y = oy + 256 - h; const q = g.createLinearGradient(0, oy + 256, 0, Y); q.addColorStop(0, `hsl(${hue},${dry ? 34 : 40}%,${l * 0.45}%)`); q.addColorStop(1, `hsl(${hue},${dry ? 42 : 46}%,${l + (dry ? 14 : 4)}%)`); g.fillStyle = q; g.beginPath(); g.moveTo(x - w, oy + 257); g.quadraticCurveTo(x - w * 0.8 + bend * 0.2, oy + 256 - h * 0.6, X, Y); g.quadraticCurveTo(x + w * 0.8 + bend * 0.2, oy + 256 - h * 0.6, x + w, oy + 257); g.fill();
      if (tall && Math.random() < 0.3) { g.fillStyle = `hsl(${40 + Math.random() * 12},38%,${48 + Math.random() * 18}%)`; g.beginPath(); g.ellipse(X, Y + 8, 3, 13, bend * 0.006, 0, 7); g.fill(); } else if (k === 3 && Math.random() < 0.09) { g.fillStyle = Math.random() < 0.5 ? '#e9e4c8' : '#e2b52a'; g.beginPath(); g.arc(X, Y, 5.5, 0, 7); g.fill(); } } g.restore(); } }, true); t.premultiplyAlpha = true; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; return t;
}
const load = (l, url, srgb, rep = true) => new Promise((ok, no) => l.load(url, (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; ok(t); }, undefined, no));

function canvasTex(w, h, draw, srgb = false) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
// tileable value noise (rgba = 4 octaves) and a tileable water normal map
function noiseTex(n = 256) {
  const d = new Uint8Array(n * n * 4); const lat = []; for (let k = 0; k < 4; k++) { const m = 8 << k, a = new Float32Array(m * m); for (let i = 0; i < a.length; i++) a[i] = Math.random(); lat.push([m, a]); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 4; k++) { const [m, a] = lat[k], fx = x / n * m, fy = y / n * m, i = fx | 0, j = fy | 0; let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const g = (p, q) => a[(q % m) * m + (p % m)]; d[(y * n + x) * 4 + k] = 255 * ((g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
function waveTex(n = 256) {
  const H = new Float32Array(n * n), W = []; for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, k = 2 + Math.random() ** 1.7 * 22, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k); W.push([kx, ky, Math.random() * 6.283, 1 / (Math.hypot(kx, ky) + 1)]); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let h = 0; for (const [a, b, p, m] of W) h += Math.sin((a * x + b * y) / n * 6.28318 + p) * m; H[y * n + x] = h; }
  const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = (a, b) => H[((b + n) % n) * n + (a + n) % n]; const dx = (q(x - 1, y) - q(x + 1, y)) * 1.5, dy = (q(x, y - 1) - q(x, y + 1)) * 1.5, l = 1 / Math.hypot(dx, dy, 1), o = (y * n + x) * 4; d[o] = 127.5 + 127.5 * dx * l; d[o + 1] = 127.5 + 127.5 * dy * l; d[o + 2] = 127.5 + 127.5 * l; d[o + 3] = 128 + 60 * H[y * n + x]; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

// ---- road signs -------------------------------------------------------------------------------------------------
export const SIGN = {};
function signTex() {
  const W = 2048, H = 2816, GR = '#00693c', BL = '#0b4aa2', DE = '#00479a';
  return canvasTex(W, H, (g) => {
    g.fillStyle = '#777'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
    const cell = (name, x, y, w, h, fn) => { SIGN[name] = [(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
    const board = (col) => (w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 18); g.stroke(); };
    const txt = (s, x, y, size, al = 'left', col = '#fff', wt = 700) => { g.fillStyle = col; g.font = `${wt} ${size}px "Overpass","Segoe UI",Arial,sans-serif`; g.textAlign = al; g.fillText(s, x, y); };
    const arrow = (x, y, s, r) => { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, -s * 0.1); g.lineTo(s * 0.24, -s * 0.22); g.lineTo(s * 0.24, s); g.lineTo(-s * 0.24, s); g.lineTo(-s * 0.24, -s * 0.22); g.lineTo(-s * 0.72, -s * 0.1); g.fill(); g.restore(); };
    const shield = (s, x, y, col = GR) => { g.fillStyle = '#fff'; g.beginPath(); if (col === DE) { g.moveTo(x + 14, y); g.lineTo(x + 90, y); g.lineTo(x + 104, y + 27); g.lineTo(x + 90, y + 54); g.lineTo(x + 14, y + 54); g.lineTo(x, y + 27); g.closePath(); } else g.roundRect(x, y, 104, 54, 10); g.fill(); txt(s, x + 52, y + 29, 38, 'center', col, 800); };
    const big = (name, i, col, l1, l2, rot, sh) => cell(name, (i % 3) * 640, Math.floor(i / 3) * 256 + (i > 8 ? 256 : 0), 640, 256, (w, h) => { board(col)(w, h); txt(l1, 40, l2 ? 88 : 128, 72); if (l2) txt(l2, 40, 176, 60); if (rot !== null) arrow(560, 150, 62, rot); if (sh) shield(sh, 500, 26, col); });
    big('ist', 0, GR, 'İSTANBUL', 'Edirne', 0, 'O-7'); big('kopru', 1, GR, 'BOĞAZ KÖPRÜSÜ', '2 km', null, 'O-1'); big('hava', 2, GR, 'Havalimanı', 'Kemerburgaz', 0.785, null);
    big('ank', 3, GR, 'ANKARA', 'İzmit', 0, 'O-4'); big('tunel', 4, GR, 'TÜNEL', '500 m', null, null); big('sehir', 5, BL, 'Şehir Merkezi', 'Levent · Maslak', 0.785, null);
    big('orman', 6, BL, 'Belgrad Ormanı', 'Şile', 0, null); big('park', 7, BL, 'Dinlenme Tesisi', 'P    1500 m', null, null); big('sagdan', 8, GR, 'Yavaş araçlar', 'sağ şeritten', null, null);
    big('osm', 9, GR, 'OSMANGAZİ K.', 'Yalova · Bursa', 0, 'O-5'); big('bursa', 10, GR, 'BURSA', 'İzmir', 0, 'O-5'); big('bolu', 11, GR, 'BOLU', 'Ankara', 0, 'O-4'); big('duzce', 12, GR, 'Düzce', 'Kaynaşlı', 0.785, null); big('boltun', 13, GR, 'BOLU DAĞI', 'Tüneli  2 km', null, 'O-4'); big('anka', 14, GR, 'ANKARA', 'Gerede', 0, 'O-4'); big('esk', 15, GR, 'Eskişehir', 'Konya', 0.785, null); big('hgs', 16, BL, 'HGS', 'Durmadan geçin', null, null);
    big('muc', 17, DE, 'München', 'Ingolstadt', 0, 'A 9'); big('nbg', 18, DE, 'Nürnberg', 'Berlin', 0, 'A 9'); big('ksl', 19, DE, 'Kassel', 'Hannover', 0, 'A 7'); big('wue', 20, DE, 'Würzburg', 'Fulda', 0, 'A 7'); big('ffm', 21, DE, 'Frankfurt', 'a. M.-Mitte', 0, 'A 5'); big('bas', 22, DE, 'Basel', 'Darmstadt', 0, 'A 5'); big('flug', 23, DE, 'Flughafen', 'Messe', 0.785, null); big('ausf', 24, DE, 'Ausfahrt', '1000 m', 0.785, null); big('rast', 25, DE, 'Raststätte', 'P    1500 m', null, null); big('tunelde', 26, DE, 'Tunnel', '500 m', null, null);
    const circ = (name, i, s) => cell(name, i * 256, 768, 256, 256, (w) => { g.clearRect(0, 0, w, w); g.fillStyle = '#777'; g.fillRect(0, 0, w, w); g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.strokeStyle = '#c4121a'; g.lineWidth = 30; g.beginPath(); g.arc(128, 128, 105, 0, 7); g.stroke(); txt(s, 128, 136, s.length > 2 ? 104 : 126, 'center', '#111', 800); });
    circ('l120', 0, '120'); circ('l90', 1, '90'); circ('l70', 2, '70');
    const low = (name, i, fn) => cell(name, i * 256, 2560, 256, 256, (w) => { g.fillStyle = '#777'; g.fillRect(0, 0, w, w); fn(w); });
    low('l100', 0, () => { g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.strokeStyle = '#c4121a'; g.lineWidth = 30; g.beginPath(); g.arc(128, 128, 105, 0, 7); g.stroke(); txt('100', 128, 136, 104, 'center', '#111', 800); });
    low('ende', 1, () => { g.fillStyle = '#f4f4f0'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.save(); g.clip(); g.strokeStyle = '#222'; g.lineWidth = 7; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-10 + i * 17, 266 + i * 17); g.lineTo(266 + i * 17, -10 + i * 17); g.stroke(); } g.restore(); g.strokeStyle = '#999'; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.stroke(); });
    low('flag', 2, (w) => { g.fillStyle = '#e30a17'; g.fillRect(0, 0, w, w); g.save(); g.scale(1, 1.5); g.fillStyle = '#fff'; g.beginPath(); g.arc(92, 85, 43, 0, 7); g.fill(); g.fillStyle = '#e30a17'; g.beginPath(); g.arc(103, 85, 34, 0, 7); g.fill(); g.fillStyle = '#fff'; g.translate(148, 85); g.beginPath(); for (let i = 0; i < 10; i++) { const a = Math.PI + i * Math.PI / 5, r = i % 2 ? 8.4 : 22; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.restore(); });
    cell('avrupa', 1024, 2560, 640, 256, (w, h) => { board('#a5620a')(w, h); txt('AVRUPA KITASINA', w / 2, 88, 66, 'center'); txt('hoş geldiniz', w / 2, 176, 60, 'center'); });
    low('park0', 3, (w) => { g.fillStyle = BL; g.fillRect(0, 0, w, w); txt('P', 128, 138, 210, 'center', '#fff', 800); });
    cell('eds', 768, 768, 256, 256, (w, h) => { board(BL)(w, h); txt('EDS', 128, 74, 76, 'center'); txt('HIZ KONTROLÜ', 128, 140, 32, 'center'); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(78, 176, 84, 48, 8); g.fill(); g.beginPath(); g.moveTo(162, 190); g.lineTo(188, 178); g.lineTo(188, 222); g.lineTo(162, 210); g.fill(); });
    cell('chev', 1024, 768, 256, 256, (w) => { g.fillStyle = '#c4121a'; g.fillRect(0, 0, w, w); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(60, 20); g.lineTo(130, 20); g.lineTo(210, 128); g.lineTo(130, 236); g.lineTo(60, 236); g.lineTo(140, 128); g.fill(); });
    cell('kaygan', 1280, 768, 256, 256, (w) => { g.fillStyle = '#f3f3ee'; g.fillRect(0, 0, w, w); g.fillStyle = '#c4121a'; g.beginPath(); g.moveTo(128, 14); g.lineTo(246, 232); g.lineTo(10, 232); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(128, 62); g.lineTo(208, 210); g.lineTo(48, 210); g.fill(); txt('~', 128, 178, 100, 'center', '#111', 800); });
    cell('back', 1920, 0, 128, 256, (w, h) => { g.fillStyle = '#8c9093'; g.fillRect(0, 0, w, h); }); cell('ad1', 1536, 768, 512, 256, (w, h) => { const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#111827'); q.addColorStop(1, '#7c1d1d'); g.fillStyle = q; g.fillRect(0, 0, w, h); txt('MAKAS', 256, 112, 118, 'center', '#fff', 900); txt('gaza bas, sakin kal', 256, 200, 40, 'center', '#ffd9a0', 500); });
  }, true);
}

// ---- road surface -------------------------------------------------------------------------------------------------
const ROAD_F = /* glsl */`
uniform sampler2D tA,tA2,tAN,tN; varying vec2 vRd; varying vec2 vRk; float rRough; float rWet; vec2 rSlope;
float band(float x,float w){ float a=max(fwidth(x),.0005); return clamp((w-abs(x))/a+.5,0.,1.)*min(1.,w*2./a*1.0+.0); }
`;
const ROAD_C = /* glsl */`
{
  float s=vRd.y, d=vRd.x; float q=d>${f1(MED)}?d:${f1(2 * MED)}-d; float dist=length(vWP-cameraPosition);
  vec3 a=texture2D(tA,vec2(d,s)/3.).rgb, a2=texture2D(tA2,vec2(d+3.,s)/7.5).rgb; vec4 n=texture2D(tN,vec2(d*.021,s/180.)), n2=texture2D(tN,vec2(d*.13,s/45.));
  float patchy=smoothstep(.56,.62,n.r*.6+n.g*.4)*step(q,7.); vec3 c=mix(a*1.05,a2*.62,clamp(.25+patchy*.55+(n.b-.5)*.5,0.,1.));
  float lp=fract((q+7.)/3.5); float inL=step(-7.,q)*step(q,7.); vec3 lq=(vec3(lp)-vec3(.26,.74,.5))/vec3(.09,.09,.1); lq=exp(-lq*lq); float track=(lq.x+lq.y)*inL; float oil=lq.z*inL;
  { vec4 lw=texture2D(tN,vec2(.31+q*.004,s/2300.)), lm=texture2D(tN,vec2(q*.012+.7,s/420.)); float tone=1.62+.55*(lw.r-.5)+.4*(lm.g-.5); c*=tone*vec3(1.02,1.,.965);
    vec2 pu=vec2((q+7.)/3.5,s/37.+.11); vec2 pi_=floor(pu), pf=fract(pu); vec4 ph=textureLod(tN,(pi_*vec2(29.,17.)+.5)/256.,0.); float on=step(.70,ph.a)*step(-7.,q)*step(q,7.)*(1.-vRk.x)*(1.-vRk.y); vec2 pw=fwidth(pu)+1e-4; vec2 lo=vec2(.03,.12+.3*ph.r), hi=vec2(.97,.55+.4*ph.g); vec2 in2=smoothstep(lo-pw,lo+pw,pf)*(1.-smoothstep(hi-pw,hi+pw,pf)); float patch_=in2.x*in2.y*on; vec2 ed_=min(abs(pf-lo)*vec2(3.5,37.),abs(pf-hi)*vec2(3.5,37.)); c*=1.-.34*patch_; c*=1.-.45*on*in2.x*in2.y*(1.-smoothstep(.02,.07+fwidth(q),min(ed_.x,ed_.y)));
    float me=q-1.4-1.75*sign(q-1.)+(texture2D(tN,vec2(.17,s/64.)).r-.5)*2.6+(texture2D(tN,vec2(.63,s/14.)).g-.5)*.6; float tar=1.-smoothstep(.02,.045+fwidth(q)*.7,abs(me)); c*=1.-.42*tar*step(.60,texture2D(tN,vec2(.77,s/340.)).b)*(1.-vRk.x)*(1.-smoothstep(40.,120.,dist))*(1.-vRk.y);
    if(vRk.y>.5){ float sl=texture2D(tN,vec2(floor(s/5.)*.071,floor((q+7.)/3.5)*.13+.2)).r; vec3 cc=vec3(.235,.226,.205)*(.80+.34*sl)*(.72+1.05*a2.g*2.6); cc*=.86+.28*n2.g; c=cc*(1.-.10*(n.r-.5)); float jt=band(fract(s/5.+.5)*5.-2.5,.012); float jl=max(band(q+3.62,.012),max(band(q-.12,.012),band(q-3.62,.012))); c*=1.-.6*max(jt*(1.-smoothstep(40.,140.,dist)),jl*(1.-smoothstep(60.,160.,dist)))*inL; } }
  c*=1.-.15*track-.20*oil*n2.r; c*=.88+.24*n.r; c*=mix(1.,.78,smoothstep(7.4,8.6,abs(q-.3))*n2.g);
  float cr=abs(n2.a-.5+.35*(n.a-.5)); c*=1.-.45*(1.-smoothstep(.0,.012,cr))*step(.55,n.g)*(1.-smoothstep(15.,60.,dist));
  float seam=band(fract((q+3.5)/7.+.5)*7.-3.5,.012); c*=1.-.35*seam*inL;
  float joint=vRk.x*band(fract(s/45.+.5)*45.-22.5,.16); c=mix(c,vec3(.03),joint);
  // lane paint
  float wear=.72+.28*smoothstep(.25,.6,n2.b+.35*n2.a); float solid=max(band(q+7.05,.10),band(q-7.05,.10)); float w=max(fwidth(s),.001); float ds=mod(s,18.); float dash=clamp((3.-abs(ds-9.))/w+.5,0.,1.); dash=mix(dash,.3333,smoothstep(3.,9.,w));
  float ln=max(max(band(q+3.5,.075),band(q,.075)),band(q-3.5,.075))*dash; float paint=max(solid,ln)*wear; vec3 pc=vec3(.74,.74,.70)*(.86+.2*n2.g)*mix(1.,.6,uNight*(1.-gTun));
  c=mix(c,pc,paint*.93);
  rWet=uWet*(1.-gTun); float pud=smoothstep(.42,.72,n.r*.65+n2.g*.25+track*.22); c*=mix(1.,.52,rWet); rRough=mix(mix(.86,.68,track*.6+oil*.3),.55,paint); rRough=mix(rRough,mix(.34,.07,pud),rWet);
  vec2 bn=texture2D(tAN,vec2(d,s)/3.).xy*2.-1.; bn*=smoothstep(90.,10.,dist)*mix(.9,.22,rWet*(.4+.6*pud));
  if(rWet>.01&&dist<45.){ vec2 rp=vec2(d,s)*5.; vec2 ip=floor(rp), fp=fract(rp)-.5; vec4 hh=texture2D(tN,ip*.013); float ph=fract(uTime*1.6+hh.r*7.+hh.g*3.); vec2 cc=fp-(hh.ba-.5)*.5; float rr=length(cc); float ring=sin((rr-ph*.45)*44.)*exp(-(rr-ph*.45)*(rr-ph*.45)*256.)*(1.-ph); bn+=cc/max(rr,.01)*ring*.55*rWet*smoothstep(45.,12.,dist); }
  // snow: two dark ruts per lane where the wheels run, packed and white between them, deep at the sides
  if(uSnow>0.){ vec4 n3=texture2D(tN,vec2(d*.33,s/3.7)); float nz=n.r*.45+n2.g*.35+n3.r*.2; float rut=clamp(track*1.1,0.,1.)*smoothstep(.18,.55,n2.r*.6+n.b*.4); float sn=uSnow*(1.-gTun)*smoothstep(.22,.62,1.-rut*.92+(nz-.5)*.9); sn=max(sn,uSnow*(1.-gTun)*smoothstep(7.1,8.2,abs(q-.3)));
    c=mix(c*mix(1.,.62,uSnow*(1.-gTun)),vec3(.74,.79,.86)*(.86+.22*nz),sn); rRough=mix(mix(rRough,.66,uSnow*(1.-gTun)*.8),.78,sn); vec2 gr=(texture2D(tN,vec2(d,s)*1.9).rg-.5)*.9+(texture2D(tN,vec2(d*.7,s*.12)).ba-.5)*.8; bn=mix(bn,gr,sn*smoothstep(70.,8.,dist)); }
  rSlope=bn;
  // cat's eyes glow back in the headlights
  float stud=0.; { float sx=fract(s/18.)*18.-1.2; sx=min(abs(sx),18.-abs(sx)); float dx=min(min(abs(q+3.5),abs(q)),min(abs(q-3.5),min(abs(q+7.3),abs(q-7.3)))); vec2 sw=vec2(max(.05,fwidth(q)*.8),max(.06,w*.8)); vec2 sg=vec2(dx,sx)/sw; stud=exp(-dot(sg,sg))*(1.-smoothstep(2.5,6.,w)); } // soft and never thinner than a pixel, so it cannot blink
  c=mix(c,vec3(.32,.30,.25),stud*smoothstep(25.,12.,dist)); totalEmissiveRadiance+=vec3(1.,.93,.75)*stud*min(uHeadI,5000.)*.00016*smoothstep(150.,60.,dist)*smoothstep(9.,30.,dist)*smoothstep(-3.,6.,gRC.x);
  diffuseColor.rgb=c;
}`;

// the car park: old asphalt with bay lines, oil spots and the circles other people left behind
const LOT_C = /* glsl */`
{
  float s=vRd.y, d=vRd.x, ad=abs(d); float dist=length(vWP-cameraPosition); vec2 p=vec2(d,s);
  vec3 a=texture2D(tA,p/3.).rgb, a2=texture2D(tA2,vec2(d+3.,s)/7.5).rgb; vec4 n=texture2D(tN,p*vec2(.017,.013)), n2=texture2D(tN,p*vec2(.11,.09)), n3=texture2D(tN,p.yx*vec2(.31,.37));
  vec3 c=1.55*mix(a*1.08,a2*.74,clamp(.4+(n.b-.5)*1.1,0.,1.)); c*=.76+.42*n.r; c*=.93+.14*n3.r;
  float cr=abs(n2.a-.5+.35*(n.a-.5)); c*=1.-.5*(1.-smoothstep(.0,.014,cr))*step(.48,n.g)*(1.-smoothstep(18.,70.,dist));
  float sj=min(abs(fract(d/15.+.5)-.5)*15.,abs(fract(s/22.5+.5)-.5)*22.5); c*=1.-.22*(1.-smoothstep(.01,.03+fwidth(d),sj))*(1.-smoothstep(30.,110.,dist));
  float fd=max(fwidth(ad),.001), rows=clamp((ad-54.6)/fd+.5,0.,1.)+clamp((ad-29.)/fd+.5,0.,1.)*clamp((39.-ad)/fd+.5,0.,1.); float fs=max(fwidth(s),.001), in_=clamp((s-13.94)/fs+.5,0.,1.)*clamp((255.86-s)/fs+.5,0.,1.);
  float bx=(s-14.)/2.6, bay=band((fract(bx+.5)-.5)*2.6,.055); bay=mix(bay,.042,smoothstep(.8,2.2,fs)); float paint=max(bay*rows,band(ad-34.,.055))*in_;
  { float z=clamp((s-259.4)/fs+.5,0.,1.)*clamp((263.4-s)/fs+.5,0.,1.)*step(ad,9.); float st=band((fract(d/1.1+.5)-.5)*1.1,.26); paint=max(paint,z*st); }
  float wear=smoothstep(.22,.62,n2.b*.6+n3.g*.55); c=mix(c,vec3(.74,.74,.70),paint*wear*.86);
  vec2 bc=vec2(fract(bx)-.5,(ad>50.?ad-57.4:abs(ad-34.)-2.6)); vec4 bh=texture2D(tN,vec2(floor(bx)*.137+.03,step(50.,ad)*.31+step(0.,d)*.17+step(34.,ad)*.09+.02)); vec2 od=(bc*vec2(2.6,1.)-(bh.rg-.5)*vec2(.7,1.6)); c*=1.-.5*rows*in_*step(.42,bh.b)*exp(-dot(od,od)*(3.+9.*bh.a))*(.6+.6*n3.b);
  for(int i=0;i<4;i++){ vec4 q=i==0?vec4(4.,70.,9.5,1.):i==1?vec4(-8.,122.,13.,2.3):i==2?vec4(9.,176.,11.,4.):vec4(-3.,214.,7.6,5.2); vec2 v=p-q.xy; float r=length(v), an=atan(v.y,v.x), wb=(texture2D(tN,vec2(an*.08+q.w,.4)).r-.5)*2.4; for(int k=0;k<2;k++){ float x=(r-q.z-wb-float(k)*1.45)/.13; float seg=smoothstep(.34,.6,texture2D(tN,vec2(an*.11+q.w*.7,.13+float(k)*.2)).g); c*=1.-.55*exp(-x*x)*seg; } }
  rWet=uWet; c*=mix(1.,.55,rWet); rRough=mix(mix(.9,.8,n.r),.55,paint*wear); rRough=mix(rRough,mix(.34,.08,smoothstep(.45,.7,n.r*.6+n2.g*.4)),rWet);
  vec2 bn=texture2D(tAN,p/3.).xy*2.-1.; bn*=smoothstep(90.,10.,dist)*.95; rSlope=bn; diffuseColor.rgb=c;
}`;

export async function loadMaterials(progress) {
  const mgr = new THREE.LoadingManager(); mgr.onProgress = (u, a, b) => progress?.(a / b); const l = new THREE.TextureLoader(mgr), B = 'tex/';
  const [ac, an, a2, gr, gd, rc, rn, cc, cn, cl, ta, tnn, f0, f1_, f2, f3] = await Promise.all([load(l, B + 'asphalt_c.webp', 1), load(l, B + 'asphalt_n.webp'), load(l, B + 'asphalt2_c.webp', 1), load(l, B + 'grass_c.webp', 1), load(l, B + 'ground_c.webp', 1), load(l, B + 'rock_c.webp', 1), load(l, B + 'rock_n.webp'), load(l, B + 'concrete_c.webp', 1), load(l, B + 'concrete_n.webp'), load(l, B + 'cliff_c.webp', 1), load(l, B + 'trees_c.webp', 1, false), load(l, B + 'trees_na.webp', 0, false), load(l, B + 'facade0.webp', 1), load(l, B + 'facade1.webp', 1), load(l, B + 'facade2.webp', 1), load(l, B + 'facade3.webp', 1)]);
  const noise = noiseTex(), wave = waveTex(), signs = signTex(); T = { ac, an, a2, gr, gd, rc, rn, cc, cn, cl, ta, tnn, noise, wave, signs };
  for (const t of [ac, a2, an, signs, cc]) t.anisotropy = 8; for (const t of [ta, tnn]) t.anisotropy = 2; for (const t of [gr, gd, f0, f1_, f2, f3]) t.anisotropy = 4;
  const S = (o) => new THREE.MeshStandardMaterial(o);

  M.road = patch(S({ roughness: 0.85 }), {
    key: 'road', mask: 0.9, uniforms: { tA: { value: ac }, tA2: { value: a2 }, tAN: { value: an }, tN: { value: noise } }, vPars: 'varying vec2 vRd; varying vec2 vRk; attribute vec2 uv; attribute vec3 color;'.replace('attribute vec2 uv; attribute vec3 color;', 'attribute vec3 color;'), vEnd: 'vRd=uv; vRk=color.xy;', fPars: ROAD_F,
    fColor: '', fRough: '', post: (f) => f.replace('#include <color_fragment>', `#include <color_fragment>\n${ROAD_C}`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor=rRough;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 wn=inverseTransformDirection(normal,viewMatrix); wn=normalize(wn+vec3(rSlope.x*uPT.y*-1.+rSlope.y*uPT.x,0.,rSlope.x*uPT.x+rSlope.y*uPT.y)*.55); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }'),
  });
  M.lot = patch(S({ roughness: 0.9 }), {
    key: 'lot', mask: 0.9, uniforms: { tA: { value: ac }, tA2: { value: a2 }, tAN: { value: an }, tN: { value: noise } }, vPars: 'varying vec2 vRd; varying vec2 vRk; attribute vec3 color;', vEnd: 'vRd=uv; vRk=color.xy;', fPars: ROAD_F,
    post: (f) => f.replace('#include <color_fragment>', `#include <color_fragment>\n${LOT_C}`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor=rRough;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 wn=inverseTransformDirection(normal,viewMatrix); wn=normalize(wn+vec3(rSlope.x,0.,-rSlope.y)*.55); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }'),
  });
  M.concrete = patch(S({ map: cc, normalMap: cn, vertexColors: true, roughness: 0.82 }), { key: 'conc', snow: [0.5, 0.85], fRough: 'roughnessFactor=mix(roughnessFactor,.35,uWet*.7*(1.-gTun));', fColor: 'diffuseColor.rgb*=mix(1.,.6,uWet*(1.-gTun));', fPars: 'uniform sampler2D tN;', uniforms: { tN: { value: noise } }, post: (f) => f.replace('#include <color_fragment>', '#include <color_fragment>\n{ float st=texture2D(tN,vec2(vMapUv.x*.9,vMapUv.y*.11)).r*.6+texture2D(tN,vMapUv.yx*vec2(.02,.5)).g*.4; diffuseColor.rgb*=.72+.5*st; }') });
  M.tile = patch(S({ vertexColors: true, roughness: 0.3, map: null }), { key: 'tile', vPars: 'varying vec2 vTl;', vEnd: 'vTl=uv;', fPars: 'varying vec2 vTl; uniform sampler2D tN;', uniforms: { tN: { value: noise } }, post: (f) => f.replace('#include <color_fragment>', '#include <color_fragment>\n{ vec2 g=abs(fract(vTl/vec2(1.05,1.5))-.5); vec2 fw=fwidth(vTl)*vec2(.95,.67)+1e-4; vec2 e=smoothstep(vec2(.49)-fw,vec2(.495),g); float n=texture2D(tN,vTl*vec2(.09,.03)).r; diffuseColor.rgb*=(1.-.45*max(e.x,e.y)*smoothstep(.4,.05,max(fw.x,fw.y)))*(.62+.5*n); }') });
  M.metal = patch(S({ vertexColors: true, roughness: 0.42, metalness: 0.75 }), { key: 'metal', snow: [0.45, 0.8] });
  M.prop = patch(S({ vertexColors: true, roughness: 0.6, metalness: 0.1 }), { key: 'prop', snow: [0.5, 0.85] });
  M.sign = patch(S({ map: signs, roughness: 0.45, metalness: 0 }), { key: 'sign', fEmissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(uNight*.16+uHeadI*.00055*smoothstep(260.,20.,gRC.x)*step(0.,gRC.x));' });
  M.glow = patch(S({ vertexColors: true, color: 0x111111, roughness: 0.4 }), { key: 'glow', fEmissive: '', post: (f) => f.replace('#include <color_fragment>', 'float lampOn=max(gTun,uNight); totalEmissiveRadiance+=vColor.rgb*lampOn*16.; diffuseColor.rgb=vec3(.55);') });
  M.beacon = patch(S({ vertexColors: true, roughness: 0.4 }), { key: 'beacon', post: (f) => f.replace('#include <color_fragment>', 'totalEmissiveRadiance+=vColor.rgb*(4.+8.*step(.5,fract(uTime*.6))); diffuseColor.rgb=vColor.rgb;') });
  M.terrain = patch(S({ vertexColors: true, roughness: 0.96 }), {
    key: 'terr', snow: [0.46, 0.74], vPars: `varying vec2 vTu; uniform vec3 uPP; uniform vec2 uPT; uniform float uEnd; ${SINK}`, vBegin: 'transformed.y-=sinkAt((modelMatrix*vec4(transformed,1.)).xyz);', vEnd: 'vTu=uv;', fPars: 'varying vec2 vTu; uniform sampler2D tG,tD,tR,tN; uniform vec3 uGrass; uniform vec2 uField; uniform sampler2D tRN,tC2; uniform float uOY; float gRock;', uniforms: { tG: { value: gr }, tD: { value: gd }, tR: { value: rc }, tN: { value: noise }, uGrass: (M.uGrass = { value: new THREE.Color(0.8, 1, 0.55) }), uField: (M.uField = { value: new THREE.Vector2() }), tRN: { value: rn }, tC2: { value: cl }, uOY: (M.uOY = { value: 0 }) },
    post: (f) => f.replace('#include <color_fragment>', `{ vec2 p=vTu; float m1=texture2D(tN,p/90.).r,m2=texture2D(tN,p/18.).g,m3=texture2D(tN,p/360.).b; vec3 g=mix(texture2D(tG,p/5.).rgb,texture2D(tG,p/22.5).rgb,.45)*uGrass*(.55+.75*m1); g=mix(g,g*vec3(1.32,1.06,.86),smoothstep(.38,.72,m3*.6+m1*.4)); float fE=abs(p.x+9.1)-20.6;
      if(uField.x>0.){ vec2 q=vec2(p.x+p.y*.19,p.y-p.x*.13)/vec2(165.,120.); vec2 id=floor(q),fq=fract(q); vec4 h=textureLod(tN,(id*vec2(37.,53.)+.5)/256.,0.); float u=fract(h.r*7.13+h.b*3.7); vec3 cr; float ro=0.; if(uField.y<.5){ cr=u<.30?vec3(.095,.150,.040):u<.52?vec3(.34,.26,.115):u<.62?vec3(.46,.39,.03):u<.78?vec3(.150,.105,.068):vec3(.125,.165,.05); ro=u<.78?1.:.25; } else if(uField.y<1.5){ cr=u<.34?vec3(.36,.285,.135):u<.55?vec3(.19,.135,.085):u<.75?vec3(.12,.155,.05):vec3(.22,.20,.09); ro=.8; } else { cr=u<.45?vec3(.40,.315,.165):u<.72?vec3(.255,.185,.115):u<.82?vec3(.12,.135,.05):vec3(.33,.27,.15); ro=.8; }
        float w=fwidth(p.x)+fwidth(p.y); float dir=h.a>.5?p.x*.98+p.y*.19:p.y*.99-p.x*.13; cr*=.80+.42*m1; cr*=.90+.22*m2; cr*=1.-.16*ro*(1.-smoothstep(.3,1.2,w))*step(.5,fract(dir/1.9)); cr*=1.-.13*ro*(1.-smoothstep(2.,7.,w))*step(.88,fract(dir/19.)); vec2 bd=min(fq,1.-fq)*vec2(165.,120.); float bo=smoothstep(1.2,3.4,min(bd.x,bd.y)+(m2-.5)*3.); float fm=uField.x*bo*smoothstep(26.,36.,fE+(m1-.5)*26.); g=mix(g,cr*1.15,fm); }
      vec3 d=texture2D(tD,p/6.).rgb*.8; vec3 r=mix(texture2D(tR,p/9.).rgb,texture2D(tR,vec2(p.y,vWP.y+uOY)/9.).rgb,.6)*.75; { vec2 rp=vec2(p.y,vWP.y+uOY); vec3 r2=texture2D(tC2,rp/13.).rgb; vec4 wq=texture2D(tN,rp/90.); float st=texture2D(tN,vec2(rp.x/70.+wq.g*.35,(rp.y+rp.x*.33+wq.r*9.)/46.)).g, vr=texture2D(tN,rp/vec2(17.,43.)+wq.ba*.2).r; r=mix(r,r2*vec3(1.15,1.2,1.5),.5); r=mix(vec3(dot(r,vec3(.3,.5,.2))),r,.62)*(.70+.42*st)*(.68+.6*vr); r=mix(r,g*.8,smoothstep(.56,.70,wq.g*.5+vr*.5)*.8); } float gw=smoothstep(.35,.6,vColor.g+(m2-.5)*.7*(1.-smoothstep(30.,60.,fE))); vec3 c=mix(d,g,gw); gRock=smoothstep(.4,.62,vColor.r+(m2-.5)*.4); c=mix(c,r,gRock); diffuseColor.rgb=c*vColor.b*mix(1.,.62,uWet); }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 rp=vec2(vTu.y,vWP.y+uOY); vec2 b=(texture2D(tRN,rp/9.).xy*2.-1.)*1.3+(texture2D(tRN,rp/31.).xy*2.-1.)*1.1; vec2 g=(texture2D(tN,vTu/3.1).ba-.5)*.7+(texture2D(tN,vTu/14.).gb-.5)*.55; float dk=1.-smoothstep(60.,420.,length(vWP-cameraPosition)); vec3 wn=inverseTransformDirection(normal,viewMatrix); vec3 tg=vec3(uPT.x,0.,uPT.y); wn=normalize(wn+gRock*(tg*b.x+vec3(0.,b.y,0.))+(1.-gRock)*vec3(g.x,0.,g.y)*dk); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`),
  });
  // buildings: uv in metres, aB = (facade, seed, shop floor / roof flag, brightness)
  Object.assign(FACADE, {
    key: 'facade', real: 1, snow: [0.6, 0.9], vPars: 'attribute vec4 aB; varying vec2 vF; varying vec4 vB; varying float vLit;', vEnd: 'vF=uv; vB=aB;', uniforms: { f0: { value: f0 }, f1: { value: f1_ }, f2: { value: f2 }, f3: { value: f3 } },
    fPars: 'varying vec2 vF; varying vec4 vB; uniform sampler2D f0,f1,f2,f3; float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float fWin;',
    post: (f) => f.replace('#include <color_fragment>', `fWin=0.; { int k=vB.x>3.5?int(vB.x-1.5):int(vB.x+.5); vec2 sz=k==0?vec2(24.,32.):k==1?vec2(24.,26.):vec2(19.,19.); vec2 cells=k==0?vec2(16.,10.):k==1?vec2(14.,8.):vec2(6.); vec2 off=k>1?vec2(.5,.5):vec2(0.); vec2 u=vF/sz; vec2 dx=dFdx(u),dy=dFdy(u); vec4 t; if(k==0) t=textureGrad(f0,u,dx,dy); else if(k==1) t=textureGrad(f1,u,dx,dy); else if(k==2) t=textureGrad(f2,u,dx,dy); else t=textureGrad(f3,u,dx,dy);
      #define FAC(q) (k==0?textureGrad(f0,q,dx,dy):k==1?textureGrad(f1,q,dx,dy):k==2?textureGrad(f2,q,dx,dy):textureGrad(f3,q,dx,dy))
      if(vB.z>.5){ diffuseColor.rgb=vec3(.16,.155,.15); } else { fWin=t.a; if(vB.x>3.5) t.rgb=mix(t.rgb,mix(vec3(.86),vec3(.30),t.a),.72); diffuseColor.rgb=mix(t.rgb*vColor.rgb,t.rgb*.55,t.a);
       if(uNight>.01){ vec2 cell=floor(u*cells+off); float room=k<2?floor(cell.x/3.):cell.x; float h=h21(vec2(room+vB.y*91.,cell.y+vB.y*37.)); float h3=h21(vec2(cell.y*3.1+vB.y*11.,room*1.7)); float on=step(1.-vB.w,h); vec3 lc=h3<.55?vec3(1.,.68,.36):h3<.85?vec3(1.,.86,.66):vec3(.72,.88,1.); float lod=max(length(dx*cells),length(dy*cells)); float wv=.45+.75*h21(cell+vB.y); vec2 cu=fract(u*cells+off); float shade=mix(.65+.5*smoothstep(.1,.8,cu.y),1.,clamp(lod,0.,1.)); float e=mix(on*wv*wv*shade,vB.w*.4,smoothstep(.5,1.6,lod)); 
        #ifdef REAL
        { float r2=k<2?room:floor(cell.x*.5); vec2 i2=vec2(r2,cell.y); float hh=h21(i2+vec2(vB.y*91.,vB.y*37.)),g2=h21(i2.yx*2.3+vB.y*7.); lc=k<2?mix(vec3(1.,.95,.86),vec3(.82,.92,1.),g2):g2<.62?vec3(1.,.70,.38):g2<.9?vec3(1.,.86,.66):vec3(.62,.80,1.); e=mix(step(1.-vB.w*.5,hh)*wv*wv*shade,vB.w*.2,smoothstep(.5,1.6,lod))*.8; }
        #endif
        if(lod>.5){ float kk=exp2(ceil(log2(lod*1.6))); vec2 c2=floor((u*cells+off)/kk); float h5=h21(c2+vec2(vB.y*53.,vB.y*29.)); e=mix(e,step(1.-vB.w*.6,h5)*(.5+1.1*fract(h5*37.))*min(1.6,.9+.12*lod),smoothstep(.5,1.6,lod)); lc=fract(h5*91.)<.6?vec3(1.,.70,.38):vec3(1.,.88,.70); }
        totalEmissiveRadiance+=lc*e*t.a*uNight*.62; }
       #ifdef REAL
       { vec2 cu=u*cells+off; float px=max(length(dx*cells),length(dy*cells)), near=1.-smoothstep(.10,.34,px);
         float up=FAC(u+vec2(0.,.24/sz.y)).a, sd=FAC(u+vec2(.12/sz.x,0.)).a; diffuseColor.rgb*=1.-t.a*(1.-min(up,sd))*.7*near;
         vec3 ax=dFdx(vWP),ay=dFdy(vWP); vec2 ux=dFdx(vF),uy=dFdy(vF); float det=ux.x*uy.y-ux.y*uy.x;
         if(near>.01&&t.a>.05&&abs(det)>1e-12){
           vec3 Tn=normalize((ax*uy.y-ay*ux.y)/det); vec3 V=normalize(vWP-cameraPosition); vec3 Nn=normalize(vec3(-Tn.z,0.,Tn.x)); if(dot(V,Nn)<0.) Nn=-Nn; vec3 rd=vec3(dot(V,Tn),V.y,max(dot(V,Nn),.04)); rd+=vec3(1e-4)*step(abs(rd),vec3(1e-5));
           float rw=k<2?3.:2.; vec2 cs=sz/cells; vec2 id=vec2(floor(cu.x/rw),floor(cu.y)); float h=h21(id+vec2(vB.y*91.,vB.y*37.)),h1=h21(id*1.7+vB.y*13.),h2=h21(id.yx*2.3+vB.y*7.); vec3 rs=vec3(cs.x*rw,cs.y,k<2?7.:3.2+2.*h2); vec3 p=vec3(fract(cu.x/rw)*rs.x,fract(cu.y)*rs.y,0.);
           vec3 tt=(step(0.,rd)*rs-p)/rd; float tm=min(tt.x,min(tt.y,tt.z)); vec3 q=p+rd*tm; vec3 wc=h1<.3?vec3(.78,.72,.60):h1<.55?vec3(.70,.70,.68):h1<.75?vec3(.62,.50,.38):h1<.9?vec3(.45,.55,.60):vec3(.66,.42,.34);
           vec3 lc=k<2?mix(vec3(1.,.95,.86),vec3(.82,.92,1.),h2):h2<.62?vec3(1.,.70,.38):h2<.9?vec3(1.,.86,.66):vec3(.62,.80,1.); vec3 lp=vec3(rs.x*.5,rs.y-.35,rs.z*.45); vec3 col; float glow=0.;
           if(tm==tt.z){ col=wc; float bx=floor(q.x*1.1+h*9.); float bh=.5+1.5*h21(vec2(bx,h*31.)); if(q.y<bh&&h21(vec2(bx,h1*17.))<.7) col=vec3(.24,.17,.11)*(.5+h21(vec2(bx,3.))); vec2 pc=abs(q.xy-vec2(rs.x*(.3+.4*h2),1.75)); if(pc.x<.45&&pc.y<.3) col=vec3(.12+.4*h,.16+.3*h1,.25*h2+.1); }
           else if(tm==tt.y){ if(rd.y>0.){ col=vec3(.80,.78,.74); vec2 lq=k<2?vec2(fract(q.x/1.6)-.5,fract(q.z/2.2)-.5)*vec2(1.6,2.2):q.xz-lp.xz; glow=k<2?step(abs(lq.x),.55)*step(abs(lq.y),.14):smoothstep(.24,.16,length(lq)); } else col=vec3(.22,.15,.10); }
           else col=wc*.72;
           vec3 dl=q-lp; float li=1./(.5+dot(dl,dl)*.32); vec3 room=col*lc*li*1.1+lc*glow*5.;
           float cx=p.x+rd.x/rd.z*.1; float f=abs(fract(cx/cs.x)-.5); float hc=h21(id+floor(vec2(cx/cs.x))+vB.y*5.); if(k>1){ float cl=hc<.30?1.:hc<.72?smoothstep(.24,.26,f):0.; vec3 cc=mix(vec3(.85,.78,.66),vec3(.70,.40,.28),step(.8,h2))*(.62+.38*sin(cx*38.)*sin(cx*38.)); room=mix(room,cc*lc*.42,cl*.92); col=mix(col,cc,cl); } else if(hc<.35){ float bl=step(p.y,rs.y)*step(rs.y*(.35+.5*h1),p.y+rd.y/rd.z*.08); room=mix(room,lc*.35*(.7+.3*step(.5,fract(p.y*14.))),bl); }
           float on=step(1.-vB.w*.5,h); vec3 lit=room*mix(.018*vec3(.5,.6,.8),vec3(.95*(.55+.8*h1)),on)*uNight; float day=1.-uNight; lit+=col*li*.10*day;
           vec3 old=totalEmissiveRadiance; totalEmissiveRadiance=mix(old,lit*t.a,near); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.01),near*t.a*.85); } }
       #endif
       } }`).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.12,fWin); metalnessFactor=fWin*.35;'),
  }); M.facade = patch(S({ vertexColors: true, roughness: 0.7 }), FACADE);
  // trees: camera facing cards with a baked normal atlas
  const TV = `vec3 tb=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; vec3 tf=TREEDIR; tf.y=0.; tf=normalize(tf); vec3 tr=vec3(tf.z,0.,-tf.x); float sw=sin(uTime*1.3+tb.x*.7)*.012*position.y*position.y; vec3 twp=tb+tr*((position.x*aT.w+sw)*aT.z)+vec3(0.,position.y*aT.z,0.);`;
  const card = (M.card = (key, map, nmap, big = false, o = {}) => { const m = patch(S({ roughness: 1, alphaTest: 0.02, side: THREE.DoubleSide }), {
    key, blend: true, snow: big ? [0.1, 0.8, 0.8] : [0.3, 1.25], vPars: `attribute vec4 aT; attribute vec3 aC; varying vec2 vT; varying vec3 vR3,vF3,vTC; ${o.pars ?? `uniform float uTime,uEnd; uniform vec3 uPP; uniform vec2 uPT; ${SINK}`}`,
    vProject: `${(o.base ? TV.replace(/^vec3 tb=[^;]+;/, o.base).replaceAll('aT.z', `(${o.size})`) : TV.replace('vec3 tf=', 'tb.y-=sinkAt(tb); vec3 tf=')).replace('TREEDIR', 'cameraPosition-tb')} vWP=twp; vec4 mvPosition=viewMatrix*vec4(twp,1.); gl_Position=projectionMatrix*mvPosition; vT=vec2((aT.x+position.x+.5)*.25,(aT.y+position.y)*${big ? '.25' : '.5'}); vR3=tr*sign(aT.w); vF3=tf; vTC=aC;`,
    fPars: 'varying vec2 vT; varying vec3 vR3,vF3,vTC; uniform sampler2D tT,tTN;', uniforms: { tT: { value: map }, tTN: { value: nmap }, ...o.uniforms },
    post: (f) => f.replace('#include <color_fragment>', big ? '{ vec3 t=texture2D(tT,vT).rgb; float ta=texture2D(tTN,vT).b; float a=(ta-.36)/max(fwidth(ta),.03)+.5; diffuseColor=vec4(t*vTC,clamp(a,0.,1.)); }' : '{ vec4 t=texture2D(tT,vT); float a=(t.a-.42)/max(fwidth(t.a),.02)+.5; diffuseColor=vec4(t.rgb/max(t.a,.15)*vTC,clamp(a,0.,1.)); }').replace('#include <normal_fragment_maps>', '{ vec3 n=texture2D(tTN,vT).xyz*2.-1.; ' + (big ? 'n.z=sqrt(max(.02,1.-dot(n.xy,n.xy)));' : '') + ' vec3 wn=normalize(vR3*n.x+vec3(0.,1.,0.)*(n.y+.15)+vF3*max(n.z,.05)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }').replace('gl_FragColor.rgb=mix(gl_FragColor.rgb,fg_.rgb,fg_.a);', 'gl_FragColor.rgb=mix(gl_FragColor.rgb,fg_.rgb,fg_.a); gl_FragColor.a=diffuseColor.a;').replace('#include <opaque_fragment>', 'gl_FragColor=vec4(outgoingLight,diffuseColor.a);'),
  }); m.alphaToCoverage = true; return m; });
  M.tree = card('tree', ta, tnn, true); { const n = new THREE.DataTexture(new Uint8Array([128, 240, 176, 255]), 1, 1); n.needsUpdate = true; M.tuft = card('tuft', tuftTex(), n); }
  M.treeDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.4, side: THREE.DoubleSide });
  M.treeDepth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U, { tT: { value: tnn } }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; varying vec2 vT; uniform vec3 uSunDir; uniform float uTime;').replace('#include <project_vertex>', `${TV.replace('TREEDIR', 'uSunDir')} vec4 mvPosition=viewMatrix*vec4(twp,1.); gl_Position=projectionMatrix*mvPosition; vT=vec2((aT.x+position.x+.5)*.25,(aT.y+position.y)*.25);`); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vT; uniform sampler2D tT;').replace('#include <map_fragment>', 'diffuseColor.a=texture2D(tT,vT).b;'); };
  M.water = patch(S({ color: 0x0b2a30, roughness: 0.13, metalness: 0 }), {
    key: 'water', fPars: 'uniform sampler2D tW; uniform sampler2D tN;', uniforms: { tW: { value: wave }, tN: { value: noise } }, post: (f) => f.replace('#include <color_fragment>', `{ vec2 p=vWP.xz+uOrg; float ds=length(vWP-cameraPosition), c1=texture2D(tN,p/vec2(2300.,900.)).r, c2=texture2D(tN,p/vec2(900.,170.)+uTime*vec2(.004,0.)).g, cp=texture2D(tN,p/vec2(31.,17.)+uTime*vec2(.03,.01)).a*texture2D(tN,p/vec2(7.,5.)-uTime*vec2(.02,.03)).b;
      diffuseColor.rgb=mix(vec3(.0045,.021,.030),vec3(.010,.043,.052),c1*.7+c2*.3); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.62,.64),smoothstep(.50,.62,cp)*.55*(1.-smoothstep(250.,900.,ds)));
      vec3 v=vWP-cameraPosition; float az=atan(v.z,v.x), fl=texture2D(tN,p/vec2(19.,11.)+uTime*.05).r; float st=smoothstep(.56,.86,texture2D(tN,vec2(az*5.1,.37)).b)+.7*smoothstep(.6,.9,texture2D(tN,vec2(az*13.7,.71)).a); totalEmissiveRadiance+=mix(vec3(1.,.60,.26),vec3(1.,.84,.62),texture2D(tN,vec2(az*3.,.1)).g)*st*smoothstep(.35,1.,uNight)*smoothstep(150.,900.,ds)*(.35+fl)*.16; }`).replace('#include <normal_fragment_maps>', `{ vec2 p=vWP.xz+uOrg; float dist=length(vWP-cameraPosition); vec2 a=texture2D(tW,p/61.+uTime*vec2(.012,.007)).xy+texture2D(tW,p.yx/23.+uTime*vec2(-.02,.016)).xy+texture2D(tW,p/211.-uTime*vec2(.004,.006)).xy-1.5; float fl=1./(1.+dist*.0011); vec3 wn=normalize(vec3(a.x*.85*fl,1.,a.y*.85*fl)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`).replace('uniform sampler2D tW;', 'uniform sampler2D tW; uniform vec2 uOrg;'),
  }); M.uOrg = { value: new THREE.Vector2() }; { const o = M.water.onBeforeCompile; M.water.onBeforeCompile = (sh, r) => { sh.uniforms.uOrg = M.uOrg; o(sh, r); }; }
  return M;
}

// flat decals drawn straight after the road and before anything standing on it
export function decalMaterial(kind) {
  const add = kind !== 'ao';
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: false, depthWrite: false, depthTest: kind !== 'streak', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `attribute vec4 aCol; varying vec2 vU; varying vec4 vC; varying vec3 vWP; void main(){ vU=uv*2.-1.; vC=aCol; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vWP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec2 vU; varying vec4 vC; varying vec3 vWP; ${COMMON}
      void main(){ vec3 rc=roadCoord(vWP); float tn=inTunnel(rc); vec4 fg=fogAt(vWP,cameraPosition,tn); ${kind === 'ao'
        ? 'vec2 q=abs(vU); vec2 e=1.-smoothstep(vec2(vC.x,vC.y),vec2(1.),q); float a=e.x*e.y; gl_FragColor=vec4(0.,0.,0.,a*vC.a*(1.-fg.a));'
        : 'float a=pow(max(0.,1.-length(vU*vec2(1.,1.))),1.7); if(vC.a>1.5){ float y=vU.y*.5+.5; a=exp(-vU.x*vU.x*5.)*smoothstep(0.,.12,y)*pow(clamp(1.-y,0.,1.),1.6)*(1.-tn); } a=clamp(a,0.,1.); gl_FragColor=vec4(vC.rgb*a*(1.-fg.a),0.);'} }`,
  });
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = add ? THREE.OneFactor : THREE.SrcAlphaFactor; m.blendDst = add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return m;
}
export { keepAlpha };
