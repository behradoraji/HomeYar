import React, { useState, useRef, useEffect } from 'react';
import { Home, InviteToken } from '../../types';
import {
  createHome,
  updateHome,
  deleteHome,
  getAuthSession,
  addFamilyMember,
  getMembersByHome,
  lookupInviteCode,
  redeemInviteCode,
  getCurrentUserAccountContact,
} from '../../services/storageService';
import { redeemInviteInFirestore } from '../../services/firebaseSyncService';
import { getTodayPersian } from '../../utils/persianDate';
import {
  getPropertyVisualByType,
  SUGGESTED_PROPERTY_PHOTOS,
} from '../../utils/propertyVisuals';
import { resolveBundledAssetUrl } from '../../utils/defaultAssets';
import { Modal } from './Modal';
import { CameraCaptureModal } from './CameraCaptureModal';
import { Upload, Camera, Sparkles, X, Trash2, Check, Link2, Home as HomeIcon, AlertCircle, CheckCircle2 } from 'lucide-react';

interface CreateHomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingHome?: Home | null;
  canDelete?: boolean;
  initialTab?: 'create' | 'join';
  initialInviteCode?: string;
  onHomeCreated: (home: Home) => void;
  onHomeJoined?: (invite: InviteToken) => void;
  onHomeUpdated?: (home: Home) => void;
  onHomeDeleted?: (homeId: string) => void;
}

