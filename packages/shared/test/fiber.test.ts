import { describe, expect, it } from 'vitest';
import { normalizeFiberName, parseFiberComposition, statedShare } from '../src/fiber';

const pairs = (raw: string) =>
  parseFiberComposition(raw).components.map((c) => [c.fiber, c.sharePct, c.isRecycled, c.isOrganic] as const);

describe('parseFiberComposition', () => {
  it('parses share-first lists with qualifiers', () => {
    expect(pairs('65% recycled polyester, 35% organic cotton')).toEqual([
      ['polyester', 65, true, false],
      ['cotton', 35, false, true],
    ]);
    expect(parseFiberComposition('65% recycled polyester, 35% organic cotton').warnings).toEqual([]);
  });

  it('parses fiber-first and missing separators', () => {
    expect(pairs('Cotton 95% / Elastane 5%')).toEqual([
      ['cotton', 95, false, false],
      ['elastane', 5, false, false],
    ]);
    expect(pairs('95% cotton 5% spandex')).toEqual([
      ['cotton', 95, false, false],
      ['elastane', 5, false, false],
    ]);
    expect(pairs('Cotton 95% Elastane 5%')).toEqual([
      ['cotton', 95, false, false],
      ['elastane', 5, false, false],
    ]);
  });

  it('maps synonyms and brand names', () => {
    expect(pairs('80% Nylon, 20% Lycra')).toEqual([
      ['polyamide', 80, false, false],
      ['elastane', 20, false, false],
    ]);
    expect(pairs('100% rPET')).toEqual([['polyester', 100, true, false]]);
    expect(pairs('100% ECONYL')).toEqual([['polyamide', 100, true, false]]);
    expect(pairs('100% Tencel')).toEqual([['lyocell', 100, false, false]]);
    expect(pairs('70% Tencel Modal, 30% cotton')[0]).toEqual(['modal', 70, false, false]);
    expect(pairs('100% rayon')).toEqual([['viscose', 100, false, false]]);
  });

  it('handles Vietnamese labels and diacritics', () => {
    expect(pairs('95% bông hữu cơ, 5% sợi đàn hồi')).toEqual([
      ['cotton', 95, false, true],
      ['elastane', 5, false, false],
    ]);
    expect(pairs('60% polyester tái chế, 40% lụa')).toEqual([
      ['polyester', 60, true, false],
      ['silk', 40, false, false],
    ]);
  });

  it('distinguishes bamboo marketing from viscose', () => {
    const plain = parseFiberComposition('95% bamboo, 5% spandex');
    expect(plain.components[0]).toMatchObject({ fiber: 'viscose', family: 'regenerated_cellulosic', bambooMarketing: true });
    expect(plain.warnings).toContainEqual({ code: 'bamboo_unqualified', token: '95% bamboo' });

    const disclosed = parseFiberComposition('95% viscose (bamboo), 5% elastane');
    expect(disclosed.components[0]).toMatchObject({ fiber: 'viscose', bambooMarketing: true });
    expect(disclosed.warnings).toEqual([]);

    expect(parseFiberComposition('100% rayon from bamboo').components[0]).toMatchObject({ fiber: 'viscose', bambooMarketing: true });
    expect(parseFiberComposition('100% bamboo lyocell').components[0]).toMatchObject({ fiber: 'lyocell', bambooMarketing: true });

    const mech = parseFiberComposition('100% mechanically processed bamboo');
    expect(mech.components[0]).toMatchObject({ fiber: 'bamboo', family: 'natural', bambooMarketing: false });
    expect(mech.warnings).toEqual([]);

    // viscose không nhắc tre → không gắn cờ
    expect(parseFiberComposition('100% viscose').components[0]!.bambooMarketing).toBe(false);
  });

  it('splits multi-part labels (shell / lining)', () => {
    const r = parseFiberComposition('Shell: 100% nylon; Lining: 95% recycled polyester, 5% elastane');
    expect(r.components.map((c) => [c.part, c.fiber, c.sharePct])).toEqual([
      ['shell', 'polyamide', 100],
      ['lining', 'polyester', 95],
      ['lining', 'elastane', 5],
    ]);
    expect(r.totals).toEqual([
      { part: 'shell', total: 100 },
      { part: 'lining', total: 100 },
    ]);
    expect(r.warnings).toEqual([]);

    const vi = parseFiberComposition('Vỏ: 100% polyester. Lớp lót: 100% bông');
    expect(vi.components.map((c) => [c.part, c.fiber])).toEqual([
      ['shell', 'polyester'],
      ['lining', 'cotton'],
    ]);
  });

  it('warns when shares do not sum to 100', () => {
    const r = parseFiberComposition('60% cotton, 30% polyester');
    expect(r.warnings).toContainEqual({ code: 'sum_not_100', part: null, total: 90 });
    expect(parseFiberComposition('97,5% cotton, 2,5% elastane').warnings).toEqual([]);
    expect(parseFiberComposition('50.2% cotton, 49.5% polyester').warnings).toEqual([]); // trong sai số 0.5
  });

  it('warns on missing shares, unknown fibers and empty input', () => {
    expect(parseFiberComposition('').warnings).toEqual([{ code: 'empty' }]);
    expect(parseFiberComposition('   ').warnings).toEqual([{ code: 'empty' }]);
    const r = parseFiberComposition('Polyester');
    expect(r.components[0]).toMatchObject({ fiber: 'polyester', sharePct: null });
    expect(r.warnings).toContainEqual({ code: 'missing_share', token: 'Polyester' });
    const u = parseFiberComposition('80% cotton, 20% unobtainium');
    expect(u.components[1]).toMatchObject({ fiber: 'unobtainium', family: 'other' });
    expect(u.warnings).toContainEqual({ code: 'unknown_fiber', token: '20% unobtainium' });
    expect(parseFiberComposition('All cotton').components[0]!.sharePct).toBe(100);
    expect(parseFiberComposition('150% cotton').warnings).toContainEqual({ code: 'share_out_of_range', token: '150% cotton' });
  });

  it('keeps recycled and virgin components of the same fiber separate', () => {
    expect(pairs('70% polyester, 30% recycled polyester')).toEqual([
      ['polyester', 70, false, false],
      ['polyester', 30, true, false],
    ]);
  });
});

describe('statedShare', () => {
  it('sums matching components of the main part', () => {
    const { components } = parseFiberComposition('70% polyester, 30% recycled polyester');
    expect(statedShare(components, { fiber: 'polyester', qualifier: 'recycled' })).toBe(30);
    expect(statedShare(components, { fiber: 'Polyester' })).toBe(100);
    expect(statedShare(components, { qualifier: 'organic' })).toBe(0);
  });

  it('uses the shell when the label has parts', () => {
    const { components } = parseFiberComposition('Shell: 100% polyester; Lining: 100% recycled polyester');
    expect(statedShare(components, { qualifier: 'recycled' })).toBe(0);
  });

  it('returns null when no share is stated', () => {
    const { components } = parseFiberComposition('Polyester, cotton');
    expect(statedShare(components, { fiber: 'cotton' })).toBeNull();
  });
});

describe('normalizeFiberName', () => {
  it('normalizes free-form names', () => {
    expect(normalizeFiberName('Nylon')).toBe('polyamide');
    expect(normalizeFiberName('spandex')).toBe('elastane');
    expect(normalizeFiberName('bamboo')).toBe('viscose');
    expect(normalizeFiberName('Organic Cotton')).toBe('cotton');
  });
});
