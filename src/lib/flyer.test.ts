import { describe, expect, it } from 'vitest';
import {
  MAX_FLYER_FILE_BYTES,
  analyzeFlyerReview,
  buildFlyerReviewRows,
  mergePricesWithFlyerOffers,
  validateFlyerImageFile,
} from './flyer';
import type { FlyerExtractionResponse } from '../types/api';

function createMockFile(name: string, type: string, sizeBytes: number): File {
  const bytes = new Uint8Array(sizeBytes);
  return new File([bytes], name, { type });
}

describe('Ofertas de Encarte e validação de encarte', () => {
  it('accepts JPEG, normalizes image/jpg to image/jpeg, PNG and WebP up to 5 MB and rejects invalid files', () => {
    const validJpg = createMockFile('encarte.jpg', 'image/jpg', 1024);
    const jpgResult = validateFlyerImageFile(validJpg);
    expect(jpgResult).toMatchObject({
      ok: true,
      normalizedMime: 'image/jpeg',
    });
    if (jpgResult.ok) {
      expect(jpgResult.normalizedFile.type).toBe('image/jpeg');
    }

    const validWebp = createMockFile('encarte.webp', 'image/webp', MAX_FLYER_FILE_BYTES);
    expect(validateFlyerImageFile(validWebp)).toMatchObject({
      ok: true,
      normalizedMime: 'image/webp',
    });

    const emptyFile = createMockFile('vazio.png', 'image/png', 0);
    expect(validateFlyerImageFile(emptyFile)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/vazia|não pode/i),
    });

    const oversized = createMockFile('gigante.jpeg', 'image/jpeg', MAX_FLYER_FILE_BYTES + 1);
    expect(validateFlyerImageFile(oversized)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/5\s*MB/i),
    });

    const unsupported = createMockFile('encarte.pdf', 'application/pdf', 2048);
    expect(validateFlyerImageFile(unsupported)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/JPEG, PNG ou WebP/i),
    });
  });

  const extraction: FlyerExtractionResponse = {
    modelName: 'gemini-3.8-flash',
    items: [
      {
        extractedProduct: 'Peito de Frango Sadia 1kg',
        extractedPriceBrl: 18.9,
        extractedUnit: '1 kg',
        suggestedFoodId: 1,
        suggestedFoodName: 'Peito de frango sem pele',
        catalogUnitLabel: '1 kg',
        confidence: 'HIGH',
      },
      {
        extractedProduct: 'Filé de Peito Seara 1kg',
        extractedPriceBrl: 16.49,
        extractedUnit: '1 kg',
        suggestedFoodId: 1,
        suggestedFoodName: 'Peito de frango sem pele',
        catalogUnitLabel: '1 kg',
        confidence: 'MEDIUM',
      },
      {
        extractedProduct: 'Detergente Ypê 500ml',
        extractedPriceBrl: 2.19,
        extractedUnit: '500 ml',
        suggestedFoodId: null,
        suggestedFoodName: null,
        catalogUnitLabel: null,
        confidence: 'NONE',
      },
    ],
    suggestedCustomPricesBrl: { 1: 16.49 },
    suggestedPromotionalFoodIds: [1],
    notes: [],
  };

  it('starts linked rows selected and NONE rows unselected', () => {
    const rows = buildFlyerReviewRows(extraction);
    expect(rows.map((row) => [row.selected, row.foodId, row.priceInput])).toEqual([
      [true, 1, '18,90'],
      [true, 1, '16,49'],
      [false, null, '2,19'],
    ]);
  });

  it('consolidates selected rows by lowest price per food and ignores unselected rows', () => {
    const rows = buildFlyerReviewRows(extraction);
    const analysis = analyzeFlyerReview(
      rows,
      new Map([[1, 'Peito de frango sem pele']])
    );
    expect(analysis).toEqual({
      ok: true,
      offers: { 1: 16.49 },
      promotionalFoodIds: [1],
      invalidRowIds: [],
      summaryEntries: [
        {
          foodId: 1,
          foodName: 'Peito de frango sem pele',
          minPrice: 16.49,
          count: 2,
        },
      ],
    });
  });

  it('rejects selected rows without linked food or with price outside R$ 0,01 to R$ 5.000,00', () => {
    const rows = buildFlyerReviewRows(extraction);
    const withUnlinked = rows.map((row, index) => (index === 2 ? { ...row, selected: true } : row));
    expect(analyzeFlyerReview(withUnlinked)).toMatchObject({
      ok: false,
      invalidRowIds: [rows[2].id],
    });

    const withBadPrice = rows.map((row, index) =>
      index === 0 ? { ...row, priceInput: '5000,01' } : row
    );
    expect(analyzeFlyerReview(withBadPrice)).toMatchObject({
      ok: false,
      invalidRowIds: [rows[0].id],
    });

    const noneSelected = rows.map((row) => ({ ...row, selected: false }));
    expect(analyzeFlyerReview(noneSelected)).toMatchObject({ ok: false, invalidRowIds: [] });
  });

  it('merges flyer offers on top of custom shelf prices without mutating saved prices', () => {
    const saved = { 1: 21.9, 8: 7.9 };
    const flyer = { 1: 15.9, 11: 4.99 };
    expect(mergePricesWithFlyerOffers(saved, flyer)).toEqual({
      1: 15.9,
      8: 7.9,
      11: 4.99,
    });
    expect(saved).toEqual({ 1: 21.9, 8: 7.9 });
  });
});
