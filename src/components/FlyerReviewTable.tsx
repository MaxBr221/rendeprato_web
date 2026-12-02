import { useMemo, useState } from 'react';
import { AlertCircle, Check, Sparkles } from 'lucide-react';
import type { ApiError } from '../lib/api-client';
import {
  FLYER_CONFIDENCE_LABELS,
  analyzeFlyerReview,
  buildFlyerReviewRows,
  type FlyerReviewRow,
  type FoodPriceMap,
} from '../lib/flyer';
import { formatBrl } from '../lib/format';
import type {
  FlyerExtractionResponse,
  FlyerMatchConfidence,
  FoodResponse,
} from '../types/api';
import { ApiErrorAlert } from './ApiFeedback';

interface FlyerReviewTableProps {
  extraction: FlyerExtractionResponse;
  foods: FoodResponse[];
  isLoadingFoods: boolean;
  foodsError: ApiError | null;
  onRetryFoods: () => void;
  isSimulating?: boolean;
  onConfirmPromotions?: (payload: {
    offers: FoodPriceMap;
    saveToNeighborhoodPrices: boolean;
  }) => void;
}

const CONFIDENCE_BADGE_CLASSES: Record<FlyerMatchConfidence, string> = {
  HIGH: 'bg-emerald-100 text-emerald-900',
  MEDIUM: 'bg-sky-100 text-sky-900',
  LOW: 'bg-amber-100 text-amber-950',
  NONE: 'bg-stone-200 text-stone-700',
};

/**
 * Tabela editável para revisar Ofertas de Encarte extraídas pelo Gemini antes da simulação.
 */
