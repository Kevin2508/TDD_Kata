import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EventCard } from '../components/EventCard';
import { EventItem } from '../types/api';

const baseEvent: EventItem = {
  id: 'evt-1',
  eventCode: 'CONC-01',
  name: 'Jazz Night',
  venue: 'Blue Hall',
  category: 'concert',
  eventDateTime: new Date(Date.now() + 86400000 * 5).toISOString(),
  ticketPrice: 50,
  seatsAvailable: 12,
};

describe('EventCard', () => {
  it('allows booking available upcoming event with selected ticket count', () => {
    const onBook = vi.fn();
    render(<EventCard event={baseEvent} onBook={onBook} />);

    const qtyInput = screen.getByLabelText(/ticket quantity for jazz night/i);
    fireEvent.change(qtyInput, { target: { value: '3' } });

    const button = screen.getByRole('button', { name: /book tickets/i });
    expect(button).toBeEnabled();

    fireEvent.click(button);
    expect(onBook).toHaveBeenCalledWith('evt-1', 3);
  });

  it('disables booking button when event is sold out', () => {
    const onBook = vi.fn();
    render(
      <EventCard
        event={{ ...baseEvent, seatsAvailable: 0 }}
        onBook={onBook}
      />,
    );

    const button = screen.getByRole('button', { name: /sold out/i });
    expect(button).toBeDisabled();
  });

  it('disables booking button when event has already started', () => {
    const onBook = vi.fn();
    render(
      <EventCard
        event={{
          ...baseEvent,
          eventDateTime: new Date(Date.now() - 3600000).toISOString(),
        }}
        onBook={onBook}
      />,
    );

    const button = screen.getByRole('button', { name: /event started/i });
    expect(button).toBeDisabled();
  });
});
