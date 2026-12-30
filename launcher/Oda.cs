// Oda.cs: the rooms for playing together. A small WebSocket server without any library, so that it needs neither an installation nor
// administrator rights. It knows who is in a room, who runs it, which round is on and what time it is; the driving itself is worked out
// by every player's own game and only passed on here. The file stands on its own: Makas.exe carries it, and it can be built as a
// server for the internet as well. Written for the C# 5 compiler that ships with Windows.
using System; using System.Collections; using System.Collections.Generic; using System.Diagnostics; using System.Globalization; using System.IO; using System.Net; using System.Net.NetworkInformation; using System.Net.Sockets; using System.Security.Cryptography; using System.Text; using System.Text.RegularExpressions; using System.Threading;

public static class Json {
  sealed class R { public string s; public int i; }
  public static object Parse(string s) { R r = new R { s = s }; object v = Val(r, 0); Ws(r); if (r.i != s.Length) throw new FormatException(); return v; }
  static void Ws(R r) { while (r.i < r.s.Length && r.s[r.i] <= ' ') r.i++; }
  static char Next(R r) { Ws(r); if (r.i >= r.s.Length) throw new FormatException(); return r.s[r.i]; }
  static object Val(R r, int deep) {
    if (deep > 8) throw new FormatException(); char c = Next(r);
    if (c == '{') { Dictionary<string, object> o = new Dictionary<string, object>(); r.i++; if (Next(r) == '}') { r.i++; return o; } while (true) { if (Next(r) != '"') throw new FormatException(); string k = Str(r); if (Next(r) != ':') throw new FormatException(); r.i++; o[k] = Val(r, deep + 1); c = Next(r); r.i++; if (c == '}') return o; if (c != ',') throw new FormatException(); } }
    if (c == '[') { List<object> l = new List<object>(); r.i++; if (Next(r) == ']') { r.i++; return l; } while (true) { l.Add(Val(r, deep + 1)); c = Next(r); r.i++; if (c == ']') return l; if (c != ',') throw new FormatException(); } }
    if (c == '"') return Str(r); if (Lit(r, "true")) return true; if (Lit(r, "false")) return false; if (Lit(r, "null")) return null;
    int a = r.i; while (r.i < r.s.Length && "+-.eE0123456789".IndexOf(r.s[r.i]) >= 0) r.i++; double d; if (!double.TryParse(r.s.Substring(a, r.i - a), NumberStyles.Float, CultureInfo.InvariantCulture, out d) || double.IsNaN(d) || double.IsInfinity(d)) throw new FormatException(); return d;
  }
  static bool Lit(R r, string w) { if (string.CompareOrdinal(r.s, r.i, w, 0, w.Length) != 0) return false; r.i += w.Length; return true; }
  static string Str(R r) {
    StringBuilder b = new StringBuilder(); r.i++; while (true) { if (r.i >= r.s.Length) throw new FormatException(); char c = r.s[r.i++]; if (c == '"') return b.ToString(); if (c != '\\') { b.Append(c); continue; } if (r.i >= r.s.Length) throw new FormatException(); c = r.s[r.i++];
      if (c == 'u') { int v; if (r.i + 4 > r.s.Length || !int.TryParse(r.s.Substring(r.i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out v)) throw new FormatException(); b.Append((char)v); r.i += 4; } else b.Append(c == 'n' ? '\n' : c == 't' ? '\t' : c == 'r' ? '\r' : c == 'b' ? '\b' : c == 'f' ? '\f' : c); }
  }
  public static string Write(object v) { StringBuilder b = new StringBuilder(); W(b, v); return b.ToString(); }
  static void W(StringBuilder b, object v) {
    if (v == null) b.Append("null"); else if (v is bool) b.Append((bool)v ? "true" : "false");
    else if (v is string) { b.Append('"'); foreach (char c in (string)v) { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < ' ' || c == '<' || c == '\u2028' || c == '\u2029' || char.IsSurrogate(c)) b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c); } b.Append('"'); }
    else if (v is IDictionary) { b.Append('{'); bool f = true; foreach (DictionaryEntry e in (IDictionary)v) { if (!f) b.Append(','); f = false; W(b, (string)e.Key); b.Append(':'); W(b, e.Value); } b.Append('}'); }
    else if (v is IEnumerable) { b.Append('['); bool f = true; foreach (object e in (IEnumerable)v) { if (!f) b.Append(','); f = false; W(b, e); } b.Append(']'); }
    else b.Append(Convert.ToString(v, CultureInfo.InvariantCulture));
  }
}

