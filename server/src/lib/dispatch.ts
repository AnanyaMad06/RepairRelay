/**
 * Repairman dispatch logic.
 *
 * Deterministic matching of service requests to eligible repairmen based on:
 *   - Required specialty match
 *   - Service locality (postal code) match
 *   - Repairman availability (not on another job at that time)
 *   - Appointment conflict prevention
 *   - Approved + active status
 *
 * Returns a ranked list of eligible repairmen. No randomness.
 */

import { prisma } from './prisma'
import { getAvailableSlots } from './booking'

export interface EligibleRepairman {
  id: string
  userId: string
  name: string
  specialties: string[]
  localities: string[]
  rating: number
  totalJobs: number
  score: number
  matchReasons: string[]
}

export interface DispatchResult {
  eligible: EligibleRepairman[]
  assignedRepairmanId: string | null
}

/**
 * Parse comma-separated string into trimmed array.
 */
function csvList(value?: string | null): string[] {
  if (!value) return []
  return value.split(',').map((s) => s.trim()).filter(Boolean)
}

/**
 * Score a repairman for a given request. Higher = better match.
 * Deterministic: specialty match (40), locality match (30), rating (20),
 * experience (10).
 */
function scoreRepairman(
  r: any,
  requestSpecialty: string,
  requestPostalCode: string,
): { score: number; reasons: string[] } {
  const specialties = csvList(r.specialties)
  const localities = csvList(r.localities)
  const reasons: string[] = []
  let score = 0

  const specialtyMatch = specialties.includes(requestSpecialty)
  if (specialtyMatch) {
    score += 40
    reasons.push(`specialty: ${requestSpecialty}`)
  } else {
    // partial: any overlapping word
    const overlap = specialties.some((s) =>
      requestSpecialty.toLowerCase().includes(s.toLowerCase()) ||
      s.toLowerCase().includes(requestSpecialty.toLowerCase()),
    )
    if (overlap) {
      score += 15
      reasons.push(`related specialty`)
    }
  }

  const localityMatch = localities.includes(requestPostalCode)
  if (localityMatch) {
    score += 30
    reasons.push(`locality: ${requestPostalCode}`)
  }

  // Rating: 0-5 mapped to 0-20 points
  const ratingPoints = Math.min(20, Math.round((Number(r.rating || 0) / 5) * 20))
  score += ratingPoints
  if (ratingPoints > 0) reasons.push(`rating: ${r.rating}`)

  // Experience: 0-10 years mapped to 0-10 points
  const expPoints = Math.min(10, Number(r.experienceYears || 0))
  score += expPoints
  if (expPoints > 0) reasons.push(`experience: ${r.experienceYears} yrs`)

  return { score, reasons }
}

/**
 * Check if a repairman has a conflicting appointment at the given time.
 * We check the Appointment table (existing bookings) keyed by serviceId.
 * Since repairman-specific assignments are tracked in RepairmanAssignment,
 * we also check those for accepted/in-progress jobs.
 */
async function hasRepairmanConflict(
  repairmanId: string,
  start: Date,
  end: Date,
): Promise<boolean> {
  // Conflict via accepted assignments that link to appointments
  const assignments = await prisma.repairmanAssignment.findMany({
    where: {
      repairmanId,
      status: { in: ['accepted', 'in_progress'] },
      serviceRequest: {
        appointment: {
          slotStart: { lt: end },
          slotEnd: { gt: start },
        },
      },
    },
  })
  if (assignments.length > 0) return true

  return false
}

/**
 * Find eligible repairmen for a service request.
 * Optionally takes a preferred slot to check availability.
 */
export async function findEligibleRepairmen(
  request: {
    specialty: string
    postalCode: string
    preferredSlotStart?: string
    preferredSlotEnd?: string
  },
): Promise<EligibleRepairman[]> {
  const repairmen = await prisma.repairmanProfile.findMany({
    include: { user: true },
    where: {
      isApproved: true,
      isActive: true,
      user: { isActive: true },
    },
  })

  const eligible: EligibleRepairman[] = []

  const start = request.preferredSlotStart
    ? new Date(request.preferredSlotStart)
    : null
  const end = request.preferredSlotEnd ? new Date(request.preferredSlotEnd) : null

  for (const r of repairmen) {
    // Must match specialty or have related specialty
    const specialties = csvList(r.specialties)
    const specialtyMatch = specialties.some((s) =>
      s.toLowerCase() === request.specialty.toLowerCase() ||
      request.specialty.toLowerCase().includes(s.toLowerCase()) ||
      s.toLowerCase().includes(request.specialty.toLowerCase()),
    )
    if (!specialtyMatch) continue

    // Must serve the locality
    const localities = csvList(r.localities)
    if (!localities.includes(request.postalCode)) continue

    // Must not have a conflict at the preferred time
    if (start && end) {
      if (await hasRepairmanConflict(r.id, start, end)) continue
    }

    const { score, reasons } = scoreRepairman(
      r,
      request.specialty,
      request.postalCode,
    )

    eligible.push({
      id: r.id,
      userId: r.userId,
      name: r.user.name,
      specialties,
      localities,
      rating: Number(r.rating || 0),
      totalJobs: r.totalJobs,
      score,
      matchReasons: reasons,
    })
  }

  // Deterministic rank: score desc, then totalJobs desc, then name asc
  eligible.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (b.totalJobs !== a.totalJobs) return b.totalJobs - a.totalJobs
    return a.name.localeCompare(b.name)
  })

  return eligible
}

/**
 * Auto-assign the top eligible repairman to a service request.
 * Creates a RepairmanAssignment in 'pending' state (offered).
 * Returns the assignment or null if no one is eligible.
 */
export async function autoAssignRequest(
  serviceRequestId: string,
): Promise<{ assignment: any; repairman: any } | null> {
  const request = await prisma.serviceRequest.findUnique({
    where: { id: serviceRequestId },
  })
  if (!request) return null

  const eligible = await findEligibleRepairmen({
    specialty: request.specialty,
    postalCode: request.postalCode,
    preferredSlotStart: request.preferredSlotStart,
    preferredSlotEnd: request.preferredSlotEnd,
  })

  if (eligible.length === 0) return null

  const top = eligible[0]
  const repairman = await prisma.repairmanProfile.findUnique({
    where: { id: top.id },
    include: { user: true },
  })
  if (!repairman) return null

  // Check there's not already an assignment for this request
  const existing = await prisma.repairmanAssignment.findUnique({
    where: { serviceRequestId },
  })
  if (existing) return null

  const assignment = await prisma.repairmanAssignment.create({
    data: {
      id: crypto.randomUUID(),
      repairmanId: top.id,
      serviceRequestId,
      status: 'pending',
    },
  })

  // Update request status to ASSIGNED
  await prisma.serviceRequest.update({
    where: { id: serviceRequestId },
    data: { status: 'ASSIGNED' },
  })

  // Create notification for the repairman
  await prisma.notification.create({
    data: {
      id: crypto.randomUUID(),
      userId: repairman.userId,
      title: 'New service request',
      body: `A ${request.applianceType} repair request (${request.reference}) has been offered to you.`,
      type: 'assignment',
      data: JSON.stringify({
        serviceRequestId,
        reference: request.reference,
        specialty: request.specialty,
        address: request.address,
        postalCode: request.postalCode,
      }),
    },
  })

  return { assignment, repairman }
}

export async function getNotifications(userId: string) {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  })
}

export async function markNotificationRead(notificationId: string, userId: string) {
  return prisma.notification.update({
    where: { id: notificationId },
    data: { read: true },
  })
}
