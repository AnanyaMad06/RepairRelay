import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import {
  createServiceRequest,
  getServiceRequests,
  cancelServiceRequest,
  getNotifications,
  markNotificationRead,
  formatSlot,
} from '../lib/api'
import {
  Wrench, Clock, User, Building2, Bell, CheckCircle, AlertTriangle,
  RefreshCw, Trash2, ChevronRight,
} from 'lucide-react'

export default function CustomerDashboard() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [requests, setRequests] = useState<any[]>([])
  const [notifications, setNotifications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newRequest, setNewRequest] = useState<any>(null)

  useEffect(() => {
    load()
  }, [])

  async function load() {
    try {
      setLoading(true)
      const [reqs, notifs] = await Promise.all([
        getServiceRequests(),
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

  async function handleCreateRequest(e: React.FormEvent) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    const body = {
      applianceType: formData.get('applianceType'),
      applianceBrand: formData.get('applianceBrand') || undefined,
      symptoms: formData.get('symptoms'),
      specialty: formData.get('specialty'),
      postalCode: formData.get('postalCode'),
      address: formData.get('address'),
      preferredDate: formData.get('preferredDate') || undefined,
      preferredSlotStart: formData.get('preferredSlotStart') || undefined,
      preferredSlotEnd: formData.get('preferredSlotEnd') || undefined,
    }
    setCreating(true)
    try {
      const result = await createServiceRequest(body)
      setNewRequest(result.request)
      setCreating(false)
      await load()
      e.currentTarget.reset()
    } catch (err: any) {
      setError(err.message || 'Failed to create request')
      setCreating(false)
    }
  }

  async function handleCancel(id: string) {
    if (!window.confirm('Cancel this request?')) return
    try {
      await cancelServiceRequest(id)
      await load()
    } catch (err: any) {
      setError(err.message || 'Failed to cancel')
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <Wrench className="w-6 h-6 text-brand-600" />
          <h1 className="text-xl font-bold text-slate-900">Customer Dashboard</h1>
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

      {/* Create request form */}
      <div className="card">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Submit a repair request</h2>
        <form onSubmit={handleCreateRequest} className="grid md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Appliance type</label>
            <select name="applianceType" className="input-field" required>
              <option value="washing_machine">Washing Machine</option>
              <option value="refrigerator">Refrigerator</option>
              <option value="dishwasher">Dishwasher</option>
              <option value="dryer">Dryer</option>
              <option value="oven">Oven / Stove</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Brand (optional)</label>
            <input name="applianceBrand" className="input-field" placeholder="e.g. LG" />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Problem / symptoms</label>
            <textarea
              name="symptoms"
              className="input-field"
              required
              rows={2}
              placeholder="e.g. loud banging during spin cycle"
            ></textarea>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Required specialty</label>
            <select name="specialty" className="input-field" required>
              <option value="appliance repair">Appliance Repair</option>
              <option value="plumbing">Plumbing</option>
              <option value="electrical">Electrical</option>
              <option value="hvac">HVAC</option>
              <option value="carpentry">Carpentry</option>
              <option value="general maintenance">General Maintenance</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Postal code</label>
            <input name="postalCode" className="input-field" required placeholder="e.g. 10001" />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Service address</label>
            <input name="address" className="input-field" required placeholder="e.g. 123 Main St" />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Preferred date</label>
            <input name="preferredDate" className="input-field" type="date" />
          </div>
          <div className="col-span-2">
            <button type="submit" disabled={creating} className="btn-primary">
              {creating ? 'Submitting…' : 'Submit request'}
            </button>
          </div>
        </form>
      </div>

      {/* New request notification */}
      {newRequest && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl mb-4">
          <CheckCircle className="w-4 h-4 inline mr-2" /> Request <strong>{newRequest.reference}</strong> submitted and sent for dispatch.
        </div>
      )}

      {/* Requests list */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900">Your requests</h2>
          <button
            onClick={load}
            className="text-sm text-brand-600 hover:underline flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" /> Refresh
          </button>
        </div>

        {loading ? (
          <p className="text-slate-500">Loading…</p>
        ) : requests.length === 0 ? (
          <p className="text-slate-500 text-center py-8">No requests yet.</p>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Reference</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Appliance</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Problem</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Status</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Assigned repairman</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Slot</th>
                <th className="px-4 py-3 text-sm font-semibold text-slate-600">Actions</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-mono font-medium">{r.reference}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{r.applianceType}</td>
                  <td className="px-4 py-3 text-sm text-slate-600 max-w-[200px] truncate">{r.symptoms}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusColor(r.status)}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">
                    {r.assignedRepairman?.user?.name || '—'}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">
                    {r.appointment ? formatSlot(r.appointment.slotStart) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {(['OPEN', 'ASSIGNED'].includes(r.status) && (
                      <button
                        onClick={() => handleCancel(r.id)}
                        className="text-xs text-red-600 hover:text-red-800 underline underline-offset-4 font-medium"
                      >
                        Cancel
                      </button>
                    ))}
                  </td>
                </tr>
              ))}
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
