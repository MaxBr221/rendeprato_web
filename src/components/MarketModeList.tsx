import { useMemo, useState } from 'react';
import {
  Apple,
  Beef,
  Check,
  Eraser,
  Milk,
  Package,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShoppingBasket,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  formatBrl,
  formatCalories,
  formatDecimal1,
  formatMarketSection,
  formatPriceForInput,
  getMarketSectionOrder,
  parseBrlInput,
} from '../lib/format';
import type { ShoppingBasketItemResponse } from '../types/api';

interface MarketModeListProps {
  items: ShoppingBasketItemResponse[];
  checkedFoodIds: number[];
  onToggleChecked: (foodId: number) => void;
  onClearChecked: () => void;
  customPricesBrl: Record<number, number>;
  lastSimulatedCustomPrices: Record<number, number>;
  onSetCustomPrice: (foodId: number, price: number) => void;
  onRemoveCustomPrice: (foodId: number) => void;
  onRecalculate: () => void;
  isRecalculating: boolean;
}

function arePriceMapsEqual(a: Record<number, number>, b: Record<number, number>): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  return keysA.every((key) => a[Number(key)] === b[Number(key)]);
}

function SectionIcon({ section }: { section: string }) {
  const normalized = formatMarketSection(section);
  switch (normalized) {
    case 'Açougue e Ovos':
      return <Beef className="h-4 w-4 text-rose-700" aria-hidden="true" />;
    case 'Hortifruti':
      return <Apple className="h-4 w-4 text-emerald-700" aria-hidden="true" />;
    case 'Laticínios':
      return <Milk className="h-4 w-4 text-sky-700" aria-hidden="true" />;
    default:
      return <Package className="h-4 w-4 text-amber-700" aria-hidden="true" />;
  }
}

