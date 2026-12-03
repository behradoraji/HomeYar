import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  AssistantChatMessage,
  AssistantPendingAction,
  NavigationModule,
  AssistantAction,
} from '../../types';
import { REMINDER_TYPE_TO_MODULE } from '../../services/storageService';
import { buildComprehensiveNextMonthForecast } from '../../utils/expenseForecast';
import { getDaysUntilPersianDate, getTodayPersian, PERSIAN_MONTHS } from '../../utils/persianDate';
import { toPersianDigits, formatCurrency } from '../../utils/formatters';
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
  PackageOpen,
  Receipt,
  CalendarClock,
  ImagePlus,
  X,
  RotateCcw,
  ArrowLeft,
  Zap,
  Camera,
  FileSearch,
  AlertTriangle,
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
} from 'lucide-react';
import { isEmbeddedIframe } from '../../services/storageService';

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
  onNavigate?: (module: NavigationModule) => void;
}

const CATEGORY_PROMPT_GROUPS = [
  {
    groupTitle: 'تحلیل جامع، اقساط و پیش‌بینی بودجه',
    items: [
      'گزارش کامل وضعیت خانه، کارهای عقب‌افتاده و اولویت‌های امروز را بده',
      'وضعیت اقساط فعال و پیش‌بینی مخارج و بودجه ماه آینده را تحلیل کن',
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

const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  utilities: 'قبوض و انشعابات',
  building_charge: 'شارژ ساختمان',
  maintenance: 'تعمیرات و نگهداری',
  groceries: 'مواد غذایی و سوپرمارکت',
  household_goods: 'وسایل خانه',
  internet_comms: 'اینترنت و ارتباطات',
  taxes_insurance: 'بیمه و عوارض',
  other: 'سایر هزینه‌ها',
};

const renderInlineBold = (text: string, isUser: boolean) => {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong
          key={idx}
          className={isUser ? 'font-bold text-[var(--hy-primary-contrast)]' : 'font-bold text-[var(--hy-text)]'}
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

const renderRichMessageText = (text: string, isUser: boolean) => {
  const lines = text.split(/\r?\n/);

  return (
    <div className="space-y-1.5 font-sans leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trimEnd();
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={idx} className="h-1" />;
        }

        // Safety / Alert warning line
        if (!isUser && (trimmed.startsWith('⚠️') || trimmed.startsWith('نکته ایمنی:'))) {
          return (
            <div
              key={idx}
              className="my-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-950 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>{renderInlineBold(trimmed.replace(/^⚠️\s*/, ''), false)}</div>
            </div>
          );
        }

        // Bullet items
        if (/^[•*-]\s+/.test(trimmed)) {
          const content = trimmed.replace(/^[•*-]\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pr-1">
              <span
                className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                  isUser ? 'bg-amber-200' : 'bg-amber-700'
                }`}
              />
              <div className="flex-1">{renderInlineBold(content, isUser)}</div>
            </div>
          );
        }

        // Numbered items (e.g. 1. or ۱.)
        const numMatch = trimmed.match(/^([0-9۰-۹]+)[.)]\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pr-0.5">
              <span
                className={`w-5 h-5 rounded-md text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                  isUser
                    ? 'bg-black/15 text-[var(--hy-primary-contrast)]'
                    : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text)] border border-[var(--hy-border)]'
                }`}
              >
                {toPersianDigits(numMatch[1])}
              </span>
              <div className="flex-1">{renderInlineBold(numMatch[2], isUser)}</div>
            </div>
          );
        }

        return <div key={idx}>{renderInlineBold(trimmed, isUser)}</div>;
      })}
    </div>
  );
};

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
  onAddTask,
  onAddShoppingItem,
  onAddReminder,
  onAddTransaction,
  onAddMaintenanceIssue,
  onUpdateBudget,
  onAddRecurringTemplate,
  onAddCalendarNote,
  onNavigate,
}) => {
  const storageKey = `homeyar_assistant_chat_${currentHome.id}`;
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const sendRecordedImmediatelyRef = useRef<boolean>(false);
  const liveTranscriptRef = useRef<string>('');

  // Live Home Diagnostics
  const diagnostics = useMemo(() => {
    const expiringWarranties = assets
      .filter((a) => {
        if (!a.warrantyExpiryDate) return false;
        const d = getDaysUntilPersianDate(a.warrantyExpiryDate);
        return d !== null && d <= 30;
      })
      .map((a) => ({
        name: a.name,
        brand: a.brand,
        warrantyExpiryDate: a.warrantyExpiryDate,
        daysLeft: getDaysUntilPersianDate(a.warrantyExpiryDate),
      }));

    const unpaidBills = utilities
      .filter((u) => u.paymentStatus !== 'paid')
      .map((u) => ({
        title: u.title,
        amount: u.billAmount,
        dueDate: u.dueDate,
        status: u.paymentStatus,
      }));

    const lowStockItems = inventoryItems
      .filter((i) => i.isLowStock || i.quantity <= i.minThreshold)
      .map((i) => ({
        title: i.title,
        quantity: i.quantity,
        minThreshold: i.minThreshold,
        unit: i.unit,
      }));

    const pendingShopping = shoppingItems
      .filter((s) => !s.isPurchased)
      .map((s) => ({
        title: s.title,
        quantity: s.quantity,
        unit: s.unit,
        estimatedPrice: s.estimatedPrice,
        assignedMemberName: s.assignedMemberName,
      }));

    const openTasks = tasks
      .filter((t) => !t.isCompleted)
      .map((t) => ({
        title: t.title,
        dueDate: t.dueDate,
        priority: t.priority,
        assignedTo: t.assignedToMemberName,
      }));

    const activeRepairs = maintenanceIssues
      .filter((m) => m.status !== 'completed' && m.status !== 'cancelled')
      .map((m) => ({
        title: m.title,
        priority: m.priority,
        status: m.status,
      }));

    const dueSchedules = schedules
      .filter((s) => {
        const d = getDaysUntilPersianDate(s.nextDueDate);
        return d !== null && d <= 14;
      })
      .map((s) => ({
        title: s.title,
        assetName: s.assetName,
        nextDueDate: s.nextDueDate,
      }));

    const activeInstallments = installments
      .filter((i) => i.status === 'active' && i.paidInstallments < i.totalInstallments)
      .map((i) => ({
        title: i.title,
        category: i.category,
        lenderName: i.lenderName,
        installmentAmount: i.installmentAmount,
        paidInstallments: i.paidInstallments,
        totalInstallments: i.totalInstallments,
        nextDueDate: i.nextDueDate,
      }));

    const monthlyInstallmentTotal = activeInstallments.reduce(
      (sum, i) => sum + (Number(i.installmentAmount) || 0),
      0
    );

    const vehiclesSummary = vehicles.map((v) => ({
      name: v.name,
      vehicleType: v.vehicleType,
      brand: v.brand,
      model: v.model,
      plateNumber: v.plateNumber,
      currentMileageKm: v.currentMileageKm,
      nextOilChangeKm: v.nextOilChangeKm,
      thirdPartyInsuranceExpiry: v.thirdPartyInsuranceExpiry,
      technicalInspectionExpiry: v.technicalInspectionExpiry,
      nextServiceDate: v.nextServiceDate,
    }));

    const upcomingReminders = reminders
      .filter((r) => !r.isDismissed)
      .map((r) => ({
        title: r.title,
        dueDate: r.dueDate,
        urgency: r.urgency,
        type: r.type,
        targetModule: r.targetModule,
      }));

    const comprehensiveForecast = buildComprehensiveNextMonthForecast({
      transactions,
      installmentAmounts: activeInstallments.map((i) => i.installmentAmount || 0),
      unpaidBillAmounts: unpaidBills.map((u) => u.amount || 0),
      vehicleLogCosts: vehicleLogs.map((l) => l.cost || 0),
      windowSize: 3,
      language: 'fa',
    });

    const expenseByCat: Record<string, number> = {};
    let totalExpenses = 0;
    transactions
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        totalExpenses += t.amount;
        expenseByCat[t.category] = (expenseByCat[t.category] || 0) + t.amount;
      });
    const topCategoryKey = Object.entries(expenseByCat).sort((a, b) => b[1] - a[1])[0]?.[0];
    const spent = (budget?.spentAmount || totalExpenses) + monthlyInstallmentTotal;
    const allocated = budget?.totalAllocated || 0;
    const percent = allocated > 0 ? Math.round((spent / allocated) * 100) : 0;

    return {
      expiringWarranties,
      unpaidBills,
      lowStockItems,
      pendingShopping,
      openTasks,
      activeRepairs,
      dueSchedules,
      activeInstallments,
      monthlyInstallmentTotal,
      vehiclesSummary,
      upcomingReminders,
      documentsCount: documents.length,
      nextMonthForecast: {
        nextMonthLabel: comprehensiveForecast.sma.nextMonthLabel,
        predictedVariable: comprehensiveForecast.sma.nextMonthForecast,
        fixedCommitments:
          comprehensiveForecast.activeInstallmentsMonthly + comprehensiveForecast.unpaidBillsTotal,
        totalPredicted: comprehensiveForecast.combinedProjectedTotal,
        recommendedBudget: comprehensiveForecast.recommendedBudget,
      },
      budgetSummary: {
        allocated,
        spent,
        percent,
        topCategory: topCategoryKey ? EXPENSE_CATEGORY_LABELS[topCategoryKey] || topCategoryKey : '',
      },
    };
  }, [
    assets,
    utilities,
    inventoryItems,
    shoppingItems,
    tasks,
    maintenanceIssues,
    schedules,
    installments,
    vehicles,
    vehicleLogs,
    documents,
    reminders,
    transactions,
    budget,
  ]);

  const buildWelcomeMessage = (): AssistantChatMessage => {
    const alertParts: string[] = [];
    if (diagnostics.activeInstallments.length > 0) {
      alertParts.push(`${toPersianDigits(diagnostics.activeInstallments.length)} قسط فعال`);
    }
    if (diagnostics.unpaidBills.length > 0) {
      alertParts.push(`${toPersianDigits(diagnostics.unpaidBills.length)} قبض در انتظار پرداخت`);
    }
    if (diagnostics.expiringWarranties.length > 0) {
      alertParts.push(`${toPersianDigits(diagnostics.expiringWarranties.length)} گارانتی نزدیک انقضا`);
    }
    if (diagnostics.lowStockItems.length > 0) {
      alertParts.push(`${toPersianDigits(diagnostics.lowStockItems.length)} کمبود در انبارک`);
    }
    if (diagnostics.activeRepairs.length > 0) {
      alertParts.push(`${toPersianDigits(diagnostics.activeRepairs.length)} تعمیر باز`);
    }

    const alertSentence =
      alertParts.length > 0
        ? `\n• **نکات نیازمند توجه الان:** ${alertParts.join('، ')}.`
        : '\n• **وضعیت کلی خانه:** همه‌چیز در وضعیت مرتب و بدون هشدار فوری است ✓';

    return {
      id: `msg_welcome_${currentHome.id}`,
      sender: 'assistant',
      text: `سلام! من **دستیار هوشمند خانه‌یار** هستم و مستقیماً به اطلاعات زنده خانه «${currentHome.name}» (${currentHome.city}) متصلم.
• **دارایی‌ها و اطلاعات متصل:** ${toPersianDigits(assets.length)} وسیله، ${toPersianDigits(vehicles.length)} خودرو، ${toPersianDigits(diagnostics.activeInstallments.length)} قسط فعال و ${toPersianDigits(familyMembers.length)} عضو خانواده${alertSentence}

می‌توانید سوال فنی بپرسید، گزارش اقساط و خودروها یا **پیش‌بینی مخارج ماه آینده** را بخواهید، با دستور متنی/صوتی **وظیفه، خرید، یادآور، هزینه یا گزارش خرابی** ثبت کنید، یا **عکس ارور دستگاه / قبض** را ارسال نمایید.`,
      timestamp: 'هم‌اکنون',
      source: 'live_context',
    };
  };

  const loadStoredChat = (): AssistantChatMessage[] => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage read error
    }
    return [buildWelcomeMessage()];
  };

  const [messages, setMessages] = useState<AssistantChatMessage[]>(loadStoredChat);
  const [inputValue, setInputValue] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachedAudio, setAttachedAudio] = useState<{ dataUrl: string; durationSec: number } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'tools'>('chat');

  // Voice Recording (MediaRecorder + optional parallel SpeechRecognition) & Text-to-Speech states
  const [isListening, setIsListening] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [micBlockedInIframe, setMicBlockedInIframe] = useState<boolean>(false);
  const [autoSpeakResponses, setAutoSpeakResponses] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [loadingTtsMsgId, setLoadingTtsMsgId] = useState<string | null>(null);
  const [ttsVoice, setTtsVoice] = useState<'Kore' | 'Zephyr' | 'Puck' | 'Charon'>(() => {
    try {
      const saved = localStorage.getItem('homeyar_assistant_tts_voice');
      if (saved === 'Kore' || saved === 'Zephyr' || saved === 'Puck' || saved === 'Charon') {
        return saved;
      }
    } catch {
      // Ignore storage restrictions
    }
    return 'Kore';
  });
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const ttsRequestSeqRef = useRef<number>(0);
  const [selectedPendingByMsg, setSelectedPendingByMsg] = useState<
    Record<string, Record<string, boolean>>
  >({});

  const speechRecognitionCtor =
    typeof window !== 'undefined'
      ? (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition
      : undefined;
  const mediaRecorderSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';
  const speechSupported = Boolean(speechRecognitionCtor || mediaRecorderSupported);
  const browserTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const ttsSupported = true;

  const cleanupRecordingHandles = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore cleanup errors
    }
    recognitionRef.current = null;
    try {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      // Ignore
    }
    mediaStreamRef.current = null;
  };

  useEffect(() => {
    return () => {
      ttsRequestSeqRef.current += 1;
      cleanupRecordingHandles();
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore
      }
      if (ttsAudioRef.current) {
        try {
          ttsAudioRef.current.pause();
          ttsAudioRef.current.src = '';
        } catch {
          // Ignore
        }
        ttsAudioRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleChangeTtsVoice = (nextVoice: 'Kore' | 'Zephyr' | 'Puck' | 'Charon') => {
    setTtsVoice(nextVoice);
    try {
      localStorage.setItem('homeyar_assistant_tts_voice', nextVoice);
    } catch {
      // Ignore
    }
  };

  const stopSpeaking = () => {
    ttsRequestSeqRef.current += 1;
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.onended = null;
        ttsAudioRef.current.onerror = null;
        ttsAudioRef.current.pause();
        ttsAudioRef.current.currentTime = 0;
        ttsAudioRef.current.src = '';
      } catch {
        // Ignore cleanup errors
      }
      ttsAudioRef.current = null;
    }
    if (browserTtsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    setLoadingTtsMsgId(null);
    setSpeakingMsgId(null);
  };

  const playAudioDataUri = (msgId: string, dataUri: string, seqId: number): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (ttsRequestSeqRef.current !== seqId) {
        resolve();
        return;
      }
      const audio = new Audio(dataUri);
      ttsAudioRef.current = audio;
      setSpeakingMsgId(msgId);
      audio.onended = () => {
        if (ttsAudioRef.current === audio) {
          ttsAudioRef.current = null;
        }
        setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
        resolve();
      };
      audio.onerror = () => {
        if (ttsAudioRef.current === audio) {
          ttsAudioRef.current = null;
        }
        setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
        reject(new Error('Audio element failed to play'));
      };
      audio.play().catch((err) => {
        if (ttsAudioRef.current === audio) {
          ttsAudioRef.current = null;
        }
        setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
        reject(err);
      });
    });
  };

  const speakWithBrowserFallback = (msgId: string, cleanedText: string) => {
    if (!browserTtsSupported || !cleanedText) {
      setSpeakingMsgId(null);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanedText);
      utterance.lang = 'fa-IR';
      utterance.rate = 1;
      utterance.onend = () => setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
      utterance.onerror = () => setSpeakingMsgId((prev) => (prev === msgId ? null : prev));
      setSpeakingMsgId(msgId);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeakingMsgId(null);
    }
  };

  const speakMessage = async (msgId: string, rawText: string) => {
    if (speakingMsgId === msgId || loadingTtsMsgId === msgId) {
      stopSpeaking();
      return;
    }

    stopSpeaking();
    const cleanedText = rawText
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/\*\*|__|~~|`|#+/g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/[•✓⚡🔧🛒✅📊📦🛡️⚠️📷💡🎙️🛠️🧊🧺💰]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanedText) return;

    const seqId = ttsRequestSeqRef.current;
    const cacheKey = `${ttsVoice}::${msgId}::${cleanedText.slice(0, 80)}`;
    const cachedDataUri = ttsCacheRef.current.get(cacheKey);
    if (cachedDataUri) {
      try {
        await playAudioDataUri(msgId, cachedDataUri, seqId);
        return;
      } catch {
        ttsCacheRef.current.delete(cacheKey);
      }
    }

    setLoadingTtsMsgId(msgId);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanedText,
          voiceName: ttsVoice,
        }),
      });
      if (ttsRequestSeqRef.current !== seqId) return;

      if (res.ok) {
        const data = await res.json();
        if (data?.audioBase64) {
          const mime = data.mimeType || 'audio/wav';
          const dataUri = `data:${mime};base64,${data.audioBase64}`;
          ttsCacheRef.current.set(cacheKey, dataUri);
          setLoadingTtsMsgId((prev) => (prev === msgId ? null : prev));
          await playAudioDataUri(msgId, dataUri, seqId);
          return;
        }
      }
      setLoadingTtsMsgId((prev) => (prev === msgId ? null : prev));
      if (ttsRequestSeqRef.current === seqId) {
        speakWithBrowserFallback(msgId, cleanedText);
      }
    } catch {
      setLoadingTtsMsgId((prev) => (prev === msgId ? null : prev));
      if (ttsRequestSeqRef.current === seqId) {
        speakWithBrowserFallback(msgId, cleanedText);
      }
    }
  };

  const stopVoiceRecording = (mode: 'attach' | 'send' | 'cancel') => {
    sendRecordedImmediatelyRef.current = mode === 'send';
    if (mode === 'cancel') {
      audioChunksRef.current = [];
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.onstop = null;
      }
    } else {
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          mediaRecorderRef.current.requestData?.();
        }
      } catch {
        // Ignore
      }
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // Ignore
    }
    cleanupRecordingHandles();
    setIsListening(false);
    if (mode === 'cancel') {
      setRecordingSec(0);
    }
  };

  const toggleMicrophone = async () => {
    setSpeechError(null);
    setMicBlockedInIframe(false);
    if (isListening) {
      stopVoiceRecording('attach');
      return;
    }

    if (!mediaRecorderSupported && !speechRecognitionCtor) {
      setSpeechError('مرورگر فعلی از ضبط صدا پشتیبانی نمی‌کند. می‌توانید از دکمه پیوست فایل صوتی استفاده کنید.');
      return;
    }

    const baseText = inputValue.trim();
    liveTranscriptRef.current = '';

    // Try real MediaRecorder capture first (records real voice audio blob!)
    if (mediaRecorderSupported) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        audioChunksRef.current = [];
        sendRecordedImmediatelyRef.current = false;

        const candidateMimes = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/ogg;codecs=opus',
          'audio/ogg',
        ];
        const chosenMime =
          typeof MediaRecorder.isTypeSupported === 'function'
            ? candidateMimes.find((m) => MediaRecorder.isTypeSupported(m)) || ''
            : '';

        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        const startedAt = Date.now();
        setRecordingSec(0);
        recordingTimerRef.current = window.setInterval(() => {
          setRecordingSec(Math.max(1, Math.round((Date.now() - startedAt) / 1000)));
        }, 500);

        recorder.ondataavailable = (ev: BlobEvent) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = () => {
          const duration = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          const finalMime = recorder.mimeType || chosenMime || 'audio/webm';
          const blob = new Blob(audioChunksRef.current, { type: finalMime });
          audioChunksRef.current = [];
          cleanupRecordingHandles();
          setIsListening(false);
          setRecordingSec(0);

          if (blob.size < 40) {
            setSpeechError('صدایی دریافت نشد؛ لطفاً هنگام ضبط چند لحظه صحبت کرده و سپس ارسال کنید.');
            return;
          }

          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result !== 'string') return;
            const audioPayload = { dataUrl: reader.result, durationSec: duration };
            if (sendRecordedImmediatelyRef.current) {
              sendRecordedImmediatelyRef.current = false;
              const spoken = liveTranscriptRef.current.trim();
              const combinedText = baseText
                ? spoken
                  ? `${baseText} ${spoken}`
                  : baseText
                : spoken;
              void handleSendMessage(combinedText || undefined, undefined, audioPayload);
            } else {
              setAttachedAudio(audioPayload);
            }
          };
          reader.readAsDataURL(blob);
        };

        recorder.start(250);
        setIsListening(true);

        // Optional live Persian transcript alongside audio recording
        if (speechRecognitionCtor) {
          try {
            const recognition = new speechRecognitionCtor();
            recognition.lang = 'fa-IR';
            recognition.interimResults = true;
            recognition.continuous = true;
            recognition.onresult = (event: any) => {
              let transcript = '';
              for (let i = 0; i < event.results.length; i += 1) {
                transcript += event.results[i][0]?.transcript || '';
              }
              liveTranscriptRef.current = transcript.trim();
              const combined = baseText
                ? `${baseText} ${transcript.trim()}`
                : transcript.trim();
              if (combined) setInputValue(combined);
            };
            recognition.onerror = () => {
              // Silent fallback: MediaRecorder still captures audio!
            };
            recognitionRef.current = recognition;
            recognition.start();
          } catch {
            // Audio still records via MediaRecorder
          }
        }
        return;
      } catch (err: any) {
        cleanupRecordingHandles();
        setIsListening(false);
        const embedded = isEmbeddedIframe();
        const errName = String(err?.name || '').toLowerCase();
        if (errName.includes('notallowed') || errName.includes('permission')) {
          setMicBlockedInIframe(embedded);
          setSpeechError(
            embedded
              ? 'دسترسی میکروفون داخل پیش‌نمایش محدود شده است. می‌توانید فایل صوتی ارسال کنید یا برنامه را در تب مستقل باز کنید.'
              : 'دسترسی به میکروفون مسدود است. لطفاً اجازه میکروفون را در مرورگر صادر کنید یا فایل صوتی ارسال نمایید.'
          );
          return;
        }
        if (errName.includes('notfound')) {
          setSpeechError('میکروفونی روی دستگاه شناسایی نشد. می‌توانید فایل صوتی آماده را پیوست کنید.');
          return;
        }
        // Fallback below if SpeechRecognition works without MediaRecorder
      }
    }

    if (speechRecognitionCtor) {
      try {
        const recognition = new speechRecognitionCtor();
        recognition.lang = 'fa-IR';
        recognition.interimResults = true;
        recognition.continuous = false;

        recognition.onstart = () => {
          setIsListening(true);
          setSpeechError(null);
        };

        recognition.onresult = (event: any) => {
          let transcript = '';
          for (let i = 0; i < event.results.length; i += 1) {
            transcript += event.results[i][0]?.transcript || '';
          }
          const combined = baseText ? `${baseText} ${transcript.trim()}` : transcript.trim();
          setInputValue(combined);
        };

        recognition.onerror = (event: any) => {
          setIsListening(false);
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setMicBlockedInIframe(isEmbeddedIframe());
            setSpeechError('دسترسی به میکروفون مسدود شده است. می‌توانید فایل صوتی پیوست کنید.');
          } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
            setSpeechError('دریافت صدا با خطا مواجه شد؛ لطفاً دوباره تلاش کنید یا فایل صوتی بفرستید.');
          }
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        setIsListening(false);
        setSpeechError('راه‌اندازی میکروفون در این دستگاه امکان‌پذیر نشد.');
      }
    }
  };

  const executeAssistantAction = (
    action?: AssistantAction | AssistantPendingAction
  ): string | undefined => {
    if (!action) return undefined;
    const todayInfo = getTodayPersian();
    const todayStr = todayInfo.str;

    if (
      action.type === 'create_shopping' &&
      Array.isArray(action.shoppingItems) &&
      action.shoppingItems.length > 0 &&
      onAddShoppingItem
    ) {
      const addedTitles: string[] = [];
      action.shoppingItems.forEach((item) => {
        if (!item?.title?.trim()) return;
        onAddShoppingItem({
          homeId: currentHome.id,
          title: item.title.trim(),
          category: item.category || 'supermarket',
          quantity: Math.max(0.1, Number(item.quantity) || 1),
          unit: item.unit?.trim() || 'عدد',
          estimatedPrice: 0,
          createdAt: todayStr,
          isPurchased: false,
          priority: 'normal',
          assignedMemberId: currentMemberId,
          assignedMemberName: currentUserName || familyMembers[0]?.name,
        });
        addedTitles.push(
          `${item.title.trim()} (${toPersianDigits(item.quantity || 1)} ${item.unit || 'عدد'})`
        );
      });

      if (addedTitles.length > 0) {
        return `🛒 ${toPersianDigits(addedTitles.length)} قلم به لیست خرید اضافه شد: ${addedTitles.join('، ')}`;
      }
    }

    if (action.type === 'create_task' && action.task?.title?.trim() && onAddTask) {
      const requestedName = action.task.assignedToName?.trim();
      const matchedMember = requestedName
        ? familyMembers.find(
            (m) =>
              m.name.trim().toLowerCase() === requestedName.toLowerCase() ||
              m.name.includes(requestedName)
          )
        : familyMembers.find((m) => m.id === currentMemberId) || familyMembers[0];

      const assigneeId = matchedMember?.id || currentMemberId || 'all';
      const assigneeName =
        matchedMember?.name || requestedName || currentUserName || 'همه اعضای خانواده';

      onAddTask({
        homeId: currentHome.id,
        title: action.task.title.trim(),
        assignedToMemberId: assigneeId,
        assignedToMemberName: assigneeName,
        priority: action.task.priority || 'normal',
        dueDate: action.task.dueDate || todayStr,
        isCompleted: false,
        category: action.task.category || 'متفرقه و روزمره',
      });

      return `✅ وظیفه «${action.task.title.trim()}» برای ${assigneeName} ثبت شد.`;
    }

    if (action.type === 'create_reminder' && action.reminder?.title?.trim() && onAddReminder) {
      const remType = action.reminder.type || 'task';
      onAddReminder(
        {
          homeId: currentHome.id,
          title: action.reminder.title.trim(),
          description: action.reminder.description?.trim() || 'ثبت‌شده توسط دستیار هوشمند',
          type: remType,
          dueDate: action.reminder.dueDate || todayStr,
          urgency: action.reminder.urgency || 'normal',
          targetModule: REMINDER_TYPE_TO_MODULE[remType] || 'tasks',
        },
        { syncToModule: true }
      );
      return `🔔 یادآور «${action.reminder.title.trim()}» ثبت و همگام‌سازی شد.`;
    }

    if (
      action.type === 'create_expense' &&
      action.expense?.title?.trim() &&
      Number(action.expense.amount) > 0 &&
      onAddTransaction
    ) {
      const amount = Math.round(Number(action.expense.amount));
      onAddTransaction({
        homeId: currentHome.id,
        title: action.expense.title.trim(),
        amount,
        type: 'expense',
        category: action.expense.category || 'other',
        date: action.expense.date || todayStr,
        paymentMethod: 'card',
        paidByMemberId: currentMemberId,
        paidByMemberName: currentUserName || familyMembers[0]?.name || 'کاربر خانه',
        notes: action.expense.notes || 'ثبت مستقیم توسط دستیار هوشمند',
      });
      return `💸 هزینه «${action.expense.title.trim()}» به مبلغ ${formatCurrency(amount)} در امور مالی ثبت شد.`;
    }

    if (
      action.type === 'set_budget' &&
      action.budget &&
      Number(action.budget.monthlyLimit) > 0 &&
      onUpdateBudget
    ) {
      const safeLimit = Math.round(Number(action.budget.monthlyLimit));
      const monthLabel =
        action.budget.month?.trim() ||
        budget?.month ||
        `${PERSIAN_MONTHS[todayInfo.month - 1]} ${toPersianDigits(todayInfo.year)}`;
      onUpdateBudget(
        budget
          ? { ...budget, totalAllocated: safeLimit, month: monthLabel }
          : {
              id: `bgt_${currentHome.id}_${Date.now()}`,
              homeId: currentHome.id,
              month: monthLabel,
              totalAllocated: safeLimit,
              spentAmount: 0,
            }
      );
      return `🎚️ سقف بودجه (${monthLabel}) روی ${formatCurrency(safeLimit)} تنظیم شد.`;
    }

    if (action.type === 'create_recurring' && action.recurring?.title?.trim() && onAddRecurringTemplate) {
      onAddRecurringTemplate({
        homeId: currentHome.id,
        kind: action.recurring.kind === 'bill' ? 'bill' : 'expense',
        title: action.recurring.title.trim(),
        category: action.recurring.category || (action.recurring.kind === 'bill' ? 'building_charge' : 'other'),
        amount: Math.max(0, Math.round(Number(action.recurring.amount) || 0)),
        dayOfMonth: Math.min(29, Math.max(1, Math.round(Number(action.recurring.dayOfMonth) || 1))),
        provider: action.recurring.provider?.trim() || undefined,
        isActive: true,
        autoGenerate: true,
      });
      return `🔁 الگوی ماهانه «${action.recurring.title.trim()}» (${formatCurrency(Math.round(Number(action.recurring.amount) || 0))}) ایجاد شد.`;
    }

    if (action.type === 'create_calendar_note' && action.calendarNote?.note?.trim() && onAddCalendarNote) {
      onAddCalendarNote({
        date: action.calendarNote.date || todayStr,
        eventTitle: action.calendarNote.eventTitle?.trim() || undefined,
        note: action.calendarNote.note.trim(),
      });
      return `📅 یادداشت تقویم برای ${toPersianDigits(action.calendarNote.date || todayStr)} ثبت شد.`;
    }

    if (
      action.type === 'create_maintenance' &&
      action.maintenance?.title?.trim() &&
      onAddMaintenanceIssue
    ) {
      onAddMaintenanceIssue({
        homeId: currentHome.id,
        title: action.maintenance.title.trim(),
        description: action.maintenance.description?.trim() || 'ثبت خودکار از دستیار هوشمند خانه‌یار',
        priority: action.maintenance.priority || 'high',
        status: 'reported',
        reportedDate: todayStr,
        assetName: action.maintenance.assetName,
      });
      return `🔧 گزارش خرابی «${action.maintenance.title.trim()}» در بخش تعمیرات ثبت شد.`;
    }

    return undefined;
  };

  const describePendingAction = (pa: AssistantPendingAction): string => {
    if (pa.label?.trim()) return pa.label.trim();
    if (pa.type === 'set_budget' && pa.budget) {
      return `تنظیم سقف بودجه ماهانه روی ${formatCurrency(pa.budget.monthlyLimit)}`;
    }
    if (pa.type === 'create_expense' && pa.expense) {
      return `ثبت هزینه «${pa.expense.title}» (${formatCurrency(pa.expense.amount)})`;
    }
    if (pa.type === 'create_recurring' && pa.recurring) {
      return `الگوی ماهانه «${pa.recurring.title}» (${formatCurrency(pa.recurring.amount)})`;
    }
    if (pa.type === 'create_calendar_note' && pa.calendarNote) {
      return `یادداشت تقویم (${toPersianDigits(pa.calendarNote.date || getTodayPersian().str)}): ${pa.calendarNote.note}`;
    }
    if (pa.type === 'create_reminder' && pa.reminder) {
      return `یادآور «${pa.reminder.title}» (${toPersianDigits(pa.reminder.dueDate || getTodayPersian().str)})`;
    }
    return 'عملیات پیشنهادی دستیار';
  };

  const handleConfirmPendingActions = (msgId: string) => {
    const targetMsg = messages.find((m) => m.id === msgId);
    if (!targetMsg?.pendingActions || targetMsg.pendingActions.length === 0) return;

    const selMap = selectedPendingByMsg[msgId] || {};
    const toExecute = targetMsg.pendingActions.filter((pa) => selMap[pa.id] !== false);
    if (toExecute.length === 0) return;

    const summaries = toExecute
      .map((act) => executeAssistantAction(act))
      .filter((s): s is string => Boolean(s));

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              pendingActionsConfirmed: true,
              executedActionSummary:
                summaries.length > 0
                  ? summaries.join(' | ')
                  : m.executedActionSummary || 'عملیات انتخاب‌شده ثبت گردید.',
            }
          : m
      )
    );
  };

  const handleDismissPendingActions = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, pendingActions: undefined } : m))
    );
  };

  // Reload chat when switching home
  useEffect(() => {
    setMessages(loadStoredChat());
    setAttachedImage(null);
    setAttachedAudio(null);
    setInputValue('');
    stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentHome.id]);

  // Persist chat per home (exclude oversized base64 media in older messages to protect quota)
  useEffect(() => {
    try {
      const trimmed = messages.slice(-30).map((m, i, arr) =>
        i < arr.length - 3 && (m.imageDataUrl || m.audioDataUrl)
          ? { ...m, imageDataUrl: undefined, audioDataUrl: undefined }
          : m
      );
      localStorage.setItem(storageKey, JSON.stringify(trimmed));
    } catch {
      // Ignore quota errors cleanly
    }
  }, [messages, storageKey]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleResetChat = () => {
    stopSpeaking();
    const welcome = [buildWelcomeMessage()];
    setMessages(welcome);
    setAttachedImage(null);
    setAttachedAudio(null);
    setInputValue('');
    try {
      localStorage.setItem(storageKey, JSON.stringify(welcome));
    } catch {
      // Ignore
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      if (rawDataUrl.length <= 450_000) {
        setAttachedImage(rawDataUrl);
        setActiveTab('chat');
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setAttachedImage(canvas.toDataURL('image/jpeg', 0.82));
        } else {
          setAttachedImage(rawDataUrl);
        }
        setActiveTab('chat');
      };
      img.onerror = () => {
        setAttachedImage(rawDataUrl);
        setActiveTab('chat');
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAudioFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSpeechError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedAudio({ dataUrl: reader.result, durationSec: 0 });
        setActiveTab('chat');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSendMessage = async (
    textToSend?: string,
    overrideImage?: string,
    overrideAudio?: { dataUrl: string; durationSec: number }
  ) => {
    const imgToSend = overrideImage ?? attachedImage ?? undefined;
    const audioToSend = overrideAudio ?? attachedAudio ?? undefined;
    const text = (textToSend ?? inputValue).trim();
    if ((!text && !imgToSend && !audioToSend) || isLoading) return;

    const displayPrompt =
      text ||
      (audioToSend
        ? `🎙️ پیام صوتی${audioToSend.durationSec > 0 ? ` (${toPersianDigits(audioToSend.durationSec)} ثانیه)` : ''}`
        : 'لطفاً این تصویر را بررسی و راهنمایی کنید.');
    const nowLabel = new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });

    const userMsg: AssistantChatMessage = {
      id: `user_${Date.now()}`,
      sender: 'user',
      text: displayPrompt,
      imageDataUrl: imgToSend,
      audioDataUrl: audioToSend?.dataUrl,
      audioDurationSec: audioToSend?.durationSec,
      timestamp: nowLabel,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textToSend) setInputValue('');
    if (!overrideImage) setAttachedImage(null);
    if (!overrideAudio) setAttachedAudio(null);
    setActiveTab('chat');
    setIsLoading(true);

    if (isListening) {
      stopVoiceRecording('cancel');
    }

    const fetchController = new AbortController();
    const fetchTimer = window.setTimeout(() => fetchController.abort(), 50000);
    try {
      const historyPayload = nextMessages
        .slice(-7, -1)
        .map((m) => ({
          sender: m.sender,
          text: m.text.length > 400 ? `${m.text.slice(0, 400)}…` : m.text,
        }));

      const response = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: fetchController.signal,
        body: JSON.stringify({
          prompt: text || undefined,
          imageDataUrl: imgToSend,
          audioDataUrl: audioToSend?.dataUrl,
          history: historyPayload,
          homeContext: {
            homeName: currentHome.name,
            city: currentHome.city,
            homeType: currentHome.type,
            membersCount: familyMembers.length,
            memberNames: familyMembers.slice(0, 12).map((m) => m.name),
            members: familyMembers.slice(0, 12).map((m) => ({
              id: m.id,
              name: m.name,
              relation: m.relation,
            })),
            assets: assets.slice(0, 15).map((a) => ({
              name: a.name,
              brand: a.brand,
              model: a.model,
              room: a.room,
              status: a.status,
              warrantyExpiryDate: a.warrantyExpiryDate,
            })),
            expiringWarranties: diagnostics.expiringWarranties.slice(0, 8),
            activeRepairs: diagnostics.activeRepairs.slice(0, 10),
            dueSchedules: diagnostics.dueSchedules.slice(0, 8),
            unpaidBills: diagnostics.unpaidBills.slice(0, 10),
            lowStockItems: diagnostics.lowStockItems.slice(0, 12),
            pendingShopping: diagnostics.pendingShopping.slice(0, 12),
            openTasks: diagnostics.openTasks.slice(0, 12),
            installments: diagnostics.activeInstallments.slice(0, 8),
            vehicles: diagnostics.vehiclesSummary.slice(0, 6),
            upcomingReminders: diagnostics.upcomingReminders.slice(0, 10),
            recurringTemplates: recurringTemplates.slice(0, 10).map((r) => ({
              title: r.title,
              kind: r.kind,
              amount: r.amount,
              dayOfMonth: r.dayOfMonth,
              isActive: r.isActive,
            })),
            documentsCount: diagnostics.documentsCount,
            nextMonthForecast: diagnostics.nextMonthForecast,
            budgetSummary: diagnostics.budgetSummary,
          },
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const errMsg =
          data?.error || 'در حال حاضر پاسخ‌گویی دستیار هوشمند ممکن نشد. لطفاً لحظاتی دیگر دوباره تلاش کنید.';
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            sender: 'assistant',
            text: errMsg,
            timestamp: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        return;
      }

      const replyText = data.reply || 'متأسفانه پاسخی دریافت نشد. لطفاً مجدداً امتحان نمایید.';
      const pendingActions: AssistantPendingAction[] = Array.isArray(data.pendingActions)
        ? data.pendingActions
        : [];
      const pendingIds = new Set(pendingActions.map((pa) => pa.id));
      const shouldAutoExecSingle =
        data.assistantAction &&
        (!data.assistantAction.id || !pendingIds.has(data.assistantAction.id)) &&
        (data.assistantAction.type === 'create_task' ||
          data.assistantAction.type === 'create_shopping' ||
          data.assistantAction.type === 'create_maintenance');

      const executedActionSummary = shouldAutoExecSingle
        ? executeAssistantAction(data.assistantAction)
        : undefined;
      const assistantMsgId = `assistant_${Date.now()}`;

      if (pendingActions.length > 0) {
        const initSel: Record<string, boolean> = {};
        pendingActions.forEach((pa) => {
          initSel[pa.id] = true;
        });
        setSelectedPendingByMsg((prev) => ({ ...prev, [assistantMsgId]: initSel }));
      }

      const assistantMsg: AssistantChatMessage = {
        id: assistantMsgId,
        sender: 'assistant',
        text: replyText,
        timestamp: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
        source: data.source || 'smart_advisor',
        executedActionSummary,
        pendingActions: pendingActions.length > 0 ? pendingActions : undefined,
        pendingActionsConfirmed: false,
        suggestedActions: Array.isArray(data.suggestedActions) ? data.suggestedActions : undefined,
      };

      setMessages((prev) => {
        const updated =
          data.transcript && !text
            ? prev.map((m) =>
                m.id === userMsg.id ? { ...m, text: `🎙️ «${data.transcript}»` } : m
              )
            : prev;
        return [...updated, assistantMsg];
      });
      if (autoSpeakResponses && ttsSupported) {
        void speakMessage(assistantMsgId, replyText);
      }
    } catch (err: any) {
      const isAbort = err?.name === 'AbortError';
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: 'assistant',
          text: isAbort
            ? 'پاسخ‌گویی دستیار بیش از حد معمول زمان برد. لطفاً مجدداً تلاش کنید.'
            : 'ارتباط با سرور دستیار هوشمند با اختلال مواجه شد. لطفاً لحظاتی دیگر دوباره تلاش کنید.',
          timestamp: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      window.clearTimeout(fetchTimer);
      setIsLoading(false);
    }
  };

  const renderUserAvatar = () => {
    const avatar = currentMemberAvatar?.trim();
    if (avatar && (avatar.startsWith('data:') || avatar.startsWith('http') || avatar.startsWith('/'))) {
      return (
        <img
          src={avatar}
          alt="کاربر"
          className="w-8 h-8 rounded-full object-cover border border-stone-200 shrink-0 mt-0.5"
        />
      );
    }
    if (avatar) {
      return (
        <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-base shrink-0 mt-0.5">
          {avatar}
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-full bg-stone-200 text-stone-700 flex items-center justify-center shrink-0 mt-0.5">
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
            <span className="flex items-center gap-1 font-semibold" style={{ color: 'var(--hy-primary)' }}>
              <Sparkles className="w-3.5 h-3.5" />
              دستیار هوشمند خانه‌یار (متصل به داده‌های زنده خانه)
            </span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            مشاور هوشمند، عیب‌یابی تصویری و تحلیل مالی «{currentHome.name}»
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            بررسی لحظه‌ای بودجه، قبوض، گارانتی لوازم، کمبود انبارک و راهنمای فنی با قابلیت ارسال تصویر
          </p>
        </div>

        <div className="flex items-center gap-2 border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] p-1 rounded-xl text-xs shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
              activeTab === 'chat'
                ? 'bg-[var(--hy-surface)] text-[var(--hy-text)] shadow-xs font-bold'
                : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
            }`}
          >
            گفتگو و عیب‌یابی
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tools')}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'tools'
                ? 'bg-[var(--hy-surface)] text-[var(--hy-text)] shadow-xs font-bold'
                : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
            }`}
          >
            <Zap className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
            <span>ابزارهای هوشمند فعال</span>
          </button>
        </div>
      </div>

      {activeTab === 'chat' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chat Window (2 cols) */}
          <div className="hy-card lg:col-span-2 rounded-2xl flex flex-col h-[600px] overflow-hidden">
            {/* Chat Subheader */}
            <div className="px-4 py-2.5 border-b border-[var(--hy-border)] bg-[var(--hy-surface)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[var(--hy-text-muted)]">
                <Bot className="w-4 h-4" style={{ color: 'var(--hy-primary)' }} />
                <span className="font-semibold text-[var(--hy-text)]">مکالمه اختصاصی {currentHome.name}</span>
                <span className="text-[11px] text-[var(--hy-text-subtle)] hidden sm:inline tabular-nums">
                  ({toPersianDigits(messages.length)} پیام)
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
                      className="text-[11px] px-2 py-1 rounded-lg border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text)] cursor-pointer focus:outline-none focus:border-[var(--hy-primary)]"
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
                          ? 'hy-btn-soft border-[var(--hy-primary-soft-border)] font-semibold'
                          : 'border-[var(--hy-border)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] hover:bg-[var(--hy-surface-muted)]'
                      }`}
                    >
                      {autoSpeakResponses ? (
                        <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" />
                      )}
                      <span>{autoSpeakResponses ? 'پخش صوتی خودکار روشن' : 'پخش خودکار پاسخ'}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={handleResetChat}
                  className="flex items-center gap-1 text-[11px] text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] px-2 py-1 rounded-lg hover:bg-[var(--hy-surface-muted)] transition-colors cursor-pointer"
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

                      {renderRichMessageText(msg.text, isUser)}

                      {!isUser && msg.executedActionSummary && (
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-900 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>{msg.executedActionSummary}</span>
                        </div>
                      )}

                      {!isUser &&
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
                              className="hy-btn-soft flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--hy-primary-soft-border)] text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <span>{act.label}</span>
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                          ))}
                        </div>
                      )}

                      <div
                        className={`flex items-center justify-between gap-2 text-[10px] ${
                          isUser ? 'opacity-80' : 'text-[var(--hy-text-subtle)]'
                        }`}
                      >
                        {!isUser && ttsSupported ? (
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
                                <VolumeX className="w-3 h-3 text-rose-500" />
                                <span className="text-rose-500">توقف پخش</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3 h-3" />
                                <span>پخش صوتی</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span />
                        )}
                        <span>{msg.timestamp}</span>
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
                    <span className="w-2 h-2 rounded-full animate-bounce" style={{ backgroundColor: 'var(--hy-primary)' }} />
                    <span className="w-2 h-2 rounded-full animate-bounce [animation-delay:0.2s]" style={{ backgroundColor: 'var(--hy-primary)' }} />
                    <span className="w-2 h-2 rounded-full animate-bounce [animation-delay:0.4s]" style={{ backgroundColor: 'var(--hy-primary)' }} />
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
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800">
                  <span className="leading-relaxed">{speechError}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {micBlockedInIframe && (
                      <a
                        href={typeof window !== 'undefined' ? window.location.href : '/'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hy-btn-danger inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>باز کردن در تب مستقل</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => audioFileInputRef.current?.click()}
                      className="px-2 py-0.5 rounded bg-[var(--hy-surface)] border border-rose-300 text-rose-700 text-[10px] font-semibold cursor-pointer"
                    >
                      ارسال فایل صوتی
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpeechError(null)}
                      className="text-rose-600 font-bold cursor-pointer px-1"
                    >
                      ×
                    </button>
                  </div>
                </div>
              )}

              {isListening && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-900 font-semibold">
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping" />
                    <Mic className="w-3.5 h-3.5 text-rose-600" />
                    <span>
                      در حال ضبط صدا ({toPersianDigits(recordingSec)} ثانیه)... صحبت کنید
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording('send')}
                      className="hy-btn-danger px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer flex items-center gap-1"
                    >
                      <Send className="w-3 h-3 rotate-180" />
                      <span>توقف و ارسال فوری</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording('attach')}
                      className="px-2 py-1 rounded-lg bg-[var(--hy-surface)] border border-rose-300 text-rose-800 text-[10px] cursor-pointer flex items-center gap-1"
                    >
                      <Square className="w-2.5 h-2.5" />
                      <span>پیش‌نمایش</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => stopVoiceRecording('cancel')}
                      className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-100 text-[10px] cursor-pointer"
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
                    className="p-1 text-[var(--hy-text-subtle)] hover:text-rose-600 cursor-pointer"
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
                    className="p-1 text-[var(--hy-text-subtle)] hover:text-rose-600 cursor-pointer"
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
                  handleSendMessage();
                }}
                className="flex items-center gap-1.5 sm:gap-2"
              >
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoading}
                  title="ارسال عکس ارور دستگاه، برچسب مدل یا قبض"
                  className="p-2.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] hover:border-[var(--hy-primary-soft-border)] text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] transition-colors cursor-pointer shrink-0"
                >
                  <ImagePlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => audioFileInputRef.current?.click()}
                  disabled={isLoading || isListening}
                  title="انتخاب و ارسال فایل صوتی"
                  className="p-2.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] hover:border-[var(--hy-primary-soft-border)] text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] transition-colors cursor-pointer shrink-0"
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
                      ? 'hy-btn-danger border-rose-700 animate-pulse'
                      : 'border-[var(--hy-border)] bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] hover:border-[var(--hy-primary-soft-border)] text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)]'
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  type="text"
                  placeholder="سوال، دستور یا پیام صوتی (مثلاً: به لیست خرید شیر اضافه کن / گزارش اقساط و خودرو)..."
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  disabled={isLoading}
                  className="hy-input grow px-3.5 py-2.5 text-xs rounded-xl min-w-0"
                />
                <button
                  type="submit"
                  disabled={isLoading || (!inputValue.trim() && !attachedImage && !attachedAudio)}
                  className="hy-btn-primary px-3.5 sm:px-4 py-2.5 disabled:opacity-50 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <span>ارسال</span>
                  <Send className="w-3.5 h-3.5 rotate-180" />
                </button>
              </form>
            </div>
          </div>

          {/* Right Sidebar: Live Home Intelligence & Quick Prompts (1 col) */}
          <div className="space-y-4">
            {/* Live Home Diagnostics Panel */}
            <div className="hy-card p-4 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-[var(--hy-text)] text-sm flex items-center gap-1.5">
                  <Cpu className="w-4 h-4" style={{ color: 'var(--hy-primary)' }} />
                  <span>نبض زنده خانه</span>
                </h3>
                <span className="text-[11px] text-[var(--hy-text-muted)]">{currentHome.name}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                  <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                    <span>هشدار گارانتی</span>
                  </div>
                  <div className="font-bold text-[var(--hy-text)] mt-1 tabular-nums">
                    {toPersianDigits(diagnostics.expiringWarranties.length)} مورد
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                  <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center gap-1">
                    <Receipt className="w-3.5 h-3.5 text-rose-600" />
                    <span>قبض پرداخت‌نشده</span>
                  </div>
                  <div className="font-bold text-[var(--hy-text)] mt-1 tabular-nums">
                    {toPersianDigits(diagnostics.unpaidBills.length)} قبض
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                  <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
                    <span>اقساط ماهانه</span>
                  </div>
                  <div className="font-bold text-[var(--hy-text)] mt-1 tabular-nums truncate">
                    {diagnostics.activeInstallments.length > 0
                      ? formatCurrency(diagnostics.monthlyInstallmentTotal)
                      : 'ندارد'}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                  <div className="text-[11px] text-[var(--hy-text-muted)] flex items-center gap-1">
                    <Car className="w-3.5 h-3.5 text-sky-600" />
                    <span>خودرو / انبارک</span>
                  </div>
                  <div className="font-bold text-[var(--hy-text)] mt-1 tabular-nums">
                    {toPersianDigits(diagnostics.vehiclesSummary.length)} خودرو · {toPersianDigits(diagnostics.lowStockItems.length)} کمبود
                  </div>
                </div>

                <div className="col-span-2 p-2.5 rounded-xl bg-[var(--hy-primary-soft)] border border-[var(--hy-primary-soft-border)] flex items-center justify-between gap-2">
                  <div className="text-[11px] text-[var(--hy-primary)] flex items-center gap-1.5 font-semibold">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>پیش‌بینی هزینه ماه آینده</span>
                  </div>
                  <div className="font-extrabold text-[var(--hy-text)] tabular-nums text-xs">
                    {diagnostics.nextMonthForecast.totalPredicted > 0
                      ? formatCurrency(diagnostics.nextMonthForecast.totalPredicted)
                      : 'در حال جمع‌آوری'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  handleSendMessage(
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
                <Lightbulb className="w-4 h-4" style={{ color: 'var(--hy-primary)' }} />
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
                          onClick={() => handleSendMessage(query)}
                          disabled={isLoading}
                          className="w-full text-right p-2.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-primary-soft)] hover:border-[var(--hy-primary-soft-border)] text-[var(--hy-text)] text-xs transition-colors cursor-pointer block leading-snug"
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
      ) : (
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
            <div className="hy-card p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 w-fit">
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
                  handleSendMessage('تحلیل کامل بودجه ماه جاری، قبوض در انتظار پرداخت و راهکارهای کاهش هزینه خانه را بده')
                }
                className="hy-btn-soft w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>اجرای تحلیل بودجه</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tool 2: Next-Month Forecast & Installment Audit */}
            <div className="hy-card p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-700 w-fit">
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
                  handleSendMessage('وضعیت اقساط فعال و پیش‌بینی مخارج و بودجه ماه آینده را تحلیل کن')
                }
                className="hy-btn-primary w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>تحلیل اقساط و ماه آینده</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tool 3: Fleet / Vehicle & Oil Change Advisor */}
            <div className="hy-card p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-xl bg-sky-50 text-sky-700 w-fit">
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
                  handleSendMessage('گزارش وضعیت خودروها، کیلومتر تعویض روغن و انقضای بیمه‌ها را بده')
                }
                className="hy-btn-soft w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>بررسی ناوگان خودرو</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tool 4: Personalized Seasonal Service Plan */}
            <div className="hy-card p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-xl bg-amber-50 text-amber-800 w-fit">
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
                  handleSendMessage('برنامه سرویس فصلی اختصاصی برای وسایل خانه من به همراه وضعیت گارانتی‌ها را بنویس')
                }
                className="hy-btn-primary w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>تولید چک‌لیست فصلی</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tool 5: Photo Error / Label Diagnosis */}
            <div className="hy-card p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-xl bg-blue-50 text-blue-700 w-fit">
                  <Camera className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-[var(--hy-text)] text-sm">
                  تشخیص ارور و عیب‌یابی از روی عکس
                </h3>
                <p className="text-xs text-[var(--hy-text-muted)] leading-relaxed">
                  از صفحه نمایشگر پکیج، لباسشویی، کد خطا یا برچسب مشخصات دستگاه عکس بگیرید تا دستیار آن را بررسی کند.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('chat');
                  setTimeout(() => fileInputRef.current?.click(), 50);
                }}
                className="w-full py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-[#FFFFFF] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>انتخاب عکس و ارسال به گفتگو</span>
              </button>
            </div>

            {/* Tool 6: Unpaid Bills & Backlog Prioritizer */}
            <div className="hy-card p-5 rounded-2xl flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 w-fit">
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
                  handleSendMessage('گزارش کامل وضعیت خانه، وظایف باز، کمبودهای انبارک و اولویت‌های فوری را بده')
                }
                className="hy-btn-soft w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>اولویت‌بندی فوری</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Tool 7: Direct Shopping Receipt Scanner */}
            {onNavigate && (
              <div className="hy-card p-5 rounded-2xl flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="p-2.5 rounded-xl bg-purple-50 text-purple-700 w-fit">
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
                  className="hy-btn-soft w-full py-2 rounded-xl border border-[var(--hy-border)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>باز کردن اسکنر خرید</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Tool 8: Warranty & Document Inspector */}
            {onNavigate && (
              <div className="hy-card p-5 rounded-2xl flex flex-col justify-between space-y-4">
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
                  className="hy-btn-soft w-full py-2 rounded-xl border border-[var(--hy-border)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>مشاهده اسناد خانه</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