// a loose bag of values, as it comes from a player: nothing in it is trusted, every read has a default and limits
public sealed class Bag {
  readonly Dictionary<string, object> o; public Bag(object v) { o = v as Dictionary<string, object> ?? new Dictionary<string, object>(); }
  public bool Has(string k) { return o.ContainsKey(k); }
  public string S(string k, int max) { object v; if (!o.TryGetValue(k, out v) || !(v is string)) return ""; StringBuilder b = new StringBuilder(); foreach (char c in (string)v) if (!char.IsControl(c) && char.GetUnicodeCategory(c) != UnicodeCategory.Format && b.Length < max) b.Append(c); if (b.Length > 0 && char.IsHighSurrogate(b[b.Length - 1])) b.Length--; return b.ToString().Trim(); }
  public double N(string k, double def, double lo, double hi) { object v; if (!o.TryGetValue(k, out v) || !(v is double)) return def; return Math.Min(hi, Math.Max(lo, (double)v)); }
  public int I(string k, int def, int lo, int hi) { return (int)Math.Round(N(k, def, lo, hi)); }
  public bool B(string k, bool def) { object v; if (!o.TryGetValue(k, out v)) return def; if (v is bool) return (bool)v; if (v is double) return (double)v != 0; return def; }
  public string Id(string k, string def) { string s = S(k, 16); return Regex.IsMatch(s, "^[a-z0-9]{1,16}$") ? s : def; }
  public string One(string k, string def, string[] of) { string s = S(k, 16); return Array.IndexOf(of, s) >= 0 ? s : def; }
  public Bag Sub(string k) { object v; o.TryGetValue(k, out v); return new Bag(v); }
  // the software of a car: a few small numbers with short names
  public Dictionary<string, object> Small(string k) { Dictionary<string, object> r = new Dictionary<string, object>(); object v; if (o.TryGetValue(k, out v) && v is Dictionary<string, object>) foreach (KeyValuePair<string, object> e in (Dictionary<string, object>)v) if (r.Count < 12 && e.Value is double && Regex.IsMatch(e.Key, "^[a-z]{1,6}$")) r[e.Key] = (int)Math.Min(9, Math.Max(0, (double)e.Value)); return r; }
}

public sealed class Conn {
  public readonly string Ip; public readonly bool Loop; public Player P; public Room R; public long LastIn, Ping = -1; public volatile bool Dead;
  readonly TcpClient tcp; readonly Stream net; readonly Queue<byte[]> q = new Queue<byte[]>(); readonly OdaServer srv; bool ending; double bin = 150, txt = 30; long rate;
  public Conn(TcpClient t, OdaServer s) { tcp = t; srv = s; tcp.NoDelay = true; net = t.GetStream(); IPAddress a = ((IPEndPoint)t.Client.RemoteEndPoint).Address; Ip = a.ToString(); Loop = IPAddress.IsLoopback(a); }

  public static byte[] Frame(int op, byte[] d, int n) { int h = n < 126 ? 2 : n < 65536 ? 4 : 10; byte[] f = new byte[h + n]; f[0] = (byte)(0x80 | op); if (h == 2) f[1] = (byte)n; else if (h == 4) { f[1] = 126; f[2] = (byte)(n >> 8); f[3] = (byte)n; } else { f[1] = 127; for (int i = 0; i < 8; i++) f[2 + i] = (byte)((long)n >> (56 - 8 * i)); } Buffer.BlockCopy(d, 0, f, h, n); return f; }
  public static byte[] Text(object v) { byte[] b = Encoding.UTF8.GetBytes(Json.Write(v)); return Frame(1, b, b.Length); }
  public void Send(object v) { Put(Text(v), false); }
  // soft: a picture of the moment. A player whose line is full gets the next one instead
  public void Put(byte[] f, bool soft) { lock (q) { if (Dead || ending || (soft && q.Count > 40)) return; if (q.Count > 600) { Close(); return; } q.Enqueue(f); Monitor.Pulse(q); } }
  // says the last word, then hangs up
  public void End(object v) { lock (q) { if (Dead || ending) return; q.Enqueue(Text(v)); q.Enqueue(Frame(8, new byte[] { 3, 232 }, 2)); ending = true; Monitor.Pulse(q); } }
  public void Close() { Dead = true; try { tcp.Close(); } catch { } lock (q) Monitor.Pulse(q); }

