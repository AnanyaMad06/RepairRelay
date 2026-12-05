import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { z } from 'zod'

const router = Router()

const appointmentSchema = z.object({
  customerName: z.string().min(1),
  customerPhone: z.string().min(1),
  customerEmail: z.string().email().optional().nullable(),
  address: z.string().min(1),
  postalCode: z.string().min(1),
  applianceType: z.string().min(1),
  applianceBrand: z.string().optional().nullable(),
  symptoms: z.string().min(1),
  serviceId: z.string().min(1),
  slotStart: z.string().datetime(),
  slotEnd: z.string().datetime(),
})

function generateSlots(serviceId: string, dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const base = new Date(Date.UTC(y, m - 1, d, 0, 0, 0))
  const slots: Array<{ serviceId: string; start: Date; end: Date; label: string }> = []
  for (let hour = 9; hour < 17; hour++) {
    for (const minute of [0, 30]) {
      const start = new Date(base.getTime() + hour * 60 * 60 * 1000 + minute * 60 * 1000)
      const end = new Date(start.getTime() + 30 * 60 * 1000)
      slots.push({ serviceId, start, end, label: start.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) })
    }
  }
  return slots
}

router.get('/appointments/availability', async (req, res) => {
  const serviceId = req.query.serviceId as string | undefined
  const date = req.query.date as string | undefined

  if (!serviceId || !date) {
    return res.status(400).json({ error: 'serviceId and date are required' })
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'date must be YYYY-MM-DD' })
  }

  const service = await prisma.service.findUnique({ where: { id: serviceId } })
  if (!service || !service.active) {
    return res.status(404).json({ error: 'Service not found' })
  }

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

  const allSlots = generateSlots(serviceId, date)
  const available = allSlots.filter((s) =>
    !booked.some((b) => s.start < b.slotEnd && s.end > b.slotStart)
  )

  res.json({ serviceId, date, slots: available.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString(), label: s.label })) })
})

router.post('/appointments', async (req, res) => {
  const parse = appointmentSchema.safeParse(req.body)
  if (!parse.success) {
    return res.status(400).json({ error: 'Invalid appointment data', details: parse.error.flatten().fieldErrors })
  }
  const a = parse.data

  const service = await prisma.service.findUnique({ where: { id: a.serviceId } })
  if (!service || !service.active) {
    return res.status(404).json({ error: 'Service not found or inactive' })
  }

  const areas = await prisma.serviceArea.findMany({ where: { active: true } })
  const covered = areas.some((ar) =>
    ar.postalCodes.split(',').map((c) => c.trim()).includes(a.postalCode)
  )
  if (!covered) {
    return res.status(400).json({ error: 'Service not available at this postal code' })
  }

  const start = new Date(a.slotStart)
  const end = new Date(a.slotEnd)
  if (end <= start) {
    return res.status(400).json({ error: 'slotEnd must be after slotStart' })
  }

  const conflict = await prisma.appointment.findFirst({
    where: {
      serviceId: a.serviceId,
      status: { not: 'cancelled' },
      slotStart: { lt: end },
      slotEnd: { gt: start },
    },
  })
  if (conflict) {
    return res.status(409).json({ error: 'This time slot is already booked. Please choose another slot.' })
  }

  const reference = `RR-${a.slotStart.slice(0, 10).replace(/-/g, '')}-${Math.floor(Math.random() * 900) + 100}`

  const appointment = await prisma.appointment.create({
    data: {
      id: crypto.randomUUID(),
      reference,
      customerName: a.customerName,
      customerPhone: a.customerPhone,
      customerEmail: a.customerEmail || null,
      address: a.address,
      postalCode: a.postalCode,
      applianceType: a.applianceType,
      applianceBrand: a.applianceBrand || null,
      symptoms: a.symptoms,
      serviceId: a.serviceId,
      slotStart: start,
      slotEnd: end,
      status: 'confirmed',
    },
    include: { service: true },
  })

  res.status(201).json(appointment)
})

router.get('/appointments', async (_req, res) => {
  const appointments = await prisma.appointment.findMany({
    include: { service: true },
    orderBy: { createdAt: 'desc' },
  })
  res.json(appointments)
})

router.get('/appointments/:id', async (req, res) => {
  const appointment = await prisma.appointment.findUnique({
    where: { id: req.params.id },
    include: { service: true },
  })
  if (!appointment) return res.status(404).json({ error: 'Appointment not found' })
  res.json(appointment)
})

const patchSchema = z.object({
  status: z.enum(['confirmed', 'cancelled', 'rescheduled']).optional(),
  slotStart: z.string().datetime().optional(),
  slotEnd: z.string().datetime().optional(),
})

router.patch('/appointments/:id', async (req, res) => {
  const parse = patchSchema.safeParse(req.body)
  if (!parse.success) {
    return res.status(400).json({ error: 'Invalid update data' })
  }
  const updates = parse.data

  const existing = await prisma.appointment.findUnique({ where: { id: req.params.id } })
  if (!existing) return res.status(404).json({ error: 'Appointment not found' })

  if (updates.slotStart || updates.slotEnd) {
    const start = updates.slotStart ? new Date(updates.slotStart) : existing.slotStart
    const end = updates.slotEnd ? new Date(updates.slotEnd) : existing.slotEnd
    if (end <= start) return res.status(400).json({ error: 'slotEnd must be after slotStart' })

    const conflict = await prisma.appointment.findFirst({
      where: {
        id: { not: existing.id },
        serviceId: existing.serviceId,
        status: { not: 'cancelled' },
        slotStart: { lt: end },
        slotEnd: { gt: start },
      },
    })
    if (conflict) {
      return res.status(409).json({ error: 'This time slot is already booked.' })
    }
    updates.slotStart = start.toISOString()
    updates.slotEnd = end.toISOString()
  }

  const appointment = await prisma.appointment.update({
    where: { id: req.params.id },
    data: updates,
    include: { service: true },
  })
  res.json(appointment)
})

router.delete('/appointments/:id', async (req, res) => {
  const existing = await prisma.appointment.findUnique({ where: { id: req.params.id } })
  if (!existing) return res.status(404).json({ error: 'Appointment not found' })

  const appointment = await prisma.appointment.update({
    where: { id: req.params.id },
    data: { status: 'cancelled' },
    include: { service: true },
  })
  res.json(appointment)
})

export default router
