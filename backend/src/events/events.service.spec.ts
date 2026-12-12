import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventsService } from './events.service';

const makeEventRecord = (overrides: Record<string, unknown> = {}) => ({
  id: 'evt-uuid-1',
  eventCode: 'CONF-2027-01',
  name: 'Tech Summit 2027',
  venue: 'Convention Center',
  category: 'conference',
  eventDateTime: new Date('2027-05-10T10:00:00.000Z'),
  ticketPrice: new Prisma.Decimal('99.50'),
  seatsAvailable: 120,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-01T00:00:00.000Z'),
  ...overrides,
});

describe('EventsService', () => {
  let service: EventsService;
  let prisma: {
    event: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      event: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation(async (cb: (tx: typeof prisma) => unknown) =>
      cb(prisma),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EventsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<EventsService>(EventsService);
  });

  describe('create', () => {
    it('creates an event with numeric ticketPrice when eventCode is unique', async () => {
      prisma.event.findFirst.mockResolvedValue(null);
      prisma.event.create.mockResolvedValue(makeEventRecord());

      const created = await service.create({
        eventCode: ' CONF-2027-01 ',
        name: 'Tech Summit 2027',
        venue: 'Convention Center',
        category: 'conference',
        eventDateTime: '2027-05-10T10:00:00.000Z',
        ticketPrice: 99.5,
        seatsAvailable: 120,
      });

      expect(created.ticketPrice).toBe(99.5);
      expect(created.eventCode).toBe('CONF-2027-01');
      expect(prisma.event.create).toHaveBeenCalled();
    });

    it('rejects duplicate eventCode with ConflictException', async () => {
      prisma.event.findFirst.mockResolvedValue(makeEventRecord());

      await expect(
        service.create({
          eventCode: 'conf-2027-01',
          name: 'Another Summit',
          venue: 'Hall B',
          category: 'conference',
          eventDateTime: '2027-06-10T10:00:00.000Z',
          ticketPrice: 50,
          seatsAvailable: 50,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('search', () => {
    it('builds Prisma filters for name, venue, category, date range, and price range', async () => {
      prisma.event.findMany.mockResolvedValue([makeEventRecord()]);

      const results = await service.search({
        name: 'Tech',
        venue: 'Convention',
        category: 'conference',
        startDate: '2027-05-01T00:00:00.000Z',
        endDate: '2027-05-31T23:59:59.000Z',
        minPrice: 50,
        maxPrice: 150,
      });

      expect(results).toHaveLength(1);
      expect(results[0].ticketPrice).toBe(99.5);
      expect(prisma.event.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            name: { contains: 'Tech', mode: 'insensitive' },
            venue: { contains: 'Convention', mode: 'insensitive' },
            category: { equals: 'conference', mode: 'insensitive' },
          }),
          orderBy: { eventDateTime: 'asc' },
        }),
      );
    });

    it('throws BadRequestException when minPrice exceeds maxPrice', async () => {
      await expect(
        service.search({ minPrice: 200, maxPrice: 100 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    it('throws NotFoundException when updating a missing event', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        service.update('missing-id', { name: 'Updated' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects duplicate eventCode belonging to another event', async () => {
      prisma.event.findUnique.mockResolvedValue(makeEventRecord({ id: 'evt-1' }));
      prisma.event.findFirst.mockResolvedValue(
        makeEventRecord({ id: 'evt-2', eventCode: 'TAKEN-01' }),
      );

      await expect(
        service.update('evt-1', { eventCode: 'TAKEN-01' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('addSeats', () => {
    it('atomically increments seatsAvailable inside a transaction', async () => {
      prisma.event.findUnique.mockResolvedValue(
        makeEventRecord({ seatsAvailable: 20 }),
      );
      prisma.event.update.mockResolvedValue(
        makeEventRecord({ seatsAvailable: 70 }),
      );

      const updated = await service.addSeats('evt-uuid-1', { seats: 50 });

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: 'evt-uuid-1' },
        data: { seatsAvailable: { increment: 50 } },
      });
      expect(updated.seatsAvailable).toBe(70);
    });

    it('throws NotFoundException if event does not exist', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        service.addSeats('missing-id', { seats: 10 }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('throws NotFoundException when deleting a missing event', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(service.remove('missing-id')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
