import type { VadFrame } from '../audio/vad.ts'

// -80dB .. 0dB -> 0..100%
const pct = (db: number) => Math.max(0, Math.min(100, ((db + 80) / 80) * 100))

export function LevelMeter({ frame }: { frame: VadFrame | null }) {
  if (!frame) return <div className="meter" />

  return (
    <>
      <div className="meter">
        <div className={frame.speaking ? 'meter-bar hot' : 'meter-bar'} style={{ width: `${pct(frame.db)}%` }} />
        <div className="meter-mark floor" style={{ left: `${pct(frame.floor)}%` }} />
        <div className="meter-mark thr" style={{ left: `${pct(frame.threshold)}%` }} />
      </div>
      <code className="meter-text">
        {frame.db.toFixed(1)} dB · floor {frame.floor.toFixed(1)} · thr {frame.threshold.toFixed(1)}
      </code>
    </>
  )
}
