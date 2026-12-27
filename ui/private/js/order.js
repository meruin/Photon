// Remembers the order of side bar buttons and lets them be dragged up and down
const read = key => { try { return JSON.parse(localStorage[key]) } catch { return [] } }
export function ordered(ids, key) {
  const saved = read(key), at = id => { const i = saved.indexOf(id); return i < 0 ? 1e6 : i }
  return ids.map((id, i) => [id, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map(x => x[0])
}
/** shown: the visible ids in their new order. Hidden ones keep their place. */
export function keep(allIds, shown, key) {
  const queue = [...shown]; localStorage[key] = JSON.stringify(ordered(allIds, key).map(id => shown.includes(id) ? queue.shift() : id))
}
export let dragging = false
export function draggable(el, group, done) {
  el.addEventListener('pointerdown', e => {
    if (e.button) return
    const y0 = e.clientY, side = el.closest('.side'), scroll0 = side.scrollTop; let items, from, to, step
    const move = ev => {
      if (!dragging) {
        if (Math.abs(ev.clientY - y0) < 6) return
        items = group(); from = to = items.indexOf(el); if (items.length < 2) return
        step = items[1].offsetTop - items[0].offsetTop; dragging = true; el.classList.add('drag'); side.classList.add('sorting')
      }
      const dy = Math.max(-from * step, Math.min((items.length - 1 - from) * step, ev.clientY - y0 + side.scrollTop - scroll0)); to = from + Math.round(dy / step)
      el.style.transform = `translateY(${dy}px)`
      items.forEach((it, i) => { if (it !== el) it.style.transform = i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : '' })
    }
    const end = ev => {
      for (const n of ['pointermove', 'pointerup', 'pointercancel']) removeEventListener(n, n === 'pointermove' ? move : end); removeEventListener('keydown', esc, true)
      if (!dragging) return
      dragging = false; side.classList.remove('sorting'); el.classList.remove('drag'); items.forEach(i => { i.style.transform = '' })
      const stop = c => { c.stopPropagation(); c.preventDefault() }; el.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => el.removeEventListener('click', stop, true), 0)
      if (ev.type === 'pointerup' && to !== from) { items.splice(to, 0, items.splice(from, 1)[0]); done(items) }
    }
    const esc = k => { if (k.key === 'Escape' && dragging) { k.stopPropagation(); end(k) } }
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end); addEventListener('keydown', esc, true)
  })
  el.addEventListener('keydown', e => {
    if (!e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault(); e.stopPropagation(); const items = group(), i = items.indexOf(el), j = i + (e.key === 'ArrowUp' ? -1 : 1)
    if (items[j]) { [items[i], items[j]] = [items[j], items[i]]; done(items) }
  })
}
