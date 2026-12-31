'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import notify from '../../lib/notify';

const PwaInstallContext = createContext({
  canNativePrompt: false,
  isInstalled: false,
  platform: 'desktop',
  installModalOpen: false,
  setInstallModalOpen: () => {},
  triggerInstall: async () => {},
});

function detectDevicePlatform() {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const isIpadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  if (/iPad|iPhone|iPod/i.test(ua) || isIpadOs) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export function PwaInstallProvider({ children }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [platform, setPlatform] = useState('desktop');
  const [installModalOpen, setInstallModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setPlatform(detectDevicePlatform());

    const checkStandalone = () => {
      const mql = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
      const iosStandalone = Boolean(window.navigator.standalone);
      setIsInstalled(Boolean(mql || iosStandalone));
    };
    checkStandalone();

    if ('serviceWorker' in navigator) {
      const registerSw = () => {
        navigator.serviceWorker.register('/service-worker.js', { scope: '/' }).catch(() => {});
      };
      if (document.readyState === 'complete') {
        setTimeout(registerSw, 100);
      } else {
        window.addEventListener('load', () => setTimeout(registerSw, 100), { once: true });
      }
    }

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setInstallModalOpen(false);
      notify.success('LSC ExamHub Web App installed cleanly!');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setDeferredPrompt(null);
          return { outcome: 'accepted' };
        }
      } catch (_) {
        // Fallback to guided cross-platform instructions
      }
    }
    setInstallModalOpen(true);
    return { outcome: 'guided' };
  };

  return (
    <PwaInstallContext.Provider
      value={{
        canNativePrompt: Boolean(deferredPrompt),
        isInstalled,
        platform,
        installModalOpen,
        setInstallModalOpen,
        triggerInstall,
      }}
    >
      {children}
    </PwaInstallContext.Provider>
  );
}

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}
