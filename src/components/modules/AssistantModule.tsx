import React, { useState, useEffect, useRef } from 'react';
import {
  Home,
  Asset,
  MaintenanceIssue,
  PeriodicMaintenanceSchedule,
  FinancialTransaction,
  MonthlyBudget,
  UtilityService,
  ShoppingItem,
  InventoryItem,
  TaskItem,
  FamilyMember,
  InstallmentPlan,
  Vehicle,
  VehicleServiceLog,
  DocumentItem,
  ReminderItem,
  RecurringTemplate,
  NavigationModule,
  UserRole,
  HomeAiQuotaConfig,
  HomeAiUsageResponse,
} from '../../types';
import { toPersianDigits, formatCurrency } from '../../utils/formatters';
import { useHomeAssistant } from '../../hooks/useHomeAssistant';
import { fetchHomeAiUsage, updateHomeAiQuota } from '../../services/aiApiService';
import { renderAssistantRichText } from '../../utils/assistantFormatter';
import { CameraCaptureModal } from '../common/CameraCaptureModal';
import {
  Sparkles,
  Send,
  Wrench,
  Bot,
  User,
  Lightbulb,
  Cpu,
  ShieldAlert,
  Wallet,
  Receipt,
  CalendarClock,
  ImagePlus,
  X,
  RotateCcw,
  ArrowLeft,
  Zap,
  Camera,
  FileSearch,
  ScanLine,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  CheckCircle2,
  CreditCard,
  Car,
  TrendingUp,
  FileAudio,
  Square,
  ExternalLink,
  Repeat,
  Sliders,
  CalendarPlus,
  Loader2,
  Copy,
  Check,
  BarChart3,
  RefreshCw,
  Save,
  Lock,
} from 'lucide-react';

interface AssistantModuleProps {
  currentHome: Home;
  assets: Asset[];
  maintenanceIssues: MaintenanceIssue[];
  schedules: PeriodicMaintenanceSchedule[];
  transactions: FinancialTransaction[];
  budget?: MonthlyBudget;
  utilities: UtilityService[];
  shoppingItems: ShoppingItem[];
  inventoryItems: InventoryItem[];
  tasks: TaskItem[];
  installments?: InstallmentPlan[];
  vehicles?: Vehicle[];
  vehicleLogs?: VehicleServiceLog[];
  documents?: DocumentItem[];
  reminders?: ReminderItem[];
  recurringTemplates?: RecurringTemplate[];
  familyMembers: FamilyMember[];
  currentMemberId?: string;
  currentUserName?: string;
  currentMemberAvatar?: string;
  currentUserRole?: UserRole;
  onAddTask?: (task: Omit<TaskItem, 'id'>) => TaskItem | void;
  onAddShoppingItem?: (item: Omit<ShoppingItem, 'id'>) => void;
  onAddReminder?: (
    reminder: Omit<ReminderItem, 'id' | 'isDismissed'>,
    syncOptions?: { syncToModule: boolean }
  ) => void;
  onAddTransaction?: (trx: Omit<FinancialTransaction, 'id'>) => void;
  onAddMaintenanceIssue?: (issue: Omit<MaintenanceIssue, 'id'>) => void;
  onUpdateBudget?: (budget: MonthlyBudget) => void;
  onAddRecurringTemplate?: (tpl: Omit<RecurringTemplate, 'id' | 'createdAt'>) => void;
  onAddCalendarNote?: (note: {
    date: string;
    eventTitle?: string;
    note: string;
  }) => void;
  onAddMember?: (member: Omit<FamilyMember, 'id'>) => FamilyMember | void;
  onCreateMemberAccount?: (memberData: {
    name: string;
    username: string;
    password: string;
    relation: string;
    role: UserRole;
    phone?: string;
    email?: string;
  }) => Promise<void>;
  onNavigate?: (module: NavigationModule) => void;
}

const CATEGORY_PROMPT_GROUPS = [
  {
    groupTitle: 'خلاصه امروز، قبوض و پیش‌بینی مالی',
    items: [
      'خلاصه کامل وضعیت خانه، وظایف باز و اولویت‌های امروز را بده',
      'قبوض پرداخت‌نشده و وضعیت اقساط ماه آینده را بررسی کن',
      'تحلیل بودجه ماه جاری و راهکارهای کاهش هزینه این خانه چیست؟',
    ],
  },
  {
    groupTitle: 'خودرو، لوازم و عیب‌یابی فنی',
    items: [
      'گزارش وضعیت خودروها، کیلومتر تعویض روغن و انقضای بیمه‌ها را بده',
      'کدام لوازم نیاز به بررسی گارانتی یا سرویس دوره‌ای نزدیک دارند؟',
      'پکیج شوفاژ افت فشار بار دارد؛ راهنمای عیب‌یابی گام‌به‌گام را بگو',
    ],
  },
  {
    groupTitle: 'دستورهای ثبت سریع (مالی، تقویم و خرید)',
    items: [
      'به لیست خرید اضافه کن ۲ کیلو سیب‌زمینی و ۱ لیتر شیر',
      'بودجه ماه جاری را ۴۰ میلیون تومان تنظیم کن و هزینه ۵۰۰ هزار تومان بنزین ثبت کن',
      'یادداشت تقویم برای فردا بگذار: تماس با سرویس‌کار پکیج',
    ],
  },
];

