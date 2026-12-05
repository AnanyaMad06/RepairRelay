import { useState, useEffect } from 'react'
import { Appointment } from '../types'
import { getAppointments, cancelAppointment, formatSlot } from '../lib/api'
import { Trash2, RefreshCw, Clock, User, Building2 } from 'lucide-react'

export default function Admin({ onBack }: { onBack: () => void }) {
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    load()
  }, [])

  async function load() {
    try {
      setLoading(true)
      const data = await getAppointments()
      setAppointments(data)
    } catch (err: any) {
      setError(err.message || 'Failed to load appointments')
    } finally {
      setLoading(false)
    }
  }

  async function handleCancel(id: string) {
    if (!window.confirm('Cancel this appointment?')) return
    try {
      await cancelAppointment(id)
      await load()
    } catch (err: any) {
      setError(err.message || 'Cancellation failed')
    }
  }

  const statusColor = (s: string) => {
    switch (s) {
      case 'confirmed': return 'bg-green-100 text-green-700'
      case 'cancelled': return 'bg-red-100 text-red-700'
      case 'rescheduled': return 'bg-yellow-100 text-yellow-700'
      default: return 'bg-slate-100 text-slate-600'
    }
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto p-6">
        <div className="flex items-center gap-2 mb-6"><RefreshCw className="w-5 h-5" /><span className="font-bold text-slate-900">Admin — Appointments</span></div>
        <p className="text-slate-500">Loading appointments…</p>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto p-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <Building2 className="w-6 h-6 text-brand-600" />
          <h1 className="text-xl font-bold text-slate-900">Admin — Appointments</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="btn-outline text-sm">
            <RefreshCw className="w-4 h-4 mr-1" /> Refresh
          </button>
          <button onClick={onBack} className="btn-outline text-sm">
            Back to home
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-6">
          {error}
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Reference</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Customer</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Phone</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Appliance</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Problem</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Slot</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Status</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Actions</th>
            </tr>
          </thead>
          <tbody>
            {appointments.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  No appointments yet.
                </td>
              </tr>
            ) : (
              appointments.map((a) => (
                <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-mono font-medium text-slate-700">{a.reference}</td>
                  <td className="px-4 py-3 text-sm text-slate-900">{a.customerName}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{a.customerPhone}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{a.applianceType}{a.applianceBrand ? ` (${a.applianceBrand})` : ''}</td>
                  <td className="px-4 py-3 text-sm text-slate-600 max-w-[200px] truncate">{a.symptoms}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{formatSlot(a.slotStart)}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusColor(a.status)}`}>
                      {a.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {a.status === 'confirmed' && (
                      <button
                        onClick={() => handleCancel(a.id)}
                        className="text-xs text-red-600 hover:text-red-800 underline underline-offset-4 font-medium"
                      >
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-6 flex items-center gap-2 text-sm text-slate-500">
        <Clock className="w-4 h-4" />
        <span>All data is live from the backend database.</span>
      </div>
    </div>
  )
}
