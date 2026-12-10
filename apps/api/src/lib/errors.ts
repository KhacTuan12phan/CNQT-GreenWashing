export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const Errors = {
  unauthorized: (msg = 'Chưa xác thực') => new AppError(401, 'UNAUTHORIZED', msg),
  forbidden: (msg = 'Không có quyền thực hiện thao tác này') => new AppError(403, 'FORBIDDEN', msg),
  notFound: (what = 'Tài nguyên') => new AppError(404, 'NOT_FOUND', `${what} không tồn tại`),
  conflict: (msg: string) => new AppError(409, 'CONFLICT', msg),
  badRequest: (msg: string, details?: unknown) => new AppError(400, 'BAD_REQUEST', msg, details),
  quotaExceeded: (msg = 'Đã vượt hạn mức tháng của API key') => new AppError(429, 'QUOTA_EXCEEDED', msg),
  notConfigured: (what: string) => new AppError(503, 'NOT_CONFIGURED', `Chưa cấu hình ${what} trên máy chủ`),
  tenantRequired: () => new AppError(403, 'TENANT_REQUIRED', 'Tài khoản chưa thuộc tenant nào - hãy hoàn tất onboarding'),
};
