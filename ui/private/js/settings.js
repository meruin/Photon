import { h, icon, iconButton } from './util.js'
import { api } from './api.js'
import { chime, soundOn } from './sound.js'
import { pageIn, glide, spot } from './motion.js'
import { modal, native, toast, attempt } from './ui.js'
const ACCENTS = [['', 'Blue', '#3fa2ff'], ['#9b7bff', 'Violet', '#9b7bff'], ['#ff7ab2', 'Pink', '#ff7ab2'], ['#ff9f45', 'Orange', '#ff9f45'], ['#43d1a0', 'Green', '#43d1a0']]
export function applyLook() {
  const r = document.documentElement, t = localStorage.theme ?? 'dark'
  r.dataset.theme = t === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t
  const a = localStorage.accent; if (a) { r.style.setProperty('--accent', a); r.style.setProperty('--on-accent', '#0b0b12') } else { r.style.removeProperty('--accent'); r.style.removeProperty('--on-accent') }
  native.tell('theme', { dark: r.dataset.theme === 'dark' })
}
matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyLook)

export async function openSettings(ctx, page = 'downloads') {
  let p; try { p = await api.prefs() } catch { toast('The settings could not be loaded', true); return }
  let nics = []; try { nics = await api.interfaces() } catch { /* the choice is left out */ }
  const appOpts = await native.ask('getApp'), setApp = patch => { Object.assign(appOpts, patch); native.ask('setApp', patch) }
  const save = async patch => { const old = { ...p }; Object.assign(p, patch); if (!await attempt(api.setPrefs(patch), 'That setting could not be saved')) p = old; draw() }
  const opt = (title, note, control, wide) => h(control?.type === 'checkbox' ? 'label' : 'div', { class: 'opt' }, h('div', {}, h('b', {}, title), note && h('small', {}, note)), wide ? h('div', { class: 'wide' }, wide) : control)
  const sw = (key, title, note, on = v => v, off) => opt(title, note, h('input', { type: 'checkbox', class: 'sw', 'aria-label': title, checked: on(p[key]), onchange: e => save({ [key]: off ? (e.target.checked ? off[0] : off[1]) : e.target.checked }) }))
  const num = (title, note, unit, value, set, step = 1) => { const i = h('input', { class: 'in', type: 'number', min: '0', step: String(step), 'aria-label': title, value: value > 0 ? String(value) : '', placeholder: 'No limit', onchange: () => set(Math.max(0, Number(i.value) || 0)) }); return opt(title, note, h('div', { class: 'num' }, i, h('span', {}, unit))) }
  const mb = key => Math.round(p[key] / 104857.6) / 10, lim = (key, title, note) => num(title, note, 'MB/s', mb(key), v => save({ [key]: Math.round(v * 1048576) }), 0.5)
  const pick = (title, note, value, options, set) => opt(title, note, h('select', { 'aria-label': title, onchange: e => set(e.target.value) }, options.map(([v, n]) => h('option', { value: String(v), selected: String(v) === String(value) }, n))))
  const folder = (key, title, note) => { const i = h('input', { class: 'in', value: p[key], 'aria-label': title, spellcheck: 'false', onchange: () => i.value.trim() && save({ [key]: i.value.trim() }) }); return opt(title, note, null, [i, native.on && iconButton('folder', 'Choose folder', async () => { const f = await native.ask('pickFolder', { path: i.value }); if (f) save({ [key]: f }) })]) }
  const time = (hk, mk) => h('input', { class: 'in', type: 'time', style: { width: '112px' }, value: `${String(p[hk]).padStart(2, '0')}:${String(p[mk]).padStart(2, '0')}`, onchange: e => { const [a, b] = e.target.value.split(':').map(Number); if (a >= 0) save({ [hk]: a, [mk]: b }) } })
  const appSw = (key, title, note) => opt(title, note, h('input', { type: 'checkbox', class: 'sw', 'aria-label': title, checked: appOpts[key], onchange: e => setApp({ [key]: e.target.checked }) }))
  const PAGES = {
    downloads: ['Downloads', 'down', () => [folder('save_path', 'Save downloads in'), sw('temp_path_enabled', 'Keep unfinished downloads somewhere else', 'They move to your download folder when they are done'), p.temp_path_enabled && folder('temp_path', 'Folder for unfinished downloads'),
      sw('incomplete_files_ext', 'Mark unfinished files', 'Adds .!qB to the name, so you can tell which files are not complete yet'), sw('queueing_enabled', 'Download a few at a time', 'The others wait for their turn'), p.queueing_enabled && num('Downloads at the same time', null, '', p.max_active_downloads, v => save({ max_active_downloads: v || -1 })),
      opt('Play a sound when a download finishes', null, h('input', { type: 'checkbox', class: 'sw', 'aria-label': 'Play a sound when a download finishes', checked: soundOn(), onchange: e => { localStorage.sound = e.target.checked ? 'on' : 'off'; if (e.target.checked) chime() } }))]],
    speed: ['Speed', 'clock', () => [lim('dl_limit', 'Fastest download'), lim('up_limit', 'Fastest upload', 'If browsing feels slow while downloading, set this to about 80% of what your internet can do'), lim('alt_dl_limit', 'Slow mode: download', 'Slow mode is the leaf button at the top'), lim('alt_up_limit', 'Slow mode: upload'),
      sw('scheduler_enabled', 'Use slow mode at set times'), p.scheduler_enabled && opt('Slow mode from', null, h('div', { class: 'num' }, time('schedule_from_hour', 'schedule_from_min'), 'to', time('schedule_to_hour', 'schedule_to_min'))), p.scheduler_enabled && pick('On these days', null, p.scheduler_days, [[0, 'Every day'], [1, 'Weekdays'], [2, 'Weekend']], v => save({ scheduler_days: Number(v) }))]],
    sharing: ['Sharing', 'up', () => [sw('max_ratio_enabled', 'Stop after sharing enough', 'Sharing keeps downloads alive for others. 1 means you gave back as much as you took.', v => v, null), p.max_ratio_enabled && num('Stop when shared', null, '×', p.max_ratio, v => save({ max_ratio: v }), 0.1),
      sw('max_seeding_time_enabled', 'Stop after some time'), p.max_seeding_time_enabled && num('Stop after', null, 'min', p.max_seeding_time, v => save({ max_seeding_time: v })), pick('Then', null, p.max_ratio_act, [[0, 'Stop sharing'], [1, 'Remove from the list, keep the files']], v => save({ max_ratio_act: Number(v) }))]],
    privacy: ['Privacy', 'shield', () => [nics.length > 0 && pick('Only use this connection', 'Choose your VPN here and downloads stop if it disconnects', p.current_network_interface ?? '', [['', 'Any connection'], ...nics.filter(n => n.value).map(n => [n.value, n.name])], v => save({ current_network_interface: v, current_interface_name: nics.find(n => n.value === v)?.name ?? '' })),
      pick('Encryption', 'Hides what kind of traffic this is from your internet provider', p.encryption, [[0, 'When possible'], [1, 'Always'], [2, 'Never']], v => save({ encryption: Number(v) })), sw('anonymous_mode', 'Anonymous mode', 'Hides which app you use from others. It does not hide your IP address; only a VPN does that.'),
      sw('dht', 'Find people without a tracker', 'Uses DHT. Magnet links often need this.'), sw('pex', 'Let people introduce others', 'Uses peer exchange'), sw('lsd', 'Look on your own network'), num('Port', 'The door other people connect through', '', p.listen_port, v => v > 0 && v < 65536 && save({ listen_port: v })), sw('upnp', 'Open the port on the router by itself', 'Uses UPnP')]],
    ...(appOpts && { app: ['Window', 'box', () => [appSw('tray', 'Keep downloading when the window is closed', 'Photon stays next to the clock. Turn this off to quit when you close the window.'), appSw('startup', 'Start with Windows', 'Starts quietly next to the clock')]] }),
    look: ['Appearance', 'look', () => [pick('Theme', null, localStorage.theme ?? 'dark', [['dark', 'Dark'], ['light', 'Light'], ['system', 'Same as Windows']], v => { localStorage.theme = v; applyLook() }), opt('Colour', null, h('div', { class: 'sw-row' }, ACCENTS.map(([v, n, c]) => h('button', { class: 'dot', style: { '--c': c }, title: n, 'aria-label': n, 'aria-pressed': String((localStorage.accent ?? '') === v), onclick: () => { if (v) localStorage.accent = v; else delete localStorage.accent; applyLook(); draw() } }))))]],
    about: ['About', 'leaf', () => [opt('Photon' + (appOpts ? ' ' + appOpts.version.replace(/\.0$/, '') : ''), 'A new interface for qBittorrent. The downloading itself is done by the original qBittorrent engine.'), opt('Credits', 'qBittorrent is made by the qBittorrent project (qbittorrent.org) and is free software under the GNU GPL. Photon is not made or supported by them.')]]
  }
  const nav = h('nav'), pg = h('div', { class: 'pg' }); let last
  function draw() {
    const y = last === page ? pg.scrollTop : 0, label = document.activeElement?.getAttribute?.('aria-label'); last = page
    nav.replaceChildren(...Object.entries(PAGES).map(([id, [n, ic]]) => h('button', { class: 'nav' + (id === page ? ' on' : ''), 'aria-current': id === page ? 'page' : null, onclick: () => { if (id === page) return; const from = spot(nav.querySelector('.on')); page = id; draw(); const now = nav.querySelector('.on'); now.focus({ focusVisible: false }); glide(nav, from, now); pageIn(pg) } }, icon(ic), h('span', {}, n))))
    pg.replaceChildren(...PAGES[page][2]().filter(Boolean)); pg.scrollTop = y
    if (label) [...pg.querySelectorAll('[aria-label]')].find(e => e.getAttribute('aria-label') === label)?.focus({ preventScroll: true })
  }
  modal('Settings', h('div', { class: 'cols' }, nav, pg), null, 'set'); draw(); nav.querySelector('.on').focus()
}