  void Writer() {
    try { MemoryStream m = new MemoryStream(); while (true) { bool last; lock (q) { while (q.Count == 0 && !Dead) Monitor.Wait(q); if (Dead) return; m.SetLength(0); while (q.Count > 0 && m.Length < 60000) { byte[] f = q.Dequeue(); m.Write(f, 0, f.Length); } last = ending && q.Count == 0; } net.Write(m.GetBuffer(), 0, (int)m.Length); if (last) { Thread.Sleep(300); Close(); return; } } } catch { Close(); }
  }
  bool Fill(byte[] b, int n) { int at = 0; while (at < n) { int k = net.Read(b, at, n - at); if (k <= 0) return false; at += k; } return true; }
  public void Run() {
    try {
      net.ReadTimeout = 5000; net.WriteTimeout = 8000; if (!Shake()) { Close(); return; } net.ReadTimeout = 15000; LastIn = srv.Now; Thread w = new Thread(Writer); w.IsBackground = true; w.Start();
      byte[] h = new byte[8], mask = new byte[4]; MemoryStream part = new MemoryStream(); int kind = 0;
      while (!Dead) {
        if (!Fill(h, 2)) break; int op = h[0] & 15; bool fin = (h[0] & 128) != 0; if ((h[1] & 128) == 0) break; long n = h[1] & 127; if (n == 126) { if (!Fill(h, 2)) break; n = h[0] << 8 | h[1]; } else if (n == 127) break; if (n + part.Length > 16384) break;
        byte[] d = new byte[n]; if (!Fill(mask, 4) || !Fill(d, (int)n)) break; for (int i = 0; i < d.Length; i++) d[i] ^= mask[i & 3]; LastIn = srv.Now;
        if (op == 8) break; if (op == 9) { Put(Frame(10, d, d.Length), false); continue; } if (op == 10) { long t; if (long.TryParse(Encoding.ASCII.GetString(d), out t)) { long p = Math.Max(0, srv.Now - t); Ping = Ping < 0 ? p : (Ping * 3 + p) / 4; } continue; }
        if (op == 1 || op == 2) { if (part.Length > 0) break; kind = op; } else if (op != 0 || kind == 0) break; if (!fin) { part.Write(d, 0, d.Length); if (part.Length == 0) break; continue; } if (part.Length > 0) { part.Write(d, 0, d.Length); d = part.ToArray(); part.SetLength(0); }
        long now = srv.Now; double dt = (now - rate) / 1000.0; rate = now; bin = Math.Min(150, bin + dt * 120); txt = Math.Min(30, txt + dt * 15);
        if (kind == 2) { if (bin < 1) continue; bin--; if (d.Length > 5) srv.Binary(this, d); } else { if (--txt < -60) break; if (txt < 0) continue; object v; try { v = Json.Parse(new UTF8Encoding(false, true).GetString(d)); } catch (Exception) { break; } srv.Message(this, new Bag(v)); } kind = 0;
      }
    } catch { } finally { Close(); srv.Gone(this); }
  }
  // the handshake. Only the game itself may knock: a web page from somewhere else carries another origin
  bool Shake() {
    byte[] b = new byte[8192]; int n = 0; while (true) { if (n == b.Length) return false; int k = net.Read(b, n, b.Length - n); if (k <= 0) return false; n += k; if (n >= 4 && b[n - 4] == 13 && b[n - 3] == 10 && b[n - 2] == 13 && b[n - 1] == 10) break; }
    Dictionary<string, string> h = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase); string[] l = Encoding.ASCII.GetString(b, 0, n).Split(new[] { "\r\n" }, StringSplitOptions.None); for (int i = 1; i < l.Length; i++) { int c = l[i].IndexOf(':'); if (c > 0) h[l[i].Substring(0, c).Trim()] = l[i].Substring(c + 1).Trim(); }
    string key, from; if (!l[0].StartsWith("GET /makas") || !h.TryGetValue("Sec-WebSocket-Key", out key) || !h.TryGetValue("Origin", out from) || !Regex.IsMatch(from, "^http://(localhost|127\\.0\\.0\\.1)(:\\d{1,5})?$")) { byte[] no = Encoding.ASCII.GetBytes("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"); net.Write(no, 0, no.Length); return false; }
    string acc; using (SHA1 s = SHA1.Create()) acc = Convert.ToBase64String(s.ComputeHash(Encoding.ASCII.GetBytes(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))); byte[] a = Encoding.ASCII.GetBytes("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + acc + "\r\n\r\n"); net.Write(a, 0, a.Length); return true;
  }
}

public sealed class Player {
  public int Id, Paint, Wins, Slot; public string Name, Token, Who, Ip, Car = "m4"; public Dictionary<string, object> Tune = new Dictionary<string, object>(); public bool Ready, Hidden, In, Loaded, Muted; public Conn C; public long Off, Since; public Dictionary<string, object> End; public Queue<long> Talk = new Queue<long>();
  public bool On { get { return C != null; } }
}

public sealed class Room {
  static readonly string[] MODES = { "gezi", "makas", "yaris", "kalkis", "park" }, WX = { "auto", "day", "sunset", "night", "rain", "snow" };
  readonly OdaServer S; public readonly string Code; public string Name, Pass = "", Ver; public int Max = 4; public bool Lock; public readonly List<Player> L = new List<Player>(); readonly HashSet<string> banned = new HashSet<string>();
  string mode = "gezi", zone = "highway", wx = "auto"; double traf = 1; int min = 5, km = 10; bool hit = true, dmg = true, tune = true;
  public string Phase = "lobi"; int round, admin, owner; int maker = -1; long at, end, limit; List<object> table = new List<object>(); bool dirty; long pinged;
  public Room(OdaServer s, string code) { S = s; Code = code; }
  public string Mode { get { return mode; } } public string Zone { get { return zone; } }
  Player By(int id) { return L.Find(delegate(Player p) { return p.Id == id; }); }
  bool Run { get { return Phase == "yukle" || Phase == "tur" || Phase == "son"; } }
  void Say(object v) { byte[] f = Conn.Text(v); foreach (Player p in L) if (p.On) p.C.Put(f, false); }
  void Event(string k, Player p) { Say(new Dictionary<string, object> { { "t", "olay" }, { "k", k }, { "id", p == null ? 0 : p.Id }, { "ad", p == null ? "" : p.Name } }); }

