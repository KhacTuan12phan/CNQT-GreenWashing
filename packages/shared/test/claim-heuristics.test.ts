import { describe, expect, it } from 'vitest';
import { detectClaimsHeuristic, sourceText, type ClaimDetectionInput } from '../src/claim-heuristics';

const input = (p: Partial<ClaimDetectionInput>): ClaimDetectionInput => ({
  title: '',
  description: '',
  bullets: [],
  badges: [],
  ...p,
});

const brief = (p: Partial<ClaimDetectionInput>) =>
  detectClaimsHeuristic(input(p)).map((c) => [c.type, c.text] as const);

describe('detectClaimsHeuristic', () => {
  it('detects generic claims (C1) in EN and VI', () => {
    expect(brief({ title: 'Eco-Friendly Everyday Tee' })).toEqual([['C1_generic', 'Eco-Friendly']]);
    expect(brief({ description: 'Áo thun thân thiện với môi trường, lựa chọn bền vững.' })).toEqual([
      ['C1_generic', 'thân thiện với môi trường'],
      ['C1_generic', 'bền vững'],
    ]);
  });

  it('does not flag the colour green', () => {
    expect(brief({ title: 'Green Cotton Hoodie', description: 'Available in green and navy.' })).toEqual([]);
  });

  it('extracts material claims (C2) with target fiber, qualifier and share', () => {
    const [explicit] = detectClaimsHeuristic(input({ bullets: ['Made with 30% recycled polyester'] }));
    expect(explicit).toMatchObject({
      type: 'C2_material',
      source: 'bullet',
      sourceIndex: 0,
      text: '30% recycled polyester',
      targetFiber: 'polyester',
      targetQualifier: 'recycled',
      claimedSharePct: 30,
      shareImplied: false,
    });

    const [implied] = detectClaimsHeuristic(input({ title: 'Recycled Polyester Puffer Jacket' }));
    expect(implied).toMatchObject({
      text: 'Recycled Polyester',
      targetFiber: 'polyester',
      claimedSharePct: 100,
      shareImplied: true,
    });

    const [partial] = detectClaimsHeuristic(input({ description: 'Made with recycled materials.' }));
    expect(partial).toMatchObject({ text: 'recycled', targetFiber: null, claimedSharePct: null, shareImplied: false });

    const [vi] = detectClaimsHeuristic(input({ description: 'Làm từ polyester tái chế.' }));
    expect(vi).toMatchObject({ text: 'polyester tái chế', targetFiber: 'polyester', targetQualifier: 'recycled', shareImplied: true });

    const [organic] = detectClaimsHeuristic(input({ title: 'Organic Cotton Tee' }));
    expect(organic).toMatchObject({ targetFiber: 'cotton', targetQualifier: 'organic', claimedSharePct: 100 });
  });

  it('keeps bamboo marketing as its own target', () => {
    const [c] = detectClaimsHeuristic(input({ title: 'Bamboo Lounge Set' }));
    expect(c).toMatchObject({ type: 'C2_material', targetFiber: 'bamboo', targetQualifier: null, shareImplied: true });
  });

  it('detects certifications (C3) and boosts specificity with a licence number', () => {
    const [named] = detectClaimsHeuristic(input({ description: 'GOTS certified, licence no. CU 123456.' }));
    expect(named!.type).toBe('C3_certification');
    expect(named!.specificity).toBeGreaterThan(0.8);
    const vague = detectClaimsHeuristic(input({ badges: ['Eco Certified'] }));
    expect(vague).toHaveLength(1);
    expect(vague[0]).toMatchObject({ type: 'C3_certification', source: 'badge', sourceIndex: 0, text: 'Eco Certified' });
    expect(vague[0]!.specificity).toBeLessThan(0.5);
  });

  it('detects climate (C4), end-of-life (C5) and collection (C6) claims', () => {
    expect(brief({ description: 'Carbon neutral shipping. 100% recyclable and biodegradable packaging.' })).toEqual([
      ['C4_climate', 'Carbon neutral'],
      ['C5_end_of_life', '100% recyclable and biodegradable'],
    ]);
    expect(brief({ title: 'Conscious Collection linen shirt' })).toEqual([['C6_collection', 'Conscious Collection']]);
    const [water] = detectClaimsHeuristic(input({ description: 'Uses 30% less water than conventional denim.' }));
    expect(water).toMatchObject({ type: 'C4_climate' });
    expect(water!.specificity).toBeGreaterThanOrEqual(0.6);
  });

  it('reports spans that slice back to the claim text', () => {
    const inp = input({
      title: 'Áo khoác polyester tái chế - bộ sưu tập bền vững',
      description: 'Stay warm while saving the planet. Made from recycled materials.',
      bullets: ['Eco-friendly fabric', 'Machine washable'],
      badges: ['♻ Recycled'],
    });
    const claims = detectClaimsHeuristic(inp);
    expect(claims.length).toBeGreaterThanOrEqual(5);
    for (const c of claims) {
      expect(sourceText(inp, c.source, c.sourceIndex)!.slice(c.spanStart, c.spanEnd)).toBe(c.text);
    }
  });

  it('does not repeat the same phrase within a field and ignores empty input', () => {
    expect(brief({ description: 'Eco-friendly. Really eco-friendly.' })).toHaveLength(1);
    expect(detectClaimsHeuristic(input({}))).toEqual([]);
  });
});
