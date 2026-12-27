// How Photon's installer looks: light from all around flows into one glowing drop.
using System;
using System.Drawing;
using System.Drawing.Drawing2D;

static class Look {
  public const string Name = "Photon", Short = "Photon", Exe = "Photon.exe", Option = "Open torrents and magnet links", Ready = "Ready to go",
    Tagline = "A calmer window for your downloads, with everything one click away.", UpdateText = "A new version is ready. Your downloads and settings stay as they are.",
    RemoveText = "Your downloaded files stay on this PC.", RemovedText = "Your downloaded files are still on this PC.",
    Foot = "While you download, parts are also sent to other people, so only share what you are allowed to. If Windows asks about qBittorrent, that is Photon's built-in engine.";
  static Color C(int r, int g, int b) { return Color.FromArgb(r, g, b); }
  public static readonly Color Accent = C(63, 162, 255), Ink = C(3, 16, 38), Dim = C(174, 184, 204), Back = C(11, 12, 19), Line = C(40, 66, 104), Star = C(206, 228, 255), Bar1 = C(106, 77, 245), Bar2 = C(143, 227, 255), Button1 = C(122, 208, 255), Button2 = C(63, 146, 255), Glow1 = Color.FromArgb(165, 14, 70, 128), Glow2 = Color.FromArgb(130, 58, 40, 140);

