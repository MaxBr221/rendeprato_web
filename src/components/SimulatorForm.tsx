import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  Calculator,
  Dumbbell,
  Flame,
  HeartPulse,
  PackageCheck,
  PiggyBank,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import type { FoodPriceMap } from '../lib/flyer';
import { buildPlanSimulationRequest } from '../lib/plans';
import {
  EDUCATIONAL_FILTER_OPTIONS,
  GOAL_METADATA,
  RESTRICTION_TAG_OPTIONS,
  formatBrl,
  formatGrams,
  parseBrlInput,
} from '../lib/format';
import type { PantryItemEntry } from '../lib/storage';
import {
  areDefaultProfilesEqual,
  type DefaultProfilePreferences,
} from '../lib/user-preferences';
import type { GoalType, PlanSimulationRequest } from '../types/api';

const BUDGET_PRESETS = [80, 130, 180, 250];
const GOAL_ORDER: GoalType[] = ['HIPERTROFIA', 'EMAGRECIMENTO', 'ECONOMIA_SAUDAVEL'];

interface SimulatorFormProps {
  weeklyBudgetInput: string;
  onWeeklyBudgetInputChange: (value: string) => void;
  goal: GoalType;
  onGoalChange: (goal: GoalType) => void;
  proteinTargetInput: string;
  onProteinTargetInputChange: (value: string) => void;
  excludedTags: string[];
  onToggleTag: (tag: string) => void;
  onClearTags: () => void;
  customPricesBrl: Record<number, number>;
  onClearCustomPrices: () => void;
  defaultProfile: DefaultProfilePreferences | null;
  onSaveDefaultProfile: () => Promise<boolean> | boolean;
  onRestoreDefaultProfile: () => void;
  onClearDefaultProfile: () => void;
  isAuthenticated?: boolean;
  onRequestAuthToSyncProfile?: () => void;
  pantryItems?: PantryItemEntry[];
  onOpenPantryDrawer?: () => void;
  onOpenFlyerScanner?: () => void;
  flyerOffers?: FoodPriceMap;
  onClearFlyerOffers?: () => void;
  onSubmit: (request: PlanSimulationRequest) => void;
  isLoading: boolean;
  hasResult: boolean;
}

