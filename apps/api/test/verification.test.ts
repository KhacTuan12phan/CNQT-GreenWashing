import type Anthropic from '@anthropic-ai/sdk';
import type { FastifyInstance } from 'fastify';
import type { ListingDetail, RegistryRecord, SchemeInfo } from '@cnqt/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClaimDetector } from '../src/modules/claims/detector';
import type { MessagesClient } from '../src/modules/llm/structured';
import { analyzeListing } from '../src/modules/listings/service';
import { createHttpEmbedder, EMBEDDING_DIM, type Embedder } from '../src/modules/verification/embedder';
import {
  createLegalJudgeWith,
  toItemJudgements,
  type LegalJudgeItem,
} from '../src/modules/verification/legal-judge';
import { createListingVerifier } from '../src/modules/verification/service';
import { memoryListingStore } from './memory-listing-store';
import { memoryVerificationStore, testRules } from './memory-verification-store';
import { memoryStore, signUserToken, testApp, testEnv } from './helpers';

const TENANT = '00000000-0000-4000-8000-0000000000a1';
const ctx = { tenantId: TENANT, userId: null };
const actor = { tenantId: TENANT, requestId: 'test' };
const SETTINGS = { model: 'claude-opus-5-5', effort: 'none' as const };

const LISTING = {
  title: 'Recycled Polyester Puffer Jacket',
  description: 'Carbon neutral thanks to offsetting. An eco-friendly choice.',
  bullets: ['Organic cotton lining'],
  badges: ['Eco Certified'],
  composition: 'Shell: 20% recycled polyester, 80% polyester; Lining: 100% organic cotton',
  certifications: [{ label: 'Eco Certified' }, { label: 'GOTS', licenseNo: 'DEMO-GOTS-0001' }],
  imageUrls: [],
  currency: 'EUR',
  brand: 'Lumi Threads',
};

const SCHEMES: SchemeInfo[] = [
  {
    id: 's-gots',
    code: 'GOTS',
    name: 'Global Organic Textile Standard',
    aliases: ['GOTS'],
    covers: ['organic_fiber'],
  },
];
const REGISTRY: RegistryRecord[] = [
  {
    schemeId: 's-gots',
    licenseNo: 'DEMO-GOTS-0001',
    holderName: 'Lumi Threads Manufacturing Co. (demo)',
    scope: 'Knitted apparel',
    status: 'valid',
    validFrom: '2026-01-01',
    validTo: '2027-12-31',
    isDemo: true,
    tenantOwned: false,
  },
];

const heuristicDetector = createClaimDetector(testEnv({ CLAIM_DETECTOR: 'heuristic' }));

async function setup(
  opts: { embedder?: Embedder | null; client?: MessagesClient | null; dense?: string[] } = {},
) {
  const mem = memoryListingStore();
  const rules = testRules();
  const vs = memoryVerificationStore(mem, {
    rules,
    schemes: SCHEMES,
    registry: REGISTRY,
    settings: { tau: 3, topK: 2 },
    dense: opts.dense,
  });
  const verifier = createListingVerifier({
    store: vs.store,
    judge: createLegalJudgeWith(opts.client ?? null, SETTINGS, 'no_api_key'),
    embedder: opts.embedder ?? null,
    now: () => new Date('2026-12-11T00:00:00Z'),
  });
  const { detail } = await analyzeListing(
    { store: mem.store, detector: heuristicDetector, verifier },
    ctx,
    actor,
    LISTING,
  );
  return { mem, vs, rules, detail, verifier };
}

const byClaim = (d: ListingDetail, text: string) => {
  const claim = d.claims.find((c) => c.text === text);
  if (!claim) throw new Error(`không có claim "${text}"`);
  return { claim, rows: d.verifications.filter((v) => v.claimId === claim.id) };
};

