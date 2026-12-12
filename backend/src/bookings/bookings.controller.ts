import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BookingsService, BookingView } from './bookings.service';
import { BookTicketsDto } from './dto/book-tickets.dto';

@Controller()
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post('events/:id/book')
  bookEvent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') eventId: string,
    @Body() dto: BookTicketsDto,
  ): Promise<BookingView> {
    return this.bookingsService.bookEvent(user.id, eventId, dto);
  }

  @Get('bookings/me')
  findMyBookings(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<BookingView[]> {
    return this.bookingsService.findMyBookings(user.id);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancelBooking(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') bookingId: string,
  ): Promise<BookingView> {
    return this.bookingsService.cancelBooking(user.id, bookingId);
  }
}