export function SimulatorForm({
  weeklyBudgetInput,
  onWeeklyBudgetInputChange,
  goal,
  onGoalChange,
  proteinTargetInput,
  onProteinTargetInputChange,
  excludedTags,
  onToggleTag,
  onClearTags,
  customPricesBrl,
  onClearCustomPrices,
  defaultProfile,
  onSaveDefaultProfile,
  onRestoreDefaultProfile,
  onClearDefaultProfile,
  isAuthenticated = false,
  onRequestAuthToSyncProfile,
  pantryItems = [],
  onOpenPantryDrawer,
  onOpenFlyerScanner,
  flyerOffers = {},
  onClearFlyerOffers,
  onSubmit,
  isLoading,
  hasResult,
}: SimulatorFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const [profileSaveStatus, setProfileSaveStatus] = useState<
    'idle' | 'saved' | 'sync-failed'
  >('idle');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const selectedGoalMeta = GOAL_METADATA[goal];
  const customPricesCount = Object.keys(customPricesBrl).length;
  const flyerOffersCount = Object.keys(flyerOffers).length;
  const matchesSavedDefault =
    defaultProfile !== null &&
    areDefaultProfilesEqual(defaultProfile, {
      weeklyBudgetInput,
      goal,
      proteinTargetInput,
      excludedTags,
    });

  function renderGoalIcon(goalKey: GoalType) {
    switch (goalKey) {
      case 'HIPERTROFIA':
        return <Dumbbell className="h-4 w-4 shrink-0" aria-hidden="true" />;
      case 'EMAGRECIMENTO':
        return <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />;
      case 'ECONOMIA_SAUDAVEL':
        return <PiggyBank className="h-4 w-4 shrink-0" aria-hidden="true" />;
    }
  }

  function validateInputs(): {
    weeklyBudgetBrl: number;
    dailyProteinTargetGrams?: number;
  } | null {
    const parsedBudget = parseBrlInput(weeklyBudgetInput);
    if (parsedBudget === null) {
      setFormError('Informe um orçamento semanal válido em Reais (ex.: 130,00).');
      return null;
    }
    if (parsedBudget < 30 || parsedBudget > 5000) {
      setFormError('O orçamento semanal deve ficar entre R$ 30,00 e R$ 5.000,00.');
      return null;
    }

    const trimmedProtein = proteinTargetInput.trim();
    if (trimmedProtein.length > 0) {
      const parsedProtein = Number(trimmedProtein);
      if (
        !Number.isInteger(parsedProtein) ||
        parsedProtein < 30 ||
        parsedProtein > 350
      ) {
        setFormError('A meta diária de proteína deve ser um número inteiro entre 30g e 350g.');
        return null;
      }
      setFormError(null);
      return { weeklyBudgetBrl: parsedBudget, dailyProteinTargetGrams: parsedProtein };
    }

    setFormError(null);
    return { weeklyBudgetBrl: parsedBudget };
  }

  function renderFilterChips(
    options: Array<{ tag: string; label: string; description?: string }>,
    inactiveBgClass: string
  ) {
    return options.map(({ tag, label, description }) => {
      const active = excludedTags.includes(tag);
      return (
        <button
          key={tag}
          type="button"
          title={description}
          aria-pressed={active}
          onClick={() => {
            setProfileSaveStatus('idle');
            onToggleTag(tag);
          }}
          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            active
              ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
              : `border-stone-200 ${inactiveBgClass} text-stone-700 hover:border-stone-300 hover:bg-stone-100`
          }`}
        >
          {label}
        </button>
      );
    });
  }

  async function handleSaveDefaultProfileClick() {
    if (!validateInputs()) {
      return;
    }
    setIsSavingProfile(true);
    try {
      const synced = await Promise.resolve(onSaveDefaultProfile());
      setProfileSaveStatus(synced ? 'saved' : 'sync-failed');
    } finally {
      setIsSavingProfile(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validated = validateInputs();
    if (!validated) {
      return;
    }

    const payload = buildPlanSimulationRequest({
      weeklyBudgetBrl: validated.weeklyBudgetBrl,
      goal,
      dailyProteinTargetGrams: validated.dailyProteinTargetGrams,
      excludedTags,
      customPricesBrl,
      flyerOffers,
      pantryItems,
    });

    onSubmit(payload);
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-3xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-emerald-800 uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Simulação gratuita • Sem login
          </span>
          <h2 className="mt-2 text-lg font-bold tracking-tight text-stone-900 sm:text-xl">
            Quanto você quer investir no mercado esta semana?
          </h2>
        </div>
      </div>

      <div className="space-y-5">
        {/* Orçamento Semanal */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="weekly-budget-input"
              className="text-sm font-semibold text-stone-800"
            >
              Orçamento semanal (R$)
            </label>
            <span className="text-xs text-stone-500">Entre R$ 30,00 e R$ 5.000,00</span>
          </div>

          <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-bold text-stone-500">
                R$
              </span>
              <input
                id="weekly-budget-input"
                type="text"
                inputMode="decimal"
                value={weeklyBudgetInput}
                onChange={(e) => {
                  onWeeklyBudgetInputChange(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="130,00"
                className="w-full rounded-2xl border border-stone-300 bg-stone-50/70 py-3 pr-4 pl-11 text-lg font-bold text-stone-900 transition outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sugestões de orçamento">
              {BUDGET_PRESETS.map((preset) => {
                const parsedCurrent = parseBrlInput(weeklyBudgetInput);
                const isSelected = parsedCurrent === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      onWeeklyBudgetInputChange(`${preset},00`);
                      if (formError) setFormError(null);
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      isSelected
                        ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                        : 'border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-stone-100'
                    }`}
                  >
                    {formatBrl(preset)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Objetivo */}
        <div>
          <span className="text-sm font-semibold text-stone-800">Objetivo da semana</span>
          <div className="mt-2 grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Objetivo do planejamento">
            {GOAL_ORDER.map((goalKey) => {
              const meta = GOAL_METADATA[goalKey];
              const isSelected = goal === goalKey;
              return (
                <button
                  key={goalKey}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onGoalChange(goalKey)}
                  className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-50/80 ring-2 ring-emerald-700/20'
                      : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50/70'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                        isSelected ? 'text-emerald-900' : 'text-stone-900'
                      }`}
                    >
                      {renderGoalIcon(goalKey)}
                      {meta.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isSelected
                          ? 'bg-emerald-700 text-white'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {meta.defaultDailyProteinGrams}g/dia
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-snug text-stone-600">
                    {meta.shortDescription}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Meta Proteica Opcional + Restrições */}
        <div className="grid gap-5 border-t border-stone-100 pt-4 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="protein-target-input"
                className="flex items-center gap-1.5 text-sm font-semibold text-stone-800"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
                Meta diária de proteína (opcional)
              </label>
              {proteinTargetInput.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => onProteinTargetInputChange('')}
                  className="text-xs font-medium text-emerald-700 hover:underline"
                >
                  Usar padrão ({selectedGoalMeta.defaultDailyProteinGrams}g)
                </button>
              )}
            </div>

            <div className="relative mt-2">
              <input
                id="protein-target-input"
                type="number"
                min={30}
                max={350}
                step={1}
                value={proteinTargetInput}
                onChange={(e) => {
                  onProteinTargetInputChange(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={`Padrão: ${selectedGoalMeta.defaultDailyProteinGrams} g/dia`}
                className="w-full rounded-xl border border-stone-300 bg-stone-50/70 py-2.5 pr-12 pl-3.5 text-sm font-semibold text-stone-900 transition outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
              />
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs font-medium text-stone-500">
                g/dia
              </span>
            </div>
            <p className="mt-1.5 text-xs text-stone-500">
              Sugestão para {selectedGoalMeta.label}:{' '}
              <strong className="font-semibold text-stone-700">
                {selectedGoalMeta.defaultDailyProteinGrams}g/dia
              </strong>{' '}
              (aceita 30g a 350g).
            </p>
          </div>

          <div className="space-y-4 sm:col-span-7">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-stone-800">
                  <Tag className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
                  Restrições alimentares
                </span>
                {excludedTags.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearTags}
                    className="text-xs font-medium text-stone-600 hover:text-stone-900 hover:underline"
                  >
                    Limpar filtros ({excludedTags.length})
                  </button>
                )}
              </div>

              <div
                className="mt-2 flex flex-wrap gap-2"
                role="group"
                aria-label="Restrições alimentares"
              >
                {renderFilterChips(RESTRICTION_TAG_OPTIONS, 'bg-stone-50')}
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800 sm:text-sm">
                <HeartPulse className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Preferências nutricionais educativas (baixo sódio e açúcar)</span>
              </div>

              <div
                className="mt-2 flex flex-wrap gap-2"
                role="group"
                aria-label="Preferências nutricionais educativas"
              >
                {renderFilterChips(EDUCATIONAL_FILTER_OPTIONS, 'bg-white')}
              </div>

              <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-stone-600">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                <span>
                  Filtros educativos de planejamento alimentar e econômico — não substituem
                  orientação de nutricionista.
                </span>
              </p>
            </div>

            {excludedTags.length >= 4 && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  <strong>Combinação ampla de filtros ({excludedTags.length} ativos):</strong>{' '}
                  o catálogo elegível pode ficar mais enxuto na simulação.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Preços personalizados ativos */}
        {customPricesCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
            <span>
              <strong>{customPricesCount}</strong>{' '}
              {customPricesCount === 1
                ? 'preço personalizado de mercado será considerado'
                : 'preços personalizados de mercado serão considerados'}{' '}
              na otimização.
            </span>
            <button
              type="button"
              onClick={onClearCustomPrices}
              className="inline-flex items-center gap-1 font-semibold text-amber-900 hover:underline"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Restaurar preços padrão
            </button>
          </div>
        )}

        {/* Perfil Padrão (local-first + sincronização na conta quando autenticado) */}
        <div className="flex flex-col gap-2 rounded-2xl border border-stone-200 bg-stone-50/80 px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <p className="font-semibold text-stone-800">
              {defaultProfile
                ? profileSaveStatus === 'sync-failed' && matchesSavedDefault
                  ? 'Perfil padrão salvo no aparelho, mas não foi possível sincronizar agora com sua conta.'
                  : profileSaveStatus === 'saved' && matchesSavedDefault
                    ? isAuthenticated
                      ? 'Perfil padrão salvo e sincronizado na sua conta.'
                      : 'Perfil padrão salvo no aparelho — pronto para sincronizar no login.'
                    : isAuthenticated
                      ? 'Perfil padrão sincronizado com sua conta.'
                      : 'Perfil padrão ativo no aparelho (pronto para sincronizar no login).'
                : 'Salve orçamento, objetivo, meta proteica e restrições como padrão.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!matchesSavedDefault && (
              <button
                type="button"
                disabled={isSavingProfile}
                onClick={() => void handleSaveDefaultProfileClick()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {isSavingProfile ? 'Salvando...' : 'Salvar como perfil padrão'}
              </button>
            )}

            {!isAuthenticated && defaultProfile && onRequestAuthToSyncProfile && (
              <button
                type="button"
                onClick={onRequestAuthToSyncProfile}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100"
              >
                Entrar para sincronizar
              </button>
            )}

            {defaultProfile && !matchesSavedDefault && (
              <button
                type="button"
                onClick={() => {
                  setProfileSaveStatus('idle');
                  onRestoreDefaultProfile();
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Restaurar perfil padrão
              </button>
            )}

            {defaultProfile && (
              <button
                type="button"
                onClick={() => {
                  setProfileSaveStatus('idle');
                  onClearDefaultProfile();
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-rose-50 hover:text-rose-800"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remover perfil padrão
              </button>
            )}
          </div>
        </div>

        {onOpenPantryDrawer && (
          <div className="flex flex-col gap-2 rounded-2xl border border-stone-200 bg-stone-50/80 px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="font-semibold text-stone-800">
                Despensa (
                {pantryItems.length === 0
                  ? 'nenhum item marcado'
                  : `${pantryItems.length} ${pantryItems.length === 1 ? 'item' : 'itens'} • ${formatGrams(
                      pantryItems.reduce((sum, item) => sum + item.availableGrams, 0)
                    )}`}
                )
              </p>
              <p className="text-stone-600">
                {pantryItems.length === 0
                  ? 'Marque alimentos que você já tem em casa para descontar a R$ 0,00.'
                  : 'Estes alimentos serão aproveitados sem custo antes de gerar sua lista.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPantryDrawer}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-50"
            >
              <PackageCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              O que já tenho em casa
            </button>
          </div>
        )}

        {onOpenFlyerScanner && (
          <div className="flex flex-col gap-2 rounded-2xl border border-stone-200 bg-stone-50/80 px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="font-semibold text-stone-800">
                Ofertas de Encarte
                {flyerOffersCount > 0 ? ` (${flyerOffersCount} ativas)` : ''}
              </p>
              <p className="text-stone-600">
                Fotografe o folheto do mercado para priorizar as promoções na sua cesta.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {flyerOffersCount > 0 && onClearFlyerOffers && (
                <button
                  type="button"
                  onClick={onClearFlyerOffers}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Limpar Ofertas de Encarte
                </button>
              )}
              <button
                type="button"
                onClick={onOpenFlyerScanner}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-50"
              >
                <ScanLine className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                Ler encarte de ofertas
              </button>
            </div>
          </div>
        )}

        {formError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
        >
          <Calculator className="h-4 w-4" aria-hidden="true" />
          {isLoading
            ? 'Otimizando cesta no servidor...'
            : hasResult
              ? 'Recalcular cesta da semana'
              : 'Montar cesta da semana'}
        </button>
      </div>
    </form>
  );
}
