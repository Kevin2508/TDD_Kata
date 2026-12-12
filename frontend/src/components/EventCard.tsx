import { Calendar, MapPin, Tag, Users } from 'lucide-react';
import { useState } from 'react';
import { EventItem } from '../types/api';

interface EventCardProps {
  event: EventItem;
  isBooking?: boolean;
  onBook: (eventId: string, tickets: number) => void;
}

const categoryColors: Record<string, string> = {
  concert: 'bg-purple-100 text-purple-800',
  conference: 'bg-sky-100 text-sky-800',
  sports: 'bg-emerald-100 text-emerald-800',
  theatre: 'bg-amber-100 text-amber-800',
};

export function EventCard({ event, isBooking = false, onBook }: EventCardProps) {
  const [tickets, setTickets] = useState(1);

  const eventDate = new Date(event.eventDateTime);
  const isPastEvent = eventDate.getTime() <= Date.now();
  const isSoldOut = event.seatsAvailable <= 0;
  const isDisabled = isPastEvent || isSoldOut || isBooking;

  const badgeClass =
    categoryColors[event.category.toLowerCase()] ?? 'bg-slate-100 text-slate-800';

  const buttonLabel = isBooking
    ? 'Booking...'
    : isPastEvent
      ? 'Event Started'
      : isSoldOut
        ? 'Sold Out'
        : 'Book Tickets';

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${badgeClass}`}
          >
            <Tag className="h-3 w-3" />
            {event.category}
          </span>
          <span className="font-mono text-xs text-slate-500">
            {event.eventCode}
          </span>
        </div>

        <h3 className="text-lg font-bold text-slate-900">{event.name}</h3>

        <dl className="mt-3 space-y-2 text-sm text-slate-600">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
            <dd>{event.venue}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
            <dd>{eventDate.toLocaleString()}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-slate-400" />
            <dd>
              {isSoldOut ? (
                <span className="font-semibold text-rose-600">
                  0 seats available (Sold Out)
                </span>
              ) : (
                <span>
                  <strong className="text-slate-900">
                    {event.seatsAvailable}
                  </strong>{' '}
                  seats available
                </span>
              )}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <div className="mb-3 flex items-baseline justify-between">
          <span className="text-xs uppercase tracking-wide text-slate-500">
            Price per ticket
          </span>
          <span className="text-xl font-bold text-slate-900">
            ${event.ticketPrice.toFixed(2)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor={`qty-${event.id}`}>
            Ticket quantity for {event.name}
          </label>
          <input
            id={`qty-${event.id}`}
            type="number"
            min={1}
            max={Math.max(1, event.seatsAvailable)}
            value={tickets}
            disabled={isDisabled}
            onChange={(e) => {
              const parsed = Math.max(1, Math.floor(Number(e.target.value) || 1));
              setTickets(Math.min(parsed, Math.max(1, event.seatsAvailable)));
            }}
            className="w-20 rounded-lg border border-slate-300 px-2.5 py-2 text-center text-sm font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
          />
          <button
            type="button"
            disabled={isDisabled}
            onClick={() => onBook(event.id, tickets)}
            className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </article>
  );
}
