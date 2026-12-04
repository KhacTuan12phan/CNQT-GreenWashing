import fp from 'fastify-plugin';
import type { FastifyError } from 'fastify';
import { hasZodFastifySchemaValidationErrors, isResponseSerializationError } from 'fastify-type-provider-zod';
import { AppError } from '../lib/errors';

/** Chuẩn hoá mọi lỗi về dạng { error: { code, message, requestId, details } }. */
export const errorsPlugin = fp(
  async (app) => {
    app.setErrorHandler((err: FastifyError | AppError, req, reply) => {
      const requestId = req.id;

      if (err instanceof AppError) {
        return reply
          .status(err.statusCode)
          .send({ error: { code: err.code, message: err.message, requestId, details: err.details } });
      }

      if (hasZodFastifySchemaValidationErrors(err)) {
        return reply.status(400).send({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Dữ liệu đầu vào không hợp lệ',
            requestId,
            details: err.validation.map((v) => ({ path: v.instancePath, message: v.message })),
          },
        });
      }

      if (isResponseSerializationError(err)) {
        req.log.error({ err, cause: err.cause }, 'response serialization error');
        return reply.status(500).send({ error: { code: 'INTERNAL', message: 'Lỗi máy chủ', requestId } });
      }

      const status = err.statusCode ?? 500;
      if (status === 429) {
        return reply
          .status(429)
          .send({ error: { code: 'RATE_LIMITED', message: 'Quá nhiều yêu cầu, vui lòng thử lại sau', requestId } });
      }
      if (status < 500) {
        return reply.status(status).send({ error: { code: err.code ?? 'BAD_REQUEST', message: err.message, requestId } });
      }

      req.log.error({ err }, 'unhandled error');
      return reply.status(500).send({ error: { code: 'INTERNAL', message: 'Lỗi máy chủ', requestId } });
    });

    app.setNotFoundHandler((req, reply) => {
      reply.status(404).send({ error: { code: 'NOT_FOUND', message: `Không có route ${req.method} ${req.url}`, requestId: req.id } });
    });
  },
  { name: 'cnqt-errors' },
);
