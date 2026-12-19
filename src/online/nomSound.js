// "Nom nom nom" made with Web Audio, no sound files: each nom is a short
// voiced "mm" (a low buzz through a mouth-like filter that closes) plus a
// little crunch of noise for the bite.

let ctx = null

function audioContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function nom(ac, at, pitch, volume = 1) {
  const out = ac.createGain()
  out.gain.setValueAtTime(0, at)
  out.gain.linearRampToValueAtTime(0.35 * volume, at + 0.02)
  out.gain.exponentialRampToValueAtTime(0.001, at + 0.17)
  out.connect(ac.destination)

  // Voiced "nom": pitch falls a little, the filter closes like a mouth
  const osc = ac.createOscillator()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(pitch, at)
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.75, at + 0.16)
  const mouth = ac.createBiquadFilter()
  mouth.type = 'lowpass'
  mouth.Q.value = 6
  mouth.frequency.setValueAtTime(1100, at)
  mouth.frequency.exponentialRampToValueAtTime(320, at + 0.15)
  osc.connect(mouth).connect(out)
  osc.start(at)
  osc.stop(at + 0.18)

  // Crunch: a brief burst of filtered noise at the start of the bite
  const len = Math.floor(ac.sampleRate * 0.06)
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len)
  const noise = ac.createBufferSource()
  noise.buffer = buf
  const crunch = ac.createBiquadFilter()
  crunch.type = 'bandpass'
  crunch.frequency.value = 2400
  crunch.Q.value = 0.8
  const crunchGain = ac.createGain()
  crunchGain.gain.value = 0.25 * volume
  noise.connect(crunch).connect(crunchGain).connect(ac.destination)
  noise.start(at)
}

// Three quick noms, `delay` seconds from now
export function playNomNomNom(delay = 0) {
  const ac = audioContext()
  if (!ac) return
  const t = ac.currentTime + delay
  const base = 150 + Math.random() * 30
  nom(ac, t, base)
  nom(ac, t + 0.2, base * 1.06)
  nom(ac, t + 0.4, base * 0.95)
}

