import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import {
  getAvailableRepairmanRequests,
  getRepairmanAssignments,
  respondToAssignment,
  getNotifications,
  markNotificationRead,
  formatSlot,
} from '../lib/api'
import {
  Wrench, Clock, User, Building2, Bell, CheckCircle, AlertTriangle,
  RefreshCw, X, ChevronRight, Play,
} from 'lucide-react'

export default function RepairmanDashboard() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [available, setAvailable] = useState<any[]>([])
  const [assignments, setAssignments] = useState<any[]>([])
  const [notifications, setNotifications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    load()
  }, [])

  async function load() {
    try {
      setLoading(true)
      const [avail, asg, notifs] = await Promise.all([
        getAvailableRepairmanRequests(),
        getRepairmanAssignments(),
        getNotifications(),
      ])
      setAvailable(avail)
      setAssignments(asg)
      setNotifications(notifs)
    } catch (err: any) {
      setError(err.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }

  async function handleRespond(id: string, status: 'accepted' | 'rejected') {
    if (!window.confirm(`Are you sure you want to ${status} this request?`)) return
    try {
      await respondToAssignment(id, status)
      await load()
    } catch (err: any) {
      setError(err.message || `Failed to ${status}`)
    }
  }

  async function markRead(id: string) {
    await markNotificationRead(id)
    await load()
  }

  const statusColor = (s: string) => {
    switch (s) {
      case 'accepted': return 'bg-green-100 text-green-700'
      case 'rejected': return 'bg-red-100 text-red-700'
      case 'pending': return 'bg-yellow-100 text-yellow-700'
      default: return 'bg-slate-100 text-slate-600'
    }
  }

  if (!user) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <User className="w-6 h-6 text-brand-600" />
          <h1 className="text-xl font-bold text-slate-900">Repairman Dashboard</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">{user.name}</span>
          <button onClick={logout} className="text-sm text-red-600 hover:text-red-800 underline">
            Sign out
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl">
          {error}
        </div>
      )}

      {/* Available requests */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900">Available requests</h2>
          <button
            onClick={load}
            className="text-sm text-brand-600 hover:underline flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" /> Refresh
          </button>
        </div>
        {loading ? (
          <p className="text-slate-500">Loading…</p>
        ) : available.length === 0 ? (
          <p className="text-slate-500 text-center py-8">No available requests matching your specialty and locality.</p>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Reference</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Customer</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Appliance</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Problem</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Address</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Actions</th>
              </tr>
            </thead>
            <tbody>
              {available.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-mono font-medium">{r.reference}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{r.customer?.name || '—'}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{r.applianceType}</td>
                  <td className="px-4 py-3 text-sm text-slate-600 max-w-[200px] truncate">{r.symptoms}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{r.address}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleRespond(r.id, 'accepted')}
                      className="mr-2 btn-primary text-xs py-1.5 px-3"
                    >
                      Accept <Play className="w-3 h-3 inline ml-1" />
                    </button>
                    <button
                      onClick={() => handleRespond(r.id, 'rejected')}
                      className="text-xs text-red-600 hover:text-red-800 underline underline-offset-4"
                    >
                      Reject <X className="w-3 h-3 inline ml-1" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* My assignments */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900">My assignments</h2>
        </div>
        {assignments.length === 0 ? (
          <p className="text-slate-500 text-center py-8">No assignments yet.</p>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Reference</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Customer</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Appliance</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Problem</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Status</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Slot</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((a) => {
                const r = a.serviceRequest
                return (
                  <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-mono font-medium">{r?.reference || '—'}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{r?.customer?.name || '—'}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{r?.applianceType || '—'}</td>
                    <td className="px-4 py-3 text-sm text-slate-600 max-w-[200px] truncate">{r?.symptoms || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusColor(a.status)}`}>
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {r?.appointment ? formatSlot(r.appointment.slotStart) : '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Notifications */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900">Notifications</h2>
        </div>
        {notifications.length === 0 ? (
          <p className="text-slate-500 text-center py-6">No notifications.</p>
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 rounded-lg border ${
                  n.read ? 'bg-slate-50 border-slate-200' : 'bg-brand-50 border-brand-100'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-slate-900">{n.title}</span>
                  {!n.read && (
                    <button
                      onClick={() => markRead(n.id)}
                      className="text-xs text-brand-600 hover:underline"
                    >
                      Mark read
                    </button>
                  )}
                </div>
                <p className="text-sm text-slate-600">{n.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
