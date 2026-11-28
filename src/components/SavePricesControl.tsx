interface SavePricesButtonProps {
  isAuthenticated: boolean;
  onRequestAuth?: () => void;
  onSaveLocalNotice: () => void;
  className?: string;
}

/**
 * Botão contextual compartilhado entre Modo Mercado e Catálogo para registrar
 * Preços de Prateleira ou convidar Visitante a entrar.
 */
export function SavePricesButton({
  isAuthenticated,
  onRequestAuth,
  onSaveLocalNotice,
  className = '',
}: SavePricesButtonProps) {
  if (!onRequestAuth) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => {
        if (!isAuthenticated) {
          onRequestAuth();
          return;
        }
        onSaveLocalNotice();
      }}
      className={className}
    >
      Salvar preços na conta
    </button>
  );
}

interface SavedPricesNoticeProps {
  visible: boolean;
  isAuthenticated: boolean;
  className?: string;
}

/**
 * Aviso transparente de que os Preços de Prateleira ficam no aparelho
 * até a entrega da sincronização regional na nuvem (BACK-004).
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
    <p className={className}>
      Sessão ativa — seus Preços de Prateleira seguem salvos no aparelho e serão
      sincronizados na nuvem com o módulo de preços regionais (BACK-004).
    </p>
  );
}
