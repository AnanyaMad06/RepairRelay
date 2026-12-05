/**
 * Authentication utilities — password hashing, JWT signing/verification,
 * and Express middleware for role-based access control.
 */

import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { Request, Response, NextFunction } from 'express'
import { prisma } from './prisma'

const JWT_SECRET = process.env.JWT_SECRET || 'repairrelay-dev-secret-change-in-production'
const JWT_EXPIRES_IN = '7d'

export interface AuthUser {
  id: string
  email: string
  name: string
  role: string
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10)
}

export function comparePassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash)
}

export function signToken(user: AuthUser): string {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  )
}

export function verifyToken(token: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET) as AuthUser
    return payload
  } catch {
    return null
  }
}

export function getTokenFromHeader(req: Request): string | null {
  const auth = req.headers.authorization
  if (!auth || !auth.startsWith('Bearer ')) return null
  return auth.slice(7)
}

/**
 * Middleware: requires a valid JWT. Sets req.user.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = getTokenFromHeader(req)
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' })
  }
  const user = verifyToken(token)
  if (!user) {
    return res.status(401).json({ error: 'Invalid or expired token' })
  }
  req.user = user
  next()
}

/**
 * Middleware: requires one of the specified roles.
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' })
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' })
    }
    next()
  }
}

/**
 * Attach user from token if present (optional auth). Does not reject.
 */
export function optionalAuth(req: Request, res: Response, next: NextFunction) {
  const token = getTokenFromHeader(req)
  if (token) {
    const user = verifyToken(token)
    if (user) req.user = user
  }
  next()
}

export async function getUserById(id: string) {
  return prisma.user.findUnique({ where: { id } })
}

export async function getUserByEmail(email: string) {
  return prisma.user.findUnique({ where: { email } })
}

/**
 * Strip sensitive fields from a user object before sending to client.
 */
export function sanitizeUser(u: any): any {
  if (!u) return u
  const { passwordHash, ...rest } = u
  return rest
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser
    }
  }
}
