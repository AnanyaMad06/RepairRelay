import { useState, useEffect, useCallback, useRef } from 'react'
import { ChatResponse, ConversationState } from '../types'
import { chat, getServices, formatSlot } from '../lib/api'
import { MessageCircle, Phone, Bot, CheckCircle, AlertTriangle, Mic, MicOff, X, RefreshCw } from 'lucide-react'

interface ChatProps {
  onBack: () => void
  onAdmin: () => void
}

export default function Chat({ onBack, onAdmin }: ChatProps) {
  const [view, setView] = useState<'conversation' | 'done'>('conversation')
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([
    {
      role: 'assistant',
      content: "Hello! I'm RepairRelay, your appliance repair assistant. I can help you book a repair visit. What appliance are you having trouble with, and what's going wrong?",
    },
  ])
  const [input, setInput] = useState('')
  const [state, setState] = useState<ConversationState | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [speechOn, setSpeechOn] = useState(false)
  const synthRef = useRef<SpeechSynthesis | null>(null)
  const recRef = useRef<SpeechRecognition | null>(null)

  const SpeechRecognition =
    window.webkitSpeechRecognition || window.SpeechRecognition

  useEffect(() => {
    if (SpeechRecognition) {
      recRef.current = new SpeechRecognition()
      recRef.current.continuous = false
      recRef.current.interimResults = false
      recRef.current.lang = 'en-US'
    }
    synthRef.current = window.speechSynthesis
    return () => {
      if (recRef.current) recRef.current.abort()
      if (synthRef.current) synthRef.current.cancel()
    }
  }, [])

  // Speak the latest assistant message when voice is on
  useEffect(() => {
    if (!speechOn || !synthRef.current) return
    const last = messages[messages.length - 1]
    if (last && last.role === 'assistant') {
      const utterance = new SpeechSynthesisUtterance(last.content)
      utterance.lang = 'en-US'
      synthRef.current.speak(utterance)
    }
  }, [messages, speechOn])

  const startListening = () => {
    if (!recRef.current) {
      setError('Speech recognition is not supported in this browser.')
      return
    }
    setError(null)
    recRef.current.start()
    recRef.current.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript
      setInput(transcript)
    }
    recRef.current.onerror = () => {
      setError('Could not access the microphone. Typing still works.')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = input.trim()
    if (!text) return
    setError(null)
    setLoading(true)
    setMessages((prev) => [...prev, { role: 'user', content: text }])
    setInput('')

    try {
      const result: ChatResponse = await chat(text, state ?? undefined)
      setState(result.state)
      setMessages((prev) => [...prev, { role: 'assistant', content: result.response }])
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.')
      // put the user message back so they can retry
      setMessages((prev) => [...prev, { role: 'assistant', content: "I'm sorry, I ran into an error. Please try again." }])
    } finally {
      setLoading(false)
    }
  }

  const bookingData = state?.data
  const isDone = view === 'done' || (state?.stage === 'done' && bookingData?.reference)

  const startNewConversation = () => {
    setState(null)
    setView('conversation')
    setMessages([
      {
        role: 'assistant',
        content: "Hello! I'm RepairRelay, your appliance repair assistant. I can help you book a repair visit. What appliance are you having trouble with, and what's going wrong?",
      },
    ])
  }

  if (isDone && bookingData?.reference) {
    return (
      <div className="max-w-2xl mx-auto h-full flex flex-col">
        <div className="border-b border-slate-200 bg-slate-50 p-4 flex items-center justify-between">
          <button
            onClick={startNewConversation}
            className="flex items-center gap-2 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            <RefreshCw className="w-4 h-4" /> New conversation
          </button>
          <div className="text-sm font-medium text-slate-600">RepairRelay</div>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          <div className="card">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle className="w-6 h-6 text-green-500" />
              <h2 className="text-lg font-bold">Booking confirmed</h2>
            </div>
            <p className="mb-4">Your repair appointment has been booked successfully.</p>
            <div className="space-y-2 mb-6 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Reference</span>
                <span className="font-mono font-semibold text-brand-600">{bookingData.reference}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Appliance</span>
                <span>{bookingData.applianceType}{bookingData.applianceBrand ? ` (${bookingData.applianceBrand})` : ''}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Problem</span>
                <span>{bookingData.symptoms}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer</span>
                <span>{bookingData.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Phone</span>
                <span>{bookingData.customerPhone}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Address</span>
                <span>{bookingData.address}, {bookingData.postalCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Appointment</span>
                <span>{bookingData.selectedSlot?.label ? formatSlot(bookingData.selectedSlot.start) : '—'}</span>
              </div>
            </div>
            <p className="text-sm text-slate-600">
              Save your reference <strong>{bookingData.reference}</strong>. A technician will arrive at the scheduled time.
            </p>
          </div>
          <div className="mt-6 flex gap-2">
            <button onClick={startNewConversation} className="btn-outline">
              Book another repair
            </button>
            <button onClick={onAdmin} className="btn-primary">
              View all appointments (admin)
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto h-full flex flex-col">
      <div className="border-b border-slate-200 bg-white p-4 flex items-center justify-between">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <X className="w-4 h-4" /> Back to home
        </button>
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-brand-600" />
          <span className="font-bold text-slate-900">RepairRelay</span>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <button
            onClick={startListening}
            disabled={!SpeechRecognition}
            className={`p-2 rounded-lg border transition-colors ${
              speechOn
                ? 'bg-red-50 border-red-200 text-red-600'
                : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
            }`}
            title={speechOn ? 'Dictation on — click to stop' : 'Click to speak'}
          >
            {speechOn ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
          <button
            onClick={() => setSpeechOn((s) => !s)}
            className={`p-2 rounded-lg border bg-white border-slate-300 text-slate-600 hover:bg-slate-50 transition-colors ${
              speechOn ? 'border-brand-500 text-brand-600' : ''
            }`}
            title="Read aloud responses"
          >
            <Phone className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`flex ${
              m.role === 'user' ? 'justify-end' : 'justify-start'
            }`}
          >
            <div
              className={`max-w-[85%] px-4 py-3 rounded-2xl ${
                m.role === 'user'
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-200 text-slate-900'
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-slate-200 text-slate-900 px-4 py-3 rounded-2xl animate-pulse">
              RepairRelay is typing…
            </div>
          </div>
        )}
        {error && (
          <div className="flex justify-start">
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
              {error}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 bg-white p-4">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            className="input-field flex-1"
            placeholder="Describe the problem (or type 'human' to request a person)..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="btn-primary disabled:opacity-50 disabled:pointer-events-none"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  )
}
