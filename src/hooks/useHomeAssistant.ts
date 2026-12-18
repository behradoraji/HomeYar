import { useState, useEffect, useRef, useMemo, useId } from 'react';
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
  AssistantAction,
  UserRole,
} from '../types';
import { REMINDER_TYPE_TO_MODULE, isEmbeddedIframe } from '../services/storageService';
import { callAuthenticatedAiEndpoint } from '../services/aiApiService';
import { buildComprehensiveNextMonthForecast } from '../utils/expenseForecast';
import { getDaysUntilPersianDate, getTodayPersian, PERSIAN_MONTHS } from '../utils/persianDate';
import { toPersianDigits, formatCurrency } from '../utils/formatters';

export interface HomeAssistantEngineProps {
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
  onMessageSent?: () => void;
}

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

const ASSISTANT_CHAT_SYNC_EVENT = 'homeyar:assistant-chat-sync';

export const useHomeAssistant = ({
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
  onMessageSent,
}: HomeAssistantEngineProps) => {
  const instanceId = useId();
  const isGuest = currentUserRole === 'guest';
  const storageKey = `homeyar_assistant_chat_${currentHome.id}`;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const sendRecordedImmediatelyRef = useRef<boolean>(false);
  const liveTranscriptRef = useRef<string>('');
  const ignoreTranscriptUpdatesRef = useRef<boolean>(false);
  const recordingSessionIdRef = useRef<number>(0);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const ttsRequestSeqRef = useRef<number>(0);
  const inFlightSendRef = useRef<boolean>(false);
  const lastSentSignatureRef = useRef<{ sig: string; at: number } | null>(null);
  const ttsInFlightRef = useRef<boolean>(false);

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

    const attentionCount =
      unpaidBills.length + expiringWarranties.length + activeRepairs.length + openTasks.length;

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
      attentionCount,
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

می‌توانید سوال فنی بپرسید، گزارش اقساط، قبوض و خودروها یا **پیش‌بینی مخارج ماه آینده** را بخواهید، با دستور متنی/صوتی **وظیفه، خرید، یادآور، هزینه یا گزارش خرابی** ثبت کنید، یا **عکس ارور دستگاه / قبض** را ارسال نمایید.`,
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
      // Ignore
    }
    return 'Kore';
  });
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
    ignoreTranscriptUpdatesRef.current = true;
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.onstart = null;
        if (typeof rec.abort === 'function') {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch {
        // Ignore
      }
    }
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
        // Ignore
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

    if (ttsInFlightRef.current) return;
    ttsInFlightRef.current = true;
    setLoadingTtsMsgId(msgId);
    try {
      const apiRes = await callAuthenticatedAiEndpoint(
        '/api/ai/tts',
        {
          homeId: currentHome.id,
          text: cleanedText,
          voiceName: ttsVoice,
        },
        { emitOn401: false }
      );
      if (ttsRequestSeqRef.current !== seqId) return;

      const data = apiRes.data;
      if (apiRes.ok && data?.audioBase64) {
        const mime = data.mimeType || 'audio/wav';
        const dataUri = `data:${mime};base64,${data.audioBase64}`;
        ttsCacheRef.current.set(cacheKey, dataUri);
        setLoadingTtsMsgId((prev) => (prev === msgId ? null : prev));
        await playAudioDataUri(msgId, dataUri, seqId);
        return;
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
    } finally {
      ttsInFlightRef.current = false;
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

  const executeAssistantAction = (
    action?: AssistantAction | AssistantPendingAction,
    targetMsgId?: string
  ): string | undefined => {
    if (!action || isGuest) return undefined;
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

    if (action.type === 'create_member' && action.member?.name?.trim()) {
      if (currentUserRole !== 'owner' && currentUserRole !== 'admin') {
        return '⛔ افزودن عضو جدید فقط برای مالک یا مدیر خانه مجاز است.';
      }

      const memberName = action.member.name.trim();
      const alreadyExists = familyMembers.some(
        (m) => m.name.trim().toLowerCase() === memberName.toLowerCase()
      );
      if (alreadyExists) {
        return `ℹ️ عضو «${memberName}» از قبل در فهرست اعضای این خانه ثبت شده است.`;
      }

      const requestedRole: UserRole =
        action.member.role === 'admin'
          ? 'admin'
          : action.member.role === 'guest'
            ? 'guest'
            : 'member';
      const cleanEmail = action.member.email?.trim().toLowerCase() || '';
      const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail);
      const safeRole: UserRole = requestedRole === 'admin' && !hasValidEmail ? 'member' : requestedRole;
      const relation =
        action.member.relation?.trim() || (safeRole === 'guest' ? 'مهمان' : 'عضو خانواده');
      const roleLabel =
        safeRole === 'admin' ? 'مدیر خانواده' : safeRole === 'guest' ? 'مهمان' : 'عضو خانواده';
      const cleanUsername = action.member.username?.trim().toLowerCase() || '';
      const cleanPassword = action.member.password?.trim() || '';

      if (
        cleanUsername &&
        /^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/.test(cleanUsername) &&
        cleanPassword.length >= 4 &&
        onCreateMemberAccount
      ) {
        if (targetMsgId) {
          void onCreateMemberAccount({
            name: memberName,
            username: cleanUsername,
            password: cleanPassword,
            relation,
            role: safeRole,
            phone: action.member.phone?.trim() || undefined,
            email: hasValidEmail ? cleanEmail : undefined,
          })
            .then(() => {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === targetMsgId
                    ? {
                        ...m,
                        executedActionSummary: `👥 عضو «${memberName}» با حساب کاربری @${cleanUsername} ساخته و به خانه اضافه شد.`,
                      }
                    : m
                )
              );
            })
            .catch((err: unknown) => {
              const errMsg =
                err instanceof Error ? err.message : 'خطا در ایجاد حساب کاربری عضو جدید.';
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === targetMsgId
                    ? { ...m, executedActionSummary: `⚠️ ${errMsg}` }
                    : m
                )
              );
            });
          return `⏳ در حال ساخت حساب کاربری برای «${memberName}»...`;
        }
      }

      if (onAddMember) {
        onAddMember({
          homeId: currentHome.id,
          name: memberName,
          relation,
          role: safeRole,
          phone: action.member.phone?.trim() || '',
          email: hasValidEmail ? cleanEmail : '',
          avatar: safeRole === 'guest' ? '🙋' : '👩‍💼',
          joinedDate: todayStr,
        });
        const adminFallbackNote =
          requestedRole === 'admin' && !hasValidEmail
            ? ' (برای نقش مدیر نیاز به ایمیل است، با نقش عضو ثبت شد)'
            : '';
        return `👥 عضو جدید «${memberName}» (${relation} · ${roleLabel}) به خانه اضافه شد.${adminFallbackNote}`;
      }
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
    if (pa.type === 'create_member' && pa.member) {
      return `افزودن عضو «${pa.member.name}» (${pa.member.relation || 'عضو خانواده'})`;
    }
    return 'عملیات پیشنهادی دستیار';
  };

  const handleConfirmPendingActions = (msgId: string) => {
    if (isGuest) return;
    const targetMsg = messages.find((m) => m.id === msgId);
    if (!targetMsg?.pendingActions || targetMsg.pendingActions.length === 0) return;

    const selMap = selectedPendingByMsg[msgId] || {};
    const toExecute = targetMsg.pendingActions.filter((pa) => selMap[pa.id] !== false);
    if (toExecute.length === 0) return;

    const summaries = toExecute
      .map((act) => executeAssistantAction(act, msgId))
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

  // Persist chat per home & broadcast to sibling assistant views (e.g. mini widget <-> full module)
  useEffect(() => {
    try {
      const trimmed = messages.slice(-30).map((m, i, arr) =>
        i < arr.length - 3 && (m.imageDataUrl || m.audioDataUrl)
          ? { ...m, imageDataUrl: undefined, audioDataUrl: undefined }
          : m
      );
      localStorage.setItem(storageKey, JSON.stringify(trimmed));
      window.dispatchEvent(
        new CustomEvent(ASSISTANT_CHAT_SYNC_EVENT, {
          detail: { homeId: currentHome.id, sourceId: instanceId },
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [messages, storageKey, currentHome.id, instanceId]);

  useEffect(() => {
    const handleSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{ homeId?: string; sourceId?: string }>).detail;
      if (!detail || detail.homeId !== currentHome.id || detail.sourceId === instanceId) return;
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages((prev) => {
              const prevLast = prev[prev.length - 1]?.id;
              const nextLast = parsed[parsed.length - 1]?.id;
              if (prev.length === parsed.length && prevLast === nextLast) return prev;
              return parsed;
            });
          }
        }
      } catch {
        // Ignore
      }
    };
    window.addEventListener(ASSISTANT_CHAT_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(ASSISTANT_CHAT_SYNC_EVENT, handleSync);
  }, [currentHome.id, instanceId, storageKey]);

  const handleResetChat = () => {
    stopSpeaking();
    const welcome = [buildWelcomeMessage()];
    setMessages(welcome);
    setAttachedImage(null);
    setAttachedAudio(null);
    setInputValue('');
    try {
      localStorage.setItem(storageKey, JSON.stringify(welcome));
      window.dispatchEvent(
        new CustomEvent(ASSISTANT_CHAT_SYNC_EVENT, {
          detail: { homeId: currentHome.id, sourceId: instanceId },
        })
      );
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
      };
      img.onerror = () => {
        setAttachedImage(rawDataUrl);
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
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSendMessage = async (
    textToSend?: string,
    overrideImage?: string,
    overrideAudio?: { dataUrl: string; durationSec: number },
    clearComposer = false
  ) => {
    const imgToSend = overrideImage ?? attachedImage ?? undefined;
    const audioToSend = overrideAudio ?? attachedAudio ?? undefined;
    const text = (textToSend ?? inputValue).trim();
    if ((!text && !imgToSend && !audioToSend) || isLoading || inFlightSendRef.current) return;

    const sendSig = `${currentHome.id}::${text}::${imgToSend ? imgToSend.length : 0}::${audioToSend ? audioToSend.dataUrl.length : 0}`;
    const nowMs = Date.now();
    if (
      lastSentSignatureRef.current &&
      lastSentSignatureRef.current.sig === sendSig &&
      nowMs - lastSentSignatureRef.current.at < 2500
    ) {
      return;
    }
    inFlightSendRef.current = true;
    lastSentSignatureRef.current = { sig: sendSig, at: nowMs };

    ignoreTranscriptUpdatesRef.current = true;
    liveTranscriptRef.current = '';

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

    if (isListening) {
      stopVoiceRecording('cancel');
    }

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textToSend || clearComposer) setInputValue('');
    if (!overrideImage) setAttachedImage(null);
    if (!overrideAudio) setAttachedAudio(null);
    onMessageSent?.();
    setIsLoading(true);

    const fetchController = new AbortController();
    const fetchTimer = window.setTimeout(() => fetchController.abort(), 50000);
    try {
      const historyPayload = nextMessages
        .slice(-7, -1)
        .map((m) => ({
          sender: m.sender,
          text: m.text.length > 400 ? `${m.text.slice(0, 400)}…` : m.text,
        }));

      const apiRes = await callAuthenticatedAiEndpoint(
        '/api/ai/assistant',
        {
          homeId: currentHome.id,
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
        },
        { signal: fetchController.signal, emitOn401: true }
      );

      const data = apiRes.data || {};
      if (!apiRes.ok) {
        const errMsg =
          apiRes.error ||
          'در حال حاضر پاسخ‌گویی دستیار هوشمند ممکن نشد. لطفاً لحظاتی دیگر دوباره تلاش کنید.';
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
      const assistantMsgId = `assistant_${Date.now()}`;
      const shouldAutoExecSingle =
        data.assistantAction &&
        (!data.assistantAction.id || !pendingIds.has(data.assistantAction.id)) &&
        (data.assistantAction.type === 'create_task' ||
          data.assistantAction.type === 'create_shopping' ||
          data.assistantAction.type === 'create_maintenance' ||
          data.assistantAction.type === 'create_member');

      const executedActionSummary = shouldAutoExecSingle
        ? executeAssistantAction(data.assistantAction, assistantMsgId)
        : undefined;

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
        pendingActions: !isGuest && pendingActions.length > 0 ? pendingActions : undefined,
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
      inFlightSendRef.current = false;
      setIsLoading(false);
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
    ignoreTranscriptUpdatesRef.current = false;
    recordingSessionIdRef.current += 1;
    const currentSessionId = recordingSessionIdRef.current;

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
          const spoken = liveTranscriptRef.current.trim();
          liveTranscriptRef.current = '';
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
              const combinedText = baseText
                ? spoken
                  ? `${baseText} ${spoken}`
                  : baseText
                : spoken;
              setInputValue('');
              void handleSendMessage(combinedText || undefined, undefined, audioPayload, true);
            } else {
              setAttachedAudio(audioPayload);
            }
          };
          reader.readAsDataURL(blob);
        };

        recorder.start(250);
        setIsListening(true);

        if (speechRecognitionCtor) {
          try {
            const recognition = new speechRecognitionCtor();
            recognition.lang = 'fa-IR';
            recognition.interimResults = true;
            recognition.continuous = true;
            recognition.onresult = (event: any) => {
              if (
                ignoreTranscriptUpdatesRef.current ||
                recordingSessionIdRef.current !== currentSessionId
              ) {
                return;
              }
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
              // Silent fallback
            };
            recognitionRef.current = recognition;
            recognition.start();
          } catch {
            // Audio still records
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
          if (
            ignoreTranscriptUpdatesRef.current ||
            recordingSessionIdRef.current !== currentSessionId
          ) {
            return;
          }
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

  return {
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
  };
};
