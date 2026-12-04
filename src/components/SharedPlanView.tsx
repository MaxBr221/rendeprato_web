import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  PackageCheck,
  ShieldCheck,
  ShoppingBasket,
  UtensilsCrossed,
} from 'lucide-react';
import { ApiError, isApiError, rendePratoApi } from '../lib/api-client';
import { formatBrl, formatGrams } from '../lib/format';
import {
  buildVisualCardModel,
  groupBasketItemsByMarketSection,
  resolveEducationalNotice,
} from '../lib/share-export';
import type { SharedPlanResponse } from '../types/api';
import { ApiErrorAlert, LoadingCardsSkeleton } from './ApiFeedback';
import { VisualCardWithDownload } from './VisualCardPreview';

interface SharedPlanViewProps {
  shareToken: string;
  onExitToSimulator: () => void;
}

function toSharedPlanError(error: unknown): ApiError {
  return isApiError(error)
    ? error
    : new ApiError({
        message: 'Não foi possível carregar o Resumo Compartilhado agora.',
        kind: 'network',
      });
}

/**
 * Visão pública somente leitura de um Plano Semanal compartilhado por token (`/?share=`),
 * sem exposição de dados pessoais do autor nem ações privadas de conta.
 */
export function SharedPlanView({
  shareToken,
  onExitToSimulator,
}: SharedPlanViewProps) {
  const [sharedPlan, setSharedPlan] = useState<SharedPlanResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const requestSeqRef = useRef(0);

  const loadSharedPlan = useCallback(async () => {
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await rendePratoApi.getSharedPlan(shareToken);
      if (requestSeqRef.current !== requestSeq) {
        return;
      }
      setSharedPlan(response);
    } catch (error) {
      if (requestSeqRef.current !== requestSeq) {
        return;
      }
      setSharedPlan(null);
      setLoadError(toSharedPlanError(error));
    } finally {
      if (requestSeqRef.current === requestSeq) {
        setIsLoading(false);
      }
    }
  }, [shareToken]);

  useEffect(() => {
    void loadSharedPlan();
    return () => {
      requestSeqRef.current += 1;
    };
  }, [loadSharedPlan]);

  const cardModel = useMemo(() => {
    if (!sharedPlan) {
      return null;
    }
    return buildVisualCardModel(
      {
        goal: sharedPlan.goal,
        estimatedTotalBrl: sharedPlan.estimatedTotalBrl,
        estimatedDailyProteinGrams: sharedPlan.estimatedDailyProteinGrams,
        estimatedDailyCalories: sharedPlan.estimatedDailyCalories,
        shoppingList: sharedPlan.items,
        pantryItemsUsed: sharedPlan.pantryItemsUsed,
        notes: sharedPlan.notes,
      },
      {
        title: sharedPlan.title,
        headline: sharedPlan.headline,
      }
    );
  }, [sharedPlan]);

  const groupedSections = useMemo(() => {
    if (!sharedPlan) {
      return [];
    }
    return groupBasketItemsByMarketSection(sharedPlan.items);
  }, [sharedPlan]);

  const isRevokedOrNotFound =
    loadError !== null && loadError.status === 404;

  return (
    <div className="min-h-screen bg-stone-50 pb-12">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-xs">
              <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-stone-900">
                RendePrato
              </span>
              <p className="text-xs text-stone-500">
                Resumo Compartilhado • visualização pública sem dados pessoais
              </p>
            </div>
          </div>

          {!isRevokedOrNotFound && (
            <button
              type="button"
              onClick={onExitToSimulator}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800"
            >
              Montar minha própria cesta no RendePrato
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        {isLoading && <LoadingCardsSkeleton count={3} />}

        {!isLoading && isRevokedOrNotFound && (
          <section className="rounded-3xl border border-stone-200 bg-white p-6 text-center shadow-xs sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
              <ShoppingBasket className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-3 text-lg font-bold text-stone-900">
              Resumo compartilhado indisponível ou revogado
            </h1>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-stone-600 sm:text-sm">
              Este link não existe mais ou o acesso público foi revogado por quem o compartilhou.
            </p>
            <button
              type="button"
              onClick={onExitToSimulator}
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-2xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800"
            >
              Montar minha própria cesta no RendePrato
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </section>
        )}

        {!isLoading && loadError && !isRevokedOrNotFound && (
          <div className="space-y-4">
            <ApiErrorAlert
              error={loadError}
              onRetry={() => void loadSharedPlan()}
              contextLabel="carregar o Resumo Compartilhado"
            />
          </div>
        )}

        {!isLoading && !loadError && sharedPlan && cardModel && (
          <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
            <VisualCardWithDownload model={cardModel} />

            <div className="space-y-5">
              <section
                aria-label="Lista de compras compartilhada por setor do mercado"
                className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs"
              >
                <h2 className="text-base font-bold text-stone-900 sm:text-lg">
                  Lista de Compras por Setor do Mercado
                </h2>
                <p className="mt-1 text-xs text-stone-600">
                  Total estimado de {formatBrl(sharedPlan.estimatedTotalBrl)} •{' '}
                  {sharedPlan.items.length} itens selecionados.
                </p>

                <div className="mt-4 space-y-4">
                  {groupedSections.map((group) => (
                    <div key={group.sectionLabel} className="space-y-2">
                      <h3 className="text-xs font-bold tracking-wide text-emerald-800 uppercase">
                        {group.sectionLabel}
                      </h3>
                      <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-stone-50/70">
                        {group.items.map((item) => (
                          <li
                            key={`${item.foodId}-${item.name}`}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs sm:text-sm"
                          >
                            <div>
                              <p className="font-semibold text-stone-900">
                                {item.quantity}x {item.name}
                              </p>
                              <p className="text-[11px] text-stone-600">{item.unitLabel}</p>
                            </div>
                            <span className="shrink-0 font-bold text-stone-900">
                              {formatBrl(item.totalPriceBrl)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>

              {sharedPlan.pantryItemsUsed.length > 0 && (
                <section
                  aria-label="Aproveitado da Despensa"
                  className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950"
                >
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-emerald-950">
                    <PackageCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    Aproveitado da Despensa (R$ 0,00)
                  </h3>
                  <ul className="mt-2.5 space-y-1.5">
                    {sharedPlan.pantryItemsUsed.map((entry) => (
                      <li
                        key={entry.foodId}
                        className="flex items-center justify-between rounded-xl border border-emerald-200 bg-white px-3 py-2"
                      >
                        <span className="font-semibold text-stone-900">{entry.name}</span>
                        <span className="font-bold text-emerald-700">
                          {formatGrams(entry.availableGrams)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {sharedPlan.recipe && (
                <section
                  aria-label="Cardápio Semanal compartilhado"
                  className="space-y-3 rounded-3xl border border-stone-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <p className="text-[11px] font-bold tracking-wide text-emerald-800 uppercase">
                      Cardápio Semanal &amp; Roteiro
                    </p>
                    <h3 className="text-base font-bold text-stone-900">
                      {sharedPlan.recipe.title}
                    </h3>
                    {sharedPlan.recipe.summary && (
                      <p className="mt-1 text-xs text-stone-600">{sharedPlan.recipe.summary}</p>
                    )}
                  </div>

                  <div className="space-y-3">
                    {sharedPlan.recipe.sections.map((section) => (
                      <article
                        key={`${section.title}-${section.scheduleLabel}`}
                        className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-bold text-stone-900">{section.title}</h4>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {section.scheduleLabel} • {section.prepMinutes} min
                          </span>
                        </div>
                        {section.ingredients.length > 0 && (
                          <p className="mt-1.5 text-stone-700">
                            {section.ingredients
                              .map((ing) => `${ing.foodName} (${ing.portionNote})`)
                              .join(', ')}
                          </p>
                        )}
                        {section.steps.length > 0 && (
                          <ol className="mt-2 list-inside list-decimal space-y-1 text-stone-700">
                            {section.steps.map((step) => (
                              <li key={step}>{step}</li>
                            ))}
                          </ol>
                        )}
                      </article>
                    ))}
                  </div>

                  {sharedPlan.recipe.storageTip && (
                    <p className="text-xs font-medium text-stone-600">
                      {sharedPlan.recipe.storageTip}
                    </p>
                  )}
                </section>
              )}

              <div className="flex items-start gap-2.5 rounded-2xl border border-stone-200 bg-stone-100/80 px-4 py-3 text-xs leading-relaxed text-stone-700">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                  aria-hidden="true"
                />
                <div>
                  <span className="font-semibold text-stone-900">Aviso educativo: </span>
                  <span>{resolveEducationalNotice(sharedPlan.notes)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
