'use client';

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { localizeListingDetail, type LocalizedListingDetail } from '@cnqt/shared';
import { useLocale } from 'next-intl';
import type {
  ApiKey,
  ApiKeyWithSecret,
  CreateApiKeyInput,
  CreateTenantInput,
  CreateWebhookInput,
  InviteMemberInput,
  Me,
  Member,
  MemberRole,
  Overview,
  Tenant,
  TenantSettings,
  TenantType,
  UpdateApiKeyInput,
  Webhook,
  ListingDetail,
  ListingInput,
  ListingListQuery,
  ListingListResponse,
} from '@cnqt/shared';
import { api } from './api';

export const qk = {
  me: ['me'] as const,
  overview: ['overview'] as const,
  apiKeys: ['api-keys'] as const,
  webhooks: ['webhooks'] as const,
  members: ['members'] as const,
  listings: ['listings'] as const,
  listing: (id: string) => ['listing', id] as const,
};

export const useMe = () => useQuery({ queryKey: qk.me, queryFn: () => api<Me>('GET', '/api/v1/me') });

/** Ngôn ngữ nội dung theo locale của URL (vi | en). */
export function useContentLanguage(): 'vi' | 'en' {
  return useLocale() === 'en' ? 'en' : 'vi';
}

export function useOverview(enabled = true) {
  const lang = useContentLanguage();
  return useQuery({
    queryKey: [...qk.overview, lang],
    queryFn: () => api<Overview>('GET', `/api/v1/tenant/overview?lang=${lang}`),
    enabled,
  });
}

export function useOnboarding() {
  const qc = useQueryClient();
  return {
    create: useMutation({
      mutationFn: (input: CreateTenantInput) => api<Tenant>('POST', '/api/v1/onboarding', input),
      onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }),
    }),
    joinDemo: useMutation({
      mutationFn: (type: TenantType) => api<Tenant>('POST', '/api/v1/onboarding/join-demo', { type }),
      onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }),
    }),
  };
}

export function useUpdateTenant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name?: string; settings?: Partial<TenantSettings> }) =>
      api<Tenant>('PATCH', '/api/v1/tenant', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }),
  });
}

/* ---------- API key ---------- */

export const useApiKeys = () => useQuery({ queryKey: qk.apiKeys, queryFn: () => api<ApiKey[]>('GET', '/api/v1/api-keys') });

export function useApiKeyMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: qk.apiKeys });
  return {
    create: useMutation({
      mutationFn: (input: Partial<CreateApiKeyInput> & { name: string }) =>
        api<ApiKeyWithSecret>('POST', '/api/v1/api-keys', input),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({ id, ...input }: UpdateApiKeyInput & { id: string }) =>
        api<ApiKey>('PATCH', `/api/v1/api-keys/${id}`, input),
      onSuccess: invalidate,
    }),
    rotate: useMutation({
      mutationFn: (id: string) => api<ApiKeyWithSecret>('POST', `/api/v1/api-keys/${id}/rotate`),
      onSuccess: invalidate,
    }),
    revoke: useMutation({
      mutationFn: (id: string) => api<ApiKey>('DELETE', `/api/v1/api-keys/${id}`),
      onSuccess: invalidate,
    }),
  };
}

/* ---------- Webhook ---------- */

export const useWebhooks = () => useQuery({ queryKey: qk.webhooks, queryFn: () => api<Webhook[]>('GET', '/api/v1/webhooks') });

export function useWebhookMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: qk.webhooks });
  return {
    create: useMutation({
      mutationFn: (input: CreateWebhookInput) =>
        api<{ webhook: Webhook; secret: string }>('POST', '/api/v1/webhooks', input),
      onSuccess: invalidate,
    }),
    toggle: useMutation({
      mutationFn: ({ id, active }: { id: string; active: boolean }) =>
        api<Webhook>('PATCH', `/api/v1/webhooks/${id}`, { active }),
      onSuccess: invalidate,
    }),
    rotate: useMutation({
      mutationFn: (id: string) => api<{ webhook: Webhook; secret: string }>('POST', `/api/v1/webhooks/${id}/rotate-secret`),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api<{ ok: true }>('DELETE', `/api/v1/webhooks/${id}`),
      onSuccess: invalidate,
    }),
  };
}

/* ---------- Thành viên ---------- */