  // everything a screen needs in one message: players that missed something are right again with the next one
  Dictionary<string, object> State() {
    List<object> pl = new List<object>(); foreach (Player p in L) pl.Add(new Dictionary<string, object> { { "id", p.Id }, { "ad", p.Name }, { "araba", p.Car }, { "renk", p.Paint }, { "yazilim", p.Tune }, { "hazir", p.Ready }, { "bagli", p.On }, { "gizli", p.Hidden }, { "turda", p.In }, { "bitti", p.End != null }, { "sus", p.Muted }, { "ping", p.On ? p.C.Ping : -1 }, { "galip", p.Wins }, { "yer", p.Slot } });
    return new Dictionary<string, object> { { "t", "oda" }, { "kod", Code }, { "ad", Name }, { "sifreli", Pass != "" }, { "kilit", Lock }, { "max", Max }, { "yonetici", admin }, { "trafikci", owner }, { "asama", Phase }, { "tur", round }, { "bas", at }, { "son", end }, { "simdi", S.Now }, { "ayar", new Dictionary<string, object> { { "mode", mode }, { "zone", zone }, { "wx", wx }, { "traf", traf }, { "min", min }, { "km", km }, { "hit", hit }, { "dmg", dmg }, { "tune", tune } } }, { "oyuncular", pl }, { "tablo", table } };
  }
  void Push() { dirty = false; Say(State()); }

  public void Join(Conn c, Bag m) {
    Player p = new Player { C = c, Token = S.Secret(), Who = m.S("kim", 40), Ip = c.Ip }; for (p.Id = 1; By(p.Id) != null; p.Id++) { } string n = m.S("ad", 16); if (n == "") n = "Oyuncu"; string u = n; for (int i = 2; L.Exists(delegate(Player q) { return string.Equals(q.Name, u, StringComparison.OrdinalIgnoreCase); }); i++) u = (n.Length > 13 ? n.Substring(0, 13) : n) + " " + i; p.Name = u; Dress(p, m); c.P = p; c.R = this; if (L.Count == 0) { admin = p.Id; if (maker < 0) maker = p.Id; } L.Add(p); Hello(p); Event("geldi", p); Push();
  }
  void Hello(Player p) { p.C.Send(new Dictionary<string, object> { { "t", "hos" }, { "id", p.Id }, { "anahtar", p.Token }, { "simdi", S.Now } }); }
  // why somebody may not come in; null: welcome
  public string Refuse(Conn c, Bag m) { if (banned.Contains(m.S("kim", 40)) || (!c.Loop && banned.Contains(c.Ip))) return "yasak"; if (m.S("surum", 16) != Ver) return "surum"; if (Pass != "" && m.S("sifre", 24) != Pass) return "sifre"; if (Lock) return "kilit"; return L.Count >= Max ? "dolu" : null; }
  public bool Back(Conn c, string token) { Player p = L.Find(delegate(Player q) { return q.Token == token; }); if (p == null) return false; Conn old = p.C; p.C = c; c.P = p; c.R = this; if (old != null) { old.P = null; old.Close(); } Hello(p); Event("dondu", p); Push(); return true; }
  static void Dress(Player p, Bag m) { p.Car = m.Id("araba", p.Car); p.Paint = m.I("renk", p.Paint, 0, 30); if (m.Has("yazilim")) p.Tune = m.Small("yazilim"); }
  public void Settings(Bag m) {
    if (m.Has("ad")) { string n = m.S("ad", 24); if (n != "") Name = n; } if (m.Has("sifre")) Pass = m.S("sifre", 24); Max = Math.Max(Math.Max(2, L.Count), m.I("max", Max, 2, 4)); if (Run) return;
    string was = mode; mode = m.One("mode", mode, MODES); zone = m.Id("zone", zone); wx = m.One("wx", wx, WX); traf = m.N("traf", traf, 0, 1.5); min = m.I("min", min, 1, 30); km = m.I("km", km, 1, 60); hit = m.B("hit", hit); dmg = m.B("dmg", dmg); tune = m.B("tune", tune); if (Phase == "lobi" && was != mode) foreach (Player p in L) p.Ready = false;
  }

  public void Gone(Player p) { p.C = null; p.Off = S.Now; p.Hidden = false; Event("koptu", p); Owner(); Push(); }
  void Remove(Player p, string why) { L.Remove(p); if (p.Id == maker) maker = 0; if (p.C != null) { p.C.P = null; p.C.R = null; } if (L.Count == 0) return; Event(why, p); if (admin == p.Id) { Player n = L.Find(delegate(Player q) { return q.On; }) ?? L[0]; admin = n.Id; Event("yonetici", n); } if (Run && !L.Exists(delegate(Player q) { return q.In; })) Lobby(); Owner(); Push(); }
  // the player whose game drives the traffic for everybody
  void Owner() { Player o = By(owner); if (o != null && o.In && o.On && !o.Hidden && o.Loaded) return; o = L.Find(delegate(Player q) { return q.In && q.On && !q.Hidden && q.Loaded; }); owner = o == null ? 0 : o.Id; }
  void Lobby() { Phase = "lobi"; at = end = 0; owner = 0; foreach (Player p in L) { p.In = p.Loaded = p.Ready = false; p.End = null; } }

