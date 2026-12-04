import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  Flame,
  History,
  Info,
  PackageCheck,
  RotateCcw,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import type { ApiError } from '../lib/api-client';
import {
  GOAL_METADATA,
  formatBrl,
  formatCalories,
  formatDecimal1,
  formatGrams,
} from '../lib/format';
import type { ActivePlanLink } from '../lib/storage';
import type { PlanSimulationResponse, WeeklyPlanStatus } from '../types/api';
import { ApiErrorAlert } from './ApiFeedback';

interface BasketSummaryProps {
  result: PlanSimulationResponse;
  appliedSubstitutionsCount?: number;
  accumulatedSavingsBrl?: number;
  pantryItemsCount?: number;
  activePlan?: ActivePlanLink | null;
  isSavingPlan?: boolean;
  isUpdatingPlanStatus?: boolean;
  planActionError?: ApiError | null;
  onRetrySavePlan?: () => void;
  onOpenPantryDrawer?: () => void;
  onOpenMealPlan?: () => void;
  onOpenHistoryPanel?: () => void;
  onOpenShareExport?: () => void;
  isMealPlanActive?: boolean;
  onStartNewSimulation?: () => void;
  isAuthenticated?: boolean;
  onSaveWeekToAccount?: () => void;
  onTogglePlanStatus?: (nextStatus: WeeklyPlanStatus) => void;
  onRequestAuthToSaveWeek?: () => void;
}

