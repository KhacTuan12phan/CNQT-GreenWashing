/**
 * Integration test RLS - chạy với DB Supabase thật đã migrate:
 *   TEST_DATABASE_URL=postgres://... pnpm --filter @cnqt/api test
 * Mọi thay đổi nằm trong một transaction và bị ROLLBACK ở cuối, không để lại dữ liệu.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('RLS cách ly tenant (cần TEST_DATABASE_URL)', { timeout: 30_000 }, () => {
  let c: pg.Client;
  let tenantA: string;
  let tenantB: string;

  const asTenant = async (tenantId: string) => {
    await c.query('set local role app_api');
    await c.query(`select set_config('app.tenant_id', $1, true), set_config('app.user_id', '', true)`, [tenantId]);
  };

  beforeAll(async () => {
    c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
    await c.connect();
    await c.query('begin');
    tenantA = (await c.query(`insert into tenants (name, type) values ('RLS test A', 'brand') returning id`)).rows[0].id;
    tenantB = (await c.query(`insert into tenants (name, type) values ('RLS test B', 'marketplace') returning id`)).rows[0].id;
    await c.query(`insert into listings (tenant_id, external_id, title) values ($1, 'rls-a', 'A item')`, [tenantA]);
    await c.query(`insert into listings (tenant_id, external_id, title) values ($1, 'rls-b', 'B item')`, [tenantB]);
  });

  afterAll(async () => {
    await c.query('rollback');
    await c.end();
  });

  it('tenant A chỉ thấy dữ liệu của A', async () => {
    await c.query('savepoint s1');
    await asTenant(tenantA);
    const rows = (await c.query(`select external_id from listings where external_id like 'rls-%'`)).rows;
    expect(rows.map((r) => r.external_id)).toEqual(['rls-a']);
    const tenants = (await c.query('select id from tenants')).rows;
    expect(tenants.map((r) => r.id)).toEqual([tenantA]);
    await c.query('rollback to savepoint s1');
    await c.query('reset role');
  });

  it('tenant A không ghi được dữ liệu gắn tenant B', async () => {
    await c.query('savepoint s2');
    await asTenant(tenantA);
    await expect(
      c.query(`insert into listings (tenant_id, external_id, title) values ($1, 'rls-x', 'x')`, [tenantB]),
    ).rejects.toThrow(/row-level security/);
    await c.query('rollback to savepoint s2');
    await c.query('reset role');
  });

  it('không đặt tenant → không thấy gì', async () => {
    await c.query('savepoint s3');
    await c.query('set local role app_api');
    const rows = (await c.query(`select 1 from listings where external_id like 'rls-%'`)).rows;
    expect(rows).toHaveLength(0);
    await c.query('rollback to savepoint s3');
    await c.query('reset role');
  });

  it('app_api không tự nâng mình thành platform admin', async () => {
    await c.query('savepoint s4');
    await asTenant(tenantA);
    await expect(c.query('update users set is_platform_admin = true')).rejects.toThrow(/permission denied/);
    await c.query('rollback to savepoint s4');
    await c.query('reset role');
  });

  it('audit_logs chỉ ghi thêm: không sửa/xoá được', async () => {
    await c.query('savepoint s5');
    await c.query(`insert into audit_logs (tenant_id, action, entity_type) values ($1, 'test', 'test')`, [tenantA]);
    await expect(c.query(`update audit_logs set action = 'x' where tenant_id = $1`, [tenantA])).rejects.toThrow(
      /append-only/,
    );
    await c.query('rollback to savepoint s5');
  });

  it('nhánh pháp lý phải trích rule nằm trong tập đã truy xuất', async () => {
    await c.query('savepoint s6');
    const listing = (await c.query(`select id from listings where external_id = 'rls-a'`)).rows[0].id;
    const rules = (await c.query('select id from rules limit 2')).rows.map((r) => r.id);
    if (rules.length < 2) {
      await c.query('rollback to savepoint s6');
      return; // chưa seed rules
    }
    await expect(
      c.query(
        `insert into verifications (tenant_id, listing_id, branch, verdict, rule_id, retrieved_rule_ids)
         values ($1, $2, 'legal', 'potentially_misleading', $3, array[$4]::uuid[])`,
        [tenantA, listing, rules[0], rules[1]],
      ),
    ).rejects.toThrow(/legal_citation_in_retrieved/);
    await c.query('rollback to savepoint s6');
  });
});
