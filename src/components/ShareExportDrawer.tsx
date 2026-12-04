import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  FileDown,
  Link2,
  Loader2,
  Share2,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ApiError, isApiError, rendePratoApi } from '../lib/api-client';
import { fromWeeklyPlanDetail } from '../lib/plans';
import {
  buildPublicShareUrl,
  buildVisualCardModel,
  buildWhatsAppDirectUrl,
  formatLocalWhatsAppBasketText,
  triggerBlobDownload,
  type VisualCardBasketInput,
} from '../lib/share-export';
import type { WeeklyPlanDetailResponse } from '../types/api';
import { ApiErrorAlert, LoadingCardsSkeleton } from './ApiFeedback';
import { VisualCardWithDownload } from './VisualCardPreview';

type CopyTarget = 'local-whatsapp' | 'official-whatsapp' | 'share-link';

export type ShareExportTarget =
  | {
      kind: 'active-basket';
      basket: VisualCardBasketInput;
      savedPlanId: number | null;
      title?: string;
      accumulatedSavingsBrl: number;
    }
  | {
      kind: 'history-plan';
      planId: number;
    };

interface ShareExportDrawerProps {
  isOpen: boolean;
  isAuthenticated: boolean;
  target: ShareExportTarget | null;
  shareTokensByPlanId?: Record<number, string>;
  isSavingPlan?: boolean;
  savePlanError?: ApiError | null;
  onSavePlanToUnlock?: () => Promise<boolean> | void;
  onRequestAuth?: () => void;
  onShareTokenCreated?: (planId: number, shareToken: string) => void;
  onShareTokenRevoked?: (planId: number) => void;
  onClose: () => void;
}

function toShareActionError(error: unknown, fallbackMessage: string): ApiError {
  return isApiError(error)
    ? error
    : new ApiError({
        message: fallbackMessage,
        kind: 'network',
      });
}

/**
 * Drawer dedicado para visualizar e baixar o Card Visual (9:16), copiar a lista
 * formatada para WhatsApp e operar links públicos e download de PDF do BACK-011.
 */
