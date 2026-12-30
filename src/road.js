// The road centre line: heading, curvature and height integrated along s, and the zone layout of the chosen route.
// Heading 0 looks along -Z; tangent = (sin t, -cos t), right = (cos t, sin t). d grows to the right.
export const CH = 90; // chunk length
export const LANE = 3.5;
export const LANES = [-5.25, -1.75, 1.75, 5.25];
export const MED = -9.1; // median axis: the opposite carriageway mirrors around it
export const EDGE_L = -8.35, EDGE_R = 9.75; // barrier faces on our side
// kind: which builder makes the zone; land: road furniture; k / sl: how much it bends / climbs; via: valleys crossed on a viaduct; pad: chunk with a rest area; per: chunks after which the furniture of the zone starts anew
export const ZONES = {
  highway: { name: 'Kuzey Otoyolu', kind: 'highway', land: 'tr', k: 1, sl: 1, per: 34, pad: 11, eds: 19, lim: 120 }, bridge: { name: 'Boğaz Köprüsü', kind: 'bridge', land: 'tr', k: 1, sl: 1, via: [[1170, 1440], [3060, 3330]], eds: 26, lim: 90 }, city: { name: 'Şehir viyadüğü', kind: 'city', land: 'tr', k: 1, sl: 1, per: 34, eds: 18, lim: 90 }, rain: { name: 'Belgrad Ormanı', kind: 'rain', land: 'tr', k: 1, sl: 1, per: 34, eds: 14, lim: 90 },
  osman: { name: 'O-5, Osmangazi Köprüsü', kind: 'bridge', land: 'tr', k: 0.8, sl: 0.7, eds: 26, lim: 120 }, bolu: { name: 'O-4, Bolu Dağı', kind: 'bolu', land: 'tr', k: 1.4, sl: 1.7, per: 36, via: [[630, 1080], [1890, 2430]], eds: 17, lim: 100 }, ova: { name: 'O-4, Ankara yolu', kind: 'ova', land: 'tr', k: 0.7, sl: 1.1, per: 34, pad: 14, eds: 22, lim: 130 },
  a9: { name: 'A 9, Bavyera', kind: 'a9', land: 'de', k: 0.7, sl: 0.5, per: 36, pad: 15 }, a7: { name: 'A 7, Kassel tepeleri', kind: 'a7', land: 'de', k: 1.15, sl: 1.8, per: 34, via: [[810, 1350], [2160, 2520]], eds: 19, lim: 120 }, a5: { name: 'A 5, Frankfurt', kind: 'city', land: 'de', k: 0.8, sl: 0.8, per: 32, eds: 18, lim: 100 },
  uludag: { name: 'Uludağ yolu', kind: 'snow', land: 'tr', k: 4.6, sl: 2.7, narrow: 1 },
  tunnel: { name: 'Tünel', kind: 'tunnel', land: 'tr', k: 1, sl: 1, lim: 90 },
};
export const ROUTES = {
  tr1: [['highway', 96], ['tunnel', 7], ['bridge', 50], ['tunnel', 7], ['city', 80], ['tunnel', 7], ['rain', 80], ['tunnel', 7]],
  tr2: [['osman', 50], ['tunnel', 7], ['bolu', 108], ['tunnel', 12], ['ova', 110], ['tunnel', 7]],
  de: [['a9', 110], ['tunnel', 7], ['a7', 102], ['tunnel', 7], ['a5', 72], ['tunnel', 7]],
  kar: [['uludag', 160]],
};
// the tour: every road of the three routes in one long loop
ROUTES.all = [...ROUTES.tr1, ...ROUTES.tr2, ...ROUTES.de];
export const routeOf = (zone) => Object.keys(ROUTES).find((r) => ROUTES[r].some((q) => q[0] === zone)) ?? 'tr1';
export const SEGS = []; export let LOOP_C = 0, LOOP = 0, route = '';
export const BRIDGE = { a: 1440, b: 3060, t1: 1740, t2: 2760, sea: -62 }; // metres inside the bridge segment: deck start/end, towers
// the empty car park: a flat rectangle before the start of the road, reached only from the menu
export const PARK = { id: 'park', name: 'Boş otopark', kind: 'park', n: 3, c0: -17, c1: -14, s0: -17 * CH, s1: -14 * CH, len: 3 * CH, hw: 60 };
export const NARROW = 4.25; // half the width of the snow road, from the middle to the foot of the bank
export const inPark = (s) => s < -1000;
const STEP = 2, COUNT = 110000;
const X = new Float64Array(COUNT), Z = new Float64Array(COUNT), Y = new Float64Array(COUNT), T = new Float64Array(COUNT), K = new Float64Array(COUNT), S = new Float64Array(COUNT);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function segAtChunk(c) { if (c < -10) return PARK; const m = ((c % LOOP_C) + LOOP_C) % LOOP_C; for (const g of SEGS) if (m < g.c1) return g; return SEGS[0]; }
export function locate(s) { if (inPark(s)) return { seg: PARK, x: s - PARK.s0, loop: 0, s0: PARK.s0, s1: PARK.s1 }; const loop = Math.floor(s / LOOP), m = s - loop * LOOP; let g = SEGS[0]; for (const q of SEGS) if (m < q.s1) { g = q; break; } return { seg: g, x: m - g.s0, loop, s0: loop * LOOP + g.s0, s1: loop * LOOP + g.s1 }; }
// a long zone repeats its furniture every `per` chunks, a little shifted each time. Gives the repetition and the chunk inside it (-1: nothing here)
const JIT = [0, 2, -1, 1]; const start = (g, k) => (k ? k * g.per + JIT[k % 4] : 0);
export function block(g, sc) { if (!g.per) return [0, sc]; let k = 0; while (start(g, k + 1) <= sc) k++; return [k, sc > g.n - 9 ? -1 : sc - start(g, k)]; }
const spread = (g, at, end = at) => { const o = []; if (at === undefined) return o; for (let k = 0; !k || (g.per && start(g, k) + end < g.n - 9); k++) o.push(start(g, k) + at); return o; };
export const viaAt = (seg, x) => seg.via?.find(([a, b]) => x >= a && x < b) ?? null;

