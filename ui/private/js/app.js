import { h, icon, iconButton, setText, size, speed, eta, percent, kind, describe, isStopped } from './util.js'
import { api } from './api.js'
import { native, toast, attempt, modal, prompt, menu, closeMenu, graph } from './ui.js'
import { openAdd, isLink } from './add.js'
import { createDetails } from './details.js'
import { openSettings, applyLook } from './settings.js'
import { chime, soundOn } from './sound.js'
import { pageIn, glide, spot } from './motion.js'
import { ordered, keep, draggable, dragging } from './order.js'
applyLook()

const ROW = 80, torrents = new Map(), hist = new Map(), all = [[], []]
let rid = 0, categories = {}, server = {}, filter = 'all', query = '', visible = [], anchor = null, loaded = false, finished = null
const sel = new Set()
let sort = localStorage.sort ?? 'added'
const SORTS = { added: ['Newest first', (a, b) => b.added_on - a.added_on], name: ['Name', (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })], progress: ['Closest to done', (a, b) => (a.progress >= 1) - (b.progress >= 1) || b.progress - a.progress], speed: ['Fastest', (a, b) => b.dlspeed + b.upspeed - a.dlspeed - a.upspeed], size: ['Biggest', (a, b) => b.size - a.size] }
const FILTERS = [['all', 'All', 'all'], ['down', 'Downloading', 'down'], ['done', 'Finished', 'done'], ['paused', 'Paused', 'pause'], ['error', 'Needs attention', 'alert']]
const inFilter = (t, f) => f === 'all' || (f.startsWith('c:') ? t.category === f.slice(2) : f === 'down' ? ['down', 'busy'].includes(describe(t).group) : describe(t).group === f)

const ctx = {
  torrents, get categories() { return categories }, refresh: () => poll(), history: id => hist.get(id) ?? [[], []], closeDetails: () => { sel.clear(); details.show(null); render() },
  toggle: ids => { const run = ids.some(i => isStopped(torrents.get(i))); act(run ? api.start(ids) : api.stop(ids), run ? 'It could not be started' : 'It could not be paused') },
  openFolder: id => { const t = torrents.get(id); if (t) native.tell('openFolder', { path: t.content_path, folder: t.save_path }) }, menuFor: b => { const r = b.getBoundingClientRect(); rowMenu(r.left, r.bottom + 4, b) }
}
const act = async (p, failed) => { const ok = await attempt(p, failed); poll(); return ok }
const details = createDetails(ctx)

