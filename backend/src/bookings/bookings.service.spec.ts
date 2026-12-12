import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { BookingStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BookingsService } from './bookings.service';

const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
const pastDate = new Date(Date.now() - 60 * 60 * 1000);

const makeEvent = (overrides: Record<string, unknown> = {}) => ({
  id: 'evt-1',
  eventCode: 'LIVE-01',
  name: 'Live Concert',
  venue: 'Main Arena',
  category: 'concert',
  eventDateTime: futureDate,
  ticketPrice: new Prisma.Decimal('49.50'),
  seatsAvailable: 10,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const makeBooking = (overrides: Record<string, unknown> = {}) => ({
  id: 'bkg-1',
  userId: 'user-1',
  eventId: 'evt-1',
  tickets: 2,
  totalPrice: new Prisma.Decimal('99.00'),
  status: BookingStatus.CONFIRMED,
  bookedAt: new Date(),
  cancelledAt: null,
  event: makeEvent(),
  ...overrides,
});

describe('BookingsService', () => {
  let service: BookingsService;
  let prisma: {
    event: {
      findUnique: jest.Mock;
      updateMany: jest.Mock;
      update: jest.Mock;
    };
    booking: {
      create: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      event: {
        findUnique: jest.fn(),
        updateMany: jest.fn(),
        update: jest.fn(),
      },
      booking: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    prisma.$transaction.mockImplementation(
      async (cb: (tx: typeof prisma) => unknown) => cb(prisma),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<BookingsService>(BookingsService);
  });

  describe('bookEvent', () => {
    it('books tickets atomically, computes totalPrice snapshot, and decrements seatsAvailable', async () => {
      prisma.event.findUnique.mockResolvedValue(
        makeEvent({ ticketPrice: new Prisma.Decimal('49.50'), seatsAvailable: 10 }),
      );
      prisma.event.updateMany.mockResolvedValue({ count: 1 });
      prisma.booking.create.mockResolvedValue(
        makeBooking({
          tickets: 3,
          totalPrice: new Prisma.Decimal('148.50'),
          status: BookingStatus.CONFIRMED,
        }),
      );

      const booking = await service.bookEvent('user-1', 'evt-1', { tickets: 3 });

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.event.updateMany).toHaveBeenCalledWith({
        where: { id: 'evt-1', seatsAvailable: { gte: 3 } },
        data: { seatsAvailable: { decrement: 3 } },
      });
      expect(prisma.booking.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            eventId: 'evt-1',
            tickets: 3,
            status: BookingStatus.CONFIRMED,
          }),
        }),
      );
      expect(booking.totalPrice).toBe(148.5);
    });

    it('throws NotFoundException when event does not exist', async () => {
      prisma.event.findUnique.mockResolvedValue(null);

      await expect(
        service.bookEvent('user-1', 'missing-evt', { tickets: 1 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects booking for past or already started events', async () => {
      prisma.event.findUnique.mockResolvedValue(
        makeEvent({ eventDateTime: pastDate }),
      );

      await expect(
        service.bookEvent('user-1', 'evt-1', { tickets: 1 }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.event.updateMany).not.toHaveBeenCalled();
    });

    it('rejects booking when requested tickets exceed seatsAvailable', async () => {
      prisma.event.findUnique.mockResolvedValue(makeEvent({ seatsAvailable: 2 }));

      await expect(
        service.bookEvent('user-1', 'evt-1', { tickets: 5 }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it('throws ConflictException when concurrent updateMany affects 0 rows', async () => {
      prisma.event.findUnique.mockResolvedValue(makeEvent({ seatsAvailable: 5 }));
      prisma.event.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.bookEvent('user-1', 'evt-1', { tickets: 4 }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });
  });

  describe('cancelBooking', () => {
    it('cancels booking for owner before event starts and restores seats', async () => {
      prisma.booking.findUnique
        .mockResolvedValueOnce(makeBooking({ userId: 'user-1', tickets: 2 }))
        .mockResolvedValueOnce(
          makeBooking({
            userId: 'user-1',
            tickets: 2,
            status: BookingStatus.CANCELLED,
            cancelledAt: new Date(),
          }),
        );
      prisma.booking.updateMany.mockResolvedValue({ count: 1 });
      prisma.event.update.mockResolvedValue(makeEvent({ seatsAvailable: 12 }));

      const cancelled = await service.cancelBooking('user-1', 'bkg-1');

      expect(prisma.booking.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'bkg-1', status: BookingStatus.CONFIRMED },
          data: expect.objectContaining({ status: BookingStatus.CANCELLED }),
        }),
      );
      expect(prisma.event.update).toHaveBeenCalledWith({
        where: { id: 'evt-1' },
        data: { seatsAvailable: { increment: 2 } },
      });
      expect(cancelled.status).toBe(BookingStatus.CANCELLED);
    });

    it('throws ForbiddenException when another user attempts to cancel', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({ userId: 'owner-user' }),
      );

      await expect(
        service.cancelBooking('other-user', 'bkg-1'),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.event.update).not.toHaveBeenCalled();
    });

    it('throws ConflictException when booking is already cancelled', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({ status: BookingStatus.CANCELLED }),
      );

      await expect(
        service.cancelBooking('user-1', 'bkg-1'),
      ).rejects.toThrow(ConflictException);
      expect(prisma.event.update).not.toHaveBeenCalled();
    });

    it('throws BadRequestException when event has already started', async () => {
      prisma.booking.findUnique.mockResolvedValue(
        makeBooking({ event: makeEvent({ eventDateTime: pastDate }) }),
      );

      await expect(
        service.cancelBooking('user-1', 'bkg-1'),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.event.update).not.toHaveBeenCalled();
    });
  });
});
