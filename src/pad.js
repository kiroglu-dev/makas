// Gamepad: driving, moving through the screens and vibration. Laid out for the ROG Ally, works with every XInput pad.
const body = document.body, cut = (v, d = 0.09) => (Math.abs(v) < d ? 0 : Math.sign(v) * (Math.abs(v) - d) / (1 - d));
export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
export class Pad {
  constructor() { this.on = false; this.was = []; this.b = []; this.v = []; this.ax = [0, 0, 0, 0]; this.rep = 0; this.dir = null; this.last = 0; this.buzz = 0; addEventListener('keydown', () => this.use(false)); addEventListener('pointerdown', () => this.use(false)); addEventListener('mousemove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) this.use(false); }); }
  use(v) { if (v === this.on) return; this.on = v; body.classList.toggle('pad', v); if (!v && document.activeElement?.matches?.('button')) document.activeElement.blur(); }
  // once per picture
  poll() {
    const p = (this.p = this.choose()); this.was = this.b; if (!p) { this.b = []; this.v = []; this.ax = [0, 0, 0, 0]; return false; }
    this.b = p.buttons.map((q) => q.pressed || q.value > 0.5); this.v = p.buttons.map((q) => q.value); this.ax = [0, 1, 2, 3].map((i) => cut(p.axes[i] ?? 0)); if (this.b.some((q, i) => q && !this.was[i]) || this.ax.some((q) => Math.abs(q) > 0.35)) this.use(true); return true;
  }
  // some handhelds report more than one controller: a standard one first, and among those the one that is being used
  choose() {
    const l = [...(navigator.getGamepads?.() ?? [])].filter((q) => q?.connected && q.buttons.length >= 14); if (l.length < 2) return l[0]; const std = l.filter((q) => q.mapping === 'standard'), c = std.length ? std : l, busy = (q) => q.buttons.some((b) => b.pressed || b.value > 0.3) || q.axes.slice(0, 4).some((a) => Math.abs(a) > 0.4);
    const now = c.find((q) => q.index === this.idx); if (now && busy(now)) return now; const o = c.find(busy) ?? now ?? c[0]; this.idx = o.index; return o;
  }
  // what is held down now belongs to the screen that was just left, not to the next one
  eat() { this.was = this.b.slice(); this.hold = this.b.slice(); }
  hit(k) { const i = BTN[k]; return !!this.b[i] && !this.was[i]; }
  held(k) { const i = BTN[k]; if (this.hold?.[i]) { if (this.b[i]) return false; this.hold[i] = false; } return !!this.b[i]; }
  // triggers: a little free play at the start, and full before the very end of the travel
  val(k) { const i = BTN[k], q = this.v[i] || (this.b[i] ? 1 : 0); return q < 0.05 ? 0 : Math.min(1, (q - 0.05) / 0.87); }
  // strong: heavy motor, weak: light one
  rumble(strong, weak, ms) { const now = performance.now(); if (!this.on || now < this.buzz) return; this.buzz = now + ms * 0.7; this.p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch?.(() => {}); }
  // moves the focus in the pressed direction, repeats while it is held
  nav(dt, root) {
    const d = this.held('UP') || this.ax[1] < -0.55 ? 'u' : this.held('DOWN') || this.ax[1] > 0.55 ? 'd' : this.held('LEFT') || this.ax[0] < -0.55 ? 'l' : this.held('RIGHT') || this.ax[0] > 0.55 ? 'r' : null; if (!d) { this.dir = null; return; } if (d === this.dir) { this.rep -= dt; if (this.rep > 0) return; this.rep = 0.11; } else { this.dir = d; this.rep = 0.36; } move(d, root);
  }
}
export function move(d, root) {
  const cur = document.activeElement; if (cur?.type === 'range' && (d === 'l' || d === 'r')) { cur.value = +cur.value + (d === 'r' ? 1 : -1) * +cur.step; cur.dispatchEvent(new Event('input')); return; }
  const all = [...root.querySelectorAll('button,input,a[href]')].filter((e) => !e.disabled && e.offsetParent && !e.closest('[inert]')); if (!all.length) return; if (!cur || !root.contains(cur) || cur === body) { const l = all.filter((e) => !e.closest('header')); (l.find((e) => e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-current') === 'true') ?? l[0] ?? all[0]).focus(); return; }
  const a = cur.getBoundingClientRect(), hz = d === 'l' || d === 'r', sg = d === 'r' || d === 'd' ? 1 : -1; let best = null, bs = 1e9;
  for (const e of all) { if (e === cur) continue; const r = e.getBoundingClientRect(), ca = hz ? (a.left + a.right) / 2 : (a.top + a.bottom) / 2, cb = hz ? (r.left + r.right) / 2 : (r.top + r.bottom) / 2; if ((cb - ca) * sg < 4) continue; const gap = Math.max(0, hz ? (sg > 0 ? r.left - a.right : a.left - r.right) : sg > 0 ? r.top - a.bottom : a.top - r.bottom), side = hz ? Math.max(0, r.top - a.bottom, a.top - r.bottom) : Math.max(0, r.left - a.right, a.left - r.right), off = hz ? Math.abs((r.top + r.bottom - a.top - a.bottom) / 2) : Math.abs((r.left + r.right - a.left - a.right) / 2), s = gap + side * 3 + off * 0.35 + (cb - ca) * sg * 0.05; if (s < bs) { bs = s; best = e; } }
  if (!best) return; best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
}