describe('thẩm định ba nhánh (bộ luật dự phòng, chỉ BM25)', () => {
  it('nhánh (a): "Recycled Polyester" ngụ ý 100% nhưng vỏ chỉ có 20% → gây hiểu lầm, cần rà soát', async () => {
    const { detail } = await setup();
    const { claim, rows } = byClaim(detail, 'Recycled Polyester');
    const attr = rows.find((r) => r.branch === 'attribute');
    expect(attr).toMatchObject({
      verdict: 'potentially_misleading',
      reason: 'exceeds_tau',
      deltaF: 80,
      tau: 3,
      judge: 'rule',
    });
    const legal = rows.find((r) => r.branch === 'legal')!;
    expect(legal.verdict).toBe('potentially_misleading');
    expect(legal.rule?.code).toBe('EU-UCPD-ANNEXI-4b');
    // Trích dẫn luôn nằm trong tập truy xuất (top-k = 2 cho mỗi khu vực)
    expect(legal.retrieved.map((r) => r.code)).toContain(legal.rule!.code);
    expect(legal.retrieved.length).toBeLessThanOrEqual(2 * 3);
    expect(claim).toMatchObject({ finalVerdict: 'potentially_misleading', needsReview: true });
  });

  it('nhánh (b): GOTS hợp lệ phủ "organic"; nhãn tự đặt không khớp hệ thống nào', async () => {
    const { detail } = await setup();
    const organic = byClaim(detail, 'Organic cotton');
    expect(organic.rows.find((r) => r.branch === 'certification')).toMatchObject({
      verdict: 'substantiated',
      reason: 'covered',
    });
    expect(organic.rows.find((r) => r.branch === 'attribute')).toMatchObject({
      verdict: 'potentially_misleading',
      reason: 'exceeds_tau',
    });

    const eco = byClaim(detail, 'Eco Certified');
    expect(eco.rows.find((r) => r.branch === 'certification')).toMatchObject({
      verdict: 'insufficient_info',
      reason: 'scheme_unknown',
    });
    expect(eco.rows.find((r) => r.branch === 'legal')?.rule?.code).toBe('EU-UCPD-ANNEXI-2a');

    const gots = detail.verifications.find((v) => v.branch === 'certification' && v.reason === 'valid');
    expect(gots?.evidence).toMatchObject({ licenseNo: 'DEMO-GOTS-0001', registry: { status: 'valid' } });
  });

  it('nhánh (c): trung hoà carbon nhờ bù trừ và "eco-friendly" chung chung', async () => {
    const { detail } = await setup();
    expect(
      byClaim(detail, 'Carbon neutral thanks to offsetting').rows.find((r) => r.branch === 'legal')?.rule
        ?.code,
    ).toBe('EU-UCPD-ANNEXI-4c');
    expect(byClaim(detail, 'eco-friendly').rows.find((r) => r.branch === 'legal')?.rule?.code).toBe(
      'EU-UCPD-ANNEXI-4a',
    );
    expect(detail.verification).toMatchObject({
      judge: 'heuristic',
      fallbackReason: 'no_api_key',
      retrieval: 'bm25',
      retrievalNote: 'ml_disabled',
      tau: 3,
      topK: 2,
      jurisdictions: ['EU', 'UK', 'US'],
    });
    expect(detail.verifiedAt).not.toBeNull();
  });

  it('mọi dòng nhánh pháp lý có kết luận đều trích rule trong tập truy xuất (như ràng buộc DB)', async () => {
    const { detail } = await setup();
    for (const v of detail.verifications.filter((x) => x.branch === 'legal')) {
      if (v.verdict === 'insufficient_info') continue;
      expect(v.rule).not.toBeNull();
      expect(v.retrieved.some((r) => r.id === v.rule!.id)).toBe(true);
    }
  });
});

describe('truy xuất lai BM25 + vector', () => {
  const fakeEmbedder = (fail = false): Embedder => ({
    embed: async (texts) => {
      if (fail) throw new Error('ml_unreachable: connect ECONNREFUSED');
      return {
        embeddings: texts.map(() => Array.from({ length: EMBEDDING_DIM }, () => 0.05)),
        model: 'fake',
      };
    },
  });

  it('có embedding → hybrid, rule từ vector được đánh dấu "dense"', async () => {
    const { detail, vs } = await setup({ embedder: fakeEmbedder() });
    expect(detail.verification).toMatchObject({ retrieval: 'hybrid', retrievalNote: null });
    expect(vs.denseCalls.length).toBe(detail.claims.length);
    expect(vs.denseCalls.every((c) => c.dim === EMBEDDING_DIM)).toBe(true);
    const retrieved = detail.verifications.filter((v) => v.branch === 'legal').flatMap((v) => v.retrieved);
    expect(retrieved.some((r) => r.via.includes('dense'))).toBe(true);
  });

  it('dịch vụ ML lỗi → chỉ BM25, ghi lý do', async () => {
    const { detail } = await setup({ embedder: fakeEmbedder(true) });
    expect(detail.verification).toMatchObject({ retrieval: 'bm25' });
    expect(detail.verification.retrievalNote).toMatch(/ml_unreachable/);
    expect(
      detail.verifications.some((v) => v.branch === 'legal' && v.verdict === 'potentially_misleading'),
    ).toBe(true);
  });
});

