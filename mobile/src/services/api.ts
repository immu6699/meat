import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const DEFAULT_BASE =
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000');

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || DEFAULT_BASE;

export const COLORS = {
  ivory: '#FAF8F4',
  parchment: '#F3EEE6',
  card: '#FFFFFF',
  border: '#E5DEC9',
  burgundy: '#7F1D2D',
  burgundySoft: '#F9ECEE',
  espresso: '#1C1917',
  brass: '#A67C2E',
  sage: '#2F6F4E',
  muted: '#6E6862',
};

export const formatINR = (val: number | string | null | undefined) => {
  const n = Number(val ?? 0);
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export const formatWeight = (kg: number | string) => {
  const n = Number(kg);
  if (n < 1) return `${Math.round(n * 1000)} g`;
  return `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2).replace(/0$/, '')} kg`;
};

export const mediaUrl = (path?: string | null) => {
  if (!path) return `${API_BASE_URL}/static/images/hero-feast.jpg`;
  if (path.startsWith('http')) return path;
  return `${API_BASE_URL}${path}`;
};

const ACCESS_KEY = 'primecut_access_token';
const REFRESH_KEY = 'primecut_refresh_token';

export async function saveTokens(access: string, refresh: string) {
  await SecureStore.setItemAsync(ACCESS_KEY, access);
  await SecureStore.setItemAsync(REFRESH_KEY, refresh);
}

export async function getAccessToken() {
  return SecureStore.getItemAsync(ACCESS_KEY);
}

export async function clearTokens() {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export async function mobileApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const resp = await fetch(`${API_BASE_URL}/api/v1${path}`, { ...options, headers });
  const text = await resp.text();
  const data = text ? JSON.parse(text) : null;
  if (!resp.ok) {
    throw new Error(data?.error?.message || data?.detail || `Request failed (${resp.status})`);
  }
  return data as T;
}
