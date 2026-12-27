import { h, icon, iconButton, size, kind } from './util.js'
import { api, readTorrent } from './api.js'
import { modal, native, toast, attempt } from './ui.js'
export const isLink = s => /^(magnet:\?|https?:\/\/)\S+$/i.test(s) || /^([a-f0-9]{40}|[a-z2-7]{32})$/i.test(s)
const linkName = s => { try { return new URL(s).searchParams.get('dn') || s } catch { return s } }
let current = null

export async function openAdd(ctx, { files = [], links = [] } = {}) {
  if (current?.dialog.open) { current.take(files, links); return }
  const items = [], list = h('div', { style: { display: 'contents' } })
  const box = h('textarea', { class: 'in', placeholder: 'Paste a magnet link or web address here', spellcheck: 'false', 'aria-label': 'Links' })
  const picker = h('input', { type: 'file', accept: '.torrent', multiple: true, hidden: true, onchange: () => { take(picker.files); picker.value = '' } })
  let prefs = {}; try { prefs = await api.prefs() } catch { /* the folder box simply stays empty */ }
  if (current?.dialog.open) { current.take(files, links); return } // a second drop while this one was loading
  const folder = h('input', { class: 'in', value: localStorage.folder || prefs.save_path || '', spellcheck: 'false' })
  const category = h('select', {}, h('option', { value: '' }, 'None'), Object.keys(ctx.categories).sort().map(c => h('option', { value: c }, c)))
  const start = h('input', { type: 'checkbox', class: 'sw', checked: !prefs.add_stopped_enabled })
  const seq = h('input', { type: 'checkbox', class: 'sw' })
  const go = h('button', { class: 'btn main', onclick: submit }, 'Download')
  const links_ = () => box.value.split(/\s+/).filter(isLink)
  const refresh = () => { const n = items.length + links_().length; go.disabled = !n || items.some(i => i.files && !i.on.size); go.textContent = n > 1 ? `Download ${n} items` : 'Download' }
  box.addEventListener('input', refresh)

  async function take(fl) {
    for (const f of fl) {
      try { const t = await readTorrent(f); if (items.some(i => i.hash === t.hash)) continue; const it = { ...t, file: f, on: new Set(t.files?.map(x => x.id)) }; items.push(it); show(it) } catch { toast(`“${f.name}” isn't a torrent file Photon can read`, true) }
    }
    refresh()
  }
  function show(it) {
    const total = h('small', { class: 'hint', style: { margin: '0' } }), real = it.files?.filter(f => !f.pad) ?? []
    const sum = () => { total.textContent = it.files ? `${size(real.reduce((a, f) => a + (it.on.has(f.id) ? f.size : 0), 0))}` : '' }
    const el = h('div', { class: 'src' }, h('div', {}, icon(real.length > 1 ? 'folder' : kind(it.name) ?? 'doc'), h('span', { class: 'n' }, it.name), total, iconButton('x', 'Leave this out', () => { items.splice(items.indexOf(it), 1); el.remove(); refresh() })),
      real.length > 1 && h('div', { class: 'fs' }, real.map(f => h('label', { class: 'f' }, h('input', { type: 'checkbox', checked: true, onchange: e => { e.target.checked ? it.on.add(f.id) : it.on.delete(f.id); sum(); refresh() } }), h('span', { class: 'n' }, f.name), h('small', {}, size(f.size))))))
    sum(); list.append(el)
  }
  async function submit() {
    go.disabled = true; const urls = links_(), base = stopped => {
      const f = new FormData(); f.set('savepath', folder.value.trim()); f.set('autoTMM', 'false'); f.set('category', category.value); f.set('stopped', stopped); f.set('sequentialDownload', seq.checked); f.set('firstLastPiecePrio', seq.checked); return f
    }
    let ok = 0; const total = items.length + urls.length
    try {
      if (urls.length) { const f = base(!start.checked); f.set('urls', urls.join('\n')); await api.add(f); ok += urls.length }
      for (const it of [...items]) {
        const skip = it.files?.filter(f => !f.pad && !it.on.has(f.id)).map(f => f.id) ?? [], f = base(!start.checked || skip.length > 0)
        f.append('torrents', it.file, it.file.name); await api.add(f)
        if (skip.length) {
          // choose the files while it is still paused, then let it run
          let ready = false; for (let i = 0; i < 40 && !ready; i++) { try { ready = (await api.files(it.hash)).length > 0 } catch { /* not there yet */ } if (!ready) await new Promise(r => setTimeout(r, 150)) }
          if (!ready) throw new Error('files not ready'); await api.filePriority(it.hash, skip, 0); if (start.checked) await api.start([it.hash])
        }
        items.splice(items.indexOf(it), 1); ok++
      }
      if (folder.value.trim() !== (prefs.save_path ?? '')) localStorage.folder = folder.value.trim(); else delete localStorage.folder
      d.close(); toast(total > 1 ? `${total} downloads added` : 'Download added'); ctx.refresh()
    } catch (e) { console.warn(e); toast(e.status === 409 ? 'That one is already in your list' : ok ? `${ok} of ${total} were added. The rest didn't work.` : 'This could not be added. Check the link and the folder.', true); refresh() }
  }
  const d = modal('Add a download', h('div', { class: 'mb' }, box, h('div', { class: 'drop' }, 'or', h('button', { class: 'btn', onclick: () => picker.click() }, icon('doc', 18), 'Choose a torrent file'), picker), list,
    h('div', { class: 'two' }, h('label', { class: 'lab' }, 'Save in', h('div', { class: 'with' }, folder, native.on && iconButton('folder', 'Choose folder', async () => { const p = await native.ask('pickFolder', { path: folder.value }); if (p) folder.value = p }))), h('label', { class: 'lab' }, 'Category', category)),
    h('label', { class: 'chk' }, start, h('span', {}, 'Start right away')), h('label', { class: 'chk' }, seq, h('span', {}, 'Download from beginning to end', h('small', {}, 'Lets you start watching a video before it is finished')))), [h('button', { class: 'btn', onclick: () => d.close() }, 'Cancel'), go])
  const mine = current = { dialog: d, take: (f, l) => { take(f); if (l.length) box.value = [...new Set([...box.value.split(/\s+/).filter(Boolean), ...l])].join('\n'); refresh() } }
  d.addEventListener('close', () => { if (current === mine) current = null }); mine.take(files, links); box.focus()
}
