import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AppLanguage,
  Asset,
  FamilyMember,
  FinancialTransaction,
  Home,
  InstallmentPlan,
  InventoryItem,
  MaintenanceIssue,
  MonthlyBudget,
  NavigationModule,
  PeriodicMaintenanceSchedule,
  RecurringTemplate,
  ReminderItem,
  ShoppingItem,
  TaskItem,
  UserRole,
  UtilityService,
  Vehicle,
  VehicleServiceLog,
  DocumentItem,
} from '../../types';
import { useHomeAssistant } from '../../hooks/useHomeAssistant';
import { renderAssistantRichText } from '../../utils/assistantFormatter';
import { toPersianDigits } from '../../utils/formatters';
import { CameraCaptureModal } from './CameraCaptureModal';
import {
  ArrowLeft,
  Bot,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  FileAudio,
  ImagePlus,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Repeat,
  RotateCcw,
  Send,
  Sliders,
  Sparkles,
  User,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from 'lucide-react';

interface FloatingAssistantWidgetProps {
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
  currentUserRole?: UserRole;
  language?: AppLanguage;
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
  onNavigate: (module: NavigationModule) => void;
}

const MINI_QUICK_PROMPTS_FA = [
  { label: 'خلاصه امروز', query: 'خلاصه کامل وضعیت خانه، وظایف باز و اولویت‌های امروز را بده' },
  { label: 'اقساط و قبوض', query: 'قبوض پرداخت‌نشده و وضعیت اقساط ماه آینده را بررسی کن' },
  { label: 'وظایف باز', query: 'لیست کارهای باز خانواده و وظایف عقب‌افتاده چیست؟' },
  { label: 'وضعیت خودروها', query: 'گزارش وضعیت خودروها، کیلومتر تعویض روغن و انقضای بیمه‌ها را بده' },
  { label: 'ثبت خرید', query: 'به لیست خرید اضافه کن ۱ لیتر شیر و نان' },
];

const MINI_QUICK_PROMPTS_EN = [
  { label: 'Today Brief', query: 'خلاصه کامل وضعیت خانه، وظایف باز و اولویت‌های امروز را بده' },
  { label: 'Bills & Loans', query: 'قبوض پرداخت‌نشده و وضعیت اقساط ماه آینده را بررسی کن' },
  { label: 'Open Tasks', query: 'لیست کارهای باز خانواده و وظایف عقب‌افتاده چیست؟' },
  { label: 'Vehicles', query: 'گزارش وضعیت خودروها، کیلومتر تعویض روغن و انقضای بیمه‌ها را بده' },
  { label: 'Quick Shop', query: 'به لیست خرید اضافه کن ۱ لیتر شیر و نان' },
];

export const FloatingAssistantWidget: React.FC<FloatingAssistantWidgetProps> = ({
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
  currentUserRole = 'owner',
  language = 'fa',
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
  const [isOpen, setIsOpen] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const widgetRootRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const isEn = language === 'en';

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
    speakingMsgId,
    loadingTtsMsgId,
    ttsSupported,
    speechSupported,
    selectedPendingByMsg,
    setSelectedPendingByMsg,
    fileInputRef,
    audioFileInputRef,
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
  });

  useEffect(() => {
    if (!isOpen) return;
    const id = window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
    return () => window.clearTimeout(id);
  }, [isOpen, messages.length, isLoading]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 88)}px`;
  }, [inputValue, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && document.querySelectorAll('[data-hy-modal="true"]').length === 0) {
        setIsOpen(false);
      }
    };
    const onPointerDownOutside = (e: PointerEvent) => {
      if (isCameraOpen) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-hy-modal="true"]')) return;
      if (widgetRootRef.current && !widgetRootRef.current.contains(target)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDownOutside);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDownOutside);
    };
  }, [isOpen, isCameraOpen]);

  const handleCopy = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      window.setTimeout(() => {
        setCopiedMsgId((prev) => (prev === msgId ? null : prev));
      }, 1600);
    } catch {
      // Clipboard blocked silently
    }
  };

  const quickPrompts = isEn ? MINI_QUICK_PROMPTS_EN : MINI_QUICK_PROMPTS_FA;
  const attentionBadge = diagnostics.attentionCount;

  return (
    <>
    <div
      ref={widgetRootRef}
      className="fixed bottom-[calc(4.35rem+env(safe-area-inset-bottom))] lg:bottom-5 left-3.5 sm:left-6 z-[45] flex flex-col items-start gap-2.5 pointer-events-none"
      dir="ltr"
    >
      {/* Compact Floating Mini-Assistant Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            dir={isEn ? 'ltr' : 'rtl'}
            role="dialog"
            aria-label={isEn ? 'HomeYar Smart Assistant' : 'پنجره دستیار هوشمند و پرس‌وجوی خانه‌یار'}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.95 }}
            transition={
              prefersReducedMotion
                ? { duration: 0.12 }
                : { type: 'spring', stiffness: 460, damping: 32, mass: 0.72 }
            }
            className="pointer-events-auto hy-card hy-floating-dialog will-change-transform w-[calc(100vw-1.5rem)] sm:w-[400px] h-[510px] max-h-[calc(100dvh-8.25rem)] lg:max-h-[calc(100dvh-5.5rem)] rounded-2xl overflow-hidden flex flex-col origin-bottom-left"
          >
            {/* Mini Header */}
            <div className="px-3.5 py-2.5 bg-[var(--hy-surface)] border-b border-[var(--hy-border)] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="hy-btn-primary w-8 h-8 rounded-xl flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--hy-text)] truncate flex items-center gap-1">
                    <span>{isEn ? 'HomeYar Quick Query' : 'دستیار هوشمند و پرس‌وجو'}</span>
                    <Sparkles className="w-3 h-3 text-[var(--hy-primary)] shrink-0" />
                  </div>
                  <div className="text-[10.5px] text-[var(--hy-text-muted)] truncate tabular-nums">
                    {currentHome.name}
                    {attentionBadge > 0 && (
                      <>
                        {' · '}
                        <span className="text-[var(--hy-primary)] font-semibold">
                          {isEn
                            ? `${attentionBadge} open items`
                            : `${toPersianDigits(attentionBadge)} مورد نیازمند توجه`}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('assistant');
                    setIsOpen(false);
                  }}
                  title={isEn ? 'Open full assistant view' : 'باز کردن نمای کامل دستیار'}
                  className="hy-icon-btn p-1.5 rounded-lg text-[var(--hy-text-muted)]"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetChat}
                  title={isEn ? 'New conversation' : 'گفتگوی جدید'}
                  className="hy-icon-btn p-1.5 rounded-lg text-[var(--hy-text-muted)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label={isEn ? 'Close assistant' : 'بستن پنجره دستیار'}
                  className="hy-icon-btn p-1.5 rounded-lg text-[var(--hy-text-muted)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Action Strip */}
            <div className="px-3 py-2 bg-[var(--hy-surface-muted)]/60 border-b border-[var(--hy-border)] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {quickPrompts.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={isLoading}
                  onClick={() => void handleSendMessage(item.query)}
                  className="hy-btn-soft shrink-0 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Synced Messages Stream */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 bg-[var(--hy-surface-muted)]/45">
              {messages.map((msg) => {
                const isUser = msg.sender === 'user';
                const isCopied = copiedMsgId === msg.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="hy-btn-primary w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5">
                        <Bot className="w-3.5 h-3.5" />
                      </div>
                    )}

                    <div
                      className={`max-w-[86%] rounded-2xl px-3 py-2.5 space-y-1.5 ${
                        isUser
                          ? 'hy-btn-primary rounded-br-xs'
                          : 'hy-card text-[var(--hy-text)] rounded-bl-xs'
                      }`}
                    >
                      {msg.imageDataUrl && (
                        <img
                          src={msg.imageDataUrl}
                          alt="تصویر پیوست"
                          className="max-h-36 rounded-lg object-cover border border-black/10"
                        />
                      )}

                      {msg.audioDataUrl && (
                        <audio
                          controls
                          src={msg.audioDataUrl}
                          className="w-full min-w-[170px] max-w-[230px] h-8 rounded-lg"
                        />
                      )}

                      {renderAssistantRichText(msg.text, isUser, true)}

                      {!isUser && msg.executedActionSummary && (
                        <div className="hy-alert-success p-2 rounded-lg text-[10.5px] font-semibold flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--hy-success)] shrink-0" />
                          <span>{msg.executedActionSummary}</span>
                        </div>
                      )}

                      {!isUser &&
                        !isGuest &&
                        msg.pendingActions &&
                        msg.pendingActions.length > 0 &&
                        !msg.pendingActionsConfirmed && (
                          <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-primary-soft-border)] space-y-2">
                            <div className="flex items-center gap-1 text-[10.5px] font-bold text-[var(--hy-primary)]">
                              <Zap className="w-3 h-3 shrink-0" />
                              <span>کارت تایید سریع</span>
                            </div>
                            <div className="space-y-1">
                              {msg.pendingActions.map((pa) => {
                                const checked = selectedPendingByMsg[msg.id]?.[pa.id] !== false;
                                return (
                                  <label
                                    key={pa.id}
                                    className="flex items-start gap-1.5 p-1.5 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] cursor-pointer text-[10.5px]"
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
                                        <Sliders className="w-3 h-3" />
                                      ) : pa.type === 'create_recurring' ? (
                                        <Repeat className="w-3 h-3" />
                                      ) : pa.type === 'create_calendar_note' ? (
                                        <CalendarPlus className="w-3 h-3" />
                                      ) : pa.type === 'create_member' ? (
                                        <User className="w-3 h-3" />
                                      ) : (
                                        <Wallet className="w-3 h-3" />
                                      )}
                                    </span>
                                    <span className="text-[var(--hy-text)] leading-snug">
                                      {describePendingAction(pa)}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDismissPendingActions(msg.id)}
                                className="px-2 py-1 rounded text-[10px] text-[var(--hy-text-muted)] hover:bg-[var(--hy-surface)] cursor-pointer"
                              >
                                صرف‌نظر
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConfirmPendingActions(msg.id)}
                                className="hy-btn-primary px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>تایید و ثبت</span>
                              </button>
                            </div>
                          </div>
                        )}

                      {!isUser && msg.suggestedActions && msg.suggestedActions.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1 border-t border-[var(--hy-border)]">
                          {msg.suggestedActions.map((act, idx) => (
                            <button
                              key={`${msg.id}_mini_act_${idx}`}
                              type="button"
                              onClick={() => {
                                onNavigate(act.module);
                                setIsOpen(false);
                              }}
                              className="hy-btn-soft flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer"
                            >
                              <span>{act.label}</span>
                              <ArrowLeft className="w-2.5 h-2.5" />
                            </button>
                          ))}
                        </div>
                      )}

                      <div
                        className={`flex items-center justify-between gap-2 pt-0.5 text-[9.5px] ${
                          isUser ? 'opacity-85' : 'text-[var(--hy-text-subtle)]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          {!isUser && ttsSupported && (
                            <button
                              type="button"
                              onClick={() => void speakMessage(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 font-semibold text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] cursor-pointer"
                            >
                              {loadingTtsMsgId === msg.id ? (
                                <Loader2 className="w-2.5 h-2.5 animate-spin text-[var(--hy-primary)]" />
                              ) : speakingMsgId === msg.id ? (
                                <VolumeX className="w-2.5 h-2.5 text-[var(--hy-danger)]" />
                              ) : (
                                <Volume2 className="w-2.5 h-2.5" />
                              )}
                              <span>
                                {speakingMsgId === msg.id ? 'توقف' : 'شنیدن'}
                              </span>
                            </button>
                          )}
                          {!isUser && (
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 font-semibold text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] cursor-pointer"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-2.5 h-2.5 text-[var(--hy-success)]" />
                                  <span className="text-[var(--hy-success)]">کپی شد</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-2.5 h-2.5" />
                                  <span>کپی</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        <span className="tabular-nums">{msg.timestamp}</span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {isLoading && (
                <div className="flex gap-2 text-xs justify-start">
                  <div className="hy-btn-primary w-6 h-6 rounded-full flex items-center justify-center shrink-0">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                  <div className="hy-card px-3 py-2 rounded-2xl rounded-bl-xs flex items-center gap-1.5 text-[11px] text-[var(--hy-text-muted)]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--hy-primary)]" />
                    <span>{isEn ? 'Thinking...' : 'در حال پاسخگویی...'}</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Compact Composer */}
            <div className="p-2.5 bg-[var(--hy-surface)] border-t border-[var(--hy-border)] space-y-1.5 shrink-0">
              {speechError && (
                <div className="hy-alert-danger flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[10.5px]">
                  <span className="truncate">{speechError}</span>
                  <button
                    type="button"
                    onClick={() => setSpeechError(null)}
                    className="font-bold cursor-pointer px-1"
                  >
                    ×
                  </button>
                </div>
              )}

              {isListening && (
                <div className="hy-alert-danger flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[10.5px] font-semibold">
                  <span>در حال ضبط ({toPersianDigits(recordingSec)} ثانیه)...</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording('send')}
                      className="hy-btn-danger px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer"
                    >
                      ارسال
                    </button>
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording('cancel')}
                      className="px-1.5 py-0.5 rounded text-[10px] cursor-pointer"
                    >
                      لغو
                    </button>
                  </div>
                </div>
              )}

              {(attachedImage || attachedAudio) && !isListening && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-[10.5px]">
                  <div className="flex items-center gap-2 truncate">
                    {attachedImage && (
                      <>
                        <img
                          src={attachedImage}
                          alt="پیوست"
                          className="w-6 h-6 rounded object-cover"
                        />
                        <span className="truncate text-[var(--hy-text)]">تصویر پیوست شد</span>
                      </>
                    )}
                    {attachedAudio && (
                      <>
                        <FileAudio className="w-3.5 h-3.5 text-[var(--hy-primary)] shrink-0" />
                        <span className="truncate text-[var(--hy-text)]">فایل صوتی آماده ارسال</span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachedImage(null);
                      setAttachedAudio(null);
                    }}
                    className="p-0.5 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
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
                className="flex items-end gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  disabled={isLoading}
                  title={isEn ? 'Capture with camera' : 'گرفتن عکس با دوربین'}
                  className="hy-icon-btn p-2 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading}
                  title={isEn ? 'Attach image' : 'انتخاب عکس از فایل'}
                  className="hy-icon-btn p-2 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] shrink-0"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                </button>
                {speechSupported && (
                  <button
                    type="button"
                    onClick={toggleMicrophone}
                    disabled={isLoading}
                    title={isListening ? 'توقف ضبط' : 'پیام صوتی'}
                    className={`p-2 rounded-xl border shrink-0 cursor-pointer ${
                      isListening
                        ? 'hy-btn-danger'
                        : 'hy-icon-btn border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)]'
                    }`}
                  >
                    {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  </button>
                )}
                <textarea
                  ref={inputRef}
                  rows={1}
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
                  placeholder={
                    isEn
                      ? 'Ask or command (Shift+Enter for new line)...'
                      : 'سوال یا دستور (Shift+Enter خط جدید)...'
                  }
                  className="hy-input grow px-3 py-2 text-xs rounded-xl min-w-0 resize-none leading-relaxed max-h-[88px] overflow-y-auto"
                />
                <button
                  type="submit"
                  disabled={isLoading || (!inputValue.trim() && !attachedImage && !attachedAudio)}
                  aria-label={isEn ? 'Send' : 'ارسال'}
                  className="hy-btn-primary p-2 rounded-xl disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  <Send className={`w-4 h-4 ${isEn ? '' : 'rotate-180'}`} />
                </button>
              </form>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Bottom-Left Compact Icon-Only Floating Launcher */}
      <motion.button
        type="button"
        dir={isEn ? 'ltr' : 'rtl'}
        onClick={() => setIsOpen((v) => !v)}
        whileHover={prefersReducedMotion ? undefined : { scale: 1.05 }}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
        transition={{ duration: 0.14 }}
        aria-expanded={isOpen}
        aria-label={isEn ? 'Toggle HomeYar Smart Assistant' : 'دستیار هوشمند خانه‌یار'}
        title={isEn ? 'HomeYar Smart Assistant' : 'دستیار هوشمند خانه‌یار'}
        className="pointer-events-auto relative hy-btn-primary hy-floating-fab w-11 h-11 rounded-2xl flex items-center justify-center border border-white/20 cursor-pointer"
      >
        <AnimatePresence mode="wait" initial={false}>
          {isOpen ? (
            <motion.span
              key="close"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, rotate: -45, scale: 0.8 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, rotate: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, rotate: 45, scale: 0.8 }}
              transition={{ duration: 0.12 }}
              className="flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </motion.span>
          ) : (
            <motion.span
              key="bot"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.12 }}
              className="flex items-center justify-center"
            >
              <Bot className="w-5 h-5" />
            </motion.span>
          )}
        </AnimatePresence>
        {!isOpen && attentionBadge > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--hy-danger)] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs border border-[var(--hy-surface)]">
            {isEn ? attentionBadge : toPersianDigits(attentionBadge)}
          </span>
        )}
      </motion.button>
    </div>

    <CameraCaptureModal
      isOpen={isCameraOpen}
      onClose={() => setIsCameraOpen(false)}
      title={isEn ? 'Capture Photo for Assistant' : 'عکسبرداری زنده برای دستیار هوشمند'}
      description={
        isEn
          ? 'Point the camera at a device error, label, or receipt'
          : 'دوربین را به سمت کد ارور دستگاه، برچسب مدل یا قبض بگیرید و عکس بگیرید'
      }
      defaultFacingMode="environment"
      language={language}
      onFallbackUpload={() => fileInputRef.current?.click()}
      onCapture={(dataUrl) => setAttachedImage(dataUrl)}
    />
    </>
  );
};
