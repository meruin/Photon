import { h, icon, iconButton } from './util.js'
// The desktop window offers folders and opening files. In a plain browser these are simply hidden.
const wv = window.chrome?.webview
let seq = 0; const waiting = new Map(), listeners = {}
wv?.addEventListener('message', e => { const m = e.data; if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m.result); waiting.delete(m.id) } else listeners[m.type]?.(m) })
export const native = {
  on: !!wv || new URLSearchParams(location.search).has('demo'),
  tell: (type, data = {}) => wv?.postMessage({ type, ...data }),
  ask: (type, data = {}) => wv ? new Promise(r => { waiting.set(++seq, r); wv.postMessage({ type, id: seq, ...data }) }) : Promise.resolve(null),
  listen: (type, fn) => { listeners[type] = fn }
}

const toasts = h('div', { class: 'toasts', role: 'status', popover: 'manual' }); document.body.append(toasts)
export function toast(text, bad) {
  const t = h('div', { class: 'toast' + (bad ? ' bad' : '') }, text); toasts.append(t)
  if (toasts.matches(':popover-open')) toasts.hidePopover(); toasts.showPopover() // stays above open dialogs
  setTimeout(() => { t.remove(); if (!toasts.childElementCount && toasts.matches(':popover-open')) toasts.hidePopover() }, bad ? 7000 : 3500)
}
/** Runs an action and tells the person in plain words when it did not work. */
export async function attempt(promise, failed) {
  try { await promise; return true } catch (e) { console.warn(e); toast(failed, true); return false }
}

export function modal(title, body, foot, cls = '') {
  const back = document.activeElement
  const d = h('dialog', { class: cls, 'aria-label': title }, h('div', { class: 'mh' }, h('h2', {}, title), iconButton('x', 'Close', () => d.close())), body, foot && h('div', { class: 'mf' }, foot))
  let downOutside = false
  d.addEventListener('pointerdown', e => { downOutside = e.target === d })
  d.addEventListener('click', e => { if (e.target === d && downOutside) d.close() })
  d.addEventListener('close', () => { d.remove(); back?.focus?.({ preventScroll: true }) })
  document.body.append(d); d.showModal(); return d
}
export function prompt(title, label, value, button, done) {
  const input = h('input', { class: 'in', value, spellcheck: 'false' })
  const go = () => { const v = input.value.trim(); if (v) { d.close(); done(v) } }
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go() })
  const d = modal(title, h('div', { class: 'mb' }, h('label', { class: 'lab' }, label, input)), [h('button', { class: 'btn', onclick: () => d.close() }, 'Cancel'), h('button', { class: 'btn main', onclick: go }, button)])
  input.focus(); input.select()
}

let open = null
export function closeMenu() { open?.(); open = null }
/** items: [icon, label, action, key?, bad?] | '-' | 'text' */
export function menu(x, y, items, opener) {
  closeMenu(); const back = document.activeElement
  const el = h('div', { class: 'menu', role: 'menu' }, items.filter(Boolean).map(i => i === '-' ? h('hr') : typeof i === 'string' ? h('p', {}, i)
    : h('button', { role: 'menuitem', class: i[4] ? 'bad' : '', onclick: () => { closeMenu(); i[2]() } }, icon(i[0], 18), h('span', {}, i[1]), i[3] && h('span', { class: 'k' }, i[3]))))
  document.body.append(el); opener?.setAttribute('aria-expanded', 'true')
  const r = { width: el.offsetWidth, height: el.offsetHeight }
  el.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px'; el.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px'
  const out = e => { if (!el.contains(e.target)) { closeMenu(); if (opener?.contains(e.target)) { e.stopPropagation(); e.preventDefault() } } }
  const key = e => {
    const b = [...el.querySelectorAll('button')], i = b.indexOf(document.activeElement)
    if (e.key === 'Escape') { closeMenu(); back?.focus?.() } else if (e.key === 'ArrowDown') b[(i + 1) % b.length].focus(); else if (e.key === 'ArrowUp') b[(i - 1 + b.length) % b.length].focus(); else if (e.key === 'Tab') closeMenu(); else if (e.key !== 'Enter' && e.key !== ' ') return; else { e.stopPropagation(); return }
    e.preventDefault(); e.stopPropagation()
  }
  document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true); addEventListener('blur', closeMenu)
  open = () => { el.remove(); opener?.removeAttribute('aria-expanded'); document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', key, true); removeEventListener('blur', closeMenu) }
  el.querySelector('button')?.focus({ preventScroll: true })
}

export function graph(canvas, down, up) {
  const w = canvas.clientWidth, ht = canvas.clientHeight, r = devicePixelRatio; if (!w) return
  if (canvas.width !== Math.round(w * r)) { canvas.width = Math.round(w * r); canvas.height = Math.round(ht * r) }
  const c = canvas.getContext('2d'), css = getComputedStyle(document.documentElement), max = Math.max(64 * 1024, ...down, ...up) * 1.12
  c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, ht)
  for (const [data, col] of [[up, '--good'], [down, '--accent']]) {
    if (data.length < 2) continue
    const color = css.getPropertyValue(col).trim(), pt = i => [w - (data.length - 1 - i) * w / 59, ht - 1.5 - data[i] / max * (ht - 3)]
    c.beginPath(); data.forEach((_, i) => c.lineTo(...pt(i))); c.strokeStyle = color; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke()
    c.lineTo(w, ht); c.lineTo(pt(0)[0], ht); c.closePath(); const g = c.createLinearGradient(0, 0, 0, ht); g.addColorStop(0, color + '55'); g.addColorStop(1, color + '00'); c.fillStyle = g; c.fill()
  }
}
