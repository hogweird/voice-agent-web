export type Role = 'system' | 'user' | 'assistant'

export interface ChatMessage {
    role: Role
    content: string
}

export interface Provider {
    readonly name: string
    readonly model: string
    // yields text chunks as they arrive. must stop promptly once signal aborts (throwing is fine)
    stream(messages: ChatMessage[], signal: AbortSignal): AsyncIterable<string>
}
