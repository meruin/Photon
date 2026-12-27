![Photon](docs/banner.png)

Photon is a calmer window for [qBittorrent](https://www.qbittorrent.org) on Windows. It has a frosted glass look, plain words instead of tables, and everything about a download one click away. The downloading itself is done by the original, unchanged qBittorrent 5.3.2.

**[Download for Windows](https://github.com/meruin/Photon/releases/latest)** · [Watch the 45 second tour](docs/photon-tour.mp4)

[![Tour video](docs/tour-poster.png)](docs/photon-tour.mp4)

## Compared with qBittorrent

The same downloads in the same engine, a few seconds apart:

![qBittorrent and Photon side by side](docs/compare.png)

|                                            | qBittorrent 5.3.2 | Photon |
|--------------------------------------------|:---:|:---:|
| Download engine                            | qBittorrent | the same |
| Status in plain words, like "2 min left"   | – | ✅ |
| Drag the side bar into your own order      | – | ✅ |
| Built-in light and dark look with colours  | light and dark | ✅ |
| Choose files before the download starts    | ✅ | ✅ |
| Speed limits, categories, trackers, peers  | ✅ | ✅ |
| Search for torrents inside the app         | ✅ | – |
| RSS feeds                                  | ✅ | – |
| Every advanced setting                     | ✅ | the common ones |
| Works on macOS and Linux                   | ✅ | – |
| Memory with six downloads                  | about 50 MB | about 115 MB |

Memory was measured on one PC with the window open. Photon needs more because its window is a web page (Microsoft Edge WebView2).

## What it does

### Add
Drop a torrent file anywhere or paste a magnet link. Untick what you don't need before it starts.

![Adding a torrent](docs/add.gif)

### Details
Progress, files, people and trackers, next to the list.

![Details](docs/details.gif)

### Side bar
Drag the buttons into your own order and fold the categories away.

![Side bar](docs/side.gif)

### Look
Dark, light or the same as Windows, in five colours.

![Look](docs/look.gif)

There is also a slow mode for when you need the internet for something else, a small sound when a download finishes, and an option to keep downloading next to the clock when the window is closed.

## Install

![The installer](docs/setup.png)

1. Download `Photon.Setup.exe` from the [latest release](https://github.com/meruin/Photon/releases/latest) and run it. It needs 64-bit Windows 10 or 11 and no administrator rights.
2. Windows may show "Windows protected your PC", because the installer isn't signed. Choose **More info**, then **Run anyway**.
3. If the Windows Firewall asks about qBittorrent, that is the download engine inside Photon. Allow it on private networks for the best speed.

Photon keeps its own list and settings. A qBittorrent you already have is not changed, and its downloads are not copied over. Photon doesn't update itself, so check the releases page now and then.

While you download something, parts of it are also sent to other people. Only share what you are allowed to share.

## How it works

- `ui` is the interface: plain HTML, CSS and JavaScript without a build step. It talks to qBittorrent through its Web API.
- `app` is the Windows window, the installer and the uninstaller, written in C#. It starts qBittorrent hidden, reachable only from your own PC and with a new random password every time.
- `dev` has a pretend engine for working on the interface: `node dev/mock.mjs 8199`, then open `http://127.0.0.1:8199`.

## Build it yourself

You need Windows and two downloads:

1. Unpack [qbittorrent_5.3.2_x64_setup.exe](https://www.qbittorrent.org/download) with [7-Zip](https://www.7-zip.org).
2. Unpack the [Microsoft.Web.WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2) package (it is a zip file).

```powershell
.\build.ps1 -Engine <folder with qbittorrent.exe> -WebView <folder of the WebView2 package>
```

The installer ends up in `build`.

## Credits and licence

All of the downloading is the work of the [qBittorrent project and its contributors](https://github.com/qbittorrent/qBittorrent). Photon is not made or supported by them, so please report problems with Photon [here](https://github.com/meruin/Photon/issues) and not to them.

Photon is licensed under the [GNU GPL v3 or later](LICENSE). The installer contains the official qBittorrent 5.3.2 program (GNU GPL v3 or later, [source code](https://github.com/qbittorrent/qBittorrent/tree/release-5.3.2)) and Microsoft's WebView2 files. Their licences are in [licenses](licenses).

The pictures show made-up downloads named after films by [Blender Studio](https://studio.blender.org) and free software.