export function BasketSummary({
  result,
  appliedSubstitutionsCount = 0,
  accumulatedSavingsBrl = 0,
  pantryItemsCount = 0,
  activePlan = null,
  isSavingPlan = false,
  isUpdatingPlanStatus = false,
  planActionError = null,
  onRetrySavePlan,
  onOpenPantryDrawer,
  onOpenMealPlan,
  onOpenHistoryPanel,
  onOpenShareExport,
  isMealPlanActive = false,
  onStartNewSimulation,
  isAuthenticated = false,
  onSaveWeekToAccount,
  onTogglePlanStatus,
  onRequestAuthToSaveWeek,
}: BasketSummaryProps) {
  const goalMeta = GOAL_METADATA[result.goal];
  const budgetUsagePct =
    result.weeklyBudgetBrl > 0
      ? Math.min(100, Math.round((result.estimatedTotalBrl / result.weeklyBudgetBrl) * 100))
      : 0;
  const hitProteinTarget = result.estimatedDailyProteinGrams >= result.targetDailyProteinGrams;
  const isCompleted = activePlan?.status === 'COMPLETED';

  function handleSaveWeekClick() {
    if (!isAuthenticated) {
      onRequestAuthToSaveWeek?.();
      return;
    }
    onSaveWeekToAccount?.();
  }

  function handleToggleStatusClick() {
    if (!isAuthenticated) {
      onRequestAuthToSaveWeek?.();
      return;
    }
    onTogglePlanStatus?.(isCompleted ? 'ACTIVE' : 'COMPLETED');
  }

  return (
    <section aria-label="Resumo da cesta simulada" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-stone-900 sm:text-xl">
            Resumo da sua semana
          </h2>
          <p className="text-xs text-stone-600 sm:text-sm">
            Cesta calculada para{' '}
            <span className="font-semibold text-stone-900">{goalMeta.label}</span> priorizando
            custo-benefício nutricional.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${goalMeta.accentClass}`}
          >
            {goalMeta.label}
          </span>
          {(onRequestAuthToSaveWeek || onSaveWeekToAccount) && !activePlan && (
            <button
              type="button"
              disabled={isSavingPlan}
              onClick={handleSaveWeekClick}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-60"
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              {isSavingPlan ? 'Salvando semana...' : 'Salvar semana na conta'}
            </button>
          )}
          {activePlan && (
            <>
              <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                Salva no histórico ({isCompleted ? 'Concluída' : 'Ativa'})
              </span>
              {onTogglePlanStatus && (
                <button
                  type="button"
                  disabled={isUpdatingPlanStatus}
                  onClick={handleToggleStatusClick}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-50 disabled:opacity-60"
                >
                  {isCompleted ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reabrir semana
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      Concluir compra
                    </>
                  )}
                </button>
              )}
              {onOpenHistoryPanel && (
                <button
                  type="button"
                  onClick={onOpenHistoryPanel}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  Ver histórico
                </button>
              )}
            </>
          )}
          {onOpenPantryDrawer && (
            <button
              type="button"
              onClick={onOpenPantryDrawer}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-50"
            >
              <PackageCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              Despensa ({pantryItemsCount})
            </button>
          )}
          {onOpenMealPlan && (
            <button
              type="button"
              onClick={onOpenMealPlan}
              aria-pressed={isMealPlanActive}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                isMealPlanActive
                  ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
              Ver Cardápio &amp; Marmitas
            </button>
          )}
          {onOpenShareExport && (
            <button
              type="button"
              onClick={onOpenShareExport}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-50"
            >
              <Share2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              Compartilhar / Exportar
            </button>
          )}
          {onStartNewSimulation && (
            <button
              type="button"
              onClick={onStartNewSimulation}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Nova simulação
            </button>
          )}
        </div>
      </div>

      {planActionError && (
        <ApiErrorAlert
          error={planActionError}
          onRetry={onRetrySavePlan}
          contextLabel="salvar ou atualizar seu Plano Semanal"
        />
      )}

      {accumulatedSavingsBrl > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-950"
        >
          <span>
            Economia acumulada com Trocas Econômicas:{' '}
            <strong className="text-emerald-800">{formatBrl(accumulatedSavingsBrl)}</strong>
          </span>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
            {appliedSubstitutionsCount}{' '}
            {appliedSubstitutionsCount === 1 ? 'troca aplicada' : 'trocas aplicadas'}
          </span>
        </div>
      )}

      {/* Cards de destaque */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {/* Gasto estimado */}
        <article className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>Gasto estimado</span>
            <Wallet className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-extrabold tracking-tight text-stone-900 sm:text-2xl">
            {formatBrl(result.estimatedTotalBrl)}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            de {formatBrl(result.weeklyBudgetBrl)} ({budgetUsagePct}%)
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${budgetUsagePct}%` }}
            />
          </div>
        </article>

        {/* Saldo restante */}
        <article className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>Saldo restante</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-extrabold tracking-tight text-emerald-700 sm:text-2xl">
            {formatBrl(result.remainingBudgetBrl)}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            Folga dentro do orçamento informado
          </p>
        </article>

        {/* Proteína diária */}
        <article className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>Proteína / dia</span>
            <TrendingUp
              className={`h-4 w-4 ${hitProteinTarget ? 'text-emerald-700' : 'text-amber-600'}`}
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 text-xl font-extrabold tracking-tight text-stone-900 sm:text-2xl">
            {formatDecimal1(result.estimatedDailyProteinGrams)}g
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-stone-600">
              Meta: {result.targetDailyProteinGrams}g/dia
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                hitProteinTarget
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {hitProteinTarget ? 'Meta atingida' : 'Abaixo da meta'}
            </span>
          </div>
        </article>

        {/* Calorias diárias */}
        <article className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-stone-500">
            <span>Calorias / dia</span>
            <Flame className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-extrabold tracking-tight text-stone-900 sm:text-2xl">
            {formatCalories(result.estimatedDailyCalories)}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            Média diária estimada da cesta
          </p>
        </article>
      </div>

      {Array.isArray(result.pantryItemsUsed) && result.pantryItemsUsed.length > 0 && (
        <section
          aria-label="Aproveitado da sua Despensa"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-emerald-950">
              Aproveitado da sua Despensa (R$ 0,00)
            </h3>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
              Já em casa • descontado da compra
            </span>
          </div>
          <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {result.pantryItemsUsed.map((pantryItem) => (
              <li
                key={pantryItem.foodId}
                className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-white px-3 py-2"
              >
                <div>
                  <p className="font-bold text-stone-900">{pantryItem.name}</p>
                  <p className="text-[11px] text-stone-600">
                    {formatGrams(pantryItem.availableGrams)} •{' '}
                    {formatDecimal1(pantryItem.totalProteinGrams)}g prot •{' '}
                    {formatCalories(pantryItem.totalCalories)}
                  </p>
                </div>
                <span className="shrink-0 font-bold text-emerald-700">R$ 0,00</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Notas e Aviso Educativo */}
      {result.notes.length > 0 && (
        <div className="space-y-2" aria-label="Observações e aviso educativo">
          {result.notes.map((note, index) => {
            const isEducationalNotice =
              note.toLowerCase().includes('educativo') ||
              note.toLowerCase().includes('nutricionista');

            if (isEducationalNotice) {
              return (
                <div
                  key={`${index}-${note}`}
                  className="flex items-start gap-2.5 rounded-2xl border border-stone-200 bg-stone-100/80 px-4 py-3 text-xs leading-relaxed text-stone-700"
                >
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-semibold text-stone-900">Aviso educativo: </span>
                    <span>{note}</span>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={`${index}-${note}`}
                className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <div className="flex items-start gap-1">
                  <Info className="sr-only" aria-hidden="true" />
                  <span>{note}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
