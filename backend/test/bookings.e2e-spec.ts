import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, resetDatabase } from './test-app.helper';

describe('BookingsController (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let userToken: string;
  let otherUserToken: string;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);

    const adminPass = await bcrypt.hash('AdminPass123', 10);
    await prisma.user.create({
      data: {
        name: 'Admin',
        email: 'admin@example.com',
        passwordHash: adminPass,
        role: Role.ADMIN,
      },
    });

    const adminRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: 'AdminPass123' })
      .expect(200);
    adminToken = adminRes.body.accessToken;

    const u1 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Buyer One',
        email: 'buyer1@example.com',
        password: 'Password123',
      })
      .expect(201);
    userToken = u1.body.accessToken;

    const u2 = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Buyer Two',
        email: 'buyer2@example.com',
        password: 'Password123',
      })
      .expect(201);
    otherUserToken = u2.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('books tickets, stores totalPrice snapshot, validates invalid counts, and prevents booking past events', async () => {
    const futureEvent = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'BOOK-01',
        name: 'Future Gala',
        venue: 'Grand Hall',
        category: 'concert',
        eventDateTime: new Date(Date.now() + 86400000 * 5).toISOString(),
        ticketPrice: 40,
        seatsAvailable: 5,
      })
      .expect(201);

    const pastEvent = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PAST-01',
        name: 'Past Show',
        venue: 'Old Hall',
        category: 'theatre',
        eventDateTime: new Date(Date.now() - 86400000).toISOString(),
        ticketPrice: 25,
        seatsAvailable: 10,
      })
      .expect(201);

    // Invalid ticket counts
    await request(app.getHttpServer())
      .post(`/api/events/${futureEvent.body.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 0 })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/events/${futureEvent.body.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1.5 })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/events/${futureEvent.body.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 6 })
      .expect(400);

    // Past event cannot be booked
    await request(app.getHttpServer())
      .post(`/api/events/${pastEvent.body.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 })
      .expect(400);

    // Valid booking
    const bookRes = await request(app.getHttpServer())
      .post(`/api/events/${futureEvent.body.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 })
      .expect(201);

    expect(bookRes.body.tickets).toBe(3);
    expect(bookRes.body.totalPrice).toBe(120);
    expect(bookRes.body.status).toBe('CONFIRMED');

    const eventsRes = await request(app.getHttpServer())
      .get('/api/events')
      .expect(200);
    const updatedFuture = eventsRes.body.find(
      (e: { id: string }) => e.id === futureEvent.body.id,
    );
    expect(updatedFuture.seatsAvailable).toBe(2);
  });

  it('prevents overselling under concurrent booking requests', async () => {
    const eventRes = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'CONC-01',
        name: 'Limited Seats Show',
        venue: 'Small Club',
        category: 'concert',
        eventDateTime: new Date(Date.now() + 86400000 * 3).toISOString(),
        ticketPrice: 50,
        seatsAvailable: 5,
      })
      .expect(201);

    const eventId = eventRes.body.id;

    const [res1, res2] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 4 }),
      request(app.getHttpServer())
        .post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${otherUserToken}`)
        .send({ tickets: 4 }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses[0]).toBe(201);
    expect([400, 409]).toContain(statuses[1]);

    const afterEvents = await request(app.getHttpServer())
      .get('/api/events')
      .expect(200);
    expect(afterEvents.body[0].seatsAvailable).toBe(1);
  });

  it('lists my bookings, enforces owner-only cancellation, restores seats, and blocks double cancel', async () => {
    const eventRes = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'CANC-01',
        name: 'Tech Expo',
        venue: 'Expo Center',
        category: 'conference',
        eventDateTime: new Date(Date.now() + 86400000 * 4).toISOString(),
        ticketPrice: 100,
        seatsAvailable: 10,
      })
      .expect(201);

    const eventId = eventRes.body.id;

    const bookingRes = await request(app.getHttpServer())
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 4 })
      .expect(201);

    const bookingId = bookingRes.body.id;

    const myBookings = await request(app.getHttpServer())
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
    expect(myBookings.body).toHaveLength(1);
    expect(myBookings.body[0].id).toBe(bookingId);

    // Other user cannot cancel
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${otherUserToken}`)
      .expect(403);

    // Owner cancels
    const cancelRes = await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
    expect(cancelRes.body.status).toBe('CANCELLED');

    // Double cancel rejected
    await request(app.getHttpServer())
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(409);

    // Seats restored
    const eventsAfter = await request(app.getHttpServer())
      .get('/api/events')
      .expect(200);
    expect(eventsAfter.body[0].seatsAvailable).toBe(10);
  });
});
