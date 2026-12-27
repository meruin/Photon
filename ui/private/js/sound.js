// A short, soft two-note chime, made here so there is no sound file to load
let ctx
const wake = () => { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}) }
addEventListener('pointerdown', wake, { once: true }); addEventListener('keydown', wake, { once: true })
export const soundOn = () => localStorage.sound !== 'off'
export function chime() {
  wake(); const out = ctx.createGain(); out.gain.value = 0.16; out.connect(ctx.destination)
  for (const [freq, at] of [[659.25, 0], [987.77, 0.13]]) for (const [mult, vol] of [[1, 1], [2, 0.22]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + 0.02 + at
    o.frequency.value = freq * mult; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.75)
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.8)
  }
  document.documentElement.dataset.chimes = Number(document.documentElement.dataset.chimes ?? 0) + 1
}
