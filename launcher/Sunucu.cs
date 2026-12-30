// The room server on its own, without the game: for a computer that is always on. Windows: csc Oda.cs Sunucu.cs, elsewhere: dotnet.
// Sunucu.exe [port] [--acik]   --acik: rooms may be created from other computers as well
using System; using System.Threading;
static class Sunucu {
  static int Main(string[] a) {
    int port = 5230; bool open = false, local = false; foreach (string s in a) { int n; if (s == "--acik") open = true; else if (s == "--yerel") local = true; else if (int.TryParse(s, out n) && n > 0 && n < 65536) port = n; }
    OdaServer o = new OdaServer(open) { Local = local }; if (!o.Start(port, 1)) { Console.Error.WriteLine("Port " + port + " kullanımda."); return 1; }
    Console.WriteLine("Makas oda sunucusu hazır: " + string.Join(", ", OdaServer.Mine().ToArray()) + " port " + o.Port); ManualResetEvent end = new ManualResetEvent(false); Console.CancelKeyPress += delegate(object x, ConsoleCancelEventArgs e) { e.Cancel = true; end.Set(); }; while (!end.WaitOne(1000)) if (!o.On) return 0; o.Stop(); return 0;
  }
}
