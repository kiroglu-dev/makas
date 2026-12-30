import * as THREE from 'three';
import { at } from './road.js';

export function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function vn(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
export const fbm = (x, y) => vn(x, y) * 0.53 + vn(x * 2.1 + 7, y * 2.1 + 3) * 0.29 + vn(x * 4.3 + 1, y * 4.3 + 9) * 0.18;
export const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Collects triangles in the road frame (s along, d right, h up); output is relative to `base` (absolute coordinates)
export class Geo {
  constructor(base) { this.b = base; this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.x = null; }
  get count() { return this.p.length / 3; }
  frame(s) { const f = at(s, {}); f.c = Math.cos(f.th); f.s = Math.sin(f.th); f.X = f.x - this.b.x; f.Y = f.y - this.b.y; f.Z = f.z - this.b.z; return f; }
  v(f, d, h, nd, nh, ns, u, w, c, back = 0) { // back: metres behind the frame along the tangent
    this.p.push(f.X + f.c * d - f.s * back, f.Y + h - f.sl * back, f.Z + f.s * d + f.c * back); this.n.push(f.c * nd + f.s * ns, nh, f.s * nd - f.c * ns); this.uv.push(u, w); this.c.push(c[0], c[1], c[2]); return this.p.length / 3 - 1;
  }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // profile: [[d, h, color?], ...] walked so that the visible side is on the left hand of the walking direction seen with s going into the screen
  sweep(prof, sList, o = {}) {
    const rows = sList.map((s) => [s, this.frame(s)]); let u = o.u0 || 0;
    for (let k = 0; k + 1 < prof.length; k++) {
      const [d0, h0, c0] = prof[k], [d1, h1, c1] = prof[k + 1], L = Math.hypot(d1 - d0, h1 - h0); if (L < 1e-5) continue; const nd = -(h1 - h0) / L, nh = (d1 - d0) / L;
      let n0 = [nd, nh], n1 = n0; if (o.smooth) { const nn = (q) => { const a = prof[q - 1], b = prof[q], c = prof[q + 1]; const e = a || b, f = c || b, l = Math.hypot(f[0] - e[0], f[1] - e[1]) || 1; return [-(f[1] - e[1]) / l, (f[0] - e[0]) / l]; }; n0 = nn(k); n1 = nn(k + 1); }
      let pa, pb; rows.forEach(([s, f], r) => { const w = (s - (o.w0 ?? 0)) / (o.ws || 1); const a = this.v(f, d0, h0, n0[0], n0[1], 0, u / (o.us || 1), w, c0 || o.c || [1, 1, 1]), b = this.v(f, d1, h1, n1[0], n1[1], 0, (u + L) / (o.us || 1), w, c1 || c0 || o.c || [1, 1, 1]); if (r) this.quad(pa, pb, b, a); pa = a; pb = b; });
      u += L;
    }
  }
  // box centred at (s,d), standing from h0 to h1
  box(s, d, h0, h1, ls, wd, c, o = {}) {
    const f = this.frame(s), a = wd / 2, l = ls / 2, k = o.uv || 1, yaw = o.yaw || 0, cy = Math.cos(yaw), sy = Math.sin(yaw); const T = o.taper ?? 1;
    const P = (x, z, h, nx, nz, nh, u, w) => { const t = h === h1 ? T : 1; const X = x * t, Zz = z * t; return this.v(f, d + X * cy - Zz * sy, h, nx * cy - nz * sy, nh, -(nx * sy + nz * cy), u / k, w / k, c, X * sy + Zz * cy); };
    const face = (x0, z0, x1, z1, nx, nz, W) => { const q = [P(x0, z0, h0, nx, nz, 0, 0, h0), P(x1, z1, h0, nx, nz, 0, W, h0), P(x1, z1, h1, nx, nz, 0, W, h1), P(x0, z0, h1, nx, nz, 0, 0, h1)]; this.quad(...q); };
    face(-a, l, a, l, 0, 1, wd); face(a, -l, -a, -l, 0, -1, wd); face(a, l, a, -l, 1, 0, ls); face(-a, -l, -a, l, -1, 0, ls);
    if (!o.noTop) this.quad(P(-a, l, h1, 0, 0, 1, 0, 0), P(a, l, h1, 0, 0, 1, wd, 0), P(a, -l, h1, 0, 0, 1, wd, ls), P(-a, -l, h1, 0, 0, 1, 0, ls));
    if (o.bottom) this.quad(P(-a, -l, h0, 0, 0, -1, 0, 0), P(a, -l, h0, 0, 0, -1, wd, 0), P(a, l, h0, 0, 0, -1, wd, ls), P(-a, l, h0, 0, 0, -1, 0, ls));
  }
  // flat sign facing oncoming traffic (towards smaller s)
  sign(s, d0, d1, h0, h1, uv, c = [1, 1, 1], back = false) { const f = this.frame(s), m = back ? -1 : 1; const q = [this.v(f, back ? d1 : d0, h0, 0, 0, -m, uv[0], uv[1], c), this.v(f, back ? d0 : d1, h0, 0, 0, -m, uv[2], uv[1], c), this.v(f, back ? d0 : d1, h1, 0, 0, -m, uv[2], uv[3], c), this.v(f, back ? d1 : d0, h1, 0, 0, -m, uv[0], uv[3], c)]; this.quad(...q); }
  tube(pts, r, c, seg = 6) { // pts in road frame [s,d,h]
    const P = pts.map(([s, d, h]) => { const f = this.frame(s); return new THREE.Vector3(f.X + f.c * d, f.Y + h, f.Z + f.s * d); }); let prev;
    P.forEach((p, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], t = b.clone().sub(a).normalize(), up = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), n = up.clone().cross(t).normalize(), m = t.clone().cross(n), ring = []; for (let j = 0; j <= seg; j++) { const g = j / seg * Math.PI * 2, v = n.clone().multiplyScalar(Math.cos(g)).addScaledVector(m, Math.sin(g)); this.p.push(p.x + v.x * r, p.y + v.y * r, p.z + v.z * r); this.n.push(v.x, v.y, v.z); this.uv.push(j / seg, k); this.c.push(...c); ring.push(this.p.length / 3 - 1); } if (prev) for (let j = 0; j < seg; j++) this.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]); prev = ring; });
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.x) for (const k in this.x) g.setAttribute(k, new THREE.Float32BufferAttribute(this.x[k].a, this.x[k].n)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