export const useMembers = () => useQuery({ queryKey: qk.members, queryFn: () => api<Member[]>('GET', '/api/v1/members') });

export function useMemberMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: qk.members });
  return {
    invite: useMutation({
      mutationFn: (input: InviteMemberInput) => api<Member>('POST', '/api/v1/members/invite', input),
      onSuccess: invalidate,
    }),
    setRole: useMutation({
      mutationFn: ({ id, role }: { id: string; role: MemberRole }) => api<Member>('PATCH', `/api/v1/members/${id}`, { role }),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api<{ ok: true }>('DELETE', `/api/v1/members/${id}`),
      onSuccess: invalidate,
    }),
  };
}

/* ---------- Sản phẩm / phân tích (G2) ---------- */

export function useListings(query: Partial<ListingListQuery>) {
  const lang = useContentLanguage();
  const q = { ...query, lang };
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== '') params.set(k, String(v));
  return useQuery({
    queryKey: [...qk.listings, q],
    queryFn: () => api<ListingListResponse>('GET', `/api/v1/listings?${params.toString()}`),
    placeholderData: (prev) => prev,
  });
}

/** Chi tiết sản phẩm, đã đổi sang ngôn ngữ của URL (thiếu bản dịch → ngôn ngữ gốc, `fallback = true`). */
export function useListing(id: string) {
  const lang = useContentLanguage();
  return useQuery({
    queryKey: qk.listing(id),
    queryFn: () => api<ListingDetail>('GET', `/api/v1/listings/${id}`),
    select: (d): LocalizedListingDetail => localizeListingDetail(d, lang),
  });
}

/** Chi tiết nhiều sản phẩm cùng lúc (dùng chung cache với trang chi tiết), theo ngôn ngữ của URL. */
export function useListingDetails(ids: readonly string[]) {
  const lang = useContentLanguage();
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: qk.listing(id),
      queryFn: () => api<ListingDetail>('GET', `/api/v1/listings/${id}`),
    })),
    combine: (results) => ({
      data: results.flatMap((r) => (r.data ? [localizeListingDetail(r.data, lang)] : [])),
      isLoading: results.some((r) => r.isLoading),
      error: results.find((r) => r.error)?.error ?? null,
      refetch: () => results.forEach((r) => void r.refetch()),
    }),
  });
}

export function useListingMutations() {
  const qc = useQueryClient();
  const done = (d: ListingDetail) => {
    qc.setQueryData(qk.listing(d.id), d);
    void qc.invalidateQueries({ queryKey: qk.listings });
    void qc.invalidateQueries({ queryKey: qk.overview });
  };
  return {
    analyze: useMutation({
      mutationFn: (input: Partial<ListingInput> & { title: string }) => api<ListingDetail>('POST', '/api/v1/listings/analyze', input),
      onSuccess: done,
    }),
    reanalyze: useMutation({
      mutationFn: (id: string) => api<ListingDetail>('POST', `/api/v1/listings/${id}/analyze`),
      onSuccess: done,
    }),
    verify: useMutation({
      mutationFn: (id: string) => api<ListingDetail>('POST', `/api/v1/listings/${id}/verify`),
      onSuccess: done,
    }),
  };
}

export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
  uploadUrl: string;
}

/** Upload ảnh trực tiếp lên Cloudinary bằng chữ ký do API cấp, rồi gắn vào sản phẩm. */
export function useAssetUpload(listingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, kind }: { file: File; kind: 'product' | 'certificate' }) => {
      const sig = await api<UploadSignature>('POST', '/api/v1/uploads/cloudinary-signature', { kind });
      const form = new FormData();
      form.set('file', file);
      form.set('api_key', sig.apiKey);
      form.set('timestamp', String(sig.timestamp));
      form.set('folder', sig.folder);
      form.set('signature', sig.signature);
      const res = await fetch(sig.uploadUrl, { method: 'POST', body: form });
      if (!res.ok) throw new Error('Cloudinary upload failed');
      const up = (await res.json()) as { public_id: string; secure_url: string; width?: number; height?: number };
      return api('POST', `/api/v1/listings/${listingId}/assets`, {
        kind,
        publicId: up.public_id,
        secureUrl: up.secure_url,
        width: up.width ?? null,
        height: up.height ?? null,
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.listing(listingId) }),
  });
}