export const CreateHomeModal: React.FC<CreateHomeModalProps> = ({
  isOpen,
  onClose,
  editingHome = null,
  canDelete = false,
  initialTab = 'create',
  initialInviteCode = '',
  onHomeCreated,
  onHomeJoined,
  onHomeUpdated,
  onHomeDeleted,
}) => {
  const [activeTab, setActiveTab] = useState<'create' | 'join'>(initialTab);
  const [name, setName] = useState('');
  const [type, setType] = useState<Home['type']>('apartment');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [areaSqm, setAreaSqm] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedImage, setSelectedImage] = useState<string>('');
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Join by invite code state
  const [inviteInput, setInviteInput] = useState('');
  const [previewInvite, setPreviewInvite] = useState<InviteToken | null>(null);
  const [inviteLookupBusy, setInviteLookupBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    setInviteError(null);
    setPreviewInvite(null);
    if (editingHome) {
      setActiveTab('create');
      setName(editingHome.name || '');
      setType(editingHome.type || 'apartment');
      setCity(editingHome.city || '');
      setAddress(editingHome.address || '');
      setAreaSqm(editingHome.areaSqm ? String(editingHome.areaSqm) : '');
      setPostalCode(editingHome.postalCode || '');
      setNotes(editingHome.notes || '');
      setSelectedImage(resolveBundledAssetUrl(editingHome.image) || '');
    } else {
      setActiveTab(initialTab);
      setInviteInput(initialInviteCode || '');
      setName('');
      setType('apartment');
      setCity('');
      setAddress('');
      setAreaSqm('');
      setPostalCode('');
      setNotes('');
      setSelectedImage('');
    }
  }, [isOpen, editingHome, initialTab, initialInviteCode]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'join') return;
    const trimmed = inviteInput.trim();
    if (!trimmed) {
      setPreviewInvite(null);
      setInviteError(null);
      return;
    }
    let active = true;
    setInviteLookupBusy(true);
    setInviteError(null);
    const timer = window.setTimeout(() => {
      lookupInviteCode(trimmed)
        .then((inv) => {
          if (!active) return;
          setPreviewInvite(inv);
        })
        .catch(() => {
          if (!active) return;
          setPreviewInvite(null);
        })
        .finally(() => {
          if (active) setInviteLookupBusy(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isOpen, activeTab, inviteInput]);

  const typeVisual = getPropertyVisualByType(type);
  const previewImage = resolveBundledAssetUrl(selectedImage) || typeVisual.imageUrl;

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const session = getAuthSession();
    const resolvedCity = city.trim();

    if (editingHome) {
      const updated: Home = {
        ...editingHome,
        name: name.trim(),
        type,
        city: resolvedCity,
        address: address.trim(),
        areaSqm: Number(areaSqm) || 0,
        postalCode: postalCode.trim() || undefined,
        image: previewImage,
        notes: notes.trim() || undefined,
      };
      updateHome(updated);
      onHomeUpdated?.(updated);
      onClose();
      return;
    }

    const newHome = createHome({
      name: name.trim(),
      type,
      city: resolvedCity,
      address: address.trim(),
      areaSqm: Number(areaSqm) || 0,
      postalCode: postalCode.trim() || undefined,
      ownerId: session?.userId || `owner_${Date.now()}`,
      ownerName: session?.name || 'مالک خانه',
      userRole: 'owner',
      image: previewImage,
      notes: notes.trim() || undefined,
    });

    if (session) {
      const existingMembers = getMembersByHome(newHome.id);
      if (existingMembers.length === 0) {
        addFamilyMember({
          homeId: newHome.id,
          name: session.name,
          relation: 'مالک و مدیر خانه',
          role: 'owner',
          email: session.identifier?.includes('@') ? session.identifier : '',
          phone: '',
          avatar: '👩‍💼',
          joinedDate: getTodayPersian().str,
          isCurrentUser: true,
        });
      }
    }

    onHomeCreated(newHome);
    onClose();
  };

  const handleDelete = () => {
    if (!editingHome) return;
    deleteHome(editingHome.id);
    onHomeDeleted?.(editingHome.id);
    onClose();
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    const trimmed = inviteInput.trim();
    if (!trimmed) {
      setInviteError('لطفاً کد یا لینک دعوت خانه را وارد کنید.');
      return;
    }

    const session = getAuthSession();
    if (!session) {
      setInviteError('لطفاً ابتدا وارد حساب کاربری خود شوید.');
      return;
    }

    setIsJoining(true);
    try {
      const contact = getCurrentUserAccountContact();
      await redeemInviteInFirestore(trimmed).catch(() => false);
      const joinedInvite = await redeemInviteCode(trimmed, {
        name: session.name,
        identifier: contact.email || contact.phone || session.identifier || session.username || '',
      });
      if (!joinedInvite) {
        setInviteError('کد دعوت وارد شده معتبر نیست یا یافت نشد.');
        return;
      }
      onHomeJoined?.(joinedInvite);
      onClose();
    } catch (err: any) {
      setInviteError(err?.message || 'کد دعوت وارد شده معتبر نیست یا یافت نشد.');
    } finally {
      setIsJoining(false);
    }
  };

  const isSvgPreview = previewImage.startsWith('data:image/svg');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        editingHome
          ? `ویرایش مشخصات ملک: ${editingHome.name}`
          : activeTab === 'join'
            ? 'پیوستن به خانه با کد دعوت'
            : 'ثبت خانه یا اقامتگاه جدید'
      }
      description={
        activeTab === 'join'
          ? 'کد دعوت یا لینک ارسالی از طرف مدیر یا مالک خانه دیگر را وارد کنید تا بدون نیاز به ثبت‌نام مجدد به آن پنل اضافه شوید.'
          : 'می‌توانید تصویر ملک را از گالری پیشنهادی انتخاب کنید، عکس جدید بگیرید یا از نمای گرافیکی بر اساس نوع ملک استفاده نمایید.'
      }
      maxWidth="lg"
    >
      {!editingHome && (
        <div className="hy-segmented grid grid-cols-2 w-full text-xs font-bold mb-4">
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`hy-segmented-btn flex items-center justify-center gap-1.5 py-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'create' ? 'hy-segmented-btn-active text-[var(--hy-primary)]' : ''
            }`}
          >
            <HomeIcon className="w-3.5 h-3.5" />
            <span>ثبت ملک جدید</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('join')}
            className={`hy-segmented-btn flex items-center justify-center gap-1.5 py-2 cursor-pointer whitespace-nowrap ${
              activeTab === 'join' ? 'hy-segmented-btn-active text-[var(--hy-primary)]' : ''
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>پیوستن با کد دعوت</span>
          </button>
        </div>
      )}

      {!editingHome && activeTab === 'join' ? (
        <form onSubmit={(e) => void handleJoinSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
              کد یا لینک دعوت خانه <span className="text-[var(--hy-danger)]">*</span>
            </label>
            <div className="relative">
              <Link2 className="w-4 h-4 text-[var(--hy-text-muted)] absolute top-3 right-3" />
              <input
                type="text"
                required
                dir="ltr"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="aK9#mP2@xQ7!vL4$ یا لینک ?invite=..."
                className="hy-input w-full pr-9 pl-3.5 py-2.5 text-sm font-mono rounded-xl text-left"
              />
            </div>
            <p className="text-[11px] text-[var(--hy-text-muted)] mt-1.5">
              پس از تأیید، دسترسی شما به خانه جدید با همان حساب کاربری فعلی فعال می‌شود و می‌توانید بین خانه‌ها جابه‌جا شوید.
            </p>
          </div>

          {inviteLookupBusy && (
            <div className="text-xs text-[var(--hy-text-muted)] px-3 py-2 rounded-xl bg-[var(--hy-surface-muted)]">
              در حال بررسی کد دعوت...
            </div>
          )}

          {previewInvite && (
            <div className="p-3.5 rounded-xl hy-alert-success text-xs space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>دعوت‌نامه معتبر برای پنل «{previewInvite.homeName}»</span>
              </div>
              <div className="text-[11px] opacity-90">
                دعوت‌کننده: {previewInvite.createdByName} · نسبت: {previewInvite.relation} · نقش:{' '}
                {previewInvite.role === 'admin'
                  ? 'مدیر خانواده'
                  : previewInvite.role === 'guest'
                    ? 'مهمان (فقط خواندنی)'
                    : 'عضو خانواده'}
              </div>
            </div>
          )}

          {inviteError && (
            <div className="p-3 rounded-xl hy-alert-danger text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{inviteError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--hy-border)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] rounded-xl transition-colors cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={isJoining}
              className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {isJoining ? 'در حال اتصال به پنل...' : 'تأیید و پیوستن به پنل خانه'}
            </button>
          </div>
        </form>
      ) : (
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Hidden input for photo upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageSelect}
          className="hidden"
        />

        {/* Property Photo Preview + Upload/Camera + Suggested Presets Gallery */}
        <div className={`p-3.5 rounded-xl border ${typeVisual.accentBg} space-y-3`}>
          <div className="flex items-center justify-between text-xs">
            <span className={`font-bold flex items-center gap-1.5 ${typeVisual.accentText}`}>
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {selectedImage
                  ? 'تصویر انتخاب‌شده ملک'
                  : `شکل خودکار بر اساس نوع ملک: ${typeVisual.labelFa}`}
              </span>
            </span>
            {selectedImage && (
              <button
                type="button"
                onClick={() => setSelectedImage('')}
                className="flex items-center gap-1 text-[11px] text-[var(--hy-danger-text)] hover:underline cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>استفاده از شکل خودکار نوع ملک</span>
              </button>
            )}
          </div>

          <div className="relative h-36 rounded-xl overflow-hidden border border-[var(--hy-border)] bg-[var(--hy-surface-elevated)] flex items-center justify-center">
            <img
              src={previewImage}
              alt={typeVisual.labelFa}
              className={`w-full h-full ${isSvgPreview ? 'object-contain p-1' : 'object-cover'}`}
            />
          </div>

          {/* Preset Property Photo Suggestions */}
          <div>
            <div className="text-[11px] font-semibold text-[var(--hy-text)] mb-1.5">
              انتخاب سریع از تصاویر پیشنهادی ملک:
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {SUGGESTED_PROPERTY_PHOTOS.map((preset) => {
                const isActive = previewImage === preset.imageUrl;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedImage(preset.imageUrl)}
                    title={preset.labelFa}
                    className={`group relative rounded-lg overflow-hidden border-2 transition-all cursor-pointer bg-[var(--hy-surface)] ${
                      isActive
                        ? 'border-[var(--hy-primary)] ring-2 ring-[var(--hy-primary-soft-border)]'
                        : 'border-[var(--hy-border)] hover:border-[var(--hy-primary)]'
                    }`}
                  >
                    <img
                      src={preset.imageUrl}
                      alt={preset.labelFa}
                      className="w-full h-12 object-cover"
                    />
                    <div className="px-1 py-0.5 text-[9px] font-medium text-[var(--hy-text)] truncate text-center bg-[var(--hy-surface)]">
                      {preset.labelFa}
                    </div>
                    {isActive && (
                      <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-[var(--hy-primary)] text-[var(--hy-primary-contrast)] flex items-center justify-center">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--hy-surface)] border border-[var(--hy-border)] hover:border-[var(--hy-border-strong)] text-xs font-semibold text-[var(--hy-text)] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>آپلود عکس ملک</span>
            </button>
            <button
              type="button"
              onClick={() => setIsCameraOpen(true)}
              className="hy-btn-primary flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>گرفتن عکس با دوربین</span>
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
            نام یا عنوان ملک <span className="text-[var(--hy-danger)]">*</span>
          </label>
          <input
            type="text"
            required
            placeholder={focusedField === 'name' ? '' : 'مثال: آپارتمان سعادت‌آباد، ویلای لواسان...'}
            value={name}
            onFocus={() => setFocusedField('name')}
            onBlur={() => setFocusedField(null)}
            onChange={(e) => setName(e.target.value)}
            className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
              نوع ملک (تغییر خودکار شکل)
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as Home['type'])}
              className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
            >
              <option value="apartment">آپارتمان مسکونی</option>
              <option value="villa">ویلا یا خانه حیاط‌دار</option>
              <option value="townhouse">تاون‌هاوس / مجتمع</option>
              <option value="other">دفتر کار یا سایر</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
              متراژ تقریبی (مترمربع)
            </label>
            <input
              type="number"
              min="10"
              max="5000"
              placeholder={focusedField === 'area' ? '' : 'مثال: ۱۴۰'}
              value={areaSqm}
              onFocus={() => setFocusedField('area')}
              onBlur={() => setFocusedField(null)}
              onChange={(e) => setAreaSqm(e.target.value)}
              className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
              شهر
            </label>
            <input
              type="text"
              value={city}
              onFocus={() => setFocusedField('city')}
              onBlur={() => setFocusedField(null)}
              onChange={(e) => setCity(e.target.value)}
              placeholder={focusedField === 'city' ? '' : 'مثال: تهران، شیراز، اصفهان...'}
              className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
              کد پستی (اختیاری)
            </label>
            <input
              type="text"
              value={postalCode}
              onFocus={() => setFocusedField('postal')}
              onBlur={() => setFocusedField(null)}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder={focusedField === 'postal' ? '' : 'مثال: ۱۹۵۷۸-۳۳۱۱۱'}
              className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
            نشانی پستی دقیق
          </label>
          <input
            type="text"
            value={address}
            onFocus={() => setFocusedField('address')}
            onBlur={() => setFocusedField(null)}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={focusedField === 'address' ? '' : 'خیابان، کوچه، پلاک، طبقه و واحد...'}
            className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
            یادداشت‌ها و ویژگی‌های کلیدی
          </label>
          <textarea
            rows={2}
            value={notes}
            onFocus={() => setFocusedField('notes')}
            onBlur={() => setFocusedField(null)}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={focusedField === 'notes' ? '' : 'مثلاً: دارای پارکینگ همکف، انباری شماره ۳، سیستم گرمایش پکیج...'}
            className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--hy-border)]">
          <div>
            {editingHome && canDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="hy-btn-danger px-3 py-1.5 font-semibold rounded-lg cursor-pointer"
                  >
                    تایید حذف ملک
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-1.5 bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] rounded-lg cursor-pointer"
                  >
                    لغو
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--hy-danger-text)] hover:bg-[var(--hy-danger-soft)] rounded-lg cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف اقامتگاه</span>
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] rounded-xl transition-colors cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="hy-btn-primary px-5 py-2 text-xs font-medium rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              {editingHome ? 'ذخیره تغییرات ملک' : 'ذخیره و ورود به ملک جدید'}
            </button>
          </div>
        </div>
      </form>
      )}

      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        title="گرفتن عکس از ملک با دوربین"
        description="نمای ساختمان یا فضای داخلی را در کادر قرار دهید و عکس بگیرید"
        defaultFacingMode="environment"
        onFallbackUpload={() => fileInputRef.current?.click()}
        onCapture={(dataUrl) => setSelectedImage(dataUrl)}
      />
    </Modal>
  );
};
