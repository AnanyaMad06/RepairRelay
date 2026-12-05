/**
 * Shared booking operations used by both the REST routes and the conversation
 * layer. This keeps availability, coverage, conflict prevention, and creation
 * consistent and ensures the LLM/conversation never writes to the DB directly
 * without validation.
 */

import { prisma } from './prisma'

export interface Slot {
  serviceId: string
  start: Date
  end: Date
  label: string
}

export const APPLIANCE_SERVICE: Record<string, string> = {
  washing_machine: 'svc_1',
  refrigerator: 'svc_2',
  dishwasher: 'svc_3',
  dryer: 'svc_4',
  oven: 'svc_5',
}

export function serviceIdForAppliance(applianceType?: string): string | undefined {
  if (!applianceType) return undefined
  return APPLIANCE_SERVICE[applianceType]
}

export function generateSlots(serviceId: string, dateStr: string): Slot[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return []
  const [y, m, d] = dateStr.split('-').map(Number)
  const base = new Date(Date.UTC(y, m - 1, d, 0, 0, 0))
  const slots: Slot[] = []
  for (let hour = 9; hour < 17; hour++) {
    for (const minute of [0, 30]) {
      const start = new Date(base.getTime() + hour * 60 * 60 * 1000 + minute * 60 * 1000)
      const end = new Date(start.getTime() + 30 * 60 * 1000)
      slots.push({
        serviceId,
        start,
        end,
        label: start.toLocaleString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        }),
      })
    }
  }
  return slots
}

export async function getAvailableSlots(serviceId: string, date: string) {
  const service = await prisma.service.findUnique({ where: { id: serviceId } })
  if (!service || !service.active) return []

  const [y, m, d] = date.split('-').map(Number)
  const dayStart = new Date(Date.UTC(y, m - 1, d, 0, 0, 0))
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000)

  const booked = await prisma.appointment.findMany({
    where: {
      serviceId,
      status: { not: 'cancelled' },
      slotStart: { gte: dayStart },
      slotEnd: { lte: dayEnd },
    },
    select: { slotStart: true, slotEnd: true },
  })

  return generateSlots(serviceId, date).filter((s) =>
    !booked.some((b) => s.start < b.slotEnd && s.end > b.slotStart)
  )
}

export async function validateCoverage(postalCode: string) {
  const areas = await prisma.serviceArea.findMany({ where: { active: true } })
  const area = areas.find((a) =>
    a.postalCodes.split(',').map((c) => c.trim()).includes(postalCode)
  )
  return { covered: Boolean(area), area: area || null }
}

export async function checkConflict(serviceId: string, start: Date, end: Date, excludeId?: string) {
  if (end <= start) return true
  return Boolean(await prisma.appointment.findFirst({
    where: {
      ...(excludeId ? { id: { not: excludeId } } : {}),
      serviceId,
      status: { not: 'cancelled' },
      slotStart: { lt: end },
      slotEnd: { gt: start },
    },
  }))
}

export interface AppointmentInput {
  customerName: string
  customerPhone: string
  customerEmail?: string | null
  address: string
  postalCode: string
  applianceType: string
  applianceBrand?: string | null
  symptoms: string
  serviceId: string
  slotStart: string | Date
  slotEnd: string | Date
}

export async function createAppointment(input: AppointmentInput) {
  const service = await prisma.service.findUnique({ where: { id: input.serviceId } })
  if (!service || !service.active) {
    throw new Error('Service not found or inactive')
  }

  const { covered } = await validateCoverage(input.postalCode)
  if (!covered) {
    throw new Error('Service not available at this postal code')
  }

  const start = typeof input.slotStart === 'string' ? new Date(input.slotStart) : input.slotStart
  const end = typeof input.slotEnd === 'string' ? new Date(input.slotEnd) : input.slotEnd
  if (end <= start) {
    throw new Error('slotEnd must be after slotStart')
  }

  if (await checkConflict(input.serviceId, start, end)) {
    throw new Error('This time slot is already booked. Please choose another slot.')
  }

  const reference = `RR-${start.toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(Math.random() * 900) + 100}`

  return prisma.appointment.create({
    data: {
      id: crypto.randomUUID(),
      reference,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerEmail: input.customerEmail || null,
      address: input.address,
      postalCode: input.postalCode,
      applianceType: input.applianceType,
      applianceBrand: input.applianceBrand || null,
      symptoms: input.symptoms,
      serviceId: input.serviceId,
      slotStart: start,
      slotEnd: end,
      status: 'confirmed',
    },
    include: { service: true },
  })
}
