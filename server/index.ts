import { WebSocketServer } from 'ws'

const PORT = Number(process.env.PORT ?? 8787)

// placeholder until there's an actual model behind this
const CANNED = [
    'Hello. I am a very small robot and I know exactly four sentences.',
    'That is a great question. I have no idea.',
    'Sure, anything you say. I am not really listening, I just wait for you to stop.',
    'Interesting. Tell me more, I have a lot of time and nothing else to do.',
]

const wss = new WebSocketServer({ port: PORT })

wss.on('connection', (ws) => {
    let n = 0
    console.log('client connected')

    ws.on('message', (raw) => {
        let msg
        try {
            msg = JSON.parse(String(raw))
        } catch {
            return
        }
        if (msg.type !== 'user') return

        const id = msg.id
        const words = CANNED[n++ % CANNED.length].split(' ')
        let i = 0
        ws.send(JSON.stringify({ type: 'start', id }))
        const tick = () => {
            if (i >= words.length) {
                ws.send(JSON.stringify({ type: 'done', id }))
                return
            }
            ws.send(JSON.stringify({ type: 'delta', id, text: (i ? ' ' : '') + words[i++] }))
            setTimeout(tick, 60)
        }
        setTimeout(tick, 300)
    })

    ws.on('close', () => console.log('client gone'))
})

console.log(`ws listening on :${PORT}`)
