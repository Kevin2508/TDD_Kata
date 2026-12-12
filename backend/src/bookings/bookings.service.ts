import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Booking, BookingStatus, Event, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BookTicketsDto } from './dto/book-tickets.dto';

export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: Date;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface BookingView {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: Date;
  cancelledAt: Date | null;
  event: BookingEventSummary;
}

type BookingWithEvent = Booking & { event: Event };

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async bookEvent(
    userId: string,
    eventId: string,
    dto: BookTicketsDto,
  ): Promise<BookingView> {
    const created = await this.prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) {
        throw new NotFoundException(`Event with id ${eventId} not found`);
      }

      this.assertEventInFuture(
        event.eventDateTime,
        'Cannot book tickets for a past or already started event',
      );

      if (dto.tickets > event.seatsAvailable) {
        throw new BadRequestException(
          `Requested ${dto.tickets} tickets, but only ${event.seatsAvailable} seats are available`,
        );
      }

      const decremented = await tx.event.updateMany({
        where: {
          id: eventId,
          seatsAvailable: { gte: dto.tickets },
        },
        data: {
          seatsAvailable: { decrement: dto.tickets },
        },
      });

      if (decremented.count === 0) {
        throw new ConflictException(
          'Insufficient seats available to complete booking',
        );
      }

      const totalPrice = new Prisma.Decimal(event.ticketPrice).mul(dto.tickets);

      return tx.booking.create({
        data: {
          userId,
          eventId,
          tickets: dto.tickets,
          totalPrice,
          status: BookingStatus.CONFIRMED,
        },
        include: { event: true },
      });
    });

    return this.toBookingView(created);
  }

  async findMyBookings(userId: string): Promise<BookingView[]> {
    const bookings = await this.prisma.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: { bookedAt: 'desc' },
    });

    return bookings.map((booking) => this.toBookingView(booking));
  }

  async cancelBooking(userId: string, bookingId: string): Promise<BookingView> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { event: true },
      });

      if (!booking) {
        throw new NotFoundException(`Booking with id ${bookingId} not found`);
      }

      if (booking.userId !== userId) {
        throw new ForbiddenException('You can only cancel your own bookings');
      }

      if (booking.status === BookingStatus.CANCELLED) {
        throw new ConflictException('Booking has already been cancelled');
      }

      this.assertEventInFuture(
        booking.event.eventDateTime,
        'Cannot cancel a booking after the event has started',
      );

      const transitioned = await tx.booking.updateMany({
        where: {
          id: bookingId,
          status: BookingStatus.CONFIRMED,
        },
        data: {
          status: BookingStatus.CANCELLED,
          cancelledAt: new Date(),
        },
      });

      if (transitioned.count === 0) {
        throw new ConflictException('Booking has already been cancelled');
      }

      await tx.event.update({
        where: { id: booking.eventId },
        data: {
          seatsAvailable: { increment: booking.tickets },
        },
      });

      const refreshed = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { event: true },
      });

      if (!refreshed) {
        throw new NotFoundException(`Booking with id ${bookingId} not found`);
      }

      return refreshed;
    });

    return this.toBookingView(updated);
  }

  private assertEventInFuture(eventDateTime: Date, message: string): void {
    if (eventDateTime <= new Date()) {
      throw new BadRequestException(message);
    }
  }

  private toBookingView(booking: BookingWithEvent): BookingView {
    return {
      id: booking.id,
      userId: booking.userId,
      eventId: booking.eventId,
      tickets: booking.tickets,
      totalPrice: Number(booking.totalPrice),
      status: booking.status,
      bookedAt: booking.bookedAt,
      cancelledAt: booking.cancelledAt,
      event: {
        id: booking.event.id,
        eventCode: booking.event.eventCode,
        name: booking.event.name,
        venue: booking.event.venue,
        category: booking.event.category,
        eventDateTime: booking.event.eventDateTime,
        ticketPrice: Number(booking.event.ticketPrice),
        seatsAvailable: booking.event.seatsAvailable,
      },
    };
  }
}
