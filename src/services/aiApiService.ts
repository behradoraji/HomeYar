import { HomeAiQuotaConfig, HomeAiUsageResponse } from '../types';
import { fetchWithAuthRefresh } from './storageService';

export interface AiApiResult<T = any> {
  ok: boolean;
  status: number;
  data: T;
  error?: string;
  code?: string;
}

const parseSafeJson = async (res: Response): Promise<any> => {
  try {
    return await res.json();
  } catch {
    return {};
  }
};

export const callAuthenticatedAiEndpoint = async <T = any>(
  path: string,
  payload: Record<string, any>,
  options?: { signal?: AbortSignal; emitOn401?: boolean; method?: 'POST' | 'PUT' }
): Promise<AiApiResult<T>> => {
  const { res } = await fetchWithAuthRefresh(
    path,
    {
      method: options?.method || 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: options?.signal,
      body: JSON.stringify(payload),
    },
    {
      emitOn401: options?.emitOn401 ?? true,
      retrySyncOn403: true,
    }
  );

  const data = await parseSafeJson(res);
  return {
    ok: res.ok,
    status: res.status,
    data,
    error: typeof data?.error === 'string' ? data.error : undefined,
    code: typeof data?.code === 'string' ? data.code : undefined,
  };
};

export const fetchHomeAiUsage = async (homeId: string): Promise<AiApiResult<HomeAiUsageResponse>> => {
  const { res } = await fetchWithAuthRefresh(
    `/api/ai/usage?homeId=${encodeURIComponent(homeId)}`,
    { method: 'GET' },
    { emitOn401: false, retrySyncOn403: true }
  );
  const data = await parseSafeJson(res);
  return {
    ok: res.ok,
    status: res.status,
    data,
    error: typeof data?.error === 'string' ? data.error : undefined,
    code: typeof data?.code === 'string' ? data.code : undefined,
  };
};

export const updateHomeAiQuota = async (
  homeId: string,
  quota: Partial<HomeAiQuotaConfig>
): Promise<AiApiResult<{ success: boolean; homeId: string; quota: HomeAiQuotaConfig }>> => {
  return callAuthenticatedAiEndpoint(
    '/api/ai/quota',
    { homeId, ...quota },
    { method: 'PUT', emitOn401: true }
  );
};