  void Start() { round++; Phase = "yukle"; at = end = 0; owner = 0; table = new List<object>(); limit = S.Now + 25000; int k = 0; foreach (Player p in L) { p.In = p.On; p.Loaded = false; p.End = null; p.Ready = false; if (p.In) { p.Slot = k++; p.Since = S.Now; } } }
  void Go() { Phase = "tur"; at = S.Now + (mode == "gezi" ? 0 : 4200); end = mode == "makas" || mode == "park" ? at + min * 60000L : mode == "yaris" ? at + 45 * 60000L : mode == "kalkis" ? at + 60000 : 0; Owner(); }
  void Collect() { Phase = "son"; limit = S.Now + 2500; }
  void Finish() {
    List<Player> l = L.FindAll(delegate(Player p) { return p.In; }); bool race = mode == "yaris" || mode == "kalkis"; l.Sort(delegate(Player a, Player b) { Bag x = new Bag(a.End), y = new Bag(b.End); if (race) { double m = x.N("ms", 0, 0, 1e9), n = y.N("ms", 0, 0, 1e9); if (m > 0 && n > 0) return m.CompareTo(n); if (m > 0 || n > 0) return m > 0 ? -1 : 1; return y.N("yol", 0, 0, 1e9).CompareTo(x.N("yol", 0, 0, 1e9)); } return y.N("puan", 0, 0, 1e12).CompareTo(x.N("puan", 0, 0, 1e12)); });
    table = new List<object>(); foreach (Player p in l) { Dictionary<string, object> r = p.End == null ? new Dictionary<string, object>() : new Dictionary<string, object>(p.End); r["id"] = p.Id; r["ad"] = p.Name; r["araba"] = p.Car; table.Add(r); } if (l.Count > 1 && l[0].End != null && (!race || new Bag(l[0].End).N("ms", 0, 0, 1e9) > 0)) l[0].Wins++;
    Phase = "sonuc"; at = end = 0; owner = 0; foreach (Player p in L) { p.In = p.Loaded = p.Ready = false; } for (int i = L.Count - 1; i >= 0; i--) if (!L[i].On) Remove(L[i], "gitti");
  }

  public void Tick() {
    long now = S.Now; if (now - pinged >= 1000) { pinged = now; byte[] t = Encoding.ASCII.GetBytes(now.ToString(CultureInfo.InvariantCulture)), f = Conn.Frame(9, t, t.Length); foreach (Player p in L) if (p.On) p.C.Put(f, false); if (Phase == "lobi" || Phase == "sonuc") dirty = true; }
    for (int i = L.Count - 1; i >= 0; i--) { Player p = L[i]; if (p.On && now - p.C.LastIn > 9000) { Conn c = p.C; c.P = null; c.Close(); Gone(p); } else if (!p.On && now - p.Off > (Run && p.In ? 30000 : 10000)) Remove(p, "gitti"); } if (L.Count == 0) return;
    if (Phase == "yukle") { bool all = true; foreach (Player p in L) if (p.In && p.On && !p.Loaded) all = false; if (all || now > limit) { foreach (Player p in L) if (p.In && !p.Loaded && now > limit) p.In = false; if (L.Exists(delegate(Player q) { return q.In; })) Go(); else Lobby(); dirty = true; } }
    else if (Phase == "tur") { if (mode != "gezi" && L.FindAll(delegate(Player q) { return q.In && q.On && q.End == null; }).Count == 0) { Collect(); dirty = true; } else if (end > 0 && now >= end) { Collect(); dirty = true; } }
    else if (Phase == "son") { bool all = true; foreach (Player p in L) if (p.In && p.On && p.End == null) all = false; if (now > limit || (all && now > limit - 1300)) { Finish(); dirty = true; } }
    if (dirty) Push();
  }

