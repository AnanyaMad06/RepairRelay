/**
 * Speech adapter — isolates browser Web Speech API usage.
 *
 * Provides recognition (speech-to-text) and synthesis (text-to-speech) behind
 * a small, swappable interface. Falls back gracefully when the browser does not
 * support Web Speech; text input always remains the primary path.
 */

export type SpeechResult = {
  transcript: string
  final: boolean
  confidence?: number
}

export interface SpeechRecognitionAdapter {
  supported: boolean
  listening: boolean
  start(): void
  stop(): void
  abort(): void
  onResult: ((r: SpeechResult) => void) | null
  onEnd: (() => void) | null
  onError: ((err: string) => void) | null
}

export interface SpeechSynthesisAdapter {
  supported: boolean
  speaking: boolean
  speak(text: string): void
  cancel(): void
}

/** Browser Web Speech implementation. */
export class WebSpeechRecognition implements SpeechRecognitionAdapter {
  supported: boolean
  listening = false
  private rec: any = null
  onResult: ((r: SpeechResult) => void) | null = null
  onEnd: (() => void) | null = null
  onError: ((err: string) => void) | null = null

  constructor() {
    const SR =
      (typeof window !== 'undefined' &&
        ((window as any).webkitSpeechRecognition || (window as any).SpeechRecognition)) ||
      null
    this.supported = Boolean(SR)
    if (SR) {
      this.rec = new SR()
      this.rec.continuous = false
      this.rec.interimResults = true
      this.rec.lang = 'en-US'
      this.rec.onresult = (event: any) => {
        const result = event.results[event.resultIndex || event.results.length - 1]
        const transcript = result ? result[0].transcript : ''
        const final = result ? result.isFinal : false
        const confidence = result && result[0].confidence ? result[0].confidence : undefined
        if (this.onResult) this.onResult({ transcript, final, confidence })
      }
      this.rec.onend = () => {
        this.listening = false
        if (this.onEnd) this.onEnd()
      }
      this.rec.onerror = (event: any) => {
        this.listening = false
        const msg = event.error === 'not-allowed' ? 'microphone-permission' : event.error
        if (this.onError) this.onError(msg)
      }
    }
  }

  start() {
    if (!this.rec || this.listening) return
    try {
      this.rec.start()
      this.listening = true
    } catch (e: any) {
      this.listening = false
      if (this.onError) this.onError(e.message || 'start-failed')
    }
  }

  stop() {
    if (!this.rec) return
    try {
      this.rec.stop()
    } catch {
      // ignore
    }
    this.listening = false
  }

  abort() {
    if (!this.rec) return
    try {
      this.rec.abort()
    } catch {
      // ignore
    }
    this.listening = false
  }
}

export class WebSpeechSynthesis implements SpeechSynthesisAdapter {
  supported: boolean
  speaking = false
  private synth: SpeechSynthesis | null = null

  constructor() {
    this.supported = typeof window !== 'undefined' && Boolean(window.speechSynthesis)
    if (this.supported) {
      this.synth = window.speechSynthesis
      this.synth.onvoiceschanged = () => {
        // no-op
      }
      this.synth.onspeakend = () => {
        this.speaking = false
      }
      this.synth.onerror = () => {
        this.speaking = false
      }
    }
  }

  speak(text: string) {
    if (!this.synth || this.speaking) return
    this.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-US'
    utterance.rate = 1
    this.synth.speak(utterance)
    this.speaking = true
  }

  cancel() {
    if (!this.synth) return
    this.synth.cancel()
    this.speaking = false
  }
}

export const recognition = new WebSpeechRecognition()
export const synthesis = new WebSpeechSynthesis()
