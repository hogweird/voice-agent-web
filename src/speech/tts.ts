export interface SpeakerEvents {
  onStart?(text: string): void // an utterance actually started playing
  onIdle?(): void // queue drained
}

export interface Speaker {
  enqueue(text: string): void
  stop(): void
  readonly busy: boolean
}

export function createSpeaker(ev: SpeakerEvents = {}): Speaker {
  const synth = window.speechSynthesis
  let pending = 0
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
      u.onstart = () => ev.onStart?.(text)
      u.onend = u.onerror = () => {
        if (--pending === 0) ev.onIdle?.()
      }
      pending++
      synth.speak(u)
    },
    stop() {
      pending = 0
      synth.cancel()
    },
    get busy() {
      return pending > 0
    },
  }
}
