import { useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  ChefHat,
  Clock,
  Info,
  PackageCheck,
  ShoppingBasket,
  UtensilsCrossed,
} from 'lucide-react';
import type { ApiError } from '../lib/api-client';
import { GOAL_METADATA } from '../lib/format';
import { DEFAULT_MEAL_PLAN_EDUCATIONAL_NOTE } from '../lib/meal-plan';
import type {
  MealIngredientRef,
  WeeklyMealPlanResponse,
} from '../types/api';
import { ApiErrorAlert, LoadingCardsSkeleton } from './ApiFeedback';

type MealPlanSubView = 'daily' | 'batches';

export interface MealPlanViewProps {
  plan: WeeklyMealPlanResponse | null;
  isLoading: boolean;
  error: ApiError | null;
  onRetry: () => void;
  onBackToShoppingList: () => void;
}

function cleanPortionLabel(ingredient: MealIngredientRef): string {
  return ingredient.portionLabel
    .replace(/\s*\(Despensa\s*•\s*R\$\s*0,00\)\s*$/i, '')
    .trim();
}

function IngredientChips({
  ingredients,
}: {
  ingredients: readonly MealIngredientRef[];
}) {
  if (ingredients.length === 0) {
    return null;
  }

  return (
    <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Ingredientes vinculados">
      {ingredients.map((ingredient, index) => {
        const isPantry = ingredient.source === 'DESPENSA';
        const portion = cleanPortionLabel(ingredient);

        return (
          <li
            key={`${ingredient.source}:${ingredient.foodId}:${ingredient.name}:${index}`}
            className={`inline-flex flex-wrap items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs ${
              isPantry
                ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
                : 'border-stone-200 bg-stone-50 text-stone-800'
            }`}
          >
            <span className="font-semibold">{ingredient.name}</span>
            {portion && <span className="text-[11px] text-stone-600">{portion}</span>}
            <span
              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                isPantry
                  ? 'bg-emerald-700 text-white'
                  : 'bg-stone-200/80 text-stone-700'
              }`}
            >
              {isPantry ? (
                <>
                  <PackageCheck className="h-2.5 w-2.5" aria-hidden="true" />
                  Despensa • R$ 0,00
                </>
              ) : (
                <>
                  <ShoppingBasket className="h-2.5 w-2.5" aria-hidden="true" />
                  Cesta
                </>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Visão integrada de Cardápio Semanal e Roteiro de Marmitas construída
 * exclusivamente sobre os alimentos reais da Cesta Semanal e da Despensa.
 */
export function MealPlanView({
  plan,
  isLoading,
  error,
  onRetry,
  onBackToShoppingList,
}: MealPlanViewProps) {
  const [subView, setSubView] = useState<MealPlanSubView>('daily');
  const [selectedDayKey, setSelectedDayKey] = useState<string>('ALL');

  const effectiveDayKey =
    selectedDayKey !== 'ALL' &&
    plan?.days.some((day) => day.dayKey === selectedDayKey)
      ? selectedDayKey
      : 'ALL';

  const visibleDays =
    plan && effectiveDayKey !== 'ALL'
      ? plan.days.filter((day) => day.dayKey === effectiveDayKey)
      : plan?.days ?? [];

  const goalLabel = plan ? GOAL_METADATA[plan.goal].label : null;

  return (
    <section
      aria-label="Cardápio Semanal e Roteiro de Marmitas"
      className="space-y-4"
    >
      <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <UtensilsCrossed className="h-3 w-3" aria-hidden="true" />
                Cardápio Semanal
              </span>
              {goalLabel && (
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                  {goalLabel}
                </span>
              )}
            </div>
            <h2 className="mt-2 text-lg font-extrabold tracking-tight text-stone-900 sm:text-xl">
              Cardápio &amp; Marmitas da Semana
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-600 sm:text-sm">
              Sugestões organizadas a partir dos alimentos reais da sua{' '}
              <strong>Cesta Semanal</strong> e da sua <strong>Despensa</strong>.
            </p>
          </div>

          <button
            type="button"
            onClick={onBackToShoppingList}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar ao Modo Mercado
          </button>
        </div>

        <div
          role="group"
          aria-label="Modo de visualização do cardápio"
          className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-100 p-1 sm:inline-grid sm:w-auto"
        >
          <button
            type="button"
            aria-pressed={subView === 'daily'}
            onClick={() => setSubView('daily')}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              subView === 'daily'
                ? 'bg-white text-emerald-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            Dia a dia (Seg–Dom)
          </button>
          <button
            type="button"
            aria-pressed={subView === 'batches'}
            onClick={() => setSubView('batches')}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              subView === 'batches'
                ? 'bg-white text-emerald-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />
            Roteiro de Marmitas
          </button>
        </div>
      </div>

      {isLoading && !plan ? (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-stone-600">
            Organizando seu Cardápio Semanal e blocos de marmitas...
          </p>
          <LoadingCardsSkeleton count={3} />
        </div>
      ) : (
        error && (
          <ApiErrorAlert
            error={error}
            onRetry={onRetry}
            contextLabel="carregar seu Cardápio Semanal"
          />
        )
      )}

      {plan && subView === 'daily' && (
        <div className="space-y-4">
          <div
            role="group"
            aria-label="Filtrar dia da semana"
            className="flex gap-1.5 overflow-x-auto pb-1"
          >
            <button
              type="button"
              aria-pressed={effectiveDayKey === 'ALL'}
              onClick={() => setSelectedDayKey('ALL')}
              className={`min-h-10 shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                effectiveDayKey === 'ALL'
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              Todos os 7 dias
            </button>
            {plan.days.map((day) => (
              <button
                key={day.dayKey}
                type="button"
                aria-label={day.dayLabel}
                aria-pressed={effectiveDayKey === day.dayKey}
                onClick={() => setSelectedDayKey(day.dayKey)}
                className={`min-h-10 shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                  effectiveDayKey === day.dayKey
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                {day.dayKey}
              </button>
            ))}
          </div>

          {visibleDays.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-6 text-center text-xs text-stone-600">
              Nenhuma sugestão diária disponível para os itens atuais desta cesta.
            </div>
          ) : (
            <div className="space-y-3">
              {visibleDays.map((day) => (
                <article
                  key={day.dayKey}
                  className="rounded-3xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2.5">
                    <h3 className="text-sm font-extrabold text-stone-900 sm:text-base">
                      {day.dayLabel}
                    </h3>
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-600">
                      {day.meals.length}{' '}
                      {day.meals.length === 1 ? 'refeição' : 'refeições'}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                    {day.meals.map((meal) => (
                      <div
                        key={meal.id}
                        className="flex flex-col justify-between rounded-2xl border border-stone-200/80 bg-stone-50/50 p-3.5"
                      >
                        <div>
                          <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-900 uppercase">
                            {meal.periodLabel}
                          </span>
                          <h4 className="mt-2 text-sm font-bold leading-snug text-stone-900">
                            {meal.title}
                          </h4>
                          <p className="mt-1 text-xs leading-relaxed text-stone-600">
                            {meal.prepSummary}
                          </p>
                        </div>

                        <IngredientChips ingredients={meal.ingredients} />
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {plan && subView === 'batches' && (
        <div className="space-y-3">
          {plan.prepBatches.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-6 text-center text-xs text-stone-600">
              Nenhum lote de preparo disponível para os itens atuais desta cesta.
            </div>
          ) : (
            plan.prepBatches.map((batch) => (
              <article
                key={batch.id}
                className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-stone-900">
                      {batch.title}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-emerald-800">
                      {batch.yieldLabel}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-700">
                    <Clock className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
                    ~{batch.estimatedMinutes} min
                  </span>
                </div>

                <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-stone-700 sm:text-sm">
                  {batch.steps.map((step, index) => (
                    <li key={`${batch.id}-step-${index}`}>{step}</li>
                  ))}
                </ol>

                <p className="mt-3 rounded-2xl border border-stone-200/80 bg-stone-50 px-3.5 py-2 text-xs text-stone-700">
                  <strong className="font-semibold text-stone-900">Conservação:</strong>{' '}
                  {batch.storageTip}
                </p>

                <IngredientChips ingredients={batch.ingredients} />
              </article>
            ))
          )}
        </div>
      )}

      {plan && (
        <aside
          aria-label="Aviso educativo sobre o cardápio"
          className="flex items-start gap-2.5 rounded-2xl border border-stone-200 bg-stone-100/80 px-4 py-3 text-xs leading-relaxed text-stone-600"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
          <p>{plan.educationalNote || DEFAULT_MEAL_PLAN_EDUCATIONAL_NOTE}</p>
        </aside>
      )}
    </section>
  );
}
