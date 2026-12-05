import { Router } from 'express'
import { createInitialState, step, type ConversationState } from '../lib/conversation'
import { createAppointment, getAvailableSlots, serviceIdForAppliance, validateCoverage } from '../lib/booking'
import { prisma } from '../lib/prisma'

const router = Router()

interface ChatBody {
  message?: string
  state?: ConversationState
}

function ensureContext(state: ConversationState) {
  state.context = state.context || {}
  return state.context
}

router.post('/chat', async (req, res) => {
  const { message, state: incoming } = req.body as ChatBody
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'message is required' })
  }

  let state = incoming ? { ...incoming } : createInitialState()
  const ctx = ensureContext(state)

  // Seed read-only context the engine may render
  if (!ctx.services) {
    ctx.services = await prisma.service.findMany({ where: { active: true } })
  }
  if (!ctx.areas) {
    ctx.areas = await prisma.serviceArea.findMany({ where: { active: true } })
  }

  let result = step(message, state)

  // Resolve backend actions triggered by the conversation engine.
  // The engine never touches the DB; we perform actions here and feed results back.
  for (let i = 0; i < 8; i++) {
    state = result.state
    if (!result.action) break

    if (result.action === 'checkCoverage') {
      const pc = state.data.postalCode!
      const { covered, area } = await validateCoverage(pc)
      ctx.covered = covered
      ctx.area = area?.name || null
      result = step('', state)
    } else if (result.action === 'fetchAvailability') {
      const date = state.data.preferredDate
      const serviceId = state.data.serviceId || serviceIdForAppliance(state.data.applianceType)
      if (serviceId && date) {
        ctx.slots = await getAvailableSlots(serviceId, date)
        state.data.serviceId = serviceId
      }
      result = step('', state)
    } else if (result.action === 'createBooking') {
      try {
        const appt = await createAppointment({
          customerName: state.data.customerName!,
          customerPhone: state.data.customerPhone!,
          customerEmail: state.data.customerEmail || null,
          address: state.data.address!,
          postalCode: state.data.postalCode!,
          applianceType: state.data.applianceType!,
          applianceBrand: state.data.applianceBrand || null,
          symptoms: state.data.symptoms!,
          serviceId: state.data.serviceId!,
          slotStart: state.data.selectedSlot!.start,
          slotEnd: state.data.selectedSlot!.end,
        })
        state.data.reference = appt.reference
        state.data.selectedSlot = {
          serviceId: state.data.serviceId!,
          start: appt.slotStart.toISOString(),
          end: appt.slotEnd.toISOString(),
          label: appt.slotStart.toLocaleString(undefined, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          }),
        }
        // Booking persisted successfully — only now mark the conversation done.
        state.stage = 'done'
        result = step('', state)
      } catch (err: any) {
        return res.status(409).json({
          error: err.message || 'Booking failed. Please try a different slot.',
          state,
        })
      }
    } else if (result.action === 'handoff') {
      const handoff = await prisma.handoff.create({
        data: {
          id: crypto.randomUUID(),
          name: state.data.customerName || null,
          phone: state.data.customerPhone || null,
          reason: state.data.symptoms || 'Customer requested human assistance',
          status: 'open',
        },
      })
      result = {
        ...result,
        response: `Handoff request submitted (reference: ${handoff.id}). A team member will contact you shortly.`,
      }
      break
    }
  }

  res.json({
    response: result.response,
    state,
    context: ctx,
  })
})

export default router
