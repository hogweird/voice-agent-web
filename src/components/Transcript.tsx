import { useEffect, useRef } from 'react'

export interface Msg {
  id: string
  role: 'user' | 'assistant'
  text: string
  interrupted?: boolean
}

export function Transcript({ messages, interim }: { messages: Msg[]; interim: string }) {
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages, interim])

  return (
    <div className="transcript">
      {messages.map((m) => (
        <div key={m.id} className={`msg ${m.role}`}>
          <span className="who">{m.role === 'user' ? 'you' : 'bot'}</span>
          <span className="text">
            {m.text}
            {m.interrupted && <em className="cut"> [cut off]</em>}
          </span>
        </div>
      ))}
      {interim && (
        <div className="msg user interim">
          <span className="who">you</span>
          <span className="text">{interim}</span>
        </div>
      )}
      <div ref={end} />
    </div>
  )
}
