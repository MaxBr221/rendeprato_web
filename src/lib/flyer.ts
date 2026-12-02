import type {
  FlyerExtractedItemResponse,
  FlyerExtractionResponse,
  FlyerMatchConfidence,
} from '../types/api';
import {
  formatPriceForInput,
  isPlainRecord,
  isPositivePriceMap,
  parseCustomPriceInput,
} from './format';

/** Mapa indexado por foodId (inteiro positivo) -> valor unitário em Reais. */
export type FoodPriceMap = Record<number, number>;

export const MAX_FLYER_FILE_BYTES = 5 * 1024 * 1024;

export type SupportedFlyerMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

const VALID_CONFIDENCES = new Set<FlyerMatchConfidence>([
  'HIGH',
  'MEDIUM',
  'LOW',
  'NONE',
]);

/** Linha editável da tabela de revisão de uma Oferta de Encarte. */
export interface FlyerReviewRow {
  id: string;
  extractedProduct: string;
  extractedUnit: string;
  confidence: FlyerMatchConfidence;
  foodId: number | null;
  priceInput: string;
  selected: boolean;
}

export interface FlyerConsolidatedSummaryEntry {
  foodId: number;
  foodName: string;
  minPrice: number;
  count: number;
}

export interface FlyerReviewAnalysis {
  ok: boolean;
  offers: FoodPriceMap;
  promotionalFoodIds: number[];
  invalidRowIds: string[];
  summaryEntries: FlyerConsolidatedSummaryEntry[];
}

export type FlyerFileValidationResult =
  | { ok: true; normalizedMime: SupportedFlyerMimeType; normalizedFile: File }
  | { ok: false; error: string };

export const FLYER_CONFIDENCE_LABELS: Record<FlyerMatchConfidence, string> = {
  HIGH: 'Alta',
  MEDIUM: 'Média',
  LOW: 'Baixa',
  NONE: 'Sem vínculo',
};

function normalizeFlyerMimeType(rawType: string): SupportedFlyerMimeType | null {
  const baseType = rawType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (baseType === 'image/jpg' || baseType === 'image/jpeg') {
    return 'image/jpeg';
  }
  if (baseType === 'image/png' || baseType === 'image/webp') {
    return baseType;
  }
  return null;
}

/**
 * Normaliza `image/jpg` para `image/jpeg` preservando nome e conteúdo do arquivo para upload multipart.
 */
