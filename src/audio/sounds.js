// Tiny synthesized sound effects (no audio files). Audio starts after the first tap/click.
let ctx = null
let muted = false
try { muted = localStorage.getItem('creations-muted') === '1' } catch { /* storage unavailable */ }

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

if (typeof window !== 'undefined') {
  const unlock = () => audio()
  window.addEventListener('pointerdown', unlock, { once: true })
  window.addEventListener('keydown', unlock, { once: true })
}

export const isMuted = () => muted
export function setMuted(m) {
  muted = m
  try { localStorage.setItem('creations-muted', m ? '1' : '0') } catch { /* storage unavailable */ }
}
const ready = () => !muted && ctx && ctx.state === 'running'

export function playFart() {
  const ac = audio()
  if (muted || !ac) return
  const t = ac.currentTime
  const dur = 0.75 + Math.random() * 0.35
  const out = ac.createGain()
  out.gain.setValueAtTime(0.0001, t)
  out.gain.exponentialRampToValueAtTime(0.9, t + 0.03)
  out.gain.setValueAtTime(0.9, t + dur * 0.6)
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 420
  lp.Q.value = 6
  lp.connect(out).connect(ac.destination)

  // buzzy low tone with a wobbling pitch...
  const osc = ac.createOscillator()
  osc.type = 'sawtooth'
  const f0 = 85 + Math.random() * 30
  osc.frequency.setValueAtTime(f0, t)
  osc.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + dur)
  const flutter = ac.createOscillator()
  flutter.frequency.value = 22 + Math.random() * 10
  const flutterGain = ac.createGain()
  flutterGain.gain.value = 18
  flutter.connect(flutterGain).connect(osc.frequency)
  // ...chopped by a fast tremolo for the "brrrt"
  const trem = ac.createGain()
  const tremOsc = ac.createOscillator()
  tremOsc.type = 'square'
  tremOsc.frequency.value = 30 + Math.random() * 12
  const tremDepth = ac.createGain()
  tremDepth.gain.value = 0.45
  trem.gain.value = 0.55
  tremOsc.connect(tremDepth).connect(trem.gain)
  osc.connect(trem).connect(lp)

  // breathy noise
  const noise = ac.createBufferSource()
  const buf = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.35
  noise.buffer = buf
  noise.connect(lp)

  for (const n of [osc, flutter, tremOsc, noise]) { n.start(t); n.stop(t + dur + 0.05) }
}

// A short whistled tune: [semitones from A4, beats]
const TUNE = [[10, 1], [7, 1], [10, 1], [15, 2], [12, 1], [10, 1], [7, 2], [5, 1], [7, 1], [10, 2]]

export function playWhistle(bpm = 150) {
  const ac = audio()
  if (!ready()) return
  const beat = 60 / bpm
  let t = ac.currentTime + 0.05
  const osc = ac.createOscillator()
  osc.type = 'sine'
  const vib = ac.createOscillator()
  vib.frequency.value = 5.5
  const vibDepth = ac.createGain()
  vibDepth.gain.value = 9
  vib.connect(vibDepth).connect(osc.frequency)
  const g = ac.createGain()
  g.gain.setValueAtTime(0.0001, t)
  osc.connect(g).connect(ac.destination)
  for (const [semi, beats] of TUNE) {
    const f = 440 * Math.pow(2, (semi + 12) / 12)
    const len = beats * beat
    osc.frequency.setTargetAtTime(f, t, 0.02)
    g.gain.setTargetAtTime(0.16, t, 0.02)
    g.gain.setTargetAtTime(0.0001, t + len * 0.85, 0.03)
    t += len
  }
  osc.start(); vib.start()
  osc.stop(t + 0.2); vib.stop(t + 0.2)
}
