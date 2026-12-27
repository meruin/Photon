// Starts, hides, signs in to and stops the original qBittorrent program that does the downloading
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace Photon {
  class Engine : IDisposable {
    public int Port; public string Url { get { return "http://127.0.0.1:" + Port + "/"; } }
    public Cookie Session; public bool Stopping;
    readonly string exe, ui, data; string password; Process proc; IntPtr job, hook; WinEventProc hookProc;
    public Engine(string appDir, string dataDir) { exe = Path.Combine(appDir, "engine", "qbittorrent.exe"); ui = Path.Combine(appDir, "ui"); data = Path.Combine(dataDir, "engine"); }
    public bool Running { get { try { return proc != null && !proc.HasExited; } catch { return false; } } }
    string IniPath { get { return Path.Combine(data, "qBittorrent", "config", "qBittorrent.ini"); } }

    /// Call on the window's thread: the hook that hides the engine's own window needs its message loop
    public void Start() {
      Directory.CreateDirectory(Path.GetDirectoryName(IniPath));
      var saved = 0; var portFile = Path.Combine(data, "port.txt"); if (File.Exists(portFile)) int.TryParse(File.ReadAllText(portFile), out saved);
      Port = saved > 1024 && saved < 65536 && Free(saved) ? saved : Pick(); File.WriteAllText(portFile, Port.ToString());
      password = Token(24); WriteIni();
      var info = new ProcessStartInfo(exe, "--no-splash --confirm-legal-notice --profile=\"" + data + "\"") { UseShellExecute = false, WindowStyle = ProcessWindowStyle.Hidden, WorkingDirectory = data };
      proc = Process.Start(info); Contain(proc);
      hookProc = OnShow; if (hook != IntPtr.Zero) UnhookWinEvent(hook);
      hook = SetWinEventHook(0x8002, 0x8002, IntPtr.Zero, hookProc, (uint)proc.Id, 0, 0); // a window of the engine appears
    }
    void OnShow(IntPtr h, uint ev, IntPtr win, int obj, int child, uint thread, uint time) { if (obj == 0 && child == 0 && win != IntPtr.Zero && GetAncestor(win, 2) == win) ShowWindow(win, 0); }

    void WriteIni() {
      var ini = new Ini(IniPath); var first = !File.Exists(IniPath);
      var w = new Dictionary<string, string> {
        { "WebUI\\Enabled", "true" }, { "WebUI\\Address", "127.0.0.1" }, { "WebUI\\Port", Port.ToString() }, { "WebUI\\UseUPnP", "false" }, { "WebUI\\HTTPS\\Enabled", "false" }, { "WebUI\\ServerDomains", "127.0.0.1" },
        { "WebUI\\LocalHostAuth", "true" }, { "WebUI\\AuthSubnetWhitelistEnabled", "false" }, { "WebUI\\Username", "photon" }, { "WebUI\\Password_PBKDF2", "\"@ByteArray(" + Hash(password) + ")\"" }, { "WebUI\\APIKey", "" },
        { "WebUI\\CSRFProtection", "true" }, { "WebUI\\HostHeaderValidation", "true" }, { "WebUI\\ClickjackingProtection", "true" }, { "WebUI\\AlternativeUIEnabled", "true" }, { "WebUI\\RootFolder", "\"" + ui.Replace('\\', '/') + "\"" },
        { "General\\SystrayEnabled", "false" }, { "General\\NoSplashScreen", "true" }, { "General\\ExitConfirm", "false" }, { "General\\Locale", "en" }, { "Advanced\\updateCheck", "false" }
      };
      foreach (var kv in w) if (kv.Key.StartsWith("WebUI\\")) ini.Set("WebUI", kv.Key.Substring(6), kv.Value); else ini.Set("Preferences", kv.Key, kv.Value);
      ini.Set("GUI", "StartUpWindowState", "Minimized"); ini.Set("GUI", "Notifications\\Enabled", "false");
      if (first) { ini.Set("BitTorrent", "Session\\QueueingSystemEnabled", "true"); ini.Set("BitTorrent", "Session\\MaxActiveDownloads", "5"); }
      ini.Save();
    }

    /// Waits until the engine answers and signs in. Runs in the background.
    public bool SignIn(int seconds) {
      var until = DateTime.UtcNow.AddSeconds(seconds); int refused = 0;
      while (DateTime.UtcNow < until && Running && !Stopping) {
        try {
          var jar = new CookieContainer(); using (Post("api/v2/auth/login", "username=photon&password=" + password, jar)) { }
          foreach (Cookie c in jar.GetCookies(new Uri(Url))) if (c.Name.StartsWith("QBT_SID") || c.Name == "SID") { Session = c; return true; }
        } catch (WebException e) { if (e.Response != null) { e.Response.Close(); if (++refused > 2) return false; } } // more tries would only get us locked out
        Thread.Sleep(120);
      }
      return false;
    }
    HttpWebResponse Post(string path, string body, CookieContainer jar) {
      var r = (HttpWebRequest)WebRequest.Create(Url + path); r.Method = "POST"; r.ContentType = "application/x-www-form-urlencoded"; r.CookieContainer = jar; r.Proxy = null; r.Timeout = 5000; r.Referer = Url;
      var b = Encoding.UTF8.GetBytes(body); r.ContentLength = b.Length; using (var s = r.GetRequestStream()) s.Write(b, 0, b.Length); return (HttpWebResponse)r.GetResponse();
    }
    public void Command(string path, string body) { if (Session == null) return; var jar = new CookieContainer(); jar.Add(new Uri(Url), new Cookie(Session.Name, Session.Value, "/")); try { using (Post("api/v2/" + path, body, jar)) { } } catch (WebException) { } }

    /// Lets the engine save where every download is before it closes
    public void Stop() {
      if (Stopping) return; Stopping = true; if (!Running) return;
      if (Session == null) { Stopping = false; SignIn(5); Stopping = true; } if (Session == null) { try { proc.Kill(); } catch { } return; }
      Command("app/shutdown", ""); if (!proc.WaitForExit(25000)) { try { proc.Kill(); } catch { } }
    }
    public void Dispose() { if (hook != IntPtr.Zero) { UnhookWinEvent(hook); hook = IntPtr.Zero; } if (job != IntPtr.Zero) { CloseHandle(job); job = IntPtr.Zero; } }

    static bool Free(int port) { try { var l = new TcpListener(IPAddress.Loopback, port) { ExclusiveAddressUse = true }; l.Start(); l.Stop(); return true; } catch (SocketException) { return false; } }
    static int Pick() { var l = new TcpListener(IPAddress.Loopback, 0); l.Start(); var p = ((IPEndPoint)l.LocalEndpoint).Port; l.Stop(); return p; }
    static string Token(int n) { const string a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; var b = new byte[n]; using (var r = new RNGCryptoServiceProvider()) r.GetBytes(b); var s = new StringBuilder(); foreach (var x in b) s.Append(a[x % a.Length]); return s.ToString(); }
    static string Hash(string pw) { var salt = new byte[16]; using (var r = new RNGCryptoServiceProvider()) r.GetBytes(salt); using (var k = new Rfc2898DeriveBytes(Encoding.UTF8.GetBytes(pw), salt, 100000, HashAlgorithmName.SHA512)) return Convert.ToBase64String(salt) + ":" + Convert.ToBase64String(k.GetBytes(64)); }

    // The engine must never be left running unseen if Photon itself is closed the hard way
    void Contain(Process p) {
      if (job == IntPtr.Zero) { job = CreateJobObject(IntPtr.Zero, null); var i = new JobLimits(); i.Flags = 0x2000; int n = Marshal.SizeOf(typeof(JobLimits)); var m = Marshal.AllocHGlobal(n); Marshal.StructureToPtr(i, m, false); SetInformationJobObject(job, 9, m, (uint)n); Marshal.FreeHGlobal(m); }
      AssignProcessToJobObject(job, p.Handle);
    }
    [StructLayout(LayoutKind.Sequential)] struct JobLimits { public long A, B; public uint Flags; public UIntPtr Min, Max; public uint Active; public UIntPtr Affinity; public uint Priority, Sched; public ulong R1, R2, R3, R4, R5, R6; public UIntPtr M1, M2, M3, M4; }
    delegate void WinEventProc(IntPtr h, uint ev, IntPtr win, int obj, int child, uint thread, uint time);
    [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr mod, WinEventProc p, uint pid, uint tid, uint flags);
    [DllImport("user32.dll")] static extern bool UnhookWinEvent(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a, string n);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr j, int c, IntPtr i, uint n);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  }

  /// Changes single lines of qBittorrent's settings file and leaves everything else as it is
  class Ini {
    readonly List<string> lines = new List<string>(); readonly string path;
    public Ini(string p) { path = p; if (File.Exists(p)) lines.AddRange(File.ReadAllLines(p, Encoding.UTF8)); }
    public void Set(string section, string key, string value) {
      int s = lines.FindIndex(l => l.Trim() == "[" + section + "]"); if (s < 0) { if (lines.Count > 0) lines.Add(""); lines.Add("[" + section + "]"); s = lines.Count - 1; }
      int e = lines.FindIndex(s + 1, l => l.StartsWith("[")); if (e < 0) e = lines.Count;
      for (int i = s + 1; i < e; i++) if (lines[i].StartsWith(key + "=", StringComparison.OrdinalIgnoreCase)) { lines[i] = key + "=" + value; return; }
      lines.Insert(s + 1, key + "=" + value);
    }
    public void Save() { var t = path + ".new"; File.WriteAllLines(t, lines, new UTF8Encoding(false)); if (File.Exists(path)) File.Replace(t, path, null); else File.Move(t, path); }
  }
}
