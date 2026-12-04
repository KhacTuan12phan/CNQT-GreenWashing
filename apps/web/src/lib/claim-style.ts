import type { ClaimType } from '@cnqt/shared';

/**
 * Màu nhận diện theo loại claim — bảng categorical 6 slot theo thứ tự cố định (đã chạy validator:
 * CVD ΔE ≥ 11.8, normal ΔE ≥ 20.5). Một số màu < 3:1 so với nền trắng nên luôn đi kèm nhãn chữ (mã C1–C6).
 */
export const CLAIM_COLORS: Record<ClaimType, string> = {
  C1_generic: '#257de0',
  C2_material: '#f47230',
  C3_certification: '#00b894',
  C4_climate: '#f2a600',
  C5_end_of_life: '#ee7fac',
  C6_collection: '#008a17',
};

/** Mã ngắn hiển thị cạnh màu (để không phụ thuộc màu). */
export const claimCode = (t: ClaimType) => t.slice(0, 2);

/** Màu cho thành phần sợi theo thứ tự xuất hiện của tên sợi (màu đi theo sợi, không theo thứ hạng). */
export const FIBER_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const FIBER_OTHER = '#9c9c9c';
