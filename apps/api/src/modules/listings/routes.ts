import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  listingDetailSchema,
  listingInputSchema,
  listingListQuerySchema,
  listingListResponseSchema,
  WRITER_ROLES,
} from '@cnqt/shared';
import { actorFromRequest } from '../../lib/audit';
import { tenantCtx } from '../../lib/context';
import { Errors } from '../../lib/errors';
import type { ClaimDetector } from '../claims/detector';
import type { ListingVerifier } from '../verification/service';
import { cloudinaryConfig, createUploadSignature, isTenantAsset } from './cloudinary';
import { analyzeListing } from './service';
import type { ListingStore } from './store';

const idParams = z.object({ id: z.uuid() });
const ASSET_KINDS = ['product', 'certificate'] as const;

const writeAuth = {
  auth: { mode: 'any' as const, scopes: ['listings:write' as const], roles: WRITER_ROLES },
};
const readAuth = { auth: { mode: 'any' as const, scopes: ['listings:read' as const] } };
const writerUserAuth = { auth: { mode: 'user' as const, roles: WRITER_ROLES } };

const signatureSchema = z.object({
  cloudName: z.string(),
  apiKey: z.string(),
  timestamp: z.number().int(),
  folder: z.string(),
  signature: z.string(),
  uploadUrl: z.string(),
});

const assetSchema = listingDetailSchema.shape.assets.element;

export interface ListingRoutesOptions {
  store: ListingStore;
  detector: ClaimDetector;
  /** G3: thẩm định ba nhánh (null = tắt, chỉ phân tích G2). */
  verifier: ListingVerifier | null;
}

