import { Router } from 'express'

const router = Router()

router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'repairrelay-server',
    time: new Date().toISOString(),
    demoMode: process.env.DEMO_MODE !== 'false',
  })
})

export default router
