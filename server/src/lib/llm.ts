/**
 * LLM adapter — isolated provider integration.
 *
 * Reads OPENAI_API_KEY / OPENAI_BASE_URL / OPENAI_MODEL from env.
 * If no key is configured, runs in deterministic fallback mode.
 * The LLM never touches the database and never confirms bookings.
 */

export type LLMMessage = { role: 'system' | 'user' | 'assistant'; content: string }

export interface LLMAdapter {
  available(): boolean
  chat(messages: LLMMessage[]): Promise<string>
}

export class OpenAILikeAdapter implements LLMAdapter {
  private readonly baseUrl: string
  private readonly model: string
  private readonly apiKey?: string

  constructor() {
    this.apiKey = process.env.OPENAI_API_KEY
    this.baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '')
    this.model = process.env.OPENAI_MODEL || 'gpt-4o-mini'
  }

  available(): boolean {
    return Boolean(this.apiKey)
  }

  async chat(messages: LLMMessage[]): Promise<string> {
    if (!this.apiKey) throw new Error('No LLM API key configured')

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: 0.4,
        max_tokens: 400,
      }),
    })

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(`LLM request failed (${res.status}): ${text}`)
    }

    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    return data.choices?.[0]?.message?.content || ''
  }
}

export class FallbackAdapter implements LLMAdapter {
  available(): boolean {
    return true
  }

  async chat(_messages: LLMMessage[]): Promise<string> {
    // Deterministic fallback: delegate to conversation state machine.
    throw new Error('Fallback adapter cannot generate free text; use conversation engine')
  }
}

export const llm = new OpenAILikeAdapter()

export function llmAvailable(): boolean {
  return llm.available()
}
