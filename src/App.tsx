/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Home,
  NavigationModule,
  NavigationDeepLink,
  Asset,
  MaintenanceIssue,
  PeriodicMaintenanceSchedule,
  FinancialTransaction,
  MonthlyBudget,
  DocumentItem,
  ShoppingItem,
  InventoryItem,
  UtilityService,
  TaskItem,
  ReminderItem,
  InstallmentPlan,
  Vehicle,
  VehicleServiceLog,
  CalendarNote,
  FamilyMember,
  AppNotification,
  AuthSession,
  AppLanguage,
  PanelTheme,
  ThemeMode,
  CustomThemeOverrides,
  NotificationSettings,
  RecurringTemplate,
  SecuritySettings,
} from './types';
import { WifiOff, Clock, LogOut } from 'lucide-react';
import {
  initStorage,
  subscribeToStorage,
  getHomesForSession,
  getActiveHomeId,
  setActiveHomeId,
  getAssetsByHome,
  addAsset,
  updateAsset,
  deleteAsset,
  getMaintenanceByHome,
  addMaintenanceIssue,
  updateMaintenanceIssue,
  deleteMaintenanceIssue,
  getSchedulesByHome,
  addMaintenanceSchedule,
  getTransactionsByHome,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  getBudgetByHome,
  updateBudget,
  getDocumentsByHome,
  addDocument,
  deleteDocument,
  getMembersByHome,
  addFamilyMember,
  updateFamilyMember,
  deleteFamilyMember,
  getShoppingItemsByHome,
  addShoppingItem,
  addShoppingItemsBatch,
  updateShoppingItem,
  purchaseShoppingItem,
  batchRecordScannedPurchases,
  toggleShoppingPurchased,
  deleteShoppingItem,
  getInventoryByHome,
  addInventoryItem,
  updateInventoryItem,
  updateInventoryQuantity,
  deleteInventoryItem,
  getUtilitiesByHome,
  addUtilityService,
  updateUtilityService,
  toggleUtilityPayment,
  deleteUtilityService,
  getTasksByHome,
  addTask,
  updateTask,
  toggleTaskCompleted,
  deleteTask,
  getRemindersByHome,
  addReminder,
  dismissReminder,
  syncReminderToTargetModule,
  getInstallmentsByHome,
  addInstallment,
  updateInstallment,
  deleteInstallment,
  recordInstallmentPayment,
  getVehiclesByHome,
  addVehicle,
  updateVehicle,
  deleteVehicle,
  getVehicleLogsByHome,
  addVehicleLog,
  deleteVehicleLog,
  getCalendarNotesByHome,
  addCalendarNote,
  deleteCalendarNote,
  getNotificationsByHome,
  addNotification,
  ingestIncomingNotification,
  triggerBrowserNotification,
  markNotificationRead,
  markAllNotificationsRead,
  clearNotifications,
  reassignShoppingRecipient,
  resetAllDemoData,
  resolveAdminEmailForWipe,
  getAuthSession,
  logoutAccount,
  getAppLanguage,
  setAppLanguage,
  getAppTheme,
  setAppTheme,
  getAppThemeMode,
  setAppThemeMode,
  getCustomThemeOverrides,
  setCustomThemeOverrides,
  getNotificationSettings,
  setNotificationSettings,
  getSecuritySettings,
  setSecuritySettings,
  STORAGE_KEYS,
  isOnboardingDismissed,
  setOnboardingDismissed,
  getRecurringTemplatesByHome,
  addRecurringTemplate,
  updateRecurringTemplate,
  deleteRecurringTemplate,
  processDueRecurringTemplates,
  syncVehicleAndDocumentAlerts,
  pullServerSyncBundle,
  subscribeToSessionExpired,
  validateServerSession,
  resolveInteractiveSessionRefresh,
  registerMemberAccountByAdmin,
} from './services/storageService';
import { getDaysUntilPersianDate } from './utils/persianDate';
import { toPersianDigits } from './utils/formatters';
import { applyDocumentLanguage, UI_TEXT } from './utils/i18n';
import { applyPanelTheme } from './utils/theme';
import { playNotificationSound } from './utils/notificationSound';
import {
  getAudioAlertConfig,
  playProfileAudioAlert,
  playSequentialAudioAlerts,
} from './utils/customAudioAlert';
import { initFirebaseSync } from './services/firebaseSyncService';
import {
  normalizeMemberName,
  resolveCurrentUserMember,
  isNotificationTargetedToUser,
  isNotificationSentByUser,
  shouldShowSidePopupForUser,
  canUserCompleteTask,
} from './utils/notifications';
import {
  getOfflineSyncSnapshot,
  subscribeToSyncState,
  OfflineSyncSnapshot,
} from './services/offlineSyncService';

import { Header } from './components/common/Header';
import { Sidebar } from './components/common/Sidebar';
import { MobileBottomNav } from './components/common/MobileBottomNav';
import { CreateHomeModal } from './components/common/CreateHomeModal';
import { EditAccountModal } from './components/common/EditAccountModal';
import { DataWipeVerifyModal } from './components/common/DataWipeVerifyModal';
import { OfflineSyncModal } from './components/common/OfflineSyncModal';
import { AuthGate } from './components/common/AuthGate';
import { SideNotificationPopup } from './components/common/SideNotificationPopup';
import { OnboardingTutorialModal } from './components/common/OnboardingTutorialModal';
import { SessionRefreshModal } from './components/common/SessionRefreshModal';
import { FloatingAssistantWidget } from './components/common/FloatingAssistantWidget';
import { SkeletonLoader } from './components/common/SkeletonLoader';

const DashboardModule = lazy(() =>
  import('./components/modules/DashboardModule').then((m) => ({ default: m.DashboardModule }))
);
const AssetsModule = lazy(() =>
  import('./components/modules/AssetsModule').then((m) => ({ default: m.AssetsModule }))
);
const MaintenanceModule = lazy(() =>
  import('./components/modules/MaintenanceModule').then((m) => ({ default: m.MaintenanceModule }))
);
const FinanceModule = lazy(() =>
  import('./components/modules/FinanceModule').then((m) => ({ default: m.FinanceModule }))
);
const InstallmentsModule = lazy(() =>
  import('./components/modules/InstallmentsModule').then((m) => ({ default: m.InstallmentsModule }))
);
const ForecastModule = lazy(() =>
  import('./components/modules/ForecastModule').then((m) => ({ default: m.ForecastModule }))
);
const VehiclesModule = lazy(() =>
  import('./components/modules/VehiclesModule').then((m) => ({ default: m.VehiclesModule }))
);
const DocumentsModule = lazy(() =>
  import('./components/modules/DocumentsModule').then((m) => ({ default: m.DocumentsModule }))
);
const FamilyModule = lazy(() =>
  import('./components/modules/FamilyModule').then((m) => ({ default: m.FamilyModule }))
);
const TasksModule = lazy(() =>
  import('./components/modules/TasksModule').then((m) => ({ default: m.TasksModule }))
);
const ShoppingModule = lazy(() =>
  import('./components/modules/ShoppingModule').then((m) => ({ default: m.ShoppingModule }))
);
const ServicesModule = lazy(() =>
  import('./components/modules/ServicesModule').then((m) => ({ default: m.ServicesModule }))
);
const RemindersModule = lazy(() =>
  import('./components/modules/RemindersModule').then((m) => ({ default: m.RemindersModule }))
);
const AssistantModule = lazy(() =>
  import('./components/modules/AssistantModule').then((m) => ({ default: m.AssistantModule }))
);
const SettingsModule = lazy(() =>
  import('./components/modules/SettingsModule').then((m) => ({ default: m.SettingsModule }))
);

