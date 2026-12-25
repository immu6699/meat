const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export function resolveMediaUrl(url: string | null | undefined): string {
  if (!url) return `${API_BASE}/static/images/hero-feast.jpg`;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  return `${API_BASE}${url}`;
}

export function formatINR(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function formatWeight(kg: number | string): string {
  const n = Number(kg);
  if (n < 1) return `${Math.round(n * 1000)} g`;
  return `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2).replace(/0$/, '')} kg`;
}

export function formatPrepCharge(type: string, amount: number): string {
  if (!Number(amount)) return 'Complimentary';
  if (type === 'PER_KG') return `+${formatINR(amount)}/kg`;
  if (type === 'TIERED') return `From ${formatINR(amount)}`;
  return `+${formatINR(amount)}`;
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

export function getAccessToken(): string | null {
  return localStorage.getItem('primecut_access_token');
}

export function setTokens(access: string, refresh: string): void {
  localStorage.setItem('primecut_access_token', access);
  localStorage.setItem('primecut_refresh_token', refresh);
}

export function clearTokens(): void {
  localStorage.removeItem('primecut_access_token');
  localStorage.removeItem('primecut_refresh_token');
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const resp = await fetch(`${API_BASE}/api/v1${path}`, {
    ...options,
    headers,
  });
  const text = await resp.text();
  const data = text ? JSON.parse(text) : null;
  if (!resp.ok) {
    const errMsg = data?.error?.message || data?.detail || `Request failed (${resp.status})`;
    const errCode = data?.error?.code;
    throw new ApiError(errMsg, resp.status, errCode);
  }
  return data as T;
}
