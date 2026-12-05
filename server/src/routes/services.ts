import { Router } from 'express'
import { prisma } from '../lib/prisma'

const router = Router()

router.get('/services', async (_req, res) => {
  const services = await prisma.service.findMany({
    where: { active: true },
    orderBy: { name: 'asc' },
  })
  res.json(services)
})

export default router
