const BASE = '/api'

export async function chat(message: string, state: any) {
  const res = await fetch(`${BASE}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, state }),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function getServices() {
  const res = await fetch(`${BASE}/services`)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function getAppointments() {
  const res = await fetch(`${BASE}/appointments`)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function cancelAppointment(id: string) {
  const res = await fetch(`${BASE}/appointments/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function rescheduleAppointment(id: string, body: { slotStart?: string; slotEnd?: string }) {
  const res = await fetch(`${BASE}/appointments/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function getAppointment(id: string) {
  const res = await fetch(`${BASE}/appointments/${id}`)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function checkCoverage(postalCode: string) {
  const res = await fetch(`${BASE}/coverage/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postalCode }),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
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
