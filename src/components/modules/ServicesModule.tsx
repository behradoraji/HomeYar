import React, { useState, useEffect, useRef } from 'react';
import {
  UtilityService,
  CustomServiceType,
  UserRole,
  NavigationDeepLink,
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
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { CurrencyInput } from '../common/CurrencyInput';
import {
  getServiceTypesByHome,
  addServiceType,
  deleteServiceType,
  addNotification,
} from '../../services/storageService';

interface ServicesModuleProps {
  homeId: string;
  utilities: UtilityService[];
  currentUserRole?: UserRole;
  focusTarget?: NavigationDeepLink | null;
  onAddUtility: (service: Omit<UtilityService, 'id'>) => void;
  onUpdateUtility?: (service: UtilityService) => void;
  onToggleUtilityPayment: (
    utilityId: string,
    receiptInfo?: { receiptNumber?: string; receiptImage?: string }
  ) => void;
  onDeleteUtility: (utilityId: string) => void;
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
  currentUserRole = 'owner',
  focusTarget,
  onAddUtility,
  onUpdateUtility,
  onToggleUtilityPayment,
  onDeleteUtility,
}) => {
  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';
  const [filterType, setFilterType] = useState<string>('all');
  const [highlightedUtilityId, setHighlightedUtilityId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isTypeManagerOpen, setIsTypeManagerOpen] = useState(false);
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
  const alertedBillsRef = useRef<Set<string>>(new Set());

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
      (focusTarget.dueDate &&
        utilities.find((u) => u.dueDate === focusTarget.dueDate)) ||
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

  // New service type form
  const [newTypeLabel, setNewTypeLabel] = useState('');

  // Bill Form State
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

  // Identify near-due (<= 3 days) or overdue unpaid bills
  const urgentDueBills = utilities.filter((u) => {
    if (u.paymentStatus === 'paid') return false;
    const daysLeft = getDaysUntilPersianDate(u.dueDate);
    return daysLeft !== null && daysLeft <= 3;
  });

  // Emit in-app notification once per near-due/overdue bill in session
  useEffect(() => {
    urgentDueBills.forEach((bill) => {
      const key = `${homeId}_${bill.id}`;
      if (!alertedBillsRef.current.has(key)) {
        alertedBillsRef.current.add(key);
        const daysLeft = getDaysUntilPersianDate(bill.dueDate);
        const formattedDue = toPersianDigits(bill.dueDate);
        const statusText =
          daysLeft !== null && daysLeft < 0
            ? `سررسید آن (${formattedDue}) گذشته است`
            : daysLeft === 0
              ? `مهلت پرداخت آن امروز (${formattedDue}) است`
              : `${toPersianDigits(daysLeft || 0)} روز تا سررسید (${formattedDue}) باقی مانده`;
        addNotification({
          homeId,
          title: `آلارم سررسید قبض: ${bill.title}`,
          message: `قبض «${bill.title}» به مبلغ ${formatCurrency(bill.billAmount)} ${statusText}.`,
          type: 'bill_due',
        });
      }
    });
  }, [homeId, urgentDueBills]);

  const playAlarmChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [660, 880, 660].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);
        gain.gain.setValueAtTime(0.08, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.14);
      });
    } catch {
      // Ignore audio errors when autoplay blocked
    }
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

  const scanBillBarcode = async (payload: { imageDataUrl?: string; rawBarcode?: string }) => {
    if (!payload.imageDataUrl && !payload.rawBarcode?.trim()) {
      setBarcodeScanFeedback({
        type: 'error',
        message: 'لطفاً تصویر قبض یا کد ۲۶ رقمی بارکد را وارد کنید.',
      });
      return;
    }

    setIsScanningBarcode(true);
    setBarcodeScanFeedback(null);
    try {
      const response = await fetch('/api/bills/scan-barcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok || !data?.success || !data?.decoded) {
        setBarcodeScanFeedback({
          type: 'error',
          message:
            data?.error ||
            'بارکد یا اطلاعات قبض شناسایی نشد. می‌توانید کد ۲۶ رقمی را دستی وارد کنید.',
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
        title: d.title || prev.title || 'قبض خدماتی',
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
      if (d.billingId) filledSummary.push(`شناسه قبض: ${toPersianDigits(d.billingId)}`);
      if (d.paymentId) filledSummary.push(`شناسه پرداخت: ${toPersianDigits(d.paymentId)}`);
      if (d.billAmount && d.billAmount > 0) filledSummary.push(`مبلغ: ${formatCurrency(d.billAmount)}`);
      if (d.dueDate) filledSummary.push(`سررسید: ${toPersianDigits(d.dueDate)}`);

      setBarcodeScanFeedback({
        type: 'success',
        message:
          filledSummary.length > 0
            ? `✓ اطلاعات از بارکد خوانده شد (${filledSummary.join(' · ')})`
            : '✓ مشخصات قبض استخراج و در فرم ثبت شد.',
      });
    } catch {
      setBarcodeScanFeedback({
        type: 'error',
        message: 'خطا در ارتباط با سرویس اسکن بارکد؛ لطفاً دوباره تلاش کنید.',
      });
    } finally {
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
        message: 'خطا در پردازش تصویر بارکد قبض.',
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
      provider: formData.provider || 'سازمان مربوطه',
      period: formData.period || 'دوره جاری',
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
      colorClass: 'text-amber-600 bg-amber-50',
    });

    setServiceTypes(getServiceTypesByHome(homeId));
    setNewTypeLabel('');
  };

  const handleDeleteCustomServiceType = (id: string) => {
    deleteServiceType(id);
    setServiceTypes(getServiceTypesByHome(homeId));
  };

  const unpaidList = utilities.filter((u) => u.paymentStatus !== 'paid');
  const unpaidTotal = unpaidList.reduce((sum, u) => sum + u.billAmount, 0);

  const filteredUtilities = utilities.filter((u) => {
    if (filterType === 'all') return true;
    return u.serviceType === filterType;
  });

  return (
    <div className="space-y-5 pb-12">
      {/* Top Banner */}
      <div className="hy-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span>انشعابات و قبوض خدمات شهری</span>
            <span aria-hidden="true">·</span>
            <span>{toPersianDigits(unpaidList.length)} قبض منتظر پرداخت</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            قبوض آب، برق، گاز، اینترنت و شارژ ساختمان
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            جمع بدهی‌های جاری قبوض:{' '}
            <span className="font-semibold text-rose-600 tabular-nums">
              {formatCurrency(unpaidTotal)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdminOrOwner && (
            <button
              onClick={() => setIsTypeManagerOpen(true)}
              className="hy-btn-soft flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl cursor-pointer"
              title="تعریف و مدیریت انواع خدمات و انشعابات جدید"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>انواع خدمات ({toPersianDigits(serviceTypes.length)})</span>
            </button>
          )}

          <button
            onClick={handleOpenAdd}
            className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>ثبت قبض جدید</span>
          </button>
        </div>
      </div>

      {/* Near-Due / Overdue Alarm Bar */}
      {urgentDueBills.length > 0 && !alarmDismissedBanner && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-rose-100 text-rose-700 shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-rose-900 flex items-center gap-2">
                <span>آلارم نزدیک شدن سررسید قبوض ({toPersianDigits(urgentDueBills.length)} مورد)</span>
              </div>
              <p className="text-[11px] text-rose-700 mt-0.5 leading-relaxed">
                {urgentDueBills.map((b) => `${b.title} (${toPersianDigits(b.dueDate)})`).join(' · ')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={playAlarmChime}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 text-[11px] font-semibold cursor-pointer"
              title="پخش هشدار صوتی"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>تست زنگ آلارم</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenPayModal(urgentDueBills[0])}
              className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold cursor-pointer"
            >
              پرداخت و ثبت رسید
            </button>
            <button
              type="button"
              onClick={() => setAlarmDismissedBanner(true)}
              className="px-2 py-1.5 text-[11px] text-rose-600 hover:bg-rose-100 rounded-lg cursor-pointer"
            >
              بستن
            </button>
          </div>
        </div>
      )}

      {/* Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        <button
          onClick={() => setFilterType('all')}
          className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer shrink-0 ${
            filterType === 'all'
              ? 'hy-btn-primary'
              : 'hy-card-muted text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
          }`}
        >
          همه خدمات و قبوض ({toPersianDigits(utilities.length)})
        </button>
        {serviceTypes.map((st) => (
          <button
            key={st.id}
            onClick={() => setFilterType(st.id)}
            className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer shrink-0 ${
              filterType === st.id
                ? 'hy-btn-primary'
                : 'hy-card-muted text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
            }`}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Compact Utility Bills Grid */}
      {filteredUtilities.length === 0 ? (
        <div className="hy-card p-12 text-center rounded-2xl space-y-3">
          <Zap className="w-10 h-10 text-stone-300 mx-auto" />
          <h3 className="text-sm font-bold text-[var(--hy-text)]">هیچ قبض یا خدمتی ثبت نشده است</h3>
          <p className="text-xs text-[var(--hy-text-muted)] max-w-sm mx-auto">
            برای ثبت قبوض آب، برق، گاز، اینترنت یا شارژ ساختمان و دریافت یادآور سررسید اقدام کنید.
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer"
          >
            ثبت اولین قبض
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {filteredUtilities.map((util) => {
          const matchedType = serviceTypes.find((s) => s.id === util.serviceType);
          const label = matchedType?.label || util.serviceType;
          const Icon = DEFAULT_SERVICE_ICONS[util.serviceType] || Zap;
          const isPaid = util.paymentStatus === 'paid';
          const daysLeft = !isPaid ? getDaysUntilPersianDate(util.dueDate) : null;
          const isNearDue = daysLeft !== null && daysLeft <= 3;

          return (
            <div
              key={util.id}
              id={`hy-bill-${util.id}`}
              className={`p-3.5 rounded-xl border bg-white shadow-xs flex flex-col justify-between gap-2.5 transition-all ${
                highlightedUtilityId === util.id
                  ? 'border-[var(--hy-primary)] ring-2 ring-[var(--hy-primary)]/40 bg-amber-50/30'
                  : isPaid
                    ? 'border-stone-300/80'
                    : isNearDue
                      ? 'border-rose-300 ring-1 ring-rose-100'
                      : 'border-amber-300'
              }`}
            >
              <div className="space-y-2.5">
                {/* Compact Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`p-1.5 rounded-lg shrink-0 ${
                        isNearDue
                          ? 'bg-rose-100 text-rose-700'
                          : isPaid
                            ? 'bg-stone-100 text-stone-600'
                            : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-stone-900 text-xs truncate" title={util.title}>
                        {util.title}
                      </h3>
                      <span className="text-[10px] text-stone-400 block truncate">
                        {label} · {util.provider}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                      isPaid
                        ? 'bg-emerald-100 text-emerald-800'
                        : isNearDue
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {isPaid ? 'تسویه ✓' : 'در انتظار'}
                  </span>
                </div>

                {/* Near-due Inline Alarm Tag */}
                {isNearDue && (
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-rose-50 border border-rose-200 text-[10px] font-semibold text-rose-700">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>
                      {daysLeft !== null && daysLeft < 0
                        ? `آلارم: سررسید گذشته (${toPersianDigits(util.dueDate)})`
                        : daysLeft === 0
                          ? 'آلارم: مهلت پرداخت امروز!'
                          : `آلارم: ${toPersianDigits(daysLeft || 0)} روز تا سررسید`}
                    </span>
                  </div>
                )}

                {/* Compact Amount Bar */}
                <div className="px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-100 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-stone-500 truncate">{util.period}</span>
                  <span className="text-sm font-bold text-stone-900 tabular-nums shrink-0">
                    {formatCurrency(util.billAmount)}
                  </span>
                </div>

                {/* Compact 2-Column Metadata */}
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-stone-600">
                  <div className="truncate">
                    <span className="text-stone-400">قبض: </span>
                    <span className="font-mono font-medium text-stone-800">{toPersianDigits(util.billingId)}</span>
                  </div>
                  <div className="truncate">
                    <span className="text-stone-400">پرداخت: </span>
                    <span className="font-mono font-medium text-stone-800">{toPersianDigits(util.paymentId)}</span>
                  </div>
                  <div className="truncate">
                    <span className="text-stone-400">سررسید: </span>
                    <span className={`font-semibold ${isNearDue ? 'text-rose-700' : 'text-stone-800'}`}>
                      {toPersianDigits(util.dueDate)}
                    </span>
                  </div>
                  {util.receiptNumber ? (
                    <div className="truncate text-emerald-700 font-medium">
                      <span>رسید: </span>
                      <span className="font-mono">{toPersianDigits(util.receiptNumber)}</span>
                    </div>
                  ) : util.paidAt ? (
                    <div className="truncate text-emerald-700 font-medium">
                      <span>پرداخت: </span>
                      <span>{toPersianDigits(util.paidAt)}</span>
                    </div>
                  ) : (
                    <div className="truncate text-stone-400">بدون رسید</div>
                  )}
                </div>
              </div>

              {/* Compact Footer Actions */}
              <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-1.5">
                {isPaid ? (
                  <div className="flex items-center gap-1">
                    {isAdminOrOwner && (
                      <button
                        type="button"
                        onClick={() => onToggleUtilityPayment(util.id)}
                        className="px-2 py-1 rounded-md text-[10px] font-semibold bg-stone-100 text-stone-700 hover:bg-stone-200 cursor-pointer"
                      >
                        لغو تسویه
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenPayModal(util)}
                      className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 cursor-pointer"
                      title="ثبت یا ویرایش شماره و تصویر رسید"
                    >
                      <Receipt className="w-3 h-3" />
                      <span>{util.receiptNumber || util.receiptImage ? 'رسید' : 'افزودن رسید'}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenPayModal(util)}
                    className="hy-btn-primary px-2.5 py-1 rounded-md text-[11px] font-semibold shadow-xs cursor-pointer"
                  >
                    پرداخت و ثبت رسید
                  </button>
                )}

                <div className="flex items-center gap-1">
                  {util.receiptImage && (
                    <button
                      type="button"
                      onClick={() => setReceiptToPreview(util)}
                      className="p-1 text-emerald-600 hover:bg-emerald-50 rounded-md cursor-pointer"
                      title="مشاهده تصویر رسید"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {isAdminOrOwner && (
                    <button
                      type="button"
                      onClick={() => setUtilityToDelete(util)}
                      className="p-1 text-stone-300 hover:text-rose-600 rounded-md cursor-pointer transition-colors"
                      title="حذف قبض"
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

      {/* Payment & Receipt Registration Modal */}
      {billToPay && (
        <Modal
          isOpen={true}
          onClose={() => setBillToPay(null)}
          title={billToPay.paymentStatus === 'paid' ? 'اطلاعات و تصویر رسید قبض' : 'ثبت پرداخت قبض و آپلود رسید'}
          description={`${billToPay.title} · مبلغ ${formatCurrency(billToPay.billAmount)}`}
          maxWidth="sm"
        >
          <form onSubmit={handleConfirmPaymentWithReceipt} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                شماره رسید / کد پیگیری بانکی
              </label>
              <input
                type="text"
                dir="ltr"
                onFocus={() => setFocusedField('payReceiptNumber')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'payReceiptNumber' ? '' : '9482018472'}
                value={payReceiptNumber}
                onChange={(e) => setPayReceiptNumber(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400 text-left"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                تصویر رسید پرداخت (اسکرین‌شات یا عکس)
              </label>
              {payReceiptImage && (
                <div className="mb-2.5 relative rounded-xl overflow-hidden border border-stone-200 bg-stone-50">
                  <img
                    src={payReceiptImage}
                    alt="پیش‌نمایش رسید"
                    className="w-full max-h-44 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setPayReceiptImage('')}
                    className="absolute top-2 left-2 px-2 py-1 text-[10px] font-semibold bg-rose-600 text-white rounded-md cursor-pointer"
                  >
                    حذف تصویر
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>انتخاب فایل رسید</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileUpload(e, setPayReceiptImage)}
                    className="hidden"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 rounded-lg cursor-pointer border border-amber-200">
                  <Camera className="w-3.5 h-3.5" />
                  <span>عکسبرداری با دوربین</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => handleFileUpload(e, setPayReceiptImage)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setBillToPay(null)}
                className="px-4 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {billToPay.paymentStatus === 'paid' ? 'ذخیره اطلاعات رسید' : 'تایید پرداخت و ذخیره رسید'}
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
          title={`تصویر رسید: ${receiptToPreview.title}`}
          description={
            receiptToPreview.receiptNumber
              ? `شماره پیگیری / رسید: ${toPersianDigits(receiptToPreview.receiptNumber)}`
              : 'رسید پرداخت ذخیره‌شده'
          }
          maxWidth="md"
        >
          <div className="space-y-4">
            <div className="rounded-xl overflow-hidden border border-stone-200 bg-stone-50 flex items-center justify-center p-2">
              {receiptToPreview.receiptImage ? (
                <img
                  src={receiptToPreview.receiptImage}
                  alt={receiptToPreview.title}
                  className="max-h-[60vh] w-auto object-contain rounded-lg"
                />
              ) : (
                <div className="py-12 text-xs text-stone-400">تصویری ثبت نشده است.</div>
              )}
            </div>
            <div className="flex items-center justify-between text-xs text-stone-600">
              <span>مبلغ: {formatCurrency(receiptToPreview.billAmount)}</span>
              {receiptToPreview.paidAt && <span>تاریخ پرداخت: {toPersianDigits(receiptToPreview.paidAt)}</span>}
            </div>
          </div>
        </Modal>
      )}

      {/* Custom Service Types Manager Modal */}
      {isTypeManagerOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsTypeManagerOpen(false)}
          title="تعریف و مدیریت انواع خدمات و انشعابات منزل"
          description="می‌توانید خدمات اختصاصی مانند شارژ مجتمع، تلفن ثابت، استخر، دوربین یا آسانسور را اضافه نمایید."
          maxWidth="sm"
        >
          <div className="space-y-4">
            <form onSubmit={handleAddNewServiceType} className="flex gap-2">
              <input
                type="text"
                placeholder="عنوان خدمت جدید (مثلاً: تلفن ثابت، استخر...)"
                value={newTypeLabel}
                onChange={(e) => setNewTypeLabel(e.target.value)}
                className="grow px-3 py-1.5 text-xs border border-stone-200 rounded-lg focus:outline-hidden"
              />
              <button
                type="submit"
                className="hy-btn-primary px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer shrink-0"
              >
                افزودن
              </button>
            </form>

            <div className="space-y-1.5 max-h-56 overflow-y-auto divide-y divide-stone-100">
              {serviceTypes.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between py-2 text-xs text-stone-800"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--hy-primary)' }} />
                    <span className="font-medium">{st.label}</span>
                  </div>

                  {serviceTypes.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomServiceType(st.id)}
                      className="p-1 text-stone-400 hover:text-rose-600 rounded cursor-pointer"
                      title="حذف این نوع خدمت"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setIsTypeManagerOpen(false)}
                className="px-4 py-2 text-xs font-medium text-stone-700 bg-stone-100 rounded-lg cursor-pointer"
              >
                بستن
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
          title="ثبت اطلاعات قبض خدماتی جدید"
          description="شناسه‌های قبض، سررسید آلارم و امکان ثبت تصویر و شماره رسید"
          maxWidth="md"
        >
          <form onSubmit={handleSaveSubmit} className="space-y-4">
            {/* Barcode & Bill Image Quick Scanner */}
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/90 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="hy-btn-primary p-1.5 rounded-lg shrink-0">
                    <ScanLine className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-stone-900">
                      اسکن بارکد یا تصویر قبض خدماتی
                    </div>
                    <div className="text-[10px] text-stone-500">
                      مبلغ، شناسه قبض/پرداخت و مهلت سررسید به‌صورت خودکار در فرم پر می‌شوند
                    </div>
                  </div>
                </div>
                {isScanningBarcode && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>در حال خواندن...</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="hy-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg cursor-pointer shadow-xs">
                  <Camera className="w-3.5 h-3.5" />
                  <span>اسکن با دوربین</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleBillBarcodeImageSelected}
                    className="hidden"
                  />
                </label>

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-stone-800 bg-white border border-stone-300 hover:bg-stone-50 rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>آپلود تصویر بارکد / قبض</span>
                  <input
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
                  placeholder="کد ۲۶ رقمی بارکد قبض (اختیاری)"
                  className="grow px-3 py-1.5 text-xs font-mono border border-stone-300/80 rounded-lg bg-white text-left focus:outline-hidden focus:border-amber-700"
                />
                <button
                  type="button"
                  disabled={isScanningBarcode || !rawBarcodeInput.trim()}
                  onClick={() => scanBillBarcode({ rawBarcode: rawBarcodeInput })}
                  className="px-3 py-1.5 text-[11px] font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg cursor-pointer disabled:opacity-50 shrink-0"
                >
                  خواندن بارکد
                </button>
              </div>

              {barcodePreviewImage && (
                <div className="flex items-center justify-between gap-2 p-1.5 rounded-lg bg-white border border-stone-200">
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={barcodePreviewImage}
                      alt="تصویر بارکد قبض"
                      className="w-10 h-10 object-cover rounded border border-stone-200 shrink-0"
                    />
                    <span className="text-[11px] text-stone-600 truncate">
                      تصویر قبض بارگذاری و بررسی شد
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBarcodePreviewImage('')}
                    className="text-[10px] text-rose-600 hover:text-rose-700 px-2 py-1 cursor-pointer"
                  >
                    حذف
                  </button>
                </div>
              )}

              {barcodeScanFeedback && (
                <div
                  className={`p-2 rounded-lg text-[11px] font-medium border ${
                    barcodeScanFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {barcodeScanFeedback.message}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  نوع خدمت یا انشعاب
                </label>
                <select
                  value={formData.serviceType}
                  onChange={(e) => setFormData({ ...formData, serviceType: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white cursor-pointer"
                >
                  {serviceTypes.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  عنوان قبض <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  onFocus={() => setFocusedField('billTitle')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'billTitle' ? '' : 'قبض برق، گاز یا شارژ'}
                  value={formData.title || ''}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  شناسه قبض
                </label>
                <input
                  type="text"
                  dir="ltr"
                  onFocus={() => setFocusedField('billingId')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'billingId' ? '' : '39402189'}
                  value={formData.billingId || ''}
                  onChange={(e) => setFormData({ ...formData, billingId: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-stone-200 rounded-lg text-left"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  شناسه پرداخت
                </label>
                <input
                  type="text"
                  dir="ltr"
                  onFocus={() => setFocusedField('paymentId')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'paymentId' ? '' : '03229182'}
                  value={formData.paymentId || ''}
                  onChange={(e) => setFormData({ ...formData, paymentId: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-stone-200 rounded-lg text-left"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <CurrencyInput
                  label="مبلغ قبض"
                  required
                  placeholder="۴۸۰,۰۰۰"
                  value={formData.billAmount || 0}
                  onChange={(val) => setFormData({ ...formData, billAmount: val })}
                />
              </div>

              <div>
                <PersianDatePicker
                  label="مهلت پرداخت"
                  value={formData.dueDate || getTodayPersian().str}
                  onChange={(val) => setFormData({ ...formData, dueDate: val })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  سازمان ارائه‌دهنده
                </label>
                <input
                  type="text"
                  onFocus={() => setFocusedField('provider')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'provider' ? '' : 'توزیع برق، آبفا...'}
                  value={formData.provider || ''}
                  onChange={(e) => setFormData({ ...formData, provider: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  دوره صورت‌حساب
                </label>
                <input
                  type="text"
                  onFocus={() => setFocusedField('period')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'period' ? '' : 'مهر و آبان'}
                  value={formData.period || ''}
                  onChange={(e) => setFormData({ ...formData, period: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
                />
              </div>
            </div>

            {/* Payment Status & Receipt Upload */}
            <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    وضعیت پرداخت
                  </label>
                  <select
                    value={formData.paymentStatus}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        paymentStatus: e.target.value as UtilityService['paymentStatus'],
                      })
                    }
                    className="w-full px-3 py-1.5 text-xs border border-stone-200 rounded-lg bg-white"
                  >
                    <option value="unpaid">پرداخت‌نشده (هشدار سررسید)</option>
                    <option value="paid">قبلاً پرداخت شده</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    شماره رسید / پیگیری (اختیاری)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    onFocus={() => setFocusedField('receiptNum')}
                    onBlur={() => setFocusedField(null)}
                    placeholder={focusedField === 'receiptNum' ? '' : '9482018'}
                    value={formData.receiptNumber || ''}
                    onChange={(e) => setFormData({ ...formData, receiptNumber: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs font-mono border border-stone-200 rounded-lg bg-white text-left"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-stone-600">آپلود تصویر رسید یا برگه قبض:</span>
                <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-stone-700 bg-white border border-stone-200 hover:bg-stone-100 rounded-lg cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>{formData.receiptImage ? 'تصویر پیوست شد ✓' : 'انتخاب تصویر'}</span>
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

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-lg cursor-pointer"
              >
                ثبت قبض در خانه‌یار
              </button>
            </div>
          </form>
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
          title="حذف قبض"
          message={`آیا از حذف «${utilityToDelete.title}» مطمئن هستید؟`}
        />
      )}
    </div>
  );
};
