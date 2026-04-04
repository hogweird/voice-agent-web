import { useEffect, useRef, useState } from 'react'
import { openMic, type Mic } from './audio/mic.ts'
import { startVad, type VadFrame, type VadHandle } from './audio/vad.ts'
import { recognitionSupported, startRecognition, type RecognitionHandle } from './speech/recognition.ts'
import { Transcript, type Msg } from './components/Transcript.tsx'
import { Metrics } from './components/Metrics.tsx'
import { LevelMeter } from './components/LevelMeter.tsx'
import { turnStats, type TurnStats, type TurnTiming } from './lib/metrics.ts'
import { connect, type AgentSocket, type ConnState, type ServerMsg } from './lib/socket.ts'
import { createSentenceSplitter, type SentenceSplitter } from './lib/sentences.ts'
import { createSpeaker, type Speaker } from './speech/tts.ts'

// while the bot talks, the user has to be this much louder than the room to count. with laptop
// speakers + echo cancellation ~10dB keeps it from barging in on itself and you can still
// interrupt by actually talking. headphones: set to 0
const BARGE_IN_BOOST_DB = 10

let nextId = 0
const uid = () => `${Date.now().toString(36)}-${nextId++}`

export default function App() {
  const [on, setOn] = useState(false)
  const [frame, setFrame] = useState<VadFrame | null>(null)
  const [speaking, setSpeaking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [interim, setInterim] = useState('')
  const [messages, setMessages] = useState<Msg[]>([])
  const [conn, setConn] = useState<ConnState>('connecting')
  const [talking, setTalking] = useState(false)
  const [model, setModel] = useState('')
  const [turns, setTurns] = useState<TurnStats[]>([])
  const [draft, setDraft] = useState('')
  const mic = useRef<Mic | null>(null)
  const vad = useRef<VadHandle | null>(null)
  const rec = useRef<RecognitionHandle | null>(null)
  const sock = useRef<AgentSocket | null>(null)
  const speaker = useRef<Speaker | null>(null)
  const splitter = useRef<SentenceSplitter | null>(null)
  // the reply currently being streamed and/or spoken. null = nothing to interrupt
  const reply = useRef<{ id: string; streaming: boolean } | null>(null)
  const timings = useRef(new Map<string, TurnTiming>())
  const lastSpeechEnd = useRef(0)

  const mark = (id: string, patch: Partial<TurnTiming>) => {
    const t = timings.current.get(id)
    if (!t) return
    Object.assign(t, patch)
    const s = turnStats(t)
    setTurns((ts) => (ts.some((x) => x.id === id) ? ts.map((x) => (x.id === id ? s : x)) : [...ts, s]))
  }

  useEffect(() => {
    speaker.current = createSpeaker({
      onStart: () => {
        setTalking(true)
        vad.current?.setBoost(BARGE_IN_BOOST_DB)
        const id = reply.current?.id
        if (id && timings.current.get(id)?.firstAudio == null) mark(id, { firstAudio: performance.now() })
      },
      onIdle: () => {
        setTalking(false)
        vad.current?.setBoost(0)
        if (reply.current && !reply.current.streaming) reply.current = null
      },
    })
    const speak = (sentences: string[]) => sentences.forEach((s) => speaker.current?.enqueue(s))

    const onMessage = (m: ServerMsg) => {
      switch (m.type) {
        case 'hello':
          setModel(`${m.provider} / ${m.model}`)
          break
        case 'start':
          reply.current = { id: m.id, streaming: true }
          splitter.current = createSentenceSplitter()
          speaker.current?.reset()
          setMessages((ms) => [...ms, { id: 'a-' + m.id, role: 'assistant', text: '' }])
          break
        case 'delta':
          // stale deltas after a barge-in, server hasn't noticed yet
          if (reply.current?.id !== m.id) break
          if (timings.current.get(m.id)?.firstToken == null) mark(m.id, { firstToken: performance.now() })
          setMessages((ms) => ms.map((x) => (x.id === 'a-' + m.id ? { ...x, text: x.text + m.text } : x)))
          if (splitter.current) speak(splitter.current.push(m.text))
          break
        case 'done':
          if (m.ttftMs != null) mark(m.id, { serverTtft: m.ttftMs })
          if (reply.current?.id !== m.id) break
          if (splitter.current) speak(splitter.current.flush())
          splitter.current = null
          reply.current.streaming = false
          if (!speaker.current?.busy) reply.current = null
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

  const bargeIn = () => {
    const r = reply.current
    if (!r) return
    reply.current = null
    splitter.current = null
    const heard = speaker.current?.spoken() ?? ''
    speaker.current?.stop()
    console.log('[barge-in]', r.id, JSON.stringify(heard))
    mark(r.id, { interrupted: true })
    sock.current?.send({ type: 'cancel', id: r.id, heard })
    setMessages((ms) => ms.map((x) => (x.id === 'a-' + r.id ? { ...x, interrupted: true } : x)))
  }

  const say = (text: string, typed = false) => {
    bargeIn()
    const id = uid()
    const now = performance.now()
    // only trust the VAD timestamp if it's recent, otherwise it belongs to something else
    const speechEnd = !typed && now - lastSpeechEnd.current < 5000 ? lastSpeechEnd.current : undefined
    timings.current.set(id, { id, speechEnd, finalText: now })
    setMessages((ms) => [...ms, { id, role: 'user', text }])
    sock.current?.send({ type: 'user', id, text })
    mark(id, { sent: performance.now() })
  }

  useEffect(() => {
    if (!on) return
    let cancelled = false

    openMic()
      .then((m) => {
        if (cancelled) return m.stop()
        mic.current = m
        vad.current = startVad(
          m.analyser,
          (e) => {
            setSpeaking(e.type === 'start')
            if (e.type === 'start') bargeIn()
            else lastSpeechEnd.current = e.at
          },
          setFrame,
        )
        if (recognitionSupported()) {
          rec.current = startRecognition('en-US', {
            onInterim: setInterim,
            // FIXME: without headphones recognition happily transcribes the bot itself and sends it
            // back as a question. the VAD boost doesn't help here, chrome does its own capture
            onFinal: (t) => {
              setInterim('')
              say(t)
            },
            onError: setErr,
          })
        } else {
          setErr('no SpeechRecognition in this browser. VAD + barge-in still work, type below')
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
      setFrame(null)
    }
  }, [on])

  return (
    <main>
      <h1>
        voice agent <small className={`conn ${conn}`}>{conn}</small> <small className="model">{model}</small>
      </h1>
      <button onClick={() => setOn(!on)}>{on ? 'stop' : 'start'}</button>
      {err && <p className="err">{err}</p>}
      <LevelMeter frame={frame} />
      <div className="flags">
        {speaking && <span>you</span>}
        {talking && <span>bot</span>}
      </div>
      <Metrics turns={turns} />
      <Transcript messages={messages} interim={interim} />
      <form
        className="typebox"
        onSubmit={(e) => {
          e.preventDefault()
          if (!draft.trim()) return
          say(draft.trim(), true)
          setDraft('')
        }}
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="or type here" />
        <button type="submit">send</button>
        <button
          type="button"
          onClick={() => {
            bargeIn()
            setMessages([])
            setTurns([])
            sock.current?.send({ type: 'reset' })
          }}
        >
          clear
        </button>
      </form>
    </main>
  )
}