export const AssistantModule: React.FC<AssistantModuleProps> = ({
  currentHome,
  assets,
  maintenanceIssues,
  schedules,
  transactions,
  budget,
  utilities,
  shoppingItems,
  inventoryItems,
  tasks,
  installments = [],
  vehicles = [],
  vehicleLogs = [],
  documents = [],
  reminders = [],
  recurringTemplates = [],
  familyMembers,
  currentMemberId,
  currentUserName,
  currentMemberAvatar,
  currentUserRole = 'owner',
  onAddTask,
  onAddShoppingItem,
  onAddReminder,
  onAddTransaction,
  onAddMaintenanceIssue,
  onUpdateBudget,
  onAddRecurringTemplate,
  onAddCalendarNote,
  onAddMember,
  onCreateMemberAccount,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'tools' | 'usage'>('chat');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [usageData, setUsageData] = useState<HomeAiUsageResponse | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [quotaForm, setQuotaForm] = useState<HomeAiQuotaConfig | null>(null);
  const [quotaSaving, setQuotaSaving] = useState(false);
  const [quotaFeedback, setQuotaFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const {
    isGuest,
    diagnostics,
    messages,
    inputValue,
    setInputValue,
    attachedImage,
    setAttachedImage,
    attachedAudio,
    setAttachedAudio,
    isLoading,
    isListening,
    recordingSec,
    speechError,
    setSpeechError,
    micBlockedInIframe,
    autoSpeakResponses,
    setAutoSpeakResponses,
    speakingMsgId,
    loadingTtsMsgId,
    ttsVoice,
    ttsSupported,
    speechSupported,
    selectedPendingByMsg,
    setSelectedPendingByMsg,
    fileInputRef,
    audioFileInputRef,
    handleChangeTtsVoice,
    stopSpeaking,
    speakMessage,
    stopVoiceRecording,
    toggleMicrophone,
    handleResetChat,
    handleImageSelect,
    handleAudioFileSelect,
    handleSendMessage,
    describePendingAction,
    handleConfirmPendingActions,
    handleDismissPendingActions,
  } = useHomeAssistant({
    currentHome,
    assets,
    maintenanceIssues,
    schedules,
    transactions,
    budget,
    utilities,
    shoppingItems,
    inventoryItems,
    tasks,
    installments,
    vehicles,
    vehicleLogs,
    documents,
    reminders,
    recurringTemplates,
    familyMembers,
    currentMemberId,
    currentUserName,
    currentUserRole,
    onAddTask,
    onAddShoppingItem,
    onAddReminder,
    onAddTransaction,
    onAddMaintenanceIssue,
    onUpdateBudget,
    onAddRecurringTemplate,
    onAddCalendarNote,
    onAddMember,
    onCreateMemberAccount,
    onMessageSent: () => setActiveTab('chat'),
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    const el = composerTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [inputValue]);

  const loadUsageData = async () => {
    if (isGuest || !currentHome.id) return;
    setUsageLoading(true);
    setUsageError(null);
    try {
      const res = await fetchHomeAiUsage(currentHome.id);
      if (res.ok && res.data?.success) {
        setUsageData(res.data);
        setQuotaForm(res.data.quota);
      } else {
        setUsageError(res.error || 'خطا در دریافت آمار مصرف هوش مصنوعی.');
      }
    } catch {
      setUsageError('خطا در ارتباط با سرور برای دریافت آمار مصرف.');
    } finally {
      setUsageLoading(false);
    }
  };

  useEffect(() => {
    setUsageData(null);
    setQuotaForm(null);
    setUsageError(null);
    setQuotaFeedback(null);
  }, [currentHome.id]);

  useEffect(() => {
    if (activeTab === 'usage' && !isGuest) {
      void loadUsageData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, currentHome.id, isGuest]);

  const handleSaveQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quotaForm || quotaSaving) return;
    setQuotaSaving(true);
    setQuotaFeedback(null);
    try {
      const res = await updateHomeAiQuota(currentHome.id, quotaForm);
      if (res.ok && res.data?.success) {
        setQuotaForm(res.data.quota);
        setUsageData((prev) => (prev ? { ...prev, quota: res.data.quota } : prev));
        setQuotaFeedback({
          type: 'success',
          text: 'سقف مصرف روزانه و ماهانه هوش مصنوعی با موفقیت ذخیره شد.',
        });
      } else {
        setQuotaFeedback({
          type: 'error',
          text: res.error || 'ذخیره تنظیمات سهمیه با خطا مواجه شد.',
        });
      }
    } catch {
      setQuotaFeedback({
        type: 'error',
        text: 'خطا در ارتباط با سرور هنگام ذخیره سهمیه.',
      });
    } finally {
      setQuotaSaving(false);
    }
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      window.setTimeout(() => {
        setCopiedMsgId((prev) => (prev === msgId ? null : prev));
      }, 1800);
    } catch {
      // Clipboard fallback ignored silently
    }
  };

  const renderUserAvatar = () => {
    const avatar = currentMemberAvatar?.trim();
    if (avatar && (avatar.startsWith('data:') || avatar.startsWith('http') || avatar.startsWith('/'))) {
      return (
        <img
          src={avatar}
          alt="کاربر"
          className="w-8 h-8 rounded-full object-cover border border-[var(--hy-border)] shrink-0 mt-0.5"
        />
      );
    }
    if (avatar) {
      return (
        <div className="w-8 h-8 rounded-full bg-[var(--hy-primary-soft)] border border-[var(--hy-primary-soft-border)] flex items-center justify-center text-base shrink-0 mt-0.5">
          {avatar}
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-full bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-[var(--hy-text)] flex items-center justify-center shrink-0 mt-0.5">
        <User className="w-4 h-4" />
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="hy-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span className="flex items-center gap-1 font-semibold text-[var(--hy-primary)]">
              <Sparkles className="w-3.5 h-3.5" />
              دستیار هوشمند خانه‌یار (متصل به داده‌های زنده خانه)
            </span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            مشاور هوشمند، عیب‌یابی تصویری و تحلیل مالی «{currentHome.name}»
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            بررسی لحظه‌ای بودجه، قبوض، وظایف باز، گارانتی لوازم، کمبود انبارک و اجرای خودکار دستورها
          </p>
        </div>

        <div className="hy-segmented shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`hy-segmented-btn whitespace-nowrap shrink-0 ${
              activeTab === 'chat' ? 'hy-segmented-btn-active' : ''
            }`}
          >
            گفتگو و عیب‌یابی
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tools')}
            className={`hy-segmented-btn flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'tools' ? 'hy-segmented-btn-active' : ''
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
            <span>ابزارهای هوشمند فعال</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('usage')}
            className={`hy-segmented-btn flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'usage' ? 'hy-segmented-btn-active' : ''
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
            <span>مصرف و سهمیه</span>
          </button>
        </div>
      </div>

      {activeTab === 'chat' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chat Window (2 cols) */}
          <div className="hy-card lg:col-span-2 rounded-2xl flex flex-col h-[620px] overflow-hidden">
            {/* Chat Subheader */}
            <div className="px-4 py-2.5 border-b border-[var(--hy-border)] bg-[var(--hy-surface)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[var(--hy-text-muted)]">
                <Bot className="w-4 h-4 text-[var(--hy-primary)]" />
                <span className="font-semibold text-[var(--hy-text)]">مکالمه اختصاصی {currentHome.name}</span>
                <span className="text-[11px] text-[var(--hy-text-subtle)] hidden sm:inline tabular-nums">
                  · {toPersianDigits(messages.length)} پیام
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {ttsSupported && (
                  <>
                    <select
                      aria-label="انتخاب صدای دستیار"
                      value={ttsVoice}
                      onChange={(e) =>
                        handleChangeTtsVoice(e.target.value as 'Kore' | 'Zephyr' | 'Puck' | 'Charon')
                      }
                      className="hy-input text-[11px] px-2 py-1 rounded-lg cursor-pointer"
                    >
                      <option value="Kore">صدای گرم (Kore)</option>
                      <option value="Zephyr">صدای روشن (Zephyr)</option>
                      <option value="Puck">صدای پرانرژی (Puck)</option>
                      <option value="Charon">صدای بم و آرام (Charon)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (autoSpeakResponses) stopSpeaking();
                        setAutoSpeakResponses((v) => !v);
                      }}
                      className={`flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                        autoSpeakResponses
                          ? 'hy-btn-soft font-semibold'
                          : 'hy-btn-neutral'
                      }`}
                    >
                      {autoSpeakResponses ? (
                        <Volume2 className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" />
                      )}
                      <span>{autoSpeakResponses ? 'پخش خودکار روشن' : 'پخش خودکار'}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleResetChat}
                  className="hy-btn-neutral flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>گفتگوی جدید</span>
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div className="p-4 overflow-y-auto grow space-y-4 bg-[var(--hy-surface-muted)]/55">
              {messages.map((msg) => {
                const isUser = msg.sender === 'user';
                const isCopied = copiedMsgId === msg.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 text-xs ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="hy-btn-primary w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}

                    <div
                      className={`max-w-[86%] rounded-2xl px-4 py-3 space-y-2 ${
                        isUser
                          ? 'hy-btn-primary rounded-br-xs'
                          : 'hy-card text-[var(--hy-text)] rounded-bl-xs'
                      }`}
                    >
                      {msg.imageDataUrl && (
                        <img
                          src={msg.imageDataUrl}
                          alt="تصویر پیوست‌شده"
                          className="max-h-52 rounded-xl object-cover border border-black/10"
                        />
                      )}

                      {msg.audioDataUrl && (
                        <audio
                          controls
                          src={msg.audioDataUrl}
                          className="w-full min-w-[210px] max-w-[270px] h-9 rounded-lg"
                        />
                      )}

                      {renderAssistantRichText(msg.text, isUser)}

                      {!isUser && msg.executedActionSummary && (
                        <div className="hy-alert-success p-2.5 rounded-xl text-[11px] font-semibold flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[var(--hy-success)] shrink-0" />
                          <span>{msg.executedActionSummary}</span>
                        </div>
                      )}

                      {!isUser &&
                        !isGuest &&
                        msg.pendingActions &&
                        msg.pendingActions.length > 0 &&
                        !msg.pendingActionsConfirmed && (
                          <div className="p-3 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-primary-soft-border)] space-y-2.5">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--hy-primary)]">
                              <Zap className="w-3.5 h-3.5 shrink-0" />
                              <span>کارت تایید سریع عملیات مالی و تقویم</span>
                            </div>
                            <div className="space-y-1.5">
                              {msg.pendingActions.map((pa) => {
                                const checked = selectedPendingByMsg[msg.id]?.[pa.id] !== false;
                                return (
                                  <label
                                    key={pa.id}
                                    className="flex items-start gap-2 p-2 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] cursor-pointer hover:border-[var(--hy-primary)] transition-colors"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        setSelectedPendingByMsg((prev) => ({
                                          ...prev,
                                          [msg.id]: {
                                            ...(prev[msg.id] || {}),
                                            [pa.id]: e.target.checked,
                                          },
                                        }))
                                      }
                                      className="mt-0.5 rounded"
                                    />
                                    <span className="mt-0.5 text-[var(--hy-primary)] shrink-0">
                                      {pa.type === 'set_budget' ? (
                                        <Sliders className="w-3.5 h-3.5" />
                                      ) : pa.type === 'create_recurring' ? (
                                        <Repeat className="w-3.5 h-3.5" />
                                      ) : pa.type === 'create_calendar_note' ? (
                                        <CalendarPlus className="w-3.5 h-3.5" />
                                      ) : pa.type === 'create_member' ? (
                                        <User className="w-3.5 h-3.5" />
                                      ) : (
                                        <Wallet className="w-3.5 h-3.5" />
                                      )}
                                    </span>
                                    <span className="text-[11px] font-medium text-[var(--hy-text)] leading-snug">
                                      {describePendingAction(pa)}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleDismissPendingActions(msg.id)}
                                className="px-2.5 py-1 rounded-lg text-[10px] font-medium text-[var(--hy-text-muted)] hover:bg-[var(--hy-surface)] cursor-pointer"
                              >
                                صرف‌نظر
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConfirmPendingActions(msg.id)}
                                className="hy-btn-primary px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>تایید و ثبت در برنامه</span>
                              </button>
                            </div>
                          </div>
                        )}

                      {!isUser && msg.suggestedActions && msg.suggestedActions.length > 0 && onNavigate && (
                        <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-[var(--hy-border)]">
                          {msg.suggestedActions.map((act, idx) => (
                            <button
                              key={`${msg.id}_act_${idx}`}
                              type="button"
                              onClick={() => onNavigate(act.module)}
                              className="hy-btn-soft flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              <span>{act.label}</span>
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      )}

                      <div
                        className={`flex items-center justify-between gap-3 pt-1 text-[10px] ${
                          isUser ? 'opacity-85' : 'text-[var(--hy-text-subtle)]'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {!isUser && ttsSupported && (
                            <button
                              type="button"
                              onClick={() => void speakMessage(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] cursor-pointer transition-colors"
                            >
                              {loadingTtsMsgId === msg.id ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin text-[var(--hy-primary)]" />
                                  <span className="text-[var(--hy-primary)]">در حال تبدیل به صدا...</span>
                                </>
                              ) : speakingMsgId === msg.id ? (
                                <>
                                  <VolumeX className="w-3 h-3 text-[var(--hy-danger)]" />
                                  <span className="text-[var(--hy-danger)]">توقف پخش</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3 h-3" />
                                  <span>پخش صوتی</span>
                                </>
                              )}
                            </button>
                          )}
                          {!isUser && (
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] cursor-pointer transition-colors"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3 h-3 text-[var(--hy-success)]" />
                                  <span className="text-[var(--hy-success)]">کپی شد</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>کپی پاسخ</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        <span className="tabular-nums">{msg.timestamp}</span>
                      </div>
                    </div>

                    {isUser && renderUserAvatar()}
                  </div>
                );
              })}

              {isLoading && (
                <div className="flex gap-3 text-xs justify-start">
                  <div className="hy-btn-primary w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-xs">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="hy-card text-[var(--hy-text-muted)] px-4 py-3 rounded-2xl rounded-bl-xs flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full animate-bounce bg-[var(--hy-primary)]" />
                    <span className="w-2 h-2 rounded-full animate-bounce [animation-delay:0.2s] bg-[var(--hy-primary)]" />
                    <span className="w-2 h-2 rounded-full animate-bounce [animation-delay:0.4s] bg-[var(--hy-primary)]" />
                    <span className="text-[11px] text-[var(--hy-text-muted)] mr-2">
                      دستیار خانه‌یار در حال تحلیل اطلاعات و پاسخگویی...
                    </span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer, Voice Input & Optional Image Preview */}
            <div className="p-3 bg-[var(--hy-surface)] border-t border-[var(--hy-border)] space-y-2">
              {speechError && (
                <div className="hy-alert-danger flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg text-[11px]">
                  <span className="leading-relaxed">{speechError}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {micBlockedInIframe && (
                      <a
                        href={typeof window !== 'undefined' ? window.location.href : '/'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hy-btn-danger inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>باز کردن در تب مستقل</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => audioFileInputRef.current?.click()}
                      className="px-2 py-0.5 rounded bg-[var(--hy-surface)] border border-[var(--hy-danger-border)] text-[var(--hy-danger-text)] text-[10px] font-semibold cursor-pointer"
                    >
                      ارسال فایل صوتی
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpeechError(null)}
                      className="text-[var(--hy-danger)] font-bold cursor-pointer px-1"
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}

              {isListening && (
                <div className="hy-alert-danger flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl text-[11px] font-semibold">
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--hy-danger)]" />
                    <Mic className="w-3.5 h-3.5 text-[var(--hy-danger)]" />
                    <span>
                      در حال ضبط صدا ({toPersianDigits(recordingSec)} ثانیه)... صحبت کنید
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording('send')}
                      className="hy-btn-danger px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    >
                      <Send className="w-3 h-3 rotate-180" />
                      <span>توقف و ارسال فوری</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording('attach')}
                      className="px-2 py-1 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-danger-border)] text-[var(--hy-danger-text)] text-[10px] cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    >
                      <Square className="w-2.5 h-2.5" />
                      <span>پیش‌نمایش</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording('cancel')}
                      className="px-2 py-1 rounded-lg text-[var(--hy-danger-text)] hover:bg-[var(--hy-danger-soft)] text-[10px] cursor-pointer"
                    >
                      لغو
                    </button>
                  </div>
                </div>
              )}

              {attachedAudio && !isListening && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                  <div className="flex items-center gap-2.5 grow min-w-0">
                    <FileAudio className="w-4 h-4 text-[var(--hy-primary)] shrink-0" />
                    <audio controls src={attachedAudio.dataUrl} className="h-8 max-w-[240px]" />
                    <span className="text-[11px] text-[var(--hy-text-muted)] shrink-0">
                      آماده ارسال صوتی
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedAudio(null)}
                    className="p-1 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] cursor-pointer"
                    aria-label="حذف صدا"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {attachedImage && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={attachedImage}
                      alt="پیش‌نمایش"
                      className="w-10 h-10 rounded-lg object-cover border border-[var(--hy-border)]"
                    />
                    <span className="text-[11px] text-[var(--hy-text)] font-medium">
                      تصویر پیوست شد — سوالتان را بنویسید یا ارسال کنید
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedImage(null)}
                    className="p-1 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] cursor-pointer"
                    aria-label="حذف تصویر"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageSelect}
                className="hidden"
              />
              <input
                ref={audioFileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleAudioFileSelect}
                className="hidden"
              />

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMessage();
                }}
                className="flex items-end gap-1.5 sm:gap-2"
              >
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  disabled={isLoading}
                  title="عکسبرداری زنده با دوربین (ارور دستگاه، برچسب یا قبض)"
                  className="hy-icon-btn p-2.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] shrink-0"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading}
                  title="انتخاب عکس از گالری یا فایل"
                  className="hy-icon-btn p-2.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] shrink-0"
                >
                  <ImagePlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => audioFileInputRef.current?.click()}
                  disabled={isLoading || isListening}
                  title="انتخاب و ارسال فایل صوتی"
                  className="hy-icon-btn p-2.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] shrink-0"
                >
                  <FileAudio className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleMicrophone}
                  disabled={isLoading}
                  title={
                    !speechSupported
                      ? 'ضبط صدا در این مرورگر پشتیبانی نمی‌شود'
                      : isListening
                        ? 'توقف ضبط صدا'
                        : 'ضبط و ارسال پیام صوتی با میکروفون'
                  }
                  className={`p-2.5 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                    isListening
                      ? 'hy-btn-danger'
                      : 'hy-icon-btn border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)]'
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <textarea
                  ref={composerTextareaRef}
                  rows={1}
                  placeholder="سوال، دستور یا پیام صوتی (برای خط جدید Shift+Enter بزنید)..."
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (!isLoading && (inputValue.trim() || attachedImage || attachedAudio)) {
                        void handleSendMessage();
                      }
                    }
                  }}
                  disabled={isLoading}
                  className="hy-input grow px-3.5 py-2.5 text-xs rounded-xl min-w-0 resize-none leading-relaxed max-h-[112px] overflow-y-auto"
                />
                <button
                  type="submit"
                  disabled={isLoading || (!inputValue.trim() && !attachedImage && !attachedAudio)}
                  className="hy-btn-primary px-3.5 sm:px-4 py-2.5 disabled:opacity-50 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <span>ارسال</span>
                  <Send className="w-3.5 h-3.5 rotate-180" />
                </button>
              </form>
            </div>
          </div>

          {/* Right Sidebar: Live Home Intelligence & Quick Prompts (1 col) */}
          <div className="space-y-4">
            {/* Live Home Diagnostics Panel (Clickable queries) */}
            <div className="hy-card p-4 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[var(--hy-text)] text-sm flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-[var(--hy-primary)]" />
                  <span>نبض زنده خانه</span>
                </h3>
                <span className="text-[11px] text-[var(--hy-text-muted)]">{currentHome.name}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    void handleSendMessage(
                      'کدام لوازم نیاز به بررسی گارانتی یا سرویس دوره‌ای نزدیک دارند؟'
                    )
                  }
                  className="hy-hover-item text-right p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]"
                >
                  <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-[var(--hy-warning)]" />
                    <span>هشدار گارانتی</span>
                  </div>
                  <div className="font-bold text-[var(--hy-text)] mt-1 tabular-nums">
                    {toPersianDigits(diagnostics.expiringWarranties.length)} مورد
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    void handleSendMessage('قبوض پرداخت‌نشده این خانه کدام‌ها هستند و چقدرند؟')
                  }
                  className="hy-hover-item text-right p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]"
                >
                  <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5 text-[var(--hy-danger)]" />
                    <span>قبض پرداخت‌نشده</span>
                  </div>
                  <div className="font-bold text-[var(--hy-text)] mt-1 tabular-nums">
                    {toPersianDigits(diagnostics.unpaidBills.length)} قبض
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    void handleSendMessage(
                      'وضعیت اقساط فعال و پیش‌بینی مخارج و بودجه ماه آینده را تحلیل کن'
                    )
                  }
                  className="hy-hover-item text-right p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]"
                >
                  <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                    <span>اقساط ماهانه</span>
                  </div>
                  <div className="font-bold text-[var(--hy-text)] mt-1 tabular-nums truncate">
                    {diagnostics.activeInstallments.length > 0
                      ? formatCurrency(diagnostics.monthlyInstallmentTotal)
                      : 'ندارد'}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    void handleSendMessage(
                      'گزارش وضعیت خودروها، کیلومتر تعویض روغن، انقضای بیمه‌ها و کمبود انبارک را بده'
                    )
                  }
                  className="hy-hover-item text-right p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]"
                >
                  <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center gap-1">
                    <Car className="w-3.5 h-3.5 text-[var(--hy-info)]" />
                    <span>خودرو / انبارک</span>
                  </div>
                  <div className="font-bold text-[var(--hy-text)] mt-1 tabular-nums">
                    {toPersianDigits(diagnostics.vehiclesSummary.length)} خودرو ·{' '}
                    {toPersianDigits(diagnostics.lowStockItems.length)} کمبود
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() =>
                    void handleSendMessage(
                      'پیش‌بینی مخارج ماه آینده و بودجه پیشنهادی بر اساس قبوض و اقساط چقدر است؟'
                    )
                  }
                  className="col-span-2 p-2.5 rounded-xl bg-[var(--hy-primary-soft)] border border-[var(--hy-primary-soft-border)] hover:brightness-98 transition-all cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="text-[11px] text-[var(--hy-primary)] flex items-center gap-1.5 font-semibold">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>پیش‌بینی هزینه ماه آینده</span>
                  </div>
                  <div className="font-extrabold text-[var(--hy-text)] tabular-nums text-xs">
                    {diagnostics.nextMonthForecast.totalPredicted > 0
                      ? formatCurrency(diagnostics.nextMonthForecast.totalPredicted)
                      : 'در حال جمع‌آوری'}
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    'گزارش کامل وضعیت خانه، اقساط، خودروها، کارهای عقب‌افتاده، بودجه و اولویت‌های امروز را بده'
                  )
                }
                disabled={isLoading}
                className="hy-btn-primary w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>تحلیل جامع وضعیت خانه</span>
              </button>
            </div>

            {/* Categorized Quick Prompts */}
            <div className="hy-card p-4 rounded-2xl space-y-3">
              <h3 className="font-bold text-[var(--hy-text)] text-sm flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-[var(--hy-primary)]" />
                <span>پرسش‌های هوشمند پیشنهادی</span>
              </h3>

              <div className="space-y-3">
                {CATEGORY_PROMPT_GROUPS.map((group, gIdx) => (
                  <div key={gIdx} className="space-y-1.5">
                    <div className="text-[11px] font-bold text-[var(--hy-text-muted)]">
                      {group.groupTitle}
                    </div>
                    <div className="space-y-1.5">
                      {group.items.map((query, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => void handleSendMessage(query)}
                          disabled={isLoading}
                          className="hy-hover-item w-full text-right p-2.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text)] text-xs block leading-snug"
                        >
                          «{query}»
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === 'tools' ? (
        /* Active Executable Smart Tools */
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[var(--hy-primary-soft)] border border-[var(--hy-primary-soft-border)] text-xs text-[var(--hy-text)] flex items-start gap-2.5">
            <Zap className="w-4 h-4 text-[var(--hy-primary)] shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">ابزارهای هوشمند آماده به کار: </span>
              هر یک از ابزارهای زیر با داده‌های واقعی خانه «{currentHome.name}» کار می‌کنند و نتیجه مستقیم را در گفتگو تولید می‌کنند.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Tool 1: Live Budget & Expense Audit */}
            <div className="hy-card hy-card-interactive p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="hy-badge-success p-2.5 rounded-xl w-fit">
                  <Wallet className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">
                  حسابرسی بودجه و هزینه‌های ماه جاری
                </h3>
                <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                  بررسی دقیق مخارج ثبت‌شده ({toPersianDigits(transactions.length)} تراکنش)، قبوض پرداخت‌نشده و ارائه راهکارهای صرفه‌جویی.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    'تحلیل کامل بودجه ماه جاری، قبوض در انتظار پرداخت و راهکارهای کاهش هزینه خانه را بده'
                  )
                }
                className="hy-btn-soft w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>اجرای تحلیل بودجه</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tool 2: Next-Month Forecast & Installment Audit */}
            <div className="hy-card hy-card-interactive p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="hy-badge-primary p-2.5 rounded-xl w-fit">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">
                  پیش‌بینی مخارج ماه آینده و اقساط
                </h3>
                <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                  برآورد هزینه ماه بعد با {toPersianDigits(diagnostics.activeInstallments.length)} قسط فعال و بودجه پیشنهادی.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    'وضعیت اقساط فعال و پیش‌بینی مخارج و بودجه ماه آینده را تحلیل کن'
                  )
                }
                className="hy-btn-primary w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>تحلیل اقساط و ماه آینده</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tool 3: Fleet / Vehicle & Oil Change Advisor */}
            <div className="hy-card hy-card-interactive p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="hy-badge-info p-2.5 rounded-xl w-fit">
                  <Car className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">
                  پایش خودرو، تعویض روغن و بیمه
                </h3>
                <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                  بررسی وضعیت {toPersianDigits(vehicles.length)} خودرو/موتور، کیلومتر روغن بعدی، معاینه فنی و بیمه‌ها.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    'گزارش وضعیت خودروها، کیلومتر تعویض روغن و انقضای بیمه‌ها را بده'
                  )
                }
                className="hy-btn-soft w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>بررسی ناوگان خودرو</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tool 4: Personalized Seasonal Service Plan */}
            <div className="hy-card hy-card-interactive p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="hy-badge-warning p-2.5 rounded-xl w-fit">
                  <Wrench className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">
                  برنامه سرویس فصلی اختصاصی لوازم شما
                </h3>
                <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                  تولید چک‌لیست نگهداری دقیق بر اساس {toPersianDigits(assets.length)} دستگاه ثبت‌شده و گارانتی‌های نزدیک به انقضا.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    'برنامه سرویس فصلی اختصاصی برای وسایل خانه من به همراه وضعیت گارانتی‌ها را بنویس'
                  )
                }
                className="hy-btn-primary w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>تولید چک‌لیست فصلی</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tool 5: Photo Error / Label Diagnosis */}
            <div className="hy-card hy-card-interactive p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="hy-badge-info p-2.5 rounded-xl w-fit">
                  <Camera className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">
                  تشخیص ارور و عیب‌یابی از روی عکس
                </h3>
                <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                  از صفحه نمایشگر پکیج، لباسشویی، کد خطا یا برچسب مشخصات دستگاه عکس بگیرید تا دستیار آن را بررسی کند.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('chat');
                    setIsCameraOpen(true);
                  }}
                  className="hy-btn-info flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>اسکن با دوربین</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('chat');
                    setTimeout(() => fileInputRef.current?.click(), 50);
                  }}
                  className="hy-btn-soft flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>انتخاب عکس</span>
                </button>
              </div>
            </div>

            {/* Tool 6: Unpaid Bills & Backlog Prioritizer */}
            <div className="hy-card hy-card-interactive p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="hy-badge-danger p-2.5 rounded-xl w-fit">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">
                  اولویت‌بندی کارهای عقب‌افتاده و کمبودها
                </h3>
                <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                  جمع‌بندی {toPersianDigits(diagnostics.openTasks.length)} وظیفه باز، {toPersianDigits(diagnostics.lowStockItems.length)} کمبود انبارک و تعمیرات جاری.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    'گزارش کامل وضعیت خانه، وظایف باز، کمبودهای انبارک و اولویت‌های فوری را بده'
                  )
                }
                className="hy-btn-soft w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>اولویت‌بندی فوری</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tool 7: Direct Shopping Receipt Scanner */}
            {onNavigate && (
              <div className="hy-card hy-card-interactive p-5 rounded-2xl flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="hy-badge-primary p-2.5 rounded-xl w-fit">
                    <ScanLine className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-[var(--hy-text)] text-sm">
                    اسکنر هوشمند فاکتور و لیست خرید
                  </h3>
                  <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                    استخراج خودکار اقلام از عکس فاکتور فروشگاهی و انتقال مستقیم به موجودی انبارک‌ها و صف خرید.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('shopping')}
                  className="hy-btn-soft w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>باز کردن اسکنر خرید</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Tool 8: Warranty & Document Inspector */}
            {onNavigate && (
              <div className="hy-card hy-card-interactive p-5 rounded-2xl flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] w-fit">
                    <FileSearch className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-[var(--hy-text)] text-sm">
                    بایگانی اسناد و گارانتی‌ها ({toPersianDigits(documents.length)})
                  </h3>
                  <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                    مشاهده برگه گارانتی دستگاه‌ها، قراردادها و رسیدهای مالی ذخیره شده در اقامتگاه.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('documents')}
                  className="hy-btn-soft w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>مشاهده اسناد خانه</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* AI Usage Analytics & Quota Controls */
        <div className="space-y-4">
          <div className="hy-card p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-[var(--hy-text)] text-sm flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[var(--hy-primary)]" />
                <span>گزارش مصرف، توکن‌ها و مدیریت سهمیه «{currentHome.name}»</span>
              </h3>
              <p className="text-xs text-[var(--hy-text-muted)] mt-1">
                پایش لحظه‌ای تعداد درخواست‌ها، توکن‌های ورودی و خروجی، محدودیت هر بخش و سقف مصرف روزانه و ماهانه
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadUsageData()}
              disabled={usageLoading || isGuest}
              className="hy-btn-soft px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${usageLoading ? 'animate-spin' : ''}`} />
              <span>به‌روزرسانی آمار</span>
            </button>
          </div>

          {isGuest ? (
            <div className="hy-alert-warning p-4 rounded-xl text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>برای مشاهده آمار مصرف واقعی و مدیریت سقف سهمیه، ابتدا وارد حساب کاربری خود شوید.</span>
            </div>
          ) : usageError ? (
            <div className="hy-alert-danger p-4 rounded-xl text-xs">{usageError}</div>
          ) : usageLoading && !usageData ? (
            <div className="hy-card p-8 rounded-2xl flex items-center justify-center gap-2 text-xs text-[var(--hy-text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--hy-primary)]" />
              <span>در حال بارگذاری گزارش مصرف هوش مصنوعی...</span>
            </div>
          ) : usageData ? (
            <>
              {/* Daily & Monthly Overview Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  {
                    title: `مصرف امروز (${toPersianDigits(usageData.dateKey)})`,
                    reqUsed: usageData.daily.requests,
                    reqCap: usageData.quota.dailyRequestLimit,
                    tokIn: usageData.daily.inputTokens,
                    tokOut: usageData.daily.outputTokens,
                    tokCap: usageData.quota.dailyTokenLimit,
                    cached: usageData.daily.cachedHits,
                    geminiCalls: usageData.daily.geminiCalls,
                  },
                  {
                    title: `مصرف ماه جاری (${toPersianDigits(usageData.monthKey)})`,
                    reqUsed: usageData.monthly.requests,
                    reqCap: usageData.quota.monthlyRequestLimit,
                    tokIn: usageData.monthly.inputTokens,
                    tokOut: usageData.monthly.outputTokens,
                    tokCap: usageData.quota.monthlyTokenLimit,
                    cached: usageData.monthly.cachedHits,
                    geminiCalls: usageData.monthly.geminiCalls,
                  },
                ].map((period, idx) => {
                  const totalTok = period.tokIn + period.tokOut;
                  const reqPct = Math.min(100, Math.round((period.reqUsed / Math.max(1, period.reqCap)) * 100));
                  const tokPct = Math.min(100, Math.round((totalTok / Math.max(1, period.tokCap)) * 100));
                  return (
                    <div key={idx} className="hy-card p-5 rounded-2xl space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-sm text-[var(--hy-text)]">{period.title}</h4>
                        <span className="text-[11px] text-[var(--hy-text-muted)] tabular-nums">
                          {toPersianDigits(period.geminiCalls)} فراخوانی مدل · {toPersianDigits(period.cached)} کش‌شده
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[var(--hy-text-muted)]">تعداد درخواست</span>
                          <span className="font-bold text-[var(--hy-text)] tabular-nums">
                            {toPersianDigits(period.reqUsed.toLocaleString())} / {toPersianDigits(period.reqCap.toLocaleString())}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[var(--hy-surface-muted)] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              reqPct >= 90 ? 'bg-[var(--hy-danger)]' : 'bg-[var(--hy-primary)]'
                            }`}
                            style={{ width: `${reqPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[var(--hy-text-muted)]">کل توکن مصرفی</span>
                          <span className="font-bold text-[var(--hy-text)] tabular-nums">
                            {toPersianDigits(totalTok.toLocaleString())} / {toPersianDigits(period.tokCap.toLocaleString())}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[var(--hy-surface-muted)] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              tokPct >= 90 ? 'bg-[var(--hy-danger)]' : 'bg-[var(--hy-success)]'
                            }`}
                            style={{ width: `${tokPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[var(--hy-text-muted)] pt-1 tabular-nums">
                          <span>توکن ورودی: {toPersianDigits(period.tokIn.toLocaleString())}</span>
                          <span>توکن خروجی: {toPersianDigits(period.tokOut.toLocaleString())}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Category Breakdown & Per-Minute Rate Limits */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(
                  [
                    {
                      key: 'chat',
                      label: 'گفتگو و دستیار (Chat)',
                      dailyCap: usageData.quota.chatDailyLimit,
                      rates: usageData.rateLimits.chat,
                    },
                    {
                      key: 'scan',
                      label: 'اسکن تصویر و بارکد قبض (Scan)',
                      dailyCap: usageData.quota.scanDailyLimit,
                      rates: usageData.rateLimits.scan,
                    },
                    {
                      key: 'tts',
                      label: 'تبدیل متن به صوت (TTS)',
                      dailyCap: usageData.quota.ttsDailyLimit,
                      rates: usageData.rateLimits.tts,
                    },
                  ] as const
                ).map((cat) => {
                  const d = usageData.daily.byCategory[cat.key];
                  const m = usageData.monthly.byCategory[cat.key];
                  return (
                    <div key={cat.key} className="hy-card p-4 rounded-2xl space-y-2.5 text-xs">
                      <div className="font-bold text-[var(--hy-text)] flex items-center justify-between gap-2">
                        <span>{cat.label}</span>
                        <span className="text-[11px] text-[var(--hy-primary)] tabular-nums">
                          سقف روزانه: {toPersianDigits(cat.dailyCap)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                        <div className="p-2 rounded-xl bg-[var(--hy-surface-muted)]">
                          <div className="text-[var(--hy-text-muted)]">امروز</div>
                          <div className="font-bold text-[var(--hy-text)] mt-0.5 tabular-nums">
                            {toPersianDigits(d.requests)} درخواست
                          </div>
                          <div className="text-[10px] text-[var(--hy-text-subtle)] tabular-nums">
                            {toPersianDigits((d.inputTokens + d.outputTokens).toLocaleString())} توکن
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-[var(--hy-surface-muted)]">
                          <div className="text-[var(--hy-text-muted)]">ماه جاری</div>
                          <div className="font-bold text-[var(--hy-text)] mt-0.5 tabular-nums">
                            {toPersianDigits(m.requests)} درخواست
                          </div>
                          <div className="text-[10px] text-[var(--hy-text-subtle)] tabular-nums">
                            {toPersianDigits((m.inputTokens + m.outputTokens).toLocaleString())} توکن
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] text-[var(--hy-text-muted)] pt-1 border-t border-[var(--hy-border)] tabular-nums">
                        محدودیت سرعت: هر کاربر {toPersianDigits(cat.rates.userPerMinute)} / دقیقه · خانه{' '}
                        {toPersianDigits(cat.rates.homePerMinute)} / دقیقه
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quota Configuration Form */}
              <form onSubmit={handleSaveQuota} className="hy-card p-5 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-sm text-[var(--hy-text)] flex items-center gap-1.5">
                      <Sliders className="w-4 h-4 text-[var(--hy-primary)]" />
                      <span>تنظیم سقف مصرف روزانه و ماهانه خانه</span>
                    </h4>
                    <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
                      پس از عبور از هر سقف، درخواست جدید به Gemini ارسال نمی‌شود و پیام محدودیت سهمیه نمایش داده می‌شود.
                    </p>
                  </div>
                  {!(usageData.canEditQuota || currentUserRole === 'owner' || currentUserRole === 'admin') && (
                    <span className="text-[11px] text-[var(--hy-warning)] flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5" />
                      <span>فقط مالک یا مدیر خانه مجاز به ویرایش سهمیه است</span>
                    </span>
                  )}
                </div>

                {quotaFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs ${
                      quotaFeedback.type === 'success' ? 'hy-alert-success' : 'hy-alert-danger'
                    }`}
                  >
                    {quotaFeedback.text}
                  </div>
                )}

                {quotaForm && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    {(
                      [
                        { key: 'dailyRequestLimit', label: 'سقف درخواست روزانه', min: 1, max: 50000 },
                        { key: 'monthlyRequestLimit', label: 'سقف درخواست ماهانه', min: 1, max: 500000 },
                        { key: 'dailyTokenLimit', label: 'سقف توکن روزانه', min: 1000, max: 50000000 },
                        { key: 'monthlyTokenLimit', label: 'سقف توکن ماهانه', min: 1000, max: 200000000 },
                        { key: 'chatDailyLimit', label: 'سقف روزانه گفتگو (Chat)', min: 1, max: 50000 },
                        { key: 'scanDailyLimit', label: 'سقف روزانه اسکن تصویر (Scan)', min: 1, max: 50000 },
                        { key: 'ttsDailyLimit', label: 'سقف روزانه صوت (TTS)', min: 1, max: 50000 },
                      ] as const
                    ).map((field) => {
                      const editable =
                        usageData.canEditQuota || currentUserRole === 'owner' || currentUserRole === 'admin';
                      return (
                        <label key={field.key} className="space-y-1 block">
                          <span className="text-[11px] font-semibold text-[var(--hy-text-muted)] block">
                            {field.label}
                          </span>
                          <input
                            type="number"
                            min={field.min}
                            max={field.max}
                            disabled={!editable || quotaSaving}
                            value={quotaForm[field.key]}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              setQuotaForm((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      [field.key]: Number.isFinite(parsed) ? Math.max(field.min, parsed) : field.min,
                                    }
                                  : prev
                              );
                            }}
                            className="hy-input w-full px-3 py-2 rounded-xl text-xs tabular-nums"
                          />
                        </label>
                      );
                    })}
                  </div>
                )}

                {(usageData.canEditQuota || currentUserRole === 'owner' || currentUserRole === 'admin') && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={quotaSaving || !quotaForm}
                      className="hy-btn-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {quotaSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>ذخیره سقف مصرف</span>
                    </button>
                  </div>
                )}
              </form>
            </>
          ) : null}
        </div>
      )}

      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        title="عکسبرداری زنده برای تحلیل دستیار هوشمند"
        description="از صفحه ارور دستگاه، برچسب مدل یا قبض عکس بگیرید تا ضمیمه گفتگو شود"
        defaultFacingMode="environment"
        onFallbackUpload={() => fileInputRef.current?.click()}
        onCapture={(dataUrl) => setAttachedImage(dataUrl)}
      />
    </div>
  );
};
