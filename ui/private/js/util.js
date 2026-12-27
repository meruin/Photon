// Small DOM and formatting helpers. Names from torrents are untrusted: they only ever become text nodes.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue
    if (k === 'class') el.className = v
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x)
    else if (k in el && typeof v !== 'string') el[k] = v
    else el.setAttribute(k, v === true ? '' : v)
  }
  el.append(...kids.flat(9).filter(k => k != null && k !== false))
  return el
}
export const setText = (el, s) => { if (el.textContent !== s) el.textContent = s }

const P = {
  all: 'M4 6h16M4 12h16M4 18h16', down: 'M12 4v12M7 11l5 5 5-5M5 20h14', up: 'M12 20V8M7 13l5-5 5 5M5 4h14', done: 'M5 12.500l4.500 4.500L19 7.500',
  pause: 'M9 5v14M15 5v14', play: 'M8 5l11 7-11 7z', alert: 'M12 4 2.800 19.500h18.400zM12 10v4M12 17v.1', plus: 'M12 5v14M5 12h14', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.500 4.500',
  gear: 'M5 7h8M17 7h2M5 17h2M11 17h8M15 5v4M9 15v4', folder: 'M3 7a2 2 0 0 1 2-2h4l2.500 2.500H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', more: 'M5 12h.1M12 12h.1M19 12h.1', x: 'M6 6l12 12M18 6 6 18',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', tag: 'M4 4h8l8 8-8 8-8-8zM8.500 8.500v.1', leaf: 'M5 19c0-9 5-14 15-14 0 10-5 14-11 14-2 0-4-1-4-3M5 19c2-5 5-7 9-9', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 12h16',
  music: 'M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z', disc: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z', doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9v.1',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1', chev: 'M9 6l6 6-6 6', people: 'M9 5a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5.500a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 2', refresh: 'M20 11a8 8 0 1 0-1 5M20 5v6h-6', shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z', look: 'M12 3a9 9 0 1 0 0 18c2 0 1.500-2 1-3s0-2 1.500-2H17a4 4 0 0 0 4-4c0-5-4-9-9-9zM8 9v.1M12 7v.1M16 9v.1M7 13v.1', sort: 'M7 5v14M4 16l3 3 3-3M13 7h7M13 12h5M13 17h3'
}
export function icon(name, size = 20) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('class', 'i i-' + name); s.setAttribute('aria-hidden', 'true')
  const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', P[name] ?? P.doc); s.append(p)
  return s
}
export function iconButton(name, label, onclick, cls = '') {
  return h('button', { class: 'ib ' + cls, title: label, 'aria-label': label, type: 'button', onclick }, icon(name))
}

export function size(n) {
  if (!(n >= 0)) return '–'
  const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']; let i = 0
  while (n >= 1024 && i < 5) { n /= 1024; i++ }
  return `${i === 0 || n >= 100 ? Math.round(n) : n.toFixed(1)} ${u[i]}`
}
export const speed = n => size(n) + '/s'
export function eta(s) {
  if (!(s > 0) || s >= 8640000) return ''
  if (s < 60) return 'less than a minute'
  const m = Math.round(s / 60), hr = Math.floor(m / 60)
  if (m < 60) return `${m} min`
  if (hr < 24) return m % 60 ? `${hr} h ${m % 60} min` : `${hr} h`
  return `${Math.round(hr / 24)} ${Math.round(hr / 24) === 1 ? 'day' : 'days'}`
}
export function ago(ts) {
  if (!(ts > 0)) return '–'
  const d = new Date(ts * 1000), days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5)
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return days === 0 ? `Today, ${time}` : days === 1 ? `Yesterday, ${time}` : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
}
export const percent = p => p >= 1 ? '100%' : p <= 0 ? '0%' : `${(Math.floor(p * 1000) / 10).toFixed(p < 0.1 ? 1 : 0)}%`

const EXT = [['film', /\.(mkv|mp4|avi|mov|webm|m4v|wmv)$/i], ['music', /\.(mp3|flac|ogg|m4a|wav|opus)$/i], ['disc', /\.(iso|img|dmg|bin)$/i], ['box', /\.(zip|rar|7z|tar|gz|xz|exe|msi)$/i], ['image', /\.(jpe?g|png|gif|webp|svg)$/i], ['doc', /\.(pdf|epub|txt|docx?|mobi|nfo|srt|md)$/i]]
export const kind = name => EXT.find(([, r]) => r.test(name))?.[0]

/** What qBittorrent calls a state, in words people use. group decides filter and colour. */
export function describe(t) {
  const s = t.state ?? ''
  if (s === 'error') return { group: 'error', text: 'Stopped by a problem. The disk may be full or the folder missing.' }
  if (s === 'missingFiles') return { group: 'error', text: 'The files were moved or deleted' }
  if (s === 'moving') return { group: 'busy', text: 'Moving to another folder' }
  if (s.startsWith('checking')) return { group: 'busy', text: 'Checking the files' }
  if (s === 'stoppedDL') return { group: 'paused', text: 'Paused' }
  if (s === 'stoppedUP') return { group: 'done', text: 'Finished' }
  if (s === 'queuedDL') return { group: 'down', idle: true, text: 'Waiting for its turn' }
  if (/metaDL/i.test(s)) return { group: 'down', idle: true, text: 'Getting the file list' }
  if (s === 'stalledDL') return { group: 'down', idle: true, text: 'Waiting for someone who has it' }
  if (/DL$|^downloading$/.test(s)) return { group: 'down', text: 'Downloading' }
  return { group: 'done', sharing: s !== 'queuedUP', text: t.upspeed > 0 ? 'Finished, sharing' : 'Finished' }
}
export const isStopped = t => /^stopped|^error$|^missingFiles$/.test(t.state ?? '')