export const listingRoutes: FastifyPluginAsyncZod<ListingRoutesOptions> = async (app, opts) => {
  const { env } = app.deps;
  const { store, detector, verifier } = opts;
  const now = () => app.deps.now?.() ?? new Date();

  /** API key: trừ hạn mức tháng (1 đơn vị / sản phẩm) trước khi xử lý. */
  const chargeQuota = async (req: { principal: import('../../auth/types').Principal | null }) => {
    if (req.principal?.kind === 'apiKey') await store.consumeQuota(req.principal.apiKeyId, 1);
  };

  app.post(
    '/api/v1/listings/analyze',
    {
      config: writeAuth,
      schema: {
        tags: ['listings'],
        summary:
          'Phân tích một sản phẩm: thành phần sợi, phát hiện/phân loại tuyên bố xanh (C1-C6) và thẩm định ba nhánh',
        description:
          'Kết quả là gợi ý để con người rà soát, không phải kết luận pháp lý. Mỗi claim được thẩm định theo ' +
          '(a) nhất quán thuộc tính, (b) chứng nhận, (c) quy tắc pháp lý (chỉ trích rule trong tập truy xuất). ' +
          'Nếu gửi externalId đã tồn tại, sản phẩm được cập nhật và phân tích lại. Mỗi lần gọi bằng API key trừ ' +
          '1 đơn vị hạn mức tháng.',
        body: listingInputSchema,
        response: { 200: listingDetailSchema },
        security: [{ apiKey: [] }, { bearer: [] }],
      },
    },
    async (req) => {
      const ctx = tenantCtx(req);
      await chargeQuota(req);
      const { detail } = await analyzeListing({ store, detector, verifier }, ctx, actorFromRequest(req), req.body);
      return detail;
    },
  );

  app.post(
    '/api/v1/listings/:id/analyze',
    {
      config: writeAuth,
      schema: {
        tags: ['listings'],
        summary: 'Phân tích lại một sản phẩm đã lưu (vd sau khi đổi bộ phát hiện)',
        params: idParams,
        response: { 200: listingDetailSchema },
        security: [{ apiKey: [] }, { bearer: [] }],
      },
    },
    async (req) => {
      const ctx = tenantCtx(req);
      const input = await store.loadInput(ctx, req.params.id);
      if (!input) throw Errors.notFound('Sản phẩm');
      await chargeQuota(req);
      const { detail } = await analyzeListing({ store, detector, verifier }, ctx, actorFromRequest(req), input, {
        listingId: req.params.id,
      });
      return detail;
    },
  );

  app.post(
    '/api/v1/listings/:id/verify',
    {
      config: writeAuth,
      schema: {
        tags: ['listings'],
        summary: 'Thẩm định lại ba nhánh cho một sản phẩm đã phân tích (vd sau khi cập nhật sổ đăng ký chứng nhận)',
        description:
          'Không phát hiện lại claim. Kết quả cũ của nhánh thẩm định bị thay thế; lịch sử rà soát được giữ. ' +
          'Mỗi lần gọi bằng API key trừ 1 đơn vị hạn mức tháng.',
        params: idParams,
        response: { 200: listingDetailSchema },
        security: [{ apiKey: [] }, { bearer: [] }],
      },
    },
    async (req) => {
      if (!verifier) throw Errors.notConfigured('Thẩm định');
      const ctx = tenantCtx(req);
      const exists = await store.getDetail(ctx, req.params.id);
      if (!exists) throw Errors.notFound('Sản phẩm');
      await chargeQuota(req);
      const detail = await verifier.verify(ctx, actorFromRequest(req), req.params.id);
      if (!detail) throw Errors.notFound('Sản phẩm');
      return detail;
    },
  );

  app.get(
    '/api/v1/listings',
    {
      config: readAuth,
      schema: {
        tags: ['listings'],
        summary: 'Danh sách sản phẩm của tenant',
        querystring: listingListQuerySchema,
        response: { 200: listingListResponseSchema },
        security: [{ apiKey: [] }, { bearer: [] }],
      },
    },
    async (req) => store.list(tenantCtx(req), req.query),
  );

  app.get(
    '/api/v1/listings/:id',
    {
      config: readAuth,
      schema: {
        tags: ['listings'],
        summary: 'Chi tiết phân tích một sản phẩm',
        params: idParams,
        response: { 200: listingDetailSchema },
        security: [{ apiKey: [] }, { bearer: [] }],
      },
    },
    async (req) => {
      const detail = await store.getDetail(tenantCtx(req), req.params.id);
      if (!detail) throw Errors.notFound('Sản phẩm');
      return detail;
    },
  );

  app.post(
    '/api/v1/uploads/cloudinary-signature',
    {
      config: writerUserAuth,
      schema: {
        tags: ['listings'],
        summary: 'Chữ ký upload ảnh trực tiếp lên Cloudinary (ảnh sản phẩm / ảnh chứng nhận)',
        body: z.object({ kind: z.enum(ASSET_KINDS) }),
        response: { 200: signatureSchema },
      },
    },
    async (req) => {
      const cfg = cloudinaryConfig(env);
      if (!cfg) throw Errors.notConfigured('Cloudinary');
      return createUploadSignature(cfg, tenantCtx(req).tenantId, req.body.kind, now());
    },
  );

  app.post(
    '/api/v1/listings/:id/assets',
    {
      config: writerUserAuth,
      schema: {
        tags: ['listings'],
        summary: 'Gắn ảnh đã upload lên Cloudinary vào sản phẩm',
        params: idParams,
        body: z.object({
          kind: z.enum(ASSET_KINDS),
          publicId: z.string().min(1).max(300),
          secureUrl: z.url().max(1000),
          width: z.number().int().positive().nullable().default(null),
          height: z.number().int().positive().nullable().default(null),
        }),
        response: { 201: assetSchema },
      },
    },
    async (req, reply) => {
      const cfg = cloudinaryConfig(env);
      if (!cfg) throw Errors.notConfigured('Cloudinary');
      const ctx = tenantCtx(req);
      if (!isTenantAsset(cfg, ctx.tenantId, req.body.publicId, req.body.secureUrl)) {
        throw Errors.badRequest('Ảnh không thuộc thư mục Cloudinary của tenant');
      }
      const asset = await store.addAsset(ctx, actorFromRequest(req), req.params.id, req.body);
      if (!asset) throw Errors.notFound('Sản phẩm');
      return reply.status(201).send(asset);
    },
  );
};
