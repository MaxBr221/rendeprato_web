import { useCallback, useEffect, useState } from 'react';
import { loadInstallPromptDismissed, saveInstallPromptDismissed } from './storage';

export type PwaInstallMode = 'native' | 'ios' | null;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

function getStandaloneMediaQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return null;
  }
  return window.matchMedia('(display-mode: standalone)');
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const mediaMatches = getStandaloneMediaQuery()?.matches ?? false;
  const iosStandalone = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone
  );
  return mediaMatches || iosStandalone;
}

function isIosDevice(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const ua = window.navigator.userAgent ?? '';
  const isClassicIos = /iPad|iPhone|iPod/i.test(ua);
  const isIpadOs =
    window.navigator.platform === 'MacIntel' && (window.navigator.maxTouchPoints ?? 0) > 1;
  return isClassicIos || isIpadOs;
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => isStandaloneMode());
  const [isInstalled, setIsInstalled] = useState(false);
  const [isDismissed, setIsDismissed] = useState<boolean>(() =>
    loadInstallPromptDismissed()
  );
  const [isIos] = useState<boolean>(() => isIosDevice());

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    const mediaQuery = getStandaloneMediaQuery();

    function handleDisplayModeChange(event: MediaQueryListEvent) {
      setIsStandalone(event.matches);
    }

    mediaQuery?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) {
      return;
    }
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setIsInstalled(true);
      }
    } finally {
      setDeferredPrompt(null);
    }
  }, [deferredPrompt]);

  const dismissInstallPrompt = useCallback(() => {
    setIsDismissed(true);
    saveInstallPromptDismissed(true);
  }, []);

  let installMode: PwaInstallMode = null;
  if (!isStandalone && !isInstalled && !isDismissed) {
    if (deferredPrompt) {
      installMode = 'native';
    } else if (isIos) {
      installMode = 'ios';
    }
  }

  return {
    installMode,
    triggerInstall,
    dismissInstallPrompt,
  };
}
