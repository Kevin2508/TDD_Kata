import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
    };
  };
  let jwtService: { signAsync: jest.Mock };

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };
    jwtService = {
      signAsync: jest.fn().mockResolvedValue('signed.jwt.token'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('creates a USER with hashed password, normalized email, and returns accessToken without passwordHash', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(async ({ data }) => ({
        id: 'user-1',
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        role: data.role,
        createdAt: new Date(),
        updatedAt: new Date(),
      }));

      const result = await service.register({
        name: 'Alice Wonder',
        email: '  Alice@Example.com ',
        password: 'StrongPassword123',
      });

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'alice@example.com' },
      });

      const createArg = prisma.user.create.mock.calls[0][0].data;
      expect(createArg.email).toBe('alice@example.com');
      expect(createArg.role).toBe(Role.USER);
      expect(createArg.passwordHash).not.toBe('StrongPassword123');
      expect(await bcrypt.compare('StrongPassword123', createArg.passwordHash)).toBe(true);

      expect(result).toEqual({
        accessToken: 'signed.jwt.token',
        user: {
          id: 'user-1',
          name: 'Alice Wonder',
          email: 'alice@example.com',
          role: Role.USER,
        },
      });
      expect((result.user as Record<string, unknown>).passwordHash).toBeUndefined();
    });

    it('throws ConflictException when email already exists', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'existing-user',
        email: 'alice@example.com',
      });

      await expect(
        service.register({
          name: 'Alice',
          email: 'alice@example.com',
          password: 'Password123',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('returns accessToken and safe user for valid credentials', async () => {
      const passwordHash = await bcrypt.hash('Password123', 10);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        passwordHash,
        role: Role.USER,
      });

      const result = await service.login({
        email: 'ALICE@example.com',
        password: 'Password123',
      });

      expect(result).toEqual({
        accessToken: 'signed.jwt.token',
        user: {
          id: 'user-1',
          name: 'Alice',
          email: 'alice@example.com',
          role: Role.USER,
        },
      });
      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 'user-1',
        email: 'alice@example.com',
        role: Role.USER,
      });
    });

    it('throws UnauthorizedException if user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({
          email: 'nobody@example.com',
          password: 'Password123',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException if password is invalid', async () => {
      const passwordHash = await bcrypt.hash('CorrectPassword', 10);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        passwordHash,
        role: Role.USER,
      });

      await expect(
        service.login({
          email: 'alice@example.com',
          password: 'WrongPassword',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
