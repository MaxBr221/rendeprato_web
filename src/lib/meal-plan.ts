import { formatGrams, normalizeExclusionTags } from './format';
import type {
  FoodCategory,
  GoalType,
  MealDayPlan,
  MealIngredientRef,
  MealIngredientSource,
  MealSlot,
  PrepBatchPlan,
  WeeklyMealPlanRequest,
  WeeklyMealPlanResponse,
} from '../types/api';

const VALID_GOALS = new Set<GoalType>([
  'HIPERTROFIA',
  'EMAGRECIMENTO',
  'ECONOMIA_SAUDAVEL',
]);

const VALID_CATEGORIES = new Set<FoodCategory>([
  'PROTEINA',
  'LEGUMINOSA',
  'CARBOIDRATO',
  'VEGETAL',
  'FRUTA',
  'GORDURA_BOA',
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseMealIngredientRef(value: unknown): MealIngredientRef | null {
  if (!isPlainRecord(value)) {
    return null;
  }
  const source = value.source as MealIngredientSource;
  if (
    typeof value.foodId !== 'number' ||
    !Number.isFinite(value.foodId) ||
    typeof value.name !== 'string' ||
    value.name.trim().length === 0 ||
    typeof value.category !== 'string' ||
    !VALID_CATEGORIES.has(value.category as FoodCategory) ||
    (source !== 'CESTA' && source !== 'DESPENSA') ||
    typeof value.portionLabel !== 'string'
  ) {
    return null;
  }

  return {
    foodId: value.foodId,
    name: value.name,
    category: value.category as FoodCategory,
    source,
    portionLabel: value.portionLabel,
  };
}

function parseMealIngredientList(value: unknown): MealIngredientRef[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const parsed: MealIngredientRef[] = [];
  for (const entry of value) {
    const item = parseMealIngredientRef(entry);
    if (!item) {
      return null;
    }
    parsed.push(item);
  }
  return parsed;
}

function parseMealSlot(value: unknown): MealSlot | null {
  if (!isPlainRecord(value)) {
    return null;
  }
  const ingredients = parseMealIngredientList(value.ingredients);
  if (
    typeof value.id !== 'string' ||
    typeof value.periodLabel !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.prepSummary !== 'string' ||
    !ingredients
  ) {
    return null;
  }
  return {
    id: value.id,
    periodLabel: value.periodLabel,
    title: value.title,
    prepSummary: value.prepSummary,
    ingredients,
  };
}

function parseMealDayPlan(value: unknown): MealDayPlan | null {
  if (!isPlainRecord(value) || !Array.isArray(value.meals)) {
    return null;
  }
  if (typeof value.dayKey !== 'string' || typeof value.dayLabel !== 'string') {
    return null;
  }
  const meals: MealSlot[] = [];
  for (const mealEntry of value.meals) {
    const meal = parseMealSlot(mealEntry);
    if (!meal) {
      return null;
    }
    meals.push(meal);
  }
  return {
    dayKey: value.dayKey,
    dayLabel: value.dayLabel,
    meals,
  };
}

function parsePrepBatchPlan(value: unknown): PrepBatchPlan | null {
  if (!isPlainRecord(value) || !Array.isArray(value.steps)) {
    return null;
  }
  const ingredients = parseMealIngredientList(value.ingredients);
  if (
    typeof value.id !== 'string' ||
    typeof value.title !== 'string' ||
    typeof value.yieldLabel !== 'string' ||
    typeof value.estimatedMinutes !== 'number' ||
    !Number.isFinite(value.estimatedMinutes) ||
    typeof value.storageTip !== 'string' ||
    !value.steps.every((step): step is string => typeof step === 'string') ||
    !ingredients
  ) {
    return null;
  }
  return {
    id: value.id,
    title: value.title,
    yieldLabel: value.yieldLabel,
    estimatedMinutes: value.estimatedMinutes,
    storageTip: value.storageTip,
    steps: value.steps,
    ingredients,
  };
}

/**
 * Valida e normaliza uma resposta de Cardápio Semanal na fronteira HTTP ou
 * do localStorage, rejeitando estruturas parciais ou malformadas com null.
 */
export function normalizeWeeklyMealPlanResponse(
  raw: unknown,
  options: { requireExplicitSource?: boolean } = {}
): WeeklyMealPlanResponse | null {
  if (!isPlainRecord(raw)) {
    return null;
  }
  if (typeof raw.goal !== 'string' || !VALID_GOALS.has(raw.goal as GoalType)) {
    return null;
  }

  const rawSource = raw.source;
  const hasValidSource = rawSource === 'API' || rawSource === 'FALLBACK_LOCAL';
  if (options.requireExplicitSource && !hasValidSource) {
    return null;
  }
  if (rawSource !== undefined && !hasValidSource) {
    return null;
  }

  if (!Array.isArray(raw.days) || !Array.isArray(raw.prepBatches)) {
    return null;
  }

  const days: MealDayPlan[] = [];
  for (const dayEntry of raw.days) {
    const parsedDay = parseMealDayPlan(dayEntry);
    if (!parsedDay) {
      return null;
    }
    days.push(parsedDay);
  }

  const prepBatches: PrepBatchPlan[] = [];
  for (const batchEntry of raw.prepBatches) {
    const parsedBatch = parsePrepBatchPlan(batchEntry);
    if (!parsedBatch) {
      return null;
    }
    prepBatches.push(parsedBatch);
  }

  const note =
    typeof raw.educationalNote === 'string' && raw.educationalNote.trim().length > 0
      ? raw.educationalNote.trim()
      : DEFAULT_MEAL_PLAN_EDUCATIONAL_NOTE;

  return {
    goal: raw.goal as GoalType,
    source: hasValidSource ? rawSource : 'API',
    educationalNote: note,
    days,
    prepBatches,
  };
}

const DAYS_OF_WEEK: Array<{ dayKey: string; dayLabel: string }> = [
  { dayKey: 'SEG', dayLabel: 'Segunda-feira' },
  { dayKey: 'TER', dayLabel: 'Terça-feira' },
  { dayKey: 'QUA', dayLabel: 'Quarta-feira' },
  { dayKey: 'QUI', dayLabel: 'Quinta-feira' },
  { dayKey: 'SEX', dayLabel: 'Sexta-feira' },
  { dayKey: 'SAB', dayLabel: 'Sábado' },
  { dayKey: 'DOM', dayLabel: 'Domingo' },
];

export const DEFAULT_MEAL_PLAN_EDUCATIONAL_NOTE =
  'Sugestão prática e educativa montada com os ingredientes da sua Cesta Semanal e Despensa — este cardápio apoia o planejamento alimentar econômico e não substitui acompanhamento de nutricionista.';

function collectInventory(request: WeeklyMealPlanRequest): MealIngredientRef[] {
  const fromBasket: MealIngredientRef[] = request.shoppingList.map((item) => ({
    foodId: item.foodId,
    name: item.name,
    category: item.category,
    source: 'CESTA',
    portionLabel: `${item.quantity}x ${item.unitLabel}`,
  }));

  const fromPantry: MealIngredientRef[] = (request.pantryItemsUsed ?? []).map(
    (item) => ({
      foodId: item.foodId,
      name: item.name,
      category: item.category,
      source: 'DESPENSA',
      portionLabel: `${formatGrams(item.availableGrams)} (Despensa • R$ 0,00)`,
    })
  );

  return [...fromBasket, ...fromPantry];
}

function dedupeIngredients(
  items: readonly MealIngredientRef[]
): MealIngredientRef[] {
  const seen = new Set<string>();
  const result: MealIngredientRef[] = [];
  for (const item of items) {
    const key = `${item.source}:${item.foodId}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

function pickRotating(
  pool: readonly MealIngredientRef[],
  index: number
): MealIngredientRef | undefined {
  if (pool.length === 0) {
    return undefined;
  }
  return pool[index % pool.length];
}

function buildPrepGuidance(excludedTags?: readonly string[]): {
  seasoning: string;
  breakfastHint: string;
} {
  const excludedSet = new Set(normalizeExclusionTags(excludedTags));
  const seasoning = excludedSet.has('alto_sodio')
    ? 'alho, cebola, ervas aromáticas (orégano, cúrcuma, cheiro-verde) e limão, sem adição extra de sal'
    : 'alho, cebola, ervas secas e cheiro-verde a gosto';

  const breakfastHint = excludedSet.has('acucar_adicionado')
    ? 'preparo simples ao natural, sem açúcar adicionado'
    : 'preparo rápido para começar o dia com saciedade';

  return { seasoning, breakfastHint };
}

function formatMealTitle(ingredients: readonly MealIngredientRef[]): string {
  const names = Array.from(new Set(ingredients.map((item) => item.name)));
  if (names.length === 0) {
    return 'Refeição combinada da cesta';
  }
  if (names.length === 1) {
    return names[0];
  }
  if (names.length === 2) {
    return `${names[0]} com ${names[1]}`;
  }
  return `${names[0]} com ${names[1]} e ${names.slice(2).join(', ')}`;
}

/**
 * Gera de forma determinística o Cardápio Semanal de 7 dias e o Roteiro de Marmitas
 * usando exclusivamente os alimentos reais presentes na Cesta Semanal e Despensa.
 */
export function buildFallbackWeeklyMealPlan(
  request: WeeklyMealPlanRequest
): WeeklyMealPlanResponse {
  const inventory = collectInventory(request);
  const { seasoning, breakfastHint } = buildPrepGuidance(request.excludedTags);

  const proteins = inventory.filter((item) => item.category === 'PROTEINA');
  const legumes = inventory.filter((item) => item.category === 'LEGUMINOSA');
  const carbs = inventory.filter((item) => item.category === 'CARBOIDRATO');
  const fruits = inventory.filter((item) => item.category === 'FRUTA');
  const vegetables = inventory.filter((item) => item.category === 'VEGETAL');
  const fats = inventory.filter((item) => item.category === 'GORDURA_BOA');

  const proteinSources = [...proteins, ...legumes];
  const produce = [...vegetables, ...fruits];
  const morningPool = [...fruits, ...carbs, ...proteins, ...fats];

  const days: MealDayPlan[] = DAYS_OF_WEEK.map(({ dayKey, dayLabel }, dayIndex) => {
    const breakfastItems = dedupeIngredients(
      [
        pickRotating(morningPool, dayIndex),
        pickRotating(fats.length > 0 ? fats : proteinSources, dayIndex),
      ].filter((x): x is MealIngredientRef => Boolean(x))
    );

    const lunchItems = dedupeIngredients(
      [
        pickRotating(proteinSources, dayIndex),
        pickRotating(carbs, dayIndex),
        pickRotating(legumes, dayIndex),
        pickRotating(vegetables.length > 0 ? vegetables : produce, dayIndex),
      ].filter((x): x is MealIngredientRef => Boolean(x))
    );

    const dinnerItems = dedupeIngredients(
      [
        pickRotating(proteinSources, dayIndex + 1),
        pickRotating(carbs, dayIndex + 1),
        pickRotating(produce, dayIndex + 1),
      ].filter((x): x is MealIngredientRef => Boolean(x))
    );

    const fallbackPool = lunchItems.length > 0 ? lunchItems : inventory.slice(0, 2);

    const meals: MealSlot[] = [
      {
        id: `${dayKey.toLowerCase()}-cafe`,
        periodLabel: 'Café e Lanche',
        title: formatMealTitle(breakfastItems.length > 0 ? breakfastItems : fallbackPool),
        prepSummary: `Organize porção prática dos itens da cesta (${breakfastHint}).`,
        ingredients: breakfastItems.length > 0 ? breakfastItems : fallbackPool,
      },
      {
        id: `${dayKey.toLowerCase()}-almoco`,
        periodLabel: 'Almoço',
        title: formatMealTitle(lunchItems.length > 0 ? lunchItems : fallbackPool),
        prepSummary: `Aqueça sua marmita porcionada ou finalize em frigideira com ${seasoning}.`,
        ingredients: lunchItems.length > 0 ? lunchItems : fallbackPool,
      },
      {
        id: `${dayKey.toLowerCase()}-jantar`,
        periodLabel: 'Jantar',
        title: formatMealTitle(dinnerItems.length > 0 ? dinnerItems : fallbackPool),
        prepSummary: `Combine a base cozida da semana com preparo leve usando ${seasoning}.`,
        ingredients: dinnerItems.length > 0 ? dinnerItems : fallbackPool,
      },
    ];

    return { dayKey, dayLabel, meals };
  });

  const prepBatches: PrepBatchPlan[] = [];

  if (proteins.length > 0) {
    const uniqueProteins = dedupeIngredients(proteins);
    prepBatches.push({
      id: 'lote-proteinas',
      title: 'Lote 1 — Proteínas base da semana',
      yieldLabel: '7 a 10 porções individuais',
      estimatedMinutes: 35,
      storageTip: 'Geladeira por até 3 dias ou freezer em potes fechados por até 30 dias.',
      steps: [
        `Tempere as proteínas disponíveis com ${seasoning}.`,
        'Grelhe ou cozinhe em lote único na panela grande/forno para economizar gás.',
        'Divida em potes equivalentes para almoço e jantar.',
      ],
      ingredients: uniqueProteins,
    });
  }

  if (legumes.length > 0 || carbs.length > 0) {
    const baseCarbs = dedupeIngredients([...legumes, ...carbs]);
    const hasRice = baseCarbs.some((item) =>
      item.name.toLowerCase().includes('arroz')
    );
    prepBatches.push({
      id: 'lote-bases',
      title: hasRice
        ? 'Lote 2 — Arroz, grãos e leguminosas'
        : 'Lote 2 — Carboidratos, grãos e leguminosas',
      yieldLabel: '7 acompanhamentos porcionados',
      estimatedMinutes: 30,
      storageTip: 'Espere esfriar antes de tampar; congele porções para a segunda metade da semana.',
      steps: [
        'Cozinhe as leguminosas (se houver) e a base energética em panelas paralelas.',
        `Finalize com ${seasoning}.`,
        'Monte as bases das marmitas equilibrando porções diárias.',
      ],
      ingredients: baseCarbs,
    });
  }

  if (produce.length > 0 || fats.length > 0) {
    const freshItems = dedupeIngredients([...produce, ...fats]);
    prepBatches.push({
      id: 'lote-frescos',
      title: 'Lote 3 — Vegetais, frutas e complementos',
      yieldLabel: 'Porções prontas para 7 dias',
      estimatedMinutes: 15,
      storageTip: 'Guarde folhas e vegetais higienizados em pote com papel-toalha.',
      steps: [
        'Higienize, pique vegetais no vapor ou crus e porcione frutas de consumo rápido.',
        'Adicione na hora de aquecer ou servir para manter textura.',
      ],
      ingredients: freshItems,
    });
  }

  if (prepBatches.length === 0 && inventory.length > 0) {
    prepBatches.push({
      id: 'lote-geral',
      title: 'Lote único — Organização semanal da cesta',
      yieldLabel: '7 porções combinadas',
      estimatedMinutes: 25,
      storageTip: 'Armazene porções identificadas na geladeira ou freezer.',
      steps: [
        `Prepare os ingredientes disponíveis usando ${seasoning}.`,
        'Porcione para os dias da semana conforme sua rotina.',
      ],
      ingredients: dedupeIngredients(inventory),
    });
  }

  return {
    goal: request.goal,
    source: 'FALLBACK_LOCAL',
    educationalNote: DEFAULT_MEAL_PLAN_EDUCATIONAL_NOTE,
    days,
    prepBatches,
  };
}

/**
 * Gera uma assinatura determinística da Cesta Semanal + Despensa + Restrições
 * para cache local e invalidação reativa quando qualquer item ou filtro muda.
 */
export function computeMealPlanSignature(
  request: WeeklyMealPlanRequest
): string {
  const tags = normalizeExclusionTags(request.excludedTags).sort();
  const basketPart = [...request.shoppingList]
    .sort((a, b) => a.foodId - b.foodId)
    .map((item) => [item.foodId, item.quantity, item.unitLabel]);
  const pantryPart = [...(request.pantryItemsUsed ?? [])]
    .sort((a, b) => a.foodId - b.foodId)
    .map((item) => [item.foodId, item.availableGrams]);

  return JSON.stringify([
    request.goal,
    request.weeklyBudgetBrl,
    request.targetDailyProteinGrams,
    tags,
    basketPart,
    pantryPart,
  ]);
}
