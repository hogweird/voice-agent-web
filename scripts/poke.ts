// talk to the server without a browser:
//   node scripts/poke.ts [--cancel-after ms] "first thing" ["second thing" ...]
import { WebSocket } from 'ws'

const args = process.argv.slice(2)
let cancelAfter = 0
if (args[0] === '--cancel-after') {
    cancelAfter = Number(args[1])
    args.splice(0, 2)
}
const texts = args.length ? args : ['hello']
const url = process.env.WS_URL ?? `ws://127.0.0.1:${process.env.PORT ?? 8787}/ws`

const ws = new WebSocket(url)
const t0 = performance.now()
const ms = () => `${Math.round(performance.now() - t0)}ms`.padStart(7)

let i = 0
let started = false

function next() {
    if (i >= texts.length) return ws.close()
    const id = `poke-${i}`
    const text = texts[i++]
    console.log(`${ms()} > ${text}`)
    ws.send(JSON.stringify({ type: 'user', id, text }))
    if (cancelAfter) setTimeout(() => ws.send(JSON.stringify({ type: 'cancel', id, heard: '' })), cancelAfter)
}

ws.on('open', next)
ws.on('message', (raw) => {
    const m = JSON.parse(String(raw))
    switch (m.type) {
        case 'hello':
            console.log(`${ms()} connected: ${m.provider} / ${m.model}`)
            break
        case 'start':
            started = false
            break
        case 'delta':
            if (!started) process.stdout.write(`${ms()} < `)
            started = true
            process.stdout.write(m.text)
            break
        case 'done':
            process.stdout.write(`\n${ms()} done${m.interrupted ? ' (interrupted)' : ''}\n`)
            next()
            break
        case 'error':
            console.error(`${ms()} error: ${m.message}`)
            next()
            break
    }
})
ws.on('error', (err) => {
    console.error(err.message)
    process.exitCode = 1
})