// ---------- layout
const search = h('input', { type: 'text', placeholder: 'Search your downloads, or paste a link', 'aria-label': 'Search or paste a link', spellcheck: 'false', oninput: () => { const v = search.value.trim(); if (isLink(v)) { search.value = query = ''; openAdd(ctx, { links: [v] }) } else query = v.toLowerCase(); list.scrollTop = 0; render() } })
const slow = iconButton('leaf', 'Slow mode', async () => {
  const on = !server.use_alt_speed_limits; if (!await act(api.slow(), 'Slow mode could not be changed')) return
  if (!on) return toast('Slow mode is off. Downloads use full speed again.')
  let p = {}; try { p = await api.prefs() } catch { /* the message then leaves the numbers out */ }
  toast(p.alt_dl_limit > 0 ? `Slow mode is on. Downloads stay under ${speed(p.alt_dl_limit)}, so the rest of your internet stays fast.` : 'Slow mode is on. You can choose how slow in Settings, Speed.')
})
const navBox = h('div', { style: { display: 'contents' } }), mDown = h('span'), mUp = h('span'), mCanvas = h('canvas', { 'aria-hidden': 'true' }), disk = h('div', { class: 'disk' })
const title = h('h1'), sum = h('span', { class: 'sum' }), rows = h('div', { class: 'rows' }), blank = h('div', { class: 'empty', hidden: true }), list = h('div', { class: 'list', tabindex: '0', role: 'listbox', 'aria-label': 'Downloads', 'aria-multiselectable': 'true' }, rows)
const sortBtn = h('button', { class: 'btn', onclick: e => { const r = sortBtn.getBoundingClientRect(); menu(r.right - 230, r.bottom + 6, Object.entries(SORTS).map(([k, [n]]) => [k === sort ? 'done' : 'sort', n, () => { localStorage.sort = sort = k; render() }]), sortBtn) } })
const allBtn = h('button', { class: 'btn', onclick: () => { const ids = [...torrents.values()].filter(t => t.progress < 1 && t.state !== 'error' && t.state !== 'missingFiles'), run = !ids.some(t => !isStopped(t)); act(run ? api.start(ids.map(t => t.hash)) : api.stop(ids.map(t => t.hash)), 'That did not work') } })
const bulkN = h('b'), bulk = h('div', { class: 'bulk', hidden: true }, bulkN, iconButton('play', 'Resume', () => act(api.start(sel), 'They could not be started')), iconButton('pause', 'Pause', () => act(api.stop(sel), 'They could not be paused')), iconButton('trash', 'Remove', () => remove()), iconButton('x', 'Clear selection', () => ctx.closeDetails()))
const offline = h('div', { class: 'lost', role: 'alert', hidden: true }, 'Waiting for the download engine…')
const app = document.getElementById('app')
app.append(h('header', { class: 'top' }, h('div', { class: 'brand' }, h('img', { src: 'img/photon.svg', alt: '' }), h('span', {}, 'Photon')), h('label', { class: 'find' }, icon('search', 18), search), h('div', { class: 'space' }), slow, iconButton('gear', 'Settings', () => openSettings(ctx)), h('button', { class: 'btn main', onclick: () => openAdd(ctx) }, icon('plus', 18), 'Add')),
  h('nav', { class: 'side', 'aria-label': 'Filters' }, navBox, h('div', { class: 'meter' }, h('div', { class: 'rates' }, h('span', { class: 'd', title: 'Download speed' }, icon('down', 15), mDown), h('span', { class: 'u', title: 'Upload speed' }, icon('up', 15), mUp)), mCanvas, disk)),
  h('main', { class: 'stage' }, offline, h('div', { class: 'bar' }, title, sum, h('div', { class: 'space' }), allBtn, sortBtn), list, blank, bulk), details.root)
details.show(null)
for (const e of [blank, bulk, offline]) e.style.display = 'none'
const vis = (e, on) => { e.hidden = !on; e.style.display = on ? '' : 'none' }

