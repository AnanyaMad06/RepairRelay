import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import { errorHandler, notFound } from './middleware/error'

dotenv.config()

import healthRouter from './routes/health'
import servicesRouter from './routes/services'
import coverageRouter from './routes/coverage'
import appointmentsRouter from './routes/appointments'
import handoffsRouter from './routes/handoffs'
import serviceRequestsRouter from './routes/service-requests'
import chatRouter from './routes/chat'
import authRouter from './routes/auth'

const app = express()
const PORT = process.env.PORT || 4000

app.use(cors())
app.use(express.json())

app.use('/api', healthRouter)
app.use('/api', servicesRouter)
app.use('/api', coverageRouter)
app.use('/api', appointmentsRouter)
app.use('/api', handoffsRouter)
app.use('/api', chatRouter)
app.use('/api', authRouter)
app.use('/api', serviceRequestsRouter)

app.use(notFound)
app.use(errorHandler)

app.listen(PORT, () => {
  console.log(`RepairRelay server listening on http://localhost:${PORT}`)
})