function message(text: string): Anthropic.Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content: [{ type: 'text', text, citations: null } as Anthropic.TextBlock],
    stop_reason: 'end_turn',
    stop_sequence: null,
    stop_details: null,
    usage: {
      input_tokens: 2000,
      output_tokens: 300,
      cache_creation_input_tokens: null,
      cache_read_input_tokens: null,
    } as Anthropic.Usage,
  } as Anthropic.Message;
}

function fakeClient(reply: (body: Anthropic.MessageCreateParamsNonStreaming) => Anthropic.Message | Error) {
  const calls: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const client: MessagesClient = {
    messages: {
      create: async (body) => {
        calls.push(body);
        const r = reply(body);
        if (r instanceof Error) throw r;
        return r;
      },
    },
  };
  return { client, calls };
}

/** Đọc lại danh sách claim + rule ứng viên từ prompt mà service gửi cho LLM. */
function promptClaims(body: Anthropic.MessageCreateParamsNonStreaming) {
  const content = body.messages[0]!.content as string;
  const json = content.slice(content.indexOf('<input>') + 7, content.indexOf('</input>'));
  return (
    JSON.parse(json) as {
      claims: { claim_index: number; text: string; candidate_rules: { rule_code: string }[] }[];
    }
  ).claims;
}

describe('LLM giám khảo', () => {
  it('giữ kết luận có trích dẫn hợp lệ, hạ kết luận trích rule ngoài tập truy xuất, claim thiếu thì dùng luật dự phòng', async () => {
    const { client, calls } = fakeClient((body) => {
      const claims = promptClaims(body);
      const first = claims[0]!;
      const second = claims[1]!;
      return message(
        JSON.stringify({
          judgements: [
            {
              claim_index: first.claim_index,
              verdict: 'potentially_misleading',
              rule_code: first.candidate_rules[0]!.rule_code,
              rationale: 'Cần kiểm tra tỷ lệ.',
              confidence: 0.8,
            },
            {
              claim_index: second.claim_index,
              verdict: 'potentially_misleading',
              rule_code: 'FAKE-RULE-1',
              rationale: 'Trích sai.',
              confidence: 0.9,
            },
          ],
        }),
      );
    });
    const { detail, vs } = await setup({ client });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.system).toContain('not a legal conclusion');
    expect(vs.llmCalls).toHaveLength(1);
    expect(vs.llmCalls[0]).toMatchObject({
      purpose: 'legal_judge',
      status: 'ok',
      schemaName: 'legal_judge_v1',
    });

    const legal = detail.verifications.filter((v) => v.branch === 'legal');
    const llm = legal.filter((v) => v.judge === 'llm');
    expect(llm).toHaveLength(2);
    const ok = llm.find((v) => v.citationValid === true)!;
    expect(ok).toMatchObject({ verdict: 'potentially_misleading', reason: 'judged', confidence: 0.8 });
    expect(ok.retrieved.some((r) => r.id === ok.rule!.id)).toBe(true);
    const bad = llm.find((v) => v.citationValid === false)!;
    expect(bad).toMatchObject({ verdict: 'insufficient_info', reason: 'citation_invalid', rule: null });
    // claim có trích dẫn sai luôn cần rà soát
    expect(detail.claims.find((c) => c.id === bad.claimId)?.needsReview).toBe(true);
    // Các claim LLM không trả lời → bộ luật dự phòng
    expect(legal.filter((v) => v.judge === 'heuristic').length).toBe(legal.length - 2);
    expect(detail.verification).toMatchObject({ judge: 'llm', fallbackReason: null });
  });

  it('LLM lỗi → bộ luật dự phòng, vẫn ghi lệnh gọi', async () => {
    const { client } = fakeClient(() => new Error('boom'));
    const { detail, vs } = await setup({ client });
    expect(detail.verification).toMatchObject({ judge: 'heuristic', fallbackReason: 'llm_error' });
    expect(vs.llmCalls[0]).toMatchObject({ purpose: 'legal_judge', status: 'error' });
    expect(
      detail.verifications.filter((v) => v.branch === 'legal').every((v) => v.judge === 'heuristic'),
    ).toBe(true);
  });

  it('kết luận không trích rule bị hạ về "chưa đủ thông tin"', () => {
    const rules = testRules();
    const item: LegalJudgeItem = {
      claim: {
        id: 'c',
        type: 'C1_generic',
        text: 'green',
        specificity: 0.1,
        targetFiber: null,
        targetQualifier: null,
        claimedSharePct: null,
        shareImplied: false,
        cues: [],
      },
      candidates: rules.filter((r) => r.claimTypes.includes('C1_generic')),
      findings: [],
    };
    const [j] = toItemJudgements([item], {
      judgements: [
        { claim_index: 0, verdict: 'substantiated', rule_code: null, rationale: 'x', confidence: 2 },
      ],
    });
    expect(j).toMatchObject({
      verdict: 'insufficient_info',
      reason: 'citation_invalid',
      citationValid: false,
      confidence: 1,
    });
  });
});

