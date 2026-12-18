import { Platform } from 'react-native';
import { getItem, setItem } from './storage';

/**
 * Endereço da API.
 * - Definido em EXPO_PUBLIC_API_URL, se houver.
 * - Site publicado: mesma origem ("/api"), porque a API entrega o site.
 * - Desenvolvimento: API local na porta 3333.
 */
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' && !__DEV__ ? '/api' : 'http://localhost:3333/api')
).replace(/\/$/, '');
const REFRESH_KEY = 'ff_refresh_token';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { field: string; message: string }[],
  ) {
    super(message);
  }
  /** Mensagem do primeiro campo inválido, ou a mensagem geral. */
  get friendly() {
    return this.details?.[0]?.message ?? this.message;
  }
}

let accessToken: string | null = null;
let onSessionLost: (() => void) | null = null;
let refreshing: Promise<boolean> | null = null;

export function setSessionLostHandler(fn: () => void) {
  onSessionLost = fn;
}

export async function saveSession(tokens: { accessToken: string; refreshToken: string }) {
  accessToken = tokens.accessToken;
  await setItem(REFRESH_KEY, tokens.refreshToken);
}

export async function clearSession() {
  const refreshToken = await getItem(REFRESH_KEY);
  accessToken = null;
  await setItem(REFRESH_KEY, null);
  if (refreshToken) {
    fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    }).catch(() => {});
  }
}

export async function hasStoredSession() {
  return !!(await getItem(REFRESH_KEY));
}

/** Troca o refresh token por um novo par. Chamadas simultâneas compartilham a mesma troca. */
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = await getItem(REFRESH_KEY);
      if (!refreshToken) return false;
      try {
        const res = await fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          if (res.status === 401) await setItem(REFRESH_KEY, null);
          return false;
        }
        await saveSession(await res.json());
        return true;
      } catch {
        return false;
      }
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

async function request<T>(method: Method, path: string, body?: unknown, retry = true): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network', 'Sem conexão com o servidor. Verifique sua internet.');
  }

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshSession()) return request<T>(method, path, body, false);
    onSessionLost?.();
  }
  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data?.error ?? {};
    throw new ApiError(res.status, err.code ?? 'error', err.message ?? 'Algo deu errado.', err.details);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string, body?: unknown) => request<T>('DELETE', path, body),
};

// ---------- Tipos devolvidos pela API ----------

export interface User {
  id: string;
  name: string;
  email: string;
  plan: 'free' | 'pro';
}
export interface Session {
  user: User;
  accessToken: string;
  refreshToken: string;
}
export interface Category {
  id: string;
  name: string;
  kind: 'income' | 'expense';
  color: string;
}
export interface Account {
  id: string;
  name: string;
  type: 'checking' | 'savings' | 'wallet' | 'investment';
  initialBalanceCents: number;
  balanceCents: number;
  color: string;
}
export interface Card {
  id: string;
  name: string;
  brand: string | null;
  limitCents: number;
  usedCents: number;
  availableCents: number;
  closingDay: number;
  dueDay: number;
  color: string;
  /** Faturas fechadas e ainda não pagas (o que precisa ser pago agora). */
  closedUnpaidInvoices: Invoice[];
  currentInvoice: {
    id: string | null;
    referenceMonth: string;
    closingDate: string;
    dueDate: string;
    totalCents: number;
    paidAt: string | null;
  };
}
export interface Invoice {
  id: string;
  cardId: string;
  referenceMonth: string;
  closingDate: string;
  dueDate: string;
  paidAt: string | null;
  totalCents: number;
}
export interface Transaction {
  id: string;
  kind: 'income' | 'expense' | 'invoice_payment';
  description: string;
  amountCents: number;
  date: string;
  status: 'paid' | 'pending';
  categoryId: string | null;
  accountId: string | null;
  cardId: string | null;
  installmentGroupId: string | null;
  installmentNumber: number;
  installmentTotal: number;
  notes: string | null;
  categoryName?: string | null;
  categoryColor?: string | null;
  accountName?: string | null;
  cardName?: string | null;
}
export interface Bill {
  id: string;
  kind: 'payable' | 'receivable';
  description: string;
  amountCents: number;
  dueDate: string;
  status: 'pending' | 'paid' | 'canceled';
  overdue?: boolean;
}
export interface Dashboard {
  month: string;
  totalBalanceCents: number;
  realized: { incomeCents: number; expenseCents: number; resultCents: number };
  forecast: { incomeCents: number; expenseCents: number; resultCents: number };
  expensesByCategory: { categoryId: string | null; name: string; color: string; totalCents: number }[];
  series: { month: string; incomeCents: number; expenseCents: number }[];
  recentTransactions: Transaction[];
  bills: { overdue: Bill[]; upcoming: Bill[] };
}
