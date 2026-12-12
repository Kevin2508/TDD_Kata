import {
  AuthResponse,
  BookingItem,
  CreateEventInput,
  EventItem,
  SearchFilters,
} from '../types/api';

const API_BASE_URL =
  import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as Record<string, unknown>) : null;

  if (!response.ok) {
    const rawMessage = payload?.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(', ')
      : typeof rawMessage === 'string'
        ? rawMessage
        : 'Request failed';
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

export const apiClient = {
  register(data: { name: string; email: string; password: string }) {
    return request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  login(data: { email: string; password: string }) {
    return request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  getEvents() {
    return request<EventItem[]>('/events');
  },

  searchEvents(filters: SearchFilters) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && String(value).trim() !== '') {
        params.set(key, String(value).trim());
      }
    });
    const query = params.toString();
    return request<EventItem[]>(
      query ? `/events/search?${query}` : '/events',
    );
  },

  createEvent(data: CreateEventInput, token: string) {
    return request<EventItem>(
      '/events',
      { method: 'POST', body: JSON.stringify(data) },
      token,
    );
  },

  updateEvent(id: string, data: Partial<CreateEventInput>, token: string) {
    return request<EventItem>(
      `/events/${id}`,
      { method: 'PUT', body: JSON.stringify(data) },
      token,
    );
  },

  deleteEvent(id: string, token: string) {
    return request<{ deleted: true; id: string }>(
      `/events/${id}`,
      { method: 'DELETE' },
      token,
    );
  },

  addSeats(id: string, seats: number, token: string) {
    return request<EventItem>(
      `/events/${id}/add-seats`,
      { method: 'POST', body: JSON.stringify({ seats }) },
      token,
    );
  },

  bookEvent(eventId: string, tickets: number, token: string) {
    return request<BookingItem>(
      `/events/${eventId}/book`,
      { method: 'POST', body: JSON.stringify({ tickets }) },
      token,
    );
  },

  getMyBookings(token: string) {
    return request<BookingItem[]>('/bookings/me', {}, token);
  },

  cancelBooking(bookingId: string, token: string) {
    return request<BookingItem>(
      `/bookings/${bookingId}/cancel`,
      { method: 'POST' },
      token,
    );
  },
};
