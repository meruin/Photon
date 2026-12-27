import { h, icon, iconButton, setText, size, speed, eta, ago, percent, describe, isStopped } from './util.js'
import { api } from './api.js'
import { pageIn, glide, spot } from './motion.js'
import { native, graph, attempt } from './ui.js'
const TABS = [['info', 'Overview'], ['files', 'Files'], ['peers', 'People'], ['trackers', 'Trackers']]
const PRIO = [[1, 'Normal'], [6, 'High'], [7, 'First']]

export function createDetails(ctx) {
  const root = h('aside', { class: 'details', hidden: true, 'aria-label': 'Details' }); let hash = null, tab = 'info', body, live = null, timer, turn = 0
  const show = id => { hash = id; root.hidden = !id; root.style.display = id ? '' : 'none'; if (id) build() ; else { clearTimeout(timer); turn++ } }
  function build() {
    const t = ctx.torrents.get(hash); if (!t) return show(null)
    body = h('div', { class: 'db', role: 'tabpanel' })
    root.replaceChildren(h('div', { class: 'dh' }, h('h2', {}, t.name), iconButton('more', 'More', e => ctx.menuFor(e.currentTarget)), iconButton('x', 'Close details', () => ctx.closeDetails())),
      h('div', { class: 'tabs', role: 'tablist' }, TABS.map(([id, name]) => h('button', { role: 'tab', 'aria-selected': String(id === tab), onclick: () => { if (id === tab) return; const from = spot(root.querySelector('[aria-selected=true]')); tab = id; build(); const now = root.querySelector('[aria-selected=true]'); now.focus({ focusVisible: false }); glide(now.parentElement, from, now); pageIn(body) } }, name))), body)
    live = null; clearTimeout(timer); turn++; if (tab === 'info') info(); else load(turn)
  }
  function info() {
    const pct = h('strong'), of = h('span'), fill = h('i'), say = h('p', { class: 'say' }), hint = h('p', { class: 'hint' }), cv = h('canvas', { 'aria-hidden': 'true' }), toggle = h('button', { class: 'btn main', onclick: () => ctx.toggle([hash]) }), facts = {}
    const list = h('dl', {}, [['down', 'Download speed'], ['up', 'Upload speed'], ['shared', 'Shared back'], ['added', 'Added'], ['finished', 'Finished'], ['category', 'Category'], ['path', 'Saved in']].map(([k, l]) => [h('dt', {}, l), facts[k] = h('dd')]))
    body.append(h('div', { class: 'big' }, pct, of), h('div', { class: 'pb' }, fill), say, hint, cv, h('div', { class: 'pair' }, toggle, native.on && h('button', { class: 'btn', onclick: () => ctx.openFolder(hash) }, icon('folder', 18), 'Open folder')), list)
    live = t => {
      const d = describe(t), left = eta(t.eta); root.dataset.g = d.group
      setText(pct, percent(t.progress)); setText(of, `${size(t.completed)} of ${size(t.size)}`); fill.style.transform = `scaleX(${t.progress})`
      setText(say, d.group === 'down' && !d.idle && left ? `${d.text}, about ${left} left`.replace("about less", "less") : d.text)
      let x = ''; if (d.group === 'down') { const a = t.availability; x = a >= 1 ? `${t.num_complete === 1 ? '1 person has' : `${t.num_complete} people have`} the whole thing` : a > 0 ? `Only ${percent(a)} can be downloaded from the people online right now` : 'Nobody online has it right now. Photon keeps looking.' }
      setText(hint, x); hint.style.display = x ? '' : 'none'
      const st = isStopped(t); if (toggle.dataset.s !== String(st)) { toggle.dataset.s = st; toggle.replaceChildren(icon(st ? 'play' : 'pause', 18), st ? (t.progress >= 1 ? 'Share again' : 'Resume') : t.progress >= 1 ? 'Stop sharing' : 'Pause') }
      setText(facts.down, speed(t.dlspeed)); setText(facts.up, speed(t.upspeed)); setText(facts.shared, `${size(t.uploaded)} (${t.ratio.toFixed(2)}×)`); setText(facts.added, ago(t.added_on)); setText(facts.finished, ago(t.completion_on)); setText(facts.category, t.category || 'None'); setText(facts.path, t.save_path)
      const hs = ctx.history(hash); cv.style.display = st && !hs[0].some(Boolean) && !hs[1].some(Boolean) ? 'none' : ''; graph(cv, ...hs)
    }
    live(ctx.torrents.get(hash))
  }
  async function load(mine) {
    const id = hash, which = tab
    try {
      const data = which === 'files' ? await api.files(id) : which === 'peers' ? await api.peers(id) : await api.trackers(id)
      if (mine !== turn) return
      // never redraw a menu the person is using
      if (!body.contains(document.activeElement) || document.activeElement.tagName !== 'SELECT') { const y = body.scrollTop, f = body.querySelector(':focus')?.dataset.id; body.replaceChildren(...(which === 'files' ? files(data) : which === 'peers' ? peers(data) : trackers(data))); body.scrollTop = y; if (f) body.querySelector(`[data-id="${f}"]`)?.focus({ preventScroll: true }) }
    } catch { if (mine === turn && !body.childElementCount) body.append(h('p', { class: 'hint' }, 'This could not be loaded. Trying again.')) }
    if (mine === turn) timer = setTimeout(() => load(mine), 2000)
  }
  const none = s => [h('p', { class: 'hint' }, s)]
  function files(list) {
    list = list.map((f, i) => ({ ...f, index: f.index ?? i })).filter(f => !/(^|[\\/])\.pad[\\/]/.test(f.name)); if (!list.length) return none('The file list appears once someone sends it.')
    const set = async (ids, p) => { await attempt(api.filePriority(hash, ids, p), 'That could not be changed'); document.activeElement?.blur(); clearTimeout(timer); load(turn) }
    const root = list.length > 1 && list.every(f => f.name.startsWith(list[0].name.split('/')[0] + '/')) ? list[0].name.split('/')[0].length + 1 : 0, on = list.filter(f => f.priority > 0)
    return [h('p', { class: 'hint' }, `${on.length} of ${list.length} ${list.length === 1 ? 'file' : 'files'} chosen. Untick what you don't need.`), ...list.map(f => h('div', { class: 'f' + (f.priority ? '' : ' off') },
      h('input', { type: 'checkbox', checked: f.priority > 0, 'data-id': 'c' + f.index, 'aria-label': `Download ${f.name}`, onchange: e => set([f.index], e.target.checked ? 1 : 0) }), h('span', { class: 'n' }, f.name.slice(root)),
      f.priority > 0 && f.progress < 1 ? h('select', { style: { width: 'auto' }, 'aria-label': 'Priority', onchange: e => set([f.index], e.target.value) }, PRIO.map(([v, n]) => h('option', { value: String(v), selected: v === f.priority }, n))) : h('small', {}, f.priority ? 'Done' : 'Skipped'),
      h('div', { class: 'pb' }, h('i', { style: { transform: `scaleX(${f.progress})` } })), h('small', { style: { 'grid-column': '2/-1' } }, `${percent(f.progress)} of ${size(f.size)}`)))]
  }
  function peers(d) {
    const l = Object.values(d.peers ?? {}).sort((a, b) => b.dl_speed + b.up_speed - a.dl_speed - a.up_speed); if (!l.length) return none('Not connected to anyone right now.')
    return [h('p', { class: 'hint' }, `Connected to ${l.length} ${l.length === 1 ? 'person' : 'people'}`), ...l.slice(0, 200).map(p => h('div', { class: 'p' }, h('span', {}, p.country || p.ip), h('small', {}, `↓ ${speed(p.dl_speed)}`), h('small', {}, `${p.client || 'Unknown app'}, has ${percent(p.progress)}`), h('small', {}, `↑ ${speed(p.up_speed)}`)))]
  }
  function trackers(l) {
    const st = ['Off', 'Not contacted yet', 'Working', 'Contacting…', 'Not working', 'Error', 'Unreachable'], names = { '** [DHT] **': 'DHT (finds people without a tracker)', '** [PeX] **': 'Peer exchange', '** [LSD] **': 'Your own network' }
    return [h('p', { class: 'hint' }, 'Trackers are the servers that help you find other people with the same download.'), ...l.map(t => h('div', { class: 'p' }, h('span', { title: t.url }, names[t.url] ?? t.url), h('small', {}, st[t.status] ?? ''), h('small', {}, t.msg || `${Math.max(0, t.num_peers)} people`)))]
  }
  return { root, show, get hash() { return hash }, update() { const t = hash && ctx.torrents.get(hash); if (hash && !t) return ctx.closeDetails(); if (t) { setText(root.querySelector('h2'), t.name); live?.(t) } } }
}
