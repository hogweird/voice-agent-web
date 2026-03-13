export interface SpeakerEvents {
  onStart?(text: string): void // an utterance actually started playing
  onIdle?(): void // queue drained
}

export interface Speaker {
  enqueue(text: string): void
  stop(): void
  reset(): void
  spoken(): string
  readonly busy: boolean
}

export function createSpeaker(ev: SpeakerEvents = {}): Speaker {
  const synth = window.speechSynthesis
  let pending = 0
  // bumped by stop(). cancel() fires onerror for everything still queued, and those must not
  // decrement the new reply's counter (pending went negative and talking got stuck. fun)
  let gen = 0
  let started: string[] = []
  let voice: SpeechSynthesisVoice | null = null

  const pickVoice = () => {
    const vs = synth.getVoices()
    // the google network voices sound a lot less like 2003
    voice =
      vs.find((v) => v.lang.startsWith('en') && /google/i.test(v.name)) ?? vs.find((v) => v.lang.startsWith('en')) ?? null
  }
  pickVoice()
  // chrome fills getVoices() asynchronously, first call is usually empty
  synth.addEventListener('voiceschanged', pickVoice)

  return {
    enqueue(text) {
      text = text.trim()
      if (!text) return
      const u = new SpeechSynthesisUtterance(text)
      if (voice) u.voice = voice
      u.rate = 1.05
      const g = gen
      u.onstart = () => {
        if (g !== gen) return
        started.push(text)
        ev.onStart?.(text)
      }
      u.onend = u.onerror = () => {
        if (g !== gen) return
        if (--pending === 0) ev.onIdle?.()
      }
      pending++
      synth.speak(u)
    },
    stop() {
      gen++
      pending = 0
      synth.cancel()
      ev.onIdle?.()
    },
    reset() {
      started = []
    },
    // what the user actually got to hear of the current reply. counts sentences that *started*,
    // boundary events would be more precise but the google voices don't fire them
    spoken() {
      return started.join(' ')
    },
    get busy() {
      return pending > 0
    },
  }
}
