import type { ClaimType } from '@cnqt/shared';

/** Balanced Google-inspired semantic palette for claim categories */
export const CLAIM_COLORS: Record<ClaimType, string> = {
  C1_generic: '#1a73e8',
  C2_material: '#e37400',
  C3_certification: '#188038',
  C4_climate: '#007b83',
  C5_end_of_life: '#9334e6',
  C6_collection: '#d93025',
};

/** Short code displayed next to color indicator */
export const claimCode = (t: ClaimType) => t.slice(0, 2);

/** Fiber chart palette */
export const FIBER_COLORS = ['#1a73e8', '#188038', '#e37400', '#007b83', '#9334e6', '#d93025', '#5f6368', '#f9ab00'];
export const FIBER_OTHER = '#bdc1c6';
