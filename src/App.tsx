import { useState } from 'react'

export default function App() {
  const [on, setOn] = useState(false)

  return (
    <main>
      <h1>voice agent</h1>
      <button onClick={() => setOn(!on)}>{on ? 'stop' : 'start'}</button>
    </main>
  )
}
