// Pretend qBittorrent engine for designing and testing the interface: node dev/mock.mjs [port] [extra items]
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
const port = Number(process.argv[2] ?? 8199), extra = Number(process.argv[3] ?? 0), root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'ui', 'private')
const GB = 1073741824, MB = 1048576, now = () => Math.floor(Date.now() / 1000), T = new Map(), F = new Map(); let rid = 0, cats = { Linux: {}, Films: {}, Music: {} }, alt = false; const log = []
const prefs = { save_path: 'D:\\Downloads', temp_path_enabled: false, temp_path: 'D:\\Downloads\\temp', incomplete_files_ext: false, queueing_enabled: true, max_active_downloads: 3, dl_limit: 0, up_limit: 5 * MB, alt_dl_limit: 2 * MB, alt_up_limit: MB / 2, scheduler_enabled: false, schedule_from_hour: 8, schedule_from_min: 0, schedule_to_hour: 20, schedule_to_min: 0, scheduler_days: 0, max_ratio_enabled: false, max_ratio: -1, max_seeding_time_enabled: false, max_seeding_time: -1, max_ratio_act: 0, encryption: 0, anonymous_mode: false, dht: true, pex: true, lsd: true, listen_port: 51413, upnp: true, current_network_interface: '', add_stopped_enabled: false }
function add(name, gb, progress, state, o = {}) {
  const hash = createHash('sha1').update(name).digest('hex'), size = Math.round(gb * GB), files = o.files ?? [[name, 1]]; if (T.has(hash)) return null
  T.set(hash, { name, size, total_size: size, progress, completed: size * progress, amount_left: size * (1 - progress), state, dlspeed: 0, upspeed: 0, eta: 8640000, ratio: 0, uploaded: 0, num_complete: 40, num_seeds: 12, num_leechs: 4, availability: 12.4, added_on: now() - T.size * 7300, completion_on: progress >= 1 ? now() - T.size * 5000 : -1, category: '', tags: '', save_path: 'D:\\Downloads', content_path: 'D:\\Downloads\\' + name, magnet_uri: `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(name)}`, dl_limit: 0, up_limit: 0, seq_dl: false, f_l_piece_prio: false, rate: 0, ...o, files: undefined })
  F.set(hash, files.map(([n, part], index) => ({ index, name: n, size: Math.round(size * part), progress, priority: 1, availability: 1 }))); return hash
}
add('ubuntu-26.04-desktop-amd64.iso', 5.9, .62, 'downloading', { rate: 24 * MB, category: 'Linux' })
add('Sprite Fright (2021) 4K', 3.4, .31, 'downloading', { rate: 9 * MB, category: 'Films', files: [['Sprite Fright (2021) 4K/Sprite Fright.mkv', .94], ['Sprite Fright (2021) 4K/Making of.mp4', .055], ['Sprite Fright (2021) 4K/Subtitles/English.srt', .0025], ['Sprite Fright (2021) 4K/Subtitles/Deutsch.srt', .0025]] })
add('fedora-workstation-44-x86_64.iso', 2.6, 0.04, 'stalledDL', { availability: .83, num_complete: 0, category: 'Linux' })
add('Big Buck Bunny 60fps.mp4', .8, 0, 'queuedDL', { category: 'Films' })
add('Musopen – Complete Chopin (FLAC)', 9.1, 1, 'uploading', { up: 1.4 * MB, ratio: 1.32, uploaded: 12 * GB, category: 'Music' })
add('debian-13.3.0-amd64-netinst.iso', .7, 1, 'stalledUP', { ratio: 2.8, uploaded: 2 * GB, category: 'Linux' })
add('Cosmos Laundromat.mkv', 1.2, .55, 'stoppedDL', { category: 'Films' })
add('Project Gutenberg – 100 classics.zip', .4, 1, 'stoppedUP', { ratio: 1 })
add('Old backup photos', 14, .98, 'missingFiles')
add('Tears of Steel <img src=x onerror=alert(1)> a very long file name that keeps going so we can see how the row deals with it 2160p HDR.mkv', 6.2, .87, 'checkingDL', { category: 'Films' })
for (let i = 0; i < extra; i++) add(`Test item ${i + 1}`, 1 + i % 9, (i * 37 % 100) / 100, 'stoppedDL')
setInterval(() => {
  for (const [h, t] of T) {
    if (t.rate && ['downloading', 'stalledDL'].includes(t.state)) { t.dlspeed = Math.round(t.rate * (.8 + Math.random() * .4) * (alt ? .1 : 1)); t.completed = Math.min(t.size, t.completed + t.dlspeed); t.upspeed = Math.round(Math.random() * 3e5); t.uploaded += t.upspeed; t.amount_left = t.size - t.completed; t.progress = t.completed / t.size; t.eta = Math.round(t.amount_left / t.dlspeed); t.ratio = t.uploaded / t.completed; if (!t.amount_left) Object.assign(t, { state: 'uploading', progress: 1, up: MB, dlspeed: 0, completion_on: now() }) } else { t.dlspeed = 0; t.upspeed = t.state === 'uploading' ? Math.round((t.up ?? MB) * (.7 + Math.random() * .6)) : 0; t.eta = 8640000; t.uploaded += t.upspeed }
    for (const f of F.get(h)) f.progress = f.priority ? t.progress : 0
  }
}, 1000)
const sum = k => [...T.values()].reduce((a, t) => a + t[k], 0), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }
const POST = {
  'torrents/start': (p, s) => s.forEach(t => { t.state = t.progress >= 1 ? 'uploading' : 'downloading'; t.rate ||= 8 * MB }), 'torrents/stop': (p, s) => s.forEach(t => { t.state = t.progress >= 1 ? 'stoppedUP' : 'stoppedDL' }), 'torrents/delete': (p, s, h) => h.forEach(i => { T.delete(i); F.delete(i) }),
  'torrents/setCategory': (p, s) => s.forEach(t => { t.category = p.category }), 'torrents/createCategory': p => { if (p.category in cats) return 409; cats[p.category] = {} }, 'torrents/removeCategories': p => { delete cats[p.categories]; for (const t of T.values()) if (t.category === p.categories) t.category = '' }, 'torrents/rename': p => { T.get(p.hash).name = p.name }, 'torrents/setLocation': (p, s) => s.forEach(t => { t.save_path = p.location }),
  'torrents/setDownloadLimit': (p, s) => s.forEach(t => { t.dl_limit = +p.limit }), 'torrents/setUploadLimit': (p, s) => s.forEach(t => { t.up_limit = +p.limit }), 'torrents/filePrio': p => p.id.split('|').forEach(i => { F.get(p.hash)[i].priority = +p.priority }), 'torrents/toggleSequentialDownload': (p, s) => s.forEach(t => { t.seq_dl = !t.seq_dl }), 'torrents/toggleFirstLastPiecePrio': (p, s) => s.forEach(t => { t.f_l_piece_prio = !t.f_l_piece_prio }),
  'torrents/recheck': () => {}, 'torrents/reannounce': () => {}, 'torrents/topPrio': () => {}, 'torrents/bottomPrio': () => {}, 'transfer/toggleSpeedLimitsMode': () => { alt = !alt }, 'app/setPreferences': p => { Object.assign(prefs, JSON.parse(p.json)) }
}
createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'), a = u.pathname.replace(/^\/api\/v2\//, ''), json = d => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(d)) }
  if (a === u.pathname) { const f = a === '/selftest.js' ? join(root, '../../dev/selftest.js') : normalize(join(root, a === '/' ? 'index.html' : a)); try { if (!f.startsWith(root) && a !== '/selftest.js') throw 0; const d = await readFile(f); r.setHeader('content-type', TYPES[extname(f)] ?? 'application/octet-stream'); r.setHeader('cache-control', 'no-store'); r.end(d) } catch { r.statusCode = 404; r.end() } return }
  if (a === 'sync/maindata') return json({ rid: ++rid, full_update: true, torrents: Object.fromEntries(T), categories: cats, server_state: { dl_info_speed: sum('dlspeed'), up_info_speed: sum('upspeed'), free_space_on_disk: 412 * GB, use_alt_speed_limits: alt, queueing: true } })
  if (a === 'torrents/files') { const f = F.get(u.searchParams.get('hash')); if (!f) { r.statusCode = 404; return r.end() } return json(f) }
  if (a === 'sync/torrentPeers') { const t = T.get(u.searchParams.get('hash')); return json({ peers: t?.dlspeed ? Object.fromEntries([['Germany', 'qBittorrent/5.3.2', .5], ['Netherlands', 'Transmission 4.1', .3], ['Japan', 'libtorrent/2.1.3', .2]].map(([country, client, s], i) => [i, { country, client, ip: '192.0.2.' + i, dl_speed: t.dlspeed * s, up_speed: 9000 * i, progress: 1 - i * .2 }])) : {} }) }
  if (a === 'torrents/trackers') return json([{ url: '** [DHT] **', status: 2, num_peers: 31 }, { url: 'https://torrent.example.org/announce', status: 2, num_peers: 40, msg: '' }, { url: 'udp://tracker.example.net:1337', status: 4, num_peers: -1, msg: 'Timed out' }])
  if (a === 'app/preferences') return json(prefs); if (a === 'app/networkInterfaceList') return json([{ name: 'Ethernet', value: 'eth' }, { name: 'WireGuard VPN', value: 'wg0' }]); if (a === 'test/log') return json(log); if (a === 'test/finish') { const t = [...T.values()].filter(t => t.state === 'downloading').slice(-1)[0]; if (t) t.completed = t.size; return json(!!t) }
  let body = Buffer.concat(await q.toArray()); let p
  if (a === 'torrents/add') { const form = await new Response(body, { headers: { 'content-type': q.headers['content-type'] } }).formData(); p = Object.fromEntries([...form].filter(([, v]) => typeof v === 'string')); const st = p.stopped === 'true' ? 'stoppedDL' : 'downloading'; for (const l of (p.urls ?? '').split('\n').filter(Boolean)) add(new URL(l).searchParams.get('dn') ?? l, 1, 0, st, { rate: 8 * MB, category: p.category, added_on: now() })
    for (const f of form.getAll('torrents')) { const b = Buffer.from(await f.arrayBuffer()), i = b.indexOf('4:info') + 6, hash = createHash('sha1').update(b.subarray(i, b.length - 1)).digest('hex'), tmp = add(f.name.replace('.torrent', ''), .5, 0, st, { rate: 8 * MB, category: p.category, added_on: now(), files: [['a', .5], ['b', .3], ['c', .2]] }); if (tmp) { T.set(hash, T.get(tmp)); F.set(hash, F.get(tmp)); T.delete(tmp); F.delete(tmp) } } log.push([a, p]); return r.end('Ok.') }
  p = Object.fromEntries(new URLSearchParams(body.toString())); log.push([a, p]); const hs = (p.hashes ?? '').split('|').filter(h => T.has(h)); if (!POST[a]) { r.statusCode = 404; return r.end('unknown ' + a) } const c = POST[a](p, hs.map(h => T.get(h)), hs); if (c) r.statusCode = c; r.end()
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
