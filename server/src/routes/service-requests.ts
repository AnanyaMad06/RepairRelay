/**
 * Service request routes.
 *
 * Customers create complaints/requests. The system matches them to eligible
 * repairmen via deterministic dispatch. Repairmen can accept/reject offers.
 */

import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import {
  findEligibleRepairmen,
  autoAssignRequest,
  getNotifications,
  markNotificationRead,
} from '../lib/dispatch'
import { requireAuth, requireRole, AuthUser, sanitizeUser } from '../lib/auth'

const router = Router()

const createRequestSchema = z.object({
  applianceType: z.string().min(1),
  applianceBrand: z.string().optional().nullable(),
  symptoms: z.string().min(1),
  specialty: z.string().min(1),
  postalCode: z.string().min(1),
  address: z.string().min(1),
  preferredDate: z.string().optional().nullable(),
  preferredSlotStart: z.string().optional().nullable(),
  preferredSlotEnd: z.string().optional().nullable(),
})

const acceptRejectSchema = z.object({
  status: z.enum(['accepted', 'rejected']),
})

// ---- Customer: create a service request ----
router.post(
  '/service-requests',
  requireAuth,
  requireRole('CUSTOMER'),
  async (req, res) => {
    const parse = createRequestSchema.safeParse(req.body)
    if (!parse.success) {
      return res.status(400).json({
        error: 'Invalid request data',
        details: parse.error.flatten().fieldErrors,
      })
    }
    const d = parse.data

    const reference = `SR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(Math.random() * 900) + 100}`

    const request = await prisma.serviceRequest.create({
      data: {
        id: crypto.randomUUID(),
        reference,
        customerId: req.user!.id,
        applianceType: d.applianceType,
        applianceBrand: d.applianceBrand || null,
        symptoms: d.symptoms,
        specialty: d.specialty,
        postalCode: d.postalCode,
        address: d.address,
        preferredDate: d.preferredDate || null,
        preferredSlotStart: d.preferredSlotStart || null,
        preferredSlotEnd: d.preferredSlotEnd || null,
        status: 'OPEN',
      },
      include: { customer: true },
    })

    // Create notification for the customer
    await prisma.notification.create({
      data: {
        id: crypto.randomUUID(),
        userId: req.user!.id,
        title: 'Service request submitted',
        body: `Your ${d.applianceType} repair request (${reference}) has been submitted.`,
        type: 'info',
        data: JSON.stringify({ serviceRequestId: request.id, reference }),
      },
    })

    // Attempt auto-dispatch
    const dispatch = await autoAssignRequest(request.id)

    res.status(201).json({
      request,
      dispatch: dispatch
        ? {
            offeredTo: dispatch.repairman.user.name,
            specialty: dispatch.repairman.specialties,
            matchReasons: dispatch.repairman.matchReasons,
          }
        : null,
    })
  },
)

