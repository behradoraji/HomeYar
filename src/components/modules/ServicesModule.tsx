import React, { useState, useEffect, useRef } from 'react';
import {
  UtilityService,
  CustomServiceType,
  UserRole,
  NavigationDeepLink,
  RecurringTemplate,
  InstallmentPlan,
  AppLanguage,
} from '../../types';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import { getDaysUntilPersianDate, getTodayPersian } from '../../utils/persianDate';
import {
  Zap,
  Droplet,
  Flame,
  Wifi,
  Building2,
  Trash2,
  Plus,
  AlertTriangle,
  ShieldCheck,
  Settings2,
  BellRing,
  Receipt,
  Camera,
  Image as ImageIcon,
  Volume2,
  CheckCircle2,
  Upload,
  ScanLine,
  Loader2,
  Repeat,
  Power,
  Mic,
  Square,
  CalendarClock,
  ArrowUpRight,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { CurrencyInput } from '../common/CurrencyInput';
import { AudioAlertStudio } from '../common/AudioAlertStudio';
import { CameraCaptureModal } from '../common/CameraCaptureModal';
import {
  getServiceTypesByHome,
  addServiceType,
  deleteServiceType,
  addNotification,
} from '../../services/storageService';
import { callAuthenticatedAiEndpoint } from '../../services/aiApiService';
import {
  AUDIO_CONFIG_UPDATED_EVENT,
  AudioAlertConfig,
  AudioAlertScope,
  getAudioAlertConfig,
  getBillProfileKey,
  getInstallmentProfileKey,
  getScopeDefaultKey,
  playProfileAudioAlert,
  stopActiveAlertAudio,
} from '../../utils/customAudioAlert';

interface ServicesModuleProps {
  homeId: string;
  utilities: UtilityService[];
  installments?: InstallmentPlan[];
  recurringTemplates?: RecurringTemplate[];
  currentUserRole?: UserRole;
  language?: AppLanguage;
  focusTarget?: NavigationDeepLink | null;
  onAddUtility: (service: Omit<UtilityService, 'id'>) => void;
  onUpdateUtility?: (service: UtilityService) => void;
  onToggleUtilityPayment: (
    utilityId: string,
    receiptInfo?: { receiptNumber?: string; receiptImage?: string }
  ) => void;
  onDeleteUtility: (utilityId: string) => void;
  onAddRecurringTemplate?: (tpl: Omit<RecurringTemplate, 'id' | 'createdAt'>) => void;
  onToggleRecurringTemplate?: (tpl: RecurringTemplate) => void;
  onDeleteRecurringTemplate?: (id: string) => void;
  onGenerateRecurringNow?: () => void;
  onNavigateToInstallments?: () => void;
}

const DEFAULT_SERVICE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  electricity: Zap,
  water: Droplet,
  gas: Flame,
  internet: Wifi,
  building_charge: Building2,
  waste_cleaning: ShieldCheck,
};

