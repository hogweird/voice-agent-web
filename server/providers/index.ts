import { createMockProvider } from './mock.ts'
import { createOpenAICompatProvider } from './openai.ts'
import type { Provider } from './types.ts'

const num = (v: string | undefined) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined)

export function providerFromEnv(env: NodeJS.ProcessEnv = process.env): Provider {
    const kind = (env.LLM_PROVIDER ?? 'mock').toLowerCase()
    switch (kind) {
        case 'mock':
            return createMockProvider({ ttftMs: num(env.MOCK_TTFT_MS), tokenMs: num(env.MOCK_TOKEN_MS) })
        case 'openai':
        case 'openai-compat': {
            const baseUrl = env.LLM_BASE_URL
            const model = env.LLM_MODEL
            if (!baseUrl || !model) throw new Error('LLM_PROVIDER=openai needs LLM_BASE_URL and LLM_MODEL')
            return createOpenAICompatProvider({
                baseUrl,
                model,
                apiKey: env.LLM_API_KEY || undefined,
                temperature: num(env.LLM_TEMPERATURE),
                maxTokens: num(env.LLM_MAX_TOKENS),
            })
        }
        default:
            throw new Error(`unknown LLM_PROVIDER "${kind}"`)
    }
}
