// Makas.exe: carries the whole game inside itself, serves it to this computer only and opens it in its own window.
// At start it looks at the newest release on GitHub; if that is newer it is downloaded, checked, put in place and started.
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.IO; using System.Management; using System.Net; using System.Reflection; using System.Security.Cryptography; using System.Text; using System.Text.RegularExpressions; using System.Threading; using System.Windows.Forms;
[assembly: AssemblyTitle("Makas")] [assembly: AssemblyProduct("Makas")] [assembly: AssemblyVersion("0.0.0.0")]
static class Program {
  static readonly Dictionary<string, byte[]> Files = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
  static readonly Dictionary<string, string> Mime = new Dictionary<string, string> { {".html","text/html; charset=utf-8"},{".js","text/javascript; charset=utf-8"},{".css","text/css; charset=utf-8"},{".webp","image/webp"},{".woff2","font/woff2"},{".glb","model/gltf-binary"},{".hdr","application/octet-stream"} };
  static readonly string Dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MakasOyun");
  static int port; static readonly OdaServer Oda = new OdaServer(false); // the room server only listens while somebody plays together, see Oda.cs
  [STAThread] static int Main(string[] args) {
    try {
      ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; Application.EnableVisualStyles(); int secs = 0; foreach (string s in args) if (s == "--test") secs = 20; else if (s.StartsWith("--test=")) int.TryParse(s.Substring(7), out secs); bool test = Oda.Local = secs > 0, fresh = Array.IndexOf(args, "--guncellendi") >= 0;
      Update.Clean(); if (!test && !fresh && Update.Auto && Update.Look(4000) && Update.Window() && Update.Swap()) return 0;
      Load(); HttpListener srv = Listen(out port);
      if (srv == null) { MessageBox.Show("Oyun için boş bir bağlantı noktası bulunamadı. Bilgisayarı yeniden başlatıp tekrar dene.", "Makas"); return 1; }
      Thread t = new Thread(delegate() { while (srv.IsListening) { try { HttpListenerContext c = srv.GetContext(); ThreadPool.QueueUserWorkItem(delegate { Serve(c); }); } catch { } } }); t.IsBackground = true; t.Start();
      string url = "http://localhost:" + port + "/", edge = Edge();
      if (test) { Thread.Sleep(secs * 1000); Oda.Stop(); return 0; }
      if (edge == null) { Process.Start(url); MessageBox.Show("Oyun tarayıcında açıldı. Oyunu bitirince Tamam'a bas.", "Makas"); Oda.Stop(); return 0; }
      Process.Start(new ProcessStartInfo(edge, "--app=" + url + " --user-data-dir=\"" + Dir + "\" --start-fullscreen --no-first-run --no-default-browser-check --disable-background-mode --autoplay-policy=no-user-gesture-required --force_high_performance_gpu --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --disable-features=CalculateNativeWinOcclusion") { UseShellExecute = false });
      Thread.Sleep(6000); while (Open(Dir)) Thread.Sleep(1500);
      Oda.Stop(); srv.Stop(); if (Update.Ready) Update.Swap(); return 0;
    } catch (Exception e) { MessageBox.Show("Oyun açılamadı: " + e.Message, "Makas"); return 1; }
  }
  static void Load() {
    using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("oyun")) using (BinaryReader r = new BinaryReader(s, Encoding.UTF8)) { int n = r.ReadInt32(); for (int i = 0; i < n; i++) { string p = Encoding.UTF8.GetString(r.ReadBytes(r.ReadInt32())); Files["/" + p] = r.ReadBytes(r.ReadInt32()); } }
  }
  // the first port keeps the records; the others are only used when something else holds it
  static HttpListener Listen(out int port) { for (port = 5210; port < 5220; port++) { HttpListener l = new HttpListener(); l.Prefixes.Add("http://localhost:" + port + "/"); try { l.Start(); return l; } catch (HttpListenerException) { } } return null; }
  static void Serve(HttpListenerContext c) {
    try { string p = Uri.UnescapeDataString(c.Request.Url.AbsolutePath); if (p.StartsWith("/api/")) { Api(c, p.Substring(5)); return; } if (p == "/") p = "/index.html"; byte[] b; HttpListenerResponse o = c.Response; if (Files.TryGetValue(p, out b)) { string m; o.ContentType = Mime.TryGetValue(Path.GetExtension(p).ToLowerInvariant(), out m) ? m : "application/octet-stream"; o.Headers["Cache-Control"] = "no-cache"; o.ContentLength64 = b.Length; if (c.Request.HttpMethod != "HEAD") o.OutputStream.Write(b, 0, b.Length); } else o.StatusCode = 404; o.Close(); } catch { }
  }
  // the settings page of the game talks to the updater here; other web pages are turned away
  static void Api(HttpListenerContext c, string what) {
    bool error = false, post = c.Request.HttpMethod == "POST"; string from = c.Request.Headers["Origin"]; if ((post && from != "http://localhost:" + port) || (what != "surum" && !post)) { c.Response.StatusCode = 403; c.Response.Close(); return; }
    if (what.StartsWith("oda-")) { Rooms(c, what.Substring(4)); return; }
    if (what == "denetle") error = !Update.Look(8000) && Update.Failed; else if (what == "kur") error = !Update.Download(null); else if (what == "oto-acik") Update.Auto = true; else if (what == "oto-kapali") Update.Auto = false;
    byte[] b = Encoding.UTF8.GetBytes("{\"version\":\"" + Update.Mine.ToString(3) + "\",\"next\":\"" + (Update.Next == null ? "" : Update.Next.ToString(3)) + "\",\"auto\":" + (Update.Auto ? "true" : "false") + ",\"ready\":" + (Update.Ready ? "true" : "false") + ",\"error\":" + (error ? "true" : "false") + "}");
    Json_(c, b);
  }
  // playing together: ac opens the door of this computer, ara looks for rooms in the network, duvar asks what the Windows firewall does with us
  static void Rooms(HttpListenerContext c, string what) {
    Dictionary<string, object> o = new Dictionary<string, object>();
    if (what == "ac") { o["ok"] = Oda.Start(5230, 10); o["port"] = Oda.Port; o["ip"] = OdaServer.Mine(); } else if (what == "ara") { try { o["odalar"] = OdaServer.Look(900); } catch (Exception) { o["odalar"] = new List<object>(); } }
    else if (what == "duvar") o["duvar"] = Oda.Local ? "izinli" : Wall(); else if (what == "izin") { try { Process.Start("control.exe", "/name Microsoft.WindowsFirewall /page pageConfigureApps"); o["ok"] = true; } catch { o["ok"] = false; } } else { c.Response.StatusCode = 404; c.Response.Close(); return; }
    Json_(c, Encoding.UTF8.GetBytes(Json.Write(o)));
  }
  static object Get(object o, string k, params object[] a) { return o.GetType().InvokeMember(k, BindingFlags.GetProperty, null, o, a); }
  // only looks: kapali (no firewall), izinli, engelli, sorulmadi (Windows has not asked yet), bilinmiyor
  static string Wall() {
    try { object p = Activator.CreateInstance(Type.GetTypeFromProgID("HNetCfg.FwPolicy2")); int now = Convert.ToInt32(Get(p, "CurrentProfileTypes")); bool any = false; foreach (int k in new[] { 1, 2, 4 }) if ((now & k) != 0 && Convert.ToBoolean(Get(p, "FirewallEnabled", k))) any = true; if (!any) return "kapali"; string r = "sorulmadi", me = Assembly.GetExecutingAssembly().Location;
      foreach (object q in (System.Collections.IEnumerable)Get(p, "Rules")) { string a = Get(q, "ApplicationName") as string; if (a == null || !string.Equals(Environment.ExpandEnvironmentVariables(a), me, StringComparison.OrdinalIgnoreCase) || Convert.ToInt32(Get(q, "Direction")) != 1 || !Convert.ToBoolean(Get(q, "Enabled")) || (Convert.ToInt32(Get(q, "Profiles")) & now) == 0) continue; int proto = Convert.ToInt32(Get(q, "Protocol")); if (proto != 6 && proto != 256) continue; if (Convert.ToInt32(Get(q, "Action")) == 0) return "engelli"; r = "izinli"; } return r;
    } catch { return "bilinmiyor"; }
  }
  static void Json_(HttpListenerContext c, byte[] b) {
    c.Response.ContentType = "application/json; charset=utf-8"; c.Response.Headers["Cache-Control"] = "no-store"; c.Response.ContentLength64 = b.Length; c.Response.OutputStream.Write(b, 0, b.Length); c.Response.Close();
  }
  static string Edge() { foreach (Environment.SpecialFolder f in new[] { Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.LocalApplicationData }) { string p = Path.Combine(Environment.GetFolderPath(f), "Microsoft\\Edge\\Application\\msedge.exe"); if (File.Exists(p)) return p; } return null; }
  static bool Open(string dir) { using (ManagementObjectSearcher q = new ManagementObjectSearcher("SELECT CommandLine FROM Win32_Process WHERE Name='msedge.exe'")) foreach (ManagementObject o in q.Get()) { string s = o["CommandLine"] as string; if (s != null && s.IndexOf(dir, StringComparison.OrdinalIgnoreCase) >= 0 && s.IndexOf("--type=") < 0) return true; } return false; }
}
static class Update {
  const string Repo = "https://github.com/@REPO@/releases";
  static readonly string Exe = Assembly.GetExecutingAssembly().Location, New = Exe + ".yeni", Old = Exe + ".eski", Off = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MakasOyun", "guncelleme-kapali");
  public static readonly Version Mine = Assembly.GetExecutingAssembly().GetName().Version; public static Version Next; public static bool Ready, Failed; static string hash; static long size; static readonly object Gate = new object();
  public static bool Auto { get { return !File.Exists(Off); } set { try { if (value) File.Delete(Off); else { Directory.CreateDirectory(Path.GetDirectoryName(Off)); File.WriteAllText(Off, ""); } } catch { } } }
  public static void Clean() { for (int i = 0; i < 6; i++) { try { if (File.Exists(Old)) File.Delete(Old); if (File.Exists(New)) File.Delete(New); return; } catch { Thread.Sleep(300); } } }
  // surum.json lies next to Makas.exe in every release: {"version":"2.0.0","size":123,"sha256":"…"}
  public static bool Look(int wait) {
    Failed = false; try {
      HttpWebRequest q = (HttpWebRequest)WebRequest.Create(Repo + "/latest/download/surum.json"); q.Timeout = wait; q.ReadWriteTimeout = wait; q.UserAgent = "Makas"; q.CachePolicy = new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore); string s; using (WebResponse a = q.GetResponse()) using (StreamReader r = new StreamReader(a.GetResponseStream())) s = r.ReadToEnd();
      Match v = Regex.Match(s, "\"version\"\\s*:\\s*\"(\\d+\\.\\d+\\.\\d+)\""), h = Regex.Match(s, "\"sha256\"\\s*:\\s*\"([0-9a-fA-F]{64})\""), z = Regex.Match(s, "\"size\"\\s*:\\s*(\\d+)"); if (!v.Success || !h.Success || !z.Success) { Failed = true; return false; }
      Version n = new Version(v.Groups[1].Value + ".0"); hash = h.Groups[1].Value.ToLowerInvariant(); size = long.Parse(z.Groups[1].Value); Next = n > Mine ? n : null; return Next != null;
    } catch { Failed = true; return false; }
  }
  public static bool Download(Action<int> step) {
    lock (Gate) { if (Ready) return true; if (Next == null) return false; try {
      HttpWebRequest q = (HttpWebRequest)WebRequest.Create(Repo + "/download/v" + Next.ToString(3) + "/Makas.exe"); q.Timeout = 15000; q.ReadWriteTimeout = 20000; q.UserAgent = "Makas"; long got = 0; string sum;
      using (WebResponse a = q.GetResponse()) using (Stream i = a.GetResponseStream()) using (FileStream o = File.Create(New)) using (SHA256 sha = SHA256.Create()) { byte[] b = new byte[131072]; int n; while ((n = i.Read(b, 0, b.Length)) > 0) { got += n; if (got > size) throw new IOException(); o.Write(b, 0, n); sha.TransformBlock(b, 0, n, null, 0); if (step != null) step((int)(got * 100 / size)); } sha.TransformFinalBlock(b, 0, 0); sum = BitConverter.ToString(sha.Hash).Replace("-", "").ToLowerInvariant(); }
      if (got != size || sum != hash) { File.Delete(New); return false; } Ready = true; return true;
    } catch { try { File.Delete(New); } catch { } return false; } }
  }
  // Windows lets a running program be renamed: the old one steps aside, the new one takes its name and starts
  public static bool Swap() {
    try { File.Move(Exe, Old); } catch { return false; } try { File.Move(New, Exe); } catch { try { File.Move(Old, Exe); } catch { } return false; }
    try { Process.Start(new ProcessStartInfo(Exe, "--guncellendi") { UseShellExecute = false }); return true; } catch { try { File.Move(Exe, New); File.Move(Old, Exe); } catch { } return false; }
  }
  // a small window with the progress; closing it starts the old version
  public static bool Window() {
    bool ok = false, end = false; int at = 0; Form f = new Form { Text = "Makas", ClientSize = new Size(420, 120), FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false, StartPosition = FormStartPosition.CenterScreen, BackColor = Color.FromArgb(12, 24, 36), ForeColor = Color.White, TopMost = true }; try { f.Icon = Icon.ExtractAssociatedIcon(Exe); } catch { }
    Label l = new Label { Text = "Yeni sürüm kuruluyor: " + Next.ToString(3), Font = new Font("Segoe UI", 12f), AutoSize = true, Location = new Point(24, 24) }; ProgressBar p = new ProgressBar { Location = new Point(26, 64), Size = new Size(368, 18) }; f.Controls.Add(l); f.Controls.Add(p);
    Thread w = new Thread(delegate() { ok = Download(delegate(int n) { at = n; }); end = true; }); w.IsBackground = true; w.Start(); System.Windows.Forms.Timer t = new System.Windows.Forms.Timer { Interval = 80 }; t.Tick += delegate { p.Value = Math.Max(0, Math.Min(100, at)); if (end) f.Close(); }; t.Start(); f.ShowDialog(); t.Stop(); return end && ok;
  }
}
