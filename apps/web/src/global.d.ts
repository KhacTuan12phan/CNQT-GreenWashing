import type { routing } from '@/i18n/routing';
import type messages from '../messages/vi.json';

// Kiểu chặt cho next-intl: key dịch sai sẽ lỗi lúc typecheck
declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
