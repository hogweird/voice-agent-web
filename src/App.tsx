import { useEffect, useRef, useState } from 'react'
import { openMic, type Mic } from './audio/mic.ts'
import { startVad, type VadHandle } from './audio/vad.ts'
import { recognitionSupported, startRecognition, type RecognitionHandle } from './speech/recognition.ts'
import { Log, type Msg } from './components/Log.tsx'

let nextId = 0
const uid = () => `${Date.now().toString(36)}-${nextId++}`

export default function App() {
  const [on, setOn] = useState(false)
  const [db, setDb] = useState(-100)
  const [speaking, setSpeaking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [interim, setInterim] = useState('')
  const [messages, setMessages] = useState<Msg[]>([])
  const mic = useRef<Mic | null>(null)
  const vad = useRef<VadHandle | null>(null)
  const rec = useRef<RecognitionHandle | null>(null)

  useEffect(() => {
    if (!on) return
    let cancelled = false

    openMic()
      .then((m) => {
        if (cancelled) return m.stop()
        mic.current = m
        vad.current = startVad(m.analyser, setSpeaking, setDb)
        if (recognitionSupported()) {
          rec.current = startRecognition('en-US', {
            onInterim: setInterim,
            onFinal: (t) => {
              setInterim('')
              setMessages((ms) => [...ms, { id: uid(), role: 'user', text: t }])
            },
            onError: setErr,
          })
        } else {
          setErr('no SpeechRecognition in this browser (try chrome)')
        }
      })
      .catch((e) => {
        setErr(String(e))
        setOn(false)
      })

    return () => {
      cancelled = true
      vad.current?.stop()
      vad.current = null
      rec.current?.stop()
      rec.current = null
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
      <Log messages={messages} interim={interim} />
    </main>
  )
}
