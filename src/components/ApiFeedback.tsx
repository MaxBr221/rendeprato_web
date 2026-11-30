import { AlertTriangle, RefreshCw, ServerOff, Terminal } from 'lucide-react';
import { getApiBaseUrl, type ApiError } from '../lib/api-client';

interface ApiErrorAlertProps {
  error: ApiError;
  onRetry?: () => void;
  contextLabel?: string;
}

export function ApiErrorAlert({ error, onRetry, contextLabel }: ApiErrorAlertProps) {
  if (error.kind === 'network') {
    return (
      <section
        role="alert"
        className="rounded-2xl border border-amber-200 bg-amber-50/90 p-5 text-stone-800 shadow-xs"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <ServerOff className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-2.5">
            <div>
              <h3 className="text-base font-semibold text-stone-900">
                API do RendePrato offline ou inacessível
              </h3>
              <p className="mt-1 text-sm text-stone-700">
                Não foi possível conectar em{' '}
                <code className="rounded bg-amber-100/80 px-1.5 py-0.5 font-mono text-xs text-amber-950">
                  {getApiBaseUrl()}
                </code>
                {contextLabel ? ` ao ${contextLabel}.` : '.'}
              </p>
            </div>

            <div className="rounded-xl border border-amber-200/80 bg-white/80 p-3 text-xs text-stone-700">
              <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-stone-900">
                <Terminal className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                Para subir o backend local (`rendeprato-api`):
              </p>
              <ol className="list-inside list-decimal space-y-1 font-mono text-[11px] text-stone-700">
                <li>docker compose up -d</li>
                <li>mvn spring-boot:run</li>
              </ol>
            </div>

            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 active:scale-[0.99]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Tentar conectar novamente
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  const title =
    error.problem?.title ??
    (error.kind === 'validation'
      ? 'Erro de validação'
      : error.kind === 'business'
        ? 'Não foi possível montar a cesta'
        : 'Erro na comunicação com a API');

  const detail = error.detail ?? error.message;

  return (
    <section
      role="alert"
      className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-950 shadow-xs sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-rose-950 sm:text-base">{title}</h3>
            {error.status !== undefined && (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 font-mono text-[11px] font-medium text-rose-800">
                HTTP {error.status}
              </span>
            )}
          </div>

          <p className="text-sm leading-relaxed text-rose-900">{detail}</p>

          {error.errors.length > 0 && (
            <ul className="list-inside list-disc space-y-1 rounded-xl border border-rose-200/80 bg-white/70 p-3 text-xs text-rose-900">
              {error.errors.map((errItem) => (
                <li key={errItem}>{errItem}</li>
              ))}
            </ul>
          )}

          {error.kind === 'business' && (
            <p className="text-xs text-rose-800">
              Dica: tente aumentar um pouco o orçamento semanal ou remover alguma restrição alimentar.
            </p>
          )}

          {onRetry && (error.status === undefined || error.status >= 500) && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-rose-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-800 active:scale-[0.99]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Tentar conectar novamente
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export function LoadingCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2" aria-busy="true" aria-label="Carregando dados">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="h-4 w-2/3 rounded bg-stone-200" />
            <div className="h-5 w-16 rounded-full bg-stone-200" />
          </div>
          <div className="mt-3 h-3 w-1/2 rounded bg-stone-100" />
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="h-8 rounded-lg bg-stone-100" />
            <div className="h-8 rounded-lg bg-stone-100" />
            <div className="h-8 rounded-lg bg-stone-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
