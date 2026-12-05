import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  // Deterministic seed data. Ids are stable so re-seeding is reproducible.
  const services = [
    { id: 'svc_1', name: 'Washing Machine Repair', description: 'Front-load and top-load washing machines', active: true },
    { id: 'svc_2', name: 'Refrigerator Repair', description: 'Fridges and freezers', active: true },
    { id: 'svc_3', name: 'Dishwasher Repair', description: 'Built-in and portable dishwashers', active: true },
    { id: 'svc_4', name: 'Dryer Repair', description: 'Clothes dryers', active: true },
    { id: 'svc_5', name: 'Oven / Stove Repair', description: 'Ranges, ovens, and cooktops', active: true },
  ]

  const areas = [
    { id: 'area_1', name: 'Downtown', postalCodes: '10001,10002,10003', active: true },
    { id: 'area_2', name: 'Midtown', postalCodes: '10010,10011,10012', active: true },
    { id: 'area_3', name: 'Uptown', postalCodes: '10025,10026,10027', active: true },
    { id: 'area_4', name: 'Brooklyn North', postalCodes: '11201,11205,11215', active: true },
  ]

  for (const s of services) {
    await prisma.service.upsert({ where: { id: s.id }, update: {}, create: s })
  }
  for (const a of areas) {
    await prisma.serviceArea.upsert({ where: { id: a.id }, update: {}, create: a })
  }

  // Deterministic seed appointments: a small handful so the admin dashboard has
  // data to show, while leaving most slots open for customers to book.
  const now = new Date()
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  const seedAppointments = [
    { serviceId: 'svc_1', dayOffset: 0, hour: 10, minute: 0 }, // today 10:00 washing machine
    { serviceId: 'svc_2', dayOffset: 0, hour: 14, minute: 30 }, // today 14:30 refrigerator
    { serviceId: 'svc_1', dayOffset: 1, hour: 9, minute: 30 },  // tomorrow 09:30 washing machine
    { serviceId: 'svc_3', dayOffset: 1, hour: 11, minute: 0 },  // tomorrow 11:00 dishwasher
    { serviceId: 'svc_1', dayOffset: 2, hour: 15, minute: 0 },  // day after 15:00 washing machine
  ]

  for (const s of seedAppointments) {
    const dayStart = new Date(base.getTime() + s.dayOffset * 24 * 60 * 60 * 1000)
    const start = new Date(dayStart.getTime() + s.hour * 60 * 60 * 1000 + s.minute * 60 * 1000)
    const end = new Date(start.getTime() + 30 * 60 * 1000)
    const reference = `RR-${start.toISOString().slice(0, 10).replace(/-/g, '')}-${s.serviceId.slice(-1)}-SEED`
    await prisma.appointment.upsert({
      where: { reference },
      update: {},
      create: {
        id: `seed_${reference}`,
        reference,
        customerName: 'Seed Customer',
        customerPhone: '555-0100',
        address: '123 Seed St',
        postalCode: '10001',
        applianceType: 'Washing Machine',
        symptoms: 'Seed appointment',
        serviceId: s.serviceId,
        slotStart: start,
        slotEnd: end,
        status: 'confirmed',
      },
    })
  }

  console.log('Seed complete')
}

main().catch((e) => { console.error(e); process.exit(1) }).finally(async () => { await prisma.$disconnect() })