  static PointF On(PointF a, PointF m, PointF b, double t, double wave) { // a point on the bent way from a to b, swinging like a wave of light
    double u = 1 - t, x = u * u * a.X + 2 * u * t * m.X + t * t * b.X, y = u * u * a.Y + 2 * u * t * m.Y + t * t * b.Y, dx = 2 * u * (m.X - a.X) + 2 * t * (b.X - m.X), dy = 2 * u * (m.Y - a.Y) + 2 * t * (b.Y - m.Y), l = Math.Max(1, Math.Sqrt(dx * dx + dy * dy)); return new PointF((float)(x - dy / l * wave), (float)(y + dx / l * wave));
  }
  /// 0, 0 is the middle of the picture. done: how much of the work is finished, 0 to 1.
  public static void Scene(Graphics g, double now, double angle, float done, bool work, bool end, bool remove) {
    Color[] light = { C(143, 227, 255), C(198, 176, 255), C(150, 255, 226), C(160, 196, 255) }, deep = { C(24, 92, 190), C(84, 52, 190), C(16, 120, 122), C(44, 62, 170) }; const int N = 9; float r = 47 + (float)Math.Sin(now * 1.5) * 1.6f, live = 1; if (remove) { r -= done * 25; live = 1 - done * .85f; } else r += done * 5;
    SetupWindow.Glow(g, 0, 0, r * 3.5f, Color.FromArgb((int)(120 * live), 40, 130, 255)); SetupWindow.Glow(g, 0, 0, r * 2, Color.FromArgb((int)(150 * live), 120, 200, 255));
    for (int i = 0; i < 3; i++) { double t = (now * .28 + i / 3.0) % 1; if (now == 0) t = .2 + i * .25; using (var p = new Pen(Color.FromArgb((int)((1 - t) * (1 - t) * 90 * live), 150, 215, 255), 1.4f)) { float q = r + 6 + (float)t * 74; g.DrawEllipse(p, -q, -q, q * 2, q * 2); } } // rings of light
    for (int i = 0; i < N; i++) {
      double a = i * Math.PI * 2 / N + .35 + Math.Sin(now * .23 + i * 2.1) * .12, far = 1 + .16 * Math.Sin(i * 2.7) + .03 * Math.Sin(now * .7 + i); var from = new PointF((float)(Math.Cos(a) * 156 * far), (float)(Math.Sin(a) * 172 * far)); float side = i % 2 == 0 ? 46 : -46; var mid = new PointF(from.X * .52f - (float)Math.Sin(a) * side, from.Y * .52f + (float)Math.Cos(a) * side); var to = new PointF(0, 0); int k = i % 4;
      using (var p = new Pen(Color.FromArgb((int)(30 * live), light[k]), 1.1f)) { var c1 = new PointF(from.X + (mid.X - from.X) * 2 / 3, from.Y + (mid.Y - from.Y) * 2 / 3); var c2 = new PointF(mid.X * 2 / 3, mid.Y * 2 / 3); g.DrawBezier(p, from, c1, c2, to); }
      for (int j = 0; j < 3; j++) {
        double t = (angle * (.16 + .03 * k) + j / 3.0 + i * .137) % 1; PointF last = PointF.Empty;
        for (int q = 12; q >= 0; q--) { double v = t - q * .016; if (v < 0) continue; double at = remove ? 1 - v : v; var here = On(from, mid, to, at, Math.Sin(at * 34) * 5.5 * Math.Sin(at * Math.PI)); double fade = (1 - q / 13.0) * Math.Min(1, v * 6) * Math.Min(1, (1 - v) * 5) * live; if (last != PointF.Empty) using (var p = new Pen(Color.FromArgb((int)(230 * fade * fade), light[k]), 2.6f * (float)(1 - q / 16.0)) { StartCap = LineCap.Round, EndCap = LineCap.Round }) g.DrawLine(p, last, here); last = here; if (q == 0) { SetupWindow.Glow(g, here.X, here.Y, 9, Color.FromArgb((int)(150 * fade), light[k])); using (var b = new SolidBrush(Color.FromArgb((int)(255 * fade), 240, 250, 255))) g.FillEllipse(b, here.X - 2.1f, here.Y - 2.1f, 4.2f, 4.2f); } }
      }
      float s = 6 + (i * 5 % 7); SetupWindow.Glow(g, from.X, from.Y, s * 2.4f, Color.FromArgb((int)(70 * live), light[k])); SetupWindow.Ball(g, from.X, from.Y, s, light[k], deep[k]);
    }
    // the drop in the middle
    using (var p = new GraphicsPath()) { p.AddEllipse(-r, -r, r * 2, r * 2); using (var b = new LinearGradientBrush(new RectangleF(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2), C(143, 227, 255), C(106, 77, 245), 52f) { InterpolationColors = new ColorBlend { Colors = new[] { C(158, 232, 255), C(63, 140, 255), C(106, 77, 245) }, Positions = new[] { 0f, .5f, 1f } } }) g.FillPath(b, p); }
    using (var p = new GraphicsPath()) { p.AddEllipse(-r * .78f, -r * .93f, r * 1.3f, r * .95f); using (var b = new PathGradientBrush(p) { CenterColor = Color.FromArgb(150, 255, 255, 255), SurroundColors = new[] { Color.FromArgb(0, 255, 255, 255) } }) g.FillPath(b, p); } using (var p = new Pen(Color.FromArgb(120, 214, 240, 255), 1.3f)) g.DrawEllipse(p, -r, -r, r * 2, r * 2);
    var st = g.Save(); float z = r / 47; g.ScaleTransform(z, z); g.TranslateTransform(0, (float)Math.Sin(now * 2.2) * 1.6f); using (var p = new Pen(Color.White, 6.4f) { StartCap = LineCap.Round, EndCap = LineCap.Round, LineJoin = LineJoin.Round }) { g.DrawLine(p, 0, -23, 0, 7); g.DrawLines(p, new[] { new PointF(-12.5f, -4), new PointF(0, 8.5f), new PointF(12.5f, -4) }); } g.FillEllipse(Brushes.White, -3.8f, 17.5f, 7.6f, 7.6f); g.Restore(st);
    if (work || end && !remove) { float q = r + 11; using (var p = new Pen(Color.FromArgb(40, 255, 255, 255), 4)) g.DrawEllipse(p, -q, -q, q * 2, q * 2); if (done > .005f) using (var p = new Pen(end ? C(95, 211, 141) : C(170, 232, 255), 4) { StartCap = LineCap.Round, EndCap = LineCap.Round }) g.DrawArc(p, -q, -q, q * 2, q * 2, -90, 360 * done); }
  }
}