describe('client embedding HTTP', () => {
  const env = { ML_SERVICE_URL: 'http://ml:8000/', ML_INTERNAL_TOKEN: 'tok', ML_TIMEOUT_MS: 1000 };

  it('gửi token nội bộ và kiểm tra số chiều', async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const ok = createHttpEmbedder(env, (async (url: string, init: RequestInit) => {
      seen.push({ url, headers: init.headers as Record<string, string> });
      return new Response(
        JSON.stringify({ embeddings: [Array(EMBEDDING_DIM).fill(0.1)], model: 'm', dim: EMBEDDING_DIM }),
      );
    }) as typeof fetch);
    await expect(ok.embed(['a'])).resolves.toMatchObject({ model: 'm' });
    expect(seen[0]).toMatchObject({ url: 'http://ml:8000/v1/embed', headers: { 'x-internal-token': 'tok' } });

    const wrongDim = createHttpEmbedder(
      env,
      (async () => new Response(JSON.stringify({ embeddings: [[1, 2]] }))) as typeof fetch,
    );
    await expect(wrongDim.embed(['a'])).rejects.toThrow('ml_invalid_embeddings');
    const down = createHttpEmbedder(env, (async () => new Response('x', { status: 503 })) as typeof fetch);
    await expect(down.embed(['a'])).rejects.toThrow('ml_http_503');
  });
});

describe('HTTP: phân tích kèm thẩm định và POST /listings/:id/verify', () => {
  const ANALYST = '00000000-0000-4000-8000-0000000000b1';
  const VIEWER = '00000000-0000-4000-8000-0000000000b2';
  const principals = memoryStore(
    {
      [ANALYST]: { tenantId: TENANT, role: 'analyst', isPlatformAdmin: false },
      [VIEWER]: { tenantId: TENANT, role: 'viewer', isPlatformAdmin: false },
    },
    {},
  );
  let app: FastifyInstance;
  let close: () => Promise<unknown>;
  let analyst: string;
  let viewer: string;

  beforeAll(async () => {
    const mem = memoryListingStore();
    const vs = memoryVerificationStore(mem, { rules: testRules(), schemes: SCHEMES, registry: REGISTRY });
    const listingVerifier = createListingVerifier({
      store: vs.store,
      judge: createLegalJudgeWith(null, SETTINGS, 'no_api_key'),
      embedder: null,
    });
    const t = await testApp(
      principals,
      { CLAIM_DETECTOR: 'heuristic' },
      { listingStore: mem.store, listingVerifier },
    );
    app = t.app;
    close = t.close;
    analyst = await signUserToken(ANALYST);
    viewer = await signUserToken(VIEWER);
  });
  afterAll(async () => {
    await close();
  });

  it('analyze trả về kết quả thẩm định; verify chạy lại; viewer không được ghi', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/listings/analyze',
      headers: { authorization: `Bearer ${analyst}` },
      payload: LISTING,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<ListingDetail>();
    expect(body.verifications.length).toBeGreaterThan(0);
    expect(body.claims.some((c) => c.finalVerdict === 'potentially_misleading')).toBe(true);

    const again = await app.inject({
      method: 'POST',
      url: `/api/v1/listings/${body.id}/verify`,
      headers: { authorization: `Bearer ${analyst}` },
    });
    expect(again.statusCode).toBe(200);
    expect(again.json<ListingDetail>().verifications.length).toBe(body.verifications.length);

    const denied = await app.inject({
      method: 'POST',
      url: `/api/v1/listings/${body.id}/verify`,
      headers: { authorization: `Bearer ${viewer}` },
    });
    expect(denied.statusCode).toBe(403);
    const missing = await app.inject({
      method: 'POST',
      url: '/api/v1/listings/00000000-0000-4000-8000-00000000ffff/verify',
      headers: { authorization: `Bearer ${analyst}` },
    });
    expect(missing.statusCode).toBe(404);
  });
});