function breath(ac, at, length, peak, from, to) {
  const len = Math.floor(ac.sampleRate * length)
  const buf = ac.createBuffer(1, len, ac.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1
  const noise = ac.createBufferSource()
  noise.buffer = buf
  const filter = ac.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 0.7
  filter.frequency.setValueAtTime(from, at)
  filter.frequency.exponentialRampToValueAtTime(to, at + length)
  const gain = ac.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(peak, at + length * 0.25)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  noise.connect(filter).connect(gain).connect(ac.destination)
  noise.start(at)
}

// A vape hit: a thin inhale hiss, then a long soft "hhhaaah" exhale
export function playVapeHit(exhaleDelay) {
  const ac = audioContext()
  if (!ac) return
  const t = ac.currentTime
  breath(ac, t + 0.25, 0.9, 0.05, 3200, 4200)
  breath(ac, t + exhaleDelay, 1.9, 0.16, 1400, 500)
}

// Use the same timed sounds for the player and their distance-attenuated peer.
export function playEquipment(item, ms, volume = 1) {
  if (!volume) return
  const ac = audioContext()
  if (!ac) return
  function ring(at, hz, peak, decay) {
    const tone = ac.createOscillator()
    const amp = ac.createGain()
    tone.frequency.value = hz
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(peak * volume, at + .003)
    amp.gain.exponentialRampToValueAtTime(.0001, at + decay)
    tone.connect(amp).connect(ac.destination)
    tone.start(at)
    tone.stop(at + decay)
  }
  if (item === 'weights') {
    for (const peak of [.25, .75]) {
      const t = ac.currentTime + peak * ms / 1000
      breath(ac, t - .37, .45, .085 * volume, 340, 960)
      ring(t, 105, .15, .22)
      for (const hz of [570, 957, 1635, 2541]) {
        ring(t, hz, .038, .37)
        ring(t + .043, hz * 1.024, .018, .21)
      }
    }
  } else if (item === 'hot-chicken') {
    for (const bite of [.27, .76]) {
      const t = ac.currentTime + bite * ms / 1000
      // A brittle crust breaks in several quick snaps before each chew.
      for (let i = 0; i < 5; i++) {
        breath(ac, t + i * .023, .085, .28 * volume, 4700 - i * 500, 750)
      }
      nom(ac, t + .07, 132, .54 * volume)
      nom(ac, t + .23, 108, .36 * volume)
    }
  } else if (item === 'sneakers') {
    for (const foot of [.22, .54]) {
      const t = ac.currentTime + foot * ms / 1000
      breath(ac, t - .15, .28, .21 * volume, 470, 1950)
      breath(ac, t + .04, .21, .15 * volume, 2600, 640)
      ring(t + .27, 102, .16, .17)
      breath(ac, t + .27, .13, .44 * volume, 580, 110)
    }
  } else if (item === 'cologne') {
    for (const press of [.30, .54]) {
      const t = ac.currentTime + press * ms / 1000
      ring(t, 2350, .037, .042)
      breath(ac, t, .29, .29 * volume, 7200, 3100)
      breath(ac, t + .025, .35, .075 * volume, 2600, 1400)
      ring(t + .21, 1420, .022, .055)
    }
  } else if (item === 'spray') {
    for (const press of [.30, .54]) {
      const t = ac.currentTime + press * ms / 1000
      ring(t, 1230, .065, .04)
      breath(ac, t, .44, .21 * volume, 7600, 3300)
      breath(ac, t + .02, .31, .12 * volume, 2400, 5200)
      ring(t + .19, 820, .04, .05)
    }
  }
}

export function playMadScare(volume, heartbeat = false) {
  const ac = audioContext()
  if (!ac || ac.state !== 'running' || !volume) return
  const t = ac.currentTime
  const out = ac.createGain()
  out.gain.value = 0.32 * volume
  out.connect(ac.destination)
  const stop = () => out.gain.setTargetAtTime(0, ac.currentTime, 0.01)

  if (heartbeat) {
    for (const delay of [0, .19, .86, 1.05]) {
      const at = t + delay
      const beat = ac.createOscillator()
      beat.frequency.setValueAtTime(110, at)
      beat.frequency.exponentialRampToValueAtTime(39, at + .16)
      const pulse = ac.createGain()
      pulse.gain.setValueAtTime(0, at)
      pulse.gain.linearRampToValueAtTime(.65, at + .016)
      pulse.gain.exponentialRampToValueAtTime(.001, at + .22)
      beat.connect(pulse).connect(out)
      beat.start(at)
      beat.stop(at + .23)
    }
    return stop
  }

  // A short bass impact under the first part of the snarl.
  const thud = ac.createOscillator()
  thud.frequency.setValueAtTime(185, t)
  thud.frequency.exponentialRampToValueAtTime(46, t + 0.11)
  const impact = ac.createGain()
  impact.gain.setValueAtTime(0, t)
  impact.gain.linearRampToValueAtTime(1, t + 0.005)
  impact.gain.exponentialRampToValueAtTime(0.001, t + 0.28)
  thud.connect(impact).connect(out)
  thud.start(t)
  thud.stop(t + 0.29)

  // Two rough voices beat against each other as the mouth opens and closes.
  const pitch = 85 + Math.random() * 30
  const mouth = ac.createBiquadFilter()
  mouth.type = 'bandpass'
  mouth.frequency.setValueAtTime(650, t)
  mouth.frequency.exponentialRampToValueAtTime(1600, t + 0.13)
  mouth.frequency.exponentialRampToValueAtTime(380, t + 0.67)
  const snarl = ac.createGain()
  snarl.gain.setValueAtTime(0, t)
  snarl.gain.linearRampToValueAtTime(0.85, t + 0.035)
  snarl.gain.linearRampToValueAtTime(0.55, t + 0.29)
  snarl.gain.exponentialRampToValueAtTime(0.001, t + 0.75)
  mouth.connect(snarl).connect(out)
  for (const base of [pitch, pitch * 1.17]) {
    const voice = ac.createOscillator()
    voice.type = 'sawtooth'
    voice.frequency.setValueAtTime(base, t)
    voice.frequency.exponentialRampToValueAtTime(base * 1.8, t + 0.1)
    voice.frequency.exponentialRampToValueAtTime(base * 0.55, t + 0.6)
    voice.connect(mouth)
    voice.start(t)
    voice.stop(t + 0.76)
  }
  return stop
}
