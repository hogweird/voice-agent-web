export type ServerMsg =
  | { type: 'hello'; provider: string; model: string }
  | { type: 'start'; id: string }
  | { type: 'delta'; id: string; text: string }
  | { type: 'done'; id: string; interrupted?: boolean; ttftMs?: number }
  | { type: 'error'; id?: string; message: string }

export type ClientMsg =
  | { type: 'user'; id: string; text: string }
  | { type: 'cancel'; id: string; heard: string }
  | { type: 'reset' }

export type ConnState = 'connecting' | 'open' | 'closed'

export interface AgentSocket {
  send(msg: ClientMsg): void
  close(): void
}

function wsUrl(path: string) {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${proto}//${location.host}${path}`
}

export function connect(onMessage: (m: ServerMsg) => void, onState: (s: ConnState) => void): AgentSocket {
  let ws: WebSocket | null = null
  let closed = false
  let retry = 0
  const queue: string[] = []

  const open = () => {
    onState('connecting')
    const sock = new WebSocket(wsUrl('/ws'))
    ws = sock
    sock.onopen = () => {
      retry = 0
      onState('open')
      for (const m of queue.splice(0)) sock.send(m)
    }
    sock.onmessage = (e) => {
      console.debug('ws <-', e.data)
      try {
        onMessage(JSON.parse(e.data))
      } catch (err) {
        console.warn('bad message', err)
      }
    }
    sock.onclose = () => {
      onState('closed')
      if (!closed) setTimeout(open, Math.min(5000, 500 * 2 ** retry++))
    }
  }
  open()

  return {
    send(msg) {
      const s = JSON.stringify(msg)
      if (ws?.readyState === WebSocket.OPEN) ws.send(s)
      else queue.push(s)
    },
    close() {
      closed = true
      ws?.close()
    },
  }
}
