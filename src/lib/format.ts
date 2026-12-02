import type { FoodCategory, GoalType, MarketSection } from '../types/api';

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const numberFormatter1 = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const integerFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
});

export function formatBrl(value: number): string {
  return currencyFormatter.format(value);
}

export function formatDecimal1(value: number): string {
  return numberFormatter1.format(value);
}

export function formatCalories(value: number): string {
  return `${integerFormatter.format(value)} kcal`;
}

export function formatGrams(value: number): string {
  return `${integerFormatter.format(value)}g`;
}

export function parseBrlInput(raw: string): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!normalized) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  const rounded = Math.round(parsed * 100) / 100;
  return rounded > 0 ? rounded : null;
}

export function parseCustomPriceInput(raw: string): number | null {
  const parsed = parseBrlInput(raw);
  if (parsed === null || parsed > 5000) {
    return null;
  }
  return parsed;
}

export function formatPriceForInput(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

export const GOAL_METADATA: Record<
  GoalType,
  {
    label: string;
    shortDescription: string;
    defaultDailyProteinGrams: number;
    accentClass: string;
  }
> = {
  HIPERTROFIA: {
    label: 'Hipertrofia',
    shortDescription: 'Prioriza proteína por R$ e energia para ganho de massa',
    defaultDailyProteinGrams: 130,
    accentClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  EMAGRECIMENTO: {
    label: 'Emagrecimento',
    shortDescription: 'Mantém proteína alta com controle de densidade calórica',
    defaultDailyProteinGrams: 100,
    accentClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  ECONOMIA_SAUDAVEL: {
    label: 'Economia Saudável',
    shortDescription: 'Equilibra variedade do carrinho e menor custo semanal',
    defaultDailyProteinGrams: 80,
    accentClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export const CATEGORY_LABELS: Record<FoodCategory, string> = {
  PROTEINA: 'Proteína',
  LEGUMINOSA: 'Leguminosa',
  CARBOIDRATO: 'Carboidrato',
  VEGETAL: 'Vegetal',
  FRUTA: 'Fruta',
  GORDURA_BOA: 'Gordura Boa',
};

export const CATEGORY_ORDER: FoodCategory[] = [
  'PROTEINA',
  'LEGUMINOSA',
  'CARBOIDRATO',
  'VEGETAL',
  'FRUTA',
  'GORDURA_BOA',
];

export const RESTRICTION_TAG_OPTIONS: Array<{ tag: string; label: string }> = [
  { tag: 'lactose', label: 'Sem lactose' },
  { tag: 'gluten', label: 'Sem glúten' },
  { tag: 'carne', label: 'Sem carne' },
  { tag: 'ovo', label: 'Sem ovo' },
  { tag: 'peixe', label: 'Sem peixe' },
  { tag: 'amendoim', label: 'Sem amendoim' },
  { tag: 'leite', label: 'Sem leite' },
];

export const EDUCATIONAL_FILTER_OPTIONS: Array<{
  tag: string;
  label: string;
  description: string;
}> = [
  {
    tag: 'alto_sodio',
    label: 'Baixo sódio',
    description: 'Evita conservas, queijos salgados e embutidos ricos em sódio',
  },
  {
    tag: 'acucar_adicionado',
    label: 'Sem açúcar adicionado',
    description: 'Evita alimentos adoçados na simulação',
  },
  {
    tag: 'alto_indice_glicemico',
    label: 'Controle glicêmico',
    description: 'Prioriza integrais e fibras frente a farinhas e amidos refinados',
  },
];

export const RESTRICTION_TAG_LABELS: Record<string, string> = {
  lactose: 'Lactose',
  gluten: 'Glúten',
  carne: 'Carne',
  ovo: 'Ovo',
  peixe: 'Peixe',
  amendoim: 'Amendoim',
  leite: 'Leite',
  alto_sodio: 'Alto sódio',
  acucar_adicionado: 'Açúcar adicionado',
  alto_indice_glicemico: 'Alto índice glicêmico',
};

const SECTION_DISPLAY_MAP: Record<string, { label: string; order: number }> = {
  'Acougue e Ovos': { label: 'Açougue e Ovos', order: 1 },
  'Açougue e Ovos': { label: 'Açougue e Ovos', order: 1 },
  ACOUGUE_OVOS: { label: 'Açougue e Ovos', order: 1 },
  Hortifruti: { label: 'Hortifruti', order: 2 },
  HORTIFRUTI: { label: 'Hortifruti', order: 2 },
  Mercearia: { label: 'Mercearia', order: 3 },
  MERCEARIA: { label: 'Mercearia', order: 3 },
  Laticinios: { label: 'Laticínios', order: 4 },
  Laticínios: { label: 'Laticínios', order: 4 },
  LATICINIOS: { label: 'Laticínios', order: 4 },
};

export function formatMarketSection(section: MarketSection | string): string {
  return SECTION_DISPLAY_MAP[section]?.label ?? section;
}

export function getMarketSectionOrder(section: MarketSection | string): number {
  return SECTION_DISPLAY_MAP[section]?.order ?? 99;
}

export function calculateProteinPerReal(
  proteinPer100g: number,
  unitGrams: number,
  priceBrl: number
): number {
  if (priceBrl <= 0 || unitGrams <= 0) {
    return 0;
  }
  const proteinInUnit = (proteinPer100g * unitGrams) / 100;
  return Math.round((proteinInUnit / priceBrl) * 100) / 100;
}

export const POSITIVE_INT_KEY_REGEX = /^[1-9]\d*$/;

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function isPositivePriceMap(value: unknown): value is Record<number, number> {
  if (!isPlainRecord(value)) {
    return false;
  }
  return Object.entries(value).every(
    ([key, val]) =>
      POSITIVE_INT_KEY_REGEX.test(key) &&
      typeof val === 'number' &&
      Number.isFinite(val) &&
      val > 0
  );
}

export function normalizeExclusionTags(tags?: readonly string[]): string[] {
  if (!tags || tags.length === 0) {
    return [];
  }
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const tag of tags) {
    const clean = tag.trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean);
    }
  }
  return normalized;
}
