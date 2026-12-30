import type {
  AdminOverview,
  AdminStatus,
  AuthResponse,
  BillingStatus,
  CaptionCategory,
  CaptionLanguage,
  CaptionLength,
  CaptionRecord,
  CaptionTone,
  CreateOrderResponse,
  PaymentRecord,
  PosterCategory,
  PosterCopySuggestion,
  UserProfile,
} from '../types';

// Keep auth token exclusively in JS memory (never localStorage or sessionStorage)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (memoryToken) {
    headers.Authorization = `Bearer ${memoryToken}`;
  }
  const response = await fetch(path, {
    ...options,
    headers,
  });

  let data: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errObj = data as { error?: string; code?: string } | null;
    throw new ApiError(
      errObj?.error || `Request failed with status ${response.status}.`,
      response.status,
      errObj?.code,
    );
  }
  return data as T;
}

export const api = {
  getGoogleStatus(): Promise<{ configured: boolean; message: string }> {
    return request('/api/auth/google-status');
  },

  register(payload: { name: string; email: string; password: string }): Promise<AuthResponse> {
    return request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { email: string; password: string }): Promise<AuthResponse> {
    return request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return request('/api/auth/logout', { method: 'POST' });
  },

  me(): Promise<{ user: UserProfile; paymentMode: 'test' | 'live'; planPriceINR: number }> {
    return request('/api/auth/me');
  },

  generateCaption(payload: {
    topic: string;
    details: string;
    category: CaptionCategory;
    tone: CaptionTone;
    language: CaptionLanguage;
    length: CaptionLength;
    imageBase64?: string;
    imageMimeType?: string;
    imageName?: string;
  }): Promise<{ caption: CaptionRecord; user: UserProfile }> {
    return request('/api/captions/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  suggestPosterCopy(payload: {
    category: PosterCategory;
    prompt: string;
    language: CaptionLanguage;
    imageBase64?: string;
    imageMimeType?: string;
  }): Promise<{ suggestion: PosterCopySuggestion }> {
    return request('/api/posters/suggest', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listCaptions(params?: {
    savedOnly?: boolean;
    category?: string;
    q?: string;
  }): Promise<{ captions: CaptionRecord[] }> {
    const sp = new URLSearchParams();
    if (params?.savedOnly) sp.set('savedOnly', 'true');
    if (params?.category && params.category !== 'All') sp.set('category', params.category);
    if (params?.q?.trim()) sp.set('q', params.q.trim());
    const qs = sp.toString();
    return request(`/api/captions${qs ? `?${qs}` : ''}`);
  },

  toggleSaveCaption(id: string, saved: boolean): Promise<{ caption: CaptionRecord }> {
    return request(`/api/captions/${encodeURIComponent(id)}/save`, {
      method: 'PATCH',
      body: JSON.stringify({ saved }),
    });
  },

  deleteCaption(id: string): Promise<{ ok: boolean }> {
    return request(`/api/captions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  getBillingStatus(): Promise<BillingStatus> {
    return request('/api/billing/status');
  },

  createOrder(): Promise<CreateOrderResponse> {
    return request('/api/payments/create-order', { method: 'POST' });
  },

  verifyPayment(payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature?: string;
    test_checkout_signature?: string;
  }): Promise<{ ok: boolean; payment: PaymentRecord; user: UserProfile; message: string }> {
    return request('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  markOrderFailed(orderId: string): Promise<{ ok: boolean }> {
    return request('/api/payments/mark-failed', {
      method: 'POST',
      body: JSON.stringify({ orderId }),
    });
  },

  getAdminStatus(): Promise<AdminStatus> {
    return request('/api/admin/status');
  },

  claimAdmin(passcode: string): Promise<{ ok: boolean; user?: UserProfile }> {
    return request('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
  },

  unlockAdmin(passcode: string): Promise<{ ok: boolean; user?: UserProfile }> {
    return request('/api/admin/unlock', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    });
  },

  getAdminOverview(): Promise<AdminOverview> {
    return request('/api/admin/overview');
  },

  adminUpdateUserSubscription(
    userId: string,
    action: 'extend_30d' | 'reset_trial' | 'expire_access',
  ): Promise<{ ok: boolean; user: UserProfile }> {
    return request(`/api/admin/users/${encodeURIComponent(userId)}/subscription`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },
};

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
