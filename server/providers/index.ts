import { createMockProvider } from './mock.ts'
import type { Provider } from './types.ts'

const num = (v: string | undefined) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined)

export function providerFromEnv(env: NodeJS.ProcessEnv = process.env): Provider {
    const kind = (env.LLM_PROVIDER ?? 'mock').toLowerCase()
    switch (kind) {
        case 'mock':
            return createMockProvider({ ttftMs: num(env.MOCK_TTFT_MS), tokenMs: num(env.MOCK_TOKEN_MS) })
        default:
            throw new Error(`unknown LLM_PROVIDER "${kind}"`)
    }
}
