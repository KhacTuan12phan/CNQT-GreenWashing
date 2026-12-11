import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts', 'src/scripts/migrate.ts', 'src/scripts/seed.ts', 'src/scripts/make-admin.ts', 'src/scripts/embed-rules.ts'],
  format: ['esm'],
  platform: 'node',
  target: 'node20',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  // Đóng gói luôn package nội bộ (export thẳng mã TS)
  noExternal: ['@cnqt/shared'],
});
