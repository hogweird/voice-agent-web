import { rmsDb } from './mic.ts'

const THRESHOLD_DB = -45

export interface VadHandle {
  stop(): void
}

// v0: anything louder than THRESHOLD_DB is speech. good enough to see if this goes anywhere
export function startVad(
  analyser: AnalyserNode,
  onChange: (speaking: boolean) => void,
  onLevel?: (db: number) => void,
): VadHandle {
  const buf = new Float32Array(analyser.fftSize)
  let speaking = false
  let raf = 0

  const loop = () => {
    analyser.getFloatTimeDomainData(buf)
    const db = rmsDb(buf)
    const now = db > THRESHOLD_DB
    if (now !== speaking) {
      speaking = now
      console.log('vad', speaking, db.toFixed(1))
      onChange(speaking)
    }
    onLevel?.(db)
    raf = requestAnimationFrame(loop)
  }
  loop()

  return { stop: () => cancelAnimationFrame(raf) }
}
