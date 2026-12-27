// Photon's installer and uninstaller. Installs for the current Windows user only, no administrator rights needed.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Photon Setup")]
[assembly: AssemblyProduct("Photon")]
[assembly: AssemblyVersion("0.1.1.0")]
[assembly: AssemblyFileVersion("0.1.1.0")]

static class Setup {
  const string Version = "0.1.1", Uninst = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Photon";
  public static readonly string Default = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Photon");
  static string StartLink { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Photon.lnk"); } } static string DeskLink { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Photon.lnk"); } }
  [STAThread] static int Main(string[] a) {
    Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
    int x = Array.IndexOf(a, "--extract"); if (x >= 0) { Unpack(Path.GetFullPath(a[x + 1])); return 0; } // files only, nothing is registered
    int u = Array.IndexOf(a, "--remove"); if (u >= 0) { try { Remove(Path.GetFullPath(a[u + 1])); MessageBox.Show("Photon was removed. Your downloaded files are still on your PC.", "Photon"); } catch (Exception e) { Fail(e); } return 0; }
    if (a.Contains("--uninstall")) {
      if (MessageBox.Show("Remove Photon from this PC?\n\nYour downloaded files are kept.", "Photon", MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK) return 0;
      var t = Path.Combine(Path.GetTempPath(), "Photon-uninstall-" + Guid.NewGuid().ToString("N") + ".exe"); File.Copy(Application.ExecutablePath, t); // a running program cannot delete itself
      Process.Start(new ProcessStartInfo(t, "--remove \"" + Path.GetDirectoryName(Application.ExecutablePath) + "\"") { UseShellExecute = false, WorkingDirectory = Path.GetTempPath() }); return 0;
    }
    Application.Run(new SetupWindow()); return 0;
  }
  public static void Fail(Exception e) { MessageBox.Show("That did not work.\n\n" + e.Message, "Photon", MessageBoxButtons.OK, MessageBoxIcon.Warning); }

  static void Unpack(string dir) {
    dir = dir.TrimEnd('\\'); Directory.CreateDirectory(dir); var names = new List<string>();
    using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip")) using (var z = new ZipArchive(s)) foreach (var e in z.Entries) {
      if (e.Name == "") continue; var rel = e.FullName.Replace('/', '\\'); var p = Path.GetFullPath(Path.Combine(dir, rel)); if (!p.StartsWith(dir + "\\")) throw new InvalidDataException(e.FullName);
      Directory.CreateDirectory(Path.GetDirectoryName(p)); e.ExtractToFile(p, true); names.Add(rel);
    }
    var list = Path.Combine(dir, "files.txt"); if (File.Exists(list)) foreach (var old in File.ReadAllLines(list).Except(names)) Delete(dir, old); File.WriteAllLines(list, names);
  }
  static void Delete(string dir, string rel) { var p = Path.GetFullPath(Path.Combine(dir, rel)); if (p.StartsWith(dir.TrimEnd('\\') + "\\") && File.Exists(p)) for (int i = 0; ; i++) try { File.Delete(p); return; } catch (Exception e) { if (i > 20 || !(e is IOException || e is UnauthorizedAccessException)) throw; Thread.Sleep(250); } }
  static bool Runs(Process p, string exe) { try { return string.Equals(p.MainModule.FileName, exe, StringComparison.OrdinalIgnoreCase); } catch { return false; } }
  static void Close(string dir) {
    var exe = Path.Combine(dir, "Photon.exe"); if (!File.Exists(exe) || !Process.GetProcessesByName("Photon").Any(p => Runs(p, exe))) return;
    Process.Start(new ProcessStartInfo(exe, "--quit") { UseShellExecute = false }).WaitForExit(6000);
    for (int i = 0; i < 160 && Process.GetProcessesByName("Photon").Any(p => Runs(p, exe)); i++) Thread.Sleep(200); if (Process.GetProcessesByName("Photon").Any(p => Runs(p, exe))) throw new IOException("Photon is still open. Right-click its icon next to the clock, choose Quit and try again.");
  }
  public static void Install(bool desktop, bool open) {
    Close(Default); Unpack(Default); var exe = Path.Combine(Default, "Photon.exe");
    Link(StartLink, exe); if (desktop) Link(DeskLink, exe); else if (File.Exists(DeskLink)) File.Delete(DeskLink);
    using (var k = Registry.CurrentUser.CreateSubKey(Uninst)) { k.SetValue("DisplayName", "Photon"); k.SetValue("DisplayVersion", Version); k.SetValue("DisplayIcon", exe); k.SetValue("Publisher", "Photon"); k.SetValue("InstallLocation", Default); k.SetValue("UninstallString", "\"" + Path.Combine(Default, "Uninstall.exe") + "\" --uninstall"); k.SetValue("NoModify", 1); k.SetValue("NoRepair", 1); k.SetValue("EstimatedSize", (int)(new DirectoryInfo(Default).GetFiles("*", SearchOption.AllDirectories).Sum(f => f.Length) / 1024)); }
    var cmd = "\"" + exe + "\" \"%1\"";
    if (open) {
      Set("Software\\Classes\\Photon.torrent", "", "Torrent file"); Set("Software\\Classes\\Photon.torrent\\DefaultIcon", "", exe + ",0"); Set("Software\\Classes\\Photon.torrent\\shell\\open\\command", "", cmd); Set("Software\\Classes\\.torrent", "", "Photon.torrent"); Set("Software\\Classes\\.torrent\\OpenWithProgids", "Photon.torrent", "");
      Set("Software\\Classes\\Photon.magnet", "", "Magnet link"); Set("Software\\Classes\\Photon.magnet", "URL Protocol", ""); Set("Software\\Classes\\Photon.magnet\\shell\\open\\command", "", cmd); Set("Software\\Classes\\magnet", "", "URL:Magnet link"); Set("Software\\Classes\\magnet", "URL Protocol", ""); Set("Software\\Classes\\magnet\\shell\\open\\command", "", cmd);
      Set("Software\\Photon\\Capabilities", "ApplicationName", "Photon"); Set("Software\\Photon\\Capabilities", "ApplicationDescription", "Downloads torrents"); Set("Software\\Photon\\Capabilities\\FileAssociations", ".torrent", "Photon.torrent"); Set("Software\\Photon\\Capabilities\\UrlAssociations", "magnet", "Photon.magnet"); Set("Software\\RegisteredApplications", "Photon", "Software\\Photon\\Capabilities");
    }
    SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
  }
  static void Remove(string dir) {
    var list = Path.Combine(dir, "files.txt"); if (!File.Exists(list) || !File.Exists(Path.Combine(dir, "Uninstall.exe"))) throw new IOException("Photon was not found in this folder.");
    Close(dir); foreach (var f in File.ReadAllLines(list)) Delete(dir, f); Delete(dir, "files.txt"); // only what the installer put there
    foreach (var d in Directory.GetDirectories(dir, "*", SearchOption.AllDirectories).OrderByDescending(d => d.Length).Concat(new[] { dir })) if (!Directory.EnumerateFileSystemEntries(d).Any()) try { Directory.Delete(d); } catch (IOException) { }
    foreach (var l in new[] { StartLink, DeskLink }) if (File.Exists(l)) File.Delete(l);
    var cu = Registry.CurrentUser; cu.DeleteSubKeyTree(Uninst, false); foreach (var k in new[] { "Software\\Classes\\Photon.torrent", "Software\\Classes\\Photon.magnet", "Software\\Photon" }) cu.DeleteSubKeyTree(k, false);
    var ex = Path.Combine(dir, "Photon.exe"); using (var k = cu.OpenSubKey("Software\\Classes\\magnet\\shell\\open\\command")) if (k != null && (k.GetValue("") as string ?? "").IndexOf(ex, StringComparison.OrdinalIgnoreCase) >= 0) { k.Close(); cu.DeleteSubKeyTree("Software\\Classes\\magnet", false); }
    using (var k = cu.OpenSubKey("Software\\Classes\\.torrent", true)) if (k != null && k.GetValue("") as string == "Photon.torrent") k.DeleteValue("", false); using (var k = cu.OpenSubKey("Software\\Classes\\.torrent\\OpenWithProgids", true)) if (k != null) k.DeleteValue("Photon.torrent", false);
    using (var k = cu.OpenSubKey("Software\\RegisteredApplications", true)) if (k != null) k.DeleteValue("Photon", false); using (var k = cu.OpenSubKey("Software\\Microsoft\\Windows\\CurrentVersion\\Run", true)) if (k != null) k.DeleteValue("Photon", false);
    SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
  }
  static void Set(string key, string name, string value) { using (var k = Registry.CurrentUser.CreateSubKey(key)) k.SetValue(name, value); }
  static void Link(string path, string exe) { dynamic sh = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell")); dynamic l = sh.CreateShortcut(path); l.TargetPath = exe; l.WorkingDirectory = Path.GetDirectoryName(exe); l.IconLocation = exe + ",0"; l.Description = "Photon"; l.Save(); }
  [DllImport("shell32.dll")] static extern void SHChangeNotify(int e, uint f, IntPtr a, IntPtr b);
}

