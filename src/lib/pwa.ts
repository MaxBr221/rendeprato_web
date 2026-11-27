interface ServiceWorkerHost {
  serviceWorker?: {
    register: (scriptUrl: string, options?: RegistrationOptions) => Promise<unknown>;
  };
}

interface LoadEventTarget {
  addEventListener: (type: 'load', listener: () => void) => void;
}

/**
 * Registra o Service Worker de App Shell depois do carregamento da página,
 * para não competir com a primeira renderização. Navegadores sem suporte são ignorados.
 */
export function registerServiceWorker(host: ServiceWorkerHost, target: LoadEventTarget): void {
  const container = host.serviceWorker;
  if (!container) {
    return;
  }

  target.addEventListener('load', () => {
    container.register('/sw.js', { scope: '/' }).catch(() => {
      // Falha de registro não pode quebrar o app; ele segue funcionando online.
    });
  });
}
