// Talks to the qBittorrent engine (WebUI API v2, qBittorrent 5.x)
async function call(path, body) {
  const form = body && !(body instanceof FormData) ? new URLSearchParams(body) : body
  const r = await fetch('api/v2/' + path, form ? { method: 'POST', body: form } : { cache: 'no-store' })
  if (!r.ok) throw Object.assign(new Error((await r.text()).slice(0, 200) || `Error ${r.status}`), { status: r.status })
  return r
}
const get = async (path, q) => (await call(q ? `${path}?${new URLSearchParams(q)}` : path)).json()
const on = hashes => ({ hashes: [...hashes].join('|') })
export const api = {
  sync: rid => get('sync/maindata', { rid }),
  peers: hash => get('sync/torrentPeers', { hash, rid: 0 }),
  files: hash => get('torrents/files', { hash }),
  trackers: hash => get('torrents/trackers', { hash }),
  props: hash => get('torrents/properties', { hash }),
  prefs: () => get('app/preferences'),
  interfaces: () => get('app/networkInterfaceList'),
  setPrefs: p => call('app/setPreferences', { json: JSON.stringify(p) }),
  start: s => call('torrents/start', on(s)),
  stop: s => call('torrents/stop', on(s)),
  remove: (s, deleteFiles) => call('torrents/delete', { ...on(s), deleteFiles }),
  recheck: s => call('torrents/recheck', on(s)),
  reannounce: s => call('torrents/reannounce', on(s)),
  first: s => call('torrents/topPrio', on(s)),
  last: s => call('torrents/bottomPrio', on(s)),
  sequential: s => call('torrents/toggleSequentialDownload', on(s)),
  firstLast: s => call('torrents/toggleFirstLastPiecePrio', on(s)),
  category: (s, category) => call('torrents/setCategory', { ...on(s), category }),
  newCategory: category => call('torrents/createCategory', { category, savePath: '' }),
  deleteCategory: name => call('torrents/removeCategories', { categories: name }),
  move: (s, location) => call('torrents/setLocation', { ...on(s), location }),
  rename: (hash, name) => call('torrents/rename', { hash, name }),
  limit: (s, dl, up) => Promise.all([call('torrents/setDownloadLimit', { ...on(s), limit: dl }), call('torrents/setUploadLimit', { ...on(s), limit: up })]),
  filePriority: (hash, ids, priority) => call('torrents/filePrio', { hash, id: ids.join('|'), priority }),
  slow: () => call('transfer/toggleSpeedLimitsMode', {}),
  add: form => call('torrents/add', form)
}

/** Reads a .torrent file here in the page, so its files can be chosen before anything starts. */
export async function readTorrent(file) {
  const b = new Uint8Array(await file.arrayBuffer()), dec = new TextDecoder(); let i = 0, info
  const digits = end => { let s = ''; while (b[i] !== end) { if (i >= b.length || s.length > 20) throw new Error('bad'); s += String.fromCharCode(b[i++]) } i++; return Number(s) }
  const str = () => { const n = digits(58); if (!(n >= 0) || i + n > b.length) throw new Error('bad'); const s = b.subarray(i, i + n); i += n; return s }
  const val = depth => {
    if (depth > 60) throw new Error('bad')
    const c = b[i]
    if (c === 105) { i++; return digits(101) }
    if (c === 108) { i++; const a = []; while (b[i] !== 101) { if (i >= b.length) throw new Error('bad'); a.push(val(depth + 1)) } i++; return a }
    if (c === 100) { i++; const d = new Map(); while (b[i] !== 101) { if (i >= b.length) throw new Error('bad'); const k = dec.decode(str()), from = i; d.set(k, val(depth + 1)); if (depth === 0 && k === 'info') info = b.slice(from, i) } i++; return d }
    if (c >= 48 && c <= 57) return str()
    throw new Error('bad')
  }
  const meta = val(0).get('info'), text = v => v instanceof Uint8Array ? dec.decode(v) : ''
  if (!info || !meta) throw new Error('bad')
  const name = text(meta.get('name.utf-8') ?? meta.get('name')) || file.name.replace(/\.torrent$/i, '')
  const hex = async alg => [...new Uint8Array(await crypto.subtle.digest(alg, info))].map(x => x.toString(16).padStart(2, '0')).join('')
  const v1 = meta.has('pieces')
  let files = null
  if (meta.has('files')) files = meta.get('files').map((f, id) => ({ id, name: (f.get('path.utf-8') ?? f.get('path')).map(text).join('/'), size: f.get('length'), pad: text(f.get('attr')).includes('p') }))
  else if (meta.has('length')) files = [{ id: 0, name, size: meta.get('length') }]
  return { name, files, size: files?.reduce((a, f) => a + (f.pad ? 0 : f.size), 0), hash: v1 ? await hex('SHA-1') : (await hex('SHA-256')).slice(0, 40) }
}
