import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';
  const userPassword = process.env.SEED_USER_PASSWORD ?? 'User@12345';

  const adminHash = await bcrypt.hash(adminPassword, 10);
  const userHash = await bcrypt.hash(userPassword, 10);

  await prisma.user.upsert({
    where: { email: 'admin@eventhub.local' },
    update: {},
    create: {
      name: 'EventHub Admin',
      email: 'admin@eventhub.local',
      passwordHash: adminHash,
      role: Role.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: 'demo@eventhub.local' },
    update: {},
    create: {
      name: 'Demo Attendee',
      email: 'demo@eventhub.local',
      passwordHash: userHash,
      role: Role.USER,
    },
  });

  const sampleEvents = [
    {
      eventCode: 'CONC-2027-01',
      name: 'Symphony Under the Stars',
      venue: 'Royal Philharmonic Pavilion',
      category: 'concert',
      eventDateTime: new Date('2027-06-18T19:30:00.000Z'),
      ticketPrice: 85.0,
      seatsAvailable: 120,
    },
    {
      eventCode: 'CONF-2027-02',
      name: 'Clean Code & TDD Summit',
      venue: 'Metro Convention Hall A',
      category: 'conference',
      eventDateTime: new Date('2027-07-22T09:00:00.000Z'),
      ticketPrice: 149.0,
      seatsAvailable: 250,
    },
    {
      eventCode: 'SPRT-2027-03',
      name: 'Champions Invitational Finals',
      venue: 'National Olympic Stadium',
      category: 'sports',
      eventDateTime: new Date('2027-08-14T17:00:00.000Z'),
      ticketPrice: 110.0,
      seatsAvailable: 45,
    },
    {
      eventCode: 'THTR-2027-04',
      name: 'The Tempest — Modern Stage',
      venue: 'Grand Civic Theatre',
      category: 'theatre',
      eventDateTime: new Date('2027-09-05T18:30:00.000Z'),
      ticketPrice: 60.0,
      seatsAvailable: 0,
    },
    {
      eventCode: 'CONC-2026-PAST',
      name: 'Acoustic Winter Showcase',
      venue: 'Riverside Hall',
      category: 'concert',
      eventDateTime: new Date('2026-01-15T19:00:00.000Z'),
      ticketPrice: 40.0,
      seatsAvailable: 30,
    },
  ];

  for (const event of sampleEvents) {
    await prisma.event.upsert({
      where: { eventCode: event.eventCode },
      update: {},
      create: event,
    });
  }

  console.log('Seeded admin, demo user, and 5 sample events.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
