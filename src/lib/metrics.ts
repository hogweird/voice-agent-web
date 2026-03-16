// timestamps for one user turn, all performance.now()
export interface TurnTiming {
  id: string
  speechEnd?: number // VAD says the user stopped talking
  finalText?: number // recognition delivered the final transcript
  sent?: number // request went out on the socket
  firstToken?: number
  firstAudio?: number // first utterance actually started playing
  serverTtft?: number // what the server measured, provider only
  interrupted?: boolean
}

export interface TurnStats {
  id: string
  stt?: number
  ttft?: number
  llm?: number
  tts?: number
  total?: number
  interrupted?: boolean
}

const diff = (a?: number, b?: number) => (a != null && b != null ? Math.round(b - a) : undefined)

export function turnStats(t: TurnTiming): TurnStats {
  return {
    id: t.id,
    // can go negative: chrome sometimes finalizes before the VAD gives up, i.e. the VAD is the slow one
    stt: diff(t.speechEnd, t.finalText),
    ttft: diff(t.sent, t.firstToken),
    llm: t.serverTtft,
    tts: diff(t.firstToken, t.firstAudio),
    // the one that matters: you stop talking -> it starts talking
    total: diff(t.speechEnd ?? t.sent, t.firstAudio),
    interrupted: t.interrupted,
  }
}

export function median(xs: (number | undefined)[]): number | undefined {
  const v = xs.filter((x): x is number => x != null).sort((a, b) => a - b)
  if (!v.length) return undefined
  const mid = v.length >> 1
  return v.length % 2 ? v[mid] : Math.round((v[mid - 1] + v[mid]) / 2)
}
