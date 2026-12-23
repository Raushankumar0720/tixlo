export const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getToken(): string | null {
  return localStorage.getItem('tf_token');
}

export function setAuth(token: string, user: unknown) {
  localStorage.setItem('tf_token', token);
  localStorage.setItem('tf_user', JSON.stringify(user));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('tixlo:user-updated'));
}

export function setStoredUser(user: unknown) {
  localStorage.setItem('tf_user', JSON.stringify(user));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('tixlo:user-updated'));
}

export function clearAuth() {
  localStorage.removeItem('tf_token');
  localStorage.removeItem('tf_user');
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('tixlo:user-updated'));
}

export function getStoredUser(): {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'volunteer';
  orgId: string | null;
  orgName?: string | null;
} | null {
  const raw = localStorage.getItem('tf_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
      clearAuth();
      if (typeof window !== 'undefined' && window.location.pathname !== '/auth') {
        window.location.href = '/auth';
      }
    }
    throw new ApiError(res.status, data.error || `Request failed (${res.status})`, data.fieldErrors);
  }
  return data as T;
}

export const api = {
  register: (body: {
    name: string;
    email: string;
    password: string;
    organizationName: string;
    accountType: 'activity_fund' | 'society' | 'vendor_route';
  }) => request<{ token: string; user: any; organization: any }>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: any; organization: any }>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  getMe: () => request<{ user: any }>('/auth/me'),

  updateProfile: (body: { name?: string; organizationName?: string }) =>
    request<{ user: any; organization: any }>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  forgotPassword: (email: string) =>
    request<{ message: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),

  resetPassword: (body: { token: string; password: string }) =>
    request<{ message: string }>('/auth/reset-password', { method: 'POST', body: JSON.stringify(body) }),

  createVolunteer: (body: { name: string; email: string; password: string }) =>
    request<{ volunteer: any }>('/auth/volunteers', { method: 'POST', body: JSON.stringify(body) }),

  getVolunteers: () => request<{ volunteers: any[] }>('/auth/volunteers'),

  deleteVolunteer: (volunteerId: string) =>
    request<{ deleted: boolean; id: string }>(`/auth/volunteers/${volunteerId}`, { method: 'DELETE' }),

  getEvents: () => request<{ events: any[] }>('/events'),

  createEvent: (body: {
    title: string;
    venue: string;
    description?: string;
    bannerUrl?: string;
    eventDate: string;
    customQuestions?: Array<{ label: string; required: boolean }>;
    status?: 'draft' | 'live' | 'closed';
    ticketTypes: Array<{
      name: string;
      price: number;
      quantityCap: number;
      maxPerUser?: number;
      unlockCode?: string;
      saleStart?: string;
      saleEnd?: string;
    }>;
  }) => request<{ event: any }>('/events', { method: 'POST', body: JSON.stringify(body) }),

  listPublicEvents: () =>
    request<{
      events: Array<{
        id: string;
        slug: string;
        title: string;
        venue: string;
        bannerUrl: string | null;
        eventDate: string;
        orgName: string;
        lowestPrice: number;
        highestPrice?: number;
        hasPaidTier?: boolean;
        totalRemaining: number;
      }>;
    }>('/e'),

  getPublicEvent: (slug: string, unlockCode?: string) =>
    request<{ event: any }>(
      `/e/${slug}${unlockCode?.trim() ? `?unlock=${encodeURIComponent(unlockCode.trim().toUpperCase())}` : ''}`,
    ),

  createBooking: (
    body: {
      ticketTypeId: string;
      buyerName: string;
      buyerContact: string;
      quantity: number;
      promoCode?: string;
      unlockCode?: string;
      customAnswers?: Record<string, string>;
    },
    idempotencyKey: string,
  ) =>
    request<{ booking: any; payment: any; replayed?: boolean }>('/bookings', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    }),

  lookupBookings: (contact: string) =>
    request<{ bookings: any[] }>(`/bookings/lookup?contact=${encodeURIComponent(contact)}`),

  verifyRazorpayPayment: (body: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) =>
    request<{ verified: boolean; booking: any }>('/payments/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getReconciliation: (eventId: string) =>
    request<{ event: any; summary: any; rows: any[]; flaggedRows: any[] }>(
      `/organizer/reconciliation?eventId=${encodeURIComponent(eventId)}`,
    ),

  getSettlement: (eventId?: string) =>
    request<{ settledToday: number; pendingSettlement: number; totalSettled: number }>(
      `/organizer/settlement${eventId ? `?eventId=${encodeURIComponent(eventId)}` : ''}`,
    ),

  getGateManifest: (eventId: string) =>
    request<{ eventId: string; eventTitle: string; generatedAt: string; count: number; attendees: any[] }>(
      `/gate/manifest?eventId=${encodeURIComponent(eventId)}`,
    ),

  syncGateScans: (scans: Array<{ bookingId: string; scannedAt: string; gateLabel?: string }>) =>
    request<{ syncedCount: number; conflictCount: number; conflicts: any[]; synced: any[] }>('/gate/sync', {
      method: 'POST',
      body: JSON.stringify({ scans }),
    }),

  updateEventStatus: (eventId: string, status: 'draft' | 'live' | 'closed') =>
    request<{ event: any }>(`/events/${eventId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteEvent: (eventId: string) =>
    request<{ deleted: boolean; id: string }>(`/events/${eventId}`, {
      method: 'DELETE',
    }),

  updateEvent: (
    eventId: string,
    body: {
      title?: string;
      venue?: string;
      description?: string | null;
      bannerUrl?: string | null;
      eventDate?: string;
    },
  ) =>
    request<{ event: any }>(`/events/${eventId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  validatePromo: (ticketTypeId: string, quantity: number, code: string) =>
    request<{
      valid: boolean;
      code: string;
      discountType: 'percent' | 'flat';
      discountValue: number;
      ambassadorName: string | null;
      discountAmount: number;
      finalAmount: number;
    }>(
      `/bookings/promos/validate?ticketTypeId=${encodeURIComponent(ticketTypeId)}&quantity=${quantity}&code=${encodeURIComponent(code)}`,
    ),

  getEventPromos: (eventId: string) => request<{ promos: any[] }>(`/events/${eventId}/promos`),

  createEventPromo: (
    eventId: string,
    body: {
      code: string;
      discountType: 'percent' | 'flat';
      discountValue: number;
      maxUses?: number | null;
      ambassadorName?: string;
    },
  ) =>
    request<{ promo: any }>(`/events/${eventId}/promos`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  togglePromo: (promoId: string) =>
    request<{ promo: any }>(`/promos/${promoId}/toggle`, { method: 'PATCH' }),

  broadcastEventEmail: (eventId: string, body: { subject: string; message: string }) =>
    request<{ queuedCount: number }>(`/organizer/events/${eventId}/broadcast`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  joinWaitlist: (body: { ticketTypeId: string; buyerName: string; buyerContact: string }) =>
    request<{ entry: any }>('/bookings/waitlist', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  transferBooking: (
    bookingId: string,
    body: { buyerContact: string; newBuyerName: string; newBuyerContact: string },
  ) =>
    request<{ transferred: boolean; booking: any }>(`/bookings/${bookingId}/transfer`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  issueBoxOffice: (body: {
    ticketTypeId: string;
    buyerName: string;
    buyerContact: string;
    quantity: number;
    paymentMethod: 'cash' | 'counter_upi';
    autoAdmit: boolean;
    gateLabel?: string;
  }) =>
    request<{ booking: any }>('/gate/box-office', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getAnalytics: (eventId: string) =>
    request<{
      hourlyEntries: Array<{ hour: string; count: number }>;
      gateBreakdown?: Array<{ gateLabel: string; count: number }>;
      paymentBreakdown: Record<string, { bookings: number; tickets: number; revenue: number }>;
      waitlistCount: number;
    }>(`/organizer/analytics?eventId=${encodeURIComponent(eventId)}`),

  refundBooking: (bookingId: string, reason?: string) =>
    request<{ refunded: boolean; bookingId: string; razorpayRefundId?: string | null }>(
      `/organizer/bookings/${bookingId}/refund`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    ),

  rejectRefund: (bookingId: string) =>
    request<{ rejected: boolean; bookingId: string }>(`/organizer/bookings/${bookingId}/reject-refund`, {
      method: 'POST',
    }),

  requestRefund: (bookingId: string, buyerContact: string, reason: string) =>
    request<{ booking: any }>(`/bookings/${bookingId}/request-refund`, {
      method: 'POST',
      body: JSON.stringify({ buyerContact, reason }),
    }),

  createTicketType: (body: {
    eventId: string;
    name: string;
    price: number;
    quantityCap: number;
    maxPerUser?: number;
  }) =>
    request<{ ticketType: any }>('/ticket-types', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateTicketType: (
    ticketTypeId: string,
    body: { name?: string; price?: number; quantityCap?: number; maxPerUser?: number },
  ) =>
    request<{ ticketType: any }>(`/ticket-types/${ticketTypeId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteTicketType: (ticketTypeId: string) =>
    request<{ deleted: boolean; id: string }>(`/ticket-types/${ticketTypeId}`, {
      method: 'DELETE',
    }),
};
