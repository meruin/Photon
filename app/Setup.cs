// Photon's installer and uninstaller. Installs for the current Windows user only, no administrator rights needed.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Photon Setup")]
[assembly: AssemblyProduct("Photon")]
[assembly: AssemblyVersion("0.1.2.0")]
[assembly: AssemblyFileVersion("0.1.2.0")]

static class Setup {
  const string Version = "0.1.2", Uninst = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Photon";
  public static readonly string Default = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Photon");
  static string StartLink { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Photon.lnk"); } } static string DeskLink { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Photon.lnk"); } }
  public static Action<double> Step = p => { }; public static string Target = Default; public static bool FilesOnly;
  [STAThread] static int Main(string[] a) {
    Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
    int x = Array.IndexOf(a, "--extract"); if (x >= 0) { Unpack(Path.GetFullPath(a[x + 1])); return 0; } // files only, no window, nothing is registered
    int y = Array.IndexOf(a, "--try"); if (y >= 0) { Target = Path.GetFullPath(a[y + 1]); FilesOnly = true; } // the window, but files only
    int u = Array.IndexOf(a, "--remove"); if (u >= 0) { Target = Path.GetFullPath(a[u + 1]); Application.Run(new SetupWindow(true)); return 0; }
    if (a.Contains("--uninstall") || Assembly.GetExecutingAssembly().GetManifestResourceInfo("payload.zip") == null) {
      var t = Path.Combine(Path.GetTempPath(), "Photon-uninstall-" + Guid.NewGuid().ToString("N") + ".exe"); File.Copy(Application.ExecutablePath, t); // a running program cannot delete itself
      Process.Start(new ProcessStartInfo(t, "--remove \"" + Path.GetDirectoryName(Application.ExecutablePath) + "\"") { UseShellExecute = false, WorkingDirectory = Path.GetTempPath() }); return 0;
    }
    Application.Run(new SetupWindow(false)); return 0;
  }
  public static bool Present { get { return File.Exists(Path.Combine(Target, "Photon.exe")); } } public static bool HasDesktop { get { return File.Exists(DeskLink); } }
  public static bool HasOpen { get { using (var k = Registry.CurrentUser.OpenSubKey("Software\\Classes\\.torrent")) return k != null && k.GetValue("") as string == "Photon.torrent"; } }

  static void Unpack(string dir) {
    dir = dir.TrimEnd('\\'); Directory.CreateDirectory(dir); var names = new List<string>();
    using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip")) using (var z = new ZipArchive(s)) { double all = Math.Max(1, z.Entries.Sum(e => e.Length)), done = 0; foreach (var e in z.Entries) {
      if (e.Name == "") continue; var rel = e.FullName.Replace('/', '\\'); var p = Path.GetFullPath(Path.Combine(dir, rel)); if (!p.StartsWith(dir + "\\")) throw new InvalidDataException(e.FullName);
      Directory.CreateDirectory(Path.GetDirectoryName(p)); e.ExtractToFile(p, true); names.Add(rel); done += e.Length; Step(done / all);
    } }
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
    Close(Target); Unpack(Target); if (FilesOnly) return; var exe = Path.Combine(Default, "Photon.exe");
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
  public static void Remove(string dir) {
    var list = Path.Combine(dir, "files.txt"); if (!File.Exists(list) || !File.Exists(Path.Combine(dir, "Uninstall.exe"))) throw new IOException("Photon was not found in this folder.");
    Close(dir); var all = File.ReadAllLines(list); for (int i = 0; i < all.Length; i++) { Delete(dir, all[i]); Step((i + 1.0) / all.Length); } Delete(dir, "files.txt"); // only what the installer put there
    foreach (var d in Directory.GetDirectories(dir, "*", SearchOption.AllDirectories).OrderByDescending(d => d.Length).Concat(new[] { dir })) if (!Directory.EnumerateFileSystemEntries(d).Any()) try { Directory.Delete(d); } catch (IOException) { }
    if (FilesOnly) return;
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
