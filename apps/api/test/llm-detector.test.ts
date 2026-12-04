import type Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { createClaimDetector } from '../src/modules/claims/detector';
import { locateQuote, toDetectedClaims } from '../src/modules/claims/llm-detector';
import { computeCostUsd } from '../src/modules/llm/pricing';
import { callStructured, type MessagesClient } from '../src/modules/llm/structured';
import { z } from 'zod';
import { testEnv } from './helpers';

const LISTING = {
  title: 'Recycled Polyester Puffer Jacket',
  description: 'Stay warm while saving the planet. Made with recycled materials.',
  bullets: ['Eco-friendly fabric', 'Machine washable'],
  badges: ['Eco Certified'],
  composition: '20% recycled polyester, 80% polyester',
};

function message(text: string, over: Partial<Anthropic.Message> = {}): Anthropic.Message {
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
      input_tokens: 1000,
      output_tokens: 200,
      cache_creation_input_tokens: null,
      cache_read_input_tokens: null,
    } as Anthropic.Usage,
    ...over,
  } as Anthropic.Message;
}

/** Client giả: trả lần lượt các phản hồi đã định sẵn và ghi lại request. */
function fakeClient(responses: (Anthropic.Message | Error)[]) {
  const calls: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const client: MessagesClient = {
    messages: {
      create: async (body) => {
        calls.push(body);
        const next = responses.shift();
        if (!next) throw new Error('no more responses');
        if (next instanceof Error) throw next;
        return next;
      },
    },
  };
  return { client, calls };
}

const claim = (over: Record<string, unknown>) => ({
  source: 'title',
  source_index: null,
  quote: 'Recycled Polyester',
  type: 'C2_material',
  specificity: 0.55,
  target_fiber: 'Polyester',
  target_qualifier: 'recycled',
  claimed_share_pct: null,
  share_implied: true,
  confidence: 0.9,
  rationale: 'Tuyên bố vật liệu tái chế cho toàn bộ sản phẩm.',
  ...over,
});

describe('LLM claim detector', () => {
  it('sends a schema-constrained request and maps claims with verbatim spans', async () => {
    const out = {
      claims: [
        claim({ claimed_share_pct: 100 }),
        claim({ source: 'description', quote: 'saving the planet', type: 'C1_generic', target_fiber: null, target_qualifier: null, share_implied: false }),
        claim({ source: 'bullet', source_index: 0, quote: 'eco-friendly', type: 'C1_generic', target_fiber: null, target_qualifier: null }),
        // trích dẫn bịa → bị loại
        claim({ source: 'description', quote: 'carbon neutral shipping', type: 'C4_climate', target_fiber: null }),
        // index ngoài phạm vi → bị loại
        claim({ source: 'badge', source_index: 5, quote: 'Eco Certified', type: 'C3_certification' }),
      ],
    };
    const { client, calls } = fakeClient([message(JSON.stringify(out))]);
    const detector = createClaimDetector(testEnv({ CLAIM_DETECTOR: 'llm', ANTHROPIC_MODEL: 'claude-opus-5-5' }), client);
    const res = await detector.detect(LISTING);

    expect(calls).toHaveLength(1);
    expect(calls[0]!.model).toBe('claude-opus-5-5');
    expect(calls[0]!.output_config?.format?.type).toBe('json_schema');
    expect(calls[0]!.output_config?.effort).toBe('low');

    expect(res.meta).toMatchObject({ detector: 'llm', model: 'claude-opus-5-5', droppedClaims: 2, fallbackReason: null });
    expect(res.claims.map((c) => [c.source, c.text, c.spanStart])).toEqual([
      ['title', 'Recycled Polyester', 0],
      ['description', 'saving the planet', 16],
      ['bullet', 'Eco-friendly', 0], // khớp không phân biệt hoa thường, trả về văn bản gốc
    ]);
    expect(res.claims[0]).toMatchObject({ targetFiber: 'polyester', claimedSharePct: 100, shareImplied: true, detector: 'llm' });
    // C1: không mang share
    expect(res.claims[1]).toMatchObject({ claimedSharePct: null, shareImplied: false });

    expect(res.llmCall).toMatchObject({
      purpose: 'claim_extraction',
      status: 'ok',
      inputTokens: 1000,
      outputTokens: 200,
      retries: 0,
      costUsd: computeCostUsd('claude-opus-5-5', { inputTokens: 1000, outputTokens: 200 }),
    });
    expect(res.llmCall!.promptHash).toHaveLength(32);
  });

  it('retries once on invalid JSON, summing tokens', async () => {
    const { client, calls } = fakeClient([message('not json'), message(JSON.stringify({ claims: [] }))]);
    const res = await createClaimDetector(testEnv({ CLAIM_DETECTOR: 'llm' }), client).detect(LISTING);
    expect(calls).toHaveLength(2);
    expect(res.meta.detector).toBe('llm');
    expect(res.claims).toEqual([]);
    expect(res.llmCall).toMatchObject({ status: 'ok', retries: 1, inputTokens: 2000, outputTokens: 400 });
  });

  it('falls back to heuristics on refusal and keeps the log record', async () => {
    const refusal = message('', {
      stop_reason: 'refusal',
      stop_details: { type: 'refusal', category: null, explanation: null } as unknown as Anthropic.Message['stop_details'],
    });
    const { client } = fakeClient([refusal]);
    const res = await createClaimDetector(testEnv({ CLAIM_DETECTOR: 'llm' }), client).detect(LISTING);
    expect(res.meta).toMatchObject({ detector: 'heuristic', fallbackReason: 'llm_refused' });
    expect(res.llmCall).toMatchObject({ status: 'refused' });
    expect(res.claims.length).toBeGreaterThan(0);
    expect(res.claims.every((c) => c.detector === 'heuristic')).toBe(true);
  });

  it('falls back to heuristics on API errors', async () => {
    const { client } = fakeClient([new Error('connect ECONNREFUSED')]);
    const res = await createClaimDetector(testEnv({ CLAIM_DETECTOR: 'auto' }), client).detect(LISTING);
    expect(res.meta).toMatchObject({ detector: 'heuristic', fallbackReason: 'llm_error' });
    expect(res.llmCall).toMatchObject({ status: 'error', inputTokens: null, costUsd: null });
    expect(res.llmCall!.error).toContain('ECONNREFUSED');
  });

  it('gives up after repeated schema violations', async () => {
    const bad = JSON.stringify({ claims: [{ quote: 'x' }] });
    const { client, calls } = fakeClient([message(bad), message(bad)]);
    const res = await createClaimDetector(testEnv({ CLAIM_DETECTOR: 'llm' }), client).detect(LISTING);
    expect(calls).toHaveLength(2);
    expect(res.meta.fallbackReason).toBe('llm_invalid_output');
    expect(res.llmCall).toMatchObject({ status: 'invalid_output', retries: 1 });
  });

  it('uses heuristics without an API key in auto mode, and always in heuristic mode', async () => {
    const auto = await createClaimDetector(testEnv({ CLAIM_DETECTOR: 'auto' })).detect(LISTING);
    expect(auto.meta).toMatchObject({ detector: 'heuristic', fallbackReason: 'no_api_key' });
    expect(auto.llmCall).toBeNull();
    const { client, calls } = fakeClient([]);
    const h = await createClaimDetector(testEnv({ CLAIM_DETECTOR: 'heuristic' }), client).detect(LISTING);
    expect(h.meta).toMatchObject({ detector: 'heuristic', fallbackReason: null });
    expect(calls).toHaveLength(0);
  });
});

