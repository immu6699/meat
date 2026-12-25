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

export function getAdminToken(): string | null {
  return localStorage.getItem('primecut_admin_token');
}

export function setAdminToken(token: string): void {
  localStorage.setItem('primecut_admin_token', token);
}

export function clearAdminToken(): void {
  localStorage.removeItem('primecut_admin_token');
}

export async function adminApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAdminToken();
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const resp = await fetch(`${API_BASE}/api/v1${path}`, { ...options, headers });
  const text = await resp.text();
  const data = text ? JSON.parse(text) : null;
  if (!resp.ok) {
    throw new Error(data?.error?.message || data?.detail || `HTTP ${resp.status}`);
  }
  return data as T;
}
