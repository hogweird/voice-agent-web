import { useEffect, useRef, useState } from 'react'
import { openMic, rmsDb, type Mic } from './audio/mic.ts'

export default function App() {
  const [on, setOn] = useState(false)
  const [db, setDb] = useState(-100)
  const [err, setErr] = useState<string | null>(null)
  const mic = useRef<Mic | null>(null)

  useEffect(() => {
    if (!on) return
    let raf = 0
    let cancelled = false

    openMic()
      .then((m) => {
        if (cancelled) return m.stop()
        mic.current = m
        const buf = new Float32Array(m.analyser.fftSize)
        const loop = () => {
          m.analyser.getFloatTimeDomainData(buf)
          setDb(rmsDb(buf))
          raf = requestAnimationFrame(loop)
        }
        loop()
      })
      .catch((e) => {
        setErr(String(e))
        setOn(false)
      })

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      mic.current?.stop()
      mic.current = null
    }
  }, [on])

  // -80dB .. 0dB -> 0..100%
  const pct = Math.max(0, Math.min(100, ((db + 80) / 80) * 100))

  return (
    <main>
      <h1>voice agent</h1>
      <button onClick={() => setOn(!on)}>{on ? 'stop' : 'start'}</button>
      {err && <p className="err">{err}</p>}
      <div className="meter">
        <div className="meter-bar" style={{ width: `${pct}%` }} />
      </div>
      <code>{db.toFixed(1)} dB</code>
    </main>
  )
}