// ---- Customer: list own requests ----
router.get(
  '/service-requests',
  requireAuth,
  requireRole('CUSTOMER'),
  async (req, res) => {
    const requests = await prisma.serviceRequest.findMany({
      where: { customerId: req.user!.id },
      include: {
        assignedRepairman: { include: { user: true } },
        appointment: true,
        assignments: { include: { repairman: { include: { user: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    })
    res.json(requests)
  },
)

// ---- Customer: get one request ----
router.get(
  '/service-requests/:id',
  requireAuth,
  requireRole('CUSTOMER'),
  async (req, res) => {
    const request = await prisma.serviceRequest.findUnique({
      where: { id: req.params.id },
      include: {
        assignedRepairman: { include: { user: true } },
        appointment: true,
        assignments: { include: { repairman: { include: { user: true } } } },
      },
    })
    if (!request) return res.status(404).json({ error: 'Request not found' })
    if (request.customerId !== req.user!.id) {
      return res.status(403).json({ error: 'Not your request' })
    }
    res.json(request)
  },
)

// ---- Customer: cancel own request ----
router.delete(
  '/service-requests/:id',
  requireAuth,
  requireRole('CUSTOMER'),
  async (req, res) => {
    const request = await prisma.serviceRequest.findUnique({
      where: { id: req.params.id },
    })
    if (!request) return res.status(404).json({ error: 'Request not found' })
    if (request.customerId !== req.user!.id) {
      return res.status(403).json({ error: 'Not your request' })
    }
    if (!['OPEN', 'ASSIGNED'].includes(request.status)) {
      return res.status(400).json({ error: 'Cannot cancel at this stage' })
    }

    // Reject any pending assignments
    await prisma.repairmanAssignment.updateMany({
      where: { serviceRequestId: req.params.id, status: 'pending' },
      data: { status: 'rejected', respondedAt: new Date() },
    })

    const updated = await prisma.serviceRequest.update({
      where: { id: req.params.id },
      data: { status: 'CANCELLED' },
    })
    res.json(updated)
  },
)

// ---- Repairman: list incoming eligible requests (not yet assigned) ----
router.get(
  '/repairman/requests/available',
  requireAuth,
  requireRole('REPAIRMAN'),
  async (req, res) => {
    const repairman = await prisma.repairmanProfile.findUnique({
      where: { userId: req.user!.id },
    })
    if (!repairman) {
      return res.status(404).json({ error: 'Repairman profile not found' })
    }

    const openRequests = await prisma.serviceRequest.findMany({
      where: { status: 'OPEN' },
      include: { customer: true },
      orderBy: { createdAt: 'desc' },
    })

    const specialties = repairman.specialties.split(',').map((s) => s.trim()).filter(Boolean)
    const localities = repairman.localities.split(',').map((s) => s.trim()).filter(Boolean)

    // Filter requests this repairman is eligible for
    const eligible = openRequests.filter((r) => {
      const specMatch = specialties.some((s) =>
        s.toLowerCase() === r.specialty.toLowerCase() ||
        r.specialty.toLowerCase().includes(s.toLowerCase()) ||
        s.toLowerCase().includes(r.specialty.toLowerCase()),
      )
      if (!specMatch) return false
      if (!localities.includes(r.postalCode)) return false
      return true
    })

    res.json(eligible)
  },
)

// ---- Repairman: list my assignments ----
router.get(
  '/repairman/assignments',
  requireAuth,
  requireRole('REPAIRMAN'),
  async (req, res) => {
    const repairman = await prisma.repairmanProfile.findUnique({
      where: { userId: req.user!.id },
    })
    if (!repairman) {
      return res.status(404).json({ error: 'Repairman profile not found' })
    }

    const assignments = await prisma.repairmanAssignment.findMany({
      where: { repairmanId: repairman.id },
      include: {
        serviceRequest: {
          include: { customer: true, appointment: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
    res.json(assignments)
  },
)

// ---- Repairman: accept or reject an offered assignment ----
router.patch(
  '/repairman/assignments/:id',
  requireAuth,
  requireRole('REPAIRMAN'),
  async (req, res) => {
    const parse = acceptRejectSchema.safeParse(req.body)
    if (!parse.success) {
      return res.status(400).json({ error: 'Invalid status' })
    }

    const repairman = await prisma.repairmanProfile.findUnique({
      where: { userId: req.user!.id },
      include: { user: true },
    })
    if (!repairman) {
      return res.status(404).json({ error: 'Repairman profile not found' })
    }

    const assignment = await prisma.repairmanAssignment.findUnique({
      where: { id: req.params.id },
      include: { serviceRequest: true },
    })
    if (!assignment) return res.status(404).json({ error: 'Assignment not found' })
    if (assignment.repairmanId !== repairman.id) {
      return res.status(403).json({ error: 'Not your assignment' })
    }
    if (assignment.status !== 'pending') {
      return res.status(400).json({ error: 'Already responded to' })
    }

    const updated = await prisma.repairmanAssignment.update({
      where: { id: req.params.id },
      data: {
        status: parse.data.status,
        respondedAt: new Date(),
      },
      include: { serviceRequest: true },
    })

    if (parse.data.status === 'accepted') {
      // Lock in the assignment: update service request
      await prisma.serviceRequest.update({
        where: { id: assignment.serviceRequestId },
        data: {
          status: 'ACCEPTED',
          assignedRepairmanId: repairman.id,
        },
      })

      // Notify customer
      await prisma.notification.create({
        id: crypto.randomUUID(),
        userId: assignment.serviceRequest.customerId,
        title: 'Repairman accepted your request',
        body: `${repairman.user.name} has accepted your service request (${assignment.serviceRequest.reference}).`,
        type: 'status_update',
        data: JSON.stringify({
          serviceRequestId: assignment.serviceRequestId,
          reference: assignment.serviceRequest.reference,
          repairmanId: repairman.id,
        }),
      })

      // Reject any other pending assignments for this request (shouldn't exist but be safe)
      await prisma.repairmanAssignment.updateMany({
        where: {
          serviceRequestId: assignment.serviceRequestId,
          id: { not: req.params.id },
          status: 'pending',
        },
        data: { status: 'rejected', respondedAt: new Date() },
      })
    } else {
      // Rejected: try next eligible repairman via auto-assign
      const next = await autoAssignRequest(assignment.serviceRequestId)
      if (!next) {
        // No more eligible repairmen, set back to OPEN
        await prisma.serviceRequest.update({
          where: { id: assignment.serviceRequestId },
          data: { status: 'OPEN' },
        })
      }
    }

    res.json(updated)
  },
)

// ---- Admin: list all requests ----
router.get(
  '/admin/service-requests',
  requireAuth,
  requireRole('ADMIN'),
  async (_req, res) => {
    const requests = await prisma.serviceRequest.findMany({
      include: {
        customer: true,
        assignedRepairman: { include: { user: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    res.json(requests)
  },
)

// ---- Admin: manually assign a repairman ----
router.post(
  '/admin/service-requests/:id/assign',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res) => {
    const { repairmanId } = z.object({ repairmanId: z.string() }).parse(req.body)

    const request = await prisma.serviceRequest.findUnique({
      where: { id: req.params.id },
    })
    if (!request) return res.status(404).json({ error: 'Request not found' })

    const repairman = await prisma.repairmanProfile.findUnique({
      where: { id: repairmanId },
      include: { user: true },
    })
    if (!repairman || !repairman.isApproved) {
      return res.status(400).json({ error: 'Repairman not found or not approved' })
    }

    // Remove existing pending assignments
    await prisma.repairmanAssignment.updateMany({
      where: { serviceRequestId: req.params.id, status: 'pending' },
      data: { status: 'rejected', respondedAt: new Date() },
    })

    const assignment = await prisma.repairmanAssignment.create({
      data: {
        id: crypto.randomUUID(),
        repairmanId,
        serviceRequestId: req.params.id,
        status: 'accepted',
        respondedAt: new Date(),
      },
    })

    await prisma.serviceRequest.update({
      where: { id: req.params.id },
      data: {
        status: 'ACCEPTED',
        assignedRepairmanId: repairmanId,
      },
    })

    // Notify both parties
    await prisma.notification.create({
      id: crypto.randomUUID(),
      userId: request.customerId,
      title: 'Repairman assigned',
      body: `${repairman.user.name} has been assigned to your request (${request.reference}).`,
      type: 'status_update',
      data: JSON.stringify({ serviceRequestId: request.id, repairmanId }),
    })
    await prisma.notification.create({
      id: crypto.randomUUID(),
      userId: repairman.userId,
      title: 'Service request assigned',
      body: `You have been assigned to ${request.applianceType} repair (${request.reference}).`,
      type: 'assignment',
      data: JSON.stringify({ serviceRequestId: request.id }),
    })

    res.json(assignment)
  },
)

// ---- Notifications ----
router.get(
  '/notifications',
  requireAuth,
  async (req, res) => {
    const notifications = await getNotifications(req.user!.id)
    res.json(notifications)
  },
)

router.patch(
  '/notifications/:id/read',
  requireAuth,
  async (req, res) => {
    await markNotificationRead(req.params.id, req.user!.id)
    res.json({ ok: true })
  },
)

export default router
