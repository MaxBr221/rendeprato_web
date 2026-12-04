import { useEffect, useState } from 'react';
import {
  Download,
  Flame,
  Loader2,
  Sparkles,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { exportVisualCardPng, type VisualCardModel } from '../lib/share-export';

interface VisualCardPreviewProps {
  model: VisualCardModel;
}

interface VisualCardWithDownloadProps {
  model: VisualCardModel;
  fileName?: string;
}

/**
 * Prévia visual (9:16) do resumo econômico e proteico da semana pronta para Stories, Reels ou TikTok.
 */
export function VisualCardPreview({ model }: VisualCardPreviewProps) {
  return (
    <section
      aria-label="Prévia do Card Visual"
      className="mx-auto w-full max-w-[340px] rounded-3xl bg-gradient-to-br from-emerald-950 via-emerald-800 to-slate-900 p-5 text-white shadow-xl ring-1 ring-white/10"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wide text-emerald-50">
          <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
          RendePrato
        </span>
        <span className="rounded-full bg-emerald-400/20 px-2.5 py-1 text-[10px] font-extrabold tracking-wide text-emerald-100 uppercase">
          {model.goalLabel}
        </span>
      </div>

      <p className="mt-3 text-xs font-semibold text-emerald-200">{model.title}</p>
      <h3 className="mt-1 text-lg leading-snug font-extrabold tracking-tight text-white">
        {model.headline}
      </h3>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-white/12 p-3 backdrop-blur-xs">
          <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-emerald-200 uppercase">
            <Wallet className="h-3 w-3" aria-hidden="true" />
            Gasto estimado
          </p>
          <p className="mt-1 text-base font-extrabold">{model.totalSpendLabel}</p>
          <p className="text-[11px] text-emerald-100/90">
            {model.budgetLabel ? `de ${model.budgetLabel}` : `${model.itemsCount} itens`}
          </p>
        </div>

        <div className="rounded-2xl bg-white/12 p-3 backdrop-blur-xs">
          <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-emerald-200 uppercase">
            <TrendingUp className="h-3 w-3" aria-hidden="true" />
            Proteína / dia
          </p>
          <p className="mt-1 text-base font-extrabold">{model.proteinLabel}</p>
          <p className="text-[11px] text-emerald-100/90">
            {model.proteinTargetLabel ?? model.goalLabel}
          </p>
        </div>

        <div className="rounded-2xl bg-white/12 p-3 backdrop-blur-xs">
          <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-emerald-200 uppercase">
            <Flame className="h-3 w-3" aria-hidden="true" />
            Calorias / dia
          </p>
          <p className="mt-1 text-base font-extrabold">{model.caloriesLabel}</p>
          <p className="text-[11px] text-emerald-100/90">Média semanal</p>
        </div>

        <div className="rounded-2xl bg-white/12 p-3 backdrop-blur-xs">
          <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-emerald-200 uppercase">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {model.savingsLabel ? 'Economia' : 'Despensa'}
          </p>
          <p className="mt-1 text-base font-extrabold">
            {model.savingsLabel ?? `${model.pantryCount} itens`}
          </p>
          <p className="text-[11px] text-emerald-100/90">
            {model.savingsLabel ? 'Em Trocas Econômicas' : 'Aproveitados em casa'}
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-2xl bg-white/10 p-3.5 text-xs text-white/95">
        <p className="text-[10px] font-bold tracking-wide text-emerald-200 uppercase">
          Resumo da semana
        </p>
        <p className="mt-1 leading-snug">
          {model.itemsCount} itens na lista
          {model.pantryCount > 0 ? ` • ${model.pantryCount} aproveitados da Despensa` : ''}
          {model.savingsLabel ? ` • Economia ${model.savingsLabel}` : ''}
        </p>
      </div>

      <p className="mt-4 text-[10px] leading-relaxed text-emerald-100/80">
        {model.educationalNotice}
      </p>
    </section>
  );
}

/**
 * Agrupa o Card Visual (9:16) e a ação reutilizável de exportação/download em PNG.
 */
export function VisualCardWithDownload({
  model,
  fileName = 'rendeprato-card-visual.png',
}: VisualCardWithDownloadProps) {
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [pngStatusMessage, setPngStatusMessage] = useState<string | null>(null);
  const [pngErrorMessage, setPngErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setPngStatusMessage(null);
    setPngErrorMessage(null);
  }, [model]);

  async function handleDownloadPng() {
    if (isExportingPng) {
      return;
    }
    setIsExportingPng(true);
    setPngStatusMessage(null);
    setPngErrorMessage(null);
    try {
      const outcome = await exportVisualCardPng(model, fileName);
      setPngStatusMessage(
        outcome.method === 'shared'
          ? 'Card Visual enviado para compartilhamento!'
          : 'Card Visual PNG salvo no aparelho!'
      );
    } catch (error) {
      setPngErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível gerar a imagem PNG agora.'
      );
    } finally {
      setIsExportingPng(false);
    }
  }

  return (
    <div className="space-y-3">
      <VisualCardPreview model={model} />
      <div className="mx-auto w-full max-w-[340px] space-y-2">
        <button
          type="button"
          disabled={isExportingPng}
          onClick={() => void handleDownloadPng()}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
        >
          {isExportingPng ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="h-4 w-4" aria-hidden="true" />
          )}
          {isExportingPng ? 'Gerando imagem 9:16...' : 'Baixar Card Visual (PNG)'}
        </button>

        {pngStatusMessage && (
          <p
            role="status"
            className="text-center text-xs font-semibold text-emerald-800"
          >
            {pngStatusMessage}
          </p>
        )}
        {pngErrorMessage && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
          >
            {pngErrorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
