// Photon's window. The interface is in the ui folder, the downloading is done by qBittorrent (see Engine.cs)
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Photon")]
[assembly: AssemblyProduct("Photon")]
[assembly: AssemblyDescription("Photon")]
[assembly: AssemblyVersion("0.1.1.0")]
[assembly: AssemblyFileVersion("0.1.1.0")]

namespace Photon {
  static class Program {
    public static string AppDir = Path.GetDirectoryName(Application.ExecutablePath), Data; static string name;
    [STAThread] static int Main(string[] args) {
      var list = args.ToList(); int d = list.IndexOf("--data"); Data = d >= 0 && d + 1 < list.Count ? Path.GetFullPath(list[d + 1]) : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Photon"); if (d >= 0) list.RemoveRange(d, Math.Min(2, list.Count - d));
      name = "Photon-" + WindowsIdentity.GetCurrent().User.Value + "-" + (uint)StableHash(Data.ToLowerInvariant());
      bool mine; using (var m = new Mutex(true, "Local\\" + name, out mine)) {
        if (!mine) { AllowSetForegroundWindow(-1); return Send(list.Count == 0 ? new[] { "--show" } : list.Select(Full).ToArray()) ? 0 : 1; }
        if (list.Contains("--quit")) return 0;
        Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
        using (var w = new MainWindow(list.Where(a => !a.StartsWith("--")).Select(Full).ToArray(), list.Contains("--hidden"))) { Listen(w); Application.Run(w); }
      } return 0;
    }
    static int StableHash(string s) { int h = 17; foreach (var c in s) h = unchecked(h * 31 + c); return h; }
    static string Full(string a) { return a.StartsWith("--") || a.StartsWith("magnet:", StringComparison.OrdinalIgnoreCase) || a.Contains("://") ? a : Path.GetFullPath(a); }
    static bool Send(string[] a) { try { using (var p = new NamedPipeClientStream(".", name, PipeDirection.Out)) { p.Connect(4000); using (var w = new StreamWriter(p, new UTF8Encoding(false))) foreach (var x in a) w.WriteLine(x); } return true; } catch { return false; } }
    static void Listen(MainWindow w) {
      new Thread(() => { while (true) try {
        var sec = new PipeSecurity(); sec.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User, PipeAccessRights.FullControl, System.Security.AccessControl.AccessControlType.Allow));
        using (var p = new NamedPipeServerStream(name, PipeDirection.In, 1, PipeTransmissionMode.Byte, PipeOptions.None, 0, 0, sec)) { p.WaitForConnection(); using (var r = new StreamReader(p, Encoding.UTF8)) { var l = r.ReadToEnd().Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries); w.BeginInvoke((Action)(() => w.Receive(l))); } }
      } catch (IOException) { Thread.Sleep(200); } catch (InvalidOperationException) { return; } }) { IsBackground = true }.Start();
    }
    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int pid);
  }

  class MainWindow : Form {
    readonly WebView2 web = new WebView2(); readonly NotifyIcon tray = new NotifyIcon(); readonly Engine engine; readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    readonly List<string> waiting = new List<string>(); readonly string settingsFile; Dictionary<string, object> settings = new Dictionary<string, object>();
    readonly bool startHidden; bool ready, quitting, signingIn; int restarts; readonly Label wait = new Label();
    public MainWindow(string[] open, bool hidden) {
      Directory.CreateDirectory(Program.Data); settingsFile = Path.Combine(Program.Data, "window.json"); try { settings = json.Deserialize<Dictionary<string, object>>(File.ReadAllText(settingsFile)) ?? settings; } catch { }
      waiting.AddRange(open); startHidden = hidden; engine = new Engine(Program.AppDir, Program.Data);
      Text = "Photon"; Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); BackColor = Color.FromArgb(13, 13, 18); AutoScaleMode = AutoScaleMode.Dpi; MinimumSize = new Size(620, 460); StartPosition = FormStartPosition.CenterScreen; ClientSize = new Size(1240, 780); Restore();
      wait.Text = "Starting…"; wait.ForeColor = Color.FromArgb(169, 169, 181); wait.Font = new Font("Segoe UI", 11f); wait.Dock = DockStyle.Fill; wait.TextAlign = ContentAlignment.MiddleCenter;
      web.Dock = DockStyle.Fill; web.DefaultBackgroundColor = BackColor; web.Visible = false; Controls.Add(web); Controls.Add(wait);
      tray.Icon = Icon; tray.Text = "Photon"; tray.Visible = true; tray.MouseClick += (s, e) => { if (e.Button == MouseButtons.Left) Open(); }; tray.BalloonTipClicked += (s, e) => Open();
      tray.ContextMenuStrip = new ContextMenuStrip(); tray.ContextMenuStrip.Items.Add("Open Photon", null, (s, e) => Open()); tray.ContextMenuStrip.Items.Add("Pause everything", null, (s, e) => Task.Run(() => engine.Command("torrents/stop", "hashes=all"))); tray.ContextMenuStrip.Items.Add("Resume everything", null, (s, e) => Task.Run(() => engine.Command("torrents/start", "hashes=all"))); tray.ContextMenuStrip.Items.Add("-"); tray.ContextMenuStrip.Items.Add("Quit", null, (s, e) => Quit());
      Load += async (s, e) => await Begin();
    }
    bool Flag(string k, bool d) { object v; return settings.TryGetValue(k, out v) && v is bool ? (bool)v : d; }
    void Put(string k, object v) { settings[k] = v; try { File.WriteAllText(settingsFile, json.Serialize(settings)); } catch (IOException) { } }
    protected override void SetVisibleCore(bool v) { if (v && startHidden && !IsHandleCreated) { CreateHandle(); OnLoad(EventArgs.Empty); v = false; } base.SetVisibleCore(v); }
    protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); Tint(!Equals(settings.ContainsKey("dark") ? settings["dark"] : true, false)); }
    void Tint(bool dark) { int on = dark ? 1 : 0; DwmSetWindowAttribute(Handle, 20, ref on, 4); var c = dark ? Color.FromArgb(11, 32, 52) : Color.FromArgb(205, 226, 251); int v = ColorTranslator.ToWin32(c); DwmSetWindowAttribute(Handle, 35, ref v, 4); BackColor = web.DefaultBackgroundColor = dark ? Color.FromArgb(13, 13, 18) : Color.FromArgb(238, 242, 248); }

    async Task Begin() {
      try {
        engine.Start(); var sign = Task.Run(() => engine.SignIn(60));
        var o = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required --disable-features=IntensiveWakeUpThrottling");
        await web.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Data, "web"), o));
        var c = web.CoreWebView2; c.Settings.AreDefaultContextMenusEnabled = false; c.Settings.IsStatusBarEnabled = false; c.Settings.AreBrowserAcceleratorKeysEnabled = false; c.Settings.IsZoomControlEnabled = false; c.Settings.IsPasswordAutosaveEnabled = false; c.Settings.IsGeneralAutofillEnabled = false; c.Settings.AreDevToolsEnabled = Environment.GetEnvironmentVariable("PHOTON_DEV") == "1"; c.Settings.IsSwipeNavigationEnabled = false;
        c.WebMessageReceived += OnMessage; c.NavigationStarting += (s, e) => { if (!e.Uri.StartsWith(engine.Url)) { e.Cancel = true; Browse(e.Uri); } }; c.NewWindowRequested += (s, e) => { e.Handled = true; Browse(e.Uri); }; c.ProcessFailed += (s, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) BeginInvoke((Action)(() => web.Reload())); };
        if (!await sign) throw new InvalidOperationException("engine"); Navigate(); Watch();
      } catch (Exception e) {
        if (quitting) return; File.WriteAllText(Path.Combine(Program.Data, "error.txt"), e.ToString());
        MessageBox.Show(e is WebView2RuntimeNotFoundException ? "Photon needs Microsoft Edge WebView2, which is missing on this PC." : "The download engine did not start.\n\nTry opening Photon again. If it keeps happening, your antivirus may be blocking qbittorrent.exe in Photon's folder.", "Photon", MessageBoxButtons.OK, MessageBoxIcon.Warning); Quit();
      }
    }
    void SetCookie() { var m = web.CoreWebView2.CookieManager; var k = m.CreateCookie(engine.Session.Name, engine.Session.Value, "127.0.0.1", "/"); k.IsHttpOnly = true; k.SameSite = CoreWebView2CookieSameSiteKind.Lax; m.AddOrUpdateCookie(k); }
    void Navigate() { SetCookie(); web.CoreWebView2.Navigate(engine.Url); }
    async void Watch() {
      while (!quitting) {
        await Task.Delay(1500); if (quitting || engine.Running) continue;
        if (++restarts > 3) { MessageBox.Show(this, "The download engine keeps stopping. Photon will close now. Your downloads are kept.", "Photon", MessageBoxButtons.OK, MessageBoxIcon.Warning); Quit(); return; }
        engine.Start(); if (await Task.Run(() => engine.SignIn(60)) && !quitting) Navigate();
      }
    }
    static void Browse(string u) { Uri x; if (Uri.TryCreate(u, UriKind.Absolute, out x) && (x.Scheme == "https" || x.Scheme == "http")) Process.Start(new ProcessStartInfo(x.AbsoluteUri) { UseShellExecute = true }); }

    static readonly HashSet<string> Risky = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".exe", ".msi", ".bat", ".cmd", ".com", ".scr", ".pif", ".lnk", ".js", ".jse", ".vbs", ".vbe", ".wsf", ".wsh", ".ps1", ".hta", ".reg", ".cpl", ".jar", ".url", ".msix", ".appx", ".chm", ".iso", ".img", ".vhd", ".vhdx", ".application", ".settingcontent-ms" };
    async void OnMessage(object s, CoreWebView2WebMessageReceivedEventArgs e) {
      if (!e.Source.StartsWith(engine.Url)) return; var m = json.Deserialize<Dictionary<string, object>>(e.WebMessageAsJson); Func<string, string> str = k => { object v; return m.TryGetValue(k, out v) ? v as string ?? "" : ""; }; object result = null;
      switch (str("type")) {
        case "ready": ready = true; web.Visible = true; wait.Visible = false; Deliver(); break;
        case "login": if (!signingIn && engine.Running) { signingIn = true; if (await Task.Run(() => engine.SignIn(20))) SetCookie(); signingIn = false; } break;
        case "theme": var dark = Equals(m["dark"], true); Tint(dark); if (Flag("dark", true) != dark) Put("dark", dark); break;
        case "openFolder": Reveal(str("path"), str("folder")); break;
        case "open": { var p = str("path").Replace('/', '\\'); if (Equals(m["done"], true) && File.Exists(p) && !Risky.Contains(Path.GetExtension(p))) try { Process.Start(new ProcessStartInfo(p) { UseShellExecute = true }); } catch (System.ComponentModel.Win32Exception) { Reveal(p, ""); } else Reveal(p, ""); break; }
        case "finished": if (!ContainsFocus || !Visible) tray.ShowBalloonTip(6000, "Download finished", str("name"), ToolTipIcon.None); break;
        case "status": tray.Text = Convert.ToInt64(m["active"] ?? 0) > 0 ? "Photon: ↓ " + Rate(Convert.ToInt64(m["down"] ?? 0)) + "  ↑ " + Rate(Convert.ToInt64(m["up"] ?? 0)) : "Photon"; break;
        case "pickFolder": result = await PickFolder(str("path")); break;
        case "getApp": result = new { tray = Flag("tray", true), startup = Startup, version = Application.ProductVersion }; break;
        case "setApp": if (m.ContainsKey("tray")) Put("tray", Equals(m["tray"], true)); if (m.ContainsKey("startup")) Startup = Equals(m["startup"], true); result = true; break;
      }
      if (m.ContainsKey("id") && m["id"] != null && !quitting) web.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { id = m["id"], result = result }));
    }
    static string Rate(long n) { return n >= 1048576 ? (n / 1048576.0).ToString("0.0") + " MB/s" : n / 1024 + " KB/s"; }
    async Task<string> PickFolder(string start) { await Task.Yield(); return FolderPicker.Show(Handle, start); }
    static void Reveal(string path, string folder) {
      path = (path ?? "").Replace('/', '\\'); folder = (folder ?? "").Replace('/', '\\');
      if (File.Exists(path) || Directory.Exists(path)) { IntPtr pidl; uint x; if (SHParseDisplayName(path, IntPtr.Zero, out pidl, 0, out x) == 0) { SHOpenFolderAndSelectItems(pidl, 0, IntPtr.Zero, 0); Marshal.FreeCoTaskMem(pidl); } return; }
      if (File.Exists(path + ".!qB")) { Reveal(path + ".!qB", folder); return; } if (Directory.Exists(folder)) Process.Start("explorer.exe", "\"" + folder.TrimEnd('\\') + "\\\"");
    }
    const string RunKey = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    static bool Startup { get { using (var k = Registry.CurrentUser.OpenSubKey(RunKey)) return k != null && k.GetValue("Photon") != null; } set { using (var k = Registry.CurrentUser.CreateSubKey(RunKey)) if (value) k.SetValue("Photon", "\"" + Application.ExecutablePath + "\" --hidden"); else k.DeleteValue("Photon", false); } }

    public void Receive(string[] a) { if (a.Contains("--quit")) { Quit(); return; } waiting.AddRange(a.Where(x => !x.StartsWith("--"))); Open(); Deliver(); }
    void Deliver() {
      if (!ready || waiting.Count == 0) return; var links = new List<string>(); var files = new List<object>();
      foreach (var w in waiting) if (w.StartsWith("magnet:", StringComparison.OrdinalIgnoreCase)) links.Add(w); else try { var f = new FileInfo(w); if (f.Exists && f.Length < 64 << 20) files.Add(new { name = f.Name, data = Convert.ToBase64String(File.ReadAllBytes(w)) }); } catch (Exception e) { if (!(e is IOException || e is UnauthorizedAccessException || e is ArgumentException || e is NotSupportedException)) throw; }
      waiting.Clear(); if (links.Count + files.Count > 0) web.CoreWebView2.PostWebMessageAsJson(json.Serialize(new { type = "add", links = links, files = files }));
    }
    void Open() { if (quitting) return; Show(); if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, 9); Activate(); SetForegroundWindow(Handle); if (web.Visible) web.Focus(); }
    void Restore() {
      object v; if (!settings.TryGetValue("bounds", out v) || !(v is IList)) return; var b = ((IList)v).Cast<object>().Select(Convert.ToInt32).ToArray(); if (b.Length != 4) return; var r = new Rectangle(b[0], b[1], b[2], b[3]);
      if (Screen.AllScreens.Any(x => { var i = Rectangle.Intersect(x.WorkingArea, r); return i.Width > 200 && i.Height > 100; })) { StartPosition = FormStartPosition.Manual; Bounds = r; } if (Flag("maximized", false)) WindowState = FormWindowState.Maximized;
    }
    protected override void OnFormClosing(FormClosingEventArgs e) {
      if (IsHandleCreated && Visible) { var r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds; settings["maximized"] = WindowState == FormWindowState.Maximized; Put("bounds", new[] { r.X, r.Y, r.Width, r.Height }); }
      if (e.CloseReason == CloseReason.UserClosing && !quitting) {
        e.Cancel = true; if (!Flag("tray", true)) { Quit(); return; } Hide();
        if (!Flag("trayTold", false)) { Put("trayTold", true); tray.ShowBalloonTip(8000, "Photon is still running", "Your downloads continue. To stop, right-click this icon and choose Quit.", ToolTipIcon.None); } return;
      }
      if (!quitting) { quitting = true; engine.Stop(); } base.OnFormClosing(e);
    }
    async void Quit() { if (quitting) return; quitting = true; Hide(); tray.Text = "Photon is closing…"; await Task.Run(() => engine.Stop()); tray.Visible = false; Close(); }
    protected override void Dispose(bool d) { if (d) { tray.Dispose(); web.Dispose(); engine.Dispose(); } base.Dispose(d); }
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int n);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHParseDisplayName(string n, IntPtr b, out IntPtr p, uint i, out uint o);
    [DllImport("shell32.dll")] static extern int SHOpenFolderAndSelectItems(IntPtr p, uint n, IntPtr a, uint f);
  }

  static class FolderPicker { // the normal Windows folder window instead of the old tree
    public static string Show(IntPtr owner, string start) {
      var d = (IFileOpenDialog)new FileOpenDialog(); uint o; d.GetOptions(out o); d.SetOptions(o | 0x20 | 0x40); IShellItem i; var g = typeof(IShellItem).GUID;
      if (!string.IsNullOrEmpty(start) && Directory.Exists(start) && SHCreateItemFromParsingName(start.Replace('/', '\\'), IntPtr.Zero, ref g, out i) == 0) d.SetFolder(i);
      if (d.Show(owner) != 0) return null; d.GetResult(out i); string p; i.GetDisplayName(0x80058000, out p); return p;
    }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHCreateItemFromParsingName(string p, IntPtr b, ref Guid g, out IShellItem i);
    [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")] class FileOpenDialog { }
    [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IFileOpenDialog {
      [PreserveSig] int Show(IntPtr o); void SetFileTypes(uint n, IntPtr t); void SetFileTypeIndex(uint i); void GetFileTypeIndex(out uint i); void Advise(IntPtr e, out uint c); void Unadvise(uint c); void SetOptions(uint o); void GetOptions(out uint o); void SetDefaultFolder(IShellItem i); void SetFolder(IShellItem i); void GetFolder(out IShellItem i); void GetCurrentSelection(out IShellItem i);
      void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string n); void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string n); void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string t); void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string t); void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string t); void GetResult(out IShellItem i); }
    [ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IShellItem { void BindToHandler(IntPtr b, ref Guid h, ref Guid r, out IntPtr p); void GetParent(out IShellItem i); void GetDisplayName(uint s, [MarshalAs(UnmanagedType.LPWStr)] out string n); }
  }
}
