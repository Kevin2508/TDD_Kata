import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Event, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AddSeatsDto } from './dto/add-seats.dto';
import { CreateEventDto } from './dto/create-event.dto';
import { SearchEventsDto } from './dto/search-events.dto';
import { UpdateEventDto } from './dto/update-event.dto';

export interface EventView {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: Date;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateEventDto): Promise<EventView> {
    const normalizedCode = dto.eventCode.trim();
    await this.assertUniqueEventCode(normalizedCode);

    const created = await this.prisma.event.create({
      data: {
        eventCode: normalizedCode,
        name: dto.name.trim(),
        venue: dto.venue.trim(),
        category: dto.category.trim().toLowerCase(),
        eventDateTime: new Date(dto.eventDateTime),
        ticketPrice: new Prisma.Decimal(dto.ticketPrice),
        seatsAvailable: dto.seatsAvailable,
      },
    });

    return this.toEventView(created);
  }

  async findAll(): Promise<EventView[]> {
    const events = await this.prisma.event.findMany({
      orderBy: { eventDateTime: 'asc' },
    });
    return events.map((event) => this.toEventView(event));
  }

  async search(query: SearchEventsDto): Promise<EventView[]> {
    const where = this.buildSearchWhere(query);
    const events = await this.prisma.event.findMany({
      where,
      orderBy: { eventDateTime: 'asc' },
    });
    return events.map((event) => this.toEventView(event));
  }

  async update(id: string, dto: UpdateEventDto): Promise<EventView> {
    const existing = await this.prisma.event.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Event with id ${id} not found`);
    }

    const nextCode = dto.eventCode?.trim();
    if (nextCode) {
      await this.assertUniqueEventCode(nextCode, id);
    }

    const updated = await this.prisma.event.update({
      where: { id },
      data: {
        ...(nextCode ? { eventCode: nextCode } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.venue !== undefined ? { venue: dto.venue.trim() } : {}),
        ...(dto.category !== undefined
          ? { category: dto.category.trim().toLowerCase() }
          : {}),
        ...(dto.eventDateTime !== undefined
          ? { eventDateTime: new Date(dto.eventDateTime) }
          : {}),
        ...(dto.ticketPrice !== undefined
          ? { ticketPrice: new Prisma.Decimal(dto.ticketPrice) }
          : {}),
        ...(dto.seatsAvailable !== undefined
          ? { seatsAvailable: dto.seatsAvailable }
          : {}),
      },
    });

    return this.toEventView(updated);
  }

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.event.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Event with id ${id} not found`);
    }

    await this.prisma.event.delete({ where: { id } });
    return { deleted: true, id };
  }

  async addSeats(id: string, dto: AddSeatsDto): Promise<EventView> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.event.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException(`Event with id ${id} not found`);
      }

      return tx.event.update({
        where: { id },
        data: {
          seatsAvailable: { increment: dto.seats },
        },
      });
    });

    return this.toEventView(updated);
  }

  private async assertUniqueEventCode(
    eventCode: string,
    excludeId?: string,
  ): Promise<void> {
    const duplicate = await this.prisma.event.findFirst({
      where: {
        eventCode: { equals: eventCode, mode: 'insensitive' },
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
    });

    if (duplicate) {
      throw new ConflictException(
        `Event code "${eventCode}" is already in use`,
      );
    }
  }

  private buildSearchWhere(query: SearchEventsDto): Prisma.EventWhereInput {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException(
        'minPrice cannot be greater than maxPrice',
      );
    }

    const startDate = query.startDate ? new Date(query.startDate) : undefined;
    const endDate = query.endDate ? new Date(query.endDate) : undefined;

    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException(
        'startDate cannot be later than endDate',
      );
    }

    const where: Prisma.EventWhereInput = {};

    if (query.name?.trim()) {
      where.name = { contains: query.name.trim(), mode: 'insensitive' };
    }
    if (query.venue?.trim()) {
      where.venue = { contains: query.venue.trim(), mode: 'insensitive' };
    }
    if (query.category?.trim()) {
      where.category = { equals: query.category.trim(), mode: 'insensitive' };
    }
    if (startDate || endDate) {
      where.eventDateTime = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.ticketPrice = {
        ...(query.minPrice !== undefined
          ? { gte: new Prisma.Decimal(query.minPrice) }
          : {}),
        ...(query.maxPrice !== undefined
          ? { lte: new Prisma.Decimal(query.maxPrice) }
          : {}),
      };
    }

    return where;
  }

  private toEventView(event: Event): EventView {
    return {
      ...event,
      ticketPrice: Number(event.ticketPrice),
    };
  }
}
