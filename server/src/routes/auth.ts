/**
 * Authentication routes: register, login, current user.
 * Passwords are hashed with bcrypt. Sessions use JWT.
 */

import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import {
  hashPassword,
  comparePassword,
  signToken,
  AuthUser,
  requireAuth,
  requireRole,
} from '../lib/auth'

const router = Router()

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(2),
  role: z.enum(['CUSTOMER', 'REPAIRMAN']).default('CUSTOMER'),
  phone: z.string().optional(),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

function userToAuthUser(u: any): AuthUser {
  return { id: u.id, email: u.email, name: u.name, role: u.role }
}

router.post('/auth/register', async (req, res) => {
  const parse = registerSchema.safeParse(req.body)
  if (!parse.success) {
    return res.status(400).json({ error: 'Invalid registration data', details: parse.error.flatten().fieldErrors })
  }
  const { email, password, name, role, phone } = parse.data

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return res.status(409).json({ error: 'Email already registered' })
  }

  const user = await prisma.user.create({
    data: {
      id: crypto.randomUUID(),
      email,
      passwordHash: hashPassword(password),
      name,
      role,
      phone: phone || null,
    },
    select: { id: true, email: true, name: true, role: true },
  })

  // Create role-specific profile
  if (role === 'CUSTOMER') {
    await prisma.customerProfile.create({
      data: { id: crypto.randomUUID(), userId: user.id },
    })
  } else if (role === 'REPAIRMAN') {
    await prisma.repairmanProfile.create({
      data: {
        id: crypto.randomUUID(),
        userId: user.id,
        specialties: '',
        localities: '',
        availability: '',
        isApproved: false,
      },
    })
  }

  const token = signToken(userToAuthUser(user))
  res.status(201).json({ user, token })
})

router.post('/auth/login', async (req, res) => {
  const parse = loginSchema.safeParse(req.body)
  if (!parse.success) {
    return res.status(400).json({ error: 'Invalid login data' })
  }
  const { email, password } = parse.data

  const user = await prisma.user.findUnique({ where: { email } })
  if (!user || !user.isActive) {
    return res.status(401).json({ error: 'Invalid credentials or inactive account' })
  }

  const valid = comparePassword(password, user.passwordHash)
  if (!valid) {
    return res.status(401).json({ error: 'Invalid credentials' })
  }

  const token = signToken(userToAuthUser(user))
  res.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
    token,
  })
})

router.get('/auth/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    include: {
      customer: true,
      repairman: true,
    },
  })
  if (!user) {
    return res.status(404).json({ error: 'User not found' })
  }
  const { passwordHash, ...userWithoutPassword } = user
  res.json(userWithoutPassword)
})

export default router
