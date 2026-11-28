import { useMemo } from 'react';
import { AlertTriangle, ArrowLeftRight, TrendingDown, X } from 'lucide-react';
import { useSubstitutionsQuery } from '../lib/api-hooks';
import { formatBrl, formatCalories, formatDecimal1 } from '../lib/format';
import { roundBrl } from '../lib/substitutions';
import type {
  FindSubstitutionsRequest,
  FoodSubstitutionOptionResponse,
  GoalType,
  ShoppingBasketItemResponse,
} from '../types/api';
import { ApiErrorAlert } from './ApiFeedback';

interface SubstitutionPanelProps {
  sourceItem: ShoppingBasketItemResponse;
  goal: GoalType;
  excludedTags: string[];
  customPricesBrl: Record<number, number>;
  onConfirm: (option: FoodSubstitutionOptionResponse) => void;
  onClose: () => void;
}

function formatSignedMetric(
  delta: number,
  formatMagnitude: (absValue: number) => string
): string {
  const sign = delta >= 0 ? '+' : '-';
  return `${sign}${formatMagnitude(Math.abs(delta))}`;
}

export function SubstitutionPanel({
  sourceItem,
  goal,
  excludedTags,
  customPricesBrl,
  onConfirm,
  onClose,
}: SubstitutionPanelProps) {
  const customSourcePrice = customPricesBrl[sourceItem.foodId];
  const effectiveSourceUnitPrice = customSourcePrice ?? sourceItem.unitPriceBrl;
  const effectiveSourceTotalPriceBrl =
    customSourcePrice !== undefined && sourceItem.quantity > 0
      ? roundBrl(effectiveSourceUnitPrice * sourceItem.quantity)
      : sourceItem.totalPriceBrl;

  const request = useMemo<FindSubstitutionsRequest>(
    () => ({
      sourceFoodId: sourceItem.foodId,
      sourceQuantity: sourceItem.quantity,
      sourceUnitPriceBrl: effectiveSourceUnitPrice,
      sourceCategory: sourceItem.category,
      sourceTotalPriceBrl: effectiveSourceTotalPriceBrl,
      sourceTotalProteinGrams: sourceItem.totalProteinGrams,
      sourceTotalCalories: sourceItem.totalCalories,
      goal,
      excludedTags,
      ...(Object.keys(customPricesBrl).length > 0 ? { customPricesBrl } : {}),
    }),
    [
      sourceItem,
      effectiveSourceUnitPrice,
      effectiveSourceTotalPriceBrl,
      goal,
      excludedTags,
      customPricesBrl,
    ]
  );

  const substitutionsQuery = useSubstitutionsQuery(request);
  const options = substitutionsQuery.data?.options ?? [];
  const hasModifiedSourcePrice =
    customSourcePrice !== undefined && customSourcePrice !== sourceItem.unitPriceBrl;

  return (
    <section
      aria-label={`Opções econômicas para ${sourceItem.name}`}
      className="mt-3 space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3 sm:ml-11"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
          <TrendingDown className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          <span>Opções equivalentes para {sourceItem.name}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Fechar opções econômicas para ${sourceItem.name}`}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 transition hover:bg-stone-100"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {hasModifiedSourcePrice && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-950">
          Comparando com seu Preço de Prateleira atual de{' '}
          <strong>{formatBrl(effectiveSourceUnitPrice)}</strong> / un. (total{' '}
          <strong>{formatBrl(effectiveSourceTotalPriceBrl)}</strong>).
        </p>
      )}

      {substitutionsQuery.isPending && (
        <p className="rounded-xl border border-emerald-100 bg-white px-3 py-2.5 text-xs font-medium text-stone-600">
          Buscando opções equivalentes mais baratas...
        </p>
      )}

      {substitutionsQuery.isError && (
        <ApiErrorAlert
          error={substitutionsQuery.error}
          onRetry={() => {
            void substitutionsQuery.refetch();
          }}
          contextLabel={`buscar trocas econômicas para ${sourceItem.name}`}
        />
      )}

      {substitutionsQuery.isSuccess && options.length === 0 && (
        <p className="rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs font-medium text-stone-700">
          Este item já é a opção mais econômica equivalente dentro das suas restrições.
        </p>
      )}

      {substitutionsQuery.isSuccess && options.length > 0 && (
        <div className="space-y-2">
          {options.map((option) => (
            <div
              key={option.foodId}
              className="flex flex-col gap-2.5 rounded-xl border border-emerald-200/80 bg-white p-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-stone-900">{option.name}</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">
                    Economia de {formatBrl(option.savingsBrl)} ({formatDecimal1(option.savingsPct)}%)
                  </span>
                </div>

                <p className="text-stone-700">
                  <strong>
                    {option.suggestedQuantity}x {option.unitLabel}
                  </strong>{' '}
                  • <strong>{formatBrl(option.totalPriceBrl)}</strong> ({formatBrl(option.unitPriceBrl)} / un.)
                </p>

                <p className="text-[11px] text-stone-600">
                  <span>
                    Antes: {formatDecimal1(sourceItem.totalProteinGrams)}g prot •{' '}
                    {formatCalories(sourceItem.totalCalories)}
                  </span>{' '}
                  <span className="font-semibold text-stone-800">
                    → Depois: {formatDecimal1(option.totalProteinGrams)}g prot (
                    {formatSignedMetric(option.proteinDeltaGrams, (v) => `${formatDecimal1(v)} g prot`)}) •{' '}
                    {formatCalories(option.totalCalories)} (
                    {formatSignedMetric(option.caloriesDelta, formatCalories)})
                  </span>
                </p>

                {option.proteinDeltaGrams < -10 && (
                  <p className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                    <AlertTriangle className="h-3 w-3 shrink-0 text-amber-700" aria-hidden="true" />
                    Atenção: reduz {formatDecimal1(Math.abs(option.proteinDeltaGrams))} g de proteína na semana frente ao item atual.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => onConfirm(option)}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                Trocar por esta
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
