import React, { useState, useEffect, useRef } from 'react';
import {
  FamilyMember,
  TaskItem,
  UserRole,
  InviteToken,
  AppLanguage,
} from '../../types';
import { toPersianDigits } from '../../utils/formatters';
import {
  Plus,
  Phone,
  Mail,
  Trash2,
  Copy,
  Camera,
  Edit2,
  Link2,
  KeyRound,
  Eye,
  EyeOff,
  UserCheck,
  Users,
  Shield,
  AlertCircle,
  Upload,
} from 'lucide-react';
import {
  defaultUserAvatarImg,
  isImageAvatarValue,
  resolveBundledAssetUrl,
} from '../../utils/defaultAssets';
import { Modal } from '../common/Modal';
import { CameraCaptureModal } from '../common/CameraCaptureModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { getTodayPersian } from '../../utils/persianDate';
import {
  getHomeInvites,
  createHomeInvite,
  updateHomeInvite,
  deleteHomeInvite,
  getAuthSession,
  registerMemberAccountByAdmin,
  resetPasswordByAdmin,
  findUserForMember,
  getAppLanguage,
  containsNonEnglishCharacters,
  isValidEmailAddress,
} from '../../services/storageService';
import { buildMessengerLinks, copyMessengerText } from '../../utils/messengers';

interface FamilyModuleProps {
  homeId: string;
  members: FamilyMember[];
  tasks?: TaskItem[];
  currentUserRole?: UserRole;
  homeName?: string;
  openInviteModalSignal?: number;
  onAddMember: (member: Omit<FamilyMember, 'id'>) => void;
  onUpdateMember: (member: FamilyMember) => void;
  onDeleteMember: (memberId: string) => void;
}

const ROLE_LABELS: Record<UserRole, { label: string; desc: string; badgeClass: string }> = {
  owner: {
    label: 'مالک اصلی',
    desc: 'دسترسی نامحدود، مدیریت اعضا و حذف خانه',
    badgeClass: 'hy-badge-primary',
  },
  admin: {
    label: 'مدیر خانواده',
    desc: 'ثبت و ویرایش اموال، هزینه‌ها و وظایف',
    badgeClass: 'hy-badge-info',
  },
  member: {
    label: 'عضو خانواده',
    desc: 'مشاهده اطلاعات، انجام وظایف و ثبت خریدها',
    badgeClass: 'hy-badge-neutral',
  },
  guest: {
    label: 'مهمان / ناظر',
    desc: 'دسترسی فقط خواندنی به موارد عمومی',
    badgeClass: 'hy-badge-neutral opacity-80',
  },
};

const RELATION_GROUPS: Array<{ group: string; options: string[] }> = [
  {
    group: 'خانواده درجه یک',
    options: ['همسر', 'فرزند', 'پدر', 'مادر', 'خواهر', 'برادر'],
  },
  {
    group: 'بستگان و فامیل',
    options: ['پدربزرگ', 'مادربزرگ', 'عروس / داماد', 'نوه'],
  },
  {
    group: 'ساکنان و همکاران خانه',
    options: ['هم‌خانه', 'مهمان', 'پرستار / همکار خانه', 'مستاجر'],
  },
];

const ALL_PRESET_RELATIONS = RELATION_GROUPS.flatMap((g) => g.options);

const STICKER_AVATARS = [
  '👩‍💼',
  '👨‍💻',
  '👧',
  '👦',
  '👵',
  '👴',
  '👩‍🍳',
  '👨‍🔧',
  '🏡',
  '🌸',
  '🐱',
  '🪴',
  '🎨',
  '📚',
  '☕',
];

interface RelationSelectorProps {
  value: string;
  onChange: (nextVal: string) => void;
  label?: string;
}

const RelationSelector: React.FC<RelationSelectorProps> = ({
  value,
  onChange,
  label = 'نسبت در خانواده',
}) => {
  const isPreset = ALL_PRESET_RELATIONS.includes(value);
  const [customMode, setCustomMode] = useState<boolean>(!isPreset && value !== '');

  useEffect(() => {
    if (ALL_PRESET_RELATIONS.includes(value)) {
      setCustomMode(false);
    }
  }, [value]);

  const selectValue = customMode ? '__custom__' : isPreset ? value : '__custom__';

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-[var(--hy-text)]">{label}</label>
      <select
        value={selectValue}
        onChange={(e) => {
          if (e.target.value === '__custom__') {
            setCustomMode(true);
            if (isPreset) onChange('');
          } else {
            setCustomMode(false);
            onChange(e.target.value);
          }
        }}
        className="hy-input w-full px-3 py-2 text-xs rounded-xl cursor-pointer"
      >
        {RELATION_GROUPS.map((grp) => (
          <optgroup key={grp.group} label={grp.group}>
            {grp.options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </optgroup>
        ))}
        <optgroup label="سایر">
          <option value="__custom__">سایر (عنوان دلخواه)</option>
        </optgroup>
      </select>

      {(customMode || !isPreset) && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="عنوان نسبت را بنویسید"
          className="hy-input w-full px-3 py-1.5 text-xs rounded-xl"
        />
      )}
    </div>
  );
};

