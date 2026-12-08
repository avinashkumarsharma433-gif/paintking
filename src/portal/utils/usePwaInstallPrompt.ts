import { useEffect, useState, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt: () => Promise<void>;
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

let capturedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let capturedInstalled = false;
let listenersInitialized = false;
const promptSubscribers = new Set<() => void>();

function notifySubscribers() {
  promptSubscribers.forEach((cb) => cb());
}

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as NavigatorWithStandalone;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true ||
    document.referrer.startsWith('android-app://')
  );
}

function detectIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isAppleMobile =
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) && (window.navigator.maxTouchPoints || 0) > 1);
  if (!isAppleMobile) return false;
  // Chrome/Firefox on iOS cannot install PWAs via Add to Home Screen cleanly on older versions,
  // but Safari (and modern iOS Share menu) uses the native Share -> Add to Home Screen flow.
  return !/crios|fxios|edgios/i.test(ua);
}

function ensureInstallListeners() {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    capturedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    capturedDeferredPrompt = null;
    capturedInstalled = true;
    notifySubscribers();
  });
}

ensureInstallListeners();

export interface PwaInstallPromptState {
  isStandalone: boolean;
  isIos: boolean;
  canInstall: boolean;
  showIosHint: boolean;
  triggerInstall: () => Promise<void>;
  dismissIosHint: () => void;
}

/**
 * Reusable hook for Android/Desktop beforeinstallprompt + iOS Safari Add to Home Screen guidance.
 * Automatically hides install triggers when already running in standalone display mode.
 */
export function usePwaInstallPrompt(): PwaInstallPromptState {
  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandaloneMode());
  const [hasNativePrompt, setHasNativePrompt] = useState<boolean>(() => Boolean(capturedDeferredPrompt));
  const [isInstalled, setIsInstalled] = useState<boolean>(() => capturedInstalled);
  const [showIosHint, setShowIosHint] = useState<boolean>(false);

  const isIos = detectIosSafari();

  useEffect(() => {
    ensureInstallListeners();

    const syncState = () => {
      setHasNativePrompt(Boolean(capturedDeferredPrompt));
      setIsInstalled(capturedInstalled);
      setIsStandalone(detectStandaloneMode());
    };

    promptSubscribers.add(syncState);
    syncState();

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleMediaChange = () => {
      setIsStandalone(detectStandaloneMode());
    };

    mediaQuery.addEventListener('change', handleMediaChange);
    return () => {
      promptSubscribers.delete(syncState);
      mediaQuery.removeEventListener('change', handleMediaChange);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (isStandalone || isInstalled) return;

    if (capturedDeferredPrompt) {
      const promptEvent = capturedDeferredPrompt;
      capturedDeferredPrompt = null;
      setHasNativePrompt(false);
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === 'accepted') {
          capturedInstalled = true;
          setIsInstalled(true);
        }
      } catch {
        // ignore cancelled or aborted browser prompt
      }
      notifySubscribers();
      return;
    }

    if (isIos) {
      setShowIosHint((prev) => !prev);
    }
  }, [isStandalone, isInstalled, isIos]);

  const dismissIosHint = useCallback(() => {
    setShowIosHint(false);
  }, []);

  const canInstall = !isStandalone && !isInstalled && (hasNativePrompt || isIos);

  return {
    isStandalone: isStandalone || isInstalled,
    isIos,
    canInstall,
    showIosHint,
    triggerInstall,
    dismissIosHint,
  };
}