// ---------- list: only the rows on screen exist, so thousands stay smooth
const pool = new Map()
function makeRow(id) {
  const r = { tile: h('div', { class: 'tile' }), name: h('div', { class: 'name' }), fill: h('i'), st: h('span', { class: 'st' }), left: h('span'), rate: h('span', { class: 'r' }) }
  r.btn = h('button', { class: 'ib', type: 'button', tabindex: '-1', onclick: e => { e.stopPropagation(); ctx.toggle([id]) } })
  r.el = h('div', { class: 'row', role: 'option', id: 'r' + id, onclick: e => { if (!e.target.closest('button')) pickRow(id, e) }, ondblclick: e => { if (!e.target.closest('button')) native.tell('open', { path: torrents.get(id)?.content_path, done: torrents.get(id)?.progress >= 1 }) }, oncontextmenu: e => { e.preventDefault(); if (!sel.has(id)) pickRow(id, {}); rowMenu(e.clientX, e.clientY) } },
    r.tile, h('div', { style: { 'min-width': '0' } }, r.name, h('div', { class: 'pb' }, r.fill), h('div', { class: 'meta' }, r.st, r.left, r.rate)), h('div', { class: 'acts' }, r.btn, native.on && h('button', { class: 'ib', type: 'button', tabindex: '-1', title: 'Open folder', 'aria-label': 'Open folder', onclick: e => { e.stopPropagation(); ctx.openFolder(id) } }, icon('folder')), h('button', { class: 'ib', type: 'button', tabindex: '-1', title: 'More', 'aria-label': 'More', onclick: e => { e.stopPropagation(); if (!sel.has(id)) pickRow(id, {}); ctx.menuFor(e.currentTarget) } }, icon('more'))))
  rows.append(r.el); return r
}
function paint(r, t, top) {
  const d = describe(t), k = kind(t.content_path || t.name) ?? kind(t.name) ?? 'folder', st = isStopped(t)
  if (r.k !== k) { r.k = k; r.tile.replaceChildren(icon(k, 22)) }
  if (r.top !== top) { r.top = top; r.el.style.transform = `translateY(${top}px)` }
  r.el.dataset.g = d.group; r.el.classList.toggle('sel', sel.has(t.hash)); r.el.setAttribute('aria-selected', sel.has(t.hash))
  setText(r.name, t.name); r.fill.style.transform = `scaleX(${t.progress})`
  const e = eta(t.eta); setText(r.st, d.group === 'down' && !d.idle ? (e ? `${e} left` : d.text) : d.text)
  setText(r.left, t.progress >= 1 ? size(t.size) : t.size > 0 ? `${percent(t.progress)} of ${size(t.size)}` : '')
  setText(r.rate, [t.dlspeed > 0 && `↓ ${speed(t.dlspeed)}`, t.upspeed > 0 && `↑ ${speed(t.upspeed)}`].filter(Boolean).join('\u2003'))
  if (r.stp !== st) { r.stp = st; r.btn.replaceChildren(icon(st ? 'play' : 'pause')); r.btn.title = st ? 'Resume' : 'Pause'; r.btn.setAttribute('aria-label', r.btn.title) }
}
function paintRows() {
  const from = Math.max(0, Math.floor(list.scrollTop / ROW) - 3), to = Math.min(visible.length, Math.ceil((list.scrollTop + list.clientHeight) / ROW) + 3), keep = new Set()
  for (let i = from; i < to; i++) { const t = visible[i]; keep.add(t.hash); let r = pool.get(t.hash); if (!r) pool.set(t.hash, r = makeRow(t.hash)); paint(r, t, i * ROW) }
  for (const [id, r] of pool) if (!keep.has(id)) { r.el.remove(); pool.delete(id) }
}
list.addEventListener('scroll', paintRows, { passive: true }); new ResizeObserver(paintRows).observe(list)