class SetupWindow : Form {
  readonly CheckBox desk = Check("Put an icon on the desktop", 262), open = Check("Open torrent files and magnet links with Photon", 294); readonly Button go = new Button(); readonly Label note = new Label(); bool busy, done;
  static CheckBox Check(string t, int y) { return new CheckBox { Text = t, Checked = true, Location = new Point(44, y), AutoSize = true, ForeColor = Color.White, BackColor = Color.Transparent, FlatStyle = FlatStyle.Standard }; }
  public SetupWindow() {
    AutoScaleDimensions = new SizeF(96, 96); AutoScaleMode = AutoScaleMode.Dpi; Text = "Photon Setup"; ClientSize = new Size(500, 420); FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen; Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); BackColor = Color.FromArgb(13, 13, 18); Font = new Font("Segoe UI", 10f); DoubleBuffered = true;
    note.SetBounds(44, 122, 412, 132); note.ForeColor = Color.FromArgb(190, 190, 202); note.BackColor = Color.Transparent; note.Font = new Font("Segoe UI", 9.5f);
    note.Text = "Photon uses the qBittorrent engine to share files. While you download something, parts of it are also sent to other people. You alone are responsible for what you share.\n\nWindows may ask whether qBittorrent may use the network. That is this engine; allow it on private networks for the best speed.";
    go.Text = "Install"; go.SetBounds(44, 346, 412, 46); go.FlatStyle = FlatStyle.Flat; go.FlatAppearance.BorderSize = 0; go.BackColor = Color.FromArgb(63, 162, 255); go.ForeColor = Color.FromArgb(4, 16, 31); go.Font = new Font("Segoe UI Semibold", 11f); go.Click += Go;
    Controls.AddRange(new Control[] { note, desk, open, go }); AcceptButton = go; ActiveControl = go;
  }
  async void Go(object s, EventArgs e) {
    if (done) { Process.Start(new ProcessStartInfo(Path.Combine(Setup.Default, "Photon.exe")) { UseShellExecute = false }); Close(); return; }
    if (busy) return; busy = true; desk.Enabled = open.Enabled = false; go.Text = "Installing…"; bool d = desk.Checked, o = open.Checked; Exception bad = null; var t = new TaskCompletionSource<bool>();
    var th = new Thread(() => { try { Setup.Install(d, o); } catch (Exception x) { bad = x; } t.SetResult(true); }); th.SetApartmentState(ApartmentState.STA); th.Start(); await t.Task; busy = false;
    if (bad != null) { Setup.Fail(bad); go.Text = "Try again"; desk.Enabled = open.Enabled = true; return; } done = true; desk.Visible = open.Visible = false; note.Text = "Photon is installed. You'll find it in the Start menu.\n\nTo remove it later, go to Windows Settings, Apps."; go.Text = "Open Photon";
  }
  protected override void OnFormClosing(FormClosingEventArgs e) { if (busy) e.Cancel = true; base.OnFormClosing(e); }
  protected override void OnHandleCreated(EventArgs e) { base.OnHandleCreated(e); int on = 1; DwmSetWindowAttribute(Handle, 20, ref on, 4); int c = ColorTranslator.ToWin32(Color.FromArgb(11, 32, 52)); DwmSetWindowAttribute(Handle, 35, ref c, 4); }
  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics; float k = ClientSize.Width / 500f; using (var b = new LinearGradientBrush(ClientRectangle, Color.FromArgb(11, 40, 68), Color.FromArgb(13, 13, 18), 60f)) g.FillRectangle(b, ClientRectangle);
    g.SmoothingMode = SmoothingMode.AntiAlias; g.InterpolationMode = InterpolationMode.HighQualityBicubic; using (var i = new Icon(Icon, 256, 256)) using (var m = i.ToBitmap()) g.DrawImage(m, 42 * k, 34 * k, 64 * k, 64 * k);
    using (var f = new Font("Segoe UI Semibold", 26f)) g.DrawString("Photon", f, Brushes.White, 116 * k, 38 * k);
  }
  [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int n);
}
