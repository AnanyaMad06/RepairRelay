const BASE = '/api'

function getToken(): string | null {
  if (typeof localStorage === 'undefined') return null
  return localStorage.getItem('rr_token')
}

function authHeaders(): HeadersInit {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function request(path: string, opts: RequestInit = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...opts.headers },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body as any) : undefined,
  })
  if (!res.ok) {
    const err = await res.text().catch(() => res.statusText)
    throw new Error(err || `Request failed (${res.status})`)
  }
  return res.json()
}

export function chat(message: string, state: any) {
  return request('/chat', { method: 'POST', body: { message, state } })
}

export function getServices() {
  return request('/services')
}

export function getAppointments() {
  return request('/appointments')
}

export function cancelAppointment(id: string) {
  return request(`/appointments/${id}`, { method: 'DELETE' })
}

export function rescheduleAppointment(id: string, body: { slotStart?: string; slotEnd?: string }) {
  return request(`/appointments/${id}`, { method: 'PATCH', body })
}

export function getAppointment(id: string) {
  return request(`/appointments/${id}`)
}

export function checkCoverage(postalCode: string) {
  return request('/coverage/check', { method: 'POST', body: { postalCode } })
}

export function formatSlot(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

// ---- Service requests ----
export function createServiceRequest(body: any) {
  return request('/service-requests', { method: 'POST', body })
}

export function getServiceRequests() {
  return request('/service-requests')
}

export function getServiceRequest(id: string) {
  return request(`/service-requests/${id}`)
}

export function cancelServiceRequest(id: string) {
  return request(`/service-requests/${id}`, { method: 'DELETE' })
}

// ---- Repairman ----
export function getAvailableRepairmanRequests() {
  return request('/repairman/requests/available')
}

export function getRepairmanAssignments() {
  return request('/repairman/assignments')
}

export function respondToAssignment(id: string, status: 'accepted' | 'rejected') {
  return request(`/repairman/assignments/${id}`, { method: 'PATCH', body: { status } })
}

// ---- Admin ----
export function getAdminServiceRequests() {
  return request('/admin/service-requests')
}

export function adminAssignRequest(id: string, repairmanId: string) {
  return request(`/admin/service-requests/${id}/assign`, {
    method: 'POST',
    body: { repairmanId },
  })
}

// ---- Notifications ----
export function getNotifications() {
  return request('/notifications')
}

export function markNotificationRead(id: string) {
  return request(`/notifications/${id}/read`, { method: 'PATCH' })
}
