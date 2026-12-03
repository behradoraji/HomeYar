import React, { useState, useEffect } from 'react';
import {
  Asset,
  AssetCategory,
  MaintenanceIssue,
  DocumentItem,
  UserRole,
  NavigationDeepLink,
} from '../../types';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import { getDaysUntilPersianDate } from '../../utils/persianDate';
import {
  Tv2,
  Plus,
  Search,
  Edit2,
  Trash2,
  Wrench,
  FileText,
  MapPin,
  AlertCircle,
  Camera,
  Palette,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { CurrencyInput } from '../common/CurrencyInput';
import {
  getRoomsByHome,
  addRoom,
  deleteRoom,
  getCategoryColorsByHome,
  setCategoryColor,
} from '../../services/storageService';
import {
  CATEGORY_COLOR_PALETTE,
  DEFAULT_ASSET_CATEGORY_COLORS,
} from '../../utils/theme';

interface AssetsModuleProps {
  homeId: string;
  assets: Asset[];
  maintenanceIssues: MaintenanceIssue[];
  documents: DocumentItem[];
  currentUserRole?: UserRole;
  focusTarget?: NavigationDeepLink | null;
  onAddAsset: (asset: Omit<Asset, 'id'>) => void;
  onUpdateAsset: (asset: Asset) => void;
  onDeleteAsset: (assetId: string) => void;
}

const CATEGORY_LABELS: Record<AssetCategory, string> = {
  kitchen: 'لوازم آشپزخانه',
  audio_video: 'صوتی و تصویری',
  hvac: 'سرمایش و گرمایش',
  furniture: 'مبلمان و دکوراسیون',
  cleaning: 'شستشو و نظافت',
  office: 'اتاق کار و اداری',
  facility: 'تأسیسات و موتورخانه',
  general: 'سایر لوازم منزل',
};

const PRESET_ASSET_IMAGES = [
  { label: 'یخچال و فریزر ساید هوشمند', url: '/src/assets/images/homeyar_asset_fridge_1794470075374.jpg' },
  { label: 'ماشین لباسشویی سری پیشرفته', url: '/src/assets/images/homeyar_asset_washer_1794470076124.jpg' },
  { label: 'تلویزیون و سیستم صوتی سالن', url: '/src/assets/images/homeyar_hero_home_1794470075027.jpg' },
];

export const AssetsModule: React.FC<AssetsModuleProps> = ({
  homeId,
  assets,
  maintenanceIssues,
  documents,
  currentUserRole = 'owner',
  focusTarget,
  onAddAsset,
  onUpdateAsset,
  onDeleteAsset,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRoomFilter, setSelectedRoomFilter] = useState('همه اتاق‌ها');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [rooms, setRooms] = useState<string[]>(() => getRoomsByHome(homeId));
  const [categoryColors, setCategoryColorsState] = useState<Record<string, string>>(() => ({
    ...DEFAULT_ASSET_CATEGORY_COLORS,
    ...getCategoryColorsByHome(homeId, 'assets'),
  }));
  const [isColorModalOpen, setIsColorModalOpen] = useState(false);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isRoomManagerOpen, setIsRoomManagerOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [selectedAssetForDetail, setSelectedAssetForDetail] = useState<Asset | null>(null);
  const [assetToDelete, setAssetToDelete] = useState<Asset | null>(null);
  const [newRoomInput, setNewRoomInput] = useState('');
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [highlightedAssetId, setHighlightedAssetId] = useState<string | null>(null);

  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';

  useEffect(() => {
    setRooms(getRoomsByHome(homeId));
    setCategoryColorsState({
      ...DEFAULT_ASSET_CATEGORY_COLORS,
      ...getCategoryColorsByHome(homeId, 'assets'),
    });
  }, [homeId]);

  useEffect(() => {
    if (!focusTarget || focusTarget.module !== 'assets') return;
    const rawId = focusTarget.itemId?.trim();
    const rawTitle = focusTarget.itemTitle?.trim().toLowerCase();

    const matched =
      (rawId && assets.find((a) => a.id === rawId)) ||
      (rawTitle &&
        assets.find((a) => {
          const n = a.name.trim().toLowerCase();
          return n === rawTitle || n.includes(rawTitle) || rawTitle.includes(n);
        })) ||
      null;

    if (!matched) return;
    setSearchTerm('');
    setSelectedRoomFilter('همه اتاق‌ها');
    setSelectedCategory('all');
    setHighlightedAssetId(matched.id);
    setSelectedAssetForDetail(matched);

    const t1 = window.setTimeout(() => {
      document.getElementById(`hy-asset-${matched.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 120);
    const t2 = window.setTimeout(() => setHighlightedAssetId(null), 3600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusTarget, assets]);

  // Form state
  const [formData, setFormData] = useState<Partial<Asset>>({
    name: '',
    category: 'kitchen',
    room: rooms[0] || 'آشپزخانه',
    brand: '',
    model: '',
    serialNumber: '',
    purchaseDate: '۱۴۰۳/۰۱/۱۵',
    purchasePrice: 0,
    warrantyExpiryDate: '۱۴۰۵/۰۱/۱۵',
    status: 'active',
    image: PRESET_ASSET_IMAGES[0].url,
    notes: '',
  });

  const handleOpenAdd = () => {
    setFormData({
      name: '',
      category: 'kitchen',
      room: rooms[0] || 'آشپزخانه',
      brand: '',
      model: '',
      serialNumber: '',
      purchaseDate: '۱۴۰۳/۰۱/۱۵',
      purchasePrice: 0,
      warrantyExpiryDate: '۱۴۰۵/۰۱/۱۵',
      status: 'active',
      image: PRESET_ASSET_IMAGES[0].url,
      notes: '',
    });
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (asset: Asset) => {
    setEditingAsset(asset);
    setFormData(asset);
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;

    if (editingAsset) {
      onUpdateAsset({
        ...editingAsset,
        ...(formData as Asset),
        purchasePrice: Math.max(0, Number(formData.purchasePrice) || 0),
      });
      setEditingAsset(null);
    } else {
      onAddAsset({
        homeId,
        name: formData.name || '',
        category: (formData.category as AssetCategory) || 'kitchen',
        room: formData.room || rooms[0] || 'آشپزخانه',
        brand: formData.brand || 'عمومی',
        model: formData.model || '',
        serialNumber: formData.serialNumber || '',
        purchaseDate: formData.purchaseDate || '۱۴۰۳/۰۱/۰۱',
        purchasePrice: Math.max(0, Number(formData.purchasePrice) || 0),
        warrantyExpiryDate: formData.warrantyExpiryDate || '۱۴۰۵/۰۱/۰۱',
        status: (formData.status as any) || 'active',
        image: formData.image || PRESET_ASSET_IMAGES[0].url,
        notes: formData.notes || '',
        maintenanceCount: 0,
      });
      setIsAddModalOpen(false);
    }
  };

  const handleAddRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomInput.trim()) return;
    addRoom(homeId, newRoomInput.trim());
    setRooms(getRoomsByHome(homeId));
    setNewRoomInput('');
  };

  const handleDeleteRoom = (roomName: string) => {
    deleteRoom(homeId, roomName);
    setRooms(getRoomsByHome(homeId));
  };

  // Image file upload / camera capture handler
  const handleAssetImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setFormData({ ...formData, image: reader.result });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Filtered Assets
  const filteredAssets = assets.filter((asset) => {
    const matchesSearch =
      asset.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      asset.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
      asset.model.toLowerCase().includes(searchTerm.toLowerCase()) ||
      asset.serialNumber.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesRoom =
      selectedRoomFilter === 'همه اتاق‌ها' || asset.room === selectedRoomFilter;

    const matchesCategory =
      selectedCategory === 'all' || asset.category === selectedCategory;

    return matchesSearch && matchesRoom && matchesCategory;
  });

  const totalValue = assets.reduce((sum, a) => sum + (a.purchasePrice || 0), 0);

  const warrantyAlerts = assets
    .map((asset) => {
      if (!asset.warrantyExpiryDate || asset.status === 'retired') return null;
      const daysLeft = getDaysUntilPersianDate(asset.warrantyExpiryDate);
      if (daysLeft > 30) return null;
      return { asset, daysLeft };
    })
    .filter((entry): entry is { asset: Asset; daysLeft: number } => entry !== null)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const handleChangeCategoryColor = (catKey: string, hex: string) => {
    setCategoryColor(homeId, 'assets', catKey, hex);
    setCategoryColorsState((prev) => ({ ...prev, [catKey]: hex }));
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Near-Expiry Warranty Alert Banner */}
      {warrantyAlerts.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-amber-950">
                هشدار نزدیک شدن به پایان گارانتی ({toPersianDigits(warrantyAlerts.length)} دستگاه)
              </div>
              <div className="text-amber-900 mt-1 leading-relaxed">
                {warrantyAlerts.map(({ asset, daysLeft }, idx) => (
                  <span key={asset.id}>
                    {idx > 0 && ' · '}
                    <button
                      type="button"
                      onClick={() => setSelectedAssetForDetail(asset)}
                      className="font-bold underline hover:text-amber-700 cursor-pointer"
                    >
                      {asset.name}
                    </button>{' '}
                    (
                    {daysLeft < 0
                      ? `${toPersianDigits(Math.abs(daysLeft))} روز گذشته`
                      : daysLeft === 0
                        ? 'امروز منقضی می‌شود'
                        : `${toPersianDigits(daysLeft)} روز مانده`}
                    )
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Header bar with summary metric and Add button */}
      <div className="hy-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span>موجودی دارایی‌های منزل</span>
            <span aria-hidden="true">·</span>
            <span>{toPersianDigits(assets.length)} وسیله ثبت شده</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            لوازم خانگی و تجهیزات (شناسنامه اموال)
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            ارزش تخمینی کل لوازم: <span className="font-semibold text-[var(--hy-text)] tabular-nums">{formatCurrency(totalValue)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdminOrOwner && (
            <button
              type="button"
              onClick={() => setIsColorModalOpen(true)}
              className="hy-btn-soft flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
              <span>رنگ‌بندی دسته‌ها</span>
            </button>
          )}

          {isAdminOrOwner && (
            <button
              onClick={() => setIsRoomManagerOpen(true)}
              className="hy-btn-soft flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl cursor-pointer"
              title="مدیریت اتاق‌ها و محل‌های استقرار (ویژه مدیر)"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>مدیریت اتاق‌ها</span>
            </button>
          )}

          <button
            onClick={handleOpenAdd}
            className="hy-btn-primary flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer shrink-0 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>افزودن وسیله جدید</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="hy-card p-4 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between">
        {/* Search */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-stone-400 absolute right-3 top-2.5" />
          <input
            type="text"
            placeholder="جستجوی نام وسیله، برند، مدل یا سریال..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pr-9 pl-3 py-2 text-xs border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400"
          />
        </div>

        {/* Room & Category Filters */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <select
            value={selectedRoomFilter}
            onChange={(e) => setSelectedRoomFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-stone-200 rounded-lg bg-stone-50 text-stone-700 focus:outline-hidden cursor-pointer"
          >
            <option value="همه اتاق‌ها">همه اتاق‌ها و فضاها</option>
            {rooms.map((room) => (
              <option key={room} value={room}>
                {room}
              </option>
            ))}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-1.5 text-xs border border-stone-200 rounded-lg bg-stone-50 text-stone-700 focus:outline-hidden cursor-pointer"
          >
            <option value="all">همه دسته‌ها</option>
            {Object.entries(CATEGORY_LABELS).map(([catKey, label]) => (
              <option key={catKey} value={catKey}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Assets Grid */}
      {filteredAssets.length === 0 ? (
        <div className="hy-card p-12 text-center rounded-2xl space-y-3">
          <Tv2 className="w-10 h-10 text-stone-300 mx-auto" />
          <h3 className="text-sm font-bold text-[var(--hy-text)]">وسیله‌ای یافت نشد</h3>
          <p className="text-xs text-[var(--hy-text-muted)] max-w-sm mx-auto">
            موردی با این فیلترها پیدا نشد. برای شروع، دکمه افزودن وسیله جدید را بزنید.
          </p>
          <button
            onClick={handleOpenAdd}
            className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer"
          >
            افزودن اولین وسیله
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAssets.map((asset) => {
            const assetRepairs = maintenanceIssues.filter((m) => m.assetId === asset.id);
            const assetDocs = documents.filter((d) => d.relatedAssetId === asset.id);
            const catColor =
              categoryColors[asset.category] ||
              DEFAULT_ASSET_CATEGORY_COLORS[asset.category] ||
              '#b45309';
            const warrantyDays = asset.warrantyExpiryDate
              ? getDaysUntilPersianDate(asset.warrantyExpiryDate)
              : 999;
            const isNearWarranty = warrantyDays <= 30 && asset.status !== 'retired';

            return (
              <div
                key={asset.id}
                id={`hy-asset-${asset.id}`}
                onClick={() => setSelectedAssetForDetail(asset)}
                className={`hy-card p-4 rounded-2xl transition-all flex flex-col justify-between cursor-pointer group ${
                  highlightedAssetId === asset.id
                    ? 'ring-2 ring-[var(--hy-primary)] border-[var(--hy-primary)]'
                    : isNearWarranty
                      ? 'border-amber-400'
                      : ''
                }`}
              >
                <div className="space-y-3">
                  {/* Compact Header with Small Thumbnail */}
                  <div className="flex items-start gap-3">
                    <img
                      src={asset.image || PRESET_ASSET_IMAGES[0].url}
                      alt={asset.name}
                      className="w-14 h-14 rounded-xl object-cover border border-stone-200 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-stone-500 flex items-center gap-1.5 truncate">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: catColor }}
                          />
                          <span className="truncate">{asset.room}</span>
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${
                            asset.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700'
                              : asset.status === 'in_repair'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {asset.status === 'active'
                            ? 'سالم'
                            : asset.status === 'in_repair'
                            ? 'در تعمیر'
                            : 'مستهلک'}
                        </span>
                      </div>
                      <h3 className="font-bold text-stone-900 text-sm leading-snug mt-1 group-hover:text-amber-900 transition-colors truncate">
                        {asset.name}
                      </h3>
                    </div>
                  </div>

                  {/* Minimal Required Metadata ONLY: Serial, Warranty, Repairs, Docs */}
                  <div className="text-xs text-stone-500 space-y-1.5 border-t border-stone-100 pt-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-stone-400">شماره سریال:</span>
                      <span className="font-mono text-stone-800 tabular-nums text-[11px]">{asset.serialNumber || '—'}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-stone-400">تاریخ اعتبار گارانتی:</span>
                      <span
                        className={`tabular-nums font-medium ${
                          isNearWarranty ? 'text-rose-600 font-bold' : 'text-stone-800'
                        }`}
                      >
                        {asset.warrantyExpiryDate || '—'}
                        {isNearWarranty && (
                          <span className="text-[10px] mr-1">
                            ({warrantyDays < 0 ? 'منقضی' : `${toPersianDigits(warrantyDays)} روز`})
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Counts of repairs & docs */}
                  <div className="flex items-center gap-3 pt-1 text-[11px] text-stone-500">
                    <span>{toPersianDigits(assetRepairs.length)} بار تعمیر</span>
                    <span aria-hidden="true">·</span>
                    <span>{toPersianDigits(assetDocs.length)} سند پیوست</span>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="pt-3 mt-3 border-t border-stone-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedAssetForDetail(asset);
                    }}
                    className="text-xs font-semibold cursor-pointer hover:underline"
                    style={{ color: 'var(--hy-primary)' }}
                  >
                    مشاهده جزییات و قیمت
                  </button>

                  {isAdminOrOwner && (
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(asset)}
                        title="ویرایش"
                        className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-md transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssetToDelete(asset)}
                        title="حذف"
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Room Locations Manager Modal (Admin only) */}
      {isRoomManagerOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsRoomManagerOpen(false)}
          title="مدیریت اتاق‌ها و محل‌های استقرار خانه (ویژه مدیر)"
          description="اتاق‌ها و فضاهای خانه را تعریف یا حذف کنید تا هنگام ثبت لوازم انتخاب شوند."
          maxWidth="sm"
        >
          <div className="space-y-4">
            <form onSubmit={handleAddRoom} className="flex gap-2">
              <input
                type="text"
                placeholder="نام فضای جدید (مثلاً: روف گاردن، اتاق کار...)"
                value={newRoomInput}
                onChange={(e) => setNewRoomInput(e.target.value)}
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
              {rooms.map((room) => (
                <div
                  key={room}
                  className="flex items-center justify-between py-2 text-xs text-stone-800"
                >
                  <span className="font-medium">{room}</span>
                  {rooms.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRoom(room)}
                      className="p-1 text-stone-400 hover:text-rose-600 rounded cursor-pointer"
                      title="حذف اتاق"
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
                onClick={() => setIsRoomManagerOpen(false)}
                className="px-4 py-2 text-xs font-medium text-stone-700 bg-stone-100 rounded-lg cursor-pointer"
              >
                تکمیل
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Add / Edit Asset Modal */}
      {(isAddModalOpen || editingAsset) && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsAddModalOpen(false);
            setEditingAsset(null);
          }}
          title={editingAsset ? 'ویرایش مشخصات وسیله' : 'ثبت وسیله یا دستگاه جدید'}
          description="ثبت دقیق برند، شماره سریال و تاریخ گارانتی برای پیگیری سرویس‌های آینده ضروری است."
          maxWidth="lg"
        >
          <form onSubmit={handleSaveSubmit} className="space-y-4">
            {/* Asset Image & Live Upload / Camera */}
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                تصویر دستگاه
              </label>

              <div className="flex items-center gap-4 mb-3">
                <img
                  src={formData.image || PRESET_ASSET_IMAGES[0].url}
                  alt="پیش‌نمایش"
                  className="w-20 h-20 rounded-xl object-cover border border-stone-200 shrink-0"
                />
                <div className="space-y-1.5">
                  <span className="text-xs text-stone-600 block">
                    می‌توانید عکس واقعی دستگاه را با دوربین بگیرید یا از گالری انتخاب کنید:
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg cursor-pointer transition-colors">
                    <Camera className="w-3.5 h-3.5 text-amber-800" />
                    <span>گرفتن عکس یا آپلود فایل تصویر</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleAssetImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Presets Selection */}
              <div className="grid grid-cols-3 gap-2">
                {PRESET_ASSET_IMAGES.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setFormData({ ...formData, image: preset.url })}
                    className={`p-1.5 rounded-lg border text-[11px] text-right transition-colors cursor-pointer ${
                      formData.image === preset.url
                        ? 'border-amber-800 bg-amber-50 text-amber-950 font-semibold'
                        : 'border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700'
                    }`}
                  >
                    <div className="truncate">{preset.label}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                نام دستگاه یا وسیله <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder={focusedField === 'name' ? '' : 'مثال: ماشین لباسشویی یا تلویزیون'}
                value={formData.name || ''}
                onFocus={() => setFocusedField('name')}
                onBlur={() => setFocusedField(null)}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  برند و سازنده
                </label>
                <input
                  type="text"
                  placeholder={focusedField === 'brand' ? '' : 'مثال: سامسونگ، بوش، ال‌جی'}
                  value={formData.brand || ''}
                  onFocus={() => setFocusedField('brand')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  مدل دقیق دستگاه
                </label>
                <input
                  type="text"
                  placeholder={focusedField === 'model' ? '' : 'مثال: Serie 8 WAV28'}
                  value={formData.model || ''}
                  onFocus={() => setFocusedField('model')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  دسته‌بندی
                </label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white cursor-pointer"
                >
                  {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  محل استقرار / اتاق
                </label>
                <select
                  value={formData.room}
                  onChange={(e) => setFormData({ ...formData, room: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white cursor-pointer"
                >
                  {rooms.map((room) => (
                    <option key={room} value={room}>
                      {room}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  شماره سریال دستگاه
                </label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder={focusedField === 'serialNumber' ? '' : 'SN-482910'}
                  value={formData.serialNumber || ''}
                  onFocus={() => setFocusedField('serialNumber')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg font-mono text-left placeholder:font-sans placeholder:text-right"
                />
              </div>

              <div>
                <CurrencyInput
                  label="قیمت خرید (تومان)"
                  placeholder="مثال: ۲۰,۰۰۰,۰۰۰"
                  value={formData.purchasePrice || 0}
                  onChange={(val) => setFormData({ ...formData, purchasePrice: val })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <PersianDatePicker
                  label="تاریخ خرید"
                  value={formData.purchaseDate || '۱۴۰۳/۰۱/۱۵'}
                  onChange={(val) => setFormData({ ...formData, purchaseDate: val })}
                />
              </div>

              <div>
                <PersianDatePicker
                  label="تاریخ انقضای گارانتی"
                  value={formData.warrantyExpiryDate || '۱۴۰۵/۰۱/۱۵'}
                  onChange={(val) => setFormData({ ...formData, warrantyExpiryDate: val })}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                وضعیت سلامت
              </label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white cursor-pointer"
              >
                <option value="active">فعال و سالم</option>
                <option value="in_repair">در دست تعمیر / نیازمند سرویس</option>
                <option value="retired">خارج از رده / مستهلک</option>
              </select>
              {formData.status === 'in_repair' && (
                <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                  <span>
                    با انتخاب این وضعیت، دستگاه به‌صورت خودکار در ماژول تعمیرات و نگهداری نیز ثبت خواهد شد.
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                نکات نگهداری و یادداشت
              </label>
              <textarea
                rows={2}
                value={formData.notes || ''}
                onFocus={() => setFocusedField('notes')}
                onBlur={() => setFocusedField(null)}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder={focusedField === 'notes' ? '' : 'نکات سرویس یا شماره سرویس‌کار مجاز...'}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
              <button
                type="button"
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingAsset(null);
                }}
                className="px-4 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 bg-stone-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-medium rounded-lg cursor-pointer"
              >
                {editingAsset ? 'ذخیره تغییرات' : 'افزودن به دارایی‌ها'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Asset Detail & History Modal */}
      {selectedAssetForDetail && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedAssetForDetail(null)}
          title={`شناسنامه و سوابق: ${selectedAssetForDetail.name}`}
          maxWidth="xl"
        >
          <div className="space-y-4">
            <div className="flex gap-4">
              <img
                src={selectedAssetForDetail.image}
                alt={selectedAssetForDetail.name}
                className="w-24 h-24 object-cover rounded-xl border border-stone-200 shrink-0"
              />
              <div className="space-y-1 text-xs flex-1">
                <div className="text-amber-800 font-semibold">{selectedAssetForDetail.brand}</div>
                <div className="text-stone-900 font-bold text-sm">{selectedAssetForDetail.name}</div>
                <div className="text-stone-500">مدل: {selectedAssetForDetail.model || '—'}</div>
                <div className="text-stone-500">سریال: <span className="font-mono">{selectedAssetForDetail.serialNumber || '—'}</span></div>
                <div className="text-stone-500">محل استقرار: {selectedAssetForDetail.room}</div>
              </div>
            </div>

            {/* Pricing & Dates Info Box (shown inside asset details) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-xs">
              <div>
                <span className="text-stone-400 block text-[11px]">قیمت خرید ثبت‌شده</span>
                <span className="font-bold text-stone-900 text-sm tabular-nums mt-0.5 block">
                  {formatCurrency(selectedAssetForDetail.purchasePrice || 0)}
                </span>
              </div>
              <div>
                <span className="text-stone-400 block text-[11px]">تاریخ خرید</span>
                <span className="font-semibold text-stone-800 tabular-nums mt-0.5 block">
                  {selectedAssetForDetail.purchaseDate || '—'}
                </span>
              </div>
              <div>
                <span className="text-stone-400 block text-[11px]">اعتبار گارانتی</span>
                <span className="font-semibold text-amber-900 tabular-nums mt-0.5 block">
                  {selectedAssetForDetail.warrantyExpiryDate || '—'}
                </span>
              </div>
            </div>

            {selectedAssetForDetail.notes && (
              <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200/50 text-xs text-amber-900">
                <span className="font-semibold">یادداشت فنی: </span>
                {selectedAssetForDetail.notes}
              </div>
            )}

            {/* Maintenance History */}
            <div className="space-y-2 pt-2 border-t border-stone-100">
              <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-stone-500" />
                <span>سوابق تعمیر و سرویس این وسیله</span>
              </h4>
              {maintenanceIssues.filter((m) => m.assetId === selectedAssetForDetail.id).length === 0 ? (
                <p className="text-xs text-stone-400">تاکنون گزارشی برای این دستگاه ثبت نشده است.</p>
              ) : (
                <div className="space-y-2">
                  {maintenanceIssues
                    .filter((m) => m.assetId === selectedAssetForDetail.id)
                    .map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-lg border border-stone-100 bg-stone-50 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between font-semibold text-stone-900">
                          <span>{item.title}</span>
                          <span className="text-stone-400 font-normal">{item.reportedDate}</span>
                        </div>
                        <p className="text-stone-600">{item.description}</p>
                        <div className="flex items-center justify-between text-[11px] text-stone-500 pt-1">
                          <span>تکنسین: {item.technicianName || '—'}</span>
                          {item.cost && (
                            <span className="font-semibold text-stone-800">
                              هزینه: {formatCurrency(item.cost)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Attached Documents */}
            <div className="space-y-2 pt-2 border-t border-stone-100">
              <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-stone-500" />
                <span>اسناد و فاکتورهای متصل</span>
              </h4>
              {documents.filter((d) => d.relatedAssetId === selectedAssetForDetail.id).length === 0 ? (
                <p className="text-xs text-stone-400">سندی به این وسیله ضمیمه نشده است.</p>
              ) : (
                <div className="space-y-1.5">
                  {documents
                    .filter((d) => d.relatedAssetId === selectedAssetForDetail.id)
                    .map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between p-2 rounded-lg bg-stone-50 text-xs border border-stone-100"
                      >
                        <span className="font-medium text-stone-800">{doc.title}</span>
                        <span className="text-stone-400 text-[11px]">{doc.fileSize}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Asset Category Colors Modal */}
      {isColorModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsColorModalOpen(false)}
          title="رنگ‌بندی دسته‌بندی‌های لوازم و دارایی‌ها"
          description="برای هر دسته یک رنگ مشخص انتخاب کنید تا در کارت‌های دارایی سریع‌تر تفکیک شوند."
          maxWidth="md"
        >
          <div className="space-y-3">
            {(Object.entries(CATEGORY_LABELS) as [AssetCategory, string][]).map(([key, label]) => {
              const currentColor =
                categoryColors[key] || DEFAULT_ASSET_CATEGORY_COLORS[key] || '#b45309';
              return (
                <div
                  key={key}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 text-xs"
                >
                  <div className="flex items-center gap-2 font-semibold text-stone-800">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: currentColor }}
                    />
                    <span>{label}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CATEGORY_COLOR_PALETTE.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.labelFa}
                        onClick={() => handleChangeCategoryColor(key, sw.hex)}
                        className={`w-5 h-5 rounded-full cursor-pointer border-2 transition-transform hover:scale-110 ${
                          currentColor === sw.hex ? 'border-stone-900 scale-110' : 'border-white'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
            <div className="flex justify-end pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setIsColorModalOpen(false)}
                className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer"
              >
                بستن
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Dialog */}
      {assetToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setAssetToDelete(null)}
          onConfirm={() => {
            onDeleteAsset(assetToDelete.id);
            setAssetToDelete(null);
          }}
          title="حذف وسیله"
          message={`آیا از حذف «${assetToDelete.name}» از شناسنامه اموال خانه اطمینان دارید؟`}
        />
      )}
    </div>
  );
};
