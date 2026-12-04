'use client';

import type { ApiError } from '@cnqt/shared';
import { publicEnv } from './env';
import { getSupabaseBrowser } from './supabase/client';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** Gọi Fastify API kèm access token Supabase hiện tại. */
export async function api<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const { data } = await getSupabaseBrowser().auth.getSession();
  const token = data.session?.access_token;

  let res: Response;
  try {
    res = await fetch(`${publicEnv.apiUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiClientError(0, 'NETWORK', 'Network error');
  }

  if (res.ok) return (await res.json()) as T;

  let err: ApiError['error'] | undefined;
  try {
    err = ((await res.json()) as ApiError).error;
  } catch {
    /* body không phải JSON */
  }
  throw new ApiClientError(res.status, err?.code ?? 'HTTP_' + res.status, err?.message ?? res.statusText, err?.requestId, err?.details);
}
