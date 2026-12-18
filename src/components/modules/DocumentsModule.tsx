import React, { useEffect, useState, useRef } from 'react';
import {
  DocumentItem,
  DocumentCategory,
  Asset,
  UserRole,
  NavigationDeepLink,
} from '../../types';
import { toPersianDigits } from '../../utils/formatters';
import {
  FileText,
  Plus,
  Search,
  Download,
  Eye,
  Trash2,
  Camera,
  Upload,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { CameraCaptureModal } from '../common/CameraCaptureModal';
import { getTodayPersian } from '../../utils/persianDate';

interface DocumentsModuleProps {
  homeId: string;
  documents: DocumentItem[];
  assets: Asset[];
  currentUserRole?: UserRole;
  focusTarget?: NavigationDeepLink | null;
  onAddDocument: (doc: Omit<DocumentItem, 'id'>) => void;
  onDeleteDocument: (docId: string) => void;
}

const CATEGORY_LABELS: Record<DocumentCategory, { label: string; icon: string }> = {
  invoice: { label: 'فاکتور خرید', icon: '🧾' },
  warranty: { label: 'برگه و کارت گارانتی', icon: '🛡️' },
  rental_agreement: { label: 'اجاره‌نامه و قرارداد', icon: '📝' },
  deed: { label: 'سند تک‌برگ و بنچاق', icon: '🏛️' },
  insurance: { label: 'بیمه‌نامه آتش‌سوزی و حوادث', icon: '📑' },
  receipt: { label: 'رسید و صورت‌حساب', icon: '💳' },
  other: { label: 'سایر اسناد مهم', icon: '📁' },
};

export const DocumentsModule: React.FC<DocumentsModuleProps> = ({
  homeId,
  documents,
  assets,
  currentUserRole = 'owner',
  focusTarget,
  onAddDocument,
  onDeleteDocument,
}) => {
  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [highlightedDocId, setHighlightedDocId] = useState<string | null>(null);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [docToView, setDocToView] = useState<DocumentItem | null>(null);
  const [docToDelete, setDocToDelete] = useState<DocumentItem | null>(null);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [downloadBanner, setDownloadBanner] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [fileUploadError, setFileUploadError] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!focusTarget || focusTarget.module !== 'documents') return;
    const rawId = focusTarget.itemId?.trim();
    const rawTitle = focusTarget.itemTitle?.trim().toLowerCase();

    const matched =
      (rawId && documents.find((d) => d.id === rawId)) ||
      (rawTitle &&
        documents.find((d) => {
          const t = d.title.trim().toLowerCase();
          return t === rawTitle || t.includes(rawTitle) || rawTitle.includes(t);
        })) ||
      null;

    if (!matched) return;
    setSearchTerm('');
    setSelectedCategory('all');
    setHighlightedDocId(matched.id);
    setDocToView(matched);

    const t1 = window.setTimeout(() => {
      document.getElementById(`hy-doc-${matched.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 120);
    const t2 = window.setTimeout(() => setHighlightedDocId(null), 3600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusTarget, documents]);

  // Form State
  const [formData, setFormData] = useState<Partial<DocumentItem>>({
    title: '',
    category: 'warranty',
    relatedAssetId: '',
    fileNumber: '',
    uploadDate: getTodayPersian().str,
    expiryDate: '',
    fileSize: '',
    fileUrl: '',
    notes: '',
  });

  const formatFileSizeLabel = (bytes: number, extLabel: string) => {
    if (bytes >= 1024 * 1024) {
      return `${extLabel} · ${toPersianDigits((bytes / (1024 * 1024)).toFixed(1))} مگابایت`;
    }
    const kb = Math.max(1, Math.round(bytes / 1024));
    return `${extLabel} · ${toPersianDigits(kb)} کیلوبایت`;
  };

  const handleDocumentFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileUploadError(null);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        const img = new Image();
        img.onload = () => {
          const maxDim = 1400;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const compressed = canvas.toDataURL('image/jpeg', 0.8);
            const approxBytes = Math.round((compressed.length * 3) / 4);
            setUploadedFileName(file.name || 'تصویر سند');
            setFormData((prev) => ({
              ...prev,
              fileUrl: compressed,
              fileSize: formatFileSizeLabel(approxBytes, 'تصویر'),
              title: prev.title?.trim() ? prev.title : file.name.replace(/\.[^/.]+$/, ''),
            }));
          }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
      return;
    }

    if (file.size > 600 * 1024) {
      setFileUploadError('حجم فایل غیرتصویری باید حداکثر ۶۰۰ کیلوبایت باشد؛ برای اسناد بزرگتر از عکس یا اسکن دوربین استفاده کنید.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const ext = file.name.split('.').pop()?.toUpperCase() || 'فایل';
        setUploadedFileName(file.name);
        setFormData((prev) => ({
          ...prev,
          fileUrl: reader.result as string,
          fileSize: formatFileSizeLabel(file.size, ext),
          title: prev.title?.trim() ? prev.title : file.name.replace(/\.[^/.]+$/, ''),
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleOpenAdd = () => {
    setUploadedFileName('');
    setFileUploadError(null);
    setFormData({
      title: '',
      category: 'warranty',
      relatedAssetId: '',
      fileNumber: '',
      uploadDate: getTodayPersian().str,
      expiryDate: '',
      fileSize: '',
      fileUrl: '',
      notes: '',
    });
    setIsAddModalOpen(true);
  };

  const handleSaveDocument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title?.trim()) return;

    const matchedAsset = assets.find((a) => a.id === formData.relatedAssetId);

    onAddDocument({
      homeId,
      title: formData.title.trim(),
      category: (formData.category as DocumentCategory) || 'other',
      relatedAssetId: formData.relatedAssetId || undefined,
      relatedAssetName: matchedAsset?.name,
      fileNumber: formData.fileNumber || undefined,
      uploadDate: formData.uploadDate || getTodayPersian().str,
      expiryDate: formData.expiryDate || undefined,
      fileSize: formData.fileSize || 'ثبت متنی',
      fileUrl: formData.fileUrl || undefined,
      notes: formData.notes || undefined,
    });

    setIsAddModalOpen(false);
  };

  const handleDownloadDocument = (doc: DocumentItem) => {
    if (doc.fileUrl) {
      const a = document.createElement('a');
      a.href = doc.fileUrl;
      const ext = doc.fileUrl.startsWith('data:image/')
        ? 'jpg'
        : doc.fileUrl.includes('pdf')
          ? 'pdf'
          : 'dat';
      a.download = `${doc.title.replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '_')}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setDownloadBanner(`فایل سند «${doc.title}» دانلود شد.`);
    } else {
      setDownloadBanner(`اطلاعات متنی سند «${doc.title}» در سیستم ذخیره شده است (فایل پیوست ندارد).`);
    }
  };

  const filteredDocs = documents.filter((doc) => {
    const matchesSearch =
      doc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (doc.fileNumber && doc.fileNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (doc.relatedAssetName && doc.relatedAssetName.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesCategory =
      selectedCategory === 'all' || doc.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="hy-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span>بایگانی دیجیتال خانه</span>
            <span aria-hidden="true">·</span>
            <span>{toPersianDigits(documents.length)} سند نگهداری می‌شود</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            اسناد، مدارک، فاکتورها و برگه‌های گارانتی
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            دسترسی سریع به ضمانت‌نامه‌ها، اسناد مالکیت و بیمه‌نامه‌های معتبر منزل
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer shadow-xs whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>بارگذاری یا ثبت سند جدید</span>
        </button>
      </div>

      {/* Download Notice */}
      {downloadBanner && (
        <div className="hy-alert-success p-3 rounded-xl text-xs flex items-center justify-between gap-2">
          <span>{downloadBanner}</span>
          <button
            type="button"
            onClick={() => setDownloadBanner(null)}
            className="font-semibold px-2 cursor-pointer underline-offset-2 hover:underline shrink-0"
          >
            بستن
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="hy-card p-4 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[var(--hy-text-subtle)] absolute right-3 top-2.5" />
          <input
            type="text"
            placeholder="جستجوی عنوان سند، شماره رهگیری یا دستگاه..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="hy-input w-full pr-9 pl-3 py-2 text-xs rounded-xl"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="hy-input w-full md:w-auto px-3 py-2 text-xs rounded-xl cursor-pointer"
          >
            <option value="all">همه اسناد و مدارک</option>
            {Object.entries(CATEGORY_LABELS).map(([catKey, item]) => (
              <option key={catKey} value={catKey}>
                {item.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Documents Grid */}
      {filteredDocs.length === 0 ? (
        <div className="hy-card p-12 text-center rounded-2xl space-y-3">
          <FileText className="w-10 h-10 text-[var(--hy-text-subtle)] mx-auto" />
          <h3 className="text-sm font-bold text-[var(--hy-text)]">سندی یافت نشد</h3>
          <p className="text-xs text-[var(--hy-text-muted)] max-w-sm mx-auto">
            برای ثبت فاکتورهای خرید، ضمانت‌نامه‌ها و قراردادهای خانه، روی افزودن سند کلیک کنید.
          </p>
          <button
            onClick={handleOpenAdd}
            className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
          >
            ثبت اولین سند
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDocs.map((doc) => (
            <div
              key={doc.id}
              id={`hy-doc-${doc.id}`}
              className={`hy-card p-5 rounded-2xl space-y-3 flex flex-col justify-between transition-all ${
                highlightedDocId === doc.id
                  ? 'ring-2 ring-[var(--hy-primary)] border-[var(--hy-primary)]'
                  : ''
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">
                      {CATEGORY_LABELS[doc.category]?.icon || '📄'}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--hy-text-muted)]">
                      {CATEGORY_LABELS[doc.category]?.label || doc.category}
                    </span>
                  </div>
                  <span className="hy-badge-neutral text-[10px] font-medium px-2 py-0.5 rounded-md tabular-nums whitespace-nowrap">
                    {toPersianDigits(doc.fileSize || 'سند')}
                  </span>
                </div>

                {doc.fileUrl && doc.fileUrl.startsWith('data:image/') && (
                  <div className="rounded-xl overflow-hidden border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] h-28 flex items-center justify-center">
                    <img
                      src={doc.fileUrl}
                      alt={doc.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <h3 className="text-sm font-bold text-[var(--hy-text)] leading-snug">
                  {doc.title}
                </h3>

                {doc.relatedAssetName && (
                  <div className="text-xs text-[var(--hy-primary)] font-medium">
                    متصل به: {doc.relatedAssetName}
                  </div>
                )}

                {doc.notes && (
                  <p className="text-xs text-[var(--hy-text-muted)] line-clamp-2 leading-relaxed">
                    {doc.notes}
                  </p>
                )}

                <div className="pt-2 border-t border-[var(--hy-border)] text-[11px] text-[var(--hy-text-subtle)] space-y-1">
                  {doc.fileNumber && (
                    <div className="flex justify-between">
                      <span>شماره پرونده / ثبت:</span>
                      <span className="font-mono text-[var(--hy-text)]">{doc.fileNumber}</span>
                    </div>
                  )}
                  {doc.expiryDate && (
                    <div className="flex justify-between">
                      <span>تاریخ اعتبار / انقضا:</span>
                      <span className="font-semibold text-[var(--hy-warning-text)] tabular-nums">
                        {toPersianDigits(doc.expiryDate)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>تاریخ بارگذاری:</span>
                    <span className="tabular-nums">{toPersianDigits(doc.uploadDate)}</span>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="pt-3 border-t border-[var(--hy-border)] flex items-center justify-between">
                <button
                  onClick={() => setDocToView(doc)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--hy-primary)] cursor-pointer hover:underline whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>مشاهده سند</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleDownloadDocument(doc)}
                    title="دانلود فایل"
                    className="hy-icon-btn p-1.5 text-[var(--hy-text-muted)] border border-transparent rounded-md cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {isAdminOrOwner && (
                    <button
                      onClick={() => setDocToDelete(doc)}
                      title="حذف سند"
                      className="p-1.5 text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] transition-colors rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Document Modal */}
      {isAddModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsAddModalOpen(false)}
          title="ثبت یا بارگذاری سند و ضمانت‌نامه"
          description="اسناد، برگه‌های گارانتی، فاکتورها و قراردادهای خانه را ثبت و بایگانی کنید."
          maxWidth="md"
        >
          <form onSubmit={handleSaveDocument} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                عنوان مدرک یا سند <span className="text-[var(--hy-danger)]">*</span>
              </label>
              <input
                type="text"
                required
                onFocus={() => setFocusedField('docTitle')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'docTitle' ? '' : 'مثال: فاکتور خرید یخچال'}
                value={formData.title || ''}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  دسته‌بندی سند
                </label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl cursor-pointer"
                >
                  {Object.entries(CATEGORY_LABELS).map(([key, item]) => (
                    <option key={key} value={key}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  شماره فاکتور یا ثبت
                </label>
                <input
                  type="text"
                  dir="ltr"
                  onFocus={() => setFocusedField('docNum')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'docNum' ? '' : 'INV-9982'}
                  value={formData.fileNumber || ''}
                  onChange={(e) => setFormData({ ...formData, fileNumber: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl text-left font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <PersianDatePicker
                  value={formData.uploadDate || ''}
                  onChange={(val) => setFormData({ ...formData, uploadDate: val })}
                  label="تاریخ ثبت یا بارگذاری"
                />
              </div>
              <div>
                <PersianDatePicker
                  value={formData.expiryDate || ''}
                  onChange={(val) => setFormData({ ...formData, expiryDate: val })}
                  label="تاریخ انقضا (اختیاری)"
                />
              </div>
            </div>

            {/* Camera & File Upload Box */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--hy-text)]">
                تصویر یا فایل سند (دوربین / آپلود)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.doc,.docx"
                onChange={handleDocumentFileSelect}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  className="hy-btn-soft flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span>گرفتن عکس با دوربین</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[var(--hy-text)] bg-[var(--hy-surface-muted)] hover:bg-[var(--hy-border)] border border-[var(--hy-border)] rounded-xl cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>انتخاب و آپلود فایل</span>
                </button>
              </div>
            </div>

            {fileUploadError && (
              <div className="hy-alert-danger p-2.5 rounded-xl text-xs">
                {fileUploadError}
              </div>
            )}

            {formData.fileUrl && (
              <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {formData.fileUrl.startsWith('data:image/') ? (
                    <img
                      src={formData.fileUrl}
                      alt="پیش‌نمایش سند"
                      className="w-12 h-12 rounded-lg object-cover border border-[var(--hy-border)] shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg hy-badge-primary flex items-center justify-center shrink-0">
                      <ImageIcon className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0 text-xs">
                    <div className="font-semibold text-[var(--hy-text)] truncate">
                      {uploadedFileName || 'فایل سند پیوست شد ✓'}
                    </div>
                    <div className="text-[11px] text-[var(--hy-text-muted)] tabular-nums">
                      {formData.fileSize}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFileName('');
                    setFormData((prev) => ({ ...prev, fileUrl: '', fileSize: '' }));
                  }}
                  className="p-1.5 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] rounded-lg cursor-pointer transition-colors"
                  title="حذف پیوست"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                محل نگهداری و یادداشت
              </label>
              <textarea
                rows={2}
                value={formData.notes || ''}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                onFocus={() => setFocusedField('docNotes')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'docNotes' ? '' : 'محل نگهداری نسخه کاغذی...'}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                ثبت و ذخیره سند
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* View Document Preview Modal */}
      {docToView && (
        <Modal
          isOpen={true}
          onClose={() => setDocToView(null)}
          title={`پیش‌نمایش سند: ${docToView.title}`}
          maxWidth="md"
        >
          <div className="space-y-4">
            {docToView.fileUrl && docToView.fileUrl.startsWith('data:image/') ? (
              <div className="rounded-xl overflow-hidden border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] flex items-center justify-center p-2">
                <img
                  src={docToView.fileUrl}
                  alt={docToView.title}
                  className="max-h-[55vh] w-auto object-contain rounded-lg"
                />
              </div>
            ) : (
              <div className="p-8 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-center space-y-2">
                <FileText className="w-12 h-12 text-[var(--hy-primary)] mx-auto" />
                <div className="font-bold text-[var(--hy-text)] text-sm">{docToView.title}</div>
                <div className="text-xs text-[var(--hy-text-muted)] tabular-nums">
                  {toPersianDigits(docToView.fileSize || 'سند دیجیتال')}
                </div>
              </div>
            )}

            <div className="text-xs text-[var(--hy-text-muted)] space-y-1.5 p-3 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
              <div><span className="text-[var(--hy-text-subtle)]">شماره ثبت/فاکتور:</span> {docToView.fileNumber || '—'}</div>
              <div className="tabular-nums">
                <span className="text-[var(--hy-text-subtle)]">تاریخ بارگذاری:</span> {toPersianDigits(docToView.uploadDate)}
              </div>
              {docToView.expiryDate && (
                <div className="tabular-nums">
                  <span className="text-[var(--hy-text-subtle)]">تاریخ انقضا:</span> {toPersianDigits(docToView.expiryDate)}
                </div>
              )}
              {docToView.notes && (
                <div><span className="text-[var(--hy-text-subtle)]">یادداشت:</span> {docToView.notes}</div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  handleDownloadDocument(docToView);
                  setDocToView(null);
                }}
                className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                {docToView.fileUrl ? 'دانلود مستقیم فایل سند' : 'بستن'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation */}
      {docToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setDocToDelete(null)}
          onConfirm={() => {
            onDeleteDocument(docToDelete.id);
            setDocToDelete(null);
          }}
          title="حذف سند"
          message={`آیا از حذف سند «${docToDelete.title}» از بایگانی خانه مطمئن هستید؟`}
        />
      )}
      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        title="عکسبرداری از سند یا گارانتی با دوربین"
        description="برگه سند، فاکتور یا کارت گارانتی را در کادر دوربین قرار دهید"
        defaultFacingMode="environment"
        onFallbackUpload={() => fileInputRef.current?.click()}
        onCapture={(dataUrl) => {
          const approxBytes = Math.round((dataUrl.length * 3) / 4);
          setFileUploadError(null);
          setUploadedFileName('تصویر اسکن‌شده با دوربین');
          setFormData((prev) => ({
            ...prev,
            fileUrl: dataUrl,
            fileSize: formatFileSizeLabel(approxBytes, 'تصویر'),
            title: prev.title?.trim() ? prev.title : `اسکن سند ${getTodayPersian().str}`,
          }));
        }}
      />
    </div>
  );
};
