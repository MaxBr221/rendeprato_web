import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Loader2,
  ScanLine,
  UserCheck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ApiError, isApiError, rendePratoApi } from '../lib/api-client';
import { useFoodsQuery } from '../lib/api-hooks';
import { validateFlyerImageFile, type FoodPriceMap } from '../lib/flyer';
import type { FlyerExtractionResponse } from '../types/api';
import { ApiErrorAlert } from './ApiFeedback';
import { FlyerReviewTable } from './FlyerReviewTable';

interface FlyerScannerDrawerProps {
  isOpen: boolean;
  isAuthenticated: boolean;
  isSimulating?: boolean;
  simulationError?: ApiError | null;
  formWarning?: string | null;
  onRequestAuth: () => void;
  onConfirmPromotions?: (payload: {
    offers: FoodPriceMap;
    saveToNeighborhoodPrices: boolean;
  }) => void;
  onClose: () => void;
}

interface FlyerPhotoPickerButtonProps {
  label: string;
  captureEnvironment?: boolean;
  disabled: boolean;
  icon: LucideIcon;
  variant: 'primary' | 'secondary';
  onSelectFile: (file: File | undefined) => void;
}

function FlyerPhotoPickerButton({
  label,
  captureEnvironment = false,
  disabled,
  icon: Icon,
  variant,
  onSelectFile,
}: FlyerPhotoPickerButtonProps) {
  const variantClasses =
    variant === 'primary'
      ? 'bg-emerald-700 text-white hover:bg-emerald-800'
      : 'border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-50';

  return (
    <label
      className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold transition ${variantClasses}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {label}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        {...(captureEnvironment ? { capture: 'environment' as const } : {})}
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          onSelectFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </label>
  );
}

function toFlyerError(error: unknown): ApiError {
  return isApiError(error)
    ? error
    : new ApiError({
        message: 'Não foi possível ler o encarte agora.',
        kind: 'network',
      });
}

/**
 * Drawer do Leitor de Encarte (BACK-009): captura/escolha da foto, pré-validação
 * no aparelho, upload multipart e tabela editável de Ofertas de Encarte.
 */