export const FamilyModule: React.FC<FamilyModuleProps> = ({
  homeId,
  members,
  tasks = [],
  currentUserRole = 'owner',
  homeName = 'خانه‌یار',
  openInviteModalSignal = 0,
  onAddMember,
  onUpdateMember,
  onDeleteMember,
}) => {
  // Modals
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteModalTab, setInviteModalTab] = useState<'link' | 'direct_account' | 'roster'>('link');
  const [editingMember, setEditingMember] = useState<FamilyMember | null>(null);

  // Invite link & code state
  const [invites, setInvites] = useState<InviteToken[]>(() => getHomeInvites(homeId));
  const [inviteLinkForm, setInviteLinkForm] = useState<{
    invitedName: string;
    relation: string;
    role: UserRole;
  }>({
    invitedName: '',
    relation: 'همسر',
    role: 'member',
  });
  const [latestInvite, setLatestInvite] = useState<InviteToken | null>(null);
  const [inviteCopied, setInviteCopied] = useState<'code' | 'link' | null>(null);
  const [messengerCopiedMsg, setMessengerCopiedMsg] = useState<string | null>(null);
  const [editingInvite, setEditingInvite] = useState<InviteToken | null>(null);
  const [editInviteForm, setEditInviteForm] = useState<{
    invitedName: string;
    relation: string;
    role: UserRole;
  }>({
    invitedName: '',
    relation: 'همسر',
    role: 'member',
  });
  const [inviteToDelete, setInviteToDelete] = useState<InviteToken | null>(null);

  const [memberToDelete, setMemberToDelete] = useState<FamilyMember | null>(null);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // Add / Edit Member Form State
  const [memberForm, setMemberForm] = useState<Partial<FamilyMember>>({
    name: '',
    relation: 'همسر',
    role: 'member',
    email: '',
    phone: '',
    avatar: '👩‍💼',
  });

  const [memberFormError, setMemberFormError] = useState('');
  const [inviteActionError, setInviteActionError] = useState('');
  const [isAvatarCameraOpen, setIsAvatarCameraOpen] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);

  // Direct Account Registration Form State
  const [directRegForm, setDirectRegForm] = useState<{
    name: string;
    username: string;
    email: string;
    phone: string;
    password: string;
    relation: string;
    role: UserRole;
    language: AppLanguage;
    avatar: string;
  }>({
    name: '',
    username: '',
    email: '',
    phone: '',
    password: '',
    relation: 'همسر',
    role: 'member',
    language: getAppLanguage(),
    avatar: '👩‍💼',
  });
  const [showDirectPassword, setShowDirectPassword] = useState(false);
  const [directRegLoading, setDirectRegLoading] = useState(false);
  const [directRegError, setDirectRegError] = useState('');
  const [directRegSuccess, setDirectRegSuccess] = useState<{
    name: string;
    username: string;
    password: string;
  } | null>(null);

  // Admin Reset Member Password Modal State
  const [memberForPasswordReset, setMemberForPasswordReset] = useState<FamilyMember | null>(null);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetSuccessMsg, setResetSuccessMsg] = useState('');

  useEffect(() => {
    setInvites(getHomeInvites(homeId));
  }, [homeId]);

  useEffect(() => {
    if (openInviteModalSignal > 0) {
      setEditingMember(null);
      setInviteModalTab('link');
      setDirectRegError('');
      setDirectRegSuccess(null);
      setIsInviteModalOpen(true);
    }
  }, [openInviteModalSignal]);

  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';
  const session = getAuthSession();
  const senderDisplayName =
    session?.name || members.find((m) => m.isCurrentUser)?.name || 'عضو خانواده';

  useEffect(() => {
    if (session?.token) {
      setDirectRegError('');
      setInviteActionError('');
    }
  }, [session?.token]);

  const adminCount = members.filter((m) => m.role === 'owner' || m.role === 'admin').length;
  const activeAccountsCount = members.filter((m) => Boolean(findUserForMember(m))).length;

  const handleOpenAddMember = (defaultTab: 'link' | 'direct_account' | 'roster' = 'link') => {
    setEditingMember(null);
    setInviteModalTab(defaultTab);
    setDirectRegError('');
    setMemberFormError('');
    setInviteActionError('');
    setDirectRegSuccess(null);
    setShowDirectPassword(false);
    setDirectRegForm({
      name: '',
      username: '',
      email: '',
      phone: '',
      password: '',
      relation: 'همسر',
      role: 'member',
      language: getAppLanguage(),
      avatar: '👩‍💼',
    });
    setMemberForm({
      name: '',
      relation: 'همسر',
      role: 'member',
      email: '',
      phone: '',
      avatar: '👩‍💼',
    });
    setIsInviteModalOpen(true);
  };

  const handleOpenEditMember = (member: FamilyMember, overrideRole?: UserRole, initialError?: string) => {
    setEditingMember(member);
    setInviteModalTab('roster');
    setMemberFormError(initialError || '');
    setMemberForm({
      name: member.name,
      relation: member.relation,
      role: overrideRole || member.role,
      email: member.email,
      phone: member.phone,
      avatar: member.avatar || '👩‍💼',
    });
    setIsInviteModalOpen(true);
  };

  const directUsernameHasInvalidChars =
    directRegForm.username.length > 0 &&
    (containsNonEnglishCharacters(directRegForm.username) || /\s/.test(directRegForm.username));

  const directUsernameSameAsName =
    directRegForm.username.trim().length > 0 &&
    directRegForm.username.trim().toLowerCase() === directRegForm.name.trim().toLowerCase();

  const handleDirectAccountRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDirectRegError('');
    setDirectRegSuccess(null);

    if (directUsernameHasInvalidChars) {
      setDirectRegError('نام کاربری ورود باید فقط شامل حروف و اعداد انگلیسی (بدون فاصله) باشد.');
      return;
    }
    if (directUsernameSameAsName) {
      setDirectRegError('نام کاربری ورود نباید با نام و نام خانوادگی نمایشی یکسان باشد.');
      return;
    }

    const emailClean = directRegForm.email.trim().toLowerCase();
    const phoneClean = directRegForm.phone.trim();
    const isAdminRole = directRegForm.role === 'admin' || directRegForm.role === 'owner';

    if (isAdminRole && (!emailClean || !isValidEmailAddress(emailClean))) {
      setDirectRegError(
        'برای ایجاد حساب کاربری با نقش «مدیر خانواده»، وارد کردن یک آدرس ایمیل معتبر الزامی است.'
      );
      return;
    }
    if (emailClean && !isValidEmailAddress(emailClean)) {
      setDirectRegError('فرمت آدرس ایمیل وارد شده معتبر نیست.');
      return;
    }

    setDirectRegLoading(true);
    try {
      await registerMemberAccountByAdmin({
        homeId,
        homeName,
        name: directRegForm.name,
        username: directRegForm.username,
        phone: phoneClean || undefined,
        email: emailClean || undefined,
        password: directRegForm.password,
        relation: directRegForm.relation || 'عضو خانواده',
        role: directRegForm.role,
        language: directRegForm.language,
        avatar: directRegForm.avatar,
        createdByName: senderDisplayName,
      });
      setDirectRegSuccess({
        name: directRegForm.name.trim(),
        username: directRegForm.username.trim().toLowerCase(),
        password: directRegForm.password.trim(),
      });
      setDirectRegForm({
        name: '',
        username: '',
        email: '',
        phone: '',
        password: '',
        relation: 'همسر',
        role: 'member',
        language: getAppLanguage(),
        avatar: '👨‍💻',
      });
      setIsInviteModalOpen(false);
    } catch (err: unknown) {
      setDirectRegError(
        err instanceof Error ? err.message : 'خطا در ایجاد حساب کاربری برای عضو جدید.'
      );
    } finally {
      setDirectRegLoading(false);
    }
  };

  const handleOpenPasswordReset = (member: FamilyMember) => {
    const linked = findUserForMember(member);
    setMemberForPasswordReset(member);
    setResetIdentifier(linked?.username || linked?.identifier || '');
    setResetNewPassword('');
    setShowResetPassword(false);
    setResetError('');
    setResetSuccessMsg('');
  };

  const resetUsernameHasInvalidChars =
    resetIdentifier.length > 0 &&
    (containsNonEnglishCharacters(resetIdentifier) || /\s/.test(resetIdentifier));

  const handleAdminResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberForPasswordReset) return;
    setResetError('');
    setResetSuccessMsg('');

    if (resetUsernameHasInvalidChars) {
      setResetError('نام کاربری باید فقط با حروف و اعداد انگلیسی وارد شود.');
      return;
    }

    setResetLoading(true);
    try {
      const updatedUser = await resetPasswordByAdmin({
        homeId,
        memberName: memberForPasswordReset.name,
        identifier: resetIdentifier,
        newPassword: resetNewPassword,
        adminName: senderDisplayName,
      });
      setResetSuccessMsg(
        `رمز عبور جدید برای «${memberForPasswordReset.name}» با نام کاربری @${updatedUser.username} ذخیره شد.`
      );
      setResetNewPassword('');
    } catch (err: unknown) {
      setResetError(err instanceof Error ? err.message : 'خطا در بازنشانی رمز عبور عضو.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleGenerateInviteLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteActionError('');
    try {
      const created = await createHomeInvite({
        homeId,
        homeName,
        role: inviteLinkForm.role,
        relation: inviteLinkForm.relation.trim() || 'عضو خانواده',
        invitedName: inviteLinkForm.invitedName.trim() || undefined,
        createdByName: senderDisplayName,
      });
      setLatestInvite(created);
      setInvites(getHomeInvites(homeId));
      setInviteLinkForm({ invitedName: '', relation: 'همسر', role: 'member' });
    } catch (err: unknown) {
      setInviteActionError(
        err instanceof Error ? err.message : 'خطا در ایجاد کد دعوت. لطفاً دوباره تلاش کنید.'
      );
    }
  };

  const handleOpenEditInvite = (inv: InviteToken) => {
    setInviteActionError('');
    setEditingInvite(inv);
    setEditInviteForm({
      invitedName: inv.invitedName || '',
      relation: inv.relation || 'عضو خانواده',
      role: inv.role,
    });
  };

  const handleSaveEditInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvite) return;
    try {
      await updateHomeInvite(editingInvite.code, {
        invitedName: editInviteForm.invitedName.trim() || undefined,
        relation: editInviteForm.relation.trim() || 'عضو خانواده',
        role: editInviteForm.role,
      });
      setInvites(getHomeInvites(homeId));
      setEditingInvite(null);
    } catch (err: unknown) {
      setInviteActionError(
        err instanceof Error ? err.message : 'خطا در ویرایش کد دعوت.'
      );
    }
  };

  const handleConfirmDeleteInvite = async () => {
    if (!inviteToDelete) return;
    await deleteHomeInvite(inviteToDelete.code);
    setInvites(getHomeInvites(homeId));
    if (latestInvite?.code === inviteToDelete.code) {
      setLatestInvite(null);
    }
    setInviteToDelete(null);
  };

  const getInviteUrl = (code: string) => {
    const encoded = encodeURIComponent(code);
    if (typeof window === 'undefined') return `/?invite=${encoded}`;
    return `${window.location.origin}/?invite=${encoded}`;
  };

  const buildInviteShareMessage = (invite: InviteToken) => {
    const recipientLine = invite.invitedName ? `\nبرای: ${invite.invitedName}` : '';
    return `دعوت‌نامه خانه‌یار از طرف: ${invite.createdByName}${recipientLine}\nلینک عضویت: ${getInviteUrl(invite.code)}\nکد دعوت: ${invite.code}`;
  };

  const handleCopyInvite = (type: 'code' | 'link', invite: InviteToken) => {
    const text = type === 'code' ? invite.code : buildInviteShareMessage(invite);
    navigator.clipboard.writeText(text);
    setInviteCopied(type);
    setTimeout(() => setInviteCopied(null), 2200);
  };

  const handleInviteOrUpdateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMemberFormError('');
    if (!memberForm.name?.trim()) return;

    const targetRole = (memberForm.role as UserRole) || editingMember?.role || 'member';
    const cleanEmail = (memberForm.email || '').trim().toLowerCase();
    const isAdminRole = targetRole === 'admin' || targetRole === 'owner';

    if (isAdminRole && (!cleanEmail || !isValidEmailAddress(cleanEmail))) {
      setMemberFormError(
        'برای نقش «مدیر خانواده» یا «مالک اصلی»، وارد کردن یک آدرس ایمیل معتبر الزامی است.'
      );
      return;
    }
    if (cleanEmail && !isValidEmailAddress(cleanEmail)) {
      setMemberFormError('فرمت آدرس ایمیل وارد شده معتبر نیست.');
      return;
    }

    if (editingMember) {
      onUpdateMember({
        ...editingMember,
        name: memberForm.name.trim(),
        relation: memberForm.relation?.trim() || editingMember.relation,
        role: targetRole,
        email: cleanEmail,
        phone: (memberForm.phone || '').trim(),
        avatar: memberForm.avatar || editingMember.avatar,
      });
    } else {
      onAddMember({
        homeId,
        name: memberForm.name.trim(),
        relation: memberForm.relation?.trim() || 'عضو خانواده',
        role: targetRole,
        email: cleanEmail,
        phone: (memberForm.phone || '').trim(),
        avatar: memberForm.avatar || '👩‍💼',
        joinedDate: getTodayPersian().str,
      });
    }

    setIsInviteModalOpen(false);
    setEditingMember(null);
    setMemberFormError('');
    setMemberForm({
      name: '',
      relation: 'همسر',
      role: 'member',
      email: '',
      phone: '',
      avatar: '👩‍💼',
    });
  };

  const handleAvatarFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setMemberForm({ ...memberForm, avatar: reader.result });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Structured Header Card */}
      <div className="hy-card p-5 sm:p-6 rounded-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[var(--hy-primary)]">
              مدیریت اعضای خانه و سطوح دسترسی
            </span>
            <h2 className="text-lg font-bold text-[var(--hy-text)]">
              ایجاد، دعوت و ویرایش مشخصات اعضای خانواده
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdminOrOwner ? (
              <button
                type="button"
                onClick={() => handleOpenAddMember('roster')}
                className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>افزودن عضو جدید</span>
              </button>
            ) : (
              <span className="text-[11px] font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] px-3 py-1.5 rounded-xl">
                فقط مدیر یا مالک خانه مجاز به افزودن و مدیریت اعضا است
              </span>
            )}
          </div>
        </div>

        {/* Compact Horizontal 4-Metric Members KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[var(--hy-border)]">
          <div className="px-3 py-2 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] text-[var(--hy-text-muted)] truncate">کل اعضای ثبت‌شده</div>
              <div className="text-sm font-bold text-[var(--hy-text)] tabular-nums">
                {toPersianDigits(members.length)}{' '}
                <span className="text-[10px] font-normal text-[var(--hy-text-subtle)]">نفر</span>
              </div>
            </div>
            <div className="w-7 h-7 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] flex items-center justify-center text-[var(--hy-primary)] shrink-0">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>

          <div className="px-3 py-2 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] text-[var(--hy-text-muted)] truncate">مدیران و مالک</div>
              <div className="text-sm font-bold text-[var(--hy-primary)] tabular-nums">
                {toPersianDigits(adminCount)}{' '}
                <span className="text-[10px] font-normal text-[var(--hy-text-subtle)]">نفر</span>
              </div>
            </div>
            <div className="w-7 h-7 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] flex items-center justify-center text-[var(--hy-primary)] shrink-0">
              <Shield className="w-3.5 h-3.5" />
            </div>
          </div>

          <div className="px-3 py-2 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] text-[var(--hy-text-muted)] truncate">حساب‌های ورود فعال</div>
              <div className="text-sm font-bold text-[var(--hy-success-text)] tabular-nums">
                {toPersianDigits(activeAccountsCount)}{' '}
                <span className="text-[10px] font-normal text-[var(--hy-text-subtle)]">حساب</span>
              </div>
            </div>
            <div className="w-7 h-7 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] flex items-center justify-center text-[var(--hy-success)] shrink-0">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
          </div>

          <div className="px-3 py-2 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] text-[var(--hy-text-muted)] truncate">کدهای دعوت فعال</div>
              <div className="text-sm font-bold text-[var(--hy-text)] tabular-nums">
                {toPersianDigits(invites.length)}{' '}
                <span className="text-[10px] font-normal text-[var(--hy-text-subtle)]">دعوت‌نامه</span>
              </div>
            </div>
            <div className="w-7 h-7 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] flex items-center justify-center text-[var(--hy-text-muted)] shrink-0">
              <Link2 className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>
      </div>

      {directRegSuccess && (
        <div className="hy-alert-success p-3.5 rounded-2xl text-xs flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-bold">
              حساب کاربری «{directRegSuccess.name}» با موفقیت ساخته و به خانه اضافه شد ✓
            </div>
            <div className="text-[11px]">
              نام کاربری:{' '}
              <span className="font-mono font-bold" dir="ltr">
                @{directRegSuccess.username}
              </span>{' '}
              · رمز اولیه:{' '}
              <span className="font-mono font-bold" dir="ltr">
                {directRegSuccess.password}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDirectRegSuccess(null)}
            className="hy-btn-success px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            بستن
          </button>
        </div>
      )}

      {/* Active Invites Summary Strip for Admins/Owner (Edit & Delete Enabled) */}
      {isAdminOrOwner && invites.length > 0 && (
        <div className="hy-card p-4 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--hy-text)]">
              <Link2 className="w-4 h-4 text-[var(--hy-primary)]" />
              <span>کدهای دعوت فعال ({toPersianDigits(invites.length)})</span>
            </div>
            <button
              type="button"
              onClick={() => handleOpenAddMember('link')}
              className="text-[11px] font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer"
            >
              + صدور کد دعوت جدید
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {invites.map((inv) => (
              <div
                key={inv.code}
                className="hy-hover-item p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-[var(--hy-primary)] bg-[var(--hy-surface)] px-2 py-0.5 rounded border border-[var(--hy-border)] text-[11px]" dir="ltr">
                      {inv.code}
                    </span>
                    <span className="font-bold text-[var(--hy-text)] text-[11px]">
                      برای: {inv.invitedName || inv.relation || 'تعیین‌نشده'}
                    </span>
                  </div>
                  <div className="text-[10px] text-[var(--hy-text-muted)]">
                    نقش: {ROLE_LABELS[inv.role]?.label || inv.role} · نسبت: {inv.relation} · ارسال‌کننده: {inv.createdByName}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopyInvite('code', inv)}
                    className="px-2 py-1 text-[10px] font-semibold text-[var(--hy-text)] bg-[var(--hy-surface)] border border-[var(--hy-border)] hover:bg-[var(--hy-primary-soft)] rounded-lg cursor-pointer"
                  >
                    کپی کد
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyInvite('link', inv)}
                    className="hy-btn-soft px-2 py-1 text-[10px] font-semibold border border-[var(--hy-primary-soft-border)] rounded-lg cursor-pointer"
                  >
                    کپی لینک
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEditInvite(inv)}
                    className="p-1.5 text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] hover:bg-[var(--hy-surface)] rounded-lg cursor-pointer transition-colors"
                    title="ویرایش دعوت‌نامه"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInviteToDelete(inv)}
                    className="p-1.5 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded-lg cursor-pointer transition-colors"
                    title="حذف کد دعوت"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Family Members Roster — Single-Elevation Hairline Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {members.map((member) => {
          const memberTasksCount = tasks.filter(
            (t) =>
              (t.assignedToMemberId === member.id || t.assignedToMemberId === 'all') &&
              !t.isCompleted
          ).length;
          const linkedUser = findUserForMember(member);
          const linkedUsername = member.username || linkedUser?.username || linkedUser?.identifier;

          const isCurrentUserMember =
            Boolean(
              session?.userId && (member.userId === session.userId || member.uid === session.userId)
            ) ||
            Boolean(
              session?.username &&
                member.username &&
                member.username.trim().toLowerCase() === session.username.trim().toLowerCase()
            ) ||
            Boolean(
              session?.name &&
                member.name.trim().toLowerCase() === session.name.trim().toLowerCase()
            ) ||
            Boolean(
              member.isCurrentUser &&
                !members.some(
                  (m) =>
                    session?.name &&
                    m.name.trim().toLowerCase() === session.name.trim().toLowerCase()
                )
            );

          const resolvedMemberAvatar = resolveBundledAssetUrl(member.avatar) || defaultUserAvatarImg;
          const isEmojiAvatar = Boolean(member.avatar) && !isImageAvatarValue(resolvedMemberAvatar);

          return (
            <div
              key={member.id}
              className="hy-card p-5 rounded-2xl flex flex-col justify-between gap-4"
            >
              {/* Member Top Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  {isEmojiAvatar ? (
                    <div className="hy-badge-primary w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0">
                      {member.avatar}
                    </div>
                  ) : (
                    <img
                      src={resolvedMemberAvatar}
                      alt={member.name}
                      className="w-12 h-12 rounded-2xl object-cover border border-[var(--hy-border)] shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-[var(--hy-text)] text-sm truncate">
                        {member.name}
                      </h3>
                      {isCurrentUserMember && (
                        <span className="hy-badge-primary text-[10px] px-1.5 py-0.5 rounded font-semibold">
                          شما
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--hy-text-muted)] mt-1 flex items-center gap-2">
                      <span className="font-medium text-[var(--hy-text)]">{member.relation}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">عضویت {toPersianDigits(member.joinedDate)}</span>
                    </div>
                  </div>
                </div>

                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg shrink-0 whitespace-nowrap ${
                    ROLE_LABELS[member.role]?.badgeClass || 'hy-badge-neutral'
                  }`}
                >
                  {ROLE_LABELS[member.role]?.label || member.role}
                </span>
              </div>

              {/* Two-Column Metric & Contact Row */}
              <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 pt-3 border-t border-[var(--hy-border)] text-xs">
                <div className="flex items-center gap-1.5 text-[var(--hy-text-muted)] min-w-0">
                  <Phone className="w-3.5 h-3.5 text-[var(--hy-text-subtle)] shrink-0" />
                  <span className="tabular-nums truncate" dir="ltr">
                    {member.phone || 'شماره ثبت نشده'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[var(--hy-text-muted)] min-w-0 justify-end">
                  <Mail className="w-3.5 h-3.5 text-[var(--hy-text-subtle)] shrink-0" />
                  <span className="font-mono text-[11px] truncate" dir="ltr">
                    {member.email || '—'}
                  </span>
                </div>

                <div className="text-[11px] text-[var(--hy-text-muted)]">
                  وظایف محول‌شده:{' '}
                  <strong className="text-[var(--hy-primary)] tabular-nums">
                    {toPersianDigits(memberTasksCount)} مورد
                  </strong>
                </div>

                <div className="text-[11px] flex items-center justify-end gap-1">
                  {linkedUsername ? (
                    <span className="font-semibold text-[var(--hy-success-text)] flex items-center gap-1" dir="ltr">
                      <UserCheck className="w-3.5 h-3.5" />
                      <span className="font-mono">@{linkedUsername}</span>
                    </span>
                  ) : (
                    <span className="text-[var(--hy-text-subtle)]">بدون حساب ورود</span>
                  )}
                </div>
              </div>

              {(member.role === 'owner' || member.role === 'admin') &&
                !isValidEmailAddress(member.email || '') && (
                  <div className="hy-alert-warning px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <AlertCircle className="w-3.5 h-3.5 text-[var(--hy-warning)] shrink-0" />
                      <span className="truncate">برای دسترسی مدیر/مالک ثبت ایمیل معتبر الزامی است.</span>
                    </span>
                    {(isAdminOrOwner || isCurrentUserMember) && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditMember(member)}
                        className="font-bold underline shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        ثبت ایمیل
                      </button>
                    )}
                  </div>
                )}

              {/* Footer Controls */}
              <div className="pt-3 border-t border-[var(--hy-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-[var(--hy-text-subtle)]">نقش:</span>
                  <select
                    value={member.role}
                    disabled={!isAdminOrOwner}
                    onChange={(e) => {
                      const nextRole = e.target.value as UserRole;
                      if (
                        (nextRole === 'admin' || nextRole === 'owner') &&
                        !isValidEmailAddress(member.email || '')
                      ) {
                        handleOpenEditMember(
                          member,
                          nextRole,
                          'برای ارتقای دسترسی این عضو به «مدیر» یا «مالک»، ابتدا یک آدرس ایمیل معتبر برای او ثبت کنید.'
                        );
                        return;
                      }
                      onUpdateMember({ ...member, role: nextRole });
                    }}
                    className="hy-input px-2 py-1 text-[11px] rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <option value="owner">مالک اصلی</option>
                    <option value="admin">مدیر خانواده</option>
                    <option value="member">عضو عادی</option>
                    <option value="guest">مهمان</option>
                  </select>
                </div>

                <div className="flex items-center gap-1">
                  {isAdminOrOwner && !isCurrentUserMember && (
                    <button
                      type="button"
                      onClick={() => handleOpenPasswordReset(member)}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[var(--hy-primary)] hover:bg-[var(--hy-primary-soft)] rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                      title="تنظیم یا بازنشانی رمز عبور"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>رمز عبور</span>
                    </button>
                  )}

                  {(isAdminOrOwner || isCurrentUserMember) && (
                    <button
                      type="button"
                      onClick={() => handleOpenEditMember(member)}
                      className="hy-icon-btn flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>ویرایش</span>
                    </button>
                  )}

                  {!isCurrentUserMember && isAdminOrOwner && (
                    <button
                      type="button"
                      onClick={() => setMemberToDelete(member)}
                      className="p-1.5 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded-lg cursor-pointer transition-colors"
                      title="حذف از خانه"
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

      {/* Invite / Direct Registration / Add or Edit Member Modal */}
      {isInviteModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsInviteModalOpen(false);
            setEditingMember(null);
          }}
          title={
            editingMember
              ? 'ویرایش مشخصات عضو خانواده'
              : 'دعوت، ثبت‌نام مستقیم یا افزودن عضو'
          }
          description="می‌توانید لینک دعوت بفرستید، یا مستقیم برای عضو جدید حساب کاربری بسازید."
          maxWidth="md"
        >
          <div className="space-y-4">
            {!editingMember && (
              <div
                className={`hy-segmented grid ${
                  isAdminOrOwner ? 'grid-cols-3' : 'grid-cols-2'
                } gap-1.5 p-1 rounded-xl text-[11px] sm:text-xs font-semibold`}
              >
                <button
                  type="button"
                  onClick={() => setInviteModalTab('link')}
                  className={`hy-segmented-btn py-2 px-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    inviteModalTab === 'link' ? 'hy-segmented-btn-active' : ''
                  }`}
                >
                  لینک و کد دعوت
                </button>
                {isAdminOrOwner && (
                  <button
                    type="button"
                    onClick={() => setInviteModalTab('direct_account')}
                    className={`hy-segmented-btn py-2 px-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                      inviteModalTab === 'direct_account' ? 'hy-segmented-btn-active' : ''
                    }`}
                  >
                    ثبت‌نام مستقیم
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setInviteModalTab('roster')}
                  className={`hy-segmented-btn py-2 px-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    inviteModalTab === 'roster' ? 'hy-segmented-btn-active' : ''
                  }`}
                >
                  افزودن به لیست
                </button>
              </div>
            )}

            {inviteModalTab === 'link' && !editingMember ? (
              <div className="space-y-4">
                {inviteActionError && (
                  <div className="hy-alert-danger p-2.5 rounded-xl text-xs">
                    {inviteActionError}
                  </div>
                )}
                <form
                  onSubmit={handleGenerateInviteLink}
                  className="space-y-3 p-3.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--hy-text)] mb-1">
                        ساخته شده برای چه شخصی (نام دعوت‌شده)
                      </label>
                      <input
                        type="text"
                        onFocus={() => setFocusedField('invName')}
                        onBlur={() => setFocusedField(null)}
                        placeholder={focusedField === 'invName' ? '' : 'سارا محمدی'}
                        value={inviteLinkForm.invitedName}
                        onChange={(e) =>
                          setInviteLinkForm({ ...inviteLinkForm, invitedName: e.target.value })
                        }
                        className="hy-input w-full px-3 py-2 text-xs rounded-xl"
                      />
                    </div>
                    <RelationSelector
                      label="نسبت با شما"
                      value={inviteLinkForm.relation}
                      onChange={(rel) => setInviteLinkForm({ ...inviteLinkForm, relation: rel })}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--hy-text)] mb-1">
                      نقش کاربر پس از عضویت
                    </label>
                    <select
                      value={inviteLinkForm.role}
                      onChange={(e) =>
                        setInviteLinkForm({ ...inviteLinkForm, role: e.target.value as UserRole })
                      }
                      className="hy-input w-full px-3 py-2 text-xs rounded-xl cursor-pointer"
                    >
                      <option value="admin">مدیر خانواده (دسترسی ثبت و ویرایش)</option>
                      <option value="member">عضو خانواده (دسترسی انجام وظایف و خریدها)</option>
                      <option value="guest">مهمان (مشاهده محدود)</option>
                    </select>
                    {inviteLinkForm.role === 'admin' && (
                      <p className="text-[11px] text-[var(--hy-warning-text)] mt-1">
                        کاربر دعوت‌شده با دسترسی مدیر، هنگام ثبت‌نام ملزم به وارد کردن آدرس ایمیل معتبر خواهد بود.
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="hy-btn-primary w-full py-2 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    ایجاد کد و لینک دعوت اختصاصی
                  </button>
                </form>

                {latestInvite && (
                  <div className="hy-alert-success p-3.5 rounded-xl space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="space-y-0.5">
                        <span className="font-bold block">
                          دعوت‌نامه از طرف «{latestInvite.createdByName}» آماده ارسال است
                        </span>
                        <span className="text-[11px] opacity-90 block">
                          برای: {latestInvite.invitedName || latestInvite.relation || 'عضو جدید'}
                        </span>
                      </div>
                      <span className="font-mono font-extrabold text-[var(--hy-success-text)] bg-[var(--hy-surface)] px-2.5 py-1 rounded-lg border border-[var(--hy-success-border)] text-[11px]" dir="ltr">
                        {latestInvite.code}
                      </span>
                    </div>

                    <div
                      className="p-2 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-success-border)] text-[11px] font-mono text-[var(--hy-text-muted)] break-all"
                      dir="ltr"
                    >
                      {getInviteUrl(latestInvite.code)}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyInvite('code', latestInvite)}
                        className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-success-border)] text-[var(--hy-success-text)] font-semibold hover:bg-[var(--hy-success-soft)] cursor-pointer whitespace-nowrap"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{inviteCopied === 'code' ? 'کد کپی شد ✓' : 'کپی کد دعوت'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyInvite('link', latestInvite)}
                        className="hy-btn-success flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>{inviteCopied === 'link' ? 'لینک کپی شد ✓' : 'کپی لینک دعوت'}</span>
                      </button>
                    </div>

                    {(() => {
                      const inviteUrl = getInviteUrl(latestInvite.code);
                      const inviteShareText = buildInviteShareMessage(latestInvite);
                      const links = buildMessengerLinks(inviteShareText, inviteUrl);
                      const handleShareMessenger = () => {
                        copyMessengerText(inviteShareText);
                        setMessengerCopiedMsg('متن دعوت‌نامه کپی شد — در پیام‌رسان Paste کنید ✓');
                        window.setTimeout(() => setMessengerCopiedMsg(null), 3500);
                      };
                      return (
                        <div className="space-y-1.5 pt-1">
                          <div className="grid grid-cols-3 gap-2">
                            <a
                              href={links.telegram}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={handleShareMessenger}
                              className="hy-badge-info text-center py-1.5 rounded-lg font-semibold text-[11px] transition-opacity hover:opacity-85 whitespace-nowrap"
                            >
                              ارسال در تلگرام
                            </a>
                            <a
                              href={links.bale}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={handleShareMessenger}
                              className="hy-badge-success text-center py-1.5 rounded-lg font-semibold text-[11px] transition-opacity hover:opacity-85 whitespace-nowrap"
                            >
                              ارسال در بله (کپی + بازکردن)
                            </a>
                            <a
                              href={links.whatsapp}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={handleShareMessenger}
                              className="hy-badge-success text-center py-1.5 rounded-lg font-semibold text-[11px] transition-opacity hover:opacity-85 whitespace-nowrap"
                            >
                              ارسال در واتساپ
                            </a>
                          </div>
                          {messengerCopiedMsg && (
                            <div className="text-[11px] font-semibold text-[var(--hy-success-text)] text-center">
                              {messengerCopiedMsg}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {invites.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--hy-text-muted)]">
                      کدهای دعوت فعال (ساخته‌شده برای اعضا):
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1.5">
                      {invites.map((inv) => (
                        <div
                          key={inv.code}
                          className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-[11px]"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-mono font-bold text-[var(--hy-primary)]" dir="ltr">
                              {inv.code}
                            </span>
                            <span className="text-[var(--hy-text-subtle)] mx-1.5">·</span>
                            <span className="text-[var(--hy-text)] font-semibold">
                              برای: {inv.invitedName || inv.relation}
                            </span>
                            <span className="text-[var(--hy-text-muted)] mr-1">
                              ({ROLE_LABELS[inv.role]?.label})
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyInvite('link', inv)}
                              className="text-[var(--hy-primary)] hover:underline font-semibold cursor-pointer"
                            >
                              کپی لینک
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditInvite(inv)}
                              className="p-1 text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] rounded cursor-pointer"
                              title="ویرایش"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setInviteToDelete(inv)}
                              className="p-1 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] rounded cursor-pointer transition-colors"
                              title="حذف"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-2 border-t border-[var(--hy-border)]">
                  <button
                    type="button"
                    onClick={() => setIsInviteModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    بستن
                  </button>
                </div>
              </div>
            ) : inviteModalTab === 'direct_account' && !editingMember ? (
              <form onSubmit={handleDirectAccountRegisterSubmit} className="space-y-3.5">
                {directRegError && (
                  <div className="hy-alert-danger p-2.5 rounded-xl text-xs">
                    {directRegError}
                  </div>
                )}

                {directRegSuccess && (
                  <div className="hy-alert-success p-3 rounded-xl text-xs space-y-1">
                    <div className="font-bold">
                      حساب کاربری «{directRegSuccess.name}» با موفقیت ساخته شد ✓
                    </div>
                    <div className="text-[11px]">
                      نام کاربری: <span className="font-mono font-bold" dir="ltr">@{directRegSuccess.username}</span> · رمز اولیه:{' '}
                      <span className="font-mono font-bold" dir="ltr">{directRegSuccess.password}</span>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                    آواتار عضو
                  </label>
                  <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                    {STICKER_AVATARS.map((sticker) => (
                      <button
                        key={sticker}
                        type="button"
                        onClick={() => setDirectRegForm({ ...directRegForm, avatar: sticker })}
                        className={`w-8 h-8 text-base rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                          directRegForm.avatar === sticker
                            ? 'bg-[var(--hy-surface)] border-2 border-[var(--hy-primary)] shadow-xs'
                            : 'hover:bg-[var(--hy-surface)]/80'
                        }`}
                      >
                        {sticker}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                      نام و نام خانوادگی <span className="text-[var(--hy-danger)]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      onFocus={() => setFocusedField('dirName')}
                      onBlur={() => setFocusedField(null)}
                      placeholder={focusedField === 'dirName' ? '' : 'سارا محمدی'}
                      value={directRegForm.name}
                      onChange={(e) => setDirectRegForm({ ...directRegForm, name: e.target.value })}
                      className="hy-input w-full px-3 py-2 text-sm rounded-xl"
                    />
                  </div>
                  <RelationSelector
                    label="نسبت در خانه"
                    value={directRegForm.relation}
                    onChange={(rel) => setDirectRegForm({ ...directRegForm, relation: rel })}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                      نام کاربری (انگلیسی) <span className="text-[var(--hy-danger)]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      onFocus={() => setFocusedField('dirUsername')}
                      onBlur={() => setFocusedField(null)}
                      placeholder={focusedField === 'dirUsername' ? '' : 'sara_mohammadi'}
                      value={directRegForm.username}
                      onChange={(e) =>
                        setDirectRegForm({ ...directRegForm, username: e.target.value })
                      }
                      className={`hy-input w-full px-3 py-2 text-sm rounded-xl text-left font-mono ${
                        directUsernameHasInvalidChars || directUsernameSameAsName
                          ? 'border-[var(--hy-danger)] bg-[var(--hy-danger-soft)]'
                          : ''
                      }`}
                    />
                    {directUsernameHasInvalidChars && (
                      <p className="text-[11px] text-[var(--hy-danger-text)] mt-1">
                        فقط حروف و اعداد انگلیسی (بدون فاصله یا حروف فارسی) مجاز است.
                      </p>
                    )}
                    {directUsernameSameAsName && (
                      <p className="text-[11px] text-[var(--hy-danger-text)] mt-1">
                        نام کاربری باید با نام نمایشی متفاوت باشد.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                      رمز عبور اولیه <span className="text-[var(--hy-danger)]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showDirectPassword ? 'text' : 'password'}
                        required
                        minLength={4}
                        dir="ltr"
                        onFocus={() => setFocusedField('dirPass')}
                        onBlur={() => setFocusedField(null)}
                        placeholder={focusedField === 'dirPass' ? '' : '••••'}
                        value={directRegForm.password}
                        onChange={(e) =>
                          setDirectRegForm({ ...directRegForm, password: e.target.value })
                        }
                        className="hy-input w-full pl-9 pr-3 py-2 text-sm rounded-xl text-left"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDirectPassword(!showDirectPassword)}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--hy-text-subtle)] hover:text-[var(--hy-text)] cursor-pointer"
                        title={showDirectPassword ? 'مخفی کردن رمز' : 'نمایش رمز'}
                      >
                        {showDirectPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                      نقش دسترسی
                    </label>
                    <select
                      value={directRegForm.role}
                      onChange={(e) => {
                        setDirectRegError('');
                        setDirectRegForm({ ...directRegForm, role: e.target.value as UserRole });
                      }}
                      className="hy-input w-full px-3 py-2 text-xs rounded-xl cursor-pointer"
                    >
                      <option value="admin">مدیر خانواده</option>
                      <option value="member">عضو خانواده</option>
                      <option value="guest">مهمان</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                      شماره تماس (اختیاری)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      onFocus={() => setFocusedField('dirPhone')}
                      onBlur={() => setFocusedField(null)}
                      placeholder={focusedField === 'dirPhone' ? '' : '09123456789'}
                      value={directRegForm.phone}
                      onChange={(e) =>
                        setDirectRegForm({ ...directRegForm, phone: e.target.value })
                      }
                      className="hy-input w-full px-3 py-2 text-sm rounded-xl text-left"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                    {directRegForm.role === 'admin' || directRegForm.role === 'owner' ? (
                      <>
                        ایمیل مدیر <span className="text-[var(--hy-danger)]">*</span>{' '}
                        <span className="text-[11px] font-normal text-[var(--hy-warning-text)]">
                          (الزامی برای نقش مدیر)
                        </span>
                      </>
                    ) : (
                      'ایمیل (اختیاری)'
                    )}
                  </label>
                  <input
                    type="email"
                    required={directRegForm.role === 'admin' || directRegForm.role === 'owner'}
                    dir="ltr"
                    onFocus={() => setFocusedField('dirEmail')}
                    onBlur={() => setFocusedField(null)}
                    placeholder={focusedField === 'dirEmail' ? '' : 'admin@gmail.com'}
                    value={directRegForm.email}
                    onChange={(e) => {
                      setDirectRegError('');
                      setDirectRegForm({ ...directRegForm, email: e.target.value });
                    }}
                    className={`hy-input w-full px-3 py-2 text-sm rounded-xl text-left ${
                      (directRegForm.role === 'admin' || directRegForm.role === 'owner') &&
                      !isValidEmailAddress(directRegForm.email)
                        ? 'border-[var(--hy-warning)] bg-[var(--hy-warning-soft)]'
                        : ''
                    }`}
                  />
                  {(directRegForm.role === 'admin' || directRegForm.role === 'owner') && (
                    <p className="text-[11px] text-[var(--hy-text-muted)] mt-1">
                      برای ارسال کد تایید امنیتی (پاک‌سازی داده‌ها و بازیابی رمز) ثبت ایمیل برای مدیر الزامی است.
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--hy-border)]">
                  <button
                    type="button"
                    onClick={() => setIsInviteModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    بستن
                  </button>
                  <button
                    type="submit"
                    disabled={directRegLoading}
                    className="hy-btn-primary px-5 py-2 text-xs font-semibold disabled:opacity-60 rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    {directRegLoading ? 'در حال ثبت...' : 'ایجاد حساب و افزودن عضو'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleInviteOrUpdateSubmit} className="space-y-4">
                {memberFormError && (
                  <div className="hy-alert-danger p-2.5 rounded-xl text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--hy-danger)]" />
                    <span>{memberFormError}</span>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
                    تصویر یا آواتار عضو خانواده
                  </label>

                  <div className="flex items-center gap-3 mb-3">
                    {memberForm.avatar &&
                    !isImageAvatarValue(resolveBundledAssetUrl(memberForm.avatar)) ? (
                      <div className="w-14 h-14 rounded-2xl bg-[var(--hy-primary-soft)] border-2 border-[var(--hy-primary)] flex items-center justify-center text-3xl shrink-0">
                        {memberForm.avatar}
                      </div>
                    ) : (
                      <img
                        src={
                          resolveBundledAssetUrl(memberForm.avatar) || defaultUserAvatarImg
                        }
                        alt="پیش‌نمایش"
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-[var(--hy-primary)] shrink-0"
                      />
                    )}

                    <div className="space-y-1.5">
                      <span className="text-xs text-[var(--hy-text-muted)] block">
                        استیکر دلخواه را انتخاب یا با دوربین / فایل عکس بگذارید:
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsAvatarCameraOpen(true)}
                          className="hy-btn-primary inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold rounded-xl cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>گرفتن عکس با دوربین</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => avatarFileInputRef.current?.click()}
                          className="hy-btn-soft inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium rounded-xl cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>آپلود عکس</span>
                        </button>
                      </div>
                      <input
                        ref={avatarFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarFileUpload}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                    {STICKER_AVATARS.map((sticker) => (
                      <button
                        key={sticker}
                        type="button"
                        onClick={() => setMemberForm({ ...memberForm, avatar: sticker })}
                        className={`w-9 h-9 text-lg rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                          memberForm.avatar === sticker
                            ? 'bg-[var(--hy-surface)] border-2 border-[var(--hy-primary)] shadow-xs scale-105'
                            : 'hover:bg-[var(--hy-surface)]/80'
                        }`}
                      >
                        {sticker}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                    نام و نام خانوادگی <span className="text-[var(--hy-danger)]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingMember && !isAdminOrOwner)}
                    onFocus={() => setFocusedField('memName')}
                    onBlur={() => setFocusedField(null)}
                    placeholder={focusedField === 'memName' ? '' : 'سهراب رضایی'}
                    value={memberForm.name || ''}
                    onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
                    className="hy-input w-full px-3.5 py-2 text-sm rounded-xl disabled:opacity-60"
                  />
                  {editingMember && !isAdminOrOwner && (
                    <p className="text-[11px] text-[var(--hy-text-muted)] mt-1">
                      تغییر نام و نقش دسترسی فقط توسط مدیر خانه امکان‌پذیر است؛ می‌توانید تصویر آواتار و اطلاعات تماس خود را ویرایش کنید.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className={editingMember && !isAdminOrOwner ? 'pointer-events-none opacity-65' : ''}>
                    <RelationSelector
                      label="نسبت در خانواده"
                      value={memberForm.relation || 'همسر'}
                      onChange={(rel) => setMemberForm({ ...memberForm, relation: rel })}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                      نقش و سطح دسترسی
                    </label>
                    <select
                      value={memberForm.role}
                      disabled={Boolean(!isAdminOrOwner)}
                      onChange={(e) => {
                        setMemberFormError('');
                        setMemberForm({ ...memberForm, role: e.target.value as UserRole });
                      }}
                      className="hy-input w-full px-3.5 py-2 text-xs rounded-xl cursor-pointer disabled:opacity-60"
                    >
                      {editingMember?.role === 'owner' && <option value="owner">مالک اصلی</option>}
                      <option value="admin">مدیر خانواده</option>
                      <option value="member">عضو عادی</option>
                      <option value="guest">مهمان</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                      شماره موبایل
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      onFocus={() => setFocusedField('memPhone')}
                      onBlur={() => setFocusedField(null)}
                      placeholder={focusedField === 'memPhone' ? '' : '09123456789'}
                      value={memberForm.phone || ''}
                      onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })}
                      className="hy-input w-full px-3.5 py-2 text-sm rounded-xl text-left"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                      {memberForm.role === 'admin' || memberForm.role === 'owner' ? (
                        <>
                          ایمیل <span className="text-[var(--hy-danger)]">*</span>{' '}
                          <span className="text-[10px] font-normal text-[var(--hy-warning-text)]">
                            (الزامی برای مدیر/مالک)
                          </span>
                        </>
                      ) : (
                        'ایمیل (اختیاری)'
                      )}
                    </label>
                    <input
                      type="email"
                      required={memberForm.role === 'admin' || memberForm.role === 'owner'}
                      dir="ltr"
                      onFocus={() => setFocusedField('memEmail')}
                      onBlur={() => setFocusedField(null)}
                      placeholder={focusedField === 'memEmail' ? '' : 'name@example.com'}
                      value={memberForm.email || ''}
                      onChange={(e) => {
                        setMemberFormError('');
                        setMemberForm({ ...memberForm, email: e.target.value });
                      }}
                      className={`hy-input w-full px-3.5 py-2 text-sm rounded-xl text-left ${
                        (memberForm.role === 'admin' || memberForm.role === 'owner') &&
                        !isValidEmailAddress(memberForm.email || '')
                          ? 'border-[var(--hy-warning)] bg-[var(--hy-warning-soft)]'
                          : ''
                      }`}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--hy-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsInviteModalOpen(false);
                      setEditingMember(null);
                    }}
                    className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    {editingMember ? 'ذخیره تغییرات مشخصات' : 'افزودن به لیست اعضا'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}

      {/* Admin Reset Member Password Modal */}
      {memberForPasswordReset && (
        <Modal
          isOpen={true}
          onClose={() => setMemberForPasswordReset(null)}
          title={`تغییر رمز عبور برای «${memberForPasswordReset.name}»`}
          description="تنظیم نام کاربری انگلیسی و رمز عبور جدید برای ورود عضو به پنل."
          maxWidth="sm"
        >
          <form onSubmit={handleAdminResetPasswordSubmit} className="space-y-4">
            {resetError && (
              <div className="hy-alert-danger p-2.5 rounded-xl text-xs">
                {resetError}
              </div>
            )}

            {resetSuccessMsg && (
              <div className="hy-alert-success p-3 rounded-xl text-xs leading-relaxed">
                {resetSuccessMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                نام کاربری ورود (انگلیسی) <span className="text-[var(--hy-danger)]">*</span>
              </label>
              <input
                type="text"
                required
                dir="ltr"
                onFocus={() => setFocusedField('resetId')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'resetId' ? '' : 'sara_mohammadi'}
                value={resetIdentifier}
                onChange={(e) => setResetIdentifier(e.target.value)}
                className={`hy-input w-full px-3.5 py-2 text-sm rounded-xl text-left font-mono ${
                  resetUsernameHasInvalidChars ? 'border-[var(--hy-danger)] bg-[var(--hy-danger-soft)]' : ''
                }`}
              />
              {resetUsernameHasInvalidChars && (
                <p className="text-[11px] text-[var(--hy-danger-text)] mt-1">
                  فقط حروف و اعداد انگلیسی مجاز است.
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                رمز عبور جدید <span className="text-[var(--hy-danger)]">*</span>
              </label>
              <div className="relative">
                <input
                  type={showResetPassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  dir="ltr"
                  onFocus={() => setFocusedField('resetPass')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'resetPass' ? '' : '••••'}
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  className="hy-input w-full pl-9 pr-3.5 py-2 text-sm rounded-xl text-left"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPassword(!showResetPassword)}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--hy-text-subtle)] hover:text-[var(--hy-text)] cursor-pointer"
                >
                  {showResetPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setMemberForPasswordReset(null)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
              >
                بستن
              </button>
              <button
                type="submit"
                disabled={resetLoading}
                className="hy-btn-primary px-5 py-2 text-xs font-semibold disabled:opacity-60 rounded-xl cursor-pointer whitespace-nowrap"
              >
                {resetLoading ? 'در حال ذخیره...' : 'ثبت رمز عبور جدید'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Invite Modal */}
      {editingInvite && (
        <Modal
          isOpen={true}
          onClose={() => setEditingInvite(null)}
          title="ویرایش مشخصات کد دعوت"
          description={`کد دعوت: ${editingInvite.code}`}
          maxWidth="sm"
        >
          <form onSubmit={handleSaveEditInvite} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                ساخته شده برای چه شخصی
              </label>
              <input
                type="text"
                value={editInviteForm.invitedName}
                onChange={(e) =>
                  setEditInviteForm({ ...editInviteForm, invitedName: e.target.value })
                }
                placeholder="نام فرد دعوت‌شده"
                className="hy-input w-full px-3 py-2 text-xs rounded-xl"
              />
            </div>

            <RelationSelector
              label="نسبت در خانواده"
              value={editInviteForm.relation}
              onChange={(rel) => setEditInviteForm({ ...editInviteForm, relation: rel })}
            />

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                نقش کاربر پس از عضویت
              </label>
              <select
                value={editInviteForm.role}
                onChange={(e) =>
                  setEditInviteForm({ ...editInviteForm, role: e.target.value as UserRole })
                }
                className="hy-input w-full px-3 py-2 text-xs rounded-xl cursor-pointer"
              >
                <option value="admin">مدیر خانواده</option>
                <option value="member">عضو خانواده</option>
                <option value="guest">مهمان</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setEditingInvite(null)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] rounded-xl cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer"
              >
                ذخیره تغییرات دعوت‌نامه
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Confirm Invite Delete */}
      {inviteToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setInviteToDelete(null)}
          onConfirm={handleConfirmDeleteInvite}
          title="حذف کد دعوت"
          message={`آیا از حذف و ابطال کد دعوت «${inviteToDelete.code}»${
            inviteToDelete.invitedName ? ` برای «${inviteToDelete.invitedName}»` : ''
          } اطمینان دارید؟`}
        />
      )}

      {/* Confirm Member Delete */}
      {memberToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setMemberToDelete(null)}
          onConfirm={() => {
            onDeleteMember(memberToDelete.id);
            setMemberToDelete(null);
          }}
          title="حذف عضو از خانه"
          message={`آیا از حذف دسترسی «${memberToDelete.name}» به این خانه اطمینان دارید؟`}
        />
      )}

      <CameraCaptureModal
        isOpen={isAvatarCameraOpen}
        onClose={() => setIsAvatarCameraOpen(false)}
        title="گرفتن عکس پروفایل عضو خانواده"
        description="چهره یا تصویر دلخواه را در کادر دوربین قرار دهید و عکس بگیرید"
        defaultFacingMode="user"
        onFallbackUpload={() => avatarFileInputRef.current?.click()}
        onCapture={(dataUrl) => setMemberForm((prev) => ({ ...prev, avatar: dataUrl }))}
      />
    </div>
  );
};
