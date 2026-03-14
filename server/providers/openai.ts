import type { ChatMessage, Provider } from './types.ts'

export interface OpenAICompatOptions {
    baseUrl: string // up to and including /v1
    model: string
    apiKey?: string
    temperature?: number
    maxTokens?: number
}

// Anything that speaks POST /chat/completions with stream: true. vLLM, llama.cpp server, Ollama,
// LM Studio, the hosted ones. Not pointed at anything that costs money yet.
export function createOpenAICompatProvider(opts: OpenAICompatOptions): Provider {
    const url = opts.baseUrl.replace(/\/+$/, '') + '/chat/completions'

    return {
        name: 'openai-compat',
        model: opts.model,
        async *stream(messages: ChatMessage[], signal: AbortSignal) {
            const headers: Record<string, string> = {
                'content-type': 'application/json',
                accept: 'text/event-stream',
            }
            if (opts.apiKey) headers.authorization = `Bearer ${opts.apiKey}`

            const res = await fetch(url, {
                method: 'POST',
                headers,
                signal,
                body: JSON.stringify({
                    model: opts.model,
                    messages,
                    stream: true,
                    temperature: opts.temperature ?? 0.6,
                    // it's getting read out loud, nobody wants to listen to 2000 tokens
                    max_tokens: opts.maxTokens ?? 300,
                }),
            })
            if (!res.ok || !res.body) {
                const body = await res.text().catch(() => '')
                throw new Error(`upstream ${res.status} ${res.statusText}: ${body.slice(0, 300)}`)
            }
            yield* deltas(res.body)
        },
    }
}

// minimal SSE reader for chat.completion.chunk events. skips whatever it doesn't understand:
// comments, keepalives, the role-only first chunk, usage chunks
async function* deltas(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    let buf = ''
    try {
        while (true) {
            const { done, value } = await reader.read()
            if (done) return
            buf += decoder.decode(value, { stream: true })
            let nl: number
            while ((nl = buf.indexOf('\n')) >= 0) {
                const line = buf.slice(0, nl).trim()
                buf = buf.slice(nl + 1)
                if (!line.startsWith('data:')) continue
                const data = line.slice(5).trim()
                if (data === '[DONE]') return
                let text: unknown
                try {
                    text = JSON.parse(data).choices?.[0]?.delta?.content
                } catch {
                    continue
                }
                if (typeof text === 'string' && text) yield text
            }
        }
    } finally {
        // early return / consumer stopped: drop the connection instead of draining it
        reader.cancel().catch(() => {})
    }
}
