/**
 * Nhánh (a) nhất quán thuộc tính và nhánh (b) bằng chứng chứng nhận, cùng quy tắc gộp kết quả.
 * Hàm thuần: mọi dữ liệu (thành phần sợi, danh mục chứng nhận, sổ đăng ký) được truyền vào.
 * Kết quả là GỢI Ý cho người rà soát, không phải kết luận pháp lý.
 */
import type { CertStatus, ClaimType, Verdict } from '../enums';
import { statedShare, type FiberComponent, mainPart } from '../fiber';
import type { ClaimQualifier } from '../schemas/claim';
import type { VerificationReason } from '../schemas/verification';
import { foldText, phraseRegExp } from '../text';

export interface ClaimForVerification {
  id: string;
  type: ClaimType;
  text: string;
  specificity: number;
  targetFiber: string | null;
  targetQualifier: ClaimQualifier | null;
  claimedSharePct: number | null;
  shareImplied: boolean;
  cues: string[];
}

export interface BranchFinding {
  claimId: string | null;
  branch: 'attribute' | 'certification';
  verdict: Verdict;
  reason: VerificationReason;
  rationale: string;
  deltaF: number | null;
  tau: number | null;
  evidence: Record<string, unknown>;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

// ---------------------------------------------------------------------------
// Nhánh (a) - nhất quán thuộc tính: Δf = s_claim − s_stated so với ngưỡng τ
// ---------------------------------------------------------------------------

const DEGRADABLE_RE = phraseRegExp([
  'biodegradable',
  'biodegrade',
  'compostable',
  'degradable',
  'phan huy sinh hoc',
  'tu phan huy',
  'u phan',
]);

/**
 * Thẩm định một claim theo thành phần sợi khai báo. Trả về null khi nhánh (a) không áp dụng cho claim
 * (claim không nói về sợi/thuộc tính có thể đối chiếu với nhãn thành phần).
 */
export function verifyAttribute(
  claim: ClaimForVerification,
  components: FiberComponent[],
  tau: number,
): BranchFinding | null {
  const base = { claimId: claim.id, branch: 'attribute' as const, tau };

  // C5: "phân huỷ sinh học / ủ phân được" trong khi phần chính chủ yếu là sợi tổng hợp
  if (claim.type === 'C5_end_of_life') {
    if (!DEGRADABLE_RE.test(foldText(claim.text))) return null;
    if (components.length === 0) {
      return {
        ...base,
        verdict: 'insufficient_info',
        reason: 'composition_missing',
        deltaF: null,
        rationale: 'Không có nhãn thành phần để đối chiếu.',
        evidence: {},
      };
    }
    const part = mainPart(components);
    const inPart = components.filter((c) => c.part === part && c.sharePct !== null);
    if (inPart.length === 0) {
      return {
        ...base,
        verdict: 'insufficient_info',
        reason: 'share_missing',
        deltaF: null,
        rationale: 'Nhãn thành phần không ghi tỷ lệ %.',
        evidence: {},
      };
    }
    const synthetic = round2(
      inPart.filter((c) => c.family === 'synthetic').reduce((s, c) => s + (c.sharePct ?? 0), 0),
    );
    if (synthetic > 50) {
      return {
        ...base,
        verdict: 'potentially_misleading',
        reason: 'synthetic_majority',
        deltaF: null,
        rationale: `Tuyên bố phân huỷ/ủ phân nhưng ${synthetic}% phần chính là sợi tổng hợp.`,
        evidence: { syntheticSharePct: synthetic },
      };
    }
    return null;
  }

  if (claim.type !== 'C2_material') return null;
  const fiber = claim.targetFiber;
  const qualifier = claim.targetQualifier;
  if (!fiber && !qualifier) return null;

  if (components.length === 0) {
    return {
      ...base,
      verdict: 'insufficient_info',
      reason: 'composition_missing',
      deltaF: null,
      rationale: 'Sản phẩm không khai báo thành phần sợi nên không đối chiếu được tuyên bố.',
      evidence: { targetFiber: fiber, targetQualifier: qualifier },
    };
  }

  // "Bamboo" thực chất là viscose/rayon tái sinh từ tre (FTC 16 CFR 303.7)
  if (fiber === 'bamboo') {
    const rayon = components.filter((c) => c.bambooMarketing && c.family === 'regenerated_cellulosic');
    if (rayon.length > 0) {
      return {
        ...base,
        verdict: 'potentially_misleading',
        reason: 'bamboo_rayon',
        deltaF: null,
        rationale: `Quảng bá "tre" nhưng nhãn cho thấy sợi tái sinh (${[...new Set(rayon.map((c) => c.fiber))].join(', ')}).`,
        evidence: {
          components: rayon.map((c) => ({ fiber: c.fiber, rawToken: c.rawToken, sharePct: c.sharePct })),
        },
      };
    }
  }

  const sStated = statedShare(components, { fiber, qualifier });
  const evidence: Record<string, unknown> = {
    targetFiber: fiber,
    targetQualifier: qualifier,
    sClaim: claim.claimedSharePct,
    sStated,
    shareImplied: claim.shareImplied,
    part: mainPart(components),
  };
  if (sStated === null) {
    return {
      ...base,
      verdict: 'insufficient_info',
      reason: 'share_missing',
      deltaF: null,
      rationale: 'Nhãn thành phần không ghi tỷ lệ % nên không tính được Δf.',
      evidence,
    };
  }
  const what = [qualifier === 'recycled' ? 'tái chế' : qualifier === 'organic' ? 'hữu cơ' : null, fiber]
    .filter(Boolean)
    .join(' ');

  // Claim không nêu % ("có chứa…"): chỉ cần thành phần có mặt
  if (claim.claimedSharePct === null) {
    return sStated > 0
      ? {
          ...base,
          verdict: 'substantiated',
          reason: 'present',
          deltaF: null,
          rationale: `Nhãn có ${sStated}% ${what}.`,
          evidence,
        }
      : {
          ...base,
          verdict: 'potentially_misleading',
          reason: 'absent',
          deltaF: null,
          rationale: `Nhãn thành phần không có ${what} nào.`,
          evidence,
        };
  }

  const deltaF = round2(claim.claimedSharePct - sStated);
  if (deltaF > tau) {
    return {
      ...base,
      verdict: 'potentially_misleading',
      reason: 'exceeds_tau',
      deltaF,
      rationale: `Tuyên bố ${claim.claimedSharePct}%${claim.shareImplied ? ' (ngụ ý toàn bộ)' : ''} ${what}, nhãn chỉ có ${sStated}%: Δf = ${deltaF} > τ = ${tau}.`,
      evidence,
    };
  }
  return {
    ...base,
    verdict: 'substantiated',
    reason: 'within_tau',
    deltaF,
    rationale: `Tuyên bố ${claim.claimedSharePct}% ${what}, nhãn có ${sStated}%: Δf = ${deltaF} ≤ τ = ${tau}.`,
    evidence,
  };
}

// ---------------------------------------------------------------------------
// Nhánh (b) - chứng nhận: hệ thống, số giấy phép, trạng thái, hiệu lực, phạm vi
// ---------------------------------------------------------------------------

export interface SchemeInfo {
  id: string;
  code: string;
  name: string;
  aliases: string[];
  covers: string[];
}

export interface RegistryRecord {
  schemeId: string;
  licenseNo: string;
  holderName: string;
  scope: string | null;
  status: CertStatus;
  validFrom: string | null;
  validTo: string | null;
  isDemo: boolean;
  /** null = sổ đăng ký dùng chung, khác null = hồ sơ riêng của tenant. */
  tenantOwned: boolean;
}

export interface ListingCertificationRef {
  id: string;
  rawLabel: string;
  licenseNo: string | null;
  claimId: string | null;
}

/** Hệ thống chứng nhận khớp nhãn (theo alias dài nhất xuất hiện như một cụm từ). */
export function matchScheme(label: string, schemes: SchemeInfo[]): SchemeInfo | null {
  const folded = foldText(label);
  let best: { s: SchemeInfo; len: number } | null = null;
  for (const s of schemes) {
    for (const a of [s.code.replace(/_/g, ' '), s.name, ...s.aliases]) {
      const fa = foldText(a);
      if (!fa) continue;
      if (phraseRegExp([fa]).test(folded) && (!best || fa.length > best.len)) best = { s, len: fa.length };
    }
  }
  return best?.s ?? null;
}

/** Một "từ" có ít nhất 3 chữ số liền nhau, vd DEMO-GOTS-0001, CU-123456, 2024/0099. */
const LICENSE_TOKEN_RE = /^[A-Z0-9][A-Z0-9\-‐/.]*\d{3,}[A-Z0-9\-‐/.]*$/i;

/** Số giấy phép: lấy từ trường khai báo, nếu trống thử tách từ nhãn (vd "GOTS DEMO-GOTS-0001"). */
export function extractLicenseNo(c: Pick<ListingCertificationRef, 'rawLabel' | 'licenseNo'>): string | null {
  const declared = c.licenseNo?.trim();
  if (declared) return declared;
  const token = c.rawLabel
    .split(/[\s(),;:#]+/)
    .map((t) => t.replace(/[.\-‐/]+$/, ''))
    .find((t) => LICENSE_TOKEN_RE.test(t) && (/[a-z]/i.test(t) || t.length >= 5)); // "Standard 100" không phải số giấy phép
  return token ?? null;
}

/** Thuộc tính mà một claim cần chứng nhận làm căn cứ (đối chiếu với trường covers của hệ thống chứng nhận). */
export function requiredCover(claim: ClaimForVerification): string | null {
  if (claim.type === 'C2_material' && claim.targetQualifier === 'organic') return 'organic_fiber';
  if (claim.type === 'C2_material' && claim.targetQualifier === 'recycled') return 'recycled_content';
  return null;
}

function holderMatches(holder: string, brand: string | null): boolean | null {
  if (!brand) return null;
  const tokens = (s: string) =>
    new Set(
      foldText(s)
        .split(' ')
        .filter((t) => t.length > 2 && t !== 'demo'),
    );
  const b = tokens(brand);
  const h = tokens(holder);
  return [...b].some((t) => h.has(t));
}

export interface CertificationCheck {
  cert: ListingCertificationRef;
  scheme: SchemeInfo | null;
  licenseNo: string | null;
  record: RegistryRecord | null;
  /** Chứng nhận hợp lệ, còn hiệu lực (dùng làm căn cứ cho claim C2). */
  usable: boolean;
  finding: BranchFinding;
}

/** Thẩm định một chứng nhận khai báo/phát hiện trên sản phẩm. */
export function checkCertification(
  cert: ListingCertificationRef,
  ctx: {
    schemes: SchemeInfo[];
    registry: RegistryRecord[];
    brand: string | null;
    today: string;
    /** claim C3 tương ứng khi dòng chứng nhận không tự mang claimId */
    claimId: string | null;
  },
): CertificationCheck {
  const scheme = matchScheme(cert.rawLabel, ctx.schemes);
  const licenseNo = extractLicenseNo(cert);
  const base = {
    claimId: cert.claimId ?? ctx.claimId,
    branch: 'certification' as const,
    deltaF: null,
    tau: null,
  };
  const evidence: Record<string, unknown> = {
    certificationId: cert.id,
    label: cert.rawLabel,
    scheme: scheme ? { code: scheme.code, name: scheme.name, covers: scheme.covers } : null,
    licenseNo,
  };
  const out = (
    finding: Omit<BranchFinding, 'claimId' | 'branch' | 'deltaF' | 'tau'>,
    record: RegistryRecord | null,
    usable = false,
  ): CertificationCheck => ({
    cert,
    scheme,
    licenseNo,
    record,
    usable,
    finding: { ...base, ...finding },
  });

  if (!scheme) {
    return out(
      {
        verdict: 'insufficient_info',
        reason: 'scheme_unknown',
        rationale: `"${cert.rawLabel}" không khớp hệ thống chứng nhận nào trong danh mục.`,
        evidence,
      },
      null,
    );
  }
  if (!licenseNo) {
    return out(
      {
        verdict: 'insufficient_info',
        reason: 'license_missing',
        rationale: `Có nhắc ${scheme.name} nhưng không có số giấy phép để tra cứu.`,
        evidence,
      },
      null,
    );
  }
  const key = licenseNo.toUpperCase();
  const candidates = ctx.registry.filter(
    (r) => r.schemeId === scheme.id && r.licenseNo.toUpperCase() === key,
  );
  // Ưu tiên hồ sơ riêng của tenant (mới hơn) rồi đến sổ đăng ký chung
  const record = candidates.find((r) => r.tenantOwned) ?? candidates[0] ?? null;
  if (!record) {
    return out(
      {
        verdict: 'potentially_misleading',
        reason: 'license_not_found',
        rationale: `Không tìm thấy giấy phép ${licenseNo} của ${scheme.name} trong sổ đăng ký đối chiếu.`,
        evidence,
      },
      null,
    );
  }
  evidence.registry = {
    holderName: record.holderName,
    scope: record.scope,
    status: record.status,
    validFrom: record.validFrom,
    validTo: record.validTo,
    isDemo: record.isDemo,
  };
  if (record.status !== 'valid') {
    return out(
      {
        verdict: 'potentially_misleading',
        reason: 'status_invalid',
        rationale: `Giấy phép ${licenseNo} (${scheme.name}) đang ở trạng thái "${record.status}".`,
        evidence,
      },
      record,
    );
  }
  if (record.validTo && record.validTo < ctx.today) {
    return out(
      {
        verdict: 'potentially_misleading',
        reason: 'expired',
        rationale: `Giấy phép ${licenseNo} đã hết hạn ngày ${record.validTo}.`,
        evidence,
      },
      record,
    );
  }
  const holderOk = holderMatches(record.holderName, ctx.brand);
  evidence.holderMatchesBrand = holderOk;
  if (holderOk === false) {
    return out(
      {
        verdict: 'insufficient_info',
        reason: 'holder_mismatch',
        rationale: `Giấy phép ${licenseNo} hợp lệ nhưng cấp cho "${record.holderName}", không rõ liên quan tới thương hiệu "${ctx.brand}".`,
        evidence,
      },
      record,
      true,
    );
  }
  return out(
    {
      verdict: 'substantiated',
      reason: 'valid',
      rationale: `Giấy phép ${licenseNo} (${scheme.name}) hợp lệ, còn hiệu lực đến ${record.validTo ?? 'không thời hạn'}.`,
      evidence,
    },
    record,
    true,
  );
}

/**
 * Claim C2 "hữu cơ / tái chế": có chứng nhận hợp lệ nào phủ đúng thuộc tính đó không
 * (vd OEKO-TEX STANDARD 100 là chứng nhận an toàn hoá chất, không làm căn cứ cho "organic").
 */
export function checkClaimCoverage(
  claim: ClaimForVerification,
  checks: CertificationCheck[],
): BranchFinding | null {
  const need = requiredCover(claim);
  if (!need) return null;
  const base = { claimId: claim.id, branch: 'certification' as const, deltaF: null, tau: null };
  const usable = checks.filter((c) => c.usable && c.scheme);
  const covering = usable.filter((c) => c.scheme!.covers.includes(need));
  const evidence = {
    required: need,
    certifications: checks.map((c) => ({
      label: c.cert.rawLabel,
      scheme: c.scheme?.code ?? null,
      usable: c.usable,
      covers: c.scheme?.covers ?? [],
    })),
  };
  if (covering.length > 0) {
    return {
      ...base,
      verdict: 'substantiated',
      reason: 'covered',
      rationale: `Có chứng nhận hợp lệ phủ thuộc tính này: ${covering.map((c) => c.scheme!.name).join(', ')}.`,
      evidence,
    };
  }
  if (checks.length === 0) {
    return {
      ...base,
      verdict: 'insufficient_info',
      reason: 'no_certificate',
      rationale: 'Sản phẩm không khai báo chứng nhận nào cho thuộc tính này.',
      evidence,
    };
  }
  if (usable.length > 0) {
    return {
      ...base,
      verdict: 'potentially_misleading',
      reason: 'scope_mismatch',
      rationale: `Chứng nhận khai báo (${usable.map((c) => c.scheme!.name).join(', ')}) không làm căn cứ cho thuộc tính "${need}".`,
      evidence,
    };
  }
  return {
    ...base,
    verdict: 'insufficient_info',
    reason: 'no_certificate',
    rationale: 'Không có chứng nhận hợp lệ nào để làm căn cứ.',
    evidence,
  };
}

/** Gắn dòng chứng nhận (không mang claimId) với claim C3 có văn bản tương ứng. */
export function linkCertificationClaim(
  cert: ListingCertificationRef,
  claims: ClaimForVerification[],
): string | null {
  if (cert.claimId) return cert.claimId;
  const label = foldText(cert.rawLabel);
  if (!label) return null;
  const hit = claims.find((c) => {
    if (c.type !== 'C3_certification') return false;
    const t = foldText(c.text);
    return t.includes(label) || label.includes(t);
  });
  return hit?.id ?? null;
}

// ---------------------------------------------------------------------------
// Gộp kết quả ba nhánh cho từng claim
// ---------------------------------------------------------------------------

export interface AggregateResult {
  finalVerdict: Verdict | null;
  needsReview: boolean;
  /** Các nhánh đưa ra kết luận trái ngược (có căn cứ vs có khả năng gây hiểu lầm). */
  disagreement: boolean;
}

/**
 * Quy tắc gộp:
 *  - có nhánh "có khả năng gây hiểu lầm" → kết luận chung là "có khả năng gây hiểu lầm";
 *  - mọi nhánh đều "có căn cứ" → "có căn cứ";
 *  - còn lại → "chưa đủ thông tin".
 * Cần con người rà soát khi các nhánh bất đồng, khi kết luận là "có khả năng gây hiểu lầm",
 * hoặc khi LLM giám khảo trích rule ngoài tập truy xuất.
 */
export function aggregateVerdicts(
  rows: { verdict: Verdict; citationValid?: boolean | null }[],
): AggregateResult {
  if (rows.length === 0) return { finalVerdict: null, needsReview: false, disagreement: false };
  const has = (v: Verdict) => rows.some((r) => r.verdict === v);
  const disagreement = has('substantiated') && has('potentially_misleading');
  const finalVerdict: Verdict = has('potentially_misleading')
    ? 'potentially_misleading'
    : rows.every((r) => r.verdict === 'substantiated')
      ? 'substantiated'
      : 'insufficient_info';
  const citationProblem = rows.some((r) => r.citationValid === false);
  return {
    finalVerdict,
    needsReview: disagreement || finalVerdict === 'potentially_misleading' || citationProblem,
    disagreement,
  };
}
