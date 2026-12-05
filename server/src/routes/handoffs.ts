import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { z } from 'zod'

const router = Router()

const schema = z.object({
  name: z.string().min(1).optional(),
  phone: z.string().min(1).optional(),
  email: z.string().email().optional().nullable(),
  reason: z.string().min(1),
})

router.post('/handoffs', async (req, res) => {
  const parse = schema.safeParse(req.body)
  if (!parse.success) {
    return res.status(400).json({ error: 'name, phone, and reason are required' })
  }
  const handoff = await prisma.handoff.create({
    data: {
      id: crypto.randomUUID(),
      name: parse.data.name || null,
      phone: parse.data.phone || null,
      email: parse.data.email || null,
      reason: parse.data.reason,
      status: 'open',
    },
  })
  res.status(201).json(handoff)
})

export default router