function render() {
  const arr = [...torrents.values()]; for (const id of sel) if (!torrents.has(id)) sel.delete(id)
  if (filter.startsWith('c:') && !(filter.slice(2) in categories)) filter = 'all'
  visible = arr.filter(t => inFilter(t, filter) && (!query || t.name.toLowerCase().includes(query))).sort((a, b) => SORTS[sort][1](a, b) || a.name.localeCompare(b.name))
  rows.style.height = visible.length * ROW + (sel.size > 1 ? 90 : 14) + 'px'; paintRows()
  const focus = navBox.contains(document.activeElement) ? document.activeElement.dataset.f : null
  const item = (f, n, ic, count, cls = '') => h('button', { class: `nav ${cls}${filter === f ? ' on' : ''}`, 'data-f': f, title: n, 'aria-current': filter === f ? 'true' : null, onclick: () => { if (filter === f) return; const from = spot(navBox.querySelector('.on')); filter = f; list.scrollTop = 0; render(); glide(navBox.parentElement, from, navBox.querySelector('.on')); pageIn(rows); pageIn(blank) }, oncontextmenu: e => { if (!f.startsWith('c:')) return; e.preventDefault(); menu(e.clientX, e.clientY, [['trash', 'Delete category', () => act(api.deleteCategory(f.slice(2)), 'It could not be deleted'), null, true], 'Your downloads stay where they are']) } }, icon(ic), h('span', {}, n), h('b', {}, count ? String(count) : ''))
  const folded = localStorage.categoriesClosed === '1'
  const key = JSON.stringify([filter, FILTERS.map(([f]) => arr.reduce((a, t) => a + inFilter(t, f), 0)), Object.keys(categories).sort().map(c => [c, arr.reduce((a, t) => a + (t.category === c), 0)]), folded, localStorage.filterOrder, localStorage.categoryOrder])
  if (navBox.dataset.k !== key && !dragging) {
    navBox.dataset.k = key; const [, counts, cats] = JSON.parse(key)
    const ids = FILTERS.map(f => f[0]), byName = Object.fromEntries(cats)
    const fs = ordered(ids, 'filterOrder').map(f => { const i = ids.indexOf(f); return f === 'error' && !counts[i] && filter !== f ? null : item(f, FILTERS[i][1], FILTERS[i][2], counts[i], f === 'error' ? 'bad ' : '') }).filter(Boolean)
    const cs = folded ? [] : ordered(cats.map(c => c[0]), 'categoryOrder').map(c => item('c:' + c, c, 'tag', byName[c]))
    const sortable = (els, all, key, cut) => els.forEach(el => draggable(el, () => [...els], now => { keep(all, now.map(x => x.dataset.f.slice(cut)), key); render(); navBox.querySelector(`[data-f="${CSS.escape(el.dataset.f)}"]`)?.focus({ focusVisible: false }) }))
    sortable(fs, ids, 'filterOrder', 0); sortable(cs, cats.map(c => c[0]), 'categoryOrder', 2)
    const fold = h('button', { class: 'fold', type: 'button', 'data-f': '#fold', 'aria-expanded': String(!folded), title: folded ? 'Show categories' : 'Hide categories', onclick: () => { localStorage.categoriesClosed = folded ? '0' : '1'; render() } }, icon('chev', 15), h('span', {}, 'Categories'))
    navBox.replaceChildren(...fs, h('h2', {}, fold, iconButton('plus', 'New category', () => prompt('New category', 'Name', '', 'Create', v => act(api.newCategory(v), 'That name cannot be used')))), ...cs)
    if (focus) navBox.querySelector(`[data-f="${CSS.escape(focus)}"]`)?.focus()
  }
  setText(title, filter.startsWith('c:') ? filter.slice(2) : FILTERS.find(f => f[0] === filter)[1])
  const active = arr.filter(t => describe(t).group === 'down' && !describe(t).idle), rate = active.reduce((a, t) => a + t.dlspeed, 0), left = active.reduce((a, t) => a + t.amount_left, 0)
  setText(sum, active.length ? `${active.length} downloading${rate > 0 && eta(left / rate) ? `, ${`all done in about ${eta(left / rate)}`.replace("about less", "less")}` : ''}` : '')
  const open = arr.filter(t => t.progress < 1 && !['error', 'missingFiles'].includes(t.state)), run = !open.some(t => !isStopped(t)); vis(allBtn, open.length > 1)
  if (allBtn.dataset.r !== String(run)) { allBtn.dataset.r = run; allBtn.replaceChildren(icon(run ? 'play' : 'pause', 18), run ? 'Resume all' : 'Pause all') }
  if (sortBtn.dataset.s !== sort) { sortBtn.dataset.s = sort; sortBtn.replaceChildren(icon('sort', 18), SORTS[sort][0]) } vis(sortBtn, arr.length > 1)
  setText(bulkN, `${sel.size} selected`); vis(bulk, sel.size > 1); vis(blank, loaded && !visible.length)
  const why = !arr.length ? 'none' : query ? 'q' : 'f'
  if (loaded && !visible.length && blank.dataset.w !== why) { blank.dataset.w = why; blank.replaceChildren(...(why === 'none' ? [h('img', { src: 'img/photon.svg', alt: '' }), h('h2', {}, 'Nothing here yet'), h('p', {}, 'Drop a torrent file anywhere in this window, or paste a magnet link.'), h('button', { class: 'btn main', onclick: () => openAdd(ctx) }, icon('plus', 18), 'Add a download')] : [h('h2', {}, why === 'q' ? 'No match' : 'Nothing here'), h('p', {}, why === 'q' ? 'None of your downloads has that in its name.' : 'No downloads in this group right now.'), why === 'q' && h('button', { class: 'btn', onclick: () => { search.value = query = ''; render() } }, 'Clear search')].filter(Boolean))) }
}

