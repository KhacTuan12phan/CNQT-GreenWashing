import { z } from 'zod';

/** Chứng nhận người bán khai báo trên trang sản phẩm. */
export const declaredCertificationSchema = z.object({
  /** Nhãn như hiển thị, vd "GOTS", "Eco Certified". */
  label: z.string().trim().min(1).max(120),
  /** Số giấy phép / license number nếu có. */
  licenseNo: z.string().trim().max(80).optional(),
});
export type DeclaredCertification = z.infer<typeof declaredCertificationSchema>;

/**
 * Đầu vào một sản phẩm (dùng cho form Analyze, CSV batch và public API).
 * Không chứa dữ liệu cá nhân.
 */
export const listingInputSchema = z.object({
  externalId: z.string().trim().max(120).optional(),
  title: z.string().trim().min(1).max(500),
  description: z.string().max(20_000).default(''),
  bullets: z.array(z.string().max(1_000)).max(50).default([]),
  badges: z.array(z.string().max(200)).max(30).default([]),
  /** Thành phần sợi dạng thô, vd "65% recycled polyester, 35% cotton". */
  composition: z.string().max(1_000).default(''),
  certifications: z.array(declaredCertificationSchema).max(20).default([]),
  price: z.number().nonnegative().optional(),
  currency: z
    .string()
    .length(3)
    .transform((s) => s.toUpperCase())
    .default('EUR'),
  brand: z.string().trim().max(120).optional(),
  category: z.string().trim().max(120).optional(),
  sellerExternalId: z.string().trim().max(120).optional(),
  reviewCount: z.number().int().nonnegative().optional(),
  estRevenue: z.number().nonnegative().optional(),
  imageUrls: z.array(z.url()).max(20).default([]),
});
export type ListingInput = z.infer<typeof listingInputSchema>;
