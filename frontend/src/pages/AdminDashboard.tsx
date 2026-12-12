import { Pencil, Plus, PlusCircle, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CreateEventInput, EventItem } from '../types/api';

const INITIAL_FORM: CreateEventInput = {
  eventCode: '',
  name: '',
  venue: '',
  category: 'concert',
  eventDateTime: '',
  ticketPrice: 50,
  seatsAvailable: 100,
};

function toDateTimeLocal(iso: string): string {
  const date = new Date(iso);
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function AdminDashboard() {
  const { token, isAdmin } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [form, setForm] = useState<CreateEventInput>(INITIAL_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [seatAdditions, setSeatAdditions] = useState<Record<string, number>>(
    {},
  );
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const loadEvents = async () => {
    try {
      const data = await apiClient.getEvents();
      setEvents(data);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to load events',
      );
    }
  };

  useEffect(() => {
    void loadEvents();
  }, []);

  if (!isAdmin || !token) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
        Admin privileges are required to access event management controls.
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus(null);

    const payload: CreateEventInput = {
      ...form,
      eventDateTime: new Date(form.eventDateTime).toISOString(),
      ticketPrice: Number(form.ticketPrice),
      seatsAvailable: Number(form.seatsAvailable),
    };

    try {
      if (editingId) {
        await apiClient.updateEvent(editingId, payload, token);
        setStatus('Event updated successfully.');
      } else {
        await apiClient.createEvent(payload, token);
        setStatus('Event created successfully.');
      }
      setForm(INITIAL_FORM);
      setEditingId(null);
      await loadEvents();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Operation failed');
    }
  };

  const handleEdit = (event: EventItem) => {
    setEditingId(event.id);
    setForm({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      eventDateTime: toDateTimeLocal(event.eventDateTime),
      ticketPrice: event.ticketPrice,
      seatsAvailable: event.seatsAvailable,
    });
    setError(null);
    setStatus(null);
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setStatus(null);
    try {
      await apiClient.deleteEvent(id, token);
      setStatus('Event deleted.');
      await loadEvents();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed');
    }
  };

  const handleAddSeats = async (id: string) => {
    const count = seatAdditions[id] ?? 10;
    setError(null);
    setStatus(null);
    try {
      const updated = await apiClient.addSeats(id, count, token);
      setStatus(
        `Added ${count} seats to ${updated.name} (now ${updated.seatsAvailable} seats).`,
      );
      await loadEvents();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Add seats failed');
    }
  };

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Admin Event Management
        </h1>
        <p className="text-sm text-slate-500">
          Create, update, delete events, and allocate additional seats.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {status && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {status}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="mb-4 text-base font-semibold text-slate-900">
          {editingId ? 'Edit Event' : 'Create New Event'}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <input
            type="text"
            required
            placeholder="Event Code (e.g., CONC-2027-09)"
            value={form.eventCode}
            onChange={(e) => setForm({ ...form, eventCode: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Event Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Venue"
            value={form.venue}
            onChange={(e) => setForm({ ...form, venue: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="concert">Concert</option>
            <option value="conference">Conference</option>
            <option value="sports">Sports</option>
            <option value="theatre">Theatre</option>
          </select>
          <input
            type="datetime-local"
            required
            value={form.eventDateTime}
            onChange={(e) =>
              setForm({ ...form, eventDateTime: e.target.value })
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <input
              type="number"
              required
              min={0}
              step="0.01"
              placeholder="Price"
              value={form.ticketPrice}
              onChange={(e) =>
                setForm({ ...form, ticketPrice: Number(e.target.value) })
              }
              className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              required
              min={0}
              placeholder="Seats"
              value={form.seatsAvailable}
              onChange={(e) =>
                setForm({ ...form, seatsAvailable: Number(e.target.value) })
              }
              className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <PlusCircle className="h-4 w-4" />
            {editingId ? 'Save Changes' : 'Create Event'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(INITIAL_FORM);
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Event</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Seats</th>
              <th className="px-4 py-3">Add Seats</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {events.map((ev) => (
              <tr key={ev.id}>
                <td className="px-4 py-3 font-mono text-xs">{ev.eventCode}</td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{ev.name}</div>
                  <div className="text-xs text-slate-500">
                    {ev.venue} · {ev.category}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {new Date(ev.eventDateTime).toLocaleString()}
                </td>
                <td className="px-4 py-3 font-medium">
                  ${ev.ticketPrice.toFixed(2)}
                </td>
                <td className="px-4 py-3 font-semibold">{ev.seatsAvailable}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      aria-label={`Seats to add for ${ev.name}`}
                      value={seatAdditions[ev.id] ?? 10}
                      onChange={(e) =>
                        setSeatAdditions({
                          ...seatAdditions,
                          [ev.id]: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-16 rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSeats(ev.id)}
                      className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Plus className="h-3 w-3" />
                      Add
                    </button>
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleEdit(ev)}
                      className="rounded p-1.5 text-slate-600 hover:bg-slate-100 hover:text-indigo-600"
                      title="Edit event"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ev.id)}
                      className="rounded p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete event"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
