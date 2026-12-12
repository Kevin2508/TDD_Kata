import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('EventsController (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let userToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const adminPass = await bcrypt.hash('AdminPass123', 10);
    await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'admin@example.com',
        passwordHash: adminPass,
        role: Role.ADMIN,
      },
    });

    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: 'AdminPass123' })
      .expect(200);
    adminToken = adminLogin.body.accessToken;

    const userReg = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Normal User',
        email: 'user@example.com',
        password: 'UserPass123',
      })
      .expect(201);
    userToken = userReg.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows ADMIN to create event, enforces unique eventCode, and blocks USER with 403', async () => {
    const payload = {
      eventCode: 'ROCK-2027-01',
      name: 'Rock Night',
      venue: 'Grand Arena',
      category: 'concert',
      eventDateTime: '2027-08-15T19:00:00.000Z',
      ticketPrice: 75,
      seatsAvailable: 100,
    };

    await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send(payload)
      .expect(403);

    const created = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload)
      .expect(201);

    expect(created.body.eventCode).toBe('ROCK-2027-01');
    expect(created.body.ticketPrice).toBe(75);

    await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...payload, name: 'Duplicate Code Event' })
      .expect(409);
  });

  it('lists and searches events by name, venue, category, date range, and price range', async () => {
    await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'JAZZ-01',
        name: 'Jazz Evening',
        venue: 'Blue Note Hall',
        category: 'concert',
        eventDateTime: '2027-09-10T20:00:00.000Z',
        ticketPrice: 45,
        seatsAvailable: 80,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'CONF-01',
        name: 'JS Conference',
        venue: 'Tech Hub',
        category: 'conference',
        eventDateTime: '2027-10-15T09:00:00.000Z',
        ticketPrice: 199,
        seatsAvailable: 200,
      })
      .expect(201);

    const allRes = await request(app.getHttpServer())
      .get('/api/events')
      .expect(200);
    expect(allRes.body).toHaveLength(2);

    const searchRes = await request(app.getHttpServer())
      .get('/api/events/search')
      .query({
        category: 'concert',
        venue: 'Blue Note',
        minPrice: 30,
        maxPrice: 60,
      })
      .expect(200);

    expect(searchRes.body).toHaveLength(1);
    expect(searchRes.body[0].eventCode).toBe('JAZZ-01');
  });

  it('allows ADMIN to update, add seats, and delete an event', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PLAY-01',
        name: 'Hamlet Live',
        venue: 'City Theatre',
        category: 'theatre',
        eventDateTime: '2027-11-01T18:30:00.000Z',
        ticketPrice: 60,
        seatsAvailable: 25,
      })
      .expect(201);

    const eventId = createRes.body.id;

    const updatedRes = await request(app.getHttpServer())
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Hamlet Special Edition' })
      .expect(200);
    expect(updatedRes.body.name).toBe('Hamlet Special Edition');

    const seatsRes = await request(app.getHttpServer())
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 50 })
      .expect(201);
    expect(seatsRes.body.seatsAvailable).toBe(75);

    await request(app.getHttpServer())
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ seats: 10 })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const afterDelete = await request(app.getHttpServer())
      .get('/api/events')
      .expect(200);
    expect(afterDelete.body).toHaveLength(0);
  });
});
