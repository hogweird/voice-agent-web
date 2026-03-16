import { median, type TurnStats } from '../lib/metrics.ts'

const COLS = ['stt', 'ttft', 'llm', 'tts', 'total'] as const

const fmt = (v?: number) => (v == null ? '·' : `${v}`)

export function Metrics({ turns }: { turns: TurnStats[] }) {
  if (!turns.length) return null
  const recent = turns.slice(-8)

  return (
    <table className="metrics">
      <thead>
        <tr>
          <th>ms</th>
          {COLS.map((c) => (
            <th key={c}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {recent.map((t, i) => (
          <tr key={t.id} className={t.interrupted ? 'cut' : undefined}>
            <td>#{turns.length - recent.length + i + 1}</td>
            {COLS.map((c) => (
              <td key={c}>{fmt(t[c])}</td>
            ))}
          </tr>
        ))}
        <tr className="median">
          <td>p50</td>
          {COLS.map((c) => (
            <td key={c}>{fmt(median(turns.map((t) => t[c])))}</td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}
