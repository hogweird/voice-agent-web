import { useEffect, useRef, useState } from 'react'
import { openMic, type Mic } from './audio/mic.ts'
import { startVad, type VadHandle } from './audio/vad.ts'
import { recognitionSupported, startRecognition, type RecognitionHandle } from './speech/recognition.ts'
import { Log, type Msg } from './components/Log.tsx'
import { connect, type AgentSocket, type ConnState, type ServerMsg } from './lib/socket.ts'
import { createSentenceSplitter, type SentenceSplitter } from './lib/sentences.ts'
import { createSpeaker, type Speaker } from './speech/tts.ts'

let nextId = 0
const uid = () => `${Date.now().toString(36)}-${nextId++}`

export default function App() {
  const [on, setOn] = useState(false)
  const [db, setDb] = useState(-100)
  const [speaking, setSpeaking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [interim, setInterim] = useState('')
  const [messages, setMessages] = useState<Msg[]>([])
  const [conn, setConn] = useState<ConnState>('connecting')
  const [talking, setTalking] = useState(false)
  const mic = useRef<Mic | null>(null)
  const vad = useRef<VadHandle | null>(null)
  const rec = useRef<RecognitionHandle | null>(null)
  const sock = useRef<AgentSocket | null>(null)
  const speaker = useRef<Speaker | null>(null)
  const splitter = useRef<SentenceSplitter | null>(null)

  useEffect(() => {
    speaker.current = createSpeaker({
      onStart: () => setTalking(true),
      onIdle: () => setTalking(false),
    })
    const speak = (sentences: string[]) => sentences.forEach((s) => speaker.current?.enqueue(s))

    const onMessage = (m: ServerMsg) => {
      switch (m.type) {
        case 'start':
          splitter.current = createSentenceSplitter()
          setMessages((ms) => [...ms, { id: 'a-' + m.id, role: 'assistant', text: '' }])
          break
        case 'delta':
          setMessages((ms) => ms.map((x) => (x.id === 'a-' + m.id ? { ...x, text: x.text + m.text } : x)))
          if (splitter.current) speak(splitter.current.push(m.text))
          break
        case 'done':
          if (splitter.current) speak(splitter.current.flush())
          splitter.current = null
          break
        case 'error':
          setErr(m.message)
          break
      }
    }
    sock.current = connect(onMessage, setConn)
    return () => {
      sock.current?.close()
      speaker.current?.stop()
    }
  }, [])

  const say = (text: string) => {
    const id = uid()
    setMessages((ms) => [...ms, { id, role: 'user', text }])
    sock.current?.send({ type: 'user', id, text })
  }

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
              say(t)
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
      <h1>
        voice agent <small className={`conn ${conn}`}>{conn}</small>
      </h1>
      <button onClick={() => setOn(!on)}>{on ? 'stop' : 'start'}</button>
      {err && <p className="err">{err}</p>}
      <div className="meter">
        <div className={speaking ? 'meter-bar hot' : 'meter-bar'} style={{ width: `${pct}%` }} />
      </div>
      <code>
        {db.toFixed(1)} dB {speaking && '· speech'} {talking && '· talking'}
      </code>
      <Log messages={messages} interim={interim} />
    </main>
  )
}
