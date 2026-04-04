import { rmsDb } from './mic.ts'

export interface VadOptions {
  marginDb: number // how far above the noise floor counts as speech
  minDb: number // never call anything quieter than this speech, however quiet the room is
  attackMs: number // continuous energy needed before it's speech. kills clicks and keyboard
  releaseMs: number // hangover: words have gaps, stay "speaking" this long after energy drops
  calibrateMs: number // learn the floor for a bit before reporting anything
  frameMs: number
}

export const defaultVadOptions: VadOptions = {
  marginDb: 12,
  minDb: -60,
  attackMs: 90,
  releaseMs: 500,
  calibrateMs: 600,
  frameMs: 20,
}

export interface VadEvent {
  type: 'start' | 'end'
  at: number // performance.now() of the actual edge, attack/hangover already subtracted
}

export interface VadFrame {
  db: number
  floor: number
  threshold: number
  speaking: boolean
}

export interface VadHandle {
  stop(): void
  // extra dB on top of the threshold, e.g. while our own TTS is coming out of the speakers
  setBoost(db: number): void
}

export function startVad(
  analyser: AnalyserNode,
  onEvent: (e: VadEvent) => void,
  onFrame?: (f: VadFrame) => void,
  opts: Partial<VadOptions> = {},
): VadHandle {
  const o = { ...defaultVadOptions, ...opts }
  const buf = new Float32Array(analyser.fftSize)
  const t0 = performance.now()
  let last = t0
  let floor = 0
  let calibFrames = 0
  let speaking = false
  let above = 0 // ms of continuous energy over the threshold
  let below = 0 // ms under it
  let boost = 0

  // this used to run on requestAnimationFrame, which simply stops in a background tab -> the VAD
  // went deaf the moment you switched tabs. timers keep going (throttled, but a tab holding the mic
  // seems to be spared the worst of it).
  // TODO: AudioWorklet is the proper fix, no main thread involved at all
  const tick = () => {
    const now = performance.now()
    // clamp: after a throttled stretch one frame shouldn't count as a whole second of speech
    const dt = Math.min(now - last, 100)
    last = now

    analyser.getFloatTimeDomainData(buf)
    const db = rmsDb(buf)

    if (now - t0 < o.calibrateMs) {
      // plain mean of the first bit. assumes nobody talks in the first half second, which, fine
      floor += (db - floor) / ++calibFrames
      return
    }

    // zero-crossing rate was supposed to tell my fan apart from voices. it can't
    // const zcr = zeroCrossings(buf) / buf.length
    // const voiced = zcr < 0.25

    const threshold = Math.max(o.minDb, floor + o.marginDb) + boost
    if (db > threshold) {
      above += dt
      below = 0
    } else {
      below += dt
      above = 0
    }

    if (!speaking && above >= o.attackMs) {
      speaking = true
      onEvent({ type: 'start', at: now - above })
    } else if (speaking && below >= o.releaseMs) {
      speaking = false
      onEvent({ type: 'end', at: now - below })
    }

    // floor drops fast and rises slowly, and only learns from non-speech frames, otherwise a long
    // monologue gradually becomes the new "silence". the tiny leak while speaking is so a fan
    // switching on mid-sentence doesn't mean "speaking" forever
    if (db < floor) floor += (db - floor) * 0.3
    else if (!speaking && !boost) floor += (db - floor) * 0.01
    else floor += (db - floor) * 0.0005

    onFrame?.({ db, floor, threshold, speaking })
  }
  const timer = setInterval(tick, o.frameMs)

  return {
    stop: () => clearInterval(timer),
    setBoost(db) {
      boost = db
    },
  }
}
