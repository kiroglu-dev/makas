// How long the graphics card really works on a frame. The time between two frames cannot tell: it sticks to the screen's
// rhythm and hides both the room that is left and the first signs of trouble.
export class GpuClock {
  constructor(gl) { this.gl = gl; this.x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.wait = []; this.free = []; this.sum = this.n = 0; this.off = false; }
  begin() { if (!this.x || this.off || this.wait.length > 5) return; const q = this.free.pop() ?? this.gl.createQuery(); this.gl.beginQuery(this.x.TIME_ELAPSED_EXT, q); this.cur = q; }
  end() {
    const gl = this.gl; if (this.cur) { gl.endQuery(this.x.TIME_ELAPSED_EXT); this.wait.push(this.cur); this.cur = null; }
    while (this.wait.length && gl.getQueryParameter(this.wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.wait.shift(); if (!gl.getParameter(this.x.GPU_DISJOINT_EXT)) { this.sum += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; this.n++; } this.free.push(q); }
  }
  // average since the last call, 0 when nothing was measured
  take() { const v = this.n > 4 ? this.sum / this.n : 0; this.sum = this.n = 0; return v; }
  lost() { this.x = this.gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.wait = []; this.free = []; this.cur = null; this.sum = this.n = 0; }
}