export function ShareExportDrawer({
  isOpen,
  isAuthenticated,
  target,
  shareTokensByPlanId = {},
  isSavingPlan = false,
  savePlanError = null,
  onSavePlanToUnlock,
  onRequestAuth,
  onShareTokenCreated,
  onShareTokenRevoked,
  onClose,
}: ShareExportDrawerProps) {
  const [historyPlanDetail, setHistoryPlanDetail] =
    useState<WeeklyPlanDetailResponse | null>(null);
  const [isLoadingHistoryPlan, setIsLoadingHistoryPlan] = useState(false);
  const [historyPlanError, setHistoryPlanError] = useState<ApiError | null>(null);
  const [saveAttemptedInDrawer, setSaveAttemptedInDrawer] = useState(false);

  const [copiedTarget, setCopiedTarget] = useState<CopyTarget | null>(null);
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);

  const [isGeneratingLink, setIsGeneratingLink] = useState(false);
  const [isRevokingLink, setIsRevokingLink] = useState(false);
  const [confirmingRevoke, setConfirmingRevoke] = useState(false);

  const [isExportingWhatsApp, setIsExportingWhatsApp] = useState(false);
  const [officialWhatsAppText, setOfficialWhatsAppText] = useState<string | null>(null);

  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfStatusMessage, setPdfStatusMessage] = useState<string | null>(null);

  const [backendActionError, setBackendActionError] = useState<{
    error: ApiError;
    contextLabel: string;
    retry: () => void;
  } | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const historyRequestSeqRef = useRef(0);
  const sessionEpochRef = useRef(0);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const historyPlanId = target?.kind === 'history-plan' ? target.planId : null;
  const targetSavedPlanId =
    target?.kind === 'history-plan'
      ? target.planId
      : target?.savedPlanId ?? null;

  const loadHistoryPlanDetail = useCallback(async (planId: number) => {
    const requestSeq = historyRequestSeqRef.current + 1;
    historyRequestSeqRef.current = requestSeq;
    setIsLoadingHistoryPlan(true);
    setHistoryPlanError(null);
    try {
      const detail = await rendePratoApi.getPlan(planId);
      if (historyRequestSeqRef.current !== requestSeq) {
        return;
      }
      setHistoryPlanDetail(detail);
    } catch (error) {
      if (historyRequestSeqRef.current !== requestSeq) {
        return;
      }
      setHistoryPlanDetail(null);
      setHistoryPlanError(
        toShareActionError(error, 'Não foi possível carregar os detalhes dessa semana.')
      );
    } finally {
      if (historyRequestSeqRef.current === requestSeq) {
        setIsLoadingHistoryPlan(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isOpen || historyPlanId === null) {
      historyRequestSeqRef.current += 1;
      setHistoryPlanDetail(null);
      setHistoryPlanError(null);
      setIsLoadingHistoryPlan(false);
      return;
    }
    void loadHistoryPlanDetail(historyPlanId);
  }, [historyPlanId, isOpen, loadHistoryPlanDetail]);

  const effectiveBasket = useMemo<VisualCardBasketInput | null>(() => {
    if (!target) {
      return null;
    }
    if (target.kind === 'history-plan') {
      return historyPlanDetail ? fromWeeklyPlanDetail(historyPlanDetail).result : null;
    }
    return target.basket;
  }, [historyPlanDetail, target]);

  const effectiveTitle =
    target?.kind === 'history-plan' ? historyPlanDetail?.title : target?.title;
  const effectiveSavingsBrl =
    target?.kind === 'active-basket' ? target.accumulatedSavingsBrl : 0;
  const activeShareToken =
    targetSavedPlanId !== null ? shareTokensByPlanId[targetSavedPlanId] ?? null : null;
  const activeShareUrl = activeShareToken ? buildPublicShareUrl(activeShareToken) : null;

  useEffect(() => {
    sessionEpochRef.current += 1;
    if (!isOpen) {
      setSaveAttemptedInDrawer(false);
      return;
    }
    setCopiedTarget(null);
    setManualCopyText(null);
    setConfirmingRevoke(false);
    setOfficialWhatsAppText(null);
    setPdfStatusMessage(null);
    setBackendActionError(null);
    setIsGeneratingLink(false);
    setIsRevokingLink(false);
    setIsExportingWhatsApp(false);
    setIsDownloadingPdf(false);
  }, [isOpen, targetSavedPlanId, historyPlanId, isAuthenticated]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [isOpen]);

  const cardModel = useMemo(() => {
    if (!effectiveBasket) {
      return null;
    }
    return buildVisualCardModel(effectiveBasket, {
      title: effectiveTitle,
      accumulatedSavingsBrl: effectiveSavingsBrl,
    });
  }, [effectiveBasket, effectiveSavingsBrl, effectiveTitle]);

  if (!isOpen || !target || (historyPlanId === null && !effectiveBasket)) {
    return null;
  }

  async function copyWithFallback(copyTarget: CopyTarget, text: string) {
    const capturedEpoch = sessionEpochRef.current;
    setCopiedTarget(null);
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Área de transferência indisponível.');
      }
      await navigator.clipboard.writeText(text);
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      setManualCopyText(null);
      setCopiedTarget(copyTarget);
    } catch {
      if (sessionEpochRef.current === capturedEpoch) {
        setManualCopyText(text);
      }
    }
  }

  async function handleSaveToUnlock() {
    if (!onSavePlanToUnlock || isSavingPlan) {
      return;
    }
    setSaveAttemptedInDrawer(true);
    await onSavePlanToUnlock();
  }

  async function handleGenerateShareLink() {
    if (targetSavedPlanId === null || isGeneratingLink) {
      return;
    }
    const planIdForCall = targetSavedPlanId;
    const capturedEpoch = sessionEpochRef.current;
    setIsGeneratingLink(true);
    setBackendActionError(null);
    try {
      const response = await rendePratoApi.createPlanShare(planIdForCall);
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      onShareTokenCreated?.(planIdForCall, response.shareToken);
      setConfirmingRevoke(false);
    } catch (error) {
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      setBackendActionError({
        error: toShareActionError(error, 'Não foi possível gerar o link público agora.'),
        contextLabel: 'gerar o link público compartilhável',
        retry: () => void handleGenerateShareLink(),
      });
    } finally {
      if (sessionEpochRef.current === capturedEpoch) {
        setIsGeneratingLink(false);
      }
    }
  }

  async function handleRevokeShareLink() {
    if (targetSavedPlanId === null || isRevokingLink) {
      return;
    }
    const planIdForCall = targetSavedPlanId;
    const capturedEpoch = sessionEpochRef.current;
    setIsRevokingLink(true);
    setBackendActionError(null);
    try {
      await rendePratoApi.revokePlanShare(planIdForCall);
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      onShareTokenRevoked?.(planIdForCall);
      setConfirmingRevoke(false);
    } catch (error) {
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      setBackendActionError({
        error: toShareActionError(error, 'Não foi possível revogar o link público agora.'),
        contextLabel: 'revogar o link público compartilhável',
        retry: () => void handleRevokeShareLink(),
      });
    } finally {
      if (sessionEpochRef.current === capturedEpoch) {
        setIsRevokingLink(false);
      }
    }
  }

  async function handleNativeShareUrl() {
    if (!activeShareUrl || typeof navigator === 'undefined' || !navigator.share) {
      return;
    }
    try {
      await navigator.share({
        title: effectiveTitle ?? 'Resumo Compartilhado — RendePrato',
        text: cardModel?.headline,
        url: activeShareUrl,
      });
    } catch {
      // Cancelamento do navegador não é erro bloqueante
    }
  }

  async function handleExportOfficialWhatsApp() {
    if (targetSavedPlanId === null || isExportingWhatsApp) {
      return;
    }
    const planIdForCall = targetSavedPlanId;
    const capturedEpoch = sessionEpochRef.current;
    setIsExportingWhatsApp(true);
    setBackendActionError(null);
    try {
      const result = await rendePratoApi.exportPlanWhatsApp(planIdForCall);
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      setOfficialWhatsAppText(result.text);
      await copyWithFallback('official-whatsapp', result.text);
    } catch (error) {
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      setBackendActionError({
        error: toShareActionError(
          error,
          'Não foi possível exportar a lista completa para WhatsApp.'
        ),
        contextLabel: 'exportar o texto oficial do WhatsApp',
        retry: () => void handleExportOfficialWhatsApp(),
      });
    } finally {
      if (sessionEpochRef.current === capturedEpoch) {
        setIsExportingWhatsApp(false);
      }
    }
  }

  async function handleDownloadPdf() {
    if (targetSavedPlanId === null || isDownloadingPdf) {
      return;
    }
    const planIdForCall = targetSavedPlanId;
    const capturedEpoch = sessionEpochRef.current;
    setIsDownloadingPdf(true);
    setPdfStatusMessage(null);
    setBackendActionError(null);
    try {
      const pdfBlob = await rendePratoApi.exportPlanPdf(planIdForCall);
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      triggerBlobDownload(pdfBlob, `rendeprato-plano-${planIdForCall}.pdf`);
      setPdfStatusMessage('PDF da semana salvo no aparelho!');
    } catch (error) {
      if (sessionEpochRef.current !== capturedEpoch) {
        return;
      }
      setBackendActionError({
        error: toShareActionError(error, 'Não foi possível baixar o PDF do Plano Semanal.'),
        contextLabel: 'baixar o PDF do Plano Semanal',
        retry: () => void handleDownloadPdf(),
      });
    } finally {
      if (sessionEpochRef.current === capturedEpoch) {
        setIsDownloadingPdf(false);
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-stone-900/40">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-export-drawer-title"
        className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-4 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <Share2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2
                id="share-export-drawer-title"
                className="text-base font-bold text-stone-900 sm:text-lg"
              >
                Compartilhar &amp; Exportar
              </h2>
            </div>
            <p className="mt-1 text-xs text-stone-600">
              Baixe seu Card Visual para Stories/Reels/TikTok, gere um link público sem dados
              pessoais ou exporte lista completa em WhatsApp e PDF.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar compartilhar e exportar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 text-stone-600 transition hover:bg-stone-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
          {historyPlanId !== null && isLoadingHistoryPlan && <LoadingCardsSkeleton count={2} />}

          {historyPlanId !== null && historyPlanError && (
            <ApiErrorAlert
              error={historyPlanError}
              onRetry={() => void loadHistoryPlanDetail(historyPlanId)}
              contextLabel="carregar os detalhes desse Plano Semanal"
            />
          )}

          {cardModel && effectiveBasket && (
            <>
              <VisualCardWithDownload model={cardModel} />

              <section className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50 p-4">
                <div>
                  <h3 className="text-sm font-bold text-stone-900">
                    Resumo rápido para WhatsApp
                  </h3>
                  <p className="mt-0.5 text-xs text-stone-600">
                    Lista agrupada por Setor do Mercado pronta para enviar a quem vai fazer a
                    compra.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void copyWithFallback(
                      'local-whatsapp',
                      formatLocalWhatsAppBasketText(effectiveBasket, {
                        title: effectiveTitle,
                      })
                    )
                  }
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-50"
                >
                  {copiedTarget === 'local-whatsapp' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copiar resumo para WhatsApp
                    </>
                  )}
                </button>
              </section>

              <section className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div>
                  <h3 className="text-sm font-bold text-emerald-950">
                    Link público, WhatsApp completo e PDF
                  </h3>
                  <p className="mt-0.5 text-xs text-emerald-900/90">
                    Compartilhe o Resumo Compartilhado público (sem dados pessoais) ou exporte a
                    lista oficial com Cardápio Semanal e roteiro culinário em PDF.
                  </p>
                </div>

                {!isAuthenticated && (
                  <div className="rounded-xl border border-emerald-200 bg-white p-3 text-xs text-stone-700">
                    <p>
                      Entre ou crie sua conta gratuita para salvar a semana, gerar o link público
                      e baixar o PDF oficial sem perder sua cesta atual.
                    </p>
                    {onRequestAuth && (
                      <button
                        type="button"
                        onClick={onRequestAuth}
                        className="mt-2.5 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                      >
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Entrar para gerar link público e PDF
                      </button>
                    )}
                  </div>
                )}

                {isAuthenticated && targetSavedPlanId === null && (
                  <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-white p-3 text-xs text-stone-700">
                    <p>
                      Salve esta Cesta Semanal na sua conta para liberar link público
                      compartilhável, exportação completa do WhatsApp e PDF.
                    </p>
                    {onSavePlanToUnlock && (
                      <button
                        type="button"
                        disabled={isSavingPlan}
                        onClick={() => void handleSaveToUnlock()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {isSavingPlan ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {isSavingPlan ? 'Salvando semana...' : 'Salvar semana e liberar link/PDF'}
                      </button>
                    )}
                    {saveAttemptedInDrawer && savePlanError && (
                      <ApiErrorAlert
                        error={savePlanError}
                        onRetry={() => void handleSaveToUnlock()}
                        contextLabel="salvar sua semana antes de compartilhar"
                      />
                    )}
                  </div>
                )}

                {isAuthenticated && targetSavedPlanId !== null && (
                  <div className="space-y-3">
                    <div className="space-y-2 rounded-xl border border-emerald-200 bg-white p-3">
                      {!activeShareUrl ? (
                        <button
                          type="button"
                          disabled={isGeneratingLink}
                          onClick={() => void handleGenerateShareLink()}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-stone-800 disabled:opacity-60"
                        >
                          {isGeneratingLink ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {isGeneratingLink ? 'Gerando link...' : 'Gerar link público'}
                        </button>
                      ) : (
                        <div className="space-y-2.5">
                          <label
                            htmlFor="public-share-url"
                            className="block text-xs font-semibold text-stone-800"
                          >
                            Link público do resumo
                          </label>
                          <input
                            id="public-share-url"
                            type="text"
                            readOnly
                            value={activeShareUrl}
                            onFocus={(event) => event.currentTarget.select()}
                            className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-mono text-stone-800"
                          />
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => void copyWithFallback('share-link', activeShareUrl)}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-950 transition hover:bg-emerald-100"
                            >
                              {copiedTarget === 'share-link' ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                                  Copiado!
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  Copiar link
                                </>
                              )}
                            </button>

                            {typeof navigator !== 'undefined' &&
                              typeof navigator.share === 'function' && (
                                <button
                                  type="button"
                                  onClick={() => void handleNativeShareUrl()}
                                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-50"
                                >
                                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Compartilhar link
                                </button>
                              )}

                            <button
                              type="button"
                              disabled={isRevokingLink}
                              onClick={() => setConfirmingRevoke(true)}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Revogar link público
                            </button>
                          </div>

                          {confirmingRevoke && (
                            <div
                              role="status"
                              className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-950"
                            >
                              <p className="font-semibold">
                                Revogar o link público impede que novas pessoas abram este resumo.
                              </p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={isRevokingLink}
                                  onClick={() => void handleRevokeShareLink()}
                                  className="inline-flex min-h-9 items-center rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-60"
                                >
                                  {isRevokingLink ? 'Revogando...' : 'Confirmar revogação'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmingRevoke(false)}
                                  className="inline-flex min-h-9 items-center rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isExportingWhatsApp}
                        onClick={() => void handleExportOfficialWhatsApp()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-50 disabled:opacity-60"
                      >
                        {isExportingWhatsApp ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : copiedTarget === 'official-whatsapp' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {copiedTarget === 'official-whatsapp'
                          ? 'Copiado!'
                          : 'Copiar WhatsApp completo'}
                      </button>

                      {officialWhatsAppText && (
                        <a
                          href={buildWhatsAppDirectUrl(officialWhatsAppText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          Abrir no WhatsApp
                        </a>
                      )}

                      <button
                        type="button"
                        disabled={isDownloadingPdf}
                        onClick={() => void handleDownloadPdf()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-stone-800 disabled:opacity-60"
                      >
                        {isDownloadingPdf ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {isDownloadingPdf ? 'Baixando PDF...' : 'Baixar PDF da semana'}
                      </button>
                    </div>

                    {pdfStatusMessage && (
                      <p role="status" className="text-xs font-semibold text-emerald-800">
                        {pdfStatusMessage}
                      </p>
                    )}

                    {backendActionError && (
                      <ApiErrorAlert
                        error={backendActionError.error}
                        onRetry={backendActionError.retry}
                        contextLabel={backendActionError.contextLabel}
                      />
                    )}
                  </div>
                )}
              </section>

              {manualCopyText && (
                <div className="space-y-1.5 rounded-2xl border border-amber-300 bg-amber-50 p-3">
                  <label
                    htmlFor="manual-whatsapp-copy"
                    className="block text-xs font-semibold text-amber-900"
                  >
                    Cópia automática bloqueada neste aparelho. Copie manualmente abaixo:
                  </label>
                  <textarea
                    id="manual-whatsapp-copy"
                    aria-label="Texto formatado para copiar manualmente"
                    readOnly
                    rows={6}
                    value={manualCopyText}
                    onFocus={(event) => event.currentTarget.select()}
                    className="w-full rounded-xl border border-amber-300 bg-white p-2.5 text-xs text-stone-800"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
