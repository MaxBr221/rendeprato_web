import { Download, Share, Smartphone, X } from 'lucide-react';
import type { PwaInstallMode } from '../lib/usePwaInstall';

interface InstallAppBannerProps {
  mode: Exclude<PwaInstallMode, null>;
  onInstall: () => void;
  onDismiss: () => void;
}

export function InstallAppBanner({
  mode,
  onInstall,
  onDismiss,
}: InstallAppBannerProps) {
  return (
    <section
      aria-label="Instalar aplicativo RendePrato"
      className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-xs sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-2xs">
            <Smartphone className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-stone-900 sm:text-base">
              Instalar RendePrato no celular
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
              Abra em tela cheia direto da sua tela inicial para consultar o Modo Mercado no
              supermercado.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dispensar convite de instalação"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {mode === 'native' ? (
        <div className="mt-3 pl-13">
          <button
            type="button"
            onClick={onInstall}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-800 active:scale-[0.99]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Instalar app
          </button>
        </div>
      ) : (
        <ol className="mt-3 space-y-1.5 rounded-2xl border border-emerald-200/70 bg-white/90 p-3 text-xs text-stone-700 sm:pl-4">
          <li className="flex items-center gap-2">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-extrabold text-emerald-900">
              1
            </span>
            <span className="inline-flex flex-wrap items-center gap-1">
              Toque no ícone <Share className="inline h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <strong>Compartilhar</strong> na barra do navegador.
            </span>
          </li>
          <li className="flex items-center gap-2">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-extrabold text-emerald-900">
              2
            </span>
            <span>
              Escolha <strong>Adicionar à Tela de Início</strong> para concluir.
            </span>
          </li>
        </ol>
      )}
    </section>
  );
}