export function normalizeFlyerFileMime(
  file: File,
  normalizedMime: SupportedFlyerMimeType
): File {
  const currentType = (file.type ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (currentType === normalizedMime) {
    return file;
  }
  return new File([file], file.name, {
    type: normalizedMime,
    lastModified: file.lastModified,
  });
}

/**
 * Valida tipo MIME e limite de 5 MB antes de enviar imagem do encarte para o backend (BACK-009).
 */
export function validateFlyerImageFile(
  file: File | null | undefined
): FlyerFileValidationResult {
  if (!file || file.size <= 0) {
    return {
      ok: false,
      error: 'A imagem selecionada está vazia. Tire ou escolha uma foto válida do encarte.',
    };
  }

  if (file.size > MAX_FLYER_FILE_BYTES) {
    return {
      ok: false,
      error: 'A imagem excede o limite de 5 MB. Escolha ou reduza a foto para até 5 MB.',
    };
  }

  const normalizedMime = normalizeFlyerMimeType(file.type ?? '');
  if (!normalizedMime) {
    return {
      ok: false,
      error: 'Formato não suportado. Envie uma imagem em JPEG, PNG ou WebP.',
    };
  }

  return {
    ok: true,
    normalizedMime,
    normalizedFile: normalizeFlyerFileMime(file, normalizedMime),
  };
}

/**
 * Cria as linhas de revisão: itens com alimento sugerido começam selecionados; `NONE` começa desmarcado.
 */
export function buildFlyerReviewRows(extraction: FlyerExtractionResponse): FlyerReviewRow[] {
  return extraction.items.map((item, index) => ({
    id: `flyer-row-${index}`,
    extractedProduct: item.extractedProduct,
    extractedUnit: item.extractedUnit,
    confidence: item.confidence,
    foodId: item.suggestedFoodId,
    priceInput: formatPriceForInput(item.extractedPriceBrl),
    selected: item.suggestedFoodId !== null,
  }));
}

/**
 * Analisa linhas da tabela de revisão em uma passada única: identifica linhas inválidas,
 * consolida pelo menor preço por alimento e gera o resumo para exibição.
 */
export function analyzeFlyerReview(
  rows: FlyerReviewRow[],
  foodNameById: ReadonlyMap<number, string> = new Map()
): FlyerReviewAnalysis {
  const invalidRowIds: string[] = [];
  const offers: FoodPriceMap = {};
  const promotionalFoodIds: number[] = [];
  const summaryMap = new Map<number, FlyerConsolidatedSummaryEntry>();

  for (const row of rows) {
    if (!row.selected) {
      continue;
    }
    const price = parseCustomPriceInput(row.priceInput);
    if (row.foodId === null || price === null) {
      invalidRowIds.push(row.id);
      continue;
    }

    const existing = summaryMap.get(row.foodId);
    if (!existing) {
      promotionalFoodIds.push(row.foodId);
      offers[row.foodId] = price;
      summaryMap.set(row.foodId, {
        foodId: row.foodId,
        foodName: foodNameById.get(row.foodId) ?? `Alimento #${row.foodId}`,
        minPrice: price,
        count: 1,
      });
    } else {
      existing.count += 1;
      if (price < existing.minPrice) {
        existing.minPrice = price;
        offers[row.foodId] = price;
      }
    }
  }

  return {
    ok: invalidRowIds.length === 0 && promotionalFoodIds.length > 0,
    offers,
    promotionalFoodIds,
    invalidRowIds,
    summaryEntries: Array.from(summaryMap.values()),
  };
}

/**
 * Mescla Preços de Prateleira salvos com Ofertas de Encarte temporárias (precedência das ofertas) sem mutar os originais.
 */
export function mergePricesWithFlyerOffers(
  customPricesBrl: FoodPriceMap,
  flyerOffers: FoodPriceMap
): FoodPriceMap {
  const merged: FoodPriceMap = { ...customPricesBrl };
  for (const [rawId, price] of Object.entries(flyerOffers)) {
    const foodId = Number(rawId);
    if (
      Number.isInteger(foodId) &&
      foodId > 0 &&
      typeof price === 'number' &&
      Number.isFinite(price) &&
      price > 0
    ) {
      merged[foodId] = price;
    }
  }
  return merged;
}

/**
 * Extrai IDs válidos e únicos das Ofertas de Encarte ativas para enviar em `promotionalFoodIds`.
 */
export function toPromotionalFoodIds(flyerOffers: FoodPriceMap): number[] {
  return Object.entries(flyerOffers)
    .filter(
      ([rawId, price]) =>
        Number.isInteger(Number(rawId)) &&
        Number(rawId) > 0 &&
        typeof price === 'number' &&
        Number.isFinite(price) &&
        price > 0
    )
    .map(([rawId]) => Number(rawId));
}

function isValidExtractedItem(value: unknown): value is FlyerExtractedItemResponse {
  if (!isPlainRecord(value)) {
    return false;
  }
  const hasValidSuggestedId =
    value.suggestedFoodId === null ||
    (typeof value.suggestedFoodId === 'number' &&
      Number.isInteger(value.suggestedFoodId) &&
      value.suggestedFoodId > 0);

  return (
    typeof value.extractedProduct === 'string' &&
    value.extractedProduct.trim().length > 0 &&
    typeof value.extractedPriceBrl === 'number' &&
    Number.isFinite(value.extractedPriceBrl) &&
    value.extractedPriceBrl > 0 &&
    typeof value.extractedUnit === 'string' &&
    hasValidSuggestedId &&
    (value.suggestedFoodName === null || typeof value.suggestedFoodName === 'string') &&
    (value.catalogUnitLabel === null || typeof value.catalogUnitLabel === 'string') &&
    typeof value.confidence === 'string' &&
    VALID_CONFIDENCES.has(value.confidence as FlyerMatchConfidence)
  );
}

/**
 * Normaliza e valida o payload retornado por `POST /api/v1/flyer/extract` na fronteira HTTP.
 */
export function normalizeFlyerExtractionResponse(
  raw: unknown
): FlyerExtractionResponse | null {
  if (!isPlainRecord(raw) || typeof raw.modelName !== 'string' || !Array.isArray(raw.items)) {
    return null;
  }

  const normalizedItems: FlyerExtractedItemResponse[] = [];
  for (const item of raw.items) {
    if (!isValidExtractedItem(item)) {
      return null;
    }
    normalizedItems.push(item);
  }

  if (!isPositivePriceMap(raw.suggestedCustomPricesBrl)) {
    return null;
  }

  if (!Array.isArray(raw.suggestedPromotionalFoodIds)) {
    return null;
  }
  const suggestedPromotionalFoodIds: number[] = [];
  for (const foodId of raw.suggestedPromotionalFoodIds) {
    if (typeof foodId !== 'number' || !Number.isInteger(foodId) || foodId <= 0) {
      return null;
    }
    suggestedPromotionalFoodIds.push(foodId);
  }

  if (!Array.isArray(raw.notes) || !raw.notes.every((note) => typeof note === 'string')) {
    return null;
  }

  return {
    modelName: raw.modelName,
    items: normalizedItems,
    suggestedCustomPricesBrl: raw.suggestedCustomPricesBrl,
    suggestedPromotionalFoodIds,
    notes: raw.notes,
  };
}