export function MarketModeList({
  items,
  checkedFoodIds,
  onToggleChecked,
  onClearChecked,
  customPricesBrl,
  lastSimulatedCustomPrices,
  onSetCustomPrice,
  onRemoveCustomPrice,
  onRecalculate,
  isRecalculating,
}: MarketModeListProps) {
  const [editingFoodId, setEditingFoodId] = useState<number | null>(null);
  const [priceDraft, setPriceDraft] = useState('');
  const [priceDraftError, setPriceDraftError] = useState<string | null>(null);
  const [hideChecked, setHideChecked] = useState(false);

  const checkedSet = useMemo(() => new Set(checkedFoodIds), [checkedFoodIds]);

  const groupedSections = useMemo(() => {
    const groups = new Map<string, ShoppingBasketItemResponse[]>();

    for (const item of items) {
      const displaySection = formatMarketSection(item.marketSection);
      const list = groups.get(displaySection) ?? [];
      list.push(item);
      groups.set(displaySection, list);
    }

    return Array.from(groups.entries())
      .map(([sectionLabel, sectionItems]) => ({
        sectionLabel,
        order: getMarketSectionOrder(sectionLabel),
        items: sectionItems,
        subtotalBrl: sectionItems.reduce((sum, item) => sum + item.totalPriceBrl, 0),
      }))
      .sort((a, b) => a.order - b.order || a.sectionLabel.localeCompare(b.sectionLabel));
  }, [items]);

  const checkedInBasketCount = items.filter((item) => checkedSet.has(item.foodId)).length;
  const progressPct =
    items.length > 0 ? Math.round((checkedInBasketCount / items.length) * 100) : 0;

  const hasPendingPriceChanges = !arePriceMapsEqual(
    customPricesBrl,
    lastSimulatedCustomPrices
  );
  const customPricesCount = Object.keys(customPricesBrl).length;

  function openPriceEditor(item: ShoppingBasketItemResponse) {
    const initialPrice = customPricesBrl[item.foodId] ?? item.unitPriceBrl;
    setEditingFoodId(item.foodId);
    setPriceDraft(formatPriceForInput(initialPrice));
    setPriceDraftError(null);
  }

  function savePriceEditor(foodId: number) {
    const parsed = parseBrlInput(priceDraft);
    if (parsed === null) {
      setPriceDraftError('Informe um preço maior que zero (ex.: 18,90).');
      return;
    }
    onSetCustomPrice(foodId, parsed);
    setEditingFoodId(null);
    setPriceDraftError(null);
  }

  return (
    <section aria-label="Modo Mercado - Lista de compras por setor" className="space-y-4">
      {/* Cabeçalho Modo Mercado */}
      <div className="rounded-3xl border border-stone-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-lg font-bold tracking-tight text-stone-900 sm:text-xl">
                Modo Mercado
              </h2>
            </div>
            <p className="mt-1 text-xs text-stone-600 sm:text-sm">
              Marque os itens no carrinho e ajuste preços de prateleira para recalcular na hora.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {checkedInBasketCount > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setHideChecked((prev) => !prev)}
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
                >
                  {hideChecked ? 'Mostrar marcados' : 'Ocultar marcados'}
                </button>
                <button
                  type="button"
                  onClick={onClearChecked}
                  className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  Limpar carrinho
                </button>
              </>
            )}
          </div>
        </div>

        {/* Barra de progresso do carrinho */}
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-stone-700">
            <span>
              No carrinho: {checkedInBasketCount} de {items.length} itens
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Ação de recálculo com preços de prateleira */}
        {(hasPendingPriceChanges || customPricesCount > 0) && (
          <div
            className={`mt-4 flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
              hasPendingPriceChanges
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
            }`}
          >
            <div className="text-xs leading-relaxed">
              {hasPendingPriceChanges ? (
                <>
                  <strong className="font-bold">Preços de prateleira alterados:</strong> toque
                  para recalcular a cesta otimizada com seus novos valores.
                </>
              ) : (
                <>
                  Cesta já calculada com <strong>{customPricesCount}</strong>{' '}
                  {customPricesCount === 1 ? 'preço personalizado' : 'preços personalizados'}.
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onRecalculate}
              disabled={isRecalculating}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-stone-800 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRecalculating ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {isRecalculating
                ? 'Recalculando...'
                : 'Recalcular cesta com novos preços'}
            </button>
          </div>
        )}
      </div>

      {/* Grupos por setor do mercado */}
      <div className="space-y-4">
        {groupedSections.map((group) => {
          const visibleItems = hideChecked
            ? group.items.filter((item) => !checkedSet.has(item.foodId))
            : group.items;

          if (visibleItems.length === 0) {
            return null;
          }

          return (
            <div
              key={group.sectionLabel}
              className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-100 bg-stone-50/80 px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2">
                  <SectionIcon section={group.sectionLabel} />
                  <h3 className="text-sm font-bold text-stone-900 sm:text-base">
                    {group.sectionLabel}
                  </h3>
                  <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                    {group.items.length}
                  </span>
                </div>
                <span className="text-xs font-semibold text-stone-600">
                  Subtotal: {formatBrl(group.subtotalBrl)}
                </span>
              </div>

              <ul className="divide-y divide-stone-100">
                {visibleItems.map((item) => {
                  const isChecked = checkedSet.has(item.foodId);
                  const customPrice = customPricesBrl[item.foodId];
                  const isCustomPriceSet = customPrice !== undefined;
                  const isEditing = editingFoodId === item.foodId;

                  return (
                    <li
                      key={item.foodId}
                      className={`p-4 transition sm:px-5 ${
                        isChecked ? 'bg-emerald-50/40' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isChecked}
                          aria-label={`Marcar ${item.name} no carrinho`}
                          onClick={() => onToggleChecked(item.foodId)}
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition ${
                            isChecked
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-stone-300 bg-white text-transparent hover:border-emerald-600'
                          }`}
                        >
                          <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p
                                className={`text-sm font-bold sm:text-base ${
                                  isChecked
                                    ? 'text-stone-500 line-through'
                                    : 'text-stone-900'
                                }`}
                              >
                                {item.name}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-600">
                                <span className="rounded-md bg-stone-100 px-2 py-0.5 font-semibold text-stone-800">
                                  {item.quantity}x {item.unitLabel}
                                </span>
                                <span className="text-stone-400">•</span>
                                <span>{CATEGORY_LABELS[item.category]}</span>
                                <span className="text-stone-400">•</span>
                                <span>{formatDecimal1(item.totalProteinGrams)}g prot</span>
                                <span className="text-stone-400">•</span>
                                <span>{formatCalories(item.totalCalories)}</span>
                              </div>
                            </div>

                            <div className="text-right">
                              <p className="text-sm font-extrabold text-stone-900 sm:text-base">
                                {formatBrl(item.totalPriceBrl)}
                              </p>
                              <p className="text-[11px] text-stone-500">
                                {formatBrl(item.unitPriceBrl)} / un.
                              </p>
                            </div>
                          </div>

                          {/* Preço personalizado / Editor inline */}
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            {!isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openPriceEditor(item)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-700 transition hover:border-stone-300 hover:bg-stone-100"
                                >
                                  <Pencil className="h-3 w-3" aria-hidden="true" />
                                  Ajustar preço na prateleira
                                </button>

                                {isCustomPriceSet && (
                                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-950">
                                    Preço informado: {formatBrl(customPrice)}
                                    <button
                                      type="button"
                                      onClick={() => onRemoveCustomPrice(item.foodId)}
                                      aria-label={`Restaurar preço padrão de ${item.name}`}
                                      className="rounded p-0.5 text-amber-800 hover:bg-amber-200"
                                    >
                                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                  </span>
                                )}
                              </>
                            ) : (
                              <div className="w-full rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <label
                                    htmlFor={`shelf-price-${item.foodId}`}
                                    className="text-xs font-semibold text-stone-700"
                                  >
                                    Preço da unidade ({item.unitLabel}):
                                  </label>
                                  <div className="relative w-28">
                                    <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-bold text-stone-500">
                                      R$
                                    </span>
                                    <input
                                      id={`shelf-price-${item.foodId}`}
                                      type="text"
                                      inputMode="decimal"
                                      value={priceDraft}
                                      onChange={(e) => {
                                        setPriceDraft(e.target.value);
                                        if (priceDraftError) setPriceDraftError(null);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          savePriceEditor(item.foodId);
                                        }
                                      }}
                                      className="w-full rounded-lg border border-stone-300 bg-white py-1.5 pr-2 pl-8 text-xs font-bold text-stone-900 outline-none focus:border-emerald-600"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => savePriceEditor(item.foodId)}
                                    className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                                  >
                                    Aplicar preço
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingFoodId(null);
                                      setPriceDraftError(null);
                                    }}
                                    aria-label="Cancelar edição de preço"
                                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100"
                                  >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                    Cancelar
                                  </button>
                                </div>
                                {priceDraftError && (
                                  <p className="mt-1.5 text-xs font-medium text-rose-700">
                                    {priceDraftError}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
