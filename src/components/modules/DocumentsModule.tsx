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
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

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
          className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>بارگذاری یا ثبت سند جدید</span>
        </button>
      </div>

      {/* Download Notice */}
      {downloadBanner && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
          <span>{downloadBanner}</span>
          <button
            type="button"
            onClick={() => setDownloadBanner(null)}
            className="text-emerald-700 font-semibold px-2 cursor-pointer"
          >
            بستن
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="hy-card p-4 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-stone-400 absolute right-3 top-2.5" />
          <input
            type="text"
            placeholder="جستجوی عنوان سند، شماره رهگیری یا دستگاه..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pr-9 pl-3 py-2 text-xs border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-1.5 text-xs border border-stone-200 rounded-lg bg-stone-50 text-stone-700 focus:outline-hidden"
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
          <FileText className="w-10 h-10 text-stone-300 mx-auto" />
          <h3 className="text-sm font-bold text-[var(--hy-text)]">سندی یافت نشد</h3>
          <p className="text-xs text-[var(--hy-text-muted)] max-w-sm mx-auto">
            برای ثبت فاکتورهای خرید، ضمانت‌نامه‌ها و قراردادهای خانه، روی افزودن سند کلیک کنید.
          </p>
          <button
            onClick={handleOpenAdd}
            className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer"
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
                    <span className="text-[11px] font-semibold text-stone-500">
                      {CATEGORY_LABELS[doc.category]?.label || doc.category}
                    </span>
                  </div>
                  <span className="text-[10px] text-stone-500 bg-stone-100 px-2 py-0.5 rounded-md tabular-nums">
                    {toPersianDigits(doc.fileSize || 'سند')}
                  </span>
                </div>

                {doc.fileUrl && doc.fileUrl.startsWith('data:image/') && (
                  <div className="rounded-xl overflow-hidden border border-stone-200 bg-stone-50 h-28 flex items-center justify-center">
                    <img
                      src={doc.fileUrl}
                      alt={doc.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <h3 className="text-sm font-bold text-stone-900 leading-snug">
                  {doc.title}
                </h3>

                {doc.relatedAssetName && (
                  <div className="text-xs text-amber-800 font-medium">
                    متصل به: {doc.relatedAssetName}
                  </div>
                )}

                {doc.notes && (
                  <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                    {doc.notes}
                  </p>
                )}

                <div className="pt-2 border-t border-stone-100 text-[11px] text-stone-400 space-y-1">
                  {doc.fileNumber && (
                    <div className="flex justify-between">
                      <span>شماره پرونده / ثبت:</span>
                      <span className="font-mono text-stone-700">{doc.fileNumber}</span>
                    </div>
                  )}
                  {doc.expiryDate && (
                    <div className="flex justify-between">
                      <span>تاریخ اعتبار / انقضا:</span>
                      <span className="font-semibold text-amber-900 tabular-nums">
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
              <div className="pt-3 border-t border-stone-100 flex items-center justify-between">
                <button
                  onClick={() => setDocToView(doc)}
                  className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--hy-primary)' }}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>مشاهده سند</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleDownloadDocument(doc)}
                    title="دانلود فایل"
                    className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-md cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {isAdminOrOwner && (
                    <button
                      onClick={() => setDocToDelete(doc)}
                      title="حذف سند"
                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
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
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                عنوان مدرک یا سند <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                onFocus={() => setFocusedField('docTitle')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'docTitle' ? '' : 'مثال: فاکتور خرید یخچال'}
                value={formData.title || ''}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  دسته‌بندی سند
                </label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white"
                >
                  {Object.entries(CATEGORY_LABELS).map(([key, item]) => (
                    <option key={key} value={key}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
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
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg text-left font-mono"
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
              <label className="block text-xs font-semibold text-stone-700">
                تصویر یا فایل سند (دوربین / آپلود)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.doc,.docx"
                onChange={handleDocumentFileSelect}
                className="hidden"
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleDocumentFileSelect}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>گرفتن عکس با دوربین</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-lg cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>انتخاب و آپلود فایل</span>
                </button>
              </div>
            </div>

            {fileUploadError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {fileUploadError}
              </div>
            )}

            {formData.fileUrl && (
              <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {formData.fileUrl.startsWith('data:image/') ? (
                    <img
                      src={formData.fileUrl}
                      alt="پیش‌نمایش سند"
                      className="w-12 h-12 rounded-lg object-cover border border-stone-200 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800 shrink-0">
                      <ImageIcon className="w-4 h-4" />
                    </div>
                  )}
                  <div className="min-w-0 text-xs">
                    <div className="font-semibold text-stone-800 truncate">
                      {uploadedFileName || 'فایل سند پیوست شد ✓'}
                    </div>
                    <div className="text-[11px] text-stone-500 tabular-nums">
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
                  className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg cursor-pointer"
                  title="حذف پیوست"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                محل نگهداری و یادداشت
              </label>
              <textarea
                rows={2}
                value={formData.notes || ''}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                onFocus={() => setFocusedField('docNotes')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'docNotes' ? '' : 'محل نگهداری نسخه کاغذی...'}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
              />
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
              <div className="rounded-xl overflow-hidden border border-stone-200 bg-stone-50 flex items-center justify-center p-2">
                <img
                  src={docToView.fileUrl}
                  alt={docToView.title}
                  className="max-h-[55vh] w-auto object-contain rounded-lg"
                />
              </div>
            ) : (
              <div className="p-8 rounded-xl bg-stone-100 border border-stone-200 text-center space-y-2">
                <FileText className="w-12 h-12 text-amber-800 mx-auto" />
                <div className="font-bold text-stone-900 text-sm">{docToView.title}</div>
                <div className="text-xs text-stone-500 tabular-nums">
                  {toPersianDigits(docToView.fileSize || 'سند دیجیتال')}
                </div>
              </div>
            )}

            <div className="text-xs text-stone-600 space-y-1.5 p-3 rounded-lg bg-stone-50 border border-stone-100">
              <div><span className="text-stone-400">شماره ثبت/فاکتور:</span> {docToView.fileNumber || '—'}</div>
              <div className="tabular-nums">
                <span className="text-stone-400">تاریخ بارگذاری:</span> {toPersianDigits(docToView.uploadDate)}
              </div>
              {docToView.expiryDate && (
                <div className="tabular-nums">
                  <span className="text-stone-400">تاریخ انقضا:</span> {toPersianDigits(docToView.expiryDate)}
                </div>
              )}
              {docToView.notes && (
                <div><span className="text-stone-400">یادداشت:</span> {docToView.notes}</div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  handleDownloadDocument(docToView);
                  setDocToView(null);
                }}
                className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer"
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
    </div>
  );
};
