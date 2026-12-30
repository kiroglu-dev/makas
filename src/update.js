// Version and updates. The work is done by Makas.exe (launcher/Makas.cs); this only asks it and shows the answer.
export const VERSION = __VERSION__;
export class Update {
  constructor(changed) { this.changed = changed; this.s = null; this.note = ''; }
  async ask(path, o) { const r = await fetch('/api/' + path, o); if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error('yok'); return r.json(); }
  async start() { try { this.s = await this.ask('surum'); this.changed(); } catch { /* opened without the exe */ } }
  // looks for a new version; if one is known already, the exe installs it and starts again
  async check() {
    if (this.s?.next) { this.note = 'Yeni sürüm iniyor. Bitince oyun kendi kapanıp yeniden açılacak.'; this.changed(); try { this.s = await this.ask('kur', { method: 'POST' }); if (!this.s.ready) throw 0; this.note = 'Yeni sürüm indi. Oyun kapanınca kurulur ve yeniden açılır.'; setTimeout(() => window.close(), 1500); } catch { this.note = 'Güncelleme kurulamadı. İnterneti kontrol edip tekrar dene.'; } return; }
    this.note = 'Denetleniyor…'; this.changed(); try { this.s = await this.ask('denetle', { method: 'POST' }); this.note = this.s.error ? 'GitHub’a ulaşılamadı. İnterneti kontrol edip tekrar dene.' : ''; } catch { this.note = 'Denetlenemedi.'; }
  }
  async setAuto(v) { try { this.s = await this.ask(v ? 'oto-acik' : 'oto-kapali', { method: 'POST' }); } catch { this.note = 'Ayar kaydedilemedi.'; } }
  info() { const s = this.s; return { v: s?.version ?? VERSION, can: !!s, auto: s ? (s.auto ? 1 : 0) : 0, next: s?.next || '', text: this.note || (!s ? 'Oyun Makas.exe ile açılınca güncellemeler buradan yönetilir.' : s.next ? `Yeni sürüm hazır: ${s.next}.` : 'En yeni sürümü kullanıyorsun.') }; }
}
