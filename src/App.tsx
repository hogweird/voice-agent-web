import { useEffect, useRef, useState } from 'react'
import { openMic, type Mic } from './audio/mic.ts'
import { startVad, type VadHandle } from './audio/vad.ts'

export default function App() {
  const [on, setOn] = useState(false)
  const [db, setDb] = useState(-100)
  const [speaking, setSpeaking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const mic = useRef<Mic | null>(null)
  const vad = useRef<VadHandle | null>(null)

  useEffect(() => {
    if (!on) return
    let cancelled = false

    openMic()
      .then((m) => {
        if (cancelled) return m.stop()
        mic.current = m
        vad.current = startVad(m.analyser, setSpeaking, setDb)
      })
      .catch((e) => {
        setErr(String(e))
        setOn(false)
      })

    return () => {
      cancelled = true
      vad.current?.stop()
      vad.current = null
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
        <div className={speaking ? 'meter-bar hot' : 'meter-bar'} style={{ width: `${pct}%` }} />
      </div>
      <code>
        {db.toFixed(1)} dB {speaking && '· speech'}
      </code>
    </main>
  )
}
