import { WebSocketServer, type WebSocket } from 'ws'
import { providerFromEnv } from './providers/index.ts'
import type { ChatMessage } from './providers/types.ts'

const PORT = Number(process.env.PORT ?? 8787)
const HOST = process.env.HOST ?? '127.0.0.1'
const MAX_HISTORY = 20
const SYSTEM_PROMPT =
    process.env.LLM_SYSTEM_PROMPT ??
    'You are a voice assistant. Your replies are read out loud by a speech synthesizer, so answer in ' +
        'one to three short sentences of plain spoken English. No markdown, no lists, no emoji.'

type ClientMsg =
    | { type: 'user'; id: string; text: string }
    | { type: 'cancel'; id: string; heard?: string }
    | { type: 'reset' }

// history entries remember which turn they belong to, so a late cancel can find its reply
type Entry = ChatMessage & { id?: string }

interface Turn {
    id: string
    ctrl: AbortController
    entry: Entry
    heard?: string
}

const provider = providerFromEnv()
const wss = new WebSocketServer({ host: HOST, port: PORT, path: '/ws' })

function send(ws: WebSocket, msg: object) {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg))
}

// TODO: not sure the marker helps or just makes a real model apologise a lot. try it
const interrupted = (heard: string) => (heard ? `${heard} [interrupted]` : '[interrupted before saying anything]')

wss.on('connection', (ws, req) => {
    const history: Entry[] = []
    let current: Turn | null = null
    console.log('connected', req.socket.remoteAddress)
    send(ws, { type: 'hello', provider: provider.name, model: provider.model })

    async function respond(turn: Turn) {
        const messages: ChatMessage[] = [
            { role: 'system', content: SYSTEM_PROMPT },
            ...history
                .filter((e) => e.content)
                .slice(-MAX_HISTORY)
                .map(({ role, content }) => ({ role, content })),
        ]
        let text = ''
        const t0 = performance.now()
        let ttft: number | undefined
        send(ws, { type: 'start', id: turn.id })
        try {
            for await (const chunk of provider.stream(messages, turn.ctrl.signal)) {
                if (turn.ctrl.signal.aborted) break
                ttft ??= performance.now() - t0
                text += chunk
                send(ws, { type: 'delta', id: turn.id, text: chunk })
            }
        } catch (err) {
            if (!turn.ctrl.signal.aborted) {
                console.error('provider error:', err)
                send(ws, { type: 'error', id: turn.id, message: err instanceof Error ? err.message : String(err) })
            }
        }
        turn.entry.content = turn.heard !== undefined ? interrupted(turn.heard) : text
        send(ws, {
            type: 'done',
            id: turn.id,
            interrupted: turn.ctrl.signal.aborted,
            ttftMs: ttft === undefined ? undefined : Math.round(ttft),
        })
    }

    ws.on('message', (raw) => {
        let msg: ClientMsg
        try {
            msg = JSON.parse(String(raw))
        } catch {
            return send(ws, { type: 'error', message: 'bad json' })
        }

        switch (msg.type) {
            case 'user': {
                current?.ctrl.abort()
                // the assistant entry goes in right away so the order stays right even if the
                // next question shows up before this reply is finished
                const entry: Entry = { role: 'assistant', content: '', id: msg.id }
                history.push({ role: 'user', content: msg.text, id: msg.id }, entry)
                const turn: Turn = { id: msg.id, ctrl: new AbortController(), entry }
                current = turn
                void respond(turn).finally(() => {
                    if (current === turn) current = null
                })
                break
            }
            case 'cancel': {
                if (current?.id === msg.id) {
                    current.heard = msg.heard ?? ''
                    current.ctrl.abort()
                    break
                }
                // generation usually finishes way before the speech does, so the reply is already
                // in history. trim it to what was actually heard
                const entry = history.findLast((e) => e.role === 'assistant' && e.id === msg.id)
                if (entry) entry.content = interrupted(msg.heard ?? '')
                break
            }
            case 'reset':
                current?.ctrl.abort()
                history.length = 0
                break
        }
    })

    ws.on('close', () => {
        current?.ctrl.abort()
        console.log('disconnected')
    })
})

console.log(`ws on ${HOST}:${PORT}/ws, provider ${provider.name} (${provider.model})`)
