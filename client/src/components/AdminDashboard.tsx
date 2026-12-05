import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import {
  getAdminServiceRequests,
  adminAssignRequest,
  getNotifications,
  markNotificationRead,
} from '../lib/api'
import {
  Building2, User, Bell, CheckCircle, AlertTriangle,
  RefreshCw, ChevronRight, Play,
} from 'lucide-react'

export default function AdminDashboard() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [requests, setRequests] = useState<any[]>([])
  const [notifications, setNotifications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [assigning, setAssigning] = useState<string | null>(null)

  useEffect(() => {
    load()
  }, [])

  async function load() {
    try {
      setLoading(true)
      const [reqs, notifs] = await Promise.all([
        getAdminServiceRequests(),
        getNotifications(),
      ])
      setRequests(reqs)
      setNotifications(notifs)
    } catch (err: any) {
      setError(err.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }

  async function handleAssign(requestId: string, repairmanId: string) {
    setAssigning(requestId)
    try {
      await adminAssignRequest(requestId, repairmanId)
      await load()
    } catch (err: any) {
      setError(err.message || 'Failed to assign')
    } finally {
      setAssigning(null)
    }
  }

  async function markRead(id: string) {
    await markNotificationRead(id)
    await load()
  }

  const statusColor = (s: string) => {
    switch (s) {
      case 'ACCEPTED': return 'bg-green-100 text-green-700'
      case 'IN_PROGRESS': return 'bg-blue-100 text-blue-700'
      case 'COMPLETED': return 'bg-green-100 text-green-700'
      case 'ASSIGNED': return 'bg-yellow-100 text-yellow-700'
      case 'CANCELLED': return 'bg-red-100 text-red-700'
      default: return 'bg-slate-100 text-slate-600'
    }
  }

  if (!user) return null

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <Building2 className="w-6 h-6 text-brand-600" />
          <h1 className="text-xl font-bold text-slate-900">Admin Dashboard</h1>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">{user.name}</span>
          <button onClick={logout} className="text-sm text-red-600 hover:text-red-800 underline">Sign out</button>
        </div>
      </header>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl">{error}</div>}

      <section className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-slate-900">All service requests</h2>
        <button onClick={load} className="text-sm text-brand-600 hover:underline flex items-center gap-1">
          <RefreshCw className="w-3 h-3" /> Refresh
        </button>
      </section>

      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : requests.length === 0 ? (
        <p className="text-slate-500 text-center py-8">No service requests.</p>
      ) : (
        <section className="card overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Reference</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Customer</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Appliance</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Problem</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Status</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Assigned to</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-mono font-medium">{r.reference}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{r.customer?.name || '-'}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{r.applianceType}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{r.symptoms}</td>
                  <td className="px-4 py-3">
                    <span className={statusColor(r.status)}>{r.status}</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">{r.assignedRepairman?.user?.name || '-'}</td>
                  <td className="px-4 py-3">
                    {r.status === 'OPEN' && (
                      <div className="flex gap-2">
                        <select id={`assign-${r.id}`} className="input-field text-xs">
                          <option value="">Select repairman</option>
                        </select>
                        <button
                          disabled={assigning === r.id}
                          onClick={() => {
                            const sel = document.getElementById(`assign-${r.id}`) as HTMLSelectElement
                            if (sel.value) handleAssign(r.id, sel.value)
                          }}
                          className="btn-primary text-xs py-1.5 px-3 disabled:opacity-50"
                        >
                          {assigning === r.id ? 'Assigning…' : 'Assign'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Admin notes</h2>
        <p className="text-sm text-slate-600">Repairman accounts must be approved in the database before they can receive assignments.</p>
      </section>

      <section className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900">Notifications</h2>
        </div>
        {notifications.length === 0 ? (
          <p className="text-slate-500 text-center py-6">No notifications.</p>
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div key={n.id} className={`p-4 rounded-lg border ${n.read ? 'bg-slate-50 border-slate-200' : 'bg-brand-50 border-brand-100'}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-slate-900">{n.title}</span>
                  {!n.read && (
                    <button onClick={() => markRead(n.id)} className="text-xs text-brand-600 hover:underline">Mark read</button>
                  )}
                </div>
                <p className="text-sm text-slate-600">{n.body}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
