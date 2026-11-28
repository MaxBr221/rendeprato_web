import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { ApiError } from '../lib/api-client';
import type { AuthSession } from '../lib/auth-session';
import { GOAL_METADATA, RESTRICTION_TAG_LABELS, formatBrl } from '../lib/format';
import type { LoginRequest, RegisterRequest } from '../types/api';

type AuthViewMode = 'login' | 'register' | 'forgot';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: 'login' | 'register';
  contextMessage?: string | null;
  session: AuthSession | null;
  isBusy: boolean;
  apiError: ApiError | null;
  onClearError: () => void;
  onLogin: (payload: LoginRequest) => Promise<void>;
  onRegister: (payload: RegisterRequest) => Promise<void>;
  onUpdateName: (name: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onClose: () => void;
}

export function AuthModal({
  isOpen,
  initialTab = 'login',
  contextMessage,
  session,
  isBusy,
  apiError,
  onClearError,
  onLogin,
  onRegister,
  onUpdateName,
  onLogout,
  onClose,
}: AuthModalProps) {
  const [viewMode, setViewMode] = useState<AuthViewMode>(initialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const [accountNameDraft, setAccountNameDraft] = useState('');
  const [accountSavedNotice, setAccountSavedNotice] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!justOpened) {
      return;
    }
    setViewMode(initialTab);
    setLocalError(null);
    setAccountSavedNotice(false);
    setAccountNameDraft(session?.user.name ?? '');
  }, [isOpen, initialTab, session?.user.name]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  function switchMode(nextMode: AuthViewMode) {
    setViewMode(nextMode);
    setLocalError(null);
    onClearError();
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('Informe um e-mail válido.');
      return;
    }

    if (viewMode === 'register') {
      const trimmedName = name.trim();
      if (!trimmedName) {
        setLocalError('Informe seu nome completo.');
        return;
      }
      if (password.length < 8 || password.length > 72) {
        setLocalError('A senha deve ter entre 8 e 72 caracteres.');
        return;
      }
      setLocalError(null);
      try {
        await onRegister({ name: trimmedName, email: trimmedEmail, password });
      } catch {
        // Erro exibido via apiError vindo da camada de sessão.
      }
      return;
    }

    if (!password) {
      setLocalError('Informe sua senha.');
      return;
    }
    setLocalError(null);
    try {
      await onLogin({ email: trimmedEmail, password });
    } catch {
      // Erro exibido via apiError vindo da camada de sessão.
    }
  }

  async function handleAccountSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = accountNameDraft.trim();
    if (!trimmed || trimmed.length > 120) {
      setLocalError('Informe um nome válido (até 120 caracteres).');
      return;
    }
    setLocalError(null);
    setAccountSavedNotice(false);
    try {
      await onUpdateName(trimmed);
      setAccountSavedNotice(true);
    } catch {
      // Erro exibido via apiError.
    }
  }

  const displayedError = localError ?? (apiError ? apiError.detail ?? apiError.message : null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="w-full max-w-md rounded-t-3xl border border-stone-200 bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="auth-modal-title"
              className="text-lg font-extrabold tracking-tight text-stone-900"
            >
              {session
                ? 'Minha conta'
                : viewMode === 'register'
                  ? 'Criar conta gratuita'
                  : viewMode === 'forgot'
                    ? 'Recuperar senha'
                    : 'Entrar no RendePrato'}
            </h2>
            <p className="mt-0.5 text-xs text-stone-600">
              {session
                ? 'Gerencie seu perfil e preferências sincronizadas.'
                : 'Sincronize seu Perfil Padrão e prepare o salvamento das suas compras.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de conta"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-stone-500 transition hover:bg-stone-100 hover:text-stone-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {contextMessage && !session && (
          <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-950">
            {contextMessage}
          </div>
        )}

        {displayedError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">{displayedError}</p>
              {apiError && apiError.errors.length > 0 && (
                <ul className="mt-1 list-inside list-disc space-y-0.5">
                  {apiError.errors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {session ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 text-xs">
              <div className="flex items-center gap-2 text-stone-700">
                <Mail className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span className="font-semibold">{session.user.email}</span>
              </div>
              {(session.user.defaultWeeklyBudgetBrl !== null ||
                session.user.defaultGoal !== null ||
                session.user.defaultDailyProteinTargetGrams !== null ||
                session.user.defaultExcludedTags.length > 0) && (
                <div className="mt-2 space-y-1 text-stone-600">
                  <p className="font-semibold text-stone-700">Perfil Padrão sincronizado:</p>
                  {(session.user.defaultWeeklyBudgetBrl !== null ||
                    session.user.defaultGoal !== null ||
                    session.user.defaultDailyProteinTargetGrams !== null) && (
                    <p>
                      {session.user.defaultWeeklyBudgetBrl !== null && (
                        <strong>{formatBrl(session.user.defaultWeeklyBudgetBrl)}</strong>
                      )}
                      {session.user.defaultWeeklyBudgetBrl !== null &&
                        session.user.defaultGoal && ' • '}
                      {session.user.defaultGoal && (
                        <strong>{GOAL_METADATA[session.user.defaultGoal].label}</strong>
                      )}
                      {session.user.defaultDailyProteinTargetGrams !== null && (
                        <>
                          {(session.user.defaultWeeklyBudgetBrl !== null ||
                            session.user.defaultGoal !== null) &&
                            ' • '}
                          <strong>
                            {session.user.defaultDailyProteinTargetGrams}g proteína/dia
                          </strong>
                        </>
                      )}
                    </p>
                  )}
                  {session.user.defaultExcludedTags.length > 0 && (
                    <p>
                      Restrições:{' '}
                      <strong>
                        {session.user.defaultExcludedTags
                          .map((tag) => RESTRICTION_TAG_LABELS[tag] ?? tag)
                          .join(', ')}
                      </strong>
                    </p>
                  )}
                </div>
              )}
            </div>

            <form onSubmit={(e) => void handleAccountSubmit(e)} className="space-y-3" noValidate>
              <div>
                <label
                  htmlFor="account-name-input"
                  className="block text-xs font-semibold text-stone-700"
                >
                  Nome de exibição
                </label>
                <input
                  id="account-name-input"
                  type="text"
                  value={accountNameDraft}
                  onChange={(e) => {
                    setAccountNameDraft(e.target.value);
                    setAccountSavedNotice(false);
                    if (localError) setLocalError(null);
                  }}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              {accountSavedNotice && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Nome atualizado com sucesso.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                  {isBusy ? 'Salvando...' : 'Salvar nome'}
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void onLogout()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 transition hover:bg-rose-50 hover:text-rose-800 disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sair da conta
                </button>
              </div>
            </form>
          </div>
        ) : viewMode === 'forgot' ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
              <div className="flex items-center gap-2 font-bold">
                <KeyRound className="h-4 w-4 text-amber-700" aria-hidden="true" />
                <span>Redefinição por e-mail em breve</span>
              </div>
              <p className="mt-1.5">
                A redefinição automática por e-mail ainda não está disponível nesta versão da
                plataforma. Se precisar recuperar o acesso à sua conta, entre em contato com o
                suporte do RendePrato ou crie uma nova conta com outro e-mail.
              </p>
            </div>

            <button
              type="button"
              onClick={() => switchMode('login')}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-2 text-xs font-bold text-stone-800 transition hover:bg-stone-100"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voltar para entrar
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-stone-100 p-1">
              <button
                type="button"
                aria-pressed={viewMode === 'login'}
                onClick={() => switchMode('login')}
                className={`rounded-xl py-2 text-xs font-bold transition ${
                  viewMode === 'login'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'register'}
                onClick={() => switchMode('register')}
                className={`rounded-xl py-2 text-xs font-bold transition ${
                  viewMode === 'register'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Criar conta
              </button>
            </div>

            <form
              onSubmit={(e) => void handleAuthSubmit(e)}
              className="mt-4 space-y-3"
              noValidate
            >
              {viewMode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name-input"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    Nome completo
                  </label>
                  <input
                    id="auth-name-input"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="Como você quer ser chamado"
                    className="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email-input"
                  className="block text-xs font-semibold text-stone-700"
                >
                  E-mail
                </label>
                <input
                  id="auth-email-input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="voce@exemplo.com"
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-password-input"
                    className="block text-xs font-semibold text-stone-700"
                  >
                    Senha
                  </label>
                  {viewMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-emerald-700 hover:underline"
                    >
                      Esqueci minha senha
                    </button>
                  )}
                </div>
                <input
                  id="auth-password-input"
                  type="password"
                  autoComplete={
                    viewMode === 'register' ? 'new-password' : 'current-password'
                  }
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder={
                    viewMode === 'register' ? 'Mínimo 8 caracteres' : 'Sua senha'
                  }
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-emerald-600 focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800 disabled:opacity-60"
              >
                {viewMode === 'register' ? (
                  <>
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    {isBusy ? 'Criando conta...' : 'Criar minha conta'}
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    {isBusy ? 'Entrando...' : 'Entrar na conta'}
                  </>
                )}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