// ---------- selection and actions
function pickRow(id, e = {}) {
  if (e.shiftKey && anchor) { const a = visible.findIndex(t => t.hash === anchor), b = visible.findIndex(t => t.hash === id); if (!e.ctrlKey) sel.clear(); for (let i = Math.min(a < 0 ? b : a, b); i <= Math.max(a, b); i++) sel.add(visible[i].hash) } else if (e.ctrlKey || e.metaKey) { sel.has(id) ? sel.delete(id) : sel.add(id); anchor = id } else { sel.clear(); sel.add(id); anchor = id }
  const one = sel.size === 1 ? [...sel][0] : null; if (one !== details.hash) details.show(one); render()
}
function rowMenu(x, y, opener) {
  const ids = [...sel], t = torrents.get(ids[0]); if (!t) return
  const one = ids.length === 1, ts = ids.map(i => torrents.get(i)), stopped = ts.some(isStopped), open = ts.some(i => i.progress < 1)
  menu(x, y, [[stopped ? 'play' : 'pause', stopped ? 'Resume' : 'Pause', () => ctx.toggle(ids), 'Space'], one && native.on && ['folder', 'Open folder', () => ctx.openFolder(t.hash)], '-',
    open && server.queueing && ['up', 'Download this first', () => act(api.first(ids), 'That did not work')], one && open && [t.seq_dl ? 'done' : 'film', 'Download from beginning to end', () => act(Promise.all([api.sequential(ids), t.f_l_piece_prio === t.seq_dl && api.firstLast(ids)]), 'That did not work')],
    ['clock', 'Limit speed', () => limits(ids)], ['tag', 'Category', () => setTimeout(() => menu(x, y, [...Object.keys(categories).sort().map(c => [t.category === c ? 'done' : 'tag', c, () => act(api.category(ids, c), 'That did not work')]), ['x', 'No category', () => act(api.category(ids, ''), 'That did not work')], ['plus', 'New category', () => prompt('New category', 'Name', '', 'Create', async v => { if (await act(api.newCategory(v), 'That name cannot be used')) act(api.category(ids, v), 'That did not work') })]]))],
    '-', one && ['doc', 'Rename in this list', () => prompt('Rename', 'Name', t.name, 'Rename', v => act(api.rename(t.hash, v), 'It could not be renamed')), 'F2'], ['folder', 'Move files', async () => { const go = v => act(api.move(ids, v), 'Photon could not write to that folder'); const p = await native.ask('pickFolder', { path: t.save_path }); if (p) go(p); else if (!window.chrome?.webview) prompt('Move files', 'New folder', t.save_path, 'Move', go) }],
    one && ['link', 'Copy link', () => attempt(navigator.clipboard.writeText(t.magnet_uri).then(() => toast('Link copied')), 'The link could not be copied')], ['refresh', 'Check files again', () => act(api.recheck(ids), 'That did not work')], ['people', 'Look for more people', () => act(api.reannounce(ids), 'That did not work')], '-', ['trash', 'Remove', () => remove(), 'Del', true]], opener)
}
function remove() {
  const ids = [...sel]; if (!ids.length) return
  const n = ids.length, files = h('input', { type: 'checkbox' }), t = torrents.get(ids[0]), go = h('button', { class: 'btn main', onclick: async () => { d.close(); if (await attempt(api.remove(ids, files.checked), 'It could not be removed')) { ctx.closeDetails(); poll(); toast(files.checked ? 'Removed, files deleted' : 'Removed. The files are still on your PC.') } } }, 'Remove')
  files.addEventListener('change', () => { go.className = 'btn ' + (files.checked ? 'danger' : 'main'); go.textContent = files.checked ? 'Remove and delete files' : 'Remove' })
  const d = modal(n > 1 ? `Remove ${n} downloads?` : 'Remove this download?', h('div', { class: 'mb' }, n === 1 && h('p', { style: { 'overflow-wrap': 'anywhere' } }, t.name), h('label', { class: 'chk' }, files, h('span', {}, 'Also delete the files', h('small', {}, `${size(ids.reduce((a, i) => a + (torrents.get(i)?.completed ?? 0), 0))} on your PC. This can't be undone.`)))), [h('button', { class: 'btn', onclick: () => d.close() }, 'Cancel'), go]); go.focus()
}
function limits(ids) {
  const t = torrents.get(ids[0]), f = v => h('input', { class: 'in', type: 'number', min: '0', step: '0.5', placeholder: 'No limit', value: v > 0 ? String(Math.round(v / 104857.6) / 10) : '' }), a = f(t.dl_limit), b = f(t.up_limit), n = i => Math.round(Math.max(0, Number(i.value) || 0) * 1048576)
  const d = modal('Limit speed', h('div', { class: 'mb' }, h('div', { class: 'two' }, h('label', { class: 'lab' }, 'Download (MB/s)', a), h('label', { class: 'lab' }, 'Upload (MB/s)', b)), h('p', { class: 'hint', style: { margin: '0' } }, 'Leave empty for no limit.')), [h('button', { class: 'btn', onclick: () => d.close() }, 'Cancel'), h('button', { class: 'btn main', onclick: () => { d.close(); act(api.limit(ids, n(a), n(b)), 'The limit could not be set') } }, 'Save')])
}
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return
  const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
  if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); search.focus(); search.select(); return }
  if (e.ctrlKey && /^[no]$/i.test(e.key)) { e.preventDefault(); openAdd(ctx); return }
  if (e.key === 'Escape') { if (e.target === search && search.value) { search.value = query = ''; render() } else ctx.closeDetails(); return }
  if (typing) { if (e.target === search && e.key === 'ArrowDown') { e.preventDefault(); list.focus() } return }
  if (e.ctrlKey && e.key.toLowerCase() === 'a') { e.preventDefault(); visible.forEach(t => sel.add(t.hash)); if (sel.size !== 1) details.show(null); render(); return }
  if (e.target.closest('button') && [' ', 'Enter'].includes(e.key)) return
  if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) && visible.length) {
    e.preventDefault(); const c = visible.findIndex(t => t.hash === anchor2()), i = e.key === 'Home' ? 0 : e.key === 'End' ? visible.length - 1 : Math.max(0, Math.min(visible.length - 1, c + (e.key === 'ArrowDown' ? 1 : -1)))
    cursor = visible[i].hash; pickRow(cursor, { shiftKey: e.shiftKey }); const y = i * ROW; if (y < list.scrollTop) list.scrollTop = y; else if (y + ROW > list.scrollTop + list.clientHeight) list.scrollTop = y + ROW - list.clientHeight; list.setAttribute('aria-activedescendant', 'r' + cursor)
  } else if (sel.size && e.key === ' ') { e.preventDefault(); ctx.toggle([...sel]) } else if (sel.size && e.key === 'Delete') remove(); else if (sel.size === 1 && e.key === 'F2') { const t = torrents.get([...sel][0]); prompt('Rename', 'Name', t.name, 'Rename', v => act(api.rename(t.hash, v), 'It could not be renamed')) }
})
let cursor = null; const anchor2 = () => sel.has(cursor) ? cursor : sel.size ? anchor : null
list.addEventListener('click', e => { if (e.target === list || e.target === rows) ctx.closeDetails() })
addEventListener('paste', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName) || document.querySelector('dialog[open]')) return; const files = [...e.clipboardData.files], links = e.clipboardData.getData('text').split(/\s+/).filter(isLink); if (files.length || links.length) openAdd(ctx, { files, links }) })

