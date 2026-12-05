import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { z } from 'zod'

const router = Router()

const checkSchema = z.object({
  postalCode: z.string().min(1),
})

router.post('/coverage/check', async (req, res) => {
  const parse = checkSchema.safeParse(req.body)
  if (!parse.success) {
    return res.status(400).json({ error: 'postalCode is required' })
  }

  const { postalCode } = parse.data

  const areas = await prisma.serviceArea.findMany({ where: { active: true } })

  const area = areas.find((a) => {
    const codes = a.postalCodes.split(',').map((c) => c.trim())
    return codes.includes(postalCode)
  })

  res.json({
    postalCode,
    covered: Boolean(area),
    area: area || null,
  })
})

export default router