function integrate() {
  let x = 0, z = 0, y = 0, th = 0, sign = 1, last = -1;
  for (let i = 0; i < COUNT; i++) {
    const s = i * STEP, L = locate(s), g = L.seg; let k, sl;
    if (g.kind === 'tunnel') {
      if (last !== L.s0) { last = L.s0; sign = th > 0 ? -1 : 1; }
      k = sign * 0.00092 * sm(0, 90, L.x) * (1 - sm(g.len - 90, g.len, L.x)); sl = -y * 0.0006 * sm(0, 60, L.x) * (1 - sm(g.len - 60, g.len, L.x));
    } else {
      const br = g.kind === 'bridge'; let w = sm(0, 120, L.x) * (1 - sm(g.len - 120, g.len, L.x)); if (br) w *= 1 - sm(BRIDGE.a - 600, BRIDGE.a - 430, L.x) * (1 - sm(BRIDGE.b + 430, BRIDGE.b + 600, L.x)); // straight, and the same on every lap
      k = w * g.k * (0.00048 * Math.sin(s * 0.0061 + 1.2) + 0.00026 * Math.sin(s * 0.0137 + 0.4) - th * 0.0004);
      sl = w * (g.sl * (0.017 * Math.sin(s * 0.0052 + 0.7) + 0.009 * Math.sin(s * 0.0117)) - y * 0.0004);
      if (br) { const m = (BRIDGE.a + BRIDGE.b) / 2, hw = (BRIDGE.b - BRIDGE.a) / 2 + 80, q = (L.x - m) / hw; if (Math.abs(q) < 1.25) sl += -0.02 * q * (1 - sm(0.9, 1.25, Math.abs(q))); }
    }
    X[i] = x; Z[i] = z; Y[i] = y; T[i] = th; K[i] = k; S[i] = sl;
    const tm = th + k * STEP * 0.5; x += Math.sin(tm) * STEP; z -= Math.cos(tm) * STEP; y += sl * STEP; th += k * STEP;
  }
}
export function setRoute(id) {
  if (route === id) return false; route = id; SEGS.length = 0; let a = 0; ROUTES[id].forEach(([z, n], i) => { const g = { id: z, ...ZONES[z], ...(z === 'tunnel' && { land: id === 'de' ? 'de' : 'tr' }), n, i, c0: a, c1: a + n, s0: a * CH, s1: (a + n) * CH, len: n * CH }; g.pads = spread(g, g.pad).map((c) => c * CH); g.radars = spread(g, g.eds); if (g.via) g.via = g.via.flatMap(([p, q]) => spread(g, p / CH, q / CH).map((c) => [c * CH, c * CH + q - p])).sort((p, q) => p[0] - q[0]); SEGS.push(g); a += n; }); LOOP_C = a; LOOP = a * CH; integrate(); return true;
}
setRoute('tr1');
export const MAX_S = (COUNT - 2) * STEP;

// fills o with x, y, z (absolute, double precision), th, k, sl
export function at(s, o = {}) {
  const f = Math.max(0, Math.min(COUNT - 2, s / STEP)), i = f | 0, t = f - i, j = i + 1, lin = s < 0 ? s : 0;
  o.x = X[i] + (X[j] - X[i]) * t; o.z = Z[i] + (Z[j] - Z[i]) * t + -lin; o.y = Y[i] + (Y[j] - Y[i]) * t; o.th = T[i] + (T[j] - T[i]) * t; o.k = K[i] + (K[j] - K[i]) * t; o.sl = S[i] + (S[j] - S[i]) * t; return o;
}
// floating origin shared by everything that lives in world space
export const origin = { x: 0, y: 0, z: 0 };
const tmp = {};
export function place(s, d, h, v) { at(s, tmp); v.x = tmp.x + Math.cos(tmp.th) * d - origin.x; v.y = tmp.y + h - origin.y; v.z = tmp.z + Math.sin(tmp.th) * d - origin.z; return tmp; }
