import React, { useEffect, useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { Modal } from './Modal';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PWAInstallButton: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled) {
    return null;
  }

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={handleInstall}
        className="hy-btn-primary flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-xl cursor-pointer shadow-xs whitespace-nowrap shrink-0"
        title="نصب اپلیکیشن خانه‌یار برای دسترسی آفلاین"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">نصب اپلیکیشن</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="hy-hover-item flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl border cursor-pointer whitespace-nowrap shrink-0"
          style={{
            backgroundColor: 'var(--hy-surface)',
            borderColor: 'var(--hy-border)',
            color: 'var(--hy-text)',
          }}
        >
          <Smartphone className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
          <span className="hidden sm:inline">نصب در آیفون</span>
        </button>

        {showIOSGuide && (
          <Modal
            isOpen={true}
            onClose={() => setShowIOSGuide(false)}
            title="نصب اپلیکیشن خانه‌یار در آیفون و آیپد"
            description="دسترسی سریع از صفحه اصلی و کارکرد آفلاین در مرورگر Safari"
            maxWidth="sm"
          >
            <div className="space-y-3 text-xs leading-relaxed" style={{ color: 'var(--hy-text-muted)' }}>
              <p>۱. در نوار ابزار پایین مرورگر Safari دکمه <strong style={{ color: 'var(--hy-text)' }}>اشتراک‌گذاری (Share)</strong> را لمس کنید.</p>
              <p>۲. به پایین اسکرول کرده و گزینه <strong style={{ color: 'var(--hy-text)' }}>Add to Home Screen</strong> را انتخاب نمایید.</p>
              <p>۳. دکمه <strong style={{ color: 'var(--hy-text)' }}>Add</strong> را بزنید تا خانه‌یار روی گوشی شما نصب شود.</p>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  متوجه شدم
                </button>
              </div>
            </div>
          </Modal>
        )}
      </>
    );
  }

  return null;
};