// ---------- drag and drop
let over = null, depth = 0
const wants = e => [...e.dataTransfer.types].some(t => t === 'Files' || t === 'text/uri-list' || t === 'text/plain'), drop0 = () => { over?.remove(); over = null; depth = 0 }
addEventListener('dragenter', e => { if (!wants(e)) return; e.preventDefault(); depth++; if (!over) { over = h('div', { class: 'over' }, icon('down', 56), 'Drop to download'); (document.querySelector('dialog[open]') ?? document.body).append(over) } })
addEventListener('dragleave', () => { if (--depth <= 0) drop0() }); addEventListener('dragover', e => { if (wants(e)) e.preventDefault() })
addEventListener('drop', e => { e.preventDefault(); drop0(); const files = [...e.dataTransfer.files], links = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text')).split(/\s+/).filter(isLink); if (files.length || links.length) openAdd(ctx, { files, links: files.length ? [] : links }) })

// ---------- live data
let busy = false, again = false, timer, fails = 0
async function poll() {
  if (busy) { again = true; return } busy = true; clearTimeout(timer)
  try {
    const d = await api.sync(rid); rid = d.rid
    if (d.full_update) { torrents.clear(); categories = {} }
    for (const [id, v] of Object.entries(d.torrents ?? {})) torrents.set(id, { ...torrents.get(id), ...v, hash: id })
    for (const id of d.torrents_removed ?? []) { torrents.delete(id); hist.delete(id) }
    for (const [n, c] of Object.entries(d.categories ?? {})) categories[n] = { ...categories[n], ...c }; for (const n of d.categories_removed ?? []) delete categories[n]
    Object.assign(server, d.server_state)
    const push = (a, v) => { a.push(v || 0); if (a.length > 60) a.shift() }
    push(all[0], server.dl_info_speed); push(all[1], server.up_info_speed)
    for (const t of torrents.values()) { let x = hist.get(t.hash); if (!x) { if (!t.dlspeed && !t.upspeed) continue; hist.set(t.hash, x = [[], []]) } push(x[0], t.dlspeed); push(x[1], t.upspeed) }
    const now = new Set([...torrents.values()].filter(t => t.progress >= 1 && !t.state?.startsWith('checking')).map(t => t.hash))
    let rang = false
    if (finished) for (const id of now) if (!finished.has(id) && torrents.get(id).amount_left === 0 && known.has(id)) { toast(`Finished: ${torrents.get(id).name}`); native.tell('finished', { name: torrents.get(id).name }); rang = true }
    if (rang && soundOn()) chime()
    finished = now; known = new Set(torrents.keys())
    setText(mDown, speed(server.dl_info_speed)); setText(mUp, speed(server.up_info_speed)); setText(disk, server.free_space_on_disk >= 0 ? `${size(server.free_space_on_disk)} free on your disk` : ''); graph(mCanvas, ...all)
    slow.classList.toggle('on', !!server.use_alt_speed_limits); slow.setAttribute('aria-pressed', !!server.use_alt_speed_limits)
    native.tell('status', { down: server.dl_info_speed, up: server.up_info_speed, active: [...torrents.values()].filter(t => describe(t).group === 'down' && !describe(t).idle).length })
    loaded = true; fails = 0; app.classList.remove('offline'); vis(offline, false); render(); details.update()
  } catch (e) { if (e.status === 403) native.tell('login'); if (!e.status && !(e instanceof TypeError)) console.error(e); if (++fails > 1) { rid = 0; app.classList.add('offline'); vis(offline, true) } }
  busy = false; timer = setTimeout(poll, again ? 60 : document.hidden ? 4000 : 1000); again = false
}
let known = new Set()
document.addEventListener('visibilitychange', () => { if (!document.hidden) poll() })
native.listen('add', async m => openAdd(ctx, { links: m.links ?? [], files: (m.files ?? []).map(f => new File([Uint8Array.from(atob(f.data), c => c.charCodeAt(0))], f.name)) }))
poll(); native.tell('ready')