  public void Binary(Player p, byte[] d) {
    if (!p.In || !Run) return; d[1] = (byte)p.Id; if (d[0] == 1) { if (d.Length != OdaServer.STATE) return; } else if (d[0] == 2) { if (p.Id != owner) return; } else if (d[0] == 3) { Player o = By(owner); if (o != null && o != p && o.On) o.C.Put(Conn.Frame(2, d, d.Length), false); return; } else return;
    byte[] f = Conn.Frame(2, d, d.Length); foreach (Player q in L) if (q != p && q.On && q.In) q.C.Put(f, true);
  }
  public void Message(Player p, Bag m) {
    string t = m.S("t", 12); bool boss = p.Id == admin;
    if (t == "z") { p.C.Send(new Dictionary<string, object> { { "t", "z" }, { "c", m.N("c", 0, 0, 1e15) }, { "s", S.Now } }); return; }
    if (t == "ben") { if (!p.In) Dress(p, m); }
    else if (t == "hazir") p.Ready = m.B("v", false);
    else if (t == "gizli") { p.Hidden = m.B("v", false); Owner(); }
    else if (t == "yuklendi") { if (p.In && m.I("tur", -1, -1, int.MaxValue) == round) { p.Loaded = true; if (Phase == "tur") Owner(); } }
    else if (t == "gir") { if (Phase != "tur" || mode != "gezi" || p.In) return; int k = 0; while (L.Exists(delegate(Player q) { return q.In && q.Slot == k; })) k++; p.In = true; p.Loaded = false; p.Slot = k; p.End = null; }
    else if (t == "cik") { if (p.In && Run) { p.In = p.Loaded = false; Event("birakti", p); if (!L.Exists(delegate(Player q) { return q.In; })) Lobby(); Owner(); } }
    else if (t == "ayril") { if (p.Id == maker && m.B("kapat", false)) { Shut(); return; } Conn c = p.C; Remove(p, "gitti"); c.Close(); return; }
    else if (t == "sonuc") {
      if (!p.In || m.I("tur", -1, -1, int.MaxValue) != round || (Phase != "tur" && Phase != "son") || p.End != null) return; bool race = mode == "yaris" || mode == "kalkis"; double ms = m.N("ms", 0, 0, 1e8); if (!race) { if (Phase != "son") return; ms = 0; } else if (Phase == "tur") { if (ms <= 0 || ms > S.Now - at + 1000) return; } else if (ms > S.Now - at + 1000) ms = 0;
      p.End = new Dictionary<string, object> { { "ms", ms }, { "puan", m.N("puan", 0, 0, 1e11) }, { "makas", m.I("makas", 0, 0, 1000000) }, { "seri", m.I("seri", 0, 0, 1000000) }, { "hiz", m.N("hiz", 0, 0, 700) }, { "yol", m.N("yol", 0, 0, 1e7) }, { "kaza", m.I("kaza", 0, 0, 100000) }, { "yan", m.N("yan", 0, 0, 1e5) }, { "a", m.N("a", 0, 0, 1000) }, { "b", m.N("b", 0, 0, 1000) }, { "q", m.N("q", 0, 0, 1000) } };
      if (race && ms > 0) { long cut = S.Now + (mode == "yaris" ? 60000 : 20000); if (end == 0 || cut < end) end = cut; Event("bitirdi", p); }
    }
    else if (t == "yaz") {
      string x = m.S("x", 140); int h = m.I("h", -1, -1, 20); if ((x == "" && h < 0) || p.Muted) return; long now = S.Now; while (p.Talk.Count > 0 && now - p.Talk.Peek() > 6000) p.Talk.Dequeue(); if (p.Talk.Count >= 5) return; p.Talk.Enqueue(now); Say(new Dictionary<string, object> { { "t", "yaz" }, { "id", p.Id }, { "ad", p.Name }, { "x", x }, { "h", h } }); return;
    }
    else if (boss) {
      Player o = By(m.I("id", 0, 0, 99)); if (t == "ayar") Settings(m);
      else if (t == "basla") { if (Phase == "yukle" || Phase == "tur" || Phase == "son") return; if (!m.B("zorla", false)) foreach (Player q in L) if (q != p && q.On && !q.Ready) { p.C.Send(new Dictionary<string, object> { { "t", "olay" }, { "k", "bekle" }, { "id", q.Id }, { "ad", q.Name } }); return; } Start(); }
      else if (t == "bitir") { if (Phase == "yukle" || (Phase == "tur" && mode == "gezi")) Lobby(); else if (Phase == "tur") Collect(); else return; }
      else if (t == "lobi") { Lobby(); for (int i = L.Count - 1; i >= 0; i--) if (!L[i].On) Remove(L[i], "gitti"); }
      else if (t == "kilit") Lock = m.B("v", false);
      else if (t == "sus") { if (o == null || o == p) return; o.Muted = !o.Muted; }
      else if (t == "devret") { if (o == null || !o.On || o == p) return; admin = o.Id; Event("yonetici", o); }
      else if (t == "at" || t == "yasak") { if (o == null || o == p) return; if (t == "yasak") { if (o.Who != "") banned.Add(o.Who); if (!(o.C != null && o.C.Loop) && o.Ip != "127.0.0.1") banned.Add(o.Ip); } if (o.On) o.C.End(new Dictionary<string, object> { { "t", "hata" }, { "k", t == "at" ? "atildin" : "yasak" } }); Remove(o, t == "at" ? "atildi" : "yasaklandi"); return; }
      else return;
    } else return;
    dirty = true; if (t != "ben" && t != "gizli") Push();
  }
  public void Shut() { Player[] all = L.ToArray(); L.Clear(); foreach (Player p in all) if (p.On) { Conn c = p.C; c.P = null; c.R = null; c.End(new Dictionary<string, object> { { "t", "hata" }, { "k", "kapandi" } }); } }
  public Dictionary<string, object> Card() { return new Dictionary<string, object> { { "kod", Code }, { "ad", Name }, { "kisi", L.Count }, { "max", Max }, { "sifreli", Pass != "" }, { "kilit", Lock }, { "mode", mode }, { "zone", zone }, { "asama", Phase }, { "surum", Ver } }; }
}

