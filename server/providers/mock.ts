import { setTimeout as sleep } from 'node:timers/promises'
import type { ChatMessage, Provider } from './types.ts'

// Scripted stand-in for a model. Deterministic on purpose: same conversation in, same reply and
// same timing out, so latency numbers are comparable between runs and barge-in is reproducible.

const LONG =
    'Alright, a long one, so you have something to interrupt. ' +
    'Once upon a time there was a node that refused to sync. ' +
    'It sat at the same block height for three days and insisted everything was fine. ' +
    'The operators restarted it, pulled a fresh snapshot, and sacrificed a raspberry pi. ' +
    'Nothing helped. ' +
    'On the fourth day somebody noticed the system clock said nineteen seventy. ' +
    'They fixed the clock, the node caught up in twenty minutes, and nobody wrote a postmortem. ' +
    'The end. You can cut me off any time, by the way, that is the whole point of this.'

// first match wins, so the specific ones go first
const RULES: Array<[RegExp, string]> = [
    [/\b(long|story)\b/i, LONG],
    [/\b(joke|funny)\b/i, 'A validator walks into a bar. The bar forks. Nobody can agree which bar it walked into.'],
    [/\b(time|date|day)\b/i, "I don't have a clock. I don't have anything really, I'm a lookup table with a typing delay."],
    [/\bweather\b/i, 'Probably some weather. There usually is. I would look out of the window if I had one.'],
    [/\b(who are you|your name)\b/i, 'I am a scripted placeholder for a real model. Set LLM_PROVIDER when you get bored of me.'],
    [/\b(thanks|thank you)\b/i, 'You are welcome. That one was free.'],
    [/\b(hi|hello|hey)\b/i, 'Hey. I am the mock provider, so keep your expectations low. Ask me something.'],
]

const FALLBACK = [
    (q: string) => `You said: ${q}. No idea what that means, but I repeated it back with confidence.`,
    (q: string) => `Hm. ${q}. Let me pretend to think about that for a second. Okay, done. No opinion.`,
    () => 'Good question. The honest answer is that I am a mock and I know about ten sentences.',
    (q: string) => `I heard: ${q}. If that is not what you said, blame the speech recognition, not me.`,
]

const norm = (s: string) =>
    s
        .toLowerCase()
        .replace(/[^\p{L}\p{N} ]+/gu, '')
        .replace(/\s+/g, ' ')
        .trim()

function fnv1a(s: string): number {
    let h = 0x811c9dc5
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i)
        h = Math.imul(h, 0x01000193)
    }
    return h >>> 0
}

export function scriptedReply(messages: ChatMessage[]): string {
    const users = messages.filter((m) => m.role === 'user')
    const last = users.at(-1)?.content.trim() ?? ''
    const q = norm(last)
    if (!q) return 'Sorry, I did not catch that.'

    let reply = RULES.find(([re]) => re.test(last))?.[1] ?? FALLBACK[fnv1a(q) % FALLBACK.length](last)
    if (users.slice(0, -1).some((m) => norm(m.content) === q)) reply = 'You asked that already. ' + reply
    return reply
}

export interface MockOptions {
    ttftMs?: number
    tokenMs?: number
}

export function createMockProvider(opts: MockOptions = {}): Provider {
    const ttft = opts.ttftMs ?? 350
    const perToken = opts.tokenMs ?? 45

    return {
        name: 'mock',
        model: 'scripted',
        async *stream(messages, signal) {
            const reply = scriptedReply(messages)
            await sleep(ttft, undefined, { signal })
            // word-ish chunks with their trailing whitespace, the client just concatenates
            for (const chunk of reply.match(/\S+\s*/g) ?? []) {
                yield chunk
                await sleep(perToken, undefined, { signal })
            }
        },
    }
}
