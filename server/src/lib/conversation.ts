/**
 * Deterministic conversation engine.
 *
 * Manages structured booking state and drives the symptom-aware booking flow
 * one question at a time. Pure (no database access). The HTTP layer performs
 * any backend actions (coverage, availability, booking) and feeds results back.
 *
 * Stages:
 *  greeting -> symptom -> detail -> location -> coverage -> availability ->
 *  slot_select -> confirm -> done | handoff
 */

export type Stage =
  | 'greeting'
  | 'symptom'
  | 'detail'
  | 'location'
  | 'coverage'
  | 'availability'
  | 'slot_select'
  | 'confirm'
  | 'done'
  | 'handoff'

export interface Slot {
  serviceId: string
  start: string // ISO
  end: string   // ISO
  label: string // human readable
}

export interface BookingData {
  applianceType?: string
  applianceBrand?: string
  symptoms?: string
  symptomDetail?: string
  customerName?: string
  customerPhone?: string
  customerEmail?: string
  address?: string
  postalCode?: string
  serviceId?: string
  preferredDate?: string // YYYY-MM-DD
  selectedSlot?: Slot
  reference?: string
}

export interface ConversationState {
  stage: Stage
  data: BookingData
  lastClarifyingQuestion?: string
  awaitingClarification?: boolean
  context?: any
}

export interface EngineResult {
  state: ConversationState
  response: string
  action?: 'checkCoverage' | 'fetchAvailability' | 'createBooking' | 'handoff'
  context?: { services?: any[]; areas?: any[]; slots?: Slot[]; booking?: any }
}

const APPLIANCES: Array<{ id: string; name: string; keywords: string[]; serviceId: string; serviceName?: string }> = [
  { id: 'washing_machine', name: 'Washing Machine', keywords: ['washing machine', 'washer', 'laundry'], serviceId: 'svc_1', serviceName: 'Washing Machine Repair' },
  { id: 'refrigerator', name: 'Refrigerator', keywords: ['refrigerator', 'fridge', 'freezer'], serviceId: 'svc_2', serviceName: 'Refrigerator Repair' },
  { id: 'dishwasher', name: 'Dishwasher', keywords: ['dishwasher', 'dish washer'], serviceId: 'svc_3', serviceName: 'Dishwasher Repair' },
  { id: 'dryer', name: 'Dryer', keywords: ['dryer', 'clothes dryer', 'tumble dryer'], serviceId: 'svc_4', serviceName: 'Dryer Repair' },
  { id: 'oven', name: 'Oven / Stove', keywords: ['oven', 'stove', 'range', 'cooktop'], serviceId: 'svc_5', serviceName: 'Oven / Stove Repair' },
]

const BRANDS = ['samsung', 'lg', 'whirlpool', 'maytag', 'ge', 'ge profile', 'kitchenaid', 'bosch', 'electrolux', 'frigidaire', 'haier', 'midea']

function matchAppliance(text: string): string | null {
  const t = text.toLowerCase()
  for (const a of APPLIANCES) {
    if (a.keywords.some((k) => new RegExp('\\b' + k + '\\b', 'gi').test(t))) return a.id
  }
  return null
}

function matchBrand(text: string): string | null {
  const t = text.toLowerCase()
  for (const b of BRANDS) {
    if (t.includes(b)) return b
  }
  return null
}

function extractPhone(text: string): string | null {
  const digits = text.replace(/\D/g, '')
  if (digits.length >= 10) return digits
  return null
}

function extractPostalCode(text: string): string | null {
  const m = text.match(/\b\d{5}\b/)
  return m ? m[0] : null
}

