import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import { EventsDashboard } from '../pages/EventsDashboard';

vi.mock('../api/client', async () => {
  const actual = await vi.importActual<typeof import('../api/client')>(
    '../api/client',
  );
  return {
    ...actual,
    apiClient: {
      ...actual.apiClient,
      getEvents: vi.fn(),
      searchEvents: vi.fn(),
    },
  };
});

describe('EventsDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads events and applies search filters', async () => {
    vi.mocked(apiClient.getEvents).mockResolvedValue([
      {
        id: '1',
        eventCode: 'CONC-01',
        name: 'Rock Fest',
        venue: 'Stadium',
        category: 'concert',
        eventDateTime: new Date(Date.now() + 86400000 * 4).toISOString(),
        ticketPrice: 70,
        seatsAvailable: 25,
      },
    ]);

    vi.mocked(apiClient.searchEvents).mockResolvedValue([
      {
        id: '2',
        eventCode: 'CONF-02',
        name: 'TDD Conference',
        venue: 'Tech Center',
        category: 'conference',
        eventDateTime: new Date(Date.now() + 86400000 * 6).toISOString(),
        ticketPrice: 120,
        seatsAvailable: 40,
      },
    ]);

    render(
      <MemoryRouter>
        <AuthProvider>
          <EventsDashboard />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Rock Fest')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/filter by event name/i), {
      target: { value: 'TDD' },
    });
    fireEvent.click(screen.getByRole('button', { name: /search/i }));

    await waitFor(() => {
      expect(apiClient.searchEvents).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'TDD' }),
      );
    });
    expect(await screen.findByText('TDD Conference')).toBeInTheDocument();
  });
});
