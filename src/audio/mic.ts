export interface Mic {
  stream: MediaStream
  ctx: AudioContext
  analyser: AnalyserNode
  stop(): void
}

export async function openMic(): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      // AGC keeps pumping the gain up during silence, which makes the "silence" level wander.
      // bad news for anything energy based
      autoGainControl: false,
    },
  })
  const ctx = new AudioContext()
  const src = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024 // ~21ms window at 48k
  src.connect(analyser)

  return {
    stream,
    ctx,
    analyser,
    stop() {
      stream.getTracks().forEach((t) => t.stop())
      void ctx.close()
    },
  }
}

export function rmsDb(buf: Float32Array): number {
  let sum = 0
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
  return 20 * Math.log10(Math.sqrt(sum / buf.length) + 1e-10)
}
