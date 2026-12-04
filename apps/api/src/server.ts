import { createClient } from '@supabase/supabase-js';
import { buildApp } from './app';
import { createDbPrincipalStore } from './auth/store';
import { createSupabaseVerifier } from './auth/verifier';
import { loadEnv } from './config/env';
import { createDatabase } from './db/pool';

async function main() {
  const env = loadEnv();
  const database = createDatabase(env);
  const supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const app = await buildApp({
    env,
    db: database.db,
    verifier: createSupabaseVerifier(env),
    store: createDbPrincipalStore(database.db),
    supabaseAdmin,
  });

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'shutting down');
    await app.close();
    await database.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ host: env.HOST, port: env.PORT });
  app.log.info(`API docs: http://localhost:${env.PORT}/docs`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