export const ServicesModule: React.FC<ServicesModuleProps> = ({
  homeId,
  utilities,
  installments = [],
  recurringTemplates = [],
  currentUserRole = 'owner',
  language = 'fa',
  focusTarget,
  onAddUtility,
  onUpdateUtility,
  onToggleUtilityPayment,
  onDeleteUtility,
  onAddRecurringTemplate,
  onToggleRecurringTemplate,
  onDeleteRecurringTemplate,
  onGenerateRecurringNow,
  onNavigateToInstallments,
}) => {
  const isEn = language === 'en';
  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';
  const [filterType, setFilterType] = useState<string>('all');
  const [highlightedUtilityId, setHighlightedUtilityId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isTypeManagerOpen, setIsTypeManagerOpen] = useState(false);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [audioStudioState, setAudioStudioState] = useState<{
    isOpen: boolean;
    scope: AudioAlertScope;
    itemId: string;
  }>({ isOpen: false, scope: 'bills', itemId: '' });
  const [audioConfig, setAudioConfig] = useState<AudioAlertConfig>(() =>
    getAudioAlertConfig(homeId)
  );
  const [playingAlertKey, setPlayingAlertKey] = useState<string | null>(null);

  const [recForm, setRecForm] = useState({
    title: '',
    category: 'building_charge',
    amount: 0,
    dayOfMonth: 1,
    provider: '',
    billingId: '',
    paymentId: '',
    autoGenerate: true,
  });
  const [utilityToDelete, setUtilityToDelete] = useState<UtilityService | null>(null);
  const [billToPay, setBillToPay] = useState<UtilityService | null>(null);
  const [receiptToPreview, setReceiptToPreview] = useState<UtilityService | null>(null);
  const [payReceiptNumber, setPayReceiptNumber] = useState('');
  const [payReceiptImage, setPayReceiptImage] = useState('');
  const [alarmDismissedBanner, setAlarmDismissedBanner] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [rawBarcodeInput, setRawBarcodeInput] = useState('');
  const [isScanningBarcode, setIsScanningBarcode] = useState(false);
  const [barcodeScanFeedback, setBarcodeScanFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [barcodePreviewImage, setBarcodePreviewImage] = useState('');
  const [cameraTarget, setCameraTarget] = useState<'bill_barcode' | 'pay_receipt' | null>(null);
  const payReceiptFileRef = useRef<HTMLInputElement>(null);
  const billBarcodeFileRef = useRef<HTMLInputElement>(null);
  const alertedBillsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setAudioConfig(getAudioAlertConfig(homeId));
    setServiceTypes(getServiceTypesByHome(homeId));
  }, [homeId]);

  useEffect(() => {
    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent<{ homeId?: string; config?: AudioAlertConfig }>).detail;
      if (detail?.homeId === homeId && detail.config) {
        setAudioConfig(detail.config);
      } else {
        setAudioConfig(getAudioAlertConfig(homeId));
      }
    };
    window.addEventListener(AUDIO_CONFIG_UPDATED_EVENT, handleSync);
    return () => {
      window.removeEventListener(AUDIO_CONFIG_UPDATED_EVENT, handleSync);
      stopActiveAlertAudio();
    };
  }, [homeId]);

  useEffect(() => {
    if (!focusTarget || focusTarget.module !== 'services') return;
    const rawId = focusTarget.itemId?.trim();
    const rawTitle = focusTarget.itemTitle
      ?.replace(/^آلارم سررسید قبض:\s*/i, '')
      .trim()
      .toLowerCase();

    const matched =
      (rawId && utilities.find((u) => u.id === rawId)) ||
      (rawTitle &&
        utilities.find((u) => {
          const t = u.title.trim().toLowerCase();
          return t === rawTitle || t.includes(rawTitle) || rawTitle.includes(t);
        })) ||
      (focusTarget.dueDate && utilities.find((u) => u.dueDate === focusTarget.dueDate)) ||
      null;

    if (!matched) return;
    setFilterType('all');
    setHighlightedUtilityId(matched.id);

    const t1 = window.setTimeout(() => {
      document.getElementById(`hy-bill-${matched.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 120);
    const t2 = window.setTimeout(() => setHighlightedUtilityId(null), 3600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusTarget, utilities]);

  const [serviceTypes, setServiceTypes] = useState<CustomServiceType[]>(() =>
    getServiceTypesByHome(homeId)
  );
  const [newTypeLabel, setNewTypeLabel] = useState('');

  const [formData, setFormData] = useState<Partial<UtilityService>>({
    serviceType: serviceTypes[0]?.id || 'electricity',
    title: '',
    billingId: '',
    paymentId: '',
    provider: '',
    period: '',
    billAmount: 0,
    dueDate: getTodayPersian().str,
    paymentStatus: 'unpaid',
    receiptNumber: '',
    receiptImage: '',
  });

  // Near-due (<= 3 days) or overdue unpaid bills
  const urgentDueBills = utilities.filter((u) => {
    if (u.paymentStatus === 'paid') return false;
    const daysLeft = getDaysUntilPersianDate(u.dueDate);
    return daysLeft !== null && daysLeft <= 3;
  });

  // Near-due (<= 3 days) or overdue active installments
  const urgentDueInstallments = installments.filter((inst) => {
    if (inst.status !== 'active') return false;
    const daysLeft = getDaysUntilPersianDate(inst.nextDueDate);
    return daysLeft !== null && daysLeft <= 3;
  });

  // Emit in-app notification once per near-due/overdue bill in session
  useEffect(() => {
    urgentDueBills.forEach((bill) => {
      const key = `${homeId}_${bill.id}`;
      if (!alertedBillsRef.current.has(key)) {
        alertedBillsRef.current.add(key);
        const daysLeft = getDaysUntilPersianDate(bill.dueDate);
        const formattedDue = toPersianDigits(bill.dueDate, language);
        const statusText =
          daysLeft !== null && daysLeft < 0
            ? `سررسید آن (${formattedDue}) گذشته است`
            : daysLeft === 0
              ? `مهلت پرداخت آن امروز (${formattedDue}) است`
              : `${toPersianDigits(daysLeft || 0, language)} روز تا سررسید (${formattedDue}) باقی مانده`;
        addNotification({
          homeId,
          title: `آلارم سررسید قبض: ${bill.title}`,
          message: `قبض «${bill.title}» به مبلغ ${formatCurrency(bill.billAmount, language)} ${statusText}.`,
          type: 'bill_due',
          targetModule: 'services',
          targetItemId: bill.id,
        });
      }
    });
  }, [homeId, urgentDueBills, language]);

  const handleTriggerAlertSound = async (
    key: string,
    scope: AudioAlertScope,
    itemId?: string
  ) => {
    if (playingAlertKey === key) {
      stopActiveAlertAudio();
      setPlayingAlertKey(null);
      return;
    }
    setPlayingAlertKey(key);
    await playProfileAudioAlert({
      homeId,
      scope,
      itemId,
      onEnded: () => setPlayingAlertKey(null),
    });
  };

  const handleOpenAdd = () => {
    setFormData({
      serviceType: serviceTypes[0]?.id || 'electricity',
      title: '',
      billingId: '',
      paymentId: '',
      provider: '',
      period: '',
      billAmount: 0,
      dueDate: getTodayPersian().str,
      paymentStatus: 'unpaid',
      receiptNumber: '',
      receiptImage: '',
    });
    setRawBarcodeInput('');
    setBarcodePreviewImage('');
    setBarcodeScanFeedback(null);
    setIsScanningBarcode(false);
    setIsAddModalOpen(true);
  };

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    onResult: (dataUrl: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onResult(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const compressBillImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('خطا در خواندن فایل تصویر قبض'));
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result) {
          reject(new Error('تصویر معتبر نیست'));
          return;
        }
        const img = new Image();
        img.onerror = () => resolve(result);
        img.onload = () => {
          const maxDim = 1400;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(result);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = result;
      };
      reader.readAsDataURL(file);
    });

  const detectBarcodeFromImageDataUrl = async (dataUrl: string): Promise<string | undefined> => {
    try {
      const DetectorClass = (window as unknown as {
        BarcodeDetector?: new (opts?: { formats?: string[] }) => {
          detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
        };
      }).BarcodeDetector;
      if (!DetectorClass) return undefined;

      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image decode failed'));
        img.src = dataUrl;
      });
      const detector = new DetectorClass({
        formats: ['code_128', 'code_39', 'ean_13', 'itf', 'qr_code'],
      });
      const results = await detector.detect(img);
      const raw = results.find((r) => r.rawValue && /\d{8,}/.test(r.rawValue))?.rawValue;
      return raw?.trim();
    } catch {
      return undefined;
    }
  };

  const inFlightBarcodeScanRef = useRef(false);

  const scanBillBarcode = async (payload: { imageDataUrl?: string; rawBarcode?: string }) => {
    if (inFlightBarcodeScanRef.current) return;
    if (!payload.imageDataUrl && !payload.rawBarcode?.trim()) {
      setBarcodeScanFeedback({
        type: 'error',
        message: isEn
          ? 'Please select a bill image or enter the 26-digit barcode.'
          : 'لطفاً تصویر قبض یا کد ۲۶ رقمی بارکد را وارد کنید.',
      });
      return;
    }

    inFlightBarcodeScanRef.current = true;
    setIsScanningBarcode(true);
    setBarcodeScanFeedback(null);
    try {
      const apiRes = await callAuthenticatedAiEndpoint('/api/bills/scan-barcode', {
        homeId,
        ...payload,
      });
      const data = apiRes.data;
      if (!apiRes.ok || !data?.success || !data?.decoded) {
        setBarcodeScanFeedback({
          type: 'error',
          message:
            apiRes.error ||
            data?.error ||
            (isEn
              ? 'Barcode could not be decoded. Try entering the 26-digit barcode manually.'
              : 'بارکد یا اطلاعات قبض شناسایی نشد. می‌توانید کد ۲۶ رقمی را دستی وارد کنید.'),
        });
        return;
      }

      const d = data.decoded as {
        barcode26?: string;
        billingId?: string;
        paymentId?: string;
        billAmount?: number;
        dueDate?: string;
        serviceType?: string;
        title?: string;
        provider?: string;
        period?: string;
      };

      const matchedTypeId =
        serviceTypes.find((st) => st.id === d.serviceType)?.id || formData.serviceType || 'electricity';

      setFormData((prev) => ({
        ...prev,
        serviceType: matchedTypeId,
        title: d.title || prev.title || (isEn ? 'Utility Bill' : 'قبض خدماتی'),
        billingId: d.billingId || prev.billingId || '',
        paymentId: d.paymentId || prev.paymentId || '',
        billAmount:
          typeof d.billAmount === 'number' && d.billAmount > 0 ? d.billAmount : prev.billAmount || 0,
        dueDate: d.dueDate && /^\d{4}\/\d{2}\/\d{2}$/.test(d.dueDate) ? d.dueDate : prev.dueDate,
        provider: d.provider || prev.provider || '',
        period: d.period || prev.period || '',
      }));

      if (d.barcode26) {
        setRawBarcodeInput(d.barcode26);
      }

      const filledSummary: string[] = [];
      if (d.billingId) filledSummary.push(`${isEn ? 'Bill ID' : 'شناسه قبض'}: ${toPersianDigits(d.billingId, language)}`);
      if (d.paymentId) filledSummary.push(`${isEn ? 'Pay ID' : 'شناسه پرداخت'}: ${toPersianDigits(d.paymentId, language)}`);
      if (d.billAmount && d.billAmount > 0) filledSummary.push(`${isEn ? 'Amount' : 'مبلغ'}: ${formatCurrency(d.billAmount, language)}`);
      if (d.dueDate) filledSummary.push(`${isEn ? 'Due' : 'سررسید'}: ${toPersianDigits(d.dueDate, language)}`);

      setBarcodeScanFeedback({
        type: 'success',
        message:
          filledSummary.length > 0
            ? `${isEn ? 'Extracted from barcode' : 'اطلاعات از بارکد خوانده شد'} (${filledSummary.join(' · ')})`
            : isEn
              ? 'Bill details extracted into the form.'
              : 'مشخصات قبض استخراج و در فرم ثبت شد.',
      });
    } catch {
      setBarcodeScanFeedback({
        type: 'error',
        message: isEn
          ? 'Could not reach barcode scanner service.'
          : 'خطا در ارتباط با سرویس اسکن بارکد؛ لطفاً دوباره تلاش کنید.',
      });
    } finally {
      inFlightBarcodeScanRef.current = false;
      setIsScanningBarcode(false);
    }
  };

  const handleBillBarcodeImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsScanningBarcode(true);
    setBarcodeScanFeedback(null);
    try {
      const compressed = await compressBillImage(file);
      setBarcodePreviewImage(compressed);
      const clientDetectedBarcode = await detectBarcodeFromImageDataUrl(compressed);
      if (clientDetectedBarcode) {
        setRawBarcodeInput(clientDetectedBarcode);
      }
      await scanBillBarcode({
        imageDataUrl: compressed,
        rawBarcode: clientDetectedBarcode || rawBarcodeInput || undefined,
      });
    } catch {
      setIsScanningBarcode(false);
      setBarcodeScanFeedback({
        type: 'error',
        message: isEn ? 'Error processing barcode image.' : 'خطا در پردازش تصویر بارکد قبض.',
      });
    }
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title) return;

    const isPaidStatus = formData.paymentStatus === 'paid';
    onAddUtility({
      homeId,
      serviceType: formData.serviceType || 'electricity',
      title: formData.title,
      billingId: formData.billingId || '—',
      paymentId: formData.paymentId || '—',
      provider: formData.provider || (isEn ? 'Utility Provider' : 'سازمان مربوطه'),
      period: formData.period || (isEn ? 'Current Period' : 'دوره جاری'),
      billAmount: Math.max(0, Number(formData.billAmount) || 0),
      dueDate: formData.dueDate || getTodayPersian().str,
      paymentStatus: (formData.paymentStatus as UtilityService['paymentStatus']) || 'unpaid',
      paidAt: isPaidStatus ? getTodayPersian().str : undefined,
      receiptNumber: formData.receiptNumber?.trim() || undefined,
      receiptImage: formData.receiptImage || undefined,
    });

    setIsAddModalOpen(false);
  };

  const handleOpenPayModal = (util: UtilityService) => {
    setBillToPay(util);
    setPayReceiptNumber(util.receiptNumber || '');
    setPayReceiptImage(util.receiptImage || '');
  };

  const handleConfirmPaymentWithReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!billToPay) return;

    if (billToPay.paymentStatus === 'paid' && onUpdateUtility) {
      onUpdateUtility({
        ...billToPay,
        receiptNumber: payReceiptNumber.trim() || undefined,
        receiptImage: payReceiptImage || undefined,
      });
    } else {
      onToggleUtilityPayment(billToPay.id, {
        receiptNumber: payReceiptNumber.trim() || undefined,
        receiptImage: payReceiptImage || undefined,
      });
    }
    setBillToPay(null);
  };

  const handleAddNewServiceType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTypeLabel.trim()) return;

    addServiceType({
      homeId,
      label: newTypeLabel.trim(),
      iconName: 'zap',
      colorClass: 'hy-badge-primary',
    });

    setServiceTypes(getServiceTypesByHome(homeId));
    setNewTypeLabel('');
  };

  const handleDeleteCustomServiceType = (id: string) => {
    deleteServiceType(id);
    setServiceTypes(getServiceTypesByHome(homeId));
  };

  const billTemplates = recurringTemplates.filter((t) => t.kind === 'bill');

  const handleSaveRecurringBill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recForm.title.trim() || !onAddRecurringTemplate) return;
    onAddRecurringTemplate({
      homeId,
      kind: 'bill',
      title: recForm.title.trim(),
      category: recForm.category || 'building_charge',
      amount: Math.max(0, Number(recForm.amount) || 0),
      dayOfMonth: Math.min(29, Math.max(1, Number(recForm.dayOfMonth) || 1)),
      provider: recForm.provider.trim() || undefined,
      billingId: recForm.billingId.trim() || undefined,
      paymentId: recForm.paymentId.trim() || undefined,
      isActive: true,
      autoGenerate: recForm.autoGenerate,
    });
    setRecForm({
      title: '',
      category: 'building_charge',
      amount: 0,
      dayOfMonth: 1,
      provider: '',
      billingId: '',
      paymentId: '',
      autoGenerate: true,
    });
  };

  const unpaidList = utilities.filter((u) => u.paymentStatus !== 'paid');
  const unpaidTotal = unpaidList.reduce((sum, u) => sum + u.billAmount, 0);

  const filteredUtilities = utilities.filter((u) => {
    if (filterType === 'all') return true;
    return u.serviceType === filterType;
  });

  const hasCustomBillsVoice =
    audioConfig.billsMode === 'custom' &&
    Boolean(
      audioConfig.clips[getScopeDefaultKey('bills')] ||
        Object.keys(audioConfig.clips).some((k) => k.startsWith('bill'))
    );
  const hasCustomInstVoice =
    audioConfig.installmentsMode === 'custom' &&
    Boolean(
      audioConfig.clips[getScopeDefaultKey('installments')] ||
        Object.keys(audioConfig.clips).some((k) => k.startsWith('inst'))
    );
  const totalCustomClipsCount = Object.keys(audioConfig.clips).length;

  const totalUrgentItems = urgentDueBills.length + urgentDueInstallments.length;

  return (
    <div className="space-y-5 pb-12">
      {/* Top Banner */}
      <div className="hy-card flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-5">
        <div>
          <div className="flex items-center gap-2 text-xs mb-1" style={{ color: 'var(--hy-text-muted)' }}>
            <span>{isEn ? 'Utilities & Municipal Services' : 'انشعابات و قبوض خدمات شهری'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {isEn
                ? `${unpaidList.length} pending bills`
                : `${toPersianDigits(unpaidList.length)} قبض منتظر پرداخت`}
            </span>
          </div>
          <h2 className="text-lg font-bold tracking-tight" style={{ color: 'var(--hy-text)' }}>
            {isEn
              ? 'Utility Bills & Custom Voice Alerts'
              : 'قبوض آب، برق، گاز، اینترنت و هشدارهای صوتی'}
          </h2>
          <p className="text-xs mt-1" style={{ color: 'var(--hy-text-muted)' }}>
            {isEn ? 'Current unpaid utility balance:' : 'جمع بدهی‌های جاری قبوض:'}{' '}
            <span className="font-bold tabular-nums" style={{ color: 'var(--hy-danger-text)' }}>
              {formatCurrency(unpaidTotal, language)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setAudioStudioState({ isOpen: true, scope: 'bills', itemId: '' })
            }
            className="hy-btn-soft flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
            title={
              isEn
                ? 'Record voice or upload custom audio file for bills and installments'
                : 'ضبط صدا یا آپلود فایل صوتی اختصاصی برای سررسید قبوض و اقساط'
            }
          >
            <Mic className="w-3.5 h-3.5" />
            <span>
              {isEn ? 'Voice / Audio Alerts' : 'ضبط و آپلود هشدار صوتی'}
              {totalCustomClipsCount > 0
                ? ` (${toPersianDigits(totalCustomClipsCount, language)})`
                : ''}
            </span>
          </button>

          {onAddRecurringTemplate && (
            <button
              type="button"
              onClick={() => setIsRecurringModalOpen(true)}
              className="hy-card-muted flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{ color: 'var(--hy-text)' }}
              title={
                isEn
                  ? 'Monthly recurring bills'
                  : 'تعریف قبوض تکرارشونده ماهانه (شارژ، اینترنت، آب و برق)'
              }
            >
              <Repeat className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
              <span>
                {isEn
                  ? `Recurring (${billTemplates.length})`
                  : `الگوهای ماهانه (${toPersianDigits(billTemplates.length)})`}
              </span>
            </button>
          )}

          {isAdminOrOwner && (
            <button
              type="button"
              onClick={() => setIsTypeManagerOpen(true)}
              className="hy-card-muted flex items-center gap-1.5 px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{ color: 'var(--hy-text)' }}
              title={
                isEn
                  ? 'Manage service categories'
                  : 'تعریف و مدیریت انواع خدمات و انشعابات جدید'
              }
            >
              <Settings2 className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
              <span>
                {isEn
                  ? `Categories (${serviceTypes.length})`
                  : `انواع خدمات (${toPersianDigits(serviceTypes.length)})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenAdd}
            className="hy-btn-primary flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Add Bill' : 'ثبت قبض جدید'}</span>
          </button>
        </div>
      </div>

      {/* Unified Near-Due / Overdue Alarm Bar (Bills + Installments) */}
      {totalUrgentItems > 0 && !alarmDismissedBanner && (
        <div className="hy-alert-danger p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="p-2 rounded-xl shrink-0"
              style={{
                backgroundColor: 'var(--hy-surface)',
                color: 'var(--hy-danger-text)',
                border: '1px solid var(--hy-danger-border)',
              }}
            >
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold">
                {isEn
                  ? `Upcoming & overdue dues (${totalUrgentItems} items)`
                  : `هشدار نزدیک شدن سررسید قبوض و اقساط (${toPersianDigits(totalUrgentItems)} مورد)`}
              </div>
              <p className="text-[11px] mt-0.5 leading-relaxed opacity-90">
                {[
                  ...urgentDueBills.map(
                    (b) => `${b.title} (${toPersianDigits(b.dueDate, language)})`
                  ),
                  ...urgentDueInstallments.map(
                    (i) =>
                      `${isEn ? 'Installment:' : 'قسط:'} ${i.title} (${toPersianDigits(
                        i.nextDueDate,
                        language
                      )})`
                  ),
                ].join(' · ')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                handleTriggerAlertSound(
                  'banner',
                  urgentDueBills.length > 0 ? 'bills' : 'installments',
                  urgentDueBills[0]?.id || urgentDueInstallments[0]?.id
                )
              }
              className="hy-hover-item flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer border whitespace-nowrap"
              style={{
                backgroundColor: 'var(--hy-surface)',
                borderColor: 'var(--hy-danger-border)',
                color: 'var(--hy-danger-text)',
              }}
            >
              {playingAlertKey === 'banner' ? (
                <Square className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>
                {playingAlertKey === 'banner'
                  ? isEn
                    ? 'Stop Alert'
                    : 'توقف پخش'
                  : hasCustomBillsVoice || hasCustomInstVoice
                    ? isEn
                      ? 'Play Custom Voice'
                      : 'پخش هشدار صوتی اختصاصی'
                    : isEn
                      ? 'Play Alert Sound'
                      : 'پخش هشدار صوتی'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setAudioStudioState({
                  isOpen: true,
                  scope: urgentDueBills.length > 0 ? 'bills' : 'installments',
                  itemId: urgentDueBills[0]?.id || urgentDueInstallments[0]?.id || '',
                })
              }
              className="hy-hover-item flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer border whitespace-nowrap"
              style={{
                backgroundColor: 'var(--hy-surface)',
                borderColor: 'var(--hy-danger-border)',
                color: 'var(--hy-text)',
              }}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{isEn ? 'Record / Upload' : 'ضبط / آپلود صدا'}</span>
            </button>

            {urgentDueBills.length > 0 && (
              <button
                type="button"
                onClick={() => handleOpenPayModal(urgentDueBills[0])}
                className="hy-btn-danger px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                {isEn ? 'Pay & Upload Receipt' : 'پرداخت و ثبت رسید'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setAlarmDismissedBanner(true)}
              className="px-2 py-1.5 text-[11px] font-medium opacity-80 hover:opacity-100 cursor-pointer"
            >
              {isEn ? 'Dismiss' : 'بستن'}
            </button>
          </div>
        </div>
      )}

      {/* Urgent Installments Audio Alert Strip (when active due installments exist) */}
      {urgentDueInstallments.length > 0 && (
        <div className="hy-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4" style={{ color: 'var(--hy-secondary)' }} />
              <span className="text-xs font-bold" style={{ color: 'var(--hy-text)' }}>
                {isEn
                  ? 'Due Installments Voice Reminders'
                  : 'یادآوری و هشدار صوتی اقساط نزدیک سررسید'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setAudioStudioState({ isOpen: true, scope: 'installments', itemId: '' })
                }
                className="hy-btn-soft flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                <Mic className="w-3 h-3" />
                <span>{isEn ? 'Configure Installment Audio' : 'تنظیم صدای اقساط'}</span>
              </button>
              {onNavigateToInstallments && (
                <button
                  type="button"
                  onClick={onNavigateToInstallments}
                  className="flex items-center gap-1 text-[11px] font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--hy-primary)' }}
                >
                  <span>{isEn ? 'Open Installments' : 'مشاهده همه اقساط'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {urgentDueInstallments.map((inst) => {
              const instKey = getInstallmentProfileKey(inst.id);
              const hasSpecificClip = Boolean(audioConfig.clips[instKey]);
              const isInstPlaying = playingAlertKey === `inst_${inst.id}`;
              return (
                <div
                  key={inst.id}
                  className="p-3 rounded-xl border flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: 'var(--hy-surface-muted)',
                    borderColor: 'var(--hy-border)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate" style={{ color: 'var(--hy-text)' }}>
                      {inst.title}
                    </div>
                    <div className="text-[11px] tabular-nums mt-0.5" style={{ color: 'var(--hy-text-muted)' }}>
                      {formatCurrency(inst.installmentAmount, language)} · {toPersianDigits(inst.nextDueDate, language)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleTriggerAlertSound(`inst_${inst.id}`, 'installments', inst.id)
                      }
                      className="hy-icon-btn p-1.5 rounded-lg border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--hy-surface)',
                        borderColor: hasSpecificClip ? 'var(--hy-primary-soft-border)' : 'var(--hy-border)',
                        color: hasSpecificClip ? 'var(--hy-primary)' : 'var(--hy-text-muted)',
                      }}
                      title={isEn ? 'Play installment voice alert' : 'پخش هشدار صوتی قسط'}
                    >
                      {isInstPlaying ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAudioStudioState({
                          isOpen: true,
                          scope: 'installments',
                          itemId: inst.id,
                        })
                      }
                      className="hy-icon-btn p-1.5 rounded-lg border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--hy-surface)',
                        borderColor: 'var(--hy-border)',
                        color: 'var(--hy-text-muted)',
                      }}
                      title={isEn ? 'Record or upload audio for this installment' : 'ضبط یا آپلود فایل صوتی اختصاصی برای این قسط'}
                    >
                      <Mic className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter Segmented Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <button
          onClick={() => setFilterType('all')}
          className={`px-3 py-1.5 rounded-xl font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
            filterType === 'all' ? 'hy-btn-primary' : 'hy-card-muted'
          }`}
          style={filterType === 'all' ? undefined : { color: 'var(--hy-text-muted)' }}
        >
          {isEn
            ? `All Services (${utilities.length})`
            : `همه خدمات و قبوض (${toPersianDigits(utilities.length)})`}
        </button>
        {serviceTypes.map((st) => (
          <button
            key={st.id}
            onClick={() => setFilterType(st.id)}
            className={`px-3 py-1.5 rounded-xl font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
              filterType === st.id ? 'hy-btn-primary' : 'hy-card-muted'
            }`}
            style={filterType === st.id ? undefined : { color: 'var(--hy-text-muted)' }}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Compact Utility Bills Grid */}
      {filteredUtilities.length === 0 ? (
        <div className="hy-card p-12 text-center space-y-3">
          <Zap className="w-10 h-10 mx-auto" style={{ color: 'var(--hy-text-subtle)' }} />
          <h3 className="text-sm font-bold" style={{ color: 'var(--hy-text)' }}>
            {isEn ? 'No utility bills recorded yet' : 'هیچ قبض یا خدمتی ثبت نشده است'}
          </h3>
          <p className="text-xs max-w-sm mx-auto" style={{ color: 'var(--hy-text-muted)' }}>
            {isEn
              ? 'Add electricity, water, gas, internet or building maintenance bills to track due dates and voice alerts.'
              : 'برای ثبت قبوض آب، برق، گاز، اینترنت یا شارژ ساختمان و دریافت یادآور صوتی سررسید اقدام کنید.'}
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer"
          >
            {isEn ? 'Add First Bill' : 'ثبت اولین قبض'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {filteredUtilities.map((util) => {
            const matchedType = serviceTypes.find((s) => s.id === util.serviceType);
            const label = matchedType?.label || util.serviceType;
            const Icon = DEFAULT_SERVICE_ICONS[util.serviceType] || Zap;
            const isPaid = util.paymentStatus === 'paid';
            const daysLeft = !isPaid ? getDaysUntilPersianDate(util.dueDate) : null;
            const isNearDue = daysLeft !== null && daysLeft <= 3;
            const billClipKey = getBillProfileKey(util.id);
            const hasBillCustomAudio = Boolean(audioConfig.clips[billClipKey]);
            const isBillPlaying = playingAlertKey === `bill_${util.id}`;

            return (
              <div
                key={util.id}
                id={`hy-bill-${util.id}`}
                className={`hy-card hy-card-interactive p-4 flex flex-col justify-between gap-3 ${
                  highlightedUtilityId === util.id ? 'ring-2 ring-[var(--hy-primary)]' : ''
                }`}
                style={
                  isNearDue && !isPaid
                    ? { borderColor: 'var(--hy-danger-border)' }
                    : undefined
                }
              >
                <div className="space-y-3">
                  {/* Compact Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`p-2 rounded-xl shrink-0 ${
                          isNearDue
                            ? 'hy-badge-danger'
                            : isPaid
                              ? 'hy-badge-neutral'
                              : 'hy-badge-warning'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3
                          className="font-bold text-xs truncate"
                          style={{ color: 'var(--hy-text)' }}
                          title={util.title}
                        >
                          {util.title}
                        </h3>
                        <span
                          className="text-[11px] block truncate mt-0.5"
                          style={{ color: 'var(--hy-text-subtle)' }}
                        >
                          {label} · {util.provider}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-lg shrink-0 ${
                        isPaid
                          ? 'hy-badge-success'
                          : isNearDue
                            ? 'hy-badge-danger'
                            : 'hy-badge-warning'
                      }`}
                    >
                      {isPaid
                        ? isEn
                          ? 'Paid'
                          : 'تسویه ✓'
                        : isEn
                          ? 'Pending'
                          : 'در انتظار'}
                    </span>
                  </div>

                  {/* Near-due Inline Alarm Tag */}
                  {isNearDue && (
                    <div className="hy-alert-danger flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {daysLeft !== null && daysLeft < 0
                          ? isEn
                            ? `Overdue (${util.dueDate})`
                            : `سررسید گذشته (${toPersianDigits(util.dueDate)})`
                          : daysLeft === 0
                            ? isEn
                              ? 'Due today!'
                              : 'مهلت پرداخت امروز!'
                            : isEn
                              ? `${daysLeft} days left`
                              : `${toPersianDigits(daysLeft || 0)} روز تا سررسید`}
                      </span>
                    </div>
                  )}

                  {/* Compact Amount Bar */}
                  <div
                    className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--hy-surface-muted)',
                      borderColor: 'var(--hy-border)',
                    }}
                  >
                    <span className="text-[11px] truncate" style={{ color: 'var(--hy-text-muted)' }}>
                      {util.period}
                    </span>
                    <span className="text-sm font-bold tabular-nums shrink-0" style={{ color: 'var(--hy-text)' }}>
                      {formatCurrency(util.billAmount, language)}
                    </span>
                  </div>

                  {/* Compact 2-Column Metadata */}
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-[11px]" style={{ color: 'var(--hy-text-muted)' }}>
                    <div className="truncate">
                      <span style={{ color: 'var(--hy-text-subtle)' }}>{isEn ? 'Bill: ' : 'قبض: '}</span>
                      <span className="font-mono font-semibold" style={{ color: 'var(--hy-text)' }}>
                        {toPersianDigits(util.billingId, language)}
                      </span>
                    </div>
                    <div className="truncate">
                      <span style={{ color: 'var(--hy-text-subtle)' }}>{isEn ? 'Pay: ' : 'پرداخت: '}</span>
                      <span className="font-mono font-semibold" style={{ color: 'var(--hy-text)' }}>
                        {toPersianDigits(util.paymentId, language)}
                      </span>
                    </div>
                    <div className="truncate">
                      <span style={{ color: 'var(--hy-text-subtle)' }}>{isEn ? 'Due: ' : 'سررسید: '}</span>
                      <span
                        className="font-semibold tabular-nums"
                        style={{ color: isNearDue ? 'var(--hy-danger-text)' : 'var(--hy-text)' }}
                      >
                        {toPersianDigits(util.dueDate, language)}
                      </span>
                    </div>
                    {util.receiptNumber ? (
                      <div className="truncate font-semibold" style={{ color: 'var(--hy-success-text)' }}>
                        <span>{isEn ? 'Ref: ' : 'رسید: '}</span>
                        <span className="font-mono">{toPersianDigits(util.receiptNumber, language)}</span>
                      </div>
                    ) : util.paidAt ? (
                      <div className="truncate font-semibold" style={{ color: 'var(--hy-success-text)' }}>
                        <span>{isEn ? 'Paid: ' : 'پرداخت: '}</span>
                        <span>{toPersianDigits(util.paidAt, language)}</span>
                      </div>
                    ) : (
                      <div className="truncate" style={{ color: 'var(--hy-text-subtle)' }}>
                        {isEn ? 'No receipt' : 'بدون رسید'}
                      </div>
                    )}
                  </div>
                </div>

                {/* Compact Footer Actions */}
                <div
                  className="pt-2.5 border-t flex items-center justify-between gap-1.5"
                  style={{ borderColor: 'var(--hy-border)' }}
                >
                  {isPaid ? (
                    <div className="flex items-center gap-1.5">
                      {isAdminOrOwner && (
                        <button
                          type="button"
                          onClick={() => onToggleUtilityPayment(util.id)}
                          className="hy-hover-item px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer"
                          style={{
                            backgroundColor: 'var(--hy-surface-muted)',
                            color: 'var(--hy-text-muted)',
                          }}
                        >
                          {isEn ? 'Undo' : 'لغو تسویه'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenPayModal(util)}
                        className="hy-btn-soft flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer"
                        title={isEn ? 'Receipt details' : 'ثبت یا ویرایش شماره و تصویر رسید'}
                      >
                        <Receipt className="w-3 h-3" />
                        <span>
                          {util.receiptNumber || util.receiptImage
                            ? isEn
                              ? 'Receipt'
                              : 'رسید'
                            : isEn
                              ? 'Add Receipt'
                              : 'افزودن رسید'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleOpenPayModal(util)}
                      className="hy-btn-primary px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {isEn ? 'Pay & Receipt' : 'پرداخت و ثبت رسید'}
                    </button>
                  )}

                  <div className="flex items-center gap-1">
                    {!isPaid && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleTriggerAlertSound(`bill_${util.id}`, 'bills', util.id)}
                          className="hy-icon-btn p-1.5 rounded-lg cursor-pointer"
                          style={{
                            color: hasBillCustomAudio ? 'var(--hy-primary)' : 'var(--hy-text-muted)',
                          }}
                          title={isEn ? 'Play bill voice alert' : 'پخش هشدار صوتی قبض'}
                        >
                          {isBillPlaying ? (
                            <Square className="w-3.5 h-3.5" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAudioStudioState({
                              isOpen: true,
                              scope: 'bills',
                              itemId: util.id,
                            })
                          }
                          className="hy-icon-btn p-1.5 rounded-lg cursor-pointer"
                          style={{
                            color: hasBillCustomAudio ? 'var(--hy-primary)' : 'var(--hy-text-subtle)',
                          }}
                          title={isEn ? 'Record or upload audio alert for this bill' : 'ضبط یا آپلود فایل صوتی اختصاصی برای این قبض'}
                        >
                          <Mic className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    {util.receiptImage && (
                      <button
                        type="button"
                        onClick={() => setReceiptToPreview(util)}
                        className="hy-icon-btn p-1.5 rounded-lg cursor-pointer"
                        style={{ color: 'var(--hy-success-text)' }}
                        title={isEn ? 'View receipt image' : 'مشاهده تصویر رسید'}
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isAdminOrOwner && (
                      <button
                        type="button"
                        onClick={() => setUtilityToDelete(util)}
                        className="hy-icon-btn p-1.5 rounded-lg cursor-pointer"
                        style={{ color: 'var(--hy-text-subtle)' }}
                        title={isEn ? 'Delete bill' : 'حذف قبض'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Audio Alert Studio Modal */}
      <AudioAlertStudio
        isOpen={audioStudioState.isOpen}
        onClose={() => setAudioStudioState((prev) => ({ ...prev, isOpen: false }))}
        homeId={homeId}
        utilities={utilities}
        installments={installments}
        initialScope={audioStudioState.scope}
        initialItemId={audioStudioState.itemId}
        language={language}
        onConfigUpdated={(next) => setAudioConfig(next)}
      />

      {/* Payment & Receipt Registration Modal */}
      {billToPay && (
        <Modal
          isOpen={true}
          onClose={() => setBillToPay(null)}
          title={
            billToPay.paymentStatus === 'paid'
              ? isEn
                ? 'Bill Receipt Details'
                : 'اطلاعات و تصویر رسید قبض'
              : isEn
                ? 'Confirm Payment & Upload Receipt'
                : 'ثبت پرداخت قبض و آپلود رسید'
          }
          description={`${billToPay.title} · ${formatCurrency(billToPay.billAmount, language)}`}
          maxWidth="sm"
        >
          <form onSubmit={handleConfirmPaymentWithReceipt} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--hy-text)' }}>
                {isEn ? 'Receipt / Reference Number' : 'شماره رسید / کد پیگیری بانکی'}
              </label>
              <input
                type="text"
                dir="ltr"
                onFocus={() => setFocusedField('payReceiptNumber')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'payReceiptNumber' ? '' : '9482018472'}
                value={payReceiptNumber}
                onChange={(e) => setPayReceiptNumber(e.target.value)}
                className="hy-input w-full px-3.5 py-2 text-sm font-mono rounded-xl text-left"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--hy-text)' }}>
                {isEn ? 'Receipt Image' : 'تصویر رسید پرداخت (اسکرین‌شات یا عکس)'}
              </label>
              {payReceiptImage && (
                <div
                  className="mb-2.5 relative rounded-xl overflow-hidden border"
                  style={{
                    borderColor: 'var(--hy-border)',
                    backgroundColor: 'var(--hy-surface-muted)',
                  }}
                >
                  <img
                    src={payReceiptImage}
                    alt={isEn ? 'Receipt preview' : 'پیش‌نمایش رسید'}
                    className="w-full max-h-44 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setPayReceiptImage('')}
                    className="hy-btn-danger absolute top-2 left-2 px-2 py-1 text-[10px] font-semibold rounded-md cursor-pointer"
                  >
                    {isEn ? 'Remove' : 'حذف تصویر'}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <label
                  className="hy-hover-item inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--hy-surface-muted)',
                    borderColor: 'var(--hy-border)',
                    color: 'var(--hy-text)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Choose Receipt File' : 'انتخاب فایل رسید'}</span>
                  <input
                    ref={payReceiptFileRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, setPayReceiptImage)}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setCameraTarget('pay_receipt')}
                  className="hy-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Take Photo' : 'عکسبرداری با دوربین'}</span>
                </button>
              </div>
            </div>

            <div
              className="flex items-center justify-end gap-2.5 pt-3 border-t"
              style={{ borderColor: 'var(--hy-border)' }}
            >
              <button
                type="button"
                onClick={() => setBillToPay(null)}
                className="px-4 py-2 text-xs font-medium rounded-xl cursor-pointer"
                style={{
                  backgroundColor: 'var(--hy-surface-muted)',
                  color: 'var(--hy-text-muted)',
                }}
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                type="submit"
                className="hy-btn-success flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {billToPay.paymentStatus === 'paid'
                    ? isEn
                      ? 'Save Receipt'
                      : 'ذخیره اطلاعات رسید'
                    : isEn
                      ? 'Confirm Paid & Save'
                      : 'تایید پرداخت و ذخیره رسید'}
                </span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Receipt Image Preview Modal */}
      {receiptToPreview && (
        <Modal
          isOpen={true}
          onClose={() => setReceiptToPreview(null)}
          title={`${isEn ? 'Receipt' : 'تصویر رسید'}: ${receiptToPreview.title}`}
          description={
            receiptToPreview.receiptNumber
              ? `${isEn ? 'Reference' : 'شماره پیگیری / رسید'}: ${toPersianDigits(receiptToPreview.receiptNumber, language)}`
              : isEn
                ? 'Saved payment receipt'
                : 'رسید پرداخت ذخیره‌شده'
          }
          maxWidth="md"
        >
          <div className="space-y-4">
            <div
              className="rounded-xl overflow-hidden border flex items-center justify-center p-2"
              style={{
                borderColor: 'var(--hy-border)',
                backgroundColor: 'var(--hy-surface-muted)',
              }}
            >
              {receiptToPreview.receiptImage ? (
                <img
                  src={receiptToPreview.receiptImage}
                  alt={receiptToPreview.title}
                  className="max-h-[60vh] w-auto object-contain rounded-lg"
                />
              ) : (
                <div className="py-12 text-xs" style={{ color: 'var(--hy-text-subtle)' }}>
                  {isEn ? 'No image attached.' : 'تصویری ثبت نشده است.'}
                </div>
              )}
            </div>
            <div className="flex items-center justify-between text-xs" style={{ color: 'var(--hy-text-muted)' }}>
              <span>{isEn ? 'Amount:' : 'مبلغ:'} {formatCurrency(receiptToPreview.billAmount, language)}</span>
              {receiptToPreview.paidAt && (
                <span>{isEn ? 'Paid on:' : 'تاریخ پرداخت:'} {toPersianDigits(receiptToPreview.paidAt, language)}</span>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Custom Service Types Manager Modal */}
      {isTypeManagerOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsTypeManagerOpen(false)}
          title={isEn ? 'Manage Service Categories' : 'تعریف و مدیریت انواع خدمات و انشعابات منزل'}
          description={
            isEn
              ? 'Add custom utilities such as HOA fees, landline, pool, or elevator maintenance.'
              : 'می‌توانید خدمات اختصاصی مانند شارژ مجتمع، تلفن ثابت، استخر، دوربین یا آسانسور را اضافه نمایید.'
          }
          maxWidth="sm"
        >
          <div className="space-y-4">
            <form onSubmit={handleAddNewServiceType} className="flex gap-2">
              <input
                type="text"
                placeholder={isEn ? 'New category title...' : 'عنوان خدمت جدید (مثلاً: تلفن ثابت، استخر...)'}
                value={newTypeLabel}
                onChange={(e) => setNewTypeLabel(e.target.value)}
                className="hy-input grow px-3 py-1.5 text-xs rounded-xl"
              />
              <button
                type="submit"
                className="hy-btn-primary px-3.5 py-1.5 text-xs font-semibold rounded-xl cursor-pointer shrink-0"
              >
                {isEn ? 'Add' : 'افزودن'}
              </button>
            </form>

            <div className="space-y-1.5 max-h-56 overflow-y-auto divide-y" style={{ borderColor: 'var(--hy-border)' }}>
              {serviceTypes.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between py-2 text-xs"
                  style={{ color: 'var(--hy-text)' }}
                >
                  <span className="font-medium">{st.label}</span>

                  {serviceTypes.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomServiceType(st.id)}
                      className="hy-icon-btn p-1 rounded cursor-pointer"
                      style={{ color: 'var(--hy-text-subtle)' }}
                      title={isEn ? 'Delete category' : 'حذف این نوع خدمت'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t" style={{ borderColor: 'var(--hy-border)' }}>
              <button
                type="button"
                onClick={() => setIsTypeManagerOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-xl cursor-pointer"
                style={{
                  backgroundColor: 'var(--hy-surface-muted)',
                  color: 'var(--hy-text-muted)',
                }}
              >
                {isEn ? 'Close' : 'بستن'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Add Utility Modal */}
      {isAddModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsAddModalOpen(false)}
          title={isEn ? 'Add New Utility Bill' : 'ثبت اطلاعات قبض خدماتی جدید'}
          description={
            isEn
              ? 'Bill IDs, due-date alert, and optional payment receipt attachment'
              : 'شناسه‌های قبض، سررسید آلارم و امکان ثبت تصویر و شماره رسید'
          }
          maxWidth="md"
        >
          <form onSubmit={handleSaveSubmit} className="space-y-4">
            {/* Barcode & Bill Image Quick Scanner */}
            <div
              className="p-3.5 rounded-xl border space-y-2.5"
              style={{
                backgroundColor: 'var(--hy-primary-soft)',
                borderColor: 'var(--hy-primary-soft-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="hy-btn-primary p-1.5 rounded-lg shrink-0">
                    <ScanLine className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--hy-text)' }}>
                      {isEn ? 'Scan Bill Barcode or Image' : 'اسکن بارکد یا تصویر قبض خدماتی'}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--hy-text-muted)' }}>
                      {isEn
                        ? 'Auto-fills amount, bill ID, payment ID, and due date'
                        : 'مبلغ، شناسه قبض/پرداخت و مهلت سررسید به‌صورت خودکار در فرم پر می‌شوند'}
                    </div>
                  </div>
                </div>
                {isScanningBarcode && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--hy-primary)' }}>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isEn ? 'Scanning...' : 'در حال خواندن...'}</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCameraTarget('bill_barcode')}
                  className="hy-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg cursor-pointer shadow-xs"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Scan via Camera' : 'اسکن با دوربین'}</span>
                </button>

                <label
                  className="hy-hover-item inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold border rounded-lg cursor-pointer"
                  style={{
                    backgroundColor: 'var(--hy-surface)',
                    borderColor: 'var(--hy-border)',
                    color: 'var(--hy-text)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Upload Bill Image' : 'آپلود تصویر بارکد / قبض'}</span>
                  <input
                    ref={billBarcodeFileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleBillBarcodeImageSelected}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={rawBarcodeInput}
                  onChange={(e) => setRawBarcodeInput(e.target.value)}
                  placeholder={isEn ? '26-digit bill barcode (optional)' : 'کد ۲۶ رقمی بارکد قبض (اختیاری)'}
                  className="hy-input grow px-3 py-1.5 text-xs font-mono rounded-lg text-left"
                />
                <button
                  type="button"
                  disabled={isScanningBarcode || !rawBarcodeInput.trim()}
                  onClick={() => scanBillBarcode({ rawBarcode: rawBarcodeInput })}
                  className="hy-btn-soft px-3 py-1.5 text-[11px] font-semibold rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isEn ? 'Decode' : 'خواندن بارکد'}
                </button>
              </div>

              {barcodePreviewImage && (
                <div
                  className="flex items-center justify-between gap-2 p-1.5 rounded-lg border"
                  style={{
                    backgroundColor: 'var(--hy-surface)',
                    borderColor: 'var(--hy-border)',
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={barcodePreviewImage}
                      alt={isEn ? 'Bill barcode' : 'تصویر بارکد قبض'}
                      className="w-10 h-10 object-cover rounded border shrink-0"
                      style={{ borderColor: 'var(--hy-border)' }}
                    />
                    <span className="text-[11px] truncate" style={{ color: 'var(--hy-text-muted)' }}>
                      {isEn ? 'Bill image uploaded & scanned' : 'تصویر قبض بارگذاری و بررسی شد'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBarcodePreviewImage('')}
                    className="text-[10px] px-2 py-1 cursor-pointer"
                    style={{ color: 'var(--hy-danger-text)' }}
                  >
                    {isEn ? 'Remove' : 'حذف'}
                  </button>
                </div>
              )}

              {barcodeScanFeedback && (
                <div
                  className={`p-2 rounded-lg text-[11px] font-medium ${
                    barcodeScanFeedback.type === 'success' ? 'hy-alert-success' : 'hy-alert-danger'
                  }`}
                >
                  {barcodeScanFeedback.message}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--hy-text)' }}>
                  {isEn ? 'Service Category' : 'نوع خدمت یا انشعاب'}
                </label>
                <select
                  value={formData.serviceType}
                  onChange={(e) => setFormData({ ...formData, serviceType: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl cursor-pointer"
                >
                  {serviceTypes.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--hy-text)' }}>
                  {isEn ? 'Bill Title' : 'عنوان قبض'} <span style={{ color: 'var(--hy-danger)' }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  onFocus={() => setFocusedField('billTitle')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'billTitle' ? '' : isEn ? 'Electricity, Gas, HOA...' : 'قبض برق، گاز یا شارژ'}
                  value={formData.title || ''}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--hy-text)' }}>
                  {isEn ? 'Billing ID' : 'شناسه قبض'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  onFocus={() => setFocusedField('billingId')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'billingId' ? '' : '39402189'}
                  value={formData.billingId || ''}
                  onChange={(e) => setFormData({ ...formData, billingId: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm font-mono rounded-xl text-left"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--hy-text)' }}>
                  {isEn ? 'Payment ID' : 'شناسه پرداخت'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  onFocus={() => setFocusedField('paymentId')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'paymentId' ? '' : '03229182'}
                  value={formData.paymentId || ''}
                  onChange={(e) => setFormData({ ...formData, paymentId: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm font-mono rounded-xl text-left"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <CurrencyInput
                  label={isEn ? 'Bill Amount' : 'مبلغ قبض'}
                  required
                  placeholder="۴۸۰,۰۰۰"
                  value={formData.billAmount || 0}
                  onChange={(val) => setFormData({ ...formData, billAmount: val })}
                />
              </div>

              <div>
                <PersianDatePicker
                  label={isEn ? 'Due Date' : 'مهلت پرداخت'}
                  value={formData.dueDate || getTodayPersian().str}
                  onChange={(val) => setFormData({ ...formData, dueDate: val })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--hy-text)' }}>
                  {isEn ? 'Provider' : 'سازمان ارائه‌دهنده'}
                </label>
                <input
                  type="text"
                  onFocus={() => setFocusedField('provider')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'provider' ? '' : isEn ? 'Utility Co.' : 'توزیع برق، آبفا...'}
                  value={formData.provider || ''}
                  onChange={(e) => setFormData({ ...formData, provider: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--hy-text)' }}>
                  {isEn ? 'Billing Period' : 'دوره صورت‌حساب'}
                </label>
                <input
                  type="text"
                  onFocus={() => setFocusedField('period')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'period' ? '' : isEn ? 'Sep - Oct' : 'مهر و آبان'}
                  value={formData.period || ''}
                  onChange={(e) => setFormData({ ...formData, period: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
                />
              </div>
            </div>

            {/* Payment Status & Receipt Upload */}
            <div
              className="p-3 rounded-xl border space-y-3"
              style={{
                backgroundColor: 'var(--hy-surface-muted)',
                borderColor: 'var(--hy-border)',
              }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--hy-text)' }}>
                    {isEn ? 'Payment Status' : 'وضعیت پرداخت'}
                  </label>
                  <select
                    value={formData.paymentStatus}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        paymentStatus: e.target.value as UtilityService['paymentStatus'],
                      })
                    }
                    className="hy-input w-full px-3 py-1.5 text-xs rounded-lg"
                  >
                    <option value="unpaid">{isEn ? 'Unpaid (Due Alert)' : 'پرداخت‌نشده (هشدار سررسید)'}</option>
                    <option value="paid">{isEn ? 'Already Paid' : 'قبلاً پرداخت شده'}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--hy-text)' }}>
                    {isEn ? 'Receipt Ref (Optional)' : 'شماره رسید / پیگیری (اختیاری)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    onFocus={() => setFocusedField('receiptNum')}
                    onBlur={() => setFocusedField(null)}
                    placeholder={focusedField === 'receiptNum' ? '' : '9482018'}
                    value={formData.receiptNumber || ''}
                    onChange={(e) => setFormData({ ...formData, receiptNumber: e.target.value })}
                    className="hy-input w-full px-3 py-1.5 text-xs font-mono rounded-lg text-left"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px]" style={{ color: 'var(--hy-text-muted)' }}>
                  {isEn ? 'Attach receipt image:' : 'آپلود تصویر رسید یا برگه قبض:'}
                </span>
                <label
                  className="hy-hover-item inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border rounded-lg cursor-pointer"
                  style={{
                    backgroundColor: 'var(--hy-surface)',
                    borderColor: 'var(--hy-border)',
                    color: 'var(--hy-text)',
                  }}
                >
                  <Upload className="w-3 h-3" />
                  <span>
                    {formData.receiptImage
                      ? isEn
                        ? 'Attached ✓'
                        : 'تصویر پیوست شد ✓'
                      : isEn
                        ? 'Choose Image'
                        : 'انتخاب تصویر'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      handleFileUpload(e, (img) => setFormData({ ...formData, receiptImage: img }))
                    }
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t" style={{ borderColor: 'var(--hy-border)' }}>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-xl cursor-pointer"
                style={{
                  backgroundColor: 'var(--hy-surface-muted)',
                  color: 'var(--hy-text-muted)',
                }}
              >
                {isEn ? 'Cancel' : 'انصراف'}
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer"
              >
                {isEn ? 'Save Bill' : 'ثبت قبض در خانه‌یار'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Recurring Monthly Bills Manager Modal */}
      {isRecurringModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsRecurringModalOpen(false)}
          title={isEn ? 'Recurring Monthly Bills' : 'الگوهای قبوض تکرارشونده ماهانه'}
          description={
            isEn
              ? 'Define fixed monthly utility bills to auto-generate on schedule.'
              : 'قبض‌های ثابت ماهانه (مثل شارژ ساختمان، اینترنت یا اشتراک ماهانه) را تعریف کنید تا سر موعد خودکار ایجاد شوند.'
          }
          maxWidth="md"
        >
          <div className="space-y-4">
            <form
              onSubmit={handleSaveRecurringBill}
              className="p-3.5 rounded-xl border space-y-3"
              style={{
                backgroundColor: 'var(--hy-surface-muted)',
                borderColor: 'var(--hy-border)',
              }}
            >
              <div className="text-xs font-bold" style={{ color: 'var(--hy-text)' }}>
                {isEn ? 'Add Monthly Recurring Bill' : 'افزودن الگوی قبض ماهانه جدید'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--hy-text-muted)' }}>
                    {isEn ? 'Bill Title *' : 'عنوان قبض ماهانه *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={isEn ? 'Building HOA, Fiber Internet...' : 'مثلاً: شارژ ساختمان، اینترنت فیبر...'}
                    value={recForm.title}
                    onChange={(e) => setRecForm({ ...recForm, title: e.target.value })}
                    className="hy-input w-full px-3 py-1.5 text-xs rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--hy-text-muted)' }}>
                    {isEn ? 'Service Type' : 'نوع خدمت'}
                  </label>
                  <select
                    value={recForm.category}
                    onChange={(e) => setRecForm({ ...recForm, category: e.target.value })}
                    className="hy-input w-full px-3 py-1.5 text-xs rounded-lg cursor-pointer"
                  >
                    {serviceTypes.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <CurrencyInput
                    label={isEn ? 'Estimated Monthly Amount' : 'مبلغ ثابت / برآوردی ماهانه'}
                    value={recForm.amount}
                    onChange={(val) => setRecForm({ ...recForm, amount: val })}
                    placeholder="۵۰۰,۰۰۰"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--hy-text-muted)' }}>
                    {isEn ? 'Day of Month (1-29)' : 'روز صدور در ماه (۱ تا ۲۹)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={29}
                    value={recForm.dayOfMonth}
                    onChange={(e) =>
                      setRecForm({
                        ...recForm,
                        dayOfMonth: Math.min(29, Math.max(1, Number(e.target.value) || 1)),
                      })
                    }
                    className="hy-input w-full px-3 py-1.5 text-xs rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder={isEn ? 'Provider (optional)' : 'سازمان / مدیریت (اختیاری)'}
                  value={recForm.provider}
                  onChange={(e) => setRecForm({ ...recForm, provider: e.target.value })}
                  className="hy-input px-2.5 py-1.5 text-xs rounded-lg"
                />
                <input
                  type="text"
                  dir="ltr"
                  placeholder={isEn ? 'Billing ID' : 'شناسه قبض (اختیاری)'}
                  value={recForm.billingId}
                  onChange={(e) => setRecForm({ ...recForm, billingId: e.target.value })}
                  className="hy-input px-2.5 py-1.5 text-xs rounded-lg font-mono text-left"
                />
                <input
                  type="text"
                  dir="ltr"
                  placeholder={isEn ? 'Payment ID' : 'شناسه پرداخت (اختیاری)'}
                  value={recForm.paymentId}
                  onChange={(e) => setRecForm({ ...recForm, paymentId: e.target.value })}
                  className="hy-input px-2.5 py-1.5 text-xs rounded-lg font-mono text-left"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer" style={{ color: 'var(--hy-text-muted)' }}>
                  <input
                    type="checkbox"
                    checked={recForm.autoGenerate}
                    onChange={(e) => setRecForm({ ...recForm, autoGenerate: e.target.checked })}
                    className="rounded"
                  />
                  <span>{isEn ? 'Auto-generate monthly' : 'صدور خودکار در سررسید ماهانه'}</span>
                </label>

                <button
                  type="submit"
                  className="hy-btn-primary px-4 py-1.5 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {isEn ? '+ Save Template' : '+ ذخیره الگوی قبض'}
                </button>
              </div>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold" style={{ color: 'var(--hy-text)' }}>
                  {isEn
                    ? `Saved Templates (${billTemplates.length})`
                    : `الگوهای ثبت‌شده (${toPersianDigits(billTemplates.length)})`}
                </span>
                {onGenerateRecurringNow && billTemplates.some((t) => t.isActive) && (
                  <button
                    type="button"
                    onClick={onGenerateRecurringNow}
                    className="hy-btn-soft px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    {isEn ? 'Generate This Month Now' : 'تولید فوری قبوض این ماه'}
                  </button>
                )}
              </div>

              {billTemplates.length === 0 ? (
                <div
                  className="py-6 text-center text-xs border border-dashed rounded-xl"
                  style={{
                    borderColor: 'var(--hy-border)',
                    color: 'var(--hy-text-subtle)',
                  }}
                >
                  {isEn ? 'No recurring bill templates saved.' : 'هنوز الگوی قبض تکرارشونده‌ای ثبت نشده است.'}
                </div>
              ) : (
                billTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="p-3 rounded-xl border flex items-center justify-between gap-2 text-xs"
                    style={{
                      borderColor: 'var(--hy-border)',
                      backgroundColor: 'var(--hy-surface)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate" style={{ color: 'var(--hy-text)' }}>{tpl.title}</div>
                      <div className="text-[11px] tabular-nums mt-0.5" style={{ color: 'var(--hy-text-muted)' }}>
                        {formatCurrency(tpl.amount, language)} ·{' '}
                        {isEn
                          ? `Day ${tpl.dayOfMonth} monthly`
                          : `هر ماه روز ${toPersianDigits(tpl.dayOfMonth)}`}
                        {tpl.lastGeneratedMonth
                          ? ` · ${isEn ? 'Last:' : 'آخرین صدور:'} ${toPersianDigits(tpl.lastGeneratedMonth, language)}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onToggleRecurringTemplate && (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleRecurringTemplate({ ...tpl, isActive: !tpl.isActive })
                          }
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer flex items-center gap-1 ${
                            tpl.isActive ? 'hy-badge-success' : 'hy-badge-neutral'
                          }`}
                        >
                          <Power className="w-3 h-3" />
                          <span>{tpl.isActive ? (isEn ? 'Active' : 'فعال') : isEn ? 'Paused' : 'متوقف'}</span>
                        </button>
                      )}
                      {onDeleteRecurringTemplate && (
                        <button
                          type="button"
                          onClick={() => onDeleteRecurringTemplate(tpl.id)}
                          className="hy-icon-btn p-1 rounded cursor-pointer"
                          style={{ color: 'var(--hy-text-subtle)' }}
                          title={isEn ? 'Delete template' : 'حذف الگو'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t" style={{ borderColor: 'var(--hy-border)' }}>
              <button
                type="button"
                onClick={() => setIsRecurringModalOpen(false)}
                className="px-4 py-2 text-xs font-medium rounded-xl cursor-pointer"
                style={{
                  backgroundColor: 'var(--hy-surface-muted)',
                  color: 'var(--hy-text-muted)',
                }}
              >
                {isEn ? 'Close' : 'بستن'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation */}
      {utilityToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setUtilityToDelete(null)}
          onConfirm={() => {
            onDeleteUtility(utilityToDelete.id);
            setUtilityToDelete(null);
          }}
          title={isEn ? 'Delete Bill' : 'حذف قبض'}
          message={
            isEn
              ? `Are you sure you want to delete "${utilityToDelete.title}"?`
              : `آیا از حذف «${utilityToDelete.title}» مطمئن هستید؟`
          }
          confirmLabel={isEn ? 'Delete' : 'حذف شود'}
          cancelLabel={isEn ? 'Cancel' : 'انصراف'}
        />
      )}
      <CameraCaptureModal
        isOpen={cameraTarget !== null}
        onClose={() => setCameraTarget(null)}
        language={language}
        defaultFacingMode="environment"
        title={
          cameraTarget === 'pay_receipt'
            ? isEn
              ? 'Capture Payment Receipt'
              : 'عکسبرداری از رسید پرداخت'
            : isEn
              ? 'Scan Bill Barcode with Camera'
              : 'اسکن زنده بارکد یا برگه قبض با دوربین'
        }
        onFallbackUpload={() => {
          if (cameraTarget === 'pay_receipt') {
            payReceiptFileRef.current?.click();
          } else {
            billBarcodeFileRef.current?.click();
          }
        }}
        onCapture={async (dataUrl) => {
          if (cameraTarget === 'pay_receipt') {
            setPayReceiptImage(dataUrl);
            return;
          }
          setIsScanningBarcode(true);
          setBarcodeScanFeedback(null);
          setBarcodePreviewImage(dataUrl);
          try {
            const clientDetectedBarcode = await detectBarcodeFromImageDataUrl(dataUrl);
            if (clientDetectedBarcode) {
              setRawBarcodeInput(clientDetectedBarcode);
            }
            await scanBillBarcode({
              imageDataUrl: dataUrl,
              rawBarcode: clientDetectedBarcode || rawBarcodeInput || undefined,
            });
          } catch {
            setIsScanningBarcode(false);
          }
        }}
      />
    </div>
  );
};
