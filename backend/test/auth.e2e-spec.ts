import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('AuthController (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /api/auth/register creates USER and returns JWT without passwordHash', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Test User',
        email: 'testuser@example.com',
        password: 'Password123',
      })
      .expect(201);

    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      name: 'Test User',
      email: 'testuser@example.com',
      role: 'USER',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('POST /api/auth/register rejects duplicate email with 409', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Test User',
        email: 'dup@example.com',
        password: 'Password123',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Test User 2',
        email: 'DUP@example.com',
        password: 'Password123',
      })
      .expect(409);
  });

  it('POST /api/auth/register rejects invalid payload with 400', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: '',
        email: 'not-an-email',
        password: '123',
      })
      .expect(400);
  });

  it('POST /api/auth/login authenticates valid user and rejects bad password', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Login User',
        email: 'login@example.com',
        password: 'SecretPassword1',
      })
      .expect(201);

    const okRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'login@example.com',
        password: 'SecretPassword1',
      })
      .expect(200);

    expect(okRes.body.accessToken).toEqual(expect.any(String));
    expect(okRes.body.user.email).toBe('login@example.com');

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'login@example.com',
        password: 'WrongPassword',
      })
      .expect(401);
  });
});
