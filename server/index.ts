import { WebSocketServer } from 'ws'

const PORT = Number(process.env.PORT ?? 8787)

// placeholder until there's an actual model behind this
const CANNED = [
    'Hello. I am a very small robot and I know exactly four sentences.',
    'That is a great question. I have no idea.',
    'Sure, anything you say. I am not really listening, I just wait for you to stop.',
    'Interesting. Tell me more, I have a lot of time and nothing else to do.',
]

type Turn = { id: string; timer?: ReturnType<typeof setTimeout> }

const wss = new WebSocketServer({ port: PORT })

wss.on('connection', (ws) => {
    let n = 0
    let current: Turn | null = null
    console.log('client connected')

    const stop = () => {
        if (!current) return
        clearTimeout(current.timer)
        current = null
    }

    ws.on('message', (raw) => {
        let msg
        try {
            msg = JSON.parse(String(raw))
        } catch {
            return
        }

        if (msg.type === 'cancel') {
            if (current?.id === msg.id) {
                console.log('cancel', msg.id, 'heard:', msg.heard)
                stop()
                ws.send(JSON.stringify({ type: 'done', id: msg.id, interrupted: true }))
            }
            // TODO keep msg.heard once there's a history to keep it in
            return
        }
        if (msg.type !== 'user') return

        // new question while still answering the old one
        stop()

        const turn: Turn = { id: msg.id }
        current = turn
        const words = CANNED[n++ % CANNED.length].split(' ')
        let i = 0
        ws.send(JSON.stringify({ type: 'start', id: turn.id }))
        const tick = () => {
            if (i >= words.length) {
                ws.send(JSON.stringify({ type: 'done', id: turn.id }))
                if (current === turn) current = null
                return
            }
            ws.send(JSON.stringify({ type: 'delta', id: turn.id, text: (i ? ' ' : '') + words[i++] }))
            turn.timer = setTimeout(tick, 60)
        }
        turn.timer = setTimeout(tick, 300)
    })

    ws.on('close', () => {
        stop()
        console.log('client gone')
    })
})

console.log(`ws listening on :${PORT}`)
