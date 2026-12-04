'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { ApiClientError } from './api';

const KNOWN = [
  'UNAUTHORIZED',
  'FORBIDDEN',
  'TENANT_REQUIRED',
  'VALIDATION_ERROR',
  'RATE_LIMITED',
  'NETWORK',
  'QUOTA_EXCEEDED',
  'NOT_CONFIGURED',
  'NOT_FOUND',
] as const;
type Known = (typeof KNOWN)[number];

/** Chuyển lỗi API thành thông báo đã dịch; lỗi nghiệp vụ khác dùng message của server. */
export function useApiErrorMessage() {
  const t = useTranslations('errors');
  const tc = useTranslations('common');
  return useCallback(
    (err: unknown): string => {
      if (err instanceof ApiClientError) {
        if ((KNOWN as readonly string[]).includes(err.code)) return t(err.code as Known);
        return err.message;
      }
      return tc('error');
    },
    [t, tc],
  );
}

export function useToastError() {
  const msg = useApiErrorMessage();
  return useCallback((err: unknown) => toast.error(msg(err)), [msg]);
}