describe('verbatim guard', () => {
  it('locates repeated quotes at distinct positions', () => {
    const taken = new Set<string>();
    const a = locateQuote('eco tee, eco bag', 'eco', taken)!;
    taken.add(`${a[0]}:${a[1]}`);
    const b = locateQuote('eco tee, eco bag', 'eco', taken)!;
    expect([a, b]).toEqual([
      [0, 3],
      [9, 12],
    ]);
    expect(locateQuote('Áo thân thiện với môi trường', 'than thien voi moi truong', new Set())).toEqual([3, 28]);
    expect(locateQuote('plain text', 'not here', new Set())).toBeNull();
  });

  it('drops duplicate claims of the same type and span', () => {
    const out = {
      claims: [claim({}), claim({})] as never,
    };
    const { claims, dropped } = toDetectedClaims({ title: 'Recycled Polyester', description: '', bullets: [], badges: [] }, out);
    expect(claims).toHaveLength(1);
    expect(dropped).toBe(1);
  });
});

describe('callStructured / pricing', () => {
  it('computes cost from usage including cache tokens', () => {
    expect(computeCostUsd('claude-opus-5-5', { inputTokens: 1_000_000, outputTokens: 100_000 })).toBe(6);
    expect(
      computeCostUsd('claude-sonnet-5-5', {
        inputTokens: 0,
        outputTokens: 0,
        cacheCreationInputTokens: 1_000_000,
        cacheReadInputTokens: 1_000_000,
      }),
    ).toBe(2.6); // đọc cache Sonnet 5.5: $0.10/MTok
    expect(computeCostUsd('unknown-model', { inputTokens: 10, outputTokens: 10 })).toBeNull();
    expect(computeCostUsd('unknown-model', { inputTokens: 1_000_000, outputTokens: 0 }, { inputPerMTok: 1, outputPerMTok: 2 })).toBe(1);
  });

  it('omits effort when configured as none and hashes the prompt deterministically', async () => {
    const { client, calls } = fakeClient([message('{"a":1}'), message('{"a":1}')]);
    const call = {
      purpose: 't',
      schemaName: 's',
      jsonSchema: { type: 'object' },
      validator: z.object({ a: z.number() }),
      system: 'sys',
      user: 'u',
    };
    const r1 = await callStructured(client, { model: 'claude-haiku-5-5', effort: 'none' }, call);
    const r2 = await callStructured(client, { model: 'claude-haiku-5-5', effort: 'none' }, call);
    expect(calls[0]!.output_config).toEqual({ format: { type: 'json_schema', schema: { type: 'object' } } });
    expect(r1.ok && r2.ok).toBe(true);
    expect(r1.record.promptHash.equals(r2.record.promptHash)).toBe(true);
  });
});
