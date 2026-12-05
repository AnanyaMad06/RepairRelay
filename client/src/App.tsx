import { useState } from 'react'
import { ArrowRight, Phone, ShieldCheck } from 'lucide-react'
import Chat from './components/Chat'
import Admin from './components/Admin'

export default function App() {
  const [view, setView] = useState<'landing' | 'conversation' | 'admin'>('landing')

  if (view === 'landing') {
    return (
      <div className="min-h-screen flex flex-col">
        <nav className="border-b border-slate-200 bg-white">
          <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Phone className="w-5 h-5 text-brand-600" />
              <span className="font-bold text-xl tracking-tight text-slate-900">RepairRelay</span>
            </div>
            <button onClick={() => setView('admin')} className="text-sm font-medium text-slate-600 hover:text-brand-600">
              Admin dashboard
            </button>
          </div>
        </nav>

        <div className="flex-1 flex flex-col items-center justify-center px-4">
          <div className="text-center max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 text-brand-700 text-sm font-medium mb-6">
              <ShieldCheck className="w-4 h-4" /> Symptom-aware booking
            </div>
            <h1 className="text-4xl md:text-5xl font-bold text-slate-900 tracking-tight mb-4">
              Appliance repair, <br />
              <span className="text-brand-600">conversation first.</span>
            </h1>
            <p className="text-lg text-slate-600 mb-8 leading-relaxed">
              Describe what's wrong with your appliance in plain words. We'll ask the right follow-up
              questions, confirm your service area, show you real available slots, and book the visit —
              all through a genuine backend booking flow.
            </p>
            <button
              onClick={() => setView('conversation')}
              className="btn-primary text-base px-6 py-3"
            >
              Start a repair conversation <ArrowRight className="w-4 h-4 ml-2" />
            </button>

            <div className="mt-12 grid md:grid-cols-3 gap-6">
              {[['Describe symptoms', 'We understand appliance repair terms and ask one clarifying question at a time.'], ['Real availability', 'Slots are checked server-side — no double bookings.'], ['Confirmed booking', 'You get a reference only after the appointment is persisted.']].map(([title, desc]) => (
                <div key={title} className="p-4 rounded-lg border border-slate-200 bg-white">
                  <h3 className="font-semibold text-slate-900 mb-1">{title}</h3>
                  <p className="text-sm text-slate-500">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (view === 'conversation') {
    return (
      <Chat
        onBack={() => setView('landing')}
        onAdmin={() => setView('admin')}
      />
    )
  }

  return <Admin onBack={() => setView('landing')} />
}
