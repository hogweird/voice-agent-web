export interface RecognitionHandlers {
  onInterim(text: string): void
  onFinal(text: string): void
  onError?(err: string): void
}

export interface RecognitionHandle {
  stop(): void
}

export function recognitionSupported(): boolean {
  return !!(window.SpeechRecognition ?? window.webkitSpeechRecognition)
}

export function startRecognition(lang: string, h: RecognitionHandlers): RecognitionHandle {
  const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition
  if (!Ctor) throw new Error('SpeechRecognition not available')

  const rec = new Ctor()
  rec.lang = lang
  rec.continuous = true
  rec.interimResults = true

  rec.onresult = (e) => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i]
      const text = r[0].transcript
      if (r.isFinal) {
        if (text.trim()) h.onFinal(text.trim())
      } else {
        interim += text
      }
    }
    h.onInterim(interim)
  }
  rec.onerror = (e) => {
    // no-speech fires every few seconds of silence, not interesting
    if (e.error === 'no-speech' || e.error === 'aborted') return
    h.onError?.(e.error)
  }
  rec.start()

  return { stop: () => rec.stop() }
}
