interface SavePricesButtonProps {
  isAuthenticated: boolean;
  isSyncing?: boolean;
  onRequestAuth?: () => void;
  onSyncPrices?: () => Promise<boolean> | void;
  className?: string;
}

/**
 * Botão contextual compartilhado entre Modo Mercado e Catálogo para salvar
 * e sincronizar Preços de Prateleira ou convidar Visitante a entrar.
 */
export function SavePricesButton({
  isAuthenticated,
  isSyncing = false,
  onRequestAuth,
  onSyncPrices,
  className = '',
}: SavePricesButtonProps) {
  if (!onRequestAuth && !onSyncPrices) {
    return null;
  }

  return (
    <button
      type="button"
      disabled={isSyncing}
      onClick={() => {
        if (!isAuthenticated) {
          onRequestAuth?.();
          return;
        }
        if (onSyncPrices) {
          void onSyncPrices();
        }
      }}
      className={className}
    >
      {isSyncing ? 'Salvando preços...' : 'Salvar preços na conta'}
    </button>
  );
}

interface SavedPricesNoticeProps {
  visible: boolean;
  isAuthenticated: boolean;
  className?: string;
}

/**
 * Confirmação de sincronização dos Preços de Prateleira com a conta do Usuário (BACK-004).
 */
export function SavedPricesNotice({
  visible,
  isAuthenticated,
  className = 'mt-2 text-xs font-medium text-emerald-800',
}: SavedPricesNoticeProps) {
  if (!visible || !isAuthenticated) {
    return null;
  }

  return (
    <p role="status" className={className}>
      Preços do bairro salvos e sincronizados na conta.
    </p>
  );
}
