/**
 * Cấp/thu hồi quyền quản trị nền tảng (CRUD rules, sổ chứng nhận chung).
 * Người dùng phải đã đăng nhập ít nhất một lần và hoàn tất onboarding.
 *
 * Dùng: pnpm db:make-admin <email>           (cấp)
 *       pnpm db:make-admin <email> --revoke  (thu hồi)
 */
import { scriptClient } from './_db';

async function main() {
  const email = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const revoke = process.argv.includes('--revoke');
  if (!email) {
    console.error('Dùng: pnpm db:make-admin <email> [--revoke]');
    process.exit(1);
  }
  const client = scriptClient();
  await client.connect();
  try {
    const res = await client.query(
      `update public.users u set is_platform_admin = $2
         from auth.users au
        where au.id = u.id and lower(au.email) = lower($1)
       returning u.id, u.tenant_id`,
      [email, !revoke],
    );
    if (res.rowCount === 0) {
      console.error('Không tìm thấy người dùng (đã đăng nhập và tạo/tham gia tenant chưa?).');
      process.exit(1);
    }
    const row = res.rows[0] as { id: string; tenant_id: string };
    await client.query(
      `insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, after)
       values ($1, null, $2, 'user', $3, $4)`,
      [row.tenant_id, revoke ? 'platform_admin.revoke' : 'platform_admin.grant', row.id, JSON.stringify({ via: 'cli' })],
    );
    console.log(`${revoke ? 'Đã thu hồi' : 'Đã cấp'} quyền platform admin.`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
