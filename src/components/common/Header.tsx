import React, { useState, useRef } from 'react';
import {
  ChevronDown,
  Plus,
  Bell,
  CheckCircle2,
  Sparkles,
  Building,
  Menu,
  CheckCheck,
  Trash2,
  ExternalLink,
  AlertTriangle,
  UserCheck,
  WifiOff,
  RefreshCw,
  LogOut,
  Globe,
  Link2,
  Edit2,
  ShoppingCart,
  Settings,
  BellRing,
  UserCog,
} from 'lucide-react';
import homeyarLogo from '../../assets/images/homeyar_logo.png';
import { useClickOutside } from '../../hooks/useClickOutside';
import {
  Home,
  NavigationModule,
  AppNotification,
  AuthSession,
  AppLanguage,
  UserRole,
  NavigationDeepLink,
} from '../../types';
import { toPersianDigits } from '../../utils/formatters';
import { MODULE_TITLES_BY_LANG, UI_TEXT } from '../../utils/i18n';
import {
  isNotificationTargetedToUser,
  isNotificationSentByUser,
} from '../../utils/notifications';
import {
  isEmbeddedIframe,
  requestBrowserNotificationPermission,
} from '../../services/storageService';
import {
  defaultUserAvatarImg,
  isImageAvatarValue,
  resolveBundledAssetUrl,
} from '../../utils/defaultAssets';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  currentHome?: Home;
  homes: Home[];
  onSelectHome: (homeId: string) => void;
  onOpenCreateHome: () => void;
  onOpenJoinByInvite?: () => void;
  onOpenEditHome?: (home: Home) => void;
  activeModule: NavigationModule;
  onNavigate: (
    module: NavigationModule,
    target?: Omit<NavigationDeepLink, 'module' | 'token'>
  ) => void;
  unreadRemindersCount: number;
  notifications?: AppNotification[];
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onClearNotifications?: () => void;
  onToggleMobileMenu: () => void;
  onResetData: () => void;
  isOnline?: boolean;
  pendingSyncCount?: number;
  onOpenSyncModal?: () => void;
  authSession?: AuthSession | null;
  currentMemberAvatar?: string;
  currentMemberId?: string;
  currentUserRole?: UserRole;
  language?: AppLanguage;
  onChangeLanguage?: (lang: AppLanguage) => void;
  onLogout?: () => void;
  onOpenInviteMembers?: () => void;
  onOpenEditAccount?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentHome,
  homes,
  onSelectHome,
  onOpenCreateHome,
  onOpenJoinByInvite,
  onOpenEditHome,
  activeModule,
  onNavigate,
  unreadRemindersCount,
  notifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onClearNotifications,
  onToggleMobileMenu,
  isOnline = true,
  pendingSyncCount = 0,
  onOpenSyncModal,
  authSession,
  currentMemberAvatar,
  currentMemberId,
  currentUserRole,
  language = 'fa',
  onChangeLanguage,
  onLogout,
  onOpenInviteMembers,
  onOpenEditAccount,
}) => {
  const [openMenu, setOpenMenu] = useState<'home' | 'notif' | 'profile' | null>(null);
  const [notifBoxTab, setNotifBoxTab] = useState<'inbox' | 'sent'>('inbox');

  const homeMenuRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useClickOutside(
    [homeMenuRef, notifMenuRef, profileMenuRef],
    openMenu !== null,
    () => setOpenMenu(null)
  );

  const activeUserName = authSession?.name || currentHome?.ownerName || '';
  const activeRole = currentUserRole || currentHome?.userRole;
  const isAdminOrOwner = activeRole === 'owner' || activeRole === 'admin';
  const isEn = language === 'en';

  const incomingNotifications = notifications.filter((n) =>
    isNotificationTargetedToUser(n, {
      userName: activeUserName,
      memberId: currentMemberId,
      userRole: activeRole,
    })
  );
  const sentNotifications = notifications.filter(
    (n) =>
      isNotificationSentByUser(n, activeUserName) &&
      !isNotificationTargetedToUser(n, {
        userName: activeUserName,
        memberId: currentMemberId,
        userRole: activeRole,
      })
  );
  const displayedNotifications =
    notifBoxTab === 'sent' && sentNotifications.length > 0
      ? sentNotifications
      : incomingNotifications;
  const unreadIncomingCount = incomingNotifications.filter((n) => !n.isRead).length;
  const bellBadgeCount = unreadIncomingCount + unreadRemindersCount;

  const t = UI_TEXT[language];
  const moduleTitles = MODULE_TITLES_BY_LANG[language];

  const resolvedAvatar = resolveBundledAssetUrl(currentMemberAvatar) || defaultUserAvatarImg;
  const isEmojiAvatar = Boolean(resolvedAvatar) && !isImageAvatarValue(resolvedAvatar);

  const getRoleTitle = (role?: string) => {
    switch (role) {
      case 'owner':
        return t.roleOwner;
      case 'admin':
        return t.roleAdmin;
      case 'member':
        return t.roleMember;
      case 'guest':
        return t.roleGuest;
      default:
        return t.roleMember;
    }
  };

  const [notifPermission, setNotifPermission] = useState<'unsupported' | NotificationPermission>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'unsupported';
  });
  const [notifPermMessage, setNotifPermMessage] = useState<string | null>(null);
  const [notifBlockedInIframe, setNotifBlockedInIframe] = useState<boolean>(() =>
    isEmbeddedIframe()
  );

  const requestBrowserNotifPermission = async () => {
    const res = await requestBrowserNotificationPermission();
    setNotifPermission(res.permission);
    setNotifBlockedInIframe(res.isEmbeddedFrame);
    if (!res.ok) {
      setNotifPermMessage(
        (isEn ? res.messageEn : res.messageFa) ||
          (isEn
            ? 'Browser notification permission was blocked.'
            : 'اجازه نمایش اعلان مرورگر صادر نشد.')
      );
      setOpenMenu('notif');
    } else {
      setNotifPermMessage(
        isEn
          ? 'System notifications enabled! You will receive alerts even in background tabs.'
          : 'اعلان دسکتاپ/مرورگر فعال شد! حتی در پس‌زمینه هم اعلان دریافت می‌کنید.'
      );
    }
  };

  const popoverAlignClass = isEn ? 'sm:right-0' : 'sm:left-0';

  return (
    <header className="hy-header sticky top-0 z-40 backdrop-blur-md border-b">
      <div className="flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 py-2 sm:py-2.5">
        {/* Zone 1: Mobile toggle + Breadcrumb */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            onClick={onToggleMobileMenu}
            className="lg:hidden hy-icon-btn p-2 rounded-xl border border-transparent cursor-pointer shrink-0"
            style={{ color: 'var(--hy-text)' }}
            aria-label="Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5 text-xs min-w-0">
            <img
              src={homeyarLogo}
              alt={t.appName}
              className="w-8 h-8 rounded-lg object-cover shrink-0 shadow-xs ring-1 ring-black/5 lg:hidden"
            />
            <span
              className="font-bold hidden sm:inline shrink-0"
              style={{ color: 'var(--hy-text)' }}
            >
              {t.appName}
            </span>
            <span className="hidden sm:inline shrink-0" style={{ color: 'var(--hy-text-subtle)' }} aria-hidden="true">
              /
            </span>
            <span className="font-bold truncate" style={{ color: 'var(--hy-primary)' }}>
              {moduleTitles[activeModule]}
            </span>
          </div>
        </div>

        {/* Zone 2: Property Switcher, Notifications, Sync, Theme Quick-Switch, Assistant, Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Home Switcher Dropdown */}
          <div className="relative" ref={homeMenuRef}>
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'home' ? null : 'home')}
              title={t.yourHomes}
              className="hy-hover-item flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-xl border cursor-pointer"
              style={{
                backgroundColor: 'var(--hy-surface)',
                borderColor: 'var(--hy-border)',
                color: 'var(--hy-text)',
              }}
            >
              <Building className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hy-primary)' }} />
              <span className="text-[11px] hidden sm:inline shrink-0" style={{ color: 'var(--hy-text-muted)' }}>
                {isEn ? 'Home:' : 'ملک:'}
              </span>
              <span className="max-w-[82px] sm:max-w-[170px] truncate font-bold">
                {currentHome?.name || t.selectHome}
              </span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hy-text-subtle)' }} />
            </button>

            {openMenu === 'home' && (
              <div
                className={`hy-card fixed inset-x-3 top-14 sm:inset-x-auto sm:top-auto sm:absolute ${popoverAlignClass} sm:mt-2 sm:w-72 max-h-[calc(100dvh-5.5rem)] overflow-y-auto py-1.5 z-50 shadow-xl`}
              >
                <div className="px-3.5 py-1.5 text-[11px] font-bold" style={{ color: 'var(--hy-text-subtle)' }}>
                  {t.yourHomes}
                </div>
                {homes.map((h) => {
                  const isCurrent = h.id === currentHome?.id;
                  return (
                    <div
                      key={h.id}
                      className={`w-full px-3.5 py-2 text-xs flex items-center justify-between gap-2 transition-colors ${
                        isCurrent ? '' : 'hy-hover-row'
                      }`}
                      style={
                        isCurrent
                          ? { backgroundColor: 'var(--hy-primary-soft)', color: 'var(--hy-primary)' }
                          : { color: 'var(--hy-text)' }
                      }
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectHome(h.id);
                          setOpenMenu(null);
                        }}
                        className="flex-1 text-start min-w-0 cursor-pointer"
                      >
                        <div className="truncate font-bold">{h.name}</div>
                        <div className="text-[11px] font-normal mt-0.5" style={{ color: 'var(--hy-text-muted)' }}>
                          {h.city} · {getRoleTitle(h.userRole)}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {isAdminOrOwner && onOpenEditHome && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenu(null);
                              onOpenEditHome(h);
                            }}
                            title={isEn ? 'Edit property' : 'اصلاح و ویرایش ملک'}
                            className="hy-icon-btn p-1.5 rounded-lg border border-transparent cursor-pointer"
                            style={{ color: 'var(--hy-text-muted)' }}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isCurrent && (
                          <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--hy-primary)' }} />
                        )}
                      </div>
                    </div>
                  );
                })}

                <div className="pt-1.5 mt-1 border-t px-2 space-y-1" style={{ borderColor: 'var(--hy-border)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenCreateHome();
                    }}
                    className="hy-hover-row w-full flex items-center gap-2 px-2.5 py-2 text-xs font-semibold rounded-xl cursor-pointer"
                    style={{ color: 'var(--hy-primary)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t.createNewHome}</span>
                  </button>
                  {onOpenJoinByInvite && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onOpenJoinByInvite();
                      }}
                      className="hy-hover-row w-full flex items-center gap-2 px-2.5 py-2 text-xs font-semibold rounded-xl cursor-pointer"
                      style={{ color: 'var(--hy-text)' }}
                    >
                      <Link2 className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
                      <span>{isEn ? 'Join Home via Invite Code' : 'پیوستن به خانه با کد دعوت'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {typeof window !== 'undefined' &&
            'Notification' in window &&
            notifPermission === 'default' && (
              <button
                type="button"
                onClick={requestBrowserNotifPermission}
                title={
                  isEn
                    ? 'Enable Chrome desktop popup notifications for new tasks & shopping'
                    : 'فعال‌سازی پاپ‌آپ نوتیفیکیشن مرورگر برای کارها و خریدهای جدید'
                }
                className="hy-btn-soft hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold rounded-xl border border-[var(--hy-primary-soft-border)] cursor-pointer whitespace-nowrap"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>{isEn ? 'Enable Popups' : 'فعال‌سازی پاپ‌آپ کروم'}</span>
              </button>
            )}

          {/* Notifications Bell Dropdown */}
          <div className="relative" ref={notifMenuRef}>
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'notif' ? null : 'notif')}
              title={t.notificationsTitle}
              className="hy-hover-item relative p-2 rounded-xl border cursor-pointer"
              style={{
                backgroundColor: 'var(--hy-surface)',
                borderColor: 'var(--hy-border)',
                color: 'var(--hy-text-muted)',
              }}
            >
              <Bell className="w-4 h-4" />
              {bellBadgeCount > 0 && (
                <span
                  className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums shadow-xs"
                  style={{
                    backgroundColor: 'var(--hy-primary)',
                    color: 'var(--hy-primary-contrast)',
                  }}
                >
                  {toPersianDigits(bellBadgeCount, language)}
                </span>
              )}
            </button>

            {openMenu === 'notif' && (
              <div
                className={`hy-card fixed inset-x-3 top-14 sm:inset-x-auto sm:top-auto sm:absolute ${popoverAlignClass} sm:mt-2 sm:w-96 max-h-[calc(100dvh-5.5rem)] overflow-y-auto py-3 px-3.5 z-50 space-y-3 shadow-xl`}
              >
                <div
                  className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b"
                  style={{ borderColor: 'var(--hy-border)' }}
                >
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4" style={{ color: 'var(--hy-primary)' }} />
                    <span className="text-xs font-bold" style={{ color: 'var(--hy-text)' }}>
                      {t.notificationsTitle}
                    </span>
                    {unreadIncomingCount > 0 && (
                      <span className="text-[10px] font-semibold tabular-nums" style={{ color: 'var(--hy-primary)' }}>
                        · {isEn ? `${unreadIncomingCount} unread` : `${toPersianDigits(unreadIncomingCount)} خوانده‌نشده`}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {unreadIncomingCount > 0 && onMarkAllNotificationsRead && (
                      <button
                        type="button"
                        onClick={onMarkAllNotificationsRead}
                        className="text-[11px] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                        style={{ color: 'var(--hy-primary)' }}
                      >
                        <CheckCheck className="w-3 h-3" />
                        <span>{isEn ? 'Mark read' : 'خوانده شد'}</span>
                      </button>
                    )}
                    {typeof window !== 'undefined' &&
                      'Notification' in window &&
                      notifPermission !== 'granted' && (
                        <button
                          type="button"
                          onClick={requestBrowserNotifPermission}
                          className="hy-btn-soft text-[10px] px-2 py-0.5 rounded-lg cursor-pointer font-semibold"
                        >
                          {isEn ? 'Browser alerts' : 'اعلان مرورگر'}
                        </button>
                      )}
                    {notifications.length > 0 && onClearNotifications && (
                      <button
                        type="button"
                        onClick={onClearNotifications}
                        className="text-[11px] text-[var(--hy-danger-text)] hover:underline flex items-center gap-1 cursor-pointer"
                        title={t.clearNotifications}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{t.clearNotifications}</span>
                      </button>
                    )}
                  </div>
                </div>

                {notifPermMessage && (
                  <div
                    className={`p-2.5 rounded-xl text-[11px] space-y-2 leading-relaxed ${
                      notifPermission === 'granted' ? 'hy-alert-success' : 'hy-alert-warning'
                    }`}
                  >
                    <p>{notifPermMessage}</p>
                    {notifPermission !== 'granted' && notifBlockedInIframe && (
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

                {sentNotifications.length > 0 && (
                  <div
                    className="flex items-center gap-1 p-1 rounded-xl text-[11px]"
                    style={{ backgroundColor: 'var(--hy-surface-muted)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setNotifBoxTab('inbox')}
                      className={`flex-1 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                        notifBoxTab === 'inbox' ? 'shadow-xs' : 'opacity-75 hover:opacity-100'
                      }`}
                      style={
                        notifBoxTab === 'inbox'
                          ? { backgroundColor: 'var(--hy-surface)', color: 'var(--hy-text)' }
                          : { color: 'var(--hy-text-muted)' }
                      }
                    >
                      {isEn
                        ? `Inbox (${incomingNotifications.length})`
                        : `دریافتی من (${toPersianDigits(incomingNotifications.length)})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifBoxTab('sent')}
                      className={`flex-1 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                        notifBoxTab === 'sent' ? 'shadow-xs' : 'opacity-75 hover:opacity-100'
                      }`}
                      style={
                        notifBoxTab === 'sent'
                          ? { backgroundColor: 'var(--hy-surface)', color: 'var(--hy-text)' }
                          : { color: 'var(--hy-text-muted)' }
                      }
                    >
                      {isEn
                        ? `Sent (${sentNotifications.length})`
                        : `ارسال‌شده (${toPersianDigits(sentNotifications.length)})`}
                    </button>
                  </div>
                )}

                {unreadRemindersCount > 0 && notifBoxTab === 'inbox' && (
                  <div
                    onClick={() => {
                      setOpenMenu(null);
                      onNavigate('reminders');
                    }}
                    className="p-2.5 rounded-xl border flex items-center justify-between text-xs cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--hy-primary-soft)',
                      borderColor: 'var(--hy-primary-soft-border)',
                      color: 'var(--hy-primary)',
                    }}
                  >
                    <span className="font-bold">
                      {isEn
                        ? `${unreadRemindersCount} active reminders waiting`
                        : `${toPersianDigits(unreadRemindersCount)} یادآور فعال و در انتظار اقدام`}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </div>
                )}

                <div
                  className="max-h-64 overflow-y-auto space-y-2 text-xs divide-y"
                  style={{ borderColor: 'var(--hy-border)' }}
                >
                  {displayedNotifications.length === 0 && (notifBoxTab === 'sent' || unreadRemindersCount === 0) ? (
                    <div className="py-6 text-center text-xs" style={{ color: 'var(--hy-text-subtle)' }}>
                      {t.noNotifications}
                    </div>
                  ) : (
                    displayedNotifications.map((notif) => {
                      const isAlert = notif.type === 'due_alert' || notif.type === 'bill_due';
                      const isAssigned = notif.type === 'task_assigned';
                      const isShoppingList = notif.type === 'shopping_list';
                      const iconBg = isAlert
                        ? 'hy-badge-danger'
                        : isAssigned || isShoppingList
                          ? 'hy-badge-warning'
                          : 'hy-badge-success';

                      const resolvedTargetModule: NavigationModule | null =
                        notif.targetModule ||
                        (notif.type === 'shopping_list'
                          ? 'shopping'
                          : notif.type === 'task_assigned' || notif.type === 'task_completed'
                            ? 'tasks'
                            : notif.type === 'bill_due'
                              ? 'services'
                              : notif.type === 'due_alert'
                                ? 'reminders'
                                : notif.type === 'warranty_alert'
                                  ? 'assets'
                                  : notif.type === 'maintenance'
                                    ? 'maintenance'
                                    : null);

                      return (
                        <div
                          key={notif.id}
                          onClick={() => {
                            if (!notif.isRead) {
                              onMarkNotificationRead?.(notif.id);
                            }
                            if (resolvedTargetModule) {
                              setOpenMenu(null);
                              onNavigate(resolvedTargetModule, {
                                itemId: notif.targetItemId,
                                itemTitle: notif.title,
                              });
                            }
                          }}
                          className={`pt-2 first:pt-0 rounded-lg transition-colors px-1.5 -mx-1.5 py-1.5 cursor-pointer ${
                            !notif.isRead
                              ? 'bg-[var(--hy-primary-soft)]/45 hover:bg-[var(--hy-primary-soft)]/65'
                              : 'hy-hover-row opacity-85'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <span className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${iconBg}`}>
                              {isAlert ? (
                                <AlertTriangle className="w-3.5 h-3.5" />
                              ) : isShoppingList ? (
                                <ShoppingCart className="w-3.5 h-3.5" />
                              ) : isAssigned ? (
                                <UserCheck className="w-3.5 h-3.5" />
                              ) : (
                                <CheckCheck className="w-3.5 h-3.5" />
                              )}
                            </span>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-[11px] truncate ${!notif.isRead ? 'font-bold' : 'font-medium'}`}
                                  style={{ color: 'var(--hy-text)' }}
                                >
                                  {notif.title}
                                </span>
                                <span className="text-[10px] font-mono tabular-nums shrink-0" style={{ color: 'var(--hy-text-subtle)' }}>
                                  {notif.timestamp}
                                </span>
                              </div>
                              <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--hy-text-muted)' }}>
                                {notif.message}
                              </p>
                              {(notif.senderName || notif.targetMemberName) && (
                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-medium" style={{ color: 'var(--hy-text-subtle)' }}>
                                  {notif.senderName && <span>{isEn ? 'From:' : 'از:'} {notif.senderName}</span>}
                                  {notif.senderName && notif.targetMemberName && <span>·</span>}
                                  {notif.targetMemberName && (
                                    <span style={{ color: 'var(--hy-primary)' }}>
                                      {isEn ? 'To:' : 'برای:'} {notif.targetMemberName}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div
                  className="pt-2 border-t flex items-center justify-between"
                  style={{ borderColor: 'var(--hy-border)' }}
                >
                  <button
                    onClick={() => {
                      setOpenMenu(null);
                      onNavigate('reminders');
                    }}
                    className="text-xs font-bold flex items-center gap-1 cursor-pointer hover:underline"
                    style={{ color: 'var(--hy-primary)' }}
                  >
                    <span>{t.viewAllReminders}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => {
                      setOpenMenu(null);
                      onNavigate('tasks');
                    }}
                    className="text-xs cursor-pointer hover:underline"
                    style={{ color: 'var(--hy-text-muted)' }}
                  >
                    {t.familyTasksLink}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Offline & Sync Queue Button */}
          {onOpenSyncModal && (
            <button
              type="button"
              onClick={onOpenSyncModal}
              title={t.syncBtn}
              className={`hy-hover-item relative flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-xl border cursor-pointer whitespace-nowrap ${
                !isOnline ? 'hy-alert-warning' : ''
              }`}
              style={
                isOnline
                  ? {
                      backgroundColor: 'var(--hy-surface)',
                      borderColor: 'var(--hy-border)',
                      color: 'var(--hy-text-muted)',
                    }
                  : undefined
              }
            >
              {!isOnline ? (
                <WifiOff className="w-3.5 h-3.5" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span className="hidden xl:inline">{!isOnline ? t.offlineMode : t.syncBtn}</span>
              {pendingSyncCount > 0 && (
                <span
                  className="px-1.5 py-0.2 text-[10px] font-bold rounded-full tabular-nums"
                  style={{
                    backgroundColor: 'var(--hy-primary)',
                    color: 'var(--hy-primary-contrast)',
                  }}
                >
                  {toPersianDigits(pendingSyncCount, language)}
                </span>
              )}
            </button>
          )}

          <PWAInstallButton />

          {/* Smart Assistant Quick Button (tablet+ desktop; mobile accesses via bottom bar / dashboard) */}
          <button
            onClick={() => onNavigate('assistant')}
            className="hy-btn-soft hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.smartAssistantBtn}</span>
          </button>

          {/* User Profile Menu */}
          <div
            className={`relative ${isEn ? 'border-l pl-2' : 'border-r pr-2'}`}
            style={{ borderColor: 'var(--hy-border)' }}
            ref={profileMenuRef}
          >
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'profile' ? null : 'profile')}
              className="hy-icon-btn flex items-center gap-1.5 rounded-xl p-1 border border-transparent cursor-pointer"
              title={authSession?.name || t.activeAccount}
            >
              {isEmojiAvatar ? (
                <div
                  className="w-8 h-8 rounded-full border flex items-center justify-center text-base leading-none shrink-0"
                  style={{
                    backgroundColor: 'var(--hy-primary-soft)',
                    borderColor: 'var(--hy-primary-soft-border)',
                  }}
                >
                  {resolvedAvatar}
                </div>
              ) : (
                <img
                  src={resolvedAvatar}
                  alt={authSession?.name || 'کاربر خانه‌یار'}
                  className="w-8 h-8 rounded-full object-cover border shrink-0"
                  style={{ borderColor: 'var(--hy-border-strong)' }}
                />
              )}
              <ChevronDown className="w-3.5 h-3.5 hidden sm:block" style={{ color: 'var(--hy-text-subtle)' }} />
            </button>

            {openMenu === 'profile' && (
              <div
                className={`hy-card fixed inset-x-3 top-14 sm:inset-x-auto sm:top-auto sm:absolute ${popoverAlignClass} sm:mt-2 sm:w-64 max-h-[calc(100dvh-5.5rem)] overflow-y-auto py-2.5 px-3 z-50 space-y-2.5 text-xs shadow-xl`}
              >
                <div
                  className="pb-2 border-b flex items-center gap-2.5"
                  style={{ borderColor: 'var(--hy-border)' }}
                >
                  {isEmojiAvatar ? (
                    <div
                      className="w-9 h-9 rounded-full border flex items-center justify-center text-lg leading-none shrink-0"
                      style={{
                        backgroundColor: 'var(--hy-primary-soft)',
                        borderColor: 'var(--hy-primary-soft-border)',
                      }}
                    >
                      {resolvedAvatar}
                    </div>
                  ) : (
                    <img
                      src={resolvedAvatar}
                      alt={authSession?.name || 'کاربر خانه‌یار'}
                      className="w-9 h-9 rounded-full object-cover border shrink-0"
                      style={{ borderColor: 'var(--hy-border-strong)' }}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold truncate" style={{ color: 'var(--hy-text)' }}>
                      {authSession?.name || currentHome?.ownerName || 'کاربر خانه‌یار'}
                    </div>
                    <div className="text-[11px] font-mono truncate mt-0.5" style={{ color: 'var(--hy-text-subtle)' }} dir="ltr">
                      @{authSession?.username || authSession?.identifier || ''}
                    </div>
                    <div className="text-[10px] font-semibold mt-0.5" style={{ color: 'var(--hy-primary)' }}>
                      {currentHome?.name} · {getRoleTitle(activeRole)}
                    </div>
                  </div>
                </div>

                {onChangeLanguage && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--hy-text-muted)' }}>
                      <Globe className="w-3.5 h-3.5" />
                      <span>{t.languageLabel}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onChangeLanguage('fa');
                          setOpenMenu(null);
                        }}
                        className={`py-1.5 rounded-lg font-semibold border transition-colors cursor-pointer ${
                          language === 'fa' ? 'hy-btn-primary border-transparent' : ''
                        }`}
                        style={
                          language !== 'fa'
                            ? {
                                backgroundColor: 'var(--hy-surface-muted)',
                                borderColor: 'var(--hy-border)',
                                color: 'var(--hy-text)',
                              }
                            : undefined
                        }
                      >
                        فارسی
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeLanguage('en');
                          setOpenMenu(null);
                        }}
                        className={`py-1.5 rounded-lg font-semibold border transition-colors cursor-pointer ${
                          language === 'en' ? 'hy-btn-primary border-transparent' : ''
                        }`}
                        style={
                          language !== 'en'
                            ? {
                                backgroundColor: 'var(--hy-surface-muted)',
                                borderColor: 'var(--hy-border)',
                                color: 'var(--hy-text)',
                              }
                            : undefined
                        }
                      >
                        English
                      </button>
                    </div>
                  </div>
                )}

                {onOpenEditAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenEditAccount();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl font-semibold cursor-pointer hover:bg-[var(--hy-surface-muted)] transition-colors"
                    style={{ color: 'var(--hy-text)' }}
                  >
                    <UserCog className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
                    <span>{isEn ? 'Edit user account' : 'ویرایش حساب کاربری'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onNavigate('settings');
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl font-semibold cursor-pointer hover:bg-[var(--hy-surface-muted)] transition-colors"
                  style={{ color: 'var(--hy-text)' }}
                >
                  <Settings className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
                  <span>{t.settingsBtn}</span>
                </button>

                {isAdminOrOwner && onOpenEditHome && currentHome && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenEditHome(currentHome);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl font-semibold cursor-pointer hover:bg-[var(--hy-surface-muted)] transition-colors"
                    style={{ color: 'var(--hy-text)' }}
                  >
                    <Edit2 className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
                    <span>{isEn ? 'Edit active property' : 'ویرایش مشخصات ملک فعال'}</span>
                  </button>
                )}

                {isAdminOrOwner && onOpenInviteMembers && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenInviteMembers();
                    }}
                    className="hy-btn-soft w-full flex items-center gap-2 px-2.5 py-2 rounded-xl font-semibold cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{t.inviteMembersBtn}</span>
                  </button>
                )}

                {onLogout && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-[var(--hy-danger-text)] hover:bg-[var(--hy-danger-soft)] font-semibold cursor-pointer border-t pt-2 transition-colors"
                    style={{ borderColor: 'var(--hy-border)' }}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t.logoutBtn}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
