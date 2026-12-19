// Procedural ambient sound for Realism Mode (fluorescent hum, flicker
// crackle, piece clack) built with the Web Audio API — no audio files to
// source or license, and a volume bus kept entirely separate from the
// music player's.
export function createAmbientAudio() {
  let ctx = null
  let masterGain = null
  let humGain = null
  let oscillators = null
  let started = false
  let targetVolume = 0.5
  let droneGain = null
  let droneOscillators = null

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return null
      try {
        ctx = new AudioCtx()
      } catch {
        // Some mobile browsers limit active contexts. Keep the room playable.
        return null
      }
      masterGain = ctx.createGain()
      masterGain.gain.value = 0
      masterGain.connect(ctx.destination)
    }
    return ctx
  }

  function applyVolume() {
    if (!ctx || !masterGain) return
    masterGain.gain.setTargetAtTime(targetVolume * 0.5, ctx.currentTime, 0.05)
  }

  function start() {
    if (!ensureContext()) return
    if (ctx.state === 'suspended') ctx.resume()
    if (started) return
    started = true

    humGain = ctx.createGain()
    humGain.gain.value = 0.15
    humGain.connect(masterGain)

    const osc1 = ctx.createOscillator()
    osc1.type = 'sawtooth'
    osc1.frequency.value = 120
    const osc2 = ctx.createOscillator()
    osc2.type = 'sine'
    osc2.frequency.value = 60
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 700
    osc1.connect(filter)
    osc2.connect(filter)
    filter.connect(humGain)
    osc1.start()
    osc2.start()
    oscillators = [osc1, osc2]

    applyVolume()
  }

  function stop() {
    if (!ctx) return
    oscillators?.forEach((o) => {
      try {
        o.stop()
      } catch {
        /* already stopped */
      }
    })
    oscillators = null
    started = false
    stopDrone()
    ctx.close()
    ctx = null
    masterGain = null
    humGain = null
  }

  // A very low, barely-there drone — the bot's "Scares" toggle. Separate
  // from the fluorescent hum above so it can be switched independently.
  function startDrone() {
    if (!ensureContext()) return
    if (ctx.state === 'suspended') ctx.resume()
    if (droneOscillators) return
    droneGain = ctx.createGain()
    droneGain.gain.value = 0
    droneGain.gain.linearRampToValueAtTime(0.1, ctx.currentTime + 2)
    droneGain.connect(masterGain)

    const osc1 = ctx.createOscillator()
    osc1.type = 'sine'
    osc1.frequency.value = 38
    const osc2 = ctx.createOscillator()
    osc2.type = 'sine'
    osc2.frequency.value = 41
    osc1.connect(droneGain)
    osc2.connect(droneGain)
    osc1.start()
    osc2.start()
    droneOscillators = [osc1, osc2]
  }

  function stopDrone() {
    if (!droneOscillators) return
    const g = droneGain
    const now = ctx.currentTime
    g.gain.cancelScheduledValues(now)
    g.gain.setValueAtTime(g.gain.value, now)
    g.gain.linearRampToValueAtTime(0, now + 0.4)
    const toStop = droneOscillators
    setTimeout(() => {
      toStop.forEach((o) => {
        try {
          o.stop()
        } catch {
          /* already stopped */
        }
      })
    }, 450)
    droneOscillators = null
    droneGain = null
  }

  function setVolume(v) {
    targetVolume = Math.max(0, Math.min(100, v)) / 100
    applyVolume()
  }

  function flicker() {
    if (!ctx || !humGain) return
    const now = ctx.currentTime
    const g = humGain
    g.gain.cancelScheduledValues(now)
    g.gain.setValueAtTime(g.gain.value, now)
    g.gain.linearRampToValueAtTime(0.02, now + 0.03)
    g.gain.linearRampToValueAtTime(0.15, now + 0.08)
    g.gain.linearRampToValueAtTime(0.03, now + 0.12)
    g.gain.linearRampToValueAtTime(0.15, now + 0.22)
  }

  // `kind`: 'smooth' (lights on, flicker off), 'startup' (lights on, flicker
  // on — a buzz under the visual flicker), or 'off'.
  function switchToggle(kind) {
    if (!ensureContext()) return
    const now = ctx.currentTime
    // A short percussive click, every time.
    const bufferSize = Math.floor(ctx.sampleRate * 0.02)
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.1))
    }
    const click = ctx.createBufferSource()
    click.buffer = buffer
    const clickFilter = ctx.createBiquadFilter()
    clickFilter.type = 'highpass'
    clickFilter.frequency.value = 1500
    const clickGain = ctx.createGain()
    clickGain.gain.value = 0.5
    click.connect(clickFilter)
    clickFilter.connect(clickGain)
    clickGain.connect(masterGain)
    click.start(now)

    if (kind === 'startup') {
      const buzz = ctx.createOscillator()
      buzz.type = 'sawtooth'
      buzz.frequency.value = 180
      const buzzGain = ctx.createGain()
      buzzGain.gain.setValueAtTime(0, now)
      buzzGain.gain.linearRampToValueAtTime(0.18, now + 0.03)
      buzzGain.gain.linearRampToValueAtTime(0.02, now + 0.12)
      buzzGain.gain.linearRampToValueAtTime(0.14, now + 0.2)
      buzzGain.gain.linearRampToValueAtTime(0, now + 0.55)
      buzz.connect(buzzGain)
      buzzGain.connect(masterGain)
      buzz.start(now)
      buzz.stop(now + 0.6)
    }
  }

  function clack() {
    if (!ensureContext()) return
    const now = ctx.currentTime
    const bufferSize = Math.floor(ctx.sampleRate * 0.08)
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.15))
    }
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 900
    filter.Q.value = 1.2
    const gain = ctx.createGain()
    gain.gain.value = 0.6
    src.connect(filter)
    filter.connect(gain)
    gain.connect(masterGain)
    src.start(now)
  }

  return { start, stop, setVolume, flicker, clack, switchToggle, startDrone, stopDrone }
}
