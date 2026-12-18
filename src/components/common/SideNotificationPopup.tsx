import React, { useState } from 'react';
import {
  Bell,
  ShoppingCart,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
  X,
  ArrowLeft,
  BellRing,
  ExternalLink,
} from 'lucide-react';
import {
  AppNotification,
  AppLanguage,
  NavigationModule,
  NavigationDeepLink,
} from '../../types';
import {
  isEmbeddedIframe,
  requestBrowserNotificationPermission,
} from '../../services/storageService';

interface SideNotificationPopupProps {
  notifications: AppNotification[];
  language?: AppLanguage;
  onDismiss: (id: string) => void;
  onNavigate?: (
    module: NavigationModule,
    target?: Omit<NavigationDeepLink, 'module' | 'token'>
  ) => void;
}

const getTargetModuleForNotif = (type: AppNotification['type']): NavigationModule | null => {
  switch (type) {
    case 'shopping_list':
      return 'shopping';
    case 'task_assigned':
    case 'task_completed':
      return 'tasks';
    case 'bill_due':
      return 'services';
    case 'due_alert':
      return 'reminders';
    case 'warranty_alert':
      return 'assets';
    case 'maintenance':
      return 'maintenance';
    default:
      return null;
  }
};

export const SideNotificationPopup: React.FC<SideNotificationPopupProps> = ({
  notifications,
  language = 'fa',
  onDismiss,
  onNavigate,
}) => {
  const [notifPerm, setNotifPerm] = useState<'unsupported' | NotificationPermission>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'unsupported';
  });
  const [permError, setPermError] = useState<string | null>(null);
  const [blockedInIframe, setBlockedInIframe] = useState<boolean>(() => isEmbeddedIframe());

  if (notifications.length === 0) return null;

  const isEn = language === 'en';

  const requestDesktopPermission = async () => {
    const res = await requestBrowserNotificationPermission();
    setNotifPerm(res.permission);
    setBlockedInIframe(res.isEmbeddedFrame);
    if (!res.ok) {
      setPermError(
        (isEn ? res.messageEn : res.messageFa) ||
          (isEn
            ? 'Browser notification permission was blocked.'
            : 'اجازه نمایش اعلان مرورگر صادر نشد.')
      );
    } else {
      setPermError(null);
    }
  };

  return (
    <div
      className={`fixed top-20 ${
        isEn ? 'right-4' : 'left-4'
      } z-50 w-80 max-w-[calc(100vw-2rem)] space-y-2.5 pointer-events-none`}
      aria-live="polite"
    >
      {permError && (
        <div className="hy-alert-warning pointer-events-auto rounded-2xl shadow-xl p-3 text-[11px] space-y-2 leading-relaxed">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold">{permError}</span>
            <button
              type="button"
              onClick={() => setPermError(null)}
              className="p-0.5 rounded cursor-pointer opacity-70 hover:opacity-100 shrink-0"
              aria-label="بستن"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {blockedInIframe && (
            <a
              href={typeof window !== 'undefined' ? window.location.href : '/'}
              target="_blank"
              rel="noopener noreferrer"
              className="hy-btn-warning inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
              <span>{isEn ? 'Open in Standalone Tab' : 'باز کردن در تب مستقل'}</span>
            </a>
          )}
        </div>
      )}

      {notifications.slice(0, 3).map((notif) => {
        const targetMod = notif.targetModule || getTargetModuleForNotif(notif.type);
        const isShopping = notif.type === 'shopping_list';
        const isDone = notif.type === 'task_completed';
        const isAlert =
          notif.type === 'due_alert' ||
          notif.type === 'bill_due' ||
          notif.type === 'warranty_alert';

        const iconBoxClass = isDone
          ? 'hy-badge-success'
          : isAlert
            ? 'hy-badge-danger'
            : isShopping
              ? 'hy-badge-warning'
              : 'hy-badge-neutral';

        return (
          <div
            key={notif.id}
            className="pointer-events-auto relative overflow-hidden rounded-2xl backdrop-blur-md border shadow-xl p-3.5 text-xs transition-all animate-[fadeIn_0.2s_ease-out]"
            style={{
              backgroundColor: 'var(--hy-surface-elevated)',
              borderColor: 'var(--hy-border-strong)',
              color: 'var(--hy-text)',
            }}
          >
            <div className="flex items-start gap-2.5">
              <div
                className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${iconBoxClass}`}
              >
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : isAlert ? (
                  <AlertTriangle className="w-4 h-4" />
                ) : isShopping ? (
                  <ShoppingCart className="w-4 h-4" />
                ) : notif.type === 'task_assigned' ? (
                  <UserCheck className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold leading-snug" style={{ color: 'var(--hy-text)' }}>{notif.title}</div>
                  <button
                    type="button"
                    onClick={() => onDismiss(notif.id)}
                    className="p-0.5 rounded cursor-pointer shrink-0 opacity-60 hover:opacity-100"
                    style={{ color: 'var(--hy-text-muted)' }}
                    aria-label="بستن اعلان"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {(notif.senderName || notif.targetMemberName) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]" style={{ color: 'var(--hy-text-muted)' }}>
                    {notif.senderName && (
                      <span className="font-medium">
                        {isEn ? 'From:' : 'از:'} {notif.senderName}
                      </span>
                    )}
                    {notif.senderName && notif.targetMemberName && (
                      <span aria-hidden="true">·</span>
                    )}
                    {notif.targetMemberName && (
                      <span className="font-semibold" style={{ color: 'var(--hy-primary)' }}>
                        {isEn ? 'To:' : 'برای:'} {notif.targetMemberName}
                      </span>
                    )}
                  </div>
                )}

                <p className="text-[11px] leading-relaxed line-clamp-3" style={{ color: 'var(--hy-text-muted)' }}>
                  {notif.message}
                </p>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--hy-text-subtle)' }}>{notif.timestamp}</span>

                  <div className="flex items-center gap-2">
                    {notifPerm !== 'granted' && (
                      <button
                        type="button"
                        onClick={requestDesktopPermission}
                        className="flex items-center gap-1 text-[10px] font-semibold cursor-pointer hover:underline"
                        style={{ color: 'var(--hy-text-muted)' }}
                        title={
                          isEn
                            ? 'Enable system notifications'
                            : 'فعال‌سازی اعلان سیستمی مرورگر'
                        }
                      >
                        <BellRing className="w-3 h-3" />
                        <span>{isEn ? 'System Alerts' : 'اعلان سیستم'}</span>
                      </button>
                    )}

                    {targetMod && onNavigate && (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate(targetMod, {
                            itemId: notif.targetItemId,
                            itemTitle: notif.title,
                          });
                          onDismiss(notif.id);
                        }}
                        className="flex items-center gap-1 text-[11px] font-bold cursor-pointer hover:underline"
                        style={{ color: 'var(--hy-primary)' }}
                      >
                        <span>{isEn ? 'Open' : 'مشاهده'}</span>
                        <ArrowLeft className={`w-3 h-3 ${isEn ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div
              className="hy-countdown-bar absolute bottom-0 inset-x-0 h-[2px]"
              style={{ backgroundColor: 'var(--hy-primary)' }}
              aria-hidden="true"
            />
          </div>
        );
      })}
    </div>
  );
};