public sealed class OdaServer {
  public const int PROTO = 1, STATE = 72, UDP = 5229; const string ASK = "makas-oda?";
  readonly Stopwatch clock = Stopwatch.StartNew(); readonly object gate = new object(); readonly Dictionary<string, Room> rooms = new Dictionary<string, Room>(); readonly Dictionary<string, List<long>> wrong = new Dictionary<string, List<long>>(); readonly List<Conn> conns = new List<Conn>(); readonly bool open; TcpListener tcp; UdpClient udp; volatile bool on; long idle; public int Port; public bool Local; // Local: only this computer can get in, for tests
  // open: everybody may create rooms (a server on the internet). Otherwise only the game on this computer may
  public OdaServer(bool open) { this.open = open; }
  public long Now { get { return clock.ElapsedMilliseconds; } }
  public bool On { get { return on; } }
  public string Secret() { byte[] b = new byte[16]; using (RandomNumberGenerator r = RandomNumberGenerator.Create()) r.GetBytes(b); return BitConverter.ToString(b).Replace("-", "").ToLowerInvariant(); }

  public bool Start(int first, int count) {
    lock (gate) {
      if (on) return true; for (Port = first; Port < first + count; Port++) { TcpListener l = new TcpListener(Local ? IPAddress.Loopback : IPAddress.Any, Port); try { l.ExclusiveAddressUse = true; l.Start(16); tcp = l; break; } catch (SocketException) { } } if (tcp == null) return false; on = true; idle = Now;
      Bg(Accept); Bg(Ticker); try { udp = new UdpClient(); udp.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.ReuseAddress, true); udp.Client.Bind(new IPEndPoint(Local ? IPAddress.Loopback : IPAddress.Any, UDP)); Bg(Answer); } catch (SocketException) { udp = null; } return true;
    }
  }
  static void Bg(ThreadStart f) { Thread t = new Thread(f); t.IsBackground = true; t.Start(); }
  public void Stop() { lock (gate) { if (!on) return; on = false; foreach (Room r in rooms.Values) r.Shut(); rooms.Clear(); try { tcp.Stop(); } catch { } tcp = null; if (udp != null) { try { udp.Close(); } catch { } udp = null; } } Thread.Sleep(350); lock (gate) { foreach (Conn c in conns.ToArray()) c.Close(); } }
  void Accept() {
    TcpListener l = tcp; while (on && tcp == l) { try { TcpClient t = l.AcceptTcpClient(); Conn c; try { c = new Conn(t, this); } catch { t.Close(); continue; } bool full; lock (gate) { int same = 0; foreach (Conn q in conns) if (q.Ip == c.Ip) same++; full = conns.Count >= 400 || (same >= 12 && !c.Loop); if (!full) { conns.Add(c); idle = Now; } } if (full) { c.Close(); continue; } Bg(c.Run); } catch { if (on) Thread.Sleep(50); } }
  }
  void Ticker() {
    while (on) { Thread.Sleep(40); bool stop = false; lock (gate) { if (!on) return; List<string> empty = null; foreach (Room r in new List<Room>(rooms.Values)) { try { r.Tick(); } catch (Exception e) { Trace.WriteLine(e); } if (r.L.Count == 0) (empty ?? (empty = new List<string>())).Add(r.Code); } if (empty != null) foreach (string k in empty) rooms.Remove(k); if (rooms.Count > 0 || conns.Count > 0) idle = Now; else stop = !open && Now - idle > 120000; } if (stop) { Stop(); return; } } // nobody there any more: the door is shut again
  }
  public void Gone(Conn c) { lock (gate) { conns.Remove(c); Player p = c.P; if (p != null && p.C == c && c.R != null) c.R.Gone(p); c.P = null; } }
  public void Binary(Conn c, byte[] d) { lock (gate) { if (c.P != null && c.R != null) c.R.Binary(c.P, d); } }
  public void Message(Conn c, Bag m) {
    lock (gate) {
      if (!on) return; if (c.P != null && c.R != null) { c.R.Message(c.P, m); return; } string t = m.S("t", 12); if (t != "kur" && t != "katil") return;
      if (m.I("proto", 0, 0, 9999) != PROTO) { No(c, "surum", ""); return; } string code = m.S("kod", 8); Room r;
      if (t == "kur") { if (!open && !c.Loop) { No(c, "izin", ""); return; } if (rooms.Count >= 100) { No(c, "dolu", ""); return; } Random z = new Random(Secret().GetHashCode()); do code = z.Next(1000, 10000).ToString(CultureInfo.InvariantCulture); while (rooms.ContainsKey(code)); r = new Room(this, code) { Ver = m.S("surum", 16), Name = "Makas odası" }; r.Settings(m.Sub("oda")); rooms[code] = r; r.Join(c, m); return; }
      if (code == "" && rooms.Count == 1) foreach (Room q in rooms.Values) code = q.Code; if (!rooms.TryGetValue(code, out r)) { No(c, "yok", ""); return; } string tok = m.S("anahtar", 40); if (tok != "" && r.Back(c, tok)) return;
      List<long> w; if (!wrong.TryGetValue(c.Ip, out w)) w = new List<long>(); w.RemoveAll(delegate(long x) { return Now - x > 60000; }); if (w.Count >= 8) { No(c, "bekle", ""); return; } string no = r.Refuse(c, m); if (no == "sifre" && m.S("sifre", 24) != "") { w.Add(Now); wrong[c.Ip] = w; } if (no != null) No(c, no, r.Ver); else r.Join(c, m);
    }
  }
  static void No(Conn c, string k, string v) { c.End(new Dictionary<string, object> { { "t", "hata" }, { "k", k }, { "surum", v } }); }

  // ---- finding each other in the same network -------------------------------------------------------------------------
  void Answer() {
    UdpClient u = udp; while (on && udp == u) { try { IPEndPoint from = new IPEndPoint(IPAddress.Any, 0); byte[] q = u.Receive(ref from); if (q.Length > 64 || Encoding.ASCII.GetString(q) != ASK) continue; List<object> l = new List<object>(); lock (gate) foreach (Room r in rooms.Values) if (r.L.Count > 0 && l.Count < 8) l.Add(r.Card()); if (l.Count == 0) continue; byte[] a = Encoding.UTF8.GetBytes(Json.Write(new Dictionary<string, object> { { "makas", PROTO }, { "port", Port }, { "odalar", l } })); u.Send(a, a.Length, from); } catch { if (on) Thread.Sleep(30); } }
  }
  static List<UnicastIPAddressInformation> Cards() {
    List<UnicastIPAddressInformation> l = new List<UnicastIPAddressInformation>(), back = new List<UnicastIPAddressInformation>(); foreach (NetworkInterface n in NetworkInterface.GetAllNetworkInterfaces()) { if (n.OperationalStatus != OperationalStatus.Up || n.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue; IPInterfaceProperties p = n.GetIPProperties(); bool gate = false; foreach (GatewayIPAddressInformation g in p.GatewayAddresses) if (g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any)) gate = true; foreach (UnicastIPAddressInformation a in p.UnicastAddresses) if (a.Address.AddressFamily == AddressFamily.InterNetwork && !a.Address.ToString().StartsWith("169.254.")) (gate ? l : back).Add(a); } l.AddRange(back); return l;
  }
  // the addresses of this computer; the ones that lead to a router come first
  public static List<string> Mine() { List<string> l = new List<string>(); try { foreach (UnicastIPAddressInformation a in Cards()) l.Add(a.Address.ToString()); } catch { } return l; }
  // calls into the network and collects the rooms that answer
  public static List<object> Look(int wait) {
    Dictionary<string, object> found = new Dictionary<string, object>(); List<object> l = new List<object>(); HashSet<string> own = new HashSet<string>(Mine()); byte[] q = Encoding.ASCII.GetBytes(ASK);
    using (UdpClient u = new UdpClient(new IPEndPoint(IPAddress.Any, 0))) {
      u.EnableBroadcast = true; try { u.Client.IOControl(-1744830452, new byte[4], null); } catch { } List<IPAddress> to = new List<IPAddress> { IPAddress.Loopback, IPAddress.Broadcast }; try { foreach (UnicastIPAddressInformation a in Cards()) { byte[] i = a.Address.GetAddressBytes(), k = a.IPv4Mask.GetAddressBytes(); for (int j = 0; j < 4; j++) i[j] |= (byte)~k[j]; to.Add(new IPAddress(i)); } } catch { }
      Stopwatch w = Stopwatch.StartNew(); int sent = 0; while (w.ElapsedMilliseconds < wait) {
        if (sent < 2 && w.ElapsedMilliseconds >= sent * 250) { sent++; foreach (IPAddress a in to) try { u.Send(q, q.Length, new IPEndPoint(a, UDP)); } catch { } } if (u.Available == 0) { Thread.Sleep(15); continue; }
        try { IPEndPoint from = new IPEndPoint(IPAddress.Any, 0); byte[] b = u.Receive(ref from); if (b.Length > 8192) continue; Dictionary<string, object> o = Json.Parse(Encoding.UTF8.GetString(b)) as Dictionary<string, object>; if (o == null || !o.ContainsKey("makas")) continue; Bag g = new Bag(o); int port = g.I("port", 0, 0, 65535); List<object> rs = o["odalar"] as List<object>; if (rs == null || port < 1024) continue; string ip = from.Address.ToString(); bool me = IPAddress.IsLoopback(from.Address) || own.Contains(ip); if (me) ip = "127.0.0.1";
          foreach (object r in rs) { Bag c = new Bag(r); string key = ip + ":" + port + "/" + c.S("kod", 8); if (found.ContainsKey(key) || found.Count >= 40) continue; Dictionary<string, object> v = new Dictionary<string, object> { { "ip", ip }, { "port", port }, { "kod", c.S("kod", 8) }, { "ad", c.S("ad", 24) }, { "kisi", c.I("kisi", 0, 0, 99) }, { "max", c.I("max", 0, 0, 99) }, { "sifreli", c.B("sifreli", false) }, { "kilit", c.B("kilit", false) }, { "mode", c.Id("mode", "gezi") }, { "zone", c.Id("zone", "highway") }, { "asama", c.Id("asama", "lobi") }, { "surum", c.S("surum", 16) } }; found[key] = v; l.Add(v); }
        } catch { }
      }
    } return l;
  }
}
