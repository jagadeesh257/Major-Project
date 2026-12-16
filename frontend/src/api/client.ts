import axios from 'axios';

const STORAGE_KEY = 'dq_api_url';

function normalizeApiUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return 'http://127.0.0.1:8000';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const paramUrl = new URLSearchParams(window.location.search).get('api');
    if (paramUrl && paramUrl.trim()) {
      const normalizedParam = normalizeApiUrl(paramUrl);
      window.localStorage.setItem(STORAGE_KEY, normalizedParam);
      return normalizedParam;
    }
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && stored.trim()) {
      return normalizeApiUrl(stored);
    }
  }
  const envUrl = import.meta.env.VITE_API_URL || '';
  if (envUrl.trim()) {
    return normalizeApiUrl(envUrl);
  }
  return 'http://127.0.0.1:8000';
}

export function setApiBaseUrl(url: string): string {
  const normalized = normalizeApiUrl(url);
  if (typeof window !== 'undefined') {
    if (!url.trim()) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, normalized);
    }
  }
  apiClient.defaults.baseURL = normalized;
  return normalized;
}

export const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});