function looksLikeName(text: string): boolean {
  const t = text.trim()
  if (!t || /\d/.test(t)) return false
  const words = t.split(/\s+/).filter(Boolean)
  return words.length >= 2 && words.every((w) => /^[A-Za-z.'-]+$/.test(w))
}

function extractName(text: string): string | null {
  // Strip digits, punctuation and common labels, then check for a 2+ word name
  const cleaned = text
    .replace(/\d+/g, ' ')
    .replace(/[.,;:]/g, ' ')
    .replace(/\b(phone|call|mobile|tel|number)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const words = cleaned.split(/\s+/).filter(Boolean)
  if (words.length < 2) return null
  if (!words.every((w) => /^[A-Za-z.'-]+$/.test(w))) return null
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
}

function formatSlotLabel(startISO: string): string {
  const d = new Date(startISO)
  return d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function generateSlots(serviceId: string, dateStr: string): Slot[] {
  const [y, m, d] = dateStr.split('-').map(Number)
  const base = new Date(Date.UTC(y, m - 1, d, 9, 0, 0))
  const slots: Slot[] = []
  for (let hour = 9; hour < 17; hour++) {
    for (const minute of [0, 30]) {
      const start = new Date(base.getTime() + hour * 60 * 60 * 1000 + minute * 60 * 1000)
      const end = new Date(start.getTime() + 30 * 60 * 1000)
      slots.push({ serviceId, start: start.toISOString(), end: end.toISOString(), label: formatSlotLabel(start.toISOString()) })
    }
  }
  return slots
}

function requiredMissing(data: BookingData, stage: Stage): string[] {
  const missing: string[] = []
  if (!data.applianceType) missing.push('appliance type')
  if (!data.symptoms) missing.push('symptoms')
  if (!data.customerName) missing.push('customer name')
  if (!data.customerPhone) missing.push('phone number')
  if (!data.address) missing.push('address')
  if (!data.postalCode) missing.push('postal code')
  if (stage === 'availability' && !data.preferredDate) missing.push('preferred date')
  return missing
}

export function createInitialState(): ConversationState {
  return {
    stage: 'greeting',
    data: {},
  }
}

export function step(input: string, state: ConversationState): EngineResult {
  const { stage, data } = state
  const trimmed = input.trim()
  const lower = trimmed.toLowerCase()

  // Global escape hatches
  if (lower.includes('human') || lower.includes('agent') || lower.includes('representative') || lower.includes('talk to a person')) {
    return {
      state: { ...state, stage: 'handoff' },
      response: "I can connect you with a human representative. Please share your name and phone number, and briefly describe the issue, and I'll start a handoff request.",
      action: 'handoff',
    }
  }
  if (lower.includes('cancel') && stage === 'confirm') {
    return {
      state,
      response: "No problem — the booking wasn't created. Is there another date or time you'd prefer, or anything else I can help with?",
    }
  }

  switch (stage) {
    case 'greeting': {
      const applianceId = matchAppliance(trimmed)
      const brand = matchBrand(trimmed)
      // Extract symptom-ish text: everything not appliance/brand
      let symptoms = trimmed
      APPLIANCES.forEach((a) => { a.keywords.forEach((k) => { symptoms = symptoms.replace(new RegExp(k, 'gi'), '') }) })
      BRANDS.forEach((b) => { symptoms = symptoms.replace(new RegExp(b, 'gi'), '') })
      symptoms = symptoms.replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim()

      const next: BookingData = { ...data }
      if (applianceId) next.applianceType = applianceId
      if (brand) next.applianceBrand = brand
      if (symptoms.length > 3) next.symptoms = symptoms

      const missing: string[] = []
      if (!next.applianceType) missing.push('appliance type')
      if (!next.symptoms) missing.push('problem description')

      if (missing.length === 0) {
        // Ask one clarifying symptom question
        const q = clarifyingQuestion(next.applianceType, next.symptoms || '')
        return {
          state: { stage: 'symptom', data: next, lastClarifyingQuestion: q, awaitingClarification: true },
          response: `Thanks. You've mentioned a ${applianceName(next.applianceType)} issue: "${next.symptoms}". ${q}`,
        }
      }
      return {
        state,
        response: "I'd love to help you book a repair. Could you tell me what appliance you have (e.g. washing machine, refrigerator, dishwasher, dryer, oven) and what's going wrong?",
      }
    }

    case 'symptom': {
      const next: BookingData = { ...data }
      if (trimmed.length > 2) {
        next.symptomDetail = next.symptomDetail ? `${next.symptomDetail}; ${trimmed}` : trimmed
        next.symptoms = next.symptomDetail
      }
      return {
        state: { stage: 'detail', data: next, awaitingClarification: false },
        response: "Got it — thanks for the detail. Now may I have your name and a phone number so we can confirm the appointment?",
      }
    }

    case 'detail': {
      const next: BookingData = { ...data }
      if (!next.customerName) {
        const name = extractName(trimmed) || (looksLikeName(trimmed) ? trimmed : null)
        if (name) next.customerName = name
      }
      const phone = extractPhone(trimmed)
      if (phone) next.customerPhone = phone

      if (!next.customerName) {
        return {
          state,
          response: "Could you share your full name (first and last)?",
        }
      }
      if (!next.customerPhone) {
        return {
          state: { stage: 'detail', data: next },
          response: `Thanks, ${next.customerName}. May I have your phone number?`,
        }
      }
      return {
        state: { stage: 'location', data: next },
        response: "Thank you. Now may I have your service address and postal code so I can check whether we cover your area?",
      }
    }

    case 'location': {
      const next: BookingData = { ...data }
      const postal = extractPostalCode(trimmed)
      if (postal) next.postalCode = postal
      // Address: take input minus postal code as address
      const addr = trimmed.replace(/\b\d{5}\b/, '').replace(/[,\s]+$/, '').replace(/\s+/g, ' ').trim()
      if (addr.length > 3) next.address = addr

      if (!next.address || !next.postalCode) {
        return {
          state,
          response: "Please share your full street address and postal code (e.g. 123 Main St, 10001).",
        }
      }
      return {
        state: { ...state, stage: 'coverage', data: next },
        response: `Checking service coverage for ${next.address}, ${next.postalCode}...`,
        action: 'checkCoverage',
        context: { areas: state.context?.areas },
      }
    }

    case 'coverage': {
      // result is injected via context by HTTP layer; here we just advance if covered
      const covered = state.context?.covered
      const area = state.context?.area
      if (covered === true) {
        return {
          state: { ...state, stage: 'availability' },
          response: `Great news — we service ${area || 'your area'}. What date would you like the repair? (e.g. tomorrow, or 2025-01-15)`,
        }
      }
      if (covered === false) {
        return {
          state,
          response: "I'm sorry, but we don't currently service that postal code. Would you like to try a different address, or shall I request a human representative to look into options for you?",
        }
      }
      return {
        state,
        response: "I'm having trouble confirming coverage for your address. Could you share the postal code again?",
      }
    }

    case 'availability': {
      const date = parseDate(trimmed)
      if (!date) {
        return {
          state,
          response: "Please provide a date (e.g. tomorrow or YYYY-MM-DD) so I can show you available time slots.",
        }
      }
      const next: BookingData = { ...data, preferredDate: date }
      return {
        state: { ...state, stage: 'slot_select', data: next },
        response: "Let me pull up available slots for that date.",
        action: 'fetchAvailability',
        context: { services: state.context?.services },
      }
    }

    case 'slot_select': {
      // User picks a slot by label or index. We expect the HTTP layer to have provided slots in context.
      const slots: Slot[] = state.context?.slots || []
      const picked = pickSlot(trimmed, slots)
      console.error('DEBUG slot_select', { trimmed, picked: picked?.label, slotsLen: slots.length, stage: state.stage })
      if (picked) {
        const next: BookingData = { ...data, selectedSlot: picked }
        return {
          state: { ...state, stage: 'confirm', data: next },
          response: confirmSummary(next),
        }
      }
      const list = slots.slice(0, 6).map((s, i) => `${i + 1}. ${s.label}`).join('\n')
      return {
        state,
        response: `Please choose a slot by number:\n${list}\n\nOr tell me a different time you prefer.`,
      }
    }

    case 'confirm': {
      const lower2 = lower
      if (lower2.includes('yes') || lower2.includes('confirm') || lower2.includes('book it') || lower2.includes('go ahead')) {
        // Stay in confirm until the backend actually creates the booking.
        // Done stage is only set after a successful createBooking.
        return {
          state: { ...state },
          response: "Booking your appointment now...",
          action: 'createBooking',
        }
      }
      if (lower2.includes('no') || lower2.includes('change') || lower2.includes('different')) {
        return {
          state: { ...state, stage: 'slot_select', data: { ...data, selectedSlot: undefined } },
          response: "No problem. Please choose a different slot, or let me know what you'd like to change.",
        }
      }
      return {
        state,
        response: confirmSummary(data) + "\n\nPlease confirm: shall I go ahead and book this appointment? (yes/no)",
      }
    }

    case 'done':
      return {
        state,
        response: `Your repair is booked! Reference: ${data.reference}. A technician will visit ${data.address} on ${formatSlotLabel(data.selectedSlot?.start || '')}. Is there anything else I can help with?`,
      }

    case 'handoff':
      return {
        state,
        response: "Please share your name, phone number, and a brief description of the issue so I can submit a handoff request to our team.",
      }

    default:
      return {
        state,
        response: "I'm not sure I followed. Could you rephrase that?",
      }
  }
}

function applianceName(id?: string): string {
  if (!id) return 'appliance'
  const a = APPLIANCES.find((x) => x.id === id)
  return a ? a.name : id
}

function clarifyingQuestion(applianceId?: string, symptoms: string = ''): string {
  const s = symptoms.toLowerCase()
  if (applianceId === 'washing_machine') {
    if (s.includes('bang') || s.includes('noise') || s.includes('spin')) {
      return "Is it happening with every load, or only when the machine is heavily loaded?"
    }
    return "Does it happen during a specific cycle, or throughout the wash?"
  }
  if (applianceId === 'refrigerator') {
    if (s.includes('cool') || s.includes('cold') || s.includes('warm')) {
      return "Is both the fridge and freezer warm, or just one side?"
    }
    return "Is there any water leaking onto the floor, or unusual noise?"
  }
  if (applianceId === 'dishwasher') {
    return "Is it not draining, not starting, or leaving dishes dirty?"
  }
  if (applianceId === 'dryer') {
    return "Is it not heating, taking too long, or making noise?"
  }
  if (applianceId === 'oven') {
    return "Is it not heating to temperature, or not turning on at all?"
  }
  return "Can you tell me a bit more about what you're experiencing?"
}

function parseDate(input: string): string | null {
  const t = input.toLowerCase().trim()
  const now = new Date()
  const iso = input.match(/\b\d{4}-\d{2}-\d{2}\b/)
  if (iso) return iso[0]
  if (t.includes('today')) return formatDate(now)
  if (t.includes('tomorrow')) {
    const d = new Date(now); d.setDate(d.getDate() + 1); return formatDate(d)
  }
  if (t.includes('next week')) {
    const d = new Date(now); d.setDate(d.getDate() + 7); return formatDate(d)
  }
  return null
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function pickSlot(input: string, slots: Slot[]): Slot | null {
  const t = input.trim().toLowerCase()
  const m = t.match(/\b([1-9])\b/)
  console.error('DEBUG pickSlot', { input, t, m, idx: m ? parseInt(m[1], 10) - 1 : null, slotsLen: slots.length, slot0: slots[0]?.label })
  if (m) {
    const idx = parseInt(m[1], 10) - 1
    if (slots[idx]) return slots[idx]
  }
  return null
}

function confirmSummary(data: BookingData): string {
  const slotLabel = data.selectedSlot?.label || data.selectedSlot?.start || 'not yet selected'
  return `Let me confirm the details:\n- Appliance: ${applianceName(data.applianceType)}${data.applianceBrand ? ` (${data.applianceBrand})` : ''}\n- Problem: ${data.symptoms || '—'}\n- Customer: ${data.customerName || '—'}\n- Phone: ${data.customerPhone || '—'}\n- Address: ${data.address || '—'}, ${data.postalCode || '—'}\n- Appointment: ${slotLabel}`

}