export function FlyerReviewTable({
  extraction,
  foods,
  isLoadingFoods,
  foodsError,
  onRetryFoods,
  isSimulating = false,
  onConfirmPromotions,
}: FlyerReviewTableProps) {
  const [rows, setRows] = useState<FlyerReviewRow[]>(() =>
    buildFlyerReviewRows(extraction)
  );
  const [saveToAccount, setSaveToAccount] = useState(false);

  const sortedFoods = useMemo(
    () => [...foods].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [foods]
  );

  const foodNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of extraction.items) {
      if (item.suggestedFoodId !== null && item.suggestedFoodName) {
        map.set(item.suggestedFoodId, item.suggestedFoodName);
      }
    }
    for (const food of foods) {
      map.set(food.id, food.name);
    }
    return map;
  }, [extraction.items, foods]);

  const analysis = useMemo(
    () => analyzeFlyerReview(rows, foodNameById),
    [rows, foodNameById]
  );

  const invalidRowIdSet = useMemo(
    () => new Set(analysis.invalidRowIds),
    [analysis.invalidRowIds]
  );

  function updateRow(rowId: string, patch: Partial<FlyerReviewRow>) {
    setRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, ...patch } : row))
    );
  }

  return (
    <section
      aria-label="Revisar Ofertas de Encarte"
      className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-stone-900">
            Ofertas extraídas ({rows.length})
          </h3>
          <p className="text-[11px] text-stone-600">
            {analysis.summaryEntries.length === 1
              ? '1 alimento em promoção selecionado'
              : `${analysis.summaryEntries.length} alimentos em promoção selecionados`}
          </p>
        </div>
      </div>

      {foodsError && (
        <ApiErrorAlert
          error={foodsError}
          onRetry={onRetryFoods}
          contextLabel="carregar os alimentos do catálogo"
        />
      )}

      {isLoadingFoods && foods.length === 0 && (
        <p role="status" className="text-xs text-stone-500">
          Carregando alimentos do catálogo para vincular ofertas...
        </p>
      )}

      <div className="space-y-2.5">
        {rows.map((row, index) => {
          const isInvalid = invalidRowIdSet.has(row.id);
          const suggestedItem = extraction.items[index];
          const hasFallbackOption =
            row.foodId !== null && !sortedFoods.some((food) => food.id === row.foodId);

          return (
            <article
              key={row.id}
              className={`space-y-2.5 rounded-2xl border bg-white p-3 text-xs shadow-2xs ${
                isInvalid ? 'border-rose-300 bg-rose-50/40' : 'border-stone-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={row.selected}
                    aria-label={`Incluir ${row.extractedProduct}`}
                    onChange={(event) =>
                      updateRow(row.id, { selected: event.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-stone-300 text-emerald-700"
                  />
                  <span className="min-w-0">
                    <span className="block font-bold text-stone-900">
                      {row.extractedProduct}
                    </span>
                    <span className="block text-[11px] text-stone-500">
                      Unidade no folheto: {row.extractedUnit}
                    </span>
                  </span>
                </label>

                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${CONFIDENCE_BADGE_CLASSES[row.confidence]}`}
                >
                  {FLYER_CONFIDENCE_LABELS[row.confidence]}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_7.5rem]">
                <div>
                  <label
                    htmlFor={`flyer-food-${row.id}`}
                    className="mb-1 block text-[11px] font-semibold text-stone-700"
                  >
                    Vínculo no catálogo
                  </label>
                  <select
                    id={`flyer-food-${row.id}`}
                    aria-label={`Alimento do catálogo para ${row.extractedProduct}`}
                    value={row.foodId !== null ? String(row.foodId) : ''}
                    onChange={(event) => {
                      const rawId = event.target.value;
                      if (!rawId) {
                        updateRow(row.id, { foodId: null });
                        return;
                      }
                      const parsedId = Number(rawId);
                      updateRow(row.id, {
                        foodId: Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null,
                        selected: true,
                      });
                    }}
                    className="min-h-9 w-full rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                  >
                    <option value="">Sem vínculo (escolher alimento)</option>
                    {hasFallbackOption && row.foodId !== null && (
                      <option value={String(row.foodId)}>
                        {suggestedItem?.suggestedFoodName ?? `Alimento #${row.foodId}`}
                      </option>
                    )}
                    {sortedFoods.map((food) => (
                      <option key={food.id} value={String(food.id)}>
                        {food.name} ({food.unitLabel})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`flyer-price-${row.id}`}
                    className="mb-1 block text-[11px] font-semibold text-stone-700"
                  >
                    Preço (R$)
                  </label>
                  <input
                    id={`flyer-price-${row.id}`}
                    type="text"
                    inputMode="decimal"
                    aria-label={`Preço da oferta de ${row.extractedProduct}`}
                    value={row.priceInput}
                    onChange={(event) =>
                      updateRow(row.id, { priceInput: event.target.value })
                    }
                    className="min-h-9 w-full rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-900"
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {analysis.summaryEntries.some((entry) => entry.count > 1) && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-950">
          {analysis.summaryEntries
            .filter((entry) => entry.count > 1)
            .map((entry) => (
              <p key={entry.foodId}>
                <strong>{entry.foodName}</strong> ({entry.count} ofertas no encarte —{' '}
                menor preço: {formatBrl(entry.minPrice)})
              </p>
            ))}
        </div>
      )}

      {invalidRowIdSet.size > 0 && (
        <p
          role="alert"
          className="flex items-start gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Revise as linhas destacadas: vincule um alimento e informe um preço entre R$ 0,01 e
            R$ 5.000,00.
          </span>
        </p>
      )}

      <div className="space-y-3 border-t border-stone-200 pt-3">
        <label className="flex cursor-pointer items-start gap-2 text-xs text-stone-700">
          <input
            type="checkbox"
            checked={saveToAccount}
            onChange={(event) => setSaveToAccount(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-stone-300 text-emerald-700"
          />
          <span>
            Salvar também nos Meus Preços do Bairro (atualiza os Preços de Prateleira salvos na
            conta)
          </span>
        </label>

        <button
          type="button"
          disabled={!analysis.ok || isSimulating}
          onClick={() => {
            if (!analysis.ok) {
              return;
            }
            onConfirmPromotions?.({
              offers: analysis.offers,
              saveToNeighborhoodPrices: saveToAccount,
            });
          }}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {analysis.ok ? (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Check className="h-4 w-4" aria-hidden="true" />
          )}
          {isSimulating ? 'Simulando com promoções...' : 'Simular com estas promoções'}
        </button>
      </div>
    </section>
  );
}
