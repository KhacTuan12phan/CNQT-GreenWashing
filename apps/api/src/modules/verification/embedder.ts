import type { Env } from '../../config/env';

/** Sinh embedding (384 chiều, chuẩn hoá L2) cho truy vấn/rule qua dịch vụ ML nội bộ. */
export interface Embedder {
  embed(texts: string[]): Promise<{ embeddings: number[][]; model: string }>;
}

export const EMBEDDING_DIM = 384;

export class EmbedderError extends Error {}

/** Client HTTP tới services/ml: POST /v1/embed { texts } → { embeddings, model, dim }. */
export function createHttpEmbedder(
  env: Pick<Env, 'ML_SERVICE_URL' | 'ML_INTERNAL_TOKEN' | 'ML_TIMEOUT_MS'>,
  fetchImpl: typeof fetch = fetch,
): Embedder {
  const base = env.ML_SERVICE_URL.replace(/\/+$/, '');
  return {
    async embed(texts) {
      if (texts.length === 0) return { embeddings: [], model: '' };
      let res: Response;
      try {
        res = await fetchImpl(`${base}/v1/embed`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(env.ML_INTERNAL_TOKEN ? { 'x-internal-token': env.ML_INTERNAL_TOKEN } : {}),
          },
          body: JSON.stringify({ texts }),
          signal: AbortSignal.timeout(env.ML_TIMEOUT_MS),
        });
      } catch (err) {
        throw new EmbedderError(
          `ml_unreachable: ${err instanceof Error ? err.message : String(err)}`.slice(0, 300),
        );
      }
      if (!res.ok) throw new EmbedderError(`ml_http_${res.status}`);
      const body = (await res.json()) as { embeddings?: unknown; model?: unknown };
      const embeddings = body.embeddings;
      if (
        !Array.isArray(embeddings) ||
        embeddings.length !== texts.length ||
        !embeddings.every(
          (e) => Array.isArray(e) && e.length === EMBEDDING_DIM && e.every((x) => typeof x === 'number'),
        )
      ) {
        throw new EmbedderError('ml_invalid_embeddings');
      }
      return {
        embeddings: embeddings as number[][],
        model: typeof body.model === 'string' ? body.model : 'unknown',
      };
    },
  };
}
