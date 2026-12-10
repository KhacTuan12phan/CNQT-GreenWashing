'use client';

import { useEffect, type ReactNode } from 'react';
import { AppSidebar } from '@/components/app-sidebar';
import { ErrorBlock, LoadingBlock } from '@/components/common';
import { useRouter } from '@/i18n/navigation';
import { ApiClientError } from '@/lib/api';
import { useMe } from '@/lib/queries';

/** Khung ứng dụng: yêu cầu đã đăng nhập (proxy kiểm tra) và đã thuộc tenant (kiểm tra tại đây). */
export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const me = useMe();

  useEffect(() => {
    if (me.data && !me.data.tenant) router.replace('/onboarding');
    if (me.error instanceof ApiClientError && me.error.status === 401) router.replace('/login');
  }, [me.data, me.error, router]);

  if (me.isLoading || (me.data && !me.data.tenant)) {
    return (
      <div className="p-8">
        <LoadingBlock />
      </div>
    );
  }
  if (me.error || !me.data) {
    return (
      <div className="p-8">
        <ErrorBlock error={me.error} onRetry={() => me.refetch()} />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-wrap bg-paper text-ink lg:flex-nowrap">
      <AppSidebar me={me.data} />
      <main className="w-full min-w-0 px-5 pt-7 pb-16 sm:px-8 lg:w-auto lg:flex-1 lg:px-12">
        <div className="mx-auto max-w-[1160px]">{children}</div>
      </main>
    </div>
  );
}