export default function App() {
  const [isInitialized, setIsInitialized] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => getAuthSession());
  const [language, setLanguageState] = useState<AppLanguage>(() => getAppLanguage());
  const [panelTheme, setPanelThemeState] = useState<PanelTheme>(() => getAppTheme());
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => getAppThemeMode());
  const [customTheme, setCustomThemeState] = useState<CustomThemeOverrides>(() =>
    getCustomThemeOverrides()
  );
  const [previewTheme, setPreviewTheme] = useState<PanelTheme | null>(null);
  const [previewThemeMode, setPreviewThemeMode] = useState<ThemeMode | null>(null);
  const [previewCustomTheme, setPreviewCustomTheme] = useState<CustomThemeOverrides | null>(null);
  const [notificationSettings, setNotificationSettingsState] = useState<NotificationSettings>(() =>
    getNotificationSettings()
  );
  const notifSettingsRef = useRef<NotificationSettings>(notificationSettings);
  useEffect(() => {
    notifSettingsRef.current = notificationSettings;
  }, [notificationSettings]);
  const [initialInviteCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('invite')?.trim() || '';
  });
  const [openInviteModalSignal, setOpenInviteModalSignal] = useState(0);
  const [activeModule, setActiveModule] = useState<NavigationModule>('dashboard');
  const [deepLinkTarget, setDeepLinkTarget] = useState<NavigationDeepLink | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCreateHomeModalOpen, setIsCreateHomeModalOpen] = useState(false);
  const [createHomeModalTab, setCreateHomeModalTab] = useState<'create' | 'join'>('create');
  const [joinInviteCode, setJoinInviteCode] = useState('');
  const [editingHome, setEditingHome] = useState<Home | null>(null);
  const [isEditAccountModalOpen, setIsEditAccountModalOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isSessionRefreshOpen, setIsSessionRefreshOpen] = useState(false);
  const [onboardingDismissed, setOnboardingDismissedState] = useState<boolean>(() =>
    isOnboardingDismissed(getAuthSession()?.userId)
  );
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [onboardingStepIndex, setOnboardingStepIndex] = useState(0);
  const shownOnboardingSessionRef = useRef<string | null>(null);
  const [syncSnapshot, setSyncSnapshot] = useState<OfflineSyncSnapshot>(() =>
    getOfflineSyncSnapshot()
  );

  // Storage synced state
  const [homes, setHomes] = useState<Home[]>([]);
  const [currentHome, setCurrentHome] = useState<Home | undefined>(undefined);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [maintenanceIssues, setMaintenanceIssues] = useState<MaintenanceIssue[]>([]);
  const [schedules, setSchedules] = useState<PeriodicMaintenanceSchedule[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [budget, setBudget] = useState<MonthlyBudget | undefined>(undefined);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [utilities, setUtilities] = useState<UtilityService[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [installments, setInstallments] = useState<InstallmentPlan[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleLogs, setVehicleLogs] = useState<VehicleServiceLog[]>([]);
  const [calendarNotes, setCalendarNotes] = useState<CalendarNote[]>([]);
  const [recurringTemplates, setRecurringTemplates] = useState<RecurringTemplate[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [securitySettings, setSecuritySettingsState] = useState<SecuritySettings>(() =>
    getSecuritySettings()
  );
  const [idleWarningRemainingSec, setIdleWarningRemainingSec] = useState<number | null>(null);
  const idleWarningSentRef = useRef<boolean>(false);
  const lastActivityAtRef = useRef<number>(Date.now());
  const [popupNotifications, setPopupNotifications] = useState<AppNotification[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const checkedDueHomeIdsRef = useRef<Set<string>>(new Set());
  const popupTimersRef = useRef<Record<string, number>>({});
  const knownNotifIdsRef = useRef<Set<string> | null>(null);
  const enqueuePopupRef = useRef<((notif: AppNotification, fireSystemNotif: boolean) => void) | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3500);
  };

  const navigateToModule = (
    mod: NavigationModule,
    target?: Omit<NavigationDeepLink, 'module' | 'token'>
  ) => {
    setActiveModule(mod);
    if (target && (target.itemId || target.itemTitle || target.dueDate || target.itemKind)) {
      setDeepLinkTarget({ module: mod, ...target, token: Date.now() });
    } else {
      setDeepLinkTarget(null);
    }
    setIsMobileMenuOpen(false);
    if (typeof window !== 'undefined' && !target) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Reload all records strictly for active authenticated user & home
  const loadActiveHomeData = (explicitSession?: AuthSession | null) => {
    const session = explicitSession !== undefined ? explicitSession : getAuthSession();
    if (!session) {
      setHomes([]);
      setCurrentHome(undefined);
      setAssets([]);
      setMaintenanceIssues([]);
      setSchedules([]);
      setTransactions([]);
      setBudget(undefined);
      setDocuments([]);
      setFamilyMembers([]);
      setShoppingItems([]);
      setInventoryItems([]);
      setUtilities([]);
      setTasks([]);
      setReminders([]);
      setInstallments([]);
      setVehicles([]);
      setVehicleLogs([]);
      setCalendarNotes([]);
      setRecurringTemplates([]);
      setNotifications([]);
      return;
    }

    const userHomes = getHomesForSession(session);
    const activeId = getActiveHomeId();
    const active = userHomes.find((h) => h.id === activeId) || userHomes[0];
    if (active && active.id !== activeId) {
      setActiveHomeId(active.id);
    }

    setHomes(userHomes);
    setCurrentHome(active);

    if (active) {
      setAssets(getAssetsByHome(active.id));
      setMaintenanceIssues(getMaintenanceByHome(active.id));
      setSchedules(getSchedulesByHome(active.id));
      setTransactions(getTransactionsByHome(active.id));
      setBudget(getBudgetByHome(active.id));
      setDocuments(getDocumentsByHome(active.id));
      setFamilyMembers(getMembersByHome(active.id));
      setShoppingItems(getShoppingItemsByHome(active.id));
      setInventoryItems(getInventoryByHome(active.id));
      setUtilities(getUtilitiesByHome(active.id));
      setTasks(getTasksByHome(active.id));
      setReminders(getRemindersByHome(active.id));
      setInstallments(getInstallmentsByHome(active.id));
      setVehicles(getVehiclesByHome(active.id));
      setVehicleLogs(getVehicleLogsByHome(active.id));
      setCalendarNotes(getCalendarNotesByHome(active.id));
      setRecurringTemplates(getRecurringTemplatesByHome(active.id));
      setNotifications(getNotificationsByHome(active.id));
    } else {
      setAssets([]);
      setMaintenanceIssues([]);
      setSchedules([]);
      setTransactions([]);
      setBudget(undefined);
      setDocuments([]);
      setFamilyMembers([]);
      setShoppingItems([]);
      setInventoryItems([]);
      setUtilities([]);
      setTasks([]);
      setReminders([]);
      setInstallments([]);
      setVehicles([]);
      setVehicleLogs([]);
      setCalendarNotes([]);
      setRecurringTemplates([]);
      setNotifications([]);
    }
  };

  useEffect(() => {
    initStorage();
    loadActiveHomeData();
    setAuthSession(getAuthSession());
    setLanguageState(getAppLanguage());
    setIsInitialized(true);

    const unsubscribe = subscribeToStorage(() => {
      loadActiveHomeData();
      setAuthSession(getAuthSession());
      setLanguageState(getAppLanguage());
      setPanelThemeState(getAppTheme());
      setThemeModeState(getAppThemeMode());
      setCustomThemeState(getCustomThemeOverrides());
      setNotificationSettingsState(getNotificationSettings());
      setSecuritySettingsState(getSecuritySettings());
    });
    const unsubscribeSync = subscribeToSyncState(() => {
      setSyncSnapshot(getOfflineSyncSnapshot());
    });
    const unsubscribeFirebase = initFirebaseSync();
    const unsubscribeSessionExpired = subscribeToSessionExpired(() => {
      if (getAuthSession()) {
        setIsSessionRefreshOpen(true);
      }
    });

    const handleCrossTabAuthSync = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEYS.AUTH_SESSION) {
        const nextSession = getAuthSession();
        setAuthSession(nextSession);
        setIsSessionRefreshOpen(false);
        setIdleWarningRemainingSec(null);
        loadActiveHomeData(nextSession);
      } else if (ev.key === STORAGE_KEYS.SECURITY_SETTINGS) {
        setSecuritySettingsState(getSecuritySettings());
      }
    };
    window.addEventListener('storage', handleCrossTabAuthSync);

    if (getAuthSession()) {
      void validateServerSession().then((status) => {
        if (status === 'expired' && getAuthSession()) {
          setIsSessionRefreshOpen(true);
        }
      });
    }

    return () => {
      window.removeEventListener('storage', handleCrossTabAuthSync);
      unsubscribe();
      unsubscribeSync();
      unsubscribeFirebase();
      unsubscribeSessionExpired();
    };
  }, []);

  useEffect(() => {
    applyDocumentLanguage(language);
  }, [language]);

  const effectiveTheme = previewTheme ?? panelTheme;
  const effectiveThemeMode = previewThemeMode ?? themeMode;
  const effectiveCustomTheme = previewCustomTheme ?? customTheme;

  useEffect(() => {
    applyPanelTheme(effectiveTheme, effectiveThemeMode, effectiveCustomTheme);
    if (effectiveThemeMode !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => applyPanelTheme(effectiveTheme, 'system', effectiveCustomTheme);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [effectiveTheme, effectiveThemeMode, effectiveCustomTheme]);

  // Recipient Side Popup & System Notification Listeners (same-tab, cross-tab, and post-login unseen)
  useEffect(() => {
    if (!isInitialized || !authSession || !currentHome) return;

    const currentMemberObj = resolveCurrentUserMember(familyMembers, authSession);
    const activeUserName = authSession.name || currentMemberObj?.name || '';
    const activeMemberId = currentMemberObj?.id;
    const activeRole = currentMemberObj?.role || currentHome.userRole;
    const seenStorageKey = `homeyar_popup_seen_${authSession.userId || normalizeMemberName(activeUserName) || 'guest'}`;

    const getSeenIds = (): Set<string> => {
      try {
        const raw = localStorage.getItem(seenStorageKey);
        return new Set(raw ? (JSON.parse(raw) as string[]) : []);
      } catch {
        return new Set();
      }
    };

    const markSeenId = (id: string) => {
      try {
        const current = Array.from(getSeenIds());
        if (!current.includes(id)) {
          const next = [id, ...current].slice(0, 80);
          localStorage.setItem(seenStorageKey, JSON.stringify(next));
        }
      } catch {
        // Ignore storage errors
      }
    };

    const userMatchOpts = {
      userName: activeUserName,
      memberId: activeMemberId,
      userRole: activeRole,
    };

    const dismissPopup = (id: string) => {
      if (popupTimersRef.current[id]) {
        window.clearTimeout(popupTimersRef.current[id]);
        delete popupTimersRef.current[id];
      }
      setPopupNotifications((prev) => prev.filter((p) => p.id !== id));
    };

    const enqueuePopup = (notif: AppNotification, fireSystemNotif: boolean) => {
      if (!notif || notif.homeId !== currentHome.id) return;
      if (!shouldShowSidePopupForUser(notif, userMatchOpts)) return;

      const seen = getSeenIds();
      if (seen.has(notif.id)) return;
      markSeenId(notif.id);

      setPopupNotifications((prev) => {
        if (prev.some((p) => p.id === notif.id)) return prev;
        return [notif, ...prev].slice(0, 3);
      });

      if (popupTimersRef.current[notif.id]) {
        window.clearTimeout(popupTimersRef.current[notif.id]);
      }
      popupTimersRef.current[notif.id] = window.setTimeout(() => {
        dismissPopup(notif.id);
      }, 4500);

      if (fireSystemNotif) {
        const fallbackTargetMod: NavigationModule | undefined =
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
                      : undefined);

        triggerBrowserNotification(notif.title, notif.message, {
          tag: notif.id,
          data: {
            module: fallbackTargetMod,
            itemId: notif.targetItemId,
            itemTitle: notif.title,
          },
        });

        if (typeof document !== 'undefined' && document.hidden) {
          const prevTitle = document.title;
          document.title = `🔔 ${notif.title}`;
          const restoreTitle = () => {
            if (!document.hidden) {
              document.title = prevTitle;
              document.removeEventListener('visibilitychange', restoreTitle);
            }
          };
          document.addEventListener('visibilitychange', restoreTitle);
        }

        const currentNotifSettings = notifSettingsRef.current;
        if (currentNotifSettings.soundEnabled && currentNotifSettings.tone !== 'none') {
          const audioCfg = getAudioAlertConfig(currentHome.id);
          if (
            (notif.type === 'bill_due' || notif.targetModule === 'services') &&
            audioCfg.billsMode === 'custom'
          ) {
            void playProfileAudioAlert({
              homeId: currentHome.id,
              scope: 'bills',
              itemId: notif.targetItemId,
            });
          } else if (
            notif.targetModule === 'installments' &&
            audioCfg.installmentsMode === 'custom'
          ) {
            void playProfileAudioAlert({
              homeId: currentHome.id,
              scope: 'installments',
              itemId: notif.targetItemId,
            });
          } else {
            playNotificationSound(currentNotifSettings.tone);
          }
        }
      }
    };

    enqueuePopupRef.current = enqueuePopup;

    // Check unseen targeted notifications when this user logs in or switches account
    const existingForHome = getNotificationsByHome(currentHome.id);
    const unseenForMe = existingForHome.filter(
      (n) => !getSeenIds().has(n.id) && shouldShowSidePopupForUser(n, userMatchOpts)
    );
    unseenForMe.slice(0, 2).forEach((n) => enqueuePopup(n, false));

    const handleCustomNotif = (e: Event) => {
      const detail = (e as CustomEvent<AppNotification>).detail;
      if (detail && shouldShowSidePopupForUser(detail, userMatchOpts)) {
        const sentByOther = !isNotificationSentByUser(detail, activeUserName);
        enqueuePopup(
          detail,
          sentByOther || detail.type === 'shopping_list' || detail.type === 'task_assigned'
        );
      }
    };

    let bc: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        bc = new BroadcastChannel('homeyar_notifications');
        bc.onmessage = (ev) => {
          const incoming = ev.data as AppNotification;
          if (incoming && incoming.id) {
            ingestIncomingNotification(incoming);
            loadActiveHomeData();
            enqueuePopup(incoming, true);
          }
        };
      } catch {
        bc = null;
      }
    }

    let sse: EventSource | null = null;
    if (typeof window !== 'undefined' && 'EventSource' in window && authSession.token) {
      try {
        sse = new EventSource(
          `/api/notifications/stream?homeId=${encodeURIComponent(currentHome.id)}&token=${encodeURIComponent(authSession.token)}`
        );
        sse.addEventListener('notification', (ev) => {
          try {
            const incoming = JSON.parse((ev as MessageEvent).data) as AppNotification;
            if (incoming && incoming.id && incoming.homeId === currentHome.id) {
              ingestIncomingNotification(incoming);
              loadActiveHomeData();
              enqueuePopup(incoming, true);
            }
          } catch {
            // Ignore malformed SSE payload
          }
        });
        sse.addEventListener('home_sync', (ev) => {
          try {
            const payload = JSON.parse((ev as MessageEvent).data) as {
              homeId?: string;
              updatedByUserId?: string;
            };
            if (
              payload?.homeId === currentHome.id &&
              payload.updatedByUserId &&
              payload.updatedByUserId !== authSession.userId
            ) {
              void pullServerSyncBundle();
            }
          } catch {
            // Ignore malformed home_sync payload
          }
        });
      } catch {
        sse = null;
      }
    }

    const handleStorageEvent = (ev: StorageEvent) => {
      if (ev.key === 'homeyar_notifications' && ev.newValue) {
        try {
          const parsed = JSON.parse(ev.newValue) as AppNotification[];
          loadActiveHomeData();
          const latest = parsed.find(
            (n) =>
              n.homeId === currentHome.id &&
              !getSeenIds().has(n.id) &&
              isNotificationTargetedToUser(n, userMatchOpts) &&
              shouldShowSidePopupForUser(n, userMatchOpts)
          );
          if (latest) enqueuePopup(latest, true);
        } catch {
          // Ignore malformed event
        }
      }
    };

    const handleNotifNavigateEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        module?: NavigationModule;
        itemId?: string;
        itemTitle?: string;
      }>).detail;
      if (detail?.module) {
        navigateToModule(detail.module, {
          itemId: detail.itemId,
          itemTitle: detail.itemTitle,
        });
      }
    };

    const handleSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'NOTIFICATION_CLICKED' && ev.data?.module) {
        navigateToModule(ev.data.module as NavigationModule, {
          itemId: ev.data.itemId,
          itemTitle: ev.data.itemTitle,
        });
      }
    };

    window.addEventListener('homeyar:notification', handleCustomNotif);
    window.addEventListener('storage', handleStorageEvent);
    window.addEventListener('homeyar:navigate-from-notif', handleNotifNavigateEvent);
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
    }

    return () => {
      enqueuePopupRef.current = null;
      window.removeEventListener('homeyar:notification', handleCustomNotif);
      window.removeEventListener('storage', handleStorageEvent);
      window.removeEventListener('homeyar:navigate-from-notif', handleNotifNavigateEvent);
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
      if (bc) bc.close();
      if (sse) sse.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized, authSession?.userId, authSession?.name, authSession?.token, currentHome?.id, familyMembers]);

  // Reset known notification IDs on home or user switch
  useEffect(() => {
    knownNotifIdsRef.current = null;
  }, [currentHome?.id, authSession?.userId]);

  // Fire Chrome/system popup whenever a brand-new notification arrives via storage or Firestore sync
  useEffect(() => {
    if (!isInitialized || !authSession || !currentHome) return;
    if (knownNotifIdsRef.current === null) {
      knownNotifIdsRef.current = new Set(notifications.map((n) => n.id));
      return;
    }
    const newlyArrived = notifications.filter((n) => !knownNotifIdsRef.current!.has(n.id));
    if (newlyArrived.length === 0) return;
    newlyArrived.forEach((n) => {
      knownNotifIdsRef.current!.add(n.id);
      enqueuePopupRef.current?.(n, true);
    });
  }, [isInitialized, authSession, currentHome, notifications]);

  // Automatic Manager Due-Date & Warranty Expiry Notifications (once per home per session)
  useEffect(() => {
    if (!isInitialized || !currentHome) return;
    if (checkedDueHomeIdsRef.current.has(currentHome.id)) return;
    checkedDueHomeIdsRef.current.add(currentHome.id);

    const dueBills = utilities.filter(
      (u) => u.paymentStatus !== 'paid' && getDaysUntilPersianDate(u.dueDate) <= 3
    );
    const dueInstallments = installments.filter(
      (inst) => inst.status === 'active' && getDaysUntilPersianDate(inst.nextDueDate) <= 3
    );
    const dueTasks = tasks.filter(
      (t) => !t.isCompleted && getDaysUntilPersianDate(t.dueDate) <= 1
    );
    const dueSchedules = schedules.filter(
      (s) => getDaysUntilPersianDate(s.nextDueDate) <= 3
    );

    const totalDue = dueBills.length + dueInstallments.length + dueTasks.length + dueSchedules.length;
    if (totalDue > 0) {
      const managers = familyMembers
        .filter((m) => m.role === 'owner' || m.role === 'admin')
        .map((m) => m.name);
      const managerTarget = managers.length > 0 ? managers.join('، ') : 'مدیر خانه';

      addNotification({
        homeId: currentHome.id,
        title: `پیام به مدیر: ${toPersianDigits(totalDue)} مورد در موعد سررسید`,
        message: `${toPersianDigits(dueBills.length)} قبض، ${toPersianDigits(dueInstallments.length)} قسط، ${toPersianDigits(dueTasks.length)} وظیفه و ${toPersianDigits(dueSchedules.length)} سرویس دوره‌ای نزدیک سررسید هستند. از بخش یادآورها می‌توانید شخص مسئول دریافت نوتیف را تعیین کنید.`,
        targetMemberName: managerTarget,
        type: 'due_alert',
      });

      const audioCfg = getAudioAlertConfig(currentHome.id);
      if (
        audioCfg.autoPlayOnDueLogin &&
        notifSettingsRef.current.soundEnabled &&
        notifSettingsRef.current.tone !== 'none'
      ) {
        const audioQueue: Array<{ scope: 'bills' | 'installments'; itemId?: string }> = [];
        if (dueBills.length > 0 && audioCfg.billsMode === 'custom') {
          audioQueue.push({ scope: 'bills', itemId: dueBills[0].id });
        }
        if (dueInstallments.length > 0 && audioCfg.installmentsMode === 'custom') {
          audioQueue.push({ scope: 'installments', itemId: dueInstallments[0].id });
        }
        if (audioQueue.length > 0) {
          playSequentialAudioAlerts(currentHome.id, audioQueue);
        }
      }
    }

    const expiringAssets = assets.filter((a) => {
      if (!a.warrantyExpiryDate) return false;
      const daysLeft = getDaysUntilPersianDate(a.warrantyExpiryDate);
      return daysLeft !== null && daysLeft <= 30;
    });

    if (expiringAssets.length > 0) {
      const assetListText = expiringAssets
        .slice(0, 3)
        .map((a) => `${a.name} (${a.warrantyExpiryDate})`)
        .join('، ');
      addNotification({
        homeId: currentHome.id,
        title: `هشدار گارانتی: ${toPersianDigits(expiringAssets.length)} وسیله نزدیک به انقضا`,
        message: `گارانتی لوازم زیر به پایان رسیده یا کمتر از ۳۰ روز اعتبار دارد: ${assetListText}`,
        type: 'warranty_alert',
      });
    }

    const recRes = processDueRecurringTemplates(currentHome.id);
    if (recRes.generatedBills > 0 || recRes.generatedExpenses > 0) {
      loadActiveHomeData();
      showToast(
        `${toPersianDigits(recRes.generatedBills + recRes.generatedExpenses)} مورد هزینه/قبض تکرارشونده ماه جاری به‌صورت خودکار ایجاد شد.`
      );
    }
    syncVehicleAndDocumentAlerts(currentHome.id);
  }, [isInitialized, currentHome, utilities, installments, tasks, schedules, assets, familyMembers]);

  const handleSelectHome = (homeId: string) => {
    setActiveHomeId(homeId);
    loadActiveHomeData();
  };

  const handleResetData = () => {
    checkedDueHomeIdsRef.current.clear();
    resetAllDemoData();
    loadActiveHomeData();
    setIsResetConfirmOpen(false);
    showToast(
      language === 'en'
        ? 'All data cleared after email verification.'
        : 'تمامی داده‌ها پس از تایید ایمیل پاک‌سازی و پنل با موفقیت بازنشانی شد.'
    );
  };

  const handleChangeLanguage = (nextLang: AppLanguage) => {
    setAppLanguage(nextLang);
    setLanguageState(nextLang);
    applyDocumentLanguage(nextLang);
  };

  const handleApplyThemeAndMode = (
    nextTheme: PanelTheme,
    nextMode: ThemeMode,
    nextCustom?: CustomThemeOverrides
  ) => {
    setPreviewTheme(null);
    setPreviewThemeMode(null);
    setPreviewCustomTheme(null);
    setAppTheme(nextTheme);
    setAppThemeMode(nextMode);
    setPanelThemeState(nextTheme);
    setThemeModeState(nextMode);
    if (nextCustom !== undefined) {
      setCustomThemeOverrides(nextCustom);
      setCustomThemeState(nextCustom);
    }
  };

  const handleResetCustomTheme = () => {
    setPreviewCustomTheme(null);
    setCustomThemeOverrides({});
    setCustomThemeState({});
  };

  const handleUpdateNotificationSettings = (next: NotificationSettings) => {
    setNotificationSettings(next);
    setNotificationSettingsState(next);
  };

  const handleUpdateSecuritySettings = (next: SecuritySettings) => {
    setSecuritySettings(next);
    setSecuritySettingsState(next);
    lastActivityAtRef.current = Date.now();
    idleWarningSentRef.current = false;
    setIdleWarningRemainingSec(null);
  };

  const handleLogout = (reason?: 'idle') => {
    Object.values(popupTimersRef.current).forEach((timerId) => {
      window.clearTimeout(timerId);
    });
    popupTimersRef.current = {};
    setPopupNotifications([]);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage(null);
    setIsSessionRefreshOpen(false);
    setIdleWarningRemainingSec(null);
    idleWarningSentRef.current = false;
    resolveInteractiveSessionRefresh(null);
    shownOnboardingSessionRef.current = null;
    knownNotifIdsRef.current = null;
    checkedDueHomeIdsRef.current.clear();
    setIsOnboardingOpen(false);
    logoutAccount();
    setAuthSession(null);
    loadActiveHomeData(null);
    if (reason === 'idle') {
      showToast(
        language === 'en'
          ? 'Signed out automatically due to inactivity.'
          : 'به دلیل عدم فعالیت، به صورت خودکار از برنامه خارج شدید.'
      );
    }
  };

  // Inactivity Auto-Logout Engine with Pre-Logout Notification & Countdown Prompt
  useEffect(() => {
    if (!isInitialized || !authSession || securitySettings.idleLogoutMinutes <= 0) {
      setIdleWarningRemainingSec(null);
      idleWarningSentRef.current = false;
      return;
    }

    const totalIdleMs = securitySettings.idleLogoutMinutes * 60 * 1000;
    const warningLeadMs = Math.min(
      Math.max(10_000, securitySettings.idleWarningSeconds * 1000),
      Math.max(10_000, Math.floor(totalIdleMs * 0.5))
    );
    lastActivityAtRef.current = Date.now();
    idleWarningSentRef.current = false;

    const recordActivity = (forceClearWarning = false) => {
      // Once the warning modal is visible, let the user explicitly acknowledge OR interact intentionally
      if (idleWarningSentRef.current && !forceClearWarning) return;
      lastActivityAtRef.current = Date.now();
      if (idleWarningSentRef.current) {
        idleWarningSentRef.current = false;
        setIdleWarningRemainingSec(null);
      }
    };

    let lastMouseMark = 0;
    const handlePointerOrKey = () => recordActivity(false);
    const handleMouseMove = () => {
      const now = Date.now();
      if (now - lastMouseMark >= 1200) {
        lastMouseMark = now;
        recordActivity(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerOrKey, { passive: true });
    window.addEventListener('keydown', handlePointerOrKey, { passive: true });
    window.addEventListener('touchstart', handlePointerOrKey, { passive: true });
    window.addEventListener('scroll', handleMouseMove, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    const intervalId = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityAtRef.current;
      const remainingMs = totalIdleMs - elapsed;

      if (remainingMs <= 0) {
        window.clearInterval(intervalId);
        if (currentHome) {
          addNotification({
            homeId: currentHome.id,
            title: language === 'en' ? 'Signed out due to inactivity' : 'خروج خودکار به دلیل عدم فعالیت',
            message:
              language === 'en'
                ? `Your session ended automatically after ${securitySettings.idleLogoutMinutes} minutes of inactivity.`
                : `پس از ${toPersianDigits(securitySettings.idleLogoutMinutes)} دقیقه عدم فعالیت، خروج خودکار انجام شد.`,
            type: 'system',
            targetMemberId: activeMember?.id,
            targetMemberName: activeUserDisplayName || authSession.name,
          });
        }
        handleLogout('idle');
        return;
      }

      if (remainingMs <= warningLeadMs) {
        const secs = Math.max(1, Math.ceil(remainingMs / 1000));
        setIdleWarningRemainingSec(secs);
        if (!idleWarningSentRef.current) {
          idleWarningSentRef.current = true;
          if (currentHome) {
            addNotification({
              homeId: currentHome.id,
              title:
                language === 'en'
                  ? 'Inactivity auto-logout warning'
                  : 'هشدار خروج خودکار از برنامه',
              message:
                language === 'en'
                  ? `You will be signed out in ${secs} seconds due to inactivity unless you confirm to stay.`
                  : `به دلیل عدم استفاده، تا ${toPersianDigits(secs)} ثانیه دیگر به صورت خودکار از برنامه خارج می‌شوید.`,
              type: 'due_alert',
              targetMemberId: activeMember?.id,
              targetMemberName: activeUserDisplayName || authSession.name,
            });
          } else {
            triggerBrowserNotification(
              language === 'en' ? 'HomeYar Auto-Logout Warning' : 'هشدار خروج خودکار خانه‌یار',
              language === 'en'
                ? `Signing out in ${secs} seconds due to inactivity.`
                : `تا ${toPersianDigits(secs)} ثانیه دیگر از برنامه خارج می‌شوید.`
            );
          }
        }
      } else if (idleWarningRemainingSec !== null) {
        setIdleWarningRemainingSec(null);
      }
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('pointerdown', handlePointerOrKey);
      window.removeEventListener('keydown', handlePointerOrKey);
      window.removeEventListener('touchstart', handlePointerOrKey);
      window.removeEventListener('scroll', handleMouseMove);
      window.removeEventListener('mousemove', handleMouseMove);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isInitialized,
    authSession?.userId,
    securitySettings.idleLogoutMinutes,
    securitySettings.idleWarningSeconds,
    currentHome?.id,
    language,
  ]);

  useEffect(() => {
    if (!isInitialized || !authSession || !currentHome) return;
    const dismissed = isOnboardingDismissed(authSession.userId);
    setOnboardingDismissedState(dismissed);
    const sessionKey = `${authSession.userId}:${authSession.loggedInAt}`;
    if (!dismissed && shownOnboardingSessionRef.current !== sessionKey) {
      shownOnboardingSessionRef.current = sessionKey;
      setOnboardingStepIndex(0);
      setIsOnboardingOpen(true);
    }
  }, [isInitialized, authSession, currentHome]);

  useEffect(() => {
    if (!isInitialized || !authSession || !initialInviteCode) return;
    setEditingHome(null);
    setJoinInviteCode(initialInviteCode);
    setCreateHomeModalTab('join');
    setIsCreateHomeModalOpen(true);
    if (typeof window !== 'undefined' && window.location.search.includes('invite=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [isInitialized, authSession, initialInviteCode]);

  if (!isInitialized) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--hy-bg)] text-[var(--hy-text-muted)] text-sm">
        در حال بارگذاری اطلاعات خانه‌یار...
      </div>
    );
  }

  if (!authSession) {
    return (
      <AuthGate
        initialInviteCode={initialInviteCode}
        initialLanguage={language}
        onAuthenticated={(session) => {
          setIsSessionRefreshOpen(false);
          setIdleWarningRemainingSec(null);
          idleWarningSentRef.current = false;
          resolveInteractiveSessionRefresh(session.token || null);
          setAuthSession(session);
          setLanguageState(session.language);
          applyDocumentLanguage(session.language);
          loadActiveHomeData(session);
          if (typeof window !== 'undefined' && window.location.search.includes('invite=')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
          showToast(
            session.language === 'en'
              ? `Welcome to HomeYar, ${session.name}!`
              : `خوش آمدید ${session.name}! ورود به خانه‌یار با موفقیت انجام شد.`
          );
        }}
      />
    );
  }

  if (!currentHome) {
    return (
      <div
        dir={language === 'en' ? 'ltr' : 'rtl'}
        className="min-h-dvh flex items-center justify-center p-6 bg-[var(--hy-bg)] text-[var(--hy-text)]"
      >
        <div className="hy-card max-w-md w-full p-6 rounded-2xl text-center space-y-4">
          <h2 className="text-base font-bold">
            {language === 'en' ? 'No home created yet' : 'هنوز هیچ ملکی ثبت نشده است'}
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
            {language === 'en'
              ? 'Create your first home or join an existing family home using an invite code.'
              : 'برای شروع استفاده از پنل خانه‌یار، اولین ملک خود را بسازید یا با کد دعوت به خانه خانواده بپیوندید.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                setEditingHome(null);
                setJoinInviteCode('');
                setCreateHomeModalTab('create');
                setIsCreateHomeModalOpen(true);
              }}
              className="hy-btn-primary px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              {language === 'en' ? 'Create My First Home' : '+ ایجاد اولین خانه من'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingHome(null);
                setJoinInviteCode(initialInviteCode || '');
                setCreateHomeModalTab('join');
                setIsCreateHomeModalOpen(true);
              }}
              className="hy-btn-soft px-4 py-2.5 rounded-xl text-xs font-semibold border border-[var(--hy-primary-soft-border)] cursor-pointer"
            >
              {language === 'en' ? 'Join with Invite Code' : 'پیوستن با کد دعوت'}
            </button>
            <button
              type="button"
              onClick={() => handleLogout()}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] cursor-pointer"
            >
              {language === 'en' ? 'Sign Out' : 'خروج'}
            </button>
          </div>
        </div>

        <CreateHomeModal
          isOpen={isCreateHomeModalOpen}
          onClose={() => {
            setIsCreateHomeModalOpen(false);
            setEditingHome(null);
          }}
          editingHome={editingHome}
          canDelete={false}
          initialTab={createHomeModalTab}
          initialInviteCode={joinInviteCode}
          onHomeCreated={(newHome) => {
            handleSelectHome(newHome.id);
            showToast(`ملک «${newHome.name}» با موفقیت ثبت شد.`);
          }}
          onHomeJoined={(inv) => {
            handleSelectHome(inv.homeId);
            showToast(`با موفقیت به خانه «${inv.homeName}» پیوستید.`);
          }}
          onHomeUpdated={(updated) => {
            loadActiveHomeData();
            showToast(`مشخصات ملک «${updated.name}» به‌روزرسانی شد.`);
          }}
          onHomeDeleted={() => {
            loadActiveHomeData();
          }}
        />
      </div>
    );
  }

  // Header and Sidebar counts & active user avatar
  const unreadRemindersCount = reminders.length;
  const openTasksCount = tasks.filter((t) => !t.isCompleted).length;
  const pendingShoppingCount = shoppingItems.filter((s) => !s.isPurchased).length;
  const pendingRepairsCount = maintenanceIssues.filter(
    (m) => m.status !== 'completed' && m.status !== 'cancelled'
  ).length;

  const activeMember = resolveCurrentUserMember(familyMembers, authSession);
  const effectiveUserRole = activeMember?.role || currentHome.userRole;
  const activeUserDisplayName = authSession?.name || activeMember?.name || currentHome.ownerName;
  const isEffectiveAdminOrOwner =
    effectiveUserRole === 'owner' || effectiveUserRole === 'admin';

  const handleGuardedToggleTask = (id: string) => {
    const target = tasks.find((t) => t.id === id);
    if (!target) return;
    const userCanComplete = canUserCompleteTask(target, {
      memberId: activeMember?.id,
      userName: activeUserDisplayName,
    });
    if (!target.isCompleted && !userCanComplete) {
      showToast(
        `امکان زدن «انجام شد» فقط برای شخص مسئول (${target.assignedToMemberName}) مجاز است.`
      );
      return;
    }
    if (target.isCompleted && !userCanComplete && !isEffectiveAdminOrOwner) {
      showToast('امکان بازگردانی این وظیفه فقط برای شخص مسئول یا مدیر خانه مجاز است.');
      return;
    }
    toggleTaskCompleted(id);
    if (!target.isCompleted) {
      showToast(
        `وظیفه «${target.title}» تکمیل شد و به آرشیو کارهای انجام شده منتقل گردید.`
      );
    }
  };

  const handleOpenResetConfirm = () => {
    if (!isEffectiveAdminOrOwner) {
      showToast(
        language === 'en'
          ? 'Only the home owner or manager can wipe data.'
          : 'پاک‌سازی کامل داده‌ها فقط برای مالک یا مدیر خانه مجاز است.'
      );
      return;
    }
    setIsResetConfirmOpen(true);
  };

  return (
    <div
      dir={language === 'en' ? 'ltr' : 'rtl'}
      className="min-h-dvh flex bg-[var(--hy-bg)] text-[var(--hy-text)] font-sans transition-colors duration-200 overflow-x-clip"
    >
      {/* 1. Sidebar Navigation */}
      <Sidebar
        activeModule={activeModule}
        onNavigate={navigateToModule}
        isOpenMobile={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        remindersCount={unreadRemindersCount}
        openTasksCount={openTasksCount}
        pendingShoppingCount={pendingShoppingCount}
        pendingRepairsCount={pendingRepairsCount}
        onResetData={handleOpenResetConfirm}
        language={language}
      />

      {/* 2. Main Content Canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <Header
          currentHome={currentHome}
          homes={homes}
          onSelectHome={handleSelectHome}
          onOpenCreateHome={() => {
            if (!isEffectiveAdminOrOwner && homes.length > 0) {
              showToast('افزودن ملک جدید فقط توسط مدیر یا مالک امکان‌پذیر است.');
              return;
            }
            setEditingHome(null);
            setJoinInviteCode('');
            setCreateHomeModalTab('create');
            setIsCreateHomeModalOpen(true);
          }}
          onOpenJoinByInvite={() => {
            setEditingHome(null);
            setJoinInviteCode('');
            setCreateHomeModalTab('join');
            setIsCreateHomeModalOpen(true);
          }}
          onOpenEditHome={(homeToEdit) => {
            if (!isEffectiveAdminOrOwner) {
              showToast('ویرایش مشخصات ملک فقط توسط مدیر یا مالک امکان‌پذیر است.');
              return;
            }
            setEditingHome(homeToEdit);
            setIsCreateHomeModalOpen(true);
          }}
          activeModule={activeModule}
          onNavigate={navigateToModule}
          unreadRemindersCount={unreadRemindersCount}
          notifications={notifications}
          onMarkNotificationRead={(id) => {
            markNotificationRead(id);
            if (currentHome) setNotifications(getNotificationsByHome(currentHome.id));
          }}
          onMarkAllNotificationsRead={() => {
            if (currentHome) {
              markAllNotificationsRead(currentHome.id);
              setNotifications(getNotificationsByHome(currentHome.id));
            }
          }}
          onClearNotifications={() => {
            if (currentHome) clearNotifications(currentHome.id);
            setNotifications([]);
          }}
          onToggleMobileMenu={() => setIsMobileMenuOpen(true)}
          onResetData={handleOpenResetConfirm}
          isOnline={syncSnapshot.isOnline}
          pendingSyncCount={syncSnapshot.pendingCount}
          onOpenSyncModal={() => setIsSyncModalOpen(true)}
          authSession={authSession}
          currentMemberAvatar={activeMember?.avatar}
          currentMemberId={activeMember?.id}
          currentUserRole={effectiveUserRole}
          language={language}
          onChangeLanguage={handleChangeLanguage}
          onLogout={handleLogout}
          onOpenInviteMembers={() => {
            setActiveModule('family');
            setOpenInviteModalSignal((n) => n + 1);
          }}
          onOpenEditAccount={() => setIsEditAccountModalOpen(true)}
        />

        {/* In-App Toast Alert for Task Completion */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              key="app-toast"
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="hy-toast fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-xl flex items-center gap-2.5 text-xs"
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--hy-success)' }}
                aria-hidden="true"
              />
              <span className="font-medium leading-snug">{toastMessage}</span>
              <button
                onClick={() => setToastMessage(null)}
                className="opacity-70 hover:opacity-100 font-bold cursor-pointer px-1"
                aria-label="بستن"
              >
                ×
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Viewport Content */}
        <main className="p-3.5 sm:p-6 lg:p-8 pb-24 sm:pb-24 lg:pb-8 max-w-7xl w-full mx-auto grow overflow-x-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeModule}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              <Suspense fallback={<SkeletonLoader variant="page" />}>
          {activeModule === 'dashboard' && (
            <DashboardModule
              currentHome={currentHome}
              assets={assets}
              maintenanceIssues={maintenanceIssues}
              transactions={transactions}
              budget={budget}
              utilities={utilities}
              tasks={tasks}
              reminders={reminders}
              schedules={schedules}
              installments={installments}
              vehicles={vehicles}
              documents={documents}
              calendarNotes={calendarNotes}
              shoppingItems={shoppingItems}
              inventoryItems={inventoryItems}
              familyMembers={familyMembers}
              notifications={notifications}
              authSession={authSession}
              currentMemberId={activeMember?.id}
              currentMemberAvatar={activeMember?.avatar}
              currentUserRole={effectiveUserRole}
              language={language}
              onNavigate={navigateToModule}
              onToggleTask={handleGuardedToggleTask}
              onToggleUtility={(id) => toggleUtilityPayment(id)}
              onToggleShopping={(id) => toggleShoppingPurchased(id)}
              onAddCalendarNote={(note) => {
                addCalendarNote({
                  homeId: currentHome.id,
                  ...note,
                  authorName: activeUserDisplayName,
                });
                showToast('یادداشت در تقویم ذخیره شد.');
              }}
              onDeleteCalendarNote={(noteId) => {
                deleteCalendarNote(noteId);
                showToast('یادداشت از تقویم حذف شد.');
              }}
              onOpenAddModal={(type) => {
                if (type === 'asset') navigateToModule('assets');
                else if (type === 'maintenance') navigateToModule('maintenance');
                else if (type === 'transaction') navigateToModule('finance');
                else if (type === 'shopping') navigateToModule('shopping');
              }}
              onEditHome={(homeToEdit) => {
                if (!isEffectiveAdminOrOwner) return;
                setEditingHome(homeToEdit);
                setIsCreateHomeModalOpen(true);
              }}
              onApplySuggestedBudget={(suggestedAmount, nextMonthLabel) => {
                if (!isEffectiveAdminOrOwner || suggestedAmount <= 0) return;
                if (budget) {
                  updateBudget({
                    ...budget,
                    totalAllocated: suggestedAmount,
                  });
                } else {
                  updateBudget({
                    id: `bgt_${currentHome.id}_${Date.now()}`,
                    homeId: currentHome.id,
                    month: nextMonthLabel,
                    totalAllocated: suggestedAmount,
                    spentAmount: 0,
                  });
                }
                showToast(
                  `بودجه پیشنهادی (${toPersianDigits(suggestedAmount.toLocaleString())} تومان) برای ${nextMonthLabel} اعمال شد.`
                );
              }}
            />
          )}

          {activeModule === 'assets' && (
            <AssetsModule
              homeId={currentHome.id}
              assets={assets}
              maintenanceIssues={maintenanceIssues}
              documents={documents}
              currentUserRole={effectiveUserRole}
              focusTarget={deepLinkTarget}
              onAddAsset={(newA) => {
                const res = addAsset(newA);
                if (res.createdIssue) {
                  showToast(`دستگاه «${res.asset.name}» ثبت و به‌صورت خودکار به بخش تعمیرات ارسال شد.`);
                }
                const daysLeft = res.asset.warrantyExpiryDate
                  ? getDaysUntilPersianDate(res.asset.warrantyExpiryDate)
                  : null;
                if (daysLeft !== null && daysLeft <= 30) {
                  addNotification({
                    homeId: currentHome.id,
                    title:
                      daysLeft < 0
                        ? `انقضای گارانتی: ${res.asset.name}`
                        : `نزدیکی انقضای گارانتی: ${res.asset.name}`,
                    message:
                      daysLeft < 0
                        ? `گارانتی «${res.asset.name}» در تاریخ ${res.asset.warrantyExpiryDate} به پایان رسیده است.`
                        : `تنها ${toPersianDigits(daysLeft)} روز تا پایان گارانتی «${res.asset.name}» باقی مانده است.`,
                    type: 'warranty_alert',
                  });
                }
              }}
              onUpdateAsset={(updated) => {
                const res = updateAsset(updated);
                if (res.createdIssue) {
                  showToast(`دستگاه «${updated.name}» به بخش تعمیرات و نگهداری ارسال شد.`);
                } else {
                  showToast(`اطلاعات «${updated.name}» به‌روزرسانی شد.`);
                }
              }}
              onDeleteAsset={(id) => deleteAsset(id)}
            />
          )}

          {activeModule === 'maintenance' && (
            <MaintenanceModule
              homeId={currentHome.id}
              maintenanceIssues={maintenanceIssues}
              schedules={schedules}
              assets={assets}
              currentUserRole={effectiveUserRole}
              focusTarget={deepLinkTarget}
              onAddIssue={(issue) => addMaintenanceIssue(issue)}
              onUpdateIssue={(updated) => updateMaintenanceIssue(updated)}
              onDeleteIssue={(id) => deleteMaintenanceIssue(id)}
              onAddSchedule={(sched) => addMaintenanceSchedule(sched)}
            />
          )}

          {activeModule === 'finance' && (
            <FinanceModule
              homeId={currentHome.id}
              transactions={transactions}
              budget={budget}
              familyMembers={familyMembers}
              assets={assets}
              installments={installments}
              recurringTemplates={recurringTemplates}
              currentUserRole={effectiveUserRole}
              onAddTransaction={(trx) => addTransaction(trx)}
              onUpdateTransaction={(trx) => {
                updateTransaction(trx);
                showToast('تغییرات تراکنش مالی ذخیره شد.');
              }}
              onDeleteTransaction={(id) => deleteTransaction(id)}
              onUpdateBudget={(bgt) => {
                updateBudget(bgt);
                showToast('سقف بودجه ماهانه ذخیره شد.');
              }}
              onAddRecurringTemplate={(tpl) => {
                addRecurringTemplate(tpl);
                showToast(`الگوی تکرارشونده «${tpl.title}» ثبت شد.`);
              }}
              onToggleRecurringTemplate={(tpl) => updateRecurringTemplate(tpl)}
              onDeleteRecurringTemplate={(id) => deleteRecurringTemplate(id)}
              onGenerateRecurringNow={() => {
                const res = processDueRecurringTemplates(currentHome.id, { forceCurrentMonth: true });
                loadActiveHomeData();
                const total = res.generatedBills + res.generatedExpenses;
                showToast(
                  total > 0
                    ? `${toPersianDigits(total)} مورد هزینه/قبض ماه جاری از الگوهای فعال تولید شد.`
                    : 'تمامی الگوهای فعال این ماه قبلاً تولید شده‌اند.'
                );
              }}
            />
          )}

          {activeModule === 'installments' && (
            <InstallmentsModule
              homeId={currentHome.id}
              installments={installments}
              utilities={utilities}
              currentUserRole={effectiveUserRole}
              currentUserName={activeUserDisplayName}
              language={language}
              focusTarget={deepLinkTarget}
              onAddInstallment={(plan) => {
                addInstallment(plan);
                showToast(`برنامه اقساط «${plan.title}» ثبت شد.`);
              }}
              onUpdateInstallment={(plan) => {
                updateInstallment(plan);
                showToast(`اطلاعات قسط «${plan.title}» به‌روزرسانی شد.`);
              }}
              onDeleteInstallment={(id) => {
                deleteInstallment(id);
                showToast('قسط انتخاب‌شده حذف شد.');
              }}
              onRecordPayment={(id) => {
                const updated = recordInstallmentPayment(id, {
                  paidByMemberName: activeUserDisplayName,
                });
                if (updated) {
                  showToast(
                    updated.status === 'completed'
                      ? `تبریک! تمامی اقساط «${updated.title}» تسویه شد.`
                      : `پرداخت قسط ${toPersianDigits(updated.paidInstallments)} از ${toPersianDigits(updated.totalInstallments)} «${updated.title}» ثبت شد.`
                  );
                }
              }}
            />
          )}

          {activeModule === 'forecast' && (
            <ForecastModule
              transactions={transactions}
              budget={budget}
              installments={installments}
              utilities={utilities}
              recurringTemplates={recurringTemplates}
              vehicleLogs={vehicleLogs}
              maintenanceIssues={maintenanceIssues}
              currentUserRole={effectiveUserRole}
              language={language}
              onNavigate={navigateToModule}
              onApplyBudget={(suggestedAmount, nextMonthLabel) => {
                if (!isEffectiveAdminOrOwner || suggestedAmount <= 0) return;
                if (budget) {
                  updateBudget({
                    ...budget,
                    totalAllocated: suggestedAmount,
                  });
                } else {
                  updateBudget({
                    id: `bgt_${currentHome.id}_${Date.now()}`,
                    homeId: currentHome.id,
                    month: nextMonthLabel,
                    totalAllocated: suggestedAmount,
                    spentAmount: 0,
                  });
                }
                showToast(
                  `بودجه پیشنهادی (${toPersianDigits(suggestedAmount.toLocaleString())} تومان) برای ${nextMonthLabel} اعمال شد.`
                );
              }}
            />
          )}

          {activeModule === 'vehicles' && (
            <VehiclesModule
              homeId={currentHome.id}
              vehicles={vehicles}
              vehicleLogs={vehicleLogs}
              familyMembers={familyMembers}
              currentUserRole={effectiveUserRole}
              focusTarget={deepLinkTarget}
              onAddVehicle={(vehicle) => {
                addVehicle(vehicle);
                showToast(`خودرو «${vehicle.name}» با موفقیت ثبت شد.`);
              }}
              onUpdateVehicle={(vehicle) => {
                updateVehicle(vehicle);
                showToast(`مشخصات خودرو «${vehicle.name}» به‌روزرسانی شد.`);
              }}
              onDeleteVehicle={(id) => {
                deleteVehicle(id);
                showToast('خودرو و سوابق سرویس آن حذف شد.');
              }}
              onAddVehicleLog={(log) => {
                addVehicleLog(log);
                showToast(
                  log.recordAsExpense && log.cost > 0
                    ? `سرویس «${log.title}» ثبت و هزینه آن به امور مالی اضافه شد.`
                    : `سرویس و هزینه «${log.title}» ثبت شد.`
                );
              }}
              onDeleteVehicleLog={(logId) => {
                deleteVehicleLog(logId);
                showToast('رکورد هزینه خودرو حذف شد.');
              }}
            />
          )}

          {activeModule === 'documents' && (
            <DocumentsModule
              homeId={currentHome.id}
              documents={documents}
              assets={assets}
              currentUserRole={effectiveUserRole}
              focusTarget={deepLinkTarget}
              onAddDocument={(doc) => addDocument(doc)}
              onDeleteDocument={(id) => deleteDocument(id)}
            />
          )}

          {activeModule === 'family' && (
            <FamilyModule
              homeId={currentHome.id}
              members={familyMembers}
              tasks={tasks}
              currentUserRole={effectiveUserRole}
              homeName={currentHome.name}
              openInviteModalSignal={openInviteModalSignal}
              onAddMember={(member) => addFamilyMember(member)}
              onUpdateMember={(member) => {
                updateFamilyMember(member);
                showToast(`مشخصات ${member.name} با موفقیت به‌روزرسانی شد.`);
              }}
              onDeleteMember={(id) => deleteFamilyMember(id)}
            />
          )}

          {activeModule === 'tasks' && (
            <TasksModule
              homeId={currentHome.id}
              homeName={currentHome.name}
              members={familyMembers}
              tasks={tasks}
              shoppingItems={shoppingItems}
              utilities={utilities}
              maintenanceIssues={maintenanceIssues}
              schedules={schedules}
              currentUserRole={effectiveUserRole}
              currentMemberId={activeMember?.id}
              currentUserName={activeUserDisplayName}
              focusTarget={deepLinkTarget}
              onNavigate={navigateToModule}
              onAddTask={(task) => {
                const created = addTask(task);
                showToast(
                  `وظیفه «${created.title}» ثبت شد و نوتیفیکیشن برای ${created.assignedToMemberName} ارسال گردید.`
                );
                return created;
              }}
              onUpdateTask={(updated) => {
                updateTask(updated);
                showToast(`وظیفه «${updated.title}» به‌روزرسانی شد.`);
              }}
              onToggleTask={handleGuardedToggleTask}
              onDeleteTask={(id) => deleteTask(id)}
              onAddShoppingItem={(item, options) => {
                addShoppingItem(item, options);
                showToast(`«${item.title}» هم‌زمان به صف خرید خانه اضافه شد.`);
              }}
            />
          )}

          {activeModule === 'shopping' && (
            <ShoppingModule
              homeId={currentHome.id}
              homeName={currentHome.name}
              currentUserRole={effectiveUserRole}
              shoppingItems={shoppingItems}
              inventoryItems={inventoryItems}
              familyMembers={familyMembers}
              focusTarget={deepLinkTarget}
              onAddShoppingItem={(item, options) => addShoppingItem(item, options)}
              onAddShoppingBatch={(listGroup, items, options) => {
                const created = addShoppingItemsBatch(currentHome.id, listGroup, items, options);
                showToast(
                  `${toPersianDigits(created.length)} قلم کالا در لیست «${listGroup || 'جدید'}» ثبت شد.`
                );
                return created;
              }}
              onUpdateShoppingItem={(item) => {
                updateShoppingItem(item);
                showToast('تغییرات آیتم خرید ذخیره شد.');
              }}
              onSendShoppingList={({ recipientName, recipientMemberId, listTitle, items, note }) => {
                const previewTitles = items
                  .slice(0, 3)
                  .map((i) => `${i.title} (${toPersianDigits(i.quantity)} ${i.unit})`)
                  .join('، ');
                const extraCount = items.length > 3 ? ` و ${toPersianDigits(items.length - 3)} قلم دیگر` : '';
                const msgBody = `${listTitle}: ${previewTitles}${extraCount}${note ? ` — ${note}` : ''}`;

                addNotification({
                  homeId: currentHome.id,
                  title: `لیست خرید جدید برای ${recipientName}`,
                  message: msgBody,
                  targetMemberId: recipientMemberId || (recipientName.includes('همه') ? 'all' : undefined),
                  targetMemberName: recipientName,
                  type: 'shopping_list',
                  targetModule: 'shopping',
                  targetItemId: items[0]?.id,
                });
                showToast(
                  `نوتیفیکیشن لیست «${listTitle}» برای ${recipientName} ارسال شد.`
                );
              }}
              onReassignRecipient={(itemIds, recipient) => {
                reassignShoppingRecipient(currentHome.id, itemIds, recipient);
                showToast(
                  `مسئول / خریدار اقلام انتخاب‌شده به «${recipient.memberName || 'بدون تعیین'}» تغییر یافت.`
                );
              }}
              onPurchaseShoppingItem={(itemId, actualPrice, addToInv, meta) => {
                purchaseShoppingItem(itemId, actualPrice, addToInv, meta);
                const expenseSuffix =
                  actualPrice > 0 ? ' و هزینه آن در امور مالی و مخارج ثبت شد.' : ' شد.';
                showToast(
                  addToInv
                    ? `کالا خریداری، به آرشیو و انبارک اضافه${expenseSuffix}`
                    : `خرید کالا با قیمت نهایی ثبت و به آرشیو منتقل${expenseSuffix}`
                );
              }}
              onBatchRecordScanned={(entries, options) => {
                const res = batchRecordScannedPurchases(currentHome.id, entries, options);
                showToast(
                  `${toPersianDigits(res.count)} قلم کالای خریداری‌شده ثبت${
                    options.addToInventory ? ' و به موجودی انبارک اضافه' : ''
                  } شد.`
                );
              }}
              onTogglePurchased={(id) => toggleShoppingPurchased(id)}
              onDeleteShoppingItem={(id) => deleteShoppingItem(id)}
              onAddInventoryItem={(item) => addInventoryItem(item)}
              onUpdateInventoryItem={(item) => {
                updateInventoryItem(item);
                showToast('مشخصات و حد هشدار موجودی انبارک به‌روزرسانی شد.');
              }}
              onUpdateInventoryQty={(id, delta) => updateInventoryQuantity(id, delta)}
              onDeleteInventoryItem={(id) => deleteInventoryItem(id)}
            />
          )}

          {activeModule === 'services' && (
            <ServicesModule
              homeId={currentHome.id}
              utilities={utilities}
              installments={installments}
              recurringTemplates={recurringTemplates}
              currentUserRole={effectiveUserRole}
              language={language}
              focusTarget={deepLinkTarget}
              onAddUtility={(service) => addUtilityService(service)}
              onUpdateUtility={(service) => {
                updateUtilityService(service);
                showToast('اطلاعات و رسید قبض ذخیره شد.');
              }}
              onToggleUtilityPayment={(id, receiptInfo) => {
                toggleUtilityPayment(id, receiptInfo);
                showToast('وضعیت پرداخت قبض به‌روزرسانی شد.');
              }}
              onDeleteUtility={(id) => deleteUtilityService(id)}
              onAddRecurringTemplate={(tpl) => {
                addRecurringTemplate(tpl);
                showToast(`الگوی قبض تکرارشونده «${tpl.title}» ثبت شد.`);
              }}
              onToggleRecurringTemplate={(tpl) => updateRecurringTemplate(tpl)}
              onDeleteRecurringTemplate={(id) => deleteRecurringTemplate(id)}
              onGenerateRecurringNow={() => {
                const res = processDueRecurringTemplates(currentHome.id, { forceCurrentMonth: true });
                loadActiveHomeData();
                const total = res.generatedBills + res.generatedExpenses;
                showToast(
                  total > 0
                    ? `${toPersianDigits(total)} قبض/هزینه ماه جاری از الگوهای فعال تولید شد.`
                    : 'تمامی الگوهای فعال این ماه قبلاً تولید شده‌اند.'
                );
              }}
              onNavigateToInstallments={() => navigateToModule('installments')}
            />
          )}

          {activeModule === 'reminders' && (
            <RemindersModule
              homeId={currentHome.id}
              reminders={reminders}
              tasks={tasks}
              maintenanceIssues={maintenanceIssues}
              schedules={schedules}
              utilities={utilities}
              installments={installments}
              vehicles={vehicles}
              calendarNotes={calendarNotes}
              familyMembers={familyMembers}
              currentUserRole={effectiveUserRole}
              language={language}
              onDismissReminder={(id) => dismissReminder(id)}
              onAddReminder={(rem, syncOptions) => {
                addReminder(rem);
                if (syncOptions?.syncToModule !== false) {
                  const res = syncReminderToTargetModule(rem, {
                    amount: syncOptions?.amount,
                    vehicleId: syncOptions?.vehicleId,
                  });
                  if (res.syncedLabel) {
                    showToast(`یادآور ثبت شد و به بخش «${res.syncedLabel}» نیز اضافه گردید.`);
                    return;
                  }
                }
                showToast(`یادآور «${rem.title}» ثبت شد.`);
              }}
              onAddCalendarNote={(note) => {
                addCalendarNote({
                  homeId: currentHome.id,
                  ...note,
                  authorName: activeUserDisplayName,
                });
                showToast('یادداشت در رویداد / تقویم ذخیره شد.');
              }}
              onDeleteCalendarNote={(noteId) => {
                deleteCalendarNote(noteId);
                showToast('یادداشت حذف شد.');
              }}
              onNotifyMember={(itemTitle, dueDate, targetMemberName) => {
                const matchedTarget = familyMembers.find(
                  (m) => normalizeMemberName(m.name) === normalizeMemberName(targetMemberName)
                );
                addNotification({
                  homeId: currentHome.id,
                  title: `یادآوری سررسید برای ${targetMemberName}`,
                  message: `پیام مدیر برای «${itemTitle}» (موعد: ${dueDate}) جهت پیگیری به ${targetMemberName} ارسال شد.`,
                  targetMemberId: matchedTarget?.id || (targetMemberName.includes('همه') ? 'all' : undefined),
                  targetMemberName,
                  type: 'due_alert',
                });
                showToast(`نوتیفیکیشن سررسید «${itemTitle}» برای ${targetMemberName} ارسال شد.`);
              }}
              onNavigate={navigateToModule}
            />
          )}

          {activeModule === 'assistant' && (
            <AssistantModule
              currentHome={currentHome}
              assets={assets}
              maintenanceIssues={maintenanceIssues}
              schedules={schedules}
              transactions={transactions}
              budget={budget}
              utilities={utilities}
              shoppingItems={shoppingItems}
              inventoryItems={inventoryItems}
              tasks={tasks}
              installments={installments}
              vehicles={vehicles}
              vehicleLogs={vehicleLogs}
              documents={documents}
              reminders={reminders}
              recurringTemplates={recurringTemplates}
              familyMembers={familyMembers}
              currentMemberId={activeMember?.id}
              currentUserName={activeUserDisplayName}
              currentMemberAvatar={activeMember?.avatar}
              currentUserRole={effectiveUserRole}
              onAddTask={(task) => {
                const created = addTask(task);
                showToast(`وظیفه «${created.title}» ثبت شد.`);
                return created;
              }}
              onAddShoppingItem={(item) => {
                addShoppingItem(item);
                showToast(`کالای «${item.title}» به لیست خرید اضافه شد.`);
              }}
              onAddReminder={(rem, syncOptions) => {
                addReminder(rem);
                if (syncOptions?.syncToModule !== false) {
                  syncReminderToTargetModule(rem);
                }
                showToast(`یادآور «${rem.title}» ثبت شد.`);
              }}
              onAddTransaction={(trx) => {
                addTransaction(trx);
                showToast(`تراکنش «${trx.title}» در امور مالی ثبت شد.`);
              }}
              onAddMaintenanceIssue={(issue) => {
                addMaintenanceIssue(issue);
                showToast(`گزارش خرابی «${issue.title}» ثبت شد.`);
              }}
              onUpdateBudget={(bgt) => {
                updateBudget(bgt);
                showToast('سقف بودجه ماهانه ذخیره شد.');
              }}
              onAddRecurringTemplate={(tpl) => {
                addRecurringTemplate(tpl);
                showToast(`الگوی تکرارشونده «${tpl.title}» ثبت شد.`);
              }}
              onAddCalendarNote={(note) => {
                addCalendarNote({
                  homeId: currentHome.id,
                  ...note,
                  authorName: activeUserDisplayName,
                });
                showToast('یادداشت در تقویم ذخیره شد.');
              }}
              onAddMember={(member) => {
                const created = addFamilyMember(member);
                showToast(`عضو «${created.name}» به اعضای خانواده اضافه شد.`);
                return created;
              }}
              onCreateMemberAccount={async (memberData) => {
                await registerMemberAccountByAdmin({
                  homeId: currentHome.id,
                  homeName: currentHome.name,
                  name: memberData.name,
                  username: memberData.username,
                  password: memberData.password,
                  relation: memberData.relation,
                  role: memberData.role,
                  phone: memberData.phone,
                  email: memberData.email,
                  language,
                  avatar: memberData.role === 'guest' ? '🙋' : '👩‍💼',
                  createdByName: activeUserDisplayName,
                });
                showToast(`حساب کاربری «${memberData.name}» ساخته و به خانه اضافه شد.`);
              }}
              onNavigate={navigateToModule}
            />
          )}

          {activeModule === 'settings' && (
            <SettingsModule
              language={language}
              activeTheme={panelTheme}
              activeThemeMode={themeMode}
              activeCustomTheme={customTheme}
              previewTheme={previewTheme}
              previewThemeMode={previewThemeMode}
              previewCustomTheme={previewCustomTheme}
              onStartPreview={(t, m, custom) => {
                setPreviewTheme(t);
                setPreviewThemeMode(m);
                if (custom !== undefined) {
                  setPreviewCustomTheme(custom);
                }
              }}
              onCancelPreview={() => {
                setPreviewTheme(null);
                setPreviewThemeMode(null);
                setPreviewCustomTheme(null);
              }}
              onApplyTheme={handleApplyThemeAndMode}
              onResetCustomTheme={handleResetCustomTheme}
              notificationSettings={notificationSettings}
              onUpdateNotificationSettings={handleUpdateNotificationSettings}
              securitySettings={securitySettings}
              onUpdateSecuritySettings={handleUpdateSecuritySettings}
              onLogout={() => handleLogout()}
              onboardingDismissed={onboardingDismissed}
              onToggleOnboardingDismissed={(dismissed) => {
                setOnboardingDismissed(authSession?.userId, dismissed);
                setOnboardingDismissedState(dismissed);
              }}
              onOpenTutorial={(stepIdx = 0) => {
                setOnboardingStepIndex(stepIdx);
                setIsOnboardingOpen(true);
              }}
              currentHome={currentHome}
              transactions={transactions}
              budget={budget}
              utilities={utilities}
              shoppingItems={shoppingItems}
              inventoryItems={inventoryItems}
              tasks={tasks}
              assets={assets}
              currentUserRole={effectiveUserRole}
              onOpenSyncModal={() => setIsSyncModalOpen(true)}
              onOpenResetConfirm={handleOpenResetConfirm}
              onBackupRestored={() => {
                checkedDueHomeIdsRef.current.clear();
                loadActiveHomeData();
                setLanguageState(getAppLanguage());
                setPanelThemeState(getAppTheme());
                setThemeModeState(getAppThemeMode());
                setCustomThemeState(getCustomThemeOverrides());
                setNotificationSettingsState(getNotificationSettings());
              }}
              onShowToast={showToast}
            />
          )}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Ergonomic Mobile & Tablet Bottom Navigation Bar */}
      <MobileBottomNav
        activeModule={activeModule}
        onNavigate={navigateToModule}
        onOpenMenu={() => setIsMobileMenuOpen(true)}
        openTasksCount={openTasksCount}
        pendingShoppingCount={pendingShoppingCount}
        language={language}
      />

      {/* Global Modals */}
      <CreateHomeModal
        isOpen={isCreateHomeModalOpen}
        onClose={() => {
          setIsCreateHomeModalOpen(false);
          setEditingHome(null);
        }}
        editingHome={editingHome}
        canDelete={homes.length > 1}
        initialTab={createHomeModalTab}
        initialInviteCode={joinInviteCode}
        onHomeCreated={(newHome) => {
          handleSelectHome(newHome.id);
          showToast(`ملک «${newHome.name}» با موفقیت ثبت شد.`);
        }}
        onHomeJoined={(inv) => {
          handleSelectHome(inv.homeId);
          showToast(`با موفقیت به خانه «${inv.homeName}» پیوستید.`);
        }}
        onHomeUpdated={(updated) => {
          loadActiveHomeData();
          showToast(`مشخصات ملک «${updated.name}» به‌روزرسانی شد.`);
        }}
        onHomeDeleted={() => {
          loadActiveHomeData();
          showToast('ملک انتخاب‌شده حذف گردید.');
        }}
      />

      <EditAccountModal
        isOpen={isEditAccountModalOpen}
        onClose={() => setIsEditAccountModalOpen(false)}
        authSession={authSession}
        activeMember={activeMember}
        language={language}
        onUpdated={(updatedSession) => {
          setAuthSession(updatedSession);
          loadActiveHomeData(updatedSession);
          showToast(
            language === 'en'
              ? 'User account updated successfully.'
              : 'اطلاعات حساب کاربری با موفقیت به‌روزرسانی شد.'
          );
        }}
      />

      {isResetConfirmOpen && isEffectiveAdminOrOwner && (
        <DataWipeVerifyModal
          isOpen={true}
          language={language}
          adminEmail={resolveAdminEmailForWipe(familyMembers, activeMember)}
          adminName={activeUserDisplayName}
          onClose={() => setIsResetConfirmOpen(false)}
          onConfirmedWipe={handleResetData}
          onGoToFamily={() => navigateToModule('family')}
        />
      )}

      <OfflineSyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        snapshot={syncSnapshot}
      />

      <SessionRefreshModal
        isOpen={isSessionRefreshOpen}
        authSession={authSession}
        language={language}
        onClose={() => {
          setIsSessionRefreshOpen(false);
          resolveInteractiveSessionRefresh(null);
        }}
        onRefreshed={(nextSession) => {
          setAuthSession(nextSession);
          setIsSessionRefreshOpen(false);
          resolveInteractiveSessionRefresh(nextSession.token || null);
          loadActiveHomeData(nextSession);
          showToast(
            language === 'en'
              ? 'Session renewed successfully — continuing automatically.'
              : 'نشست کاربری با موفقیت تمدید شد — عملیات به‌صورت خودکار انجام می‌شود ✓'
          );
        }}
        onLogout={() => {
          setIsSessionRefreshOpen(false);
          resolveInteractiveSessionRefresh(null);
          handleLogout();
        }}
      />

      <AnimatePresence>
        {isOnboardingOpen && (
          <OnboardingTutorialModal
            isOpen={isOnboardingOpen}
            initialStepIndex={onboardingStepIndex}
            language={language}
            initialDoNotShowAgain={onboardingDismissed}
            onClose={(doNotShowAgain) => {
              setIsOnboardingOpen(false);
              setOnboardingDismissed(authSession?.userId, doNotShowAgain);
              setOnboardingDismissedState(doNotShowAgain);
            }}
            onNavigateModule={navigateToModule}
          />
        )}
      </AnimatePresence>

      {/* Pre-Logout Inactivity Warning Prompt */}
      <AnimatePresence>
        {idleWarningRemainingSec !== null && (
          <motion.div
            key="idle-logout-warning"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            data-hy-modal="true"
            role="alertdialog"
            aria-modal="true"
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          >
            <div className="hy-card-elevated max-w-sm w-full p-5 rounded-2xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--hy-warning-soft)] border border-[var(--hy-warning-border)] text-[var(--hy-warning-text)] flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="space-y-1 min-w-0">
                  <h3 className="text-sm font-bold text-[var(--hy-text)]">
                    {language === 'en' ? 'Inactivity Warning' : 'هشدار خروج خودکار از برنامه'}
                  </h3>
                  <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                    {language === 'en'
                      ? `No activity detected. You will be automatically signed out in ${idleWarningRemainingSec} seconds.`
                      : `مدتی است فعالیتی ثبت نشده است. تا ${toPersianDigits(idleWarningRemainingSec)} ثانیه دیگر به صورت خودکار از برنامه خارج می‌شوید.`}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleLogout()}
                  className="hy-btn-neutral flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'Sign Out Now' : 'خروج اکنون'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    lastActivityAtRef.current = Date.now();
                    idleWarningSentRef.current = false;
                    setIdleWarningRemainingSec(null);
                  }}
                  className="hy-btn-primary px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {language === 'en' ? 'Stay Signed In' : 'ادامه کار و ماندن'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Recipient Side Floating Notification Popup */}
      <SideNotificationPopup
        notifications={popupNotifications}
        language={language}
        onDismiss={(id) => {
          if (popupTimersRef.current[id]) {
            window.clearTimeout(popupTimersRef.current[id]);
            delete popupTimersRef.current[id];
          }
          setPopupNotifications((prev) => prev.filter((p) => p.id !== id));
        }}
        onNavigate={navigateToModule}
      />

      {/* Global Bottom-Right Smart Assistant Mini Launcher & Popover */}
      <FloatingAssistantWidget
        currentHome={currentHome}
        assets={assets}
        maintenanceIssues={maintenanceIssues}
        schedules={schedules}
        transactions={transactions}
        budget={budget}
        utilities={utilities}
        shoppingItems={shoppingItems}
        inventoryItems={inventoryItems}
        tasks={tasks}
        installments={installments}
        vehicles={vehicles}
        vehicleLogs={vehicleLogs}
        documents={documents}
        reminders={reminders}
        recurringTemplates={recurringTemplates}
        familyMembers={familyMembers}
        currentMemberId={activeMember?.id}
        currentUserName={activeUserDisplayName}
        currentUserRole={effectiveUserRole}
        language={language}
        onAddTask={(task) => {
          const created = addTask(task);
          showToast(`وظیفه «${created.title}» ثبت شد.`);
          return created;
        }}
        onAddShoppingItem={(item) => {
          addShoppingItem(item);
          showToast(`کالای «${item.title}» به لیست خرید اضافه شد.`);
        }}
        onAddReminder={(rem, syncOptions) => {
          addReminder(rem);
          if (syncOptions?.syncToModule !== false) {
            syncReminderToTargetModule(rem);
          }
          showToast(`یادآور «${rem.title}» ثبت شد.`);
        }}
        onAddTransaction={(trx) => {
          addTransaction(trx);
          showToast(`تراکنش «${trx.title}» در امور مالی ثبت شد.`);
        }}
        onAddMaintenanceIssue={(issue) => {
          addMaintenanceIssue(issue);
          showToast(`گزارش خرابی «${issue.title}» ثبت شد.`);
        }}
        onUpdateBudget={(bgt) => {
          updateBudget(bgt);
          showToast('سقف بودجه ماهانه ذخیره شد.');
        }}
        onAddRecurringTemplate={(tpl) => {
          addRecurringTemplate(tpl);
          showToast(`الگوی تکرارشونده «${tpl.title}» ثبت شد.`);
        }}
        onAddCalendarNote={(note) => {
          addCalendarNote({
            homeId: currentHome.id,
            ...note,
            authorName: activeUserDisplayName,
          });
          showToast('یادداشت در تقویم ذخیره شد.');
        }}
        onAddMember={(member) => {
          const created = addFamilyMember(member);
          showToast(`عضو «${created.name}» به اعضای خانواده اضافه شد.`);
          return created;
        }}
        onCreateMemberAccount={async (memberData) => {
          await registerMemberAccountByAdmin({
            homeId: currentHome.id,
            homeName: currentHome.name,
            name: memberData.name,
            username: memberData.username,
            password: memberData.password,
            relation: memberData.relation,
            role: memberData.role,
            phone: memberData.phone,
            email: memberData.email,
            language,
            avatar: memberData.role === 'guest' ? '🙋' : '👩‍💼',
            createdByName: activeUserDisplayName,
          });
          showToast(`حساب کاربری «${memberData.name}» ساخته و به خانه اضافه شد.`);
        }}
        onNavigate={navigateToModule}
      />

      {/* Non-intrusive Offline Banner when disconnected */}
      {!syncSnapshot.isOnline && (
        <button
          type="button"
          onClick={() => setIsSyncModalOpen(true)}
          className="hy-btn-primary fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-5 right-3.5 sm:right-6 lg:right-auto lg:left-1/2 lg:-translate-x-1/2 z-40 flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold shadow-lg cursor-pointer"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            {UI_TEXT[language].offlineBanner} ({language === 'en' ? syncSnapshot.pendingCount : toPersianDigits(syncSnapshot.pendingCount)})
          </span>
        </button>
      )}
    </div>
  );
}
