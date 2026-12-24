import type {
  AlertItem,
  AnomaliesOut,
  AuditGraphOut,
  AuditRunOut,
  BatchCreateIn,
  BatchCreateOut,
  BatchDetail,
  BatchSummary,
  CyclesOut,
  DashboardSummaryOut,
  LedgerEvent,
  LedgerVerifyOut,
  LoginIn,
  MassBalanceOut,
  MatchingOffersOut,
  MerkleProofOut,
  MerkleRootOut,
  MerkleVerifyIn,
  MerkleVerifyOut,
  Party,
  PlasticType,
  ReceiveCreateIn,
  ReceiveCreateOut,
  ReconciliationOut,
  RegionalBaseline,
  RegisterIn,
  SignatureVerifyDetailOut,
  SignaturesVerifyAllOut,
  SimulatorRunAllItem,
  SimulatorRunOut,
  SimulatorScenario,
  TokenOut,
  TransferCreateIn,
  TransferCreateOut,
} from '../types';
import { handleMockRequest } from './mockApi';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');
export const ENV_MOCK_MODE = String(import.meta.env.VITE_MOCK_MODE || 'false').toLowerCase() === 'true';

const TOKEN_STORAGE_KEY = 'buktidaur_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  method: 'GET' | 'POST',
  path: string,
  options?: { body?: unknown; auth?: boolean }
): Promise<T> {
  if (ENV_MOCK_MODE) {
    return handleMockRequest<T>(method, path, options?.body);
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options?.auth !== false) {
    const token = getStoredToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      `Tidak dapat terhubung ke server API (${API_URL}). Pastikan backend FastAPI & MySQL menyala, atau set VITE_MOCK_MODE=true di file .env untuk preview UI offline.`,
      0
    );
  }

  if (!res.ok) {
    let detail = `Permintaan gagal (HTTP ${res.status})`;
    try {
      const errJson = await res.json();
      if (typeof errJson?.detail === 'string') {
        detail = errJson.detail;
      } else if (Array.isArray(errJson?.detail)) {
        detail = errJson.detail.map((e: { msg?: string }) => e.msg || JSON.stringify(e)).join(', ');
      }
    } catch {
      // fallback to default status text
    }
    throw new ApiError(detail, res.status);
  }

  return (await res.json()) as T;
}

function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const api = {
  // Auth
  register: (data: RegisterIn) => request<TokenOut>('POST', '/auth/register', { body: data, auth: false }),
  login: (data: LoginIn) => request<TokenOut>('POST', '/auth/login', { body: data, auth: false }),
  me: () => request<Party & { public_key_pem: string }>('GET', '/auth/me'),

  // Dashboard
  getDashboardSummary: () => request<DashboardSummaryOut>('GET', '/dashboard/summary'),
  getRegionalBaselines: () => request<RegionalBaseline[]>('GET', '/baselines'),

  // Master Data & Batches
  getParties: (params?: { role?: string; region?: string }) =>
    request<Party[]>('GET', `/parties${qs(params || {})}`),
  createBatch: (data: BatchCreateIn) => request<BatchCreateOut>('POST', '/batches', { body: data }),
  getBatches: (params?: { plastic_type?: string; holder_id?: string; limit?: number }) =>
    request<{ total: number; items: BatchSummary[] }>('GET', `/batches${qs(params || {})}`),
  getBatchDetail: (batchIdOrCode: string) =>
    request<BatchDetail>('GET', `/batches/${encodeURIComponent(batchIdOrCode)}`),

  // Transactions (F2 & F3)
  createTransfer: (data: TransferCreateIn) =>
    request<TransferCreateOut>('POST', '/transfers', { body: data }),
  receiveTransfer: (transferEventId: string, data: ReceiveCreateIn) =>
    request<ReceiveCreateOut>('POST', `/transfers/${encodeURIComponent(transferEventId)}/receive`, {
      body: data,
    }),

  // Ledger F1 & Signatures F2
  getLedgerEvents: (params?: { batch_id?: string; event_type?: string; limit?: number; offset?: number }) =>
    request<{ total: number; items: LedgerEvent[] }>('GET', `/ledger/events${qs(params || {})}`),
  verifyLedger: () => request<LedgerVerifyOut>('GET', '/ledger/verify'),
  verifySignature: (eventId: string) =>
    request<SignatureVerifyDetailOut>('GET', `/signatures/verify/${encodeURIComponent(eventId)}`),
  verifyAllSignatures: () => request<SignaturesVerifyAllOut>('GET', '/signatures/verify'),

  // Audit (F3, F4, F5, F7) & Alerts
  getReconciliation: (params?: { only_flagged?: boolean; tolerance_pct?: number }) =>
    request<ReconciliationOut>('GET', `/audit/reconciliation${qs(params || {})}`),
  getMassBalance: () => request<MassBalanceOut>('GET', '/audit/mass-balance'),
  getCycles: () => request<CyclesOut>('GET', '/audit/cycles'),
  getAuditGraph: () => request<AuditGraphOut>('GET', '/audit/graph'),
  getAnomalies: () => request<AnomaliesOut>('GET', '/audit/anomalies'),
  runFullAudit: () => request<AuditRunOut>('POST', '/audit/run'),
  getAlerts: (params?: { rule_code?: string; severity?: string; batch_id?: string; limit?: number }) =>
    request<{ total: number; items: AlertItem[] }>('GET', `/alerts${qs(params || {})}`),

  // Merkle Tree (F6)
  getMerkleRoot: (batchId?: string) =>
    request<MerkleRootOut>('GET', `/merkle/root${qs({ batch_id: batchId })}`),
  getMerkleProof: (eventId: string, batchId?: string) =>
    request<MerkleProofOut>(
      'GET',
      `/merkle/proof/${encodeURIComponent(eventId)}${qs({ batch_id: batchId })}`
    ),
  verifyMerkleProof: (data: MerkleVerifyIn) =>
    request<MerkleVerifyOut>('POST', '/merkle/verify', { body: data }),

  // Simulator (F8)
  getSimulatorScenarios: () => request<SimulatorScenario[]>('GET', '/simulator/scenarios'),
  runSimulatorScenario: (code: string) =>
    request<SimulatorRunOut>('POST', `/simulator/run/${encodeURIComponent(code)}`),
  runAllSimulatorScenarios: () => request<SimulatorRunAllItem[]>('POST', '/simulator/run-all'),

  // Verified Supplier-Buyer Matching (F9)
  getMatchingOffers: (params?: {
    plastic_type?: PlasticType | '';
    region?: string;
    min_weight_kg?: number;
    limit?: number;
  }) => request<MatchingOffersOut>('GET', `/matching/offers${qs(params || {})}`),
};
