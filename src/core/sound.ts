import { getState } from './store'
let ac: AudioContext | null = null
function tone(f: number, t0: number, d: number, type: OscillatorType = 'square', v = 0.05, to = f) {
  const o = ac!.createOscillator(), g = ac!.createGain(), t = ac!.currentTime + t0
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + d)
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
  o.connect(g).connect(ac!.destination); o.start(t); o.stop(t + d)
}
function noise(d: number, v = 0.12) {
  const n = ac!.sampleRate * d, b = ac!.createBuffer(1, n, ac!.sampleRate), x = b.getChannelData(0)
  let h = 0
  for (let i = 0; i < n; i++) { if (i % 9 === 0) h = Math.random() * 2 - 1; x[i] = h * (1 - i / n) ** 2 }
  const s = ac!.createBufferSource(), g = ac!.createGain(); s.buffer = b; g.gain.value = v; s.connect(g).connect(ac!.destination); s.start()
}
export function sfx(k: 'move' | 'take' | 'good' | 'bad' | 'win' | 'tap') {
  if (!getState().settings.sound) return
  try {
    ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume()
    if (k === 'move') tone(220, 0, 0.07, 'square', 0.035, 160)
    if (k === 'tap') tone(520, 0, 0.03, 'square', 0.015)
    if (k === 'take') { noise(0.32); tone(160, 0, 0.25, 'sawtooth', 0.05, 45) }
    if (k === 'good') [523, 784].forEach((f, i) => tone(f, i * 0.07, 0.12))
    if (k === 'bad') tone(196, 0, 0.22, 'square', 0.04, 110)
    if (k === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.18))
  } catch { /* sound is a bonus */ }
}