export function FlyerScannerDrawer({
  isOpen,
  isAuthenticated,
  isSimulating = false,
  simulationError = null,
  formWarning = null,
  onRequestAuth,
  onConfirmPromotions,
  onClose,
}: FlyerScannerDrawerProps) {
  const [fileError, setFileError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<ApiError | null>(null);
  const [extraction, setExtraction] = useState<FlyerExtractionResponse | null>(null);
  const [extractionSeq, setExtractionSeq] = useState(0);
  const lastFileRef = useRef<File | null>(null);
  const requestSeqRef = useRef(0);
  const onCloseRef = useRef(onClose);

  const foodsQuery = useFoodsQuery(undefined, undefined, isOpen && isAuthenticated);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (isAuthenticated) {
      return;
    }
    requestSeqRef.current += 1;
    lastFileRef.current = null;
    setFileError(null);
    setPreviewUrl(null);
    setIsExtracting(false);
    setExtractError(null);
    setExtraction(null);
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  // Revoga a URL de preview anterior ao trocar de imagem ou desmontar.
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!isOpen) {
    return null;
  }

  async function extract(file: File) {
    requestSeqRef.current += 1;
    const seq = requestSeqRef.current;
    setIsExtracting(true);
    setExtractError(null);
    setExtraction(null);
    try {
      const result = await rendePratoApi.extractFlyerOffers(file);
      if (requestSeqRef.current === seq) {
        setExtraction(result);
        setExtractionSeq((prev) => prev + 1);
      }
    } catch (error) {
      if (requestSeqRef.current === seq) {
        setExtractError(toFlyerError(error));
      }
    } finally {
      if (requestSeqRef.current === seq) {
        setIsExtracting(false);
      }
    }
  }

  function handleFileSelected(file: File | undefined) {
    if (!file) {
      return;
    }
    const validation = validateFlyerImageFile(file);
    if (!validation.ok) {
      setFileError(validation.error);
      return;
    }
    setFileError(null);
    lastFileRef.current = validation.normalizedFile;
    setPreviewUrl(
      typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(validation.normalizedFile)
        : null
    );
    void extract(validation.normalizedFile);
  }

  const isEmptyExtraction = extraction !== null && extraction.items.length === 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-stone-900/40">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="flyer-scanner-title"
        className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-200 px-4 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <ScanLine className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2
                id="flyer-scanner-title"
                className="text-base font-bold text-stone-900 sm:text-lg"
              >
                Leitor de Encarte
              </h2>
            </div>
            <p className="mt-1 text-xs text-stone-600">
              Fotografe o folheto do mercado e simule sua semana aproveitando as Ofertas de
              Encarte.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar leitor de encarte"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 text-stone-600 transition hover:bg-stone-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {!isAuthenticated ? (
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
              <p className="text-sm font-bold">Leia promoções direto do folheto</p>
              <p className="mt-1">
                A leitura do encarte usa inteligência artificial no servidor e está disponível
                para contas gratuitas. Entre para enviar a foto sem perder sua simulação atual.
              </p>
              <button
                type="button"
                onClick={onRequestAuth}
                className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
              >
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Entrar ou criar conta para ler encarte
              </button>
            </section>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <FlyerPhotoPickerButton
                  label="Tirar foto do encarte"
                  captureEnvironment
                  disabled={isExtracting}
                  icon={Camera}
                  variant="primary"
                  onSelectFile={handleFileSelected}
                />
                <FlyerPhotoPickerButton
                  label="Escolher imagem da galeria"
                  disabled={isExtracting}
                  icon={ImagePlus}
                  variant="secondary"
                  onSelectFile={handleFileSelected}
                />
              </div>
              <p className="text-[11px] text-stone-500">
                Formatos aceitos: JPEG, PNG ou WebP com até 5 MB.
              </p>

              {fileError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                >
                  {fileError}
                </p>
              )}

              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Pré-visualização do encarte selecionado"
                  className="max-h-56 w-full rounded-2xl border border-stone-200 object-contain"
                />
              )}

              {isExtracting && (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-700"
                >
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Lendo ofertas do encarte com IA...
                </p>
              )}

              {extractError && (
                <div className="space-y-2">
                  <ApiErrorAlert
                    error={extractError}
                    contextLabel="ler o encarte"
                    onRetry={
                      lastFileRef.current
                        ? () => {
                            if (lastFileRef.current) {
                              void extract(lastFileRef.current);
                            }
                          }
                        : undefined
                    }
                  />
                  {extractError.kind === 'auth' && (
                    <button
                      type="button"
                      onClick={onRequestAuth}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-800"
                    >
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Entrar novamente para ler encarte
                    </button>
                  )}
                </div>
              )}

              {isEmptyExtraction && (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950"
                >
                  <p className="font-bold">Nenhuma oferta legível encontrada neste encarte.</p>
                  <p className="mt-1">
                    Tente uma foto mais nítida, bem iluminada e enquadrando os preços, ou escolha
                    outra imagem.
                  </p>
                </div>
              )}

              {extraction && extraction.items.length > 0 && (
                <>
                  {formWarning && (
                    <p
                      role="alert"
                      className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950"
                    >
                      {formWarning}
                    </p>
                  )}
                  {simulationError && (
                    <ApiErrorAlert
                      error={simulationError}
                      contextLabel="simular com as Ofertas de Encarte"
                    />
                  )}
                  <FlyerReviewTable
                    key={extractionSeq}
                    extraction={extraction}
                    foods={foodsQuery.data ?? []}
                    isLoadingFoods={foodsQuery.isLoading}
                    foodsError={foodsQuery.isError ? foodsQuery.error : null}
                    onRetryFoods={() => void foodsQuery.refetch()}
                    isSimulating={isSimulating}
                    onConfirmPromotions={onConfirmPromotions}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
