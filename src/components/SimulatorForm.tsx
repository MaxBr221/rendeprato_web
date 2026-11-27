import { useState, type FormEvent } from 'react';
import {
  Calculator,
  Dumbbell,
  Flame,
  PiggyBank,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Tag,
} from 'lucide-react';
import {
  GOAL_METADATA,
  RESTRICTION_TAG_OPTIONS,
  formatBrl,
  parseBrlInput,
} from '../lib/format';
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
  onSubmit,
  isLoading,
  hasResult,
}: SimulatorFormProps) {
  const [formError, setFormError] = useState<string | null>(null);

  const selectedGoalMeta = GOAL_METADATA[goal];
  const customPricesCount = Object.keys(customPricesBrl).length;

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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsedBudget = parseBrlInput(weeklyBudgetInput);
    if (parsedBudget === null) {
      setFormError('Informe um orçamento semanal válido em Reais (ex.: 130,00).');
      return;
    }
    if (parsedBudget < 30 || parsedBudget > 5000) {
      setFormError('O orçamento semanal deve ficar entre R$ 30,00 e R$ 5.000,00.');
      return;
    }

    let dailyProteinTargetGrams: number | undefined;
    const trimmedProtein = proteinTargetInput.trim();
    if (trimmedProtein.length > 0) {
      const parsedProtein = Number(trimmedProtein);
      if (
        !Number.isInteger(parsedProtein) ||
        parsedProtein < 30 ||
        parsedProtein > 350
      ) {
        setFormError('A meta diária de proteína deve ser um número inteiro entre 30g e 350g.');
        return;
      }
      dailyProteinTargetGrams = parsedProtein;
    }

    setFormError(null);

    const payload: PlanSimulationRequest = {
      weeklyBudgetBrl: parsedBudget,
      goal,
      ...(dailyProteinTargetGrams !== undefined ? { dailyProteinTargetGrams } : {}),
      ...(excludedTags.length > 0 ? { excludedTags } : {}),
      ...(customPricesCount > 0 ? { customPricesBrl } : {}),
    };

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

          <div className="sm:col-span-7">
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
                  Limpar ({excludedTags.length})
                </button>
              )}
            </div>

            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Restrições alimentares">
              {RESTRICTION_TAG_OPTIONS.map(({ tag, label }) => {
                const active = excludedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onToggleTag(tag)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-emerald-700 bg-emerald-700 text-white shadow-xs'
                        : 'border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-stone-100'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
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
