// The empty car park. It lies on the straight, flat stretch before the start of the road (s < 0), so the
// road frame is an ordinary flat plane here: s runs along the lot, d across it.
import { PARK, MED } from './road.js';
import { rng, vn, fbm, sm } from './geo.js';
import { SIGN } from './materials.js';

const W = PARK.hw, L = PARK.len, S = (x) => PARK.s0 + x;
export const POLES = []; for (const x of [40, 95, 150, 205]) for (const d of [-34, 34]) POLES.push([S(x), d]);
export const WALL = { s0: S(0.35), s1: S(L - 0.35), d0: -W + 0.35, d1: W - 0.35 };

export function buildPark(world, geo) {
  const R = rng(4711), C = geo('concrete'), P = geo('prop'), M = geo('metal'), sg = geo('sign'), white = [0.95, 0.94, 0.9];
  // asphalt
  { const g = geo('lot'), nx = 9, nd = 8; for (let i = 0; i <= nx; i++) { const f = g.frame(S(L * i / nx)); for (let j = 0; j <= nd; j++) g.v(f, -W + 2 * W * j / nd, 0, 0, 1, 0, -W + 2 * W * j / nd, L * i / nx, [1, 1, 1]); if (i) for (let j = 0; j < nd; j++) { const a = (i - 1) * (nd + 1) + j; g.quad(a, a + 1, a + nd + 2, a + nd + 1); } } }
  // low concrete wall all round, with a steel rail on top
  const w = { ws: 4, us: 4, w0: S(0) }, list = []; for (let i = 0; i <= 18; i++) list.push(S(L * i / 18));
  const prof = [[0.35, 0], [0.33, 0.1], [0.16, 0.3], [0.1, 0.85], [-0.1, 0.85], [-0.16, 0.3], [-0.35, 0]]; for (const q of [-1, 1]) { C.sweep(prof.map(([d, h]) => [q * W + d, h]).reverse(), list, { ...w, c: white }); for (const h of [1.06, 1.3]) M.sweep([[q * W - 0.04, h], [q * W - 0.04, h + 0.07], [q * W + 0.04, h + 0.07], [q * W + 0.04, h]], list, { c: [0.75, 0.77, 0.8] }); for (let x = 1.5; x < L; x += 3) P.box(S(x), q * W, 0.8, 1.36, 0.06, 0.06, [0.2, 0.21, 0.22]); }
  for (const x of [0, L]) { C.box(S(x), 0, 0, 0.85, 0.5, 2 * W + 0.7, white, { uv: 4 }); for (const h of [1.06, 1.3]) M.box(S(x), 0, h, h + 0.07, 0.08, 2 * W, [0.75, 0.77, 0.8]); for (let d = -W + 1.5; d < W; d += 3) P.box(S(x), d, 0.8, 1.36, 0.06, 0.06, [0.2, 0.21, 0.22]); }
  // wheel stops along the edge
  for (let k = 0; k < 93; k++) for (const q of [-1, 1]) if (R() < 0.93) C.box(S(14 + 2.6 * (k + 0.5)), q * (W - 0.95), 0, 0.1, 1.7, 0.16, [0.9, 0.86, 0.7], { uv: 4 });
  // lamp posts on concrete feet
  const grey = [0.42, 0.44, 0.47]; for (const [s, d] of POLES) { C.box(s, d, 0, 0.75, 0.62, 0.62, [0.92, 0.9, 0.84], { uv: 4 }); P.box(s, d, 0.42, 0.62, 0.64, 0.64, [0.75, 0.5, 0.02]); P.box(s, d, 0.75, 9.2, 0.2, 0.2, grey, { taper: 0.6 }); for (const q of [-1, 1]) { P.tube([[s, d, 8.9], [s, d + q * 0.9, 9.35], [s, d + q * 1.9, 9.45]], 0.05, grey, 5); P.box(s, d + q * 2.3, 9.38, 9.52, 0.34, 1.0, [0.3, 0.31, 0.33], { bottom: true }); } }
  // the shop at the far end, with its canopy, doors and sign
  const f0 = S(L + 34); world.building(geo, S(L + 60), 0, -0.2, 11.5, 52, 112, 0, 0.42, [1, 1, 1], 0.3); C.box(S(L + 60), 0, 11.3, 12.3, 53, 113, [0.9, 0.9, 0.88], { uv: 4 }); C.box(f0 - 3, 0, 4.4, 4.9, 6.4, 46, [0.93, 0.92, 0.9], { uv: 4, bottom: true }); for (let d = -21; d <= 21; d += 7) P.box(f0 - 5.6, d, 0, 4.4, 0.28, 0.28, [0.7, 0.71, 0.73]);
  P.box(f0 - 0.2, 0, 5.4, 11, 0.5, 11.2, [0.06, 0.06, 0.07]); sg.sign(f0 - 0.5, -5.4, 5.4, 5.55, 10.9, SIGN.ad1); for (let d = -22; d <= 22; d += 2.2) P.box(S(L + 24), d, 0, 0.95, 0.16, 0.16, [0.75, 0.5, 0.02]);
  for (const d of [-48, 48]) { P.box(S(L + 3), d, 0, 6.4, 0.14, 0.14, [0.5, 0.52, 0.54]); sg.sign(S(L + 2.8), d - 1.3, d + 1.3, 3.8, 6.4, SIGN.chev ? SIGN.park : SIGN.park); }
  // blocks of flats on one side
  const cols = [[0.92, 0.9, 0.84], [0.85, 0.75, 0.62], [0.74, 0.78, 0.8], [0.9, 0.82, 0.74], [0.8, 0.66, 0.55]]; for (let i = 0; i < 8; i++) { const x = -40 + i * 46; for (let k = 0; k < 2; k++) { const fl = 6 + ((R() * 6) | 0); world.building(geo, S(x + R() * 8), -(104 + k * 46 + R() * 10), -0.4, fl * 3.17 + 1.2, 20 + R() * 10, 16 + R() * 5, 2 + ((R() * 2) | 0), R(), cols[(R() * 5) | 0], 0.3); } }
  for (let i = 0; i < 5; i++) world.building(geo, S(-70 - R() * 30), -60 + i * 44, -0.4, 16 + R() * 14, 18, 24 + R() * 8, 2 + ((R() * 2) | 0), R(), cols[(R() * 5) | 0], 0.3);
  // land around it: flat near the lot, hills to the right and in the distance
  const H = (x, d) => { const e = Math.max(Math.abs(d) - W, -x, x - L - 95, 0); return -0.12 - 0.1 * sm(0, 3, e) + sm(30, 420, e) * (fbm(x / 210 + 4, d / 190 + 2) * 62 - 6) * (d > 0 ? 1.25 : 0.5) + vn(x / 19, d / 19) * 0.5 * sm(4, 14, e); };
  { const g = geo('terrain'), xs = [], ds = []; for (let i = 0; i <= 46; i++) { const u = i / 46 * 2 - 1; xs.push(L / 2 + Math.sign(u) * (Math.abs(u) ** 1.55) * 900); ds.push(Math.sign(u) * (Math.abs(u) ** 1.55) * 900); } const n = ds.length; xs.forEach((x, i) => { const f = g.frame(S(x)); ds.forEach((d) => { const h = H(x, d), hs = (H(x + 2, d) - h) / 2, hd = (H(x, d + 2) - h) / 2, l = 1 / Math.hypot(hs, 1, hd), e = Math.max(Math.abs(d) - W, -x, x - L); g.v(f, d, h, -hd * l, l, -hs * l, d, S(x), [Math.min(1, (1 - l) * 2.2), 0.3 + 0.7 * sm(0, 5, e), 1]); }); if (i) for (let j = 0; j + 1 < n; j++) { const a = (i - 1) * n + j; g.quad(a, a + 1, a + n + 1, a + n); } }); }
  const trees = [], T = (x, d, k, size) => { const t = 0.75 + R() * 0.4; trees.push([S(x), d, H(x, d) - 0.2, k, R() < 0.5 ? 0 : 1, size, R() < 0.5 ? 1 : -1, [t * 1.05, t * 1.1, t * 0.8]]); };
  for (let x = 4; x < L; x += 9) { T(x + R() * 3, W + 4.5 + R() * 2, (R() * 3) | 0, 5.5 + R() * 3); T(x + R() * 3, -W - 4.5 - R() * 2, (R() * 3) | 0, 5 + R() * 3); } for (let i = 0; i < 560; i++) { const far = R() ** 1.3, d = R() < 0.75 ? W + 12 + far * 420 : -W - 100 - far * 300, x = -260 + R() * 800; if (d < 0 && x > -90 && x < 370 && d > -190) continue; T(x, d, R() < 0.35 ? 3 : (R() * 3) | 0, 7 + R() * 6); } for (let i = 0; i < 60; i++) T(L + 100 + R() * 160, -160 + R() * 320, R() < 0.3 ? 3 : (R() * 3) | 0, 8 + R() * 6);
  const tufts = []; if (world.real) for (let i = 0; i < 2600; i++) { const side = R() < 0.5 ? -1 : 1, e = 0.4 + R() ** 1.5 * 11, x = R() * L, d = side * (W + e), t = 0.8 + R() * 0.5, big = R() < 0.3; tufts.push([S(x), d, H(x, d) - 0.06, (R() * 4) | 0, big ? 0 : 1, big ? 0.6 + R() * 0.5 : 0.35 + R() * 0.4, R() < 0.5 ? 1.35 : -1.35, [0.57 * t, 0.52 * t, 0.3 * t]]); }
  return { trees, tufts };
}
