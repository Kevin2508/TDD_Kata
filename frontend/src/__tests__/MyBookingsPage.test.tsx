import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import { MyBookingsPage } from '../pages/MyBookingsPage';

vi.mock('../api/client', async () => {
  const actual = await vi.importActual<typeof import('../api/client')>(
    '../api/client',
  );
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      getMyBookings: vi.fn(),
      cancelBooking: vi.fn(),
    },
  };
});

describe('MyBookingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('eventhub_token', 'fake-jwt-token');
    localStorage.setItem(
      'eventhub_user',
      JSON.stringify({
        id: 'u-1',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'USER',
      }),
    );
  });

  it('shows Cancel button only for upcoming CONFIRMED bookings and updates status on cancel', async () => {
    const futureEvent = {
      id: 'evt-1',
      eventCode: 'FUT-01',
      name: 'Future Symphony',
      venue: 'Music Hall',
      category: 'concert',
      eventDateTime: new Date(Date.now() + 86400000 * 5).toISOString(),
      ticketPrice: 50,
      seatsAvailable: 10,
    };

    const pastEvent = {
      ...futureEvent,
      id: 'evt-2',
      eventCode: 'PAST-01',
      name: 'Past Expo',
      eventDateTime: new Date(Date.now() - 86400000).toISOString(),
    };

    vi.mocked(apiClient.getMyBookings).mockResolvedValue([
      {
        id: 'bkg-1',
        userId: 'u-1',
        eventId: 'evt-1',
        tickets: 2,
        totalPrice: 100,
        status: 'CONFIRMED',
        bookedAt: new Date().toISOString(),
        cancelledAt: null,
        event: futureEvent,
      },
      {
        id: 'bkg-2',
        userId: 'u-1',
        eventId: 'evt-2',
        tickets: 1,
        totalPrice: 50,
        status: 'CONFIRMED',
        bookedAt: new Date().toISOString(),
        cancelledAt: null,
        event: pastEvent,
      },
    ]);

    vi.mocked(apiClient.cancelBooking).mockResolvedValue({
      id: 'bkg-1',
      userId: 'u-1',
      eventId: 'evt-1',
      tickets: 2,
      totalPrice: 100,
      status: 'CANCELLED',
      bookedAt: new Date().toISOString(),
      cancelledAt: new Date().toISOString(),
      event: futureEvent,
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <MyBookingsPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Future Symphony')).toBeInTheDocument();
    const cancelButtons = screen.getAllByRole('button', {
      name: /cancel booking/i,
    });
    expect(cancelButtons).toHaveLength(1);

    fireEvent.click(cancelButtons[0]);

    await waitFor(() => {
      expect(apiClient.cancelBooking).toHaveBeenCalledWith(
        'bkg-1',
        'fake-jwt-token',
      );
    });
    expect(await screen.findByText('CANCELLED')).toBeInTheDocument();
  });
});
