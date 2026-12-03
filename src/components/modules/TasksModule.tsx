import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FamilyMember,
  TaskItem,
  UserRole,
  PriorityLevel,
  ShoppingItem,
  UtilityService,
  MaintenanceIssue,
  PeriodicMaintenanceSchedule,
  NavigationModule,
  NavigationDeepLink,
} from '../../types';
import { toPersianDigits, formatCurrency } from '../../utils/formatters';
import {
  Plus,
  Trash2,
  Share2,
  Copy,
  ExternalLink,
  Bell,
  Send,
  CheckSquare,
  Square,
  ShoppingCart,
  Zap,
  ListChecks,
  ClipboardList,
  CheckCheck,
  Palette,
  Edit2,
  Search,
  AlertCircle,
  Check,
  Lock,
  Archive,
  Wrench,
  Calendar,
  ArrowUpRight,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { getTodayPersian } from '../../utils/persianDate';
import {
  getTaskCategoriesByHome,
  addTaskCategory,
  deleteTaskCategory,
  getAuthSession,
  getCategoryColorsByHome,
  setCategoryColor,
} from '../../services/storageService';
import {
  CATEGORY_COLOR_PALETTE,
  DEFAULT_TASK_CATEGORY_COLORS,
} from '../../utils/theme';
import { canUserCompleteTask } from '../../utils/notifications';
import { buildMessengerLinks, copyMessengerText } from '../../utils/messengers';

interface TasksModuleProps {
  homeId: string;
  members: FamilyMember[];
  tasks: TaskItem[];
  shoppingItems?: ShoppingItem[];
  utilities?: UtilityService[];
  maintenanceIssues?: MaintenanceIssue[];
  schedules?: PeriodicMaintenanceSchedule[];
  currentUserRole?: UserRole;
  currentMemberId?: string;
  currentUserName?: string;
  homeName?: string;
  focusTarget?: NavigationDeepLink | null;
  onNavigate?: (
    mod: NavigationModule,
    target?: Omit<NavigationDeepLink, 'module' | 'token'>
  ) => void;
  onAddTask: (task: Omit<TaskItem, 'id'>) => TaskItem | void;
  onUpdateTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddShoppingItem?: (
    item: Omit<ShoppingItem, 'id'>,
    options?: { suppressNotification?: boolean }
  ) => void;
}

export const TasksModule: React.FC<TasksModuleProps> = ({
  homeId,
  members,
  tasks,
  shoppingItems = [],
  utilities = [],
  maintenanceIssues = [],
  schedules = [],
  currentUserRole = 'owner',
  currentMemberId,
  currentUserName,
  homeName = 'خانه‌یار',
  focusTarget,
  onNavigate,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
  onAddShoppingItem,
}) => {
  const [viewTab, setViewTab] = useState<'active' | 'related' | 'archive'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMemberId, setFilterMemberId] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');

  const [taskCategories, setTaskCategories] = useState<string[]>(() =>
    getTaskCategoriesByHome(homeId)
  );
  const [taskCategoryColors, setTaskCategoryColors] = useState<Record<string, string>>(() => ({
    ...DEFAULT_TASK_CATEGORY_COLORS,
    ...getCategoryColorsByHome(homeId, 'tasks'),
  }));

  // Modals
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [isCategoryManagerOpen, setIsCategoryManagerOpen] = useState(false);

  // Messenger Dispatch Modal State
  const [isCourierModalOpen, setIsCourierModalOpen] = useState(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [selectedShoppingIds, setSelectedShoppingIds] = useState<string[]>([]);
  const [selectedUtilityIds, setSelectedUtilityIds] = useState<string[]>([]);
  const [courierRecipient, setCourierRecipient] = useState<string>('همه اعضای خانواده');
  const [courierNote, setCourierNote] = useState<string>('');
  const [shareCopiedToast, setShareCopiedToast] = useState(false);

  const [justAssignedTask, setJustAssignedTask] = useState<TaskItem | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<TaskItem | null>(null);
  const [newCatInput, setNewCatInput] = useState('');
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);
  const [syncTaskToShopping, setSyncTaskToShopping] = useState(true);
  const [shopSyncQuantity, setShopSyncQuantity] = useState<number>(1);
  const [shopSyncUnit, setShopSyncUnit] = useState<string>('عدد');

  const [taskForm, setTaskForm] = useState<Partial<TaskItem>>({
    title: '',
    assignedToMemberId: members[0]?.id || 'all',
    priority: 'medium',
    dueDate: getTodayPersian().str,
    category: taskCategories[0] || 'نظافت و تمیزکاری',
  });

  useEffect(() => {
    setTaskCategories(getTaskCategoriesByHome(homeId));
    setTaskCategoryColors({
      ...DEFAULT_TASK_CATEGORY_COLORS,
      ...getCategoryColorsByHome(homeId, 'tasks'),
    });
  }, [homeId]);

  useEffect(() => {
    if (!focusTarget || focusTarget.module !== 'tasks') return;
    const rawId = focusTarget.itemId?.trim();
    const rawTitle = focusTarget.itemTitle
      ?.replace(/^وظیفه جدید برای[^:]*:\s*/i, '')
      .replace(/^تکمیل وظیفه:\s*/i, '')
      .trim()
      .toLowerCase();

    const matched =
      (rawId && tasks.find((t) => t.id === rawId)) ||
      (rawTitle &&
        tasks.find((t) => {
          const ttl = t.title.trim().toLowerCase();
          return ttl === rawTitle || ttl.includes(rawTitle) || rawTitle.includes(ttl);
        })) ||
      null;

    if (!matched) return;
    setViewTab(matched.isCompleted ? 'archive' : 'active');
    setSearchQuery('');
    setFilterMemberId('all');
    setFilterCategory('all');
    setHighlightedTaskId(matched.id);

    const scrollTimer = window.setTimeout(() => {
      document.getElementById(`hy-task-${matched.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 120);
    const clearTimer = window.setTimeout(() => setHighlightedTaskId(null), 3600);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [focusTarget, tasks]);

  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';
  const session = getAuthSession();
  const activeUserName =
    currentUserName ||
    session?.name ||
    members.find((m) => m.isCurrentUser)?.name ||
    '';
  const senderDisplayName = activeUserName || 'عضو خانواده';

  const pendingTasks = tasks.filter((t) => !t.isCompleted);
  const completedTasks = tasks.filter((t) => t.isCompleted);
  const urgentTasksCount = pendingTasks.filter((t) => t.priority === 'high').length;
  const completionRate =
    tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0;

  const pendingShopping = shoppingItems.filter((s) => !s.isPurchased);
  const unpaidUtilities = utilities.filter((u) => u.paymentStatus !== 'paid');
  const openMaintenance = maintenanceIssues.filter((m) => m.status !== 'completed');
  const totalRelatedChoresCount =
    pendingShopping.length + openMaintenance.length + schedules.length + unpaidUtilities.length;

  const handleOpenPrefilledTask = (preset: {
    title: string;
    category?: string;
    dueDate?: string;
    priority?: PriorityLevel;
    assignedToMemberId?: string;
  }) => {
    setEditingTask(null);
    setTaskForm({
      title: preset.title,
      assignedToMemberId: preset.assignedToMemberId || members[0]?.id || 'all',
      priority: preset.priority || 'medium',
      dueDate: preset.dueDate || getTodayPersian().str,
      category: preset.category || taskCategories[0] || 'عمومی',
    });
    setIsTaskModalOpen(true);
  };

  const handleOpenAddTask = () => {
    setEditingTask(null);
    setTaskForm({
      title: '',
      assignedToMemberId: members[0]?.id || 'all',
      priority: 'medium',
      dueDate: getTodayPersian().str,
      category: taskCategories[0] || 'نظافت و تمیزکاری',
    });
    setIsTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: TaskItem) => {
    setEditingTask(task);
    setTaskForm({
      title: task.title,
      assignedToMemberId: task.assignedToMemberId || 'all',
      priority: task.priority,
      dueDate: task.dueDate || getTodayPersian().str,
      category: task.category || taskCategories[0] || 'عمومی',
    });
    setIsTaskModalOpen(true);
  };

  const saveOrCreateTask = (openShareAfter: boolean) => {
    if (!taskForm.title?.trim()) return;

    const isAll = taskForm.assignedToMemberId === 'all';
    const assigned = members.find((m) => m.id === taskForm.assignedToMemberId);
    const assignedName = isAll
      ? 'همه اعضای خانواده'
      : assigned?.name || 'یکی از اعضای خانه';

    if (editingTask) {
      const updated: TaskItem = {
        ...editingTask,
        title: taskForm.title.trim(),
        assignedToMemberId: isAll ? 'all' : taskForm.assignedToMemberId || members[0]?.id || '',
        assignedToMemberName: assignedName,
        priority: (taskForm.priority as PriorityLevel) || 'medium',
        dueDate: taskForm.dueDate || getTodayPersian().str,
        category: taskForm.category || taskCategories[0] || 'عمومی',
      };
      onUpdateTask(updated);
      setIsTaskModalOpen(false);
      setEditingTask(null);
      if (openShareAfter) {
        setCourierRecipient(assignedName);
        openCourierWithLists([updated.id], [], []);
      }
      return;
    }

    const resolvedCategory = taskForm.category || taskCategories[0] || 'عمومی';
    const payload: Omit<TaskItem, 'id'> = {
      homeId,
      title: taskForm.title.trim(),
      assignedToMemberId: isAll ? 'all' : taskForm.assignedToMemberId || members[0]?.id || '',
      assignedToMemberName: assignedName,
      priority: (taskForm.priority as PriorityLevel) || 'medium',
      dueDate: taskForm.dueDate || getTodayPersian().str,
      isCompleted: false,
      category: resolvedCategory,
    };

    const created = onAddTask(payload);
    const resolvedTask: TaskItem = created || { ...payload, id: `task_${Date.now()}` };

    if (
      onAddShoppingItem &&
      syncTaskToShopping &&
      (resolvedCategory.includes('خرید') || resolvedCategory.includes('سوپرمارکت'))
    ) {
      onAddShoppingItem(
        {
          homeId,
          title: payload.title,
          quantity: Math.max(1, Number(shopSyncQuantity) || 1),
          unit: shopSyncUnit.trim() || 'عدد',
          category: 'supermarket',
          estimatedPrice: 0,
          listGroup: 'ارجاع از وظایف خانه',
          priority: payload.priority,
          isPurchased: false,
          assignedMemberId: isAll ? undefined : payload.assignedToMemberId,
          assignedMemberName: isAll ? undefined : assignedName,
          createdAt: getTodayPersian().str,
        },
        { suppressNotification: true }
      );
    }

    setIsTaskModalOpen(false);
    setJustAssignedTask(resolvedTask);
    if (openShareAfter) {
      setCourierRecipient(assignedName);
      openCourierWithLists([resolvedTask.id], [], []);
    }
  };

  const handleTaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveOrCreateTask(false);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatInput.trim()) return;
    addTaskCategory(homeId, newCatInput.trim());
    setTaskCategories(getTaskCategoriesByHome(homeId));
    setNewCatInput('');
  };

  const handleDeleteCategory = (cat: string) => {
    deleteTaskCategory(homeId, cat);
    setTaskCategories(getTaskCategoriesByHome(homeId));
  };

  const handlePickCategoryColor = (cat: string, hex: string) => {
    setCategoryColor(homeId, 'tasks', cat, hex);
    setTaskCategoryColors((prev) => ({ ...prev, [cat]: hex }));
  };

  const toggleTaskSelection = (taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const toggleShoppingSelection = (itemId: string) => {
    setSelectedShoppingIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  const toggleUtilitySelection = (utilId: string) => {
    setSelectedUtilityIds((prev) =>
      prev.includes(utilId) ? prev.filter((id) => id !== utilId) : [...prev, utilId]
    );
  };

  const openCourierWithLists = (
    taskIds?: string[],
    shopIds?: string[],
    utilIds?: string[]
  ) => {
    if (taskIds !== undefined) {
      setSelectedTaskIds(taskIds);
    } else if (selectedTaskIds.length === 0) {
      setSelectedTaskIds(pendingTasks.map((t) => t.id));
    }

    if (shopIds !== undefined) {
      setSelectedShoppingIds(shopIds);
    } else if (selectedShoppingIds.length === 0 && taskIds === undefined) {
      setSelectedShoppingIds(pendingShopping.map((s) => s.id));
    }

    if (utilIds !== undefined) {
      setSelectedUtilityIds(utilIds);
    } else if (selectedUtilityIds.length === 0 && taskIds === undefined) {
      setSelectedUtilityIds(unpaidUtilities.map((u) => u.id));
    }

    setIsCourierModalOpen(true);
  };

  const generateMultiListCourierMessage = () => {
    const pickedTasks = tasks.filter((t) => selectedTaskIds.includes(t.id));
    const pickedShopping = shoppingItems.filter((s) => selectedShoppingIds.includes(s.id));
    const pickedUtilities = utilities.filter((u) => selectedUtilityIds.includes(u.id));

    const sections: string[] = [];
    sections.push(`🏡 خلاصه برنامه‌های خانه‌یار | ملک: ${homeName}`);
    sections.push(`👤 ارسال‌کننده: ${senderDisplayName}  ←  مخاطب: ${courierRecipient}`);

    if (courierNote.trim()) {
      sections.push(`💬 پیام: ${courierNote.trim()}`);
    }

    if (pickedTasks.length > 0) {
      const taskLines = pickedTasks.map(
        (t, idx) =>
          `${toPersianDigits(idx + 1)}. ${t.title} (مسئول: ${t.assignedToMemberName} · مهلت: ${toPersianDigits(t.dueDate)}${t.priority === 'high' ? ' · فوری' : ''})`
      );
      sections.push(
        `\n📋 فهرست وظایف (${toPersianDigits(pickedTasks.length)} مورد):\n${taskLines.join('\n')}`
      );
    }

    if (pickedShopping.length > 0) {
      const shopLines = pickedShopping.map(
        (s, idx) =>
          `${toPersianDigits(idx + 1)}. ${s.title} — ${toPersianDigits(s.quantity)} ${s.unit}`
      );
      sections.push(
        `\n🛒 لیست خرید (${toPersianDigits(pickedShopping.length)} قلم):\n${shopLines.join('\n')}`
      );
    }

    if (pickedUtilities.length > 0) {
      const billLines = pickedUtilities.map(
        (u, idx) =>
          `${toPersianDigits(idx + 1)}. ${u.title} — ${formatCurrency(u.billAmount)} (سررسید: ${toPersianDigits(u.dueDate)})`
      );
      sections.push(
        `\n⚡ قبوض در انتظار پرداخت (${toPersianDigits(pickedUtilities.length)} مورد):\n${billLines.join('\n')}`
      );
    }

    if (pickedTasks.length === 0 && pickedShopping.length === 0 && pickedUtilities.length === 0) {
      sections.push('\n(لطفاً حداقل یک مورد از لیست وظایف، خرید یا قبوض را انتخاب کنید.)');
    }

    return sections.join('\n');
  };

  const handleCopyCourierMessage = async () => {
    await copyMessengerText(generateMultiListCourierMessage());
    setShareCopiedToast(true);
    setTimeout(() => setShareCopiedToast(false), 2800);
  };

  const tabTasks = viewTab === 'active' ? pendingTasks : completedTasks;

  const filteredTasks = tabTasks.filter((t) => {
    const matchSearch =
      !searchQuery.trim() ||
      t.title.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
      t.assignedToMemberName.toLowerCase().includes(searchQuery.trim().toLowerCase());
    const matchMember =
      filterMemberId === 'all' ||
      t.assignedToMemberId === filterMemberId ||
      t.assignedToMemberId === 'all';
    const matchCategory = filterCategory === 'all' || t.category === filterCategory;
    return matchSearch && matchMember && matchCategory;
  });

  const courierMessage = generateMultiListCourierMessage();
  const messengerLinks = buildMessengerLinks(courierMessage);
  const totalCourierSelectedCount =
    selectedTaskIds.length + selectedShoppingIds.length + selectedUtilityIds.length;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner + 4-Metric KPI Strip */}
      <div className="hy-card p-5 sm:p-6 rounded-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-semibold" style={{ color: 'var(--hy-primary)' }}>
              برنامه‌ریزی و تقسیم کارهای خانه
            </span>
            <h2 className="text-lg font-bold text-[var(--hy-text)]">
              وظایف، پیگیری‌ها و کارهای روزمره منزل
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdminOrOwner && (
              <button
                type="button"
                onClick={() => setIsCategoryManagerOpen(true)}
                className="hy-btn-soft flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>دسته‌بندی و رنگ</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openCourierWithLists()}
              className="hy-btn-soft flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>ارسال به پیام‌رسان</span>
              {selectedTaskIds.length > 0 && (
                <span className="hy-btn-primary px-1.5 py-0.5 text-[10px] rounded-md tabular-nums">
                  {toPersianDigits(selectedTaskIds.length)}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenAddTask}
              className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>تعریف وظیفه جدید</span>
            </button>
          </div>
        </div>

        {/* Clean 4-Metric KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t" style={{ borderColor: 'var(--hy-border)' }}>
          <div className="hy-card-muted p-3.5 rounded-xl flex items-center justify-between">
            <div>
              <div className="text-[11px] text-[var(--hy-text-muted)]">در دست اقدام</div>
              <div className="text-lg font-bold tabular-nums mt-0.5" style={{ color: 'var(--hy-primary)' }}>
                {toPersianDigits(pendingTasks.length)}{' '}
                <span className="text-xs font-normal text-[var(--hy-text-muted)]">وظیفه</span>
              </div>
            </div>
            <div className="hy-card w-9 h-9 rounded-lg flex items-center justify-center" style={{ color: 'var(--hy-primary)' }}>
              <ClipboardList className="w-4 h-4" />
            </div>
          </div>

          <div className="hy-card-muted p-3.5 rounded-xl flex items-center justify-between">
            <div>
              <div className="text-[11px] text-[var(--hy-text-muted)]">تکمیل شده</div>
              <div className="text-lg font-bold text-emerald-700 tabular-nums mt-0.5">
                {toPersianDigits(completedTasks.length)}{' '}
                <span className="text-xs font-normal text-[var(--hy-text-muted)]">مورد</span>
              </div>
            </div>
            <div className="hy-card w-9 h-9 rounded-lg flex items-center justify-center text-emerald-700">
              <CheckCheck className="w-4 h-4" />
            </div>
          </div>

          <div className="hy-card-muted p-3.5 rounded-xl flex items-center justify-between">
            <div>
              <div className="text-[11px] text-[var(--hy-text-muted)]">فوری و مهم</div>
              <div className="text-lg font-bold text-rose-700 tabular-nums mt-0.5">
                {toPersianDigits(urgentTasksCount)}{' '}
                <span className="text-xs font-normal text-[var(--hy-text-muted)]">مورد</span>
              </div>
            </div>
            <div className="hy-card w-9 h-9 rounded-lg flex items-center justify-center text-rose-600">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>

          <div className="hy-card-muted p-3.5 rounded-xl flex items-center justify-between">
            <div className="w-full">
              <div className="flex items-center justify-between text-[11px] text-[var(--hy-text-muted)]">
                <span>نرخ انجام کارها</span>
                <span className="font-bold text-[var(--hy-text)] tabular-nums">
                  {toPersianDigits(completionRate)}٪
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-stone-200 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${completionRate}%`, backgroundColor: 'var(--hy-primary)' }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Banner after assigning a task */}
      {justAssignedTask && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-emerald-900">
            <Bell className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              وظیفه <strong>«{justAssignedTask.title}»</strong> ثبت شد و اعلان برای{' '}
              <strong>{justAssignedTask.assignedToMemberName}</strong> و اعضای خانه ارسال گردید.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openCourierWithLists([justAssignedTask.id], [], [])}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>ارسال در پیام‌رسان</span>
            </button>
            <button
              type="button"
              onClick={() => setJustAssignedTask(null)}
              className="px-2 py-1.5 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer"
            >
              بستن
            </button>
          </div>
        </div>
      )}

      {/* Unified Tabs: Active Tasks | Integrated Chores (Shopping/Repairs/Bills) | Completed Archive */}
      <div className="flex items-center gap-2 overflow-x-auto border-b pb-1 text-xs font-semibold" style={{ borderColor: 'var(--hy-border)' }}>
        <button
          type="button"
          onClick={() => setViewTab('active')}
          className={`flex items-center gap-1.5 px-4 py-2 border-b-2 transition-all cursor-pointer shrink-0 ${
            viewTab === 'active'
              ? 'font-bold'
              : 'border-transparent text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
          }`}
          style={
            viewTab === 'active'
              ? { borderColor: 'var(--hy-primary)', color: 'var(--hy-primary)' }
              : undefined
          }
        >
          <ClipboardList className="w-3.5 h-3.5" />
          <span>وظایف فعال ({toPersianDigits(pendingTasks.length)})</span>
        </button>
        <button
          type="button"
          onClick={() => setViewTab('related')}
          className={`flex items-center gap-1.5 px-4 py-2 border-b-2 transition-all cursor-pointer shrink-0 ${
            viewTab === 'related'
              ? 'font-bold'
              : 'border-transparent text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
          }`}
          style={
            viewTab === 'related'
              ? { borderColor: 'var(--hy-primary)', color: 'var(--hy-primary)' }
              : undefined
          }
        >
          <ListChecks className="w-3.5 h-3.5" />
          <span>کارهای مرتبط خانه ({toPersianDigits(totalRelatedChoresCount)})</span>
        </button>
        <button
          type="button"
          onClick={() => setViewTab('archive')}
          className={`flex items-center gap-1.5 px-4 py-2 border-b-2 transition-all cursor-pointer shrink-0 ${
            viewTab === 'archive'
              ? 'border-emerald-700 text-emerald-700 font-bold'
              : 'border-transparent text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
          }`}
        >
          <Archive className="w-3.5 h-3.5" />
          <span>آرشیو کارهای انجام شده ({toPersianDigits(completedTasks.length)})</span>
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={viewTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-4"
        >
      {viewTab === 'related' ? (
        <div className="space-y-4">
          {totalRelatedChoresCount === 0 ? (
            <div className="p-10 text-center rounded-2xl bg-white border border-stone-300/80 text-stone-400 text-xs space-y-2">
              <CheckCheck className="w-9 h-9 mx-auto text-emerald-400" />
              <div className="font-semibold text-stone-600">
                همه کارهای مرتبط خانه (خرید، تعمیرات و قبوض) انجام شده‌اند.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Pending Shopping Items */}
              <div className="p-4 rounded-2xl bg-white border border-stone-300/80 shadow-xs space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
                  <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                    <ShoppingCart className="w-4 h-4 text-amber-800" />
                    <span>اقلام در صف خرید ({toPersianDigits(pendingShopping.length)})</span>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('shopping')}
                      className="flex items-center gap-1 text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
                    >
                      <span>بخش خرید</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {pendingShopping.length === 0 ? (
                    <div className="text-[11px] text-stone-400 py-4 text-center">صف خرید خالی است</div>
                  ) : (
                    pendingShopping.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1.5 text-xs"
                      >
                        <div className="font-semibold text-stone-900">{item.title}</div>
                        <div className="text-[11px] text-stone-500">
                          مقدار: {toPersianDigits(item.quantity)} {item.unit}
                          {item.assignedMemberName ? ` · خریدار: ${item.assignedMemberName}` : ''}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenPrefilledTask({
                              title: `خرید: ${item.title} (${toPersianDigits(item.quantity)} ${item.unit})`,
                              category: 'خرید و سوپرمارکت',
                              dueDate: item.createdAt || getTodayPersian().str,
                              priority: item.priority === 'high' ? 'high' : 'medium',
                              assignedToMemberId: item.assignedMemberId,
                            })
                          }
                          className="w-full py-1.5 rounded-lg bg-white border border-amber-200 hover:bg-amber-50 text-amber-900 text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          + واگذاری به‌عنوان وظیفه
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Open Maintenance & Periodic Schedules */}
              <div className="p-4 rounded-2xl bg-white border border-stone-300/80 shadow-xs space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
                  <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                    <Wrench className="w-4 h-4 text-amber-800" />
                    <span>
                      تعمیرات و سرویس دوره‌ای ({toPersianDigits(openMaintenance.length + schedules.length)})
                    </span>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('maintenance')}
                      className="flex items-center gap-1 text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
                    >
                      <span>بخش تعمیرات</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {openMaintenance.length === 0 && schedules.length === 0 ? (
                    <div className="text-[11px] text-stone-400 py-4 text-center">موردی ثبت نشده است</div>
                  ) : (
                    <>
                      {openMaintenance.map((issue) => (
                        <div
                          key={issue.id}
                          className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1.5 text-xs"
                        >
                          <div className="font-semibold text-stone-900">{issue.title}</div>
                          <div className="text-[11px] text-stone-500">
                            {issue.assetName ? `${issue.assetName} · ` : ''}
                            تاریخ: {toPersianDigits(issue.reportedDate)}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenPrefilledTask({
                                title: `پیگیری تعمیر: ${issue.title}`,
                                category: 'تعمیرات و تأسیسات',
                                dueDate: getTodayPersian().str,
                                priority: issue.priority === 'high' ? 'high' : 'medium',
                              })
                            }
                            className="w-full py-1.5 rounded-lg bg-white border border-amber-200 hover:bg-amber-50 text-amber-900 text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            + تبدیل به وظیفه و واگذاری
                          </button>
                        </div>
                      ))}
                      {schedules.map((sched) => (
                        <div
                          key={sched.id}
                          className="p-2.5 rounded-xl bg-amber-50/40 border border-amber-200/80 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center gap-1.5 font-semibold text-stone-900">
                            <Calendar className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                            <span>{sched.title}</span>
                          </div>
                          <div className="text-[11px] text-stone-500">
                            سررسید دوره: {toPersianDigits(sched.nextDueDate)}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenPrefilledTask({
                                title: `سرویس دوره‌ای: ${sched.title}`,
                                category: 'تعمیرات و تأسیسات',
                                dueDate: sched.nextDueDate || getTodayPersian().str,
                                priority: 'medium',
                              })
                            }
                            className="w-full py-1.5 rounded-lg bg-white border border-amber-200 hover:bg-amber-50 text-amber-900 text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            + واگذاری انجام سرویس
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>

              {/* Unpaid Utility Bills */}
              <div className="p-4 rounded-2xl bg-white border border-stone-300/80 shadow-xs space-y-3">
                <div className="flex items-center justify-between pb-2.5 border-b border-stone-100">
                  <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                    <Zap className="w-4 h-4 text-rose-600" />
                    <span>قبوض منتظر پرداخت ({toPersianDigits(unpaidUtilities.length)})</span>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('services')}
                      className="flex items-center gap-1 text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
                    >
                      <span>بخش قبوض</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {unpaidUtilities.length === 0 ? (
                    <div className="text-[11px] text-stone-400 py-4 text-center">همه قبوض تسویه شده‌اند</div>
                  ) : (
                    unpaidUtilities.map((bill) => (
                      <div
                        key={bill.id}
                        className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1.5 text-xs"
                      >
                        <div className="font-semibold text-stone-900">{bill.title}</div>
                        <div className="text-[11px] text-stone-500 tabular-nums">
                          {formatCurrency(bill.billAmount)} · مهلت: {toPersianDigits(bill.dueDate)}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenPrefilledTask({
                              title: `پرداخت ${bill.title} (${formatCurrency(bill.billAmount)})`,
                              category: 'قبوض و امور اداری',
                              dueDate: bill.dueDate || getTodayPersian().str,
                              priority: 'high',
                            })
                          }
                          className="w-full py-1.5 rounded-lg bg-white border border-amber-200 hover:bg-amber-50 text-amber-900 text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          + واگذاری پرداخت قبض
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>

      {/* Search & Filters Bar */}
      <div className="p-4 rounded-xl bg-white border border-stone-300/80 shadow-xs space-y-3 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجوی عنوان وظیفه یا مسئول..."
              className="w-full pr-8 pl-3 py-2 text-xs border border-stone-200 rounded-lg bg-stone-50/70 focus:bg-white focus:outline-hidden focus:border-amber-600"
            />
          </div>

          <div>
            <select
              value={filterMemberId}
              onChange={(e) => setFilterMemberId(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-stone-50/70 text-stone-800 cursor-pointer"
            >
              <option value="all">همه اعضای خانه (مسئول)</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.relation})
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-stone-50/70 text-stone-800 cursor-pointer"
            >
              <option value="all">همه دسته‌بندی‌ها</option>
              {taskCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-stone-100">
          <span className="text-[11px] text-stone-500 tabular-nums">
            {viewTab === 'active'
              ? `نمایش ${toPersianDigits(filteredTasks.length)} از ${toPersianDigits(pendingTasks.length)} وظیفه فعال`
              : `نمایش ${toPersianDigits(filteredTasks.length)} از ${toPersianDigits(completedTasks.length)} کار تکمیل‌شده`}
          </span>
          {selectedTaskIds.length > 0 && (
            <button
              type="button"
              onClick={() => openCourierWithLists(selectedTaskIds, [], [])}
              className="hy-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>ارسال {toPersianDigits(selectedTaskIds.length)} مورد به پیام‌رسان</span>
            </button>
          )}
        </div>
      </div>

      {/* Connected Shopping & Supermarket Bridge Banner when filtering Shopping category */}
      {(filterCategory.includes('خرید') || filterCategory.includes('سوپرمارکت')) && (
        <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50/70 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-amber-950">
              <ShoppingCart className="w-4 h-4 text-amber-800" />
              <span>
                اتصال مستقیم دسته «{filterCategory}» به بخش خرید خانه ({toPersianDigits(pendingShopping.length)} قلم در صف خرید)
              </span>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('shopping')}
                className="hy-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                <span>مدیریت کامل لیست خرید و انبارک</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {pendingShopping.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {pendingShopping.slice(0, 8).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onNavigate?.('shopping', { itemId: s.id, itemTitle: s.title })}
                  className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-stone-800 hover:border-amber-500 text-[11px] font-medium cursor-pointer transition-colors"
                >
                  {s.title} ({toPersianDigits(s.quantity)} {s.unit})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tasks List */}
      <div className="space-y-2.5">
        {filteredTasks.length === 0 ? (
          <div className="p-10 text-center rounded-2xl bg-white border border-stone-300/80 text-stone-400 text-xs space-y-3">
            {viewTab === 'archive' ? (
              <>
                <Archive className="w-9 h-9 mx-auto text-stone-300" />
                <div className="font-semibold text-stone-600">
                  هنوز هیچ کاری در آرشیو کارهای انجام شده ثبت نشده است.
                </div>
                <p className="text-[11px] text-stone-400">
                  پس از زدن دکمه «انجام شد» روی هر وظیفه، به‌صورت خودکار به این بخش منتقل می‌شود.
                </p>
              </>
            ) : (
              <>
                <ClipboardList className="w-9 h-9 mx-auto text-stone-300" />
                <div className="font-semibold text-stone-600">
                  هیچ وظیفه فعالی برای این فیلتر وجود ندارد.
                </div>
                <button
                  type="button"
                  onClick={handleOpenAddTask}
                  className="hy-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>ثبت وظیفه جدید</span>
                </button>
              </>
            )}
          </div>
        ) : (
          filteredTasks.map((task) => {
            const isSelectedForCourier = selectedTaskIds.includes(task.id);
            const catColor =
              taskCategoryColors[task.category || ''] ||
              DEFAULT_TASK_CATEGORY_COLORS[task.category || ''] ||
              '#b45309';
            const userCanComplete = canUserCompleteTask(task, {
              memberId: currentMemberId,
              userName: activeUserName,
            });

            return (
              <div
                key={task.id}
                id={`hy-task-${task.id}`}
                className={`p-4 rounded-xl border bg-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                  highlightedTaskId === task.id
                    ? 'border-[var(--hy-primary)] ring-2 ring-[var(--hy-primary)]/40 bg-amber-50/30'
                    : isSelectedForCourier
                      ? 'border-amber-500 ring-1 ring-amber-200'
                      : task.isCompleted
                        ? 'border-emerald-200 bg-emerald-50/20'
                        : 'border-stone-300/80 hover:border-stone-400'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => toggleTaskSelection(task.id)}
                    className="mt-0.5 text-stone-400 hover:text-amber-800 cursor-pointer shrink-0"
                    title="انتخاب برای ارسال در پیام‌رسان"
                  >
                    {isSelectedForCourier ? (
                      <CheckSquare className="w-4 h-4 text-amber-800" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: catColor }}
                      />
                      <h4
                        className={`text-sm font-semibold ${
                          task.isCompleted ? 'text-stone-600' : 'text-stone-900'
                        }`}
                      >
                        {task.title}
                      </h4>
                      {task.priority === 'high' && !task.isCompleted && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-bold border border-rose-200">
                          فوری
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-stone-500">
                      <span>
                        مسئول:{' '}
                        <strong className="text-stone-700 font-medium">
                          {task.assignedToMemberName}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">مهلت: {toPersianDigits(task.dueDate)}</span>
                      {task.category && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-stone-700">{task.category}</span>
                        </>
                      )}
                      {task.completedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-medium tabular-nums">
                            تکمیل‌شده در {toPersianDigits(task.completedAt)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                  {onNavigate &&
                    (task.category?.includes('خرید') || task.category?.includes('سوپرمارکت')) && (
                      <button
                        type="button"
                        onClick={() => onNavigate('shopping', { itemTitle: task.title })}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-semibold cursor-pointer transition-colors"
                      >
                        <ShoppingCart className="w-3 h-3" />
                        <span>مشاهده در بخش خرید</span>
                      </button>
                    )}
                  {!task.isCompleted ? (
                    userCanComplete ? (
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>انجام شد</span>
                      </button>
                    ) : (
                      <span
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-stone-50 text-stone-500 text-[11px] font-medium"
                        title={`تکمیل این وظیفه فقط توسط مسئول آن (${task.assignedToMemberName}) مجاز است`}
                      >
                        <Lock className="w-3 h-3 text-stone-400" />
                        <span>مسئول: {task.assignedToMemberName}</span>
                      </span>
                    )
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-bold">
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>انجام‌شده</span>
                      </span>
                      {(isAdminOrOwner || userCanComplete) && (
                        <button
                          type="button"
                          onClick={() => onToggleTask(task.id)}
                          className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-stone-600 text-[11px] font-medium cursor-pointer"
                        >
                          بازگردانی به فعال
                        </button>
                      )}
                    </div>
                  )}

                  {isAdminOrOwner && (
                    <button
                      type="button"
                      onClick={() => handleOpenEditTask(task)}
                      className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                      title="ویرایش وظیفه"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setCourierRecipient(task.assignedToMemberName);
                      openCourierWithLists([task.id], [], []);
                    }}
                    className="p-2 text-stone-500 hover:text-amber-900 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
                    title="اشتراک‌گذاری در پیام‌رسان"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>

                  {isAdminOrOwner && (
                    <button
                      type="button"
                      onClick={() => setTaskToDelete(task)}
                      className="p-2 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="حذف وظیفه"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
        </>
      )}
        </motion.div>
      </AnimatePresence>

      {/* Add / Edit Task Modal */}
      {isTaskModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsTaskModalOpen(false);
            setEditingTask(null);
          }}
          title={editingTask ? 'ویرایش وظیفه خانه' : 'تعریف و واگذاری وظیفه جدید'}
          description="پس از ثبت، برای اعضای این خانه اعلان ارسال می‌شود."
          maxWidth="md"
        >
          <form onSubmit={handleTaskSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                عنوان وظیفه <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                onFocus={() => setFocusedField('taskTitle')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'taskTitle' ? '' : 'مثال: خرید شوینده، سرویس پکیج'}
                value={taskForm.title || ''}
                onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg focus:outline-hidden focus:border-stone-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  دسته‌بندی وظیفه
                </label>
                <select
                  value={taskForm.category}
                  onChange={(e) => setTaskForm({ ...taskForm, category: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white cursor-pointer"
                >
                  {taskCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  مسئول انجام کار
                </label>
                <select
                  value={taskForm.assignedToMemberId || 'all'}
                  onChange={(e) =>
                    setTaskForm({ ...taskForm, assignedToMemberId: e.target.value })
                  }
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white cursor-pointer"
                >
                  <option value="all">همه اعضای خانواده</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.relation})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <PersianDatePicker
                  label="تاریخ سررسید"
                  required
                  value={taskForm.dueDate || getTodayPersian().str}
                  onChange={(val) => setTaskForm({ ...taskForm, dueDate: val })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  اولویت انجام
                </label>
                <select
                  value={taskForm.priority}
                  onChange={(e) =>
                    setTaskForm({ ...taskForm, priority: e.target.value as PriorityLevel })
                  }
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg bg-white cursor-pointer"
                >
                  <option value="low">عادی (پایین)</option>
                  <option value="medium">متوسط</option>
                  <option value="high">فوری و مهم</option>
                </select>
              </div>
            </div>

            {!editingTask &&
              onAddShoppingItem &&
              (taskForm.category?.includes('خرید') || taskForm.category?.includes('سوپرمارکت')) && (
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5 text-xs">
                  <label className="flex items-center gap-2 font-semibold text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncTaskToShopping}
                      onChange={(e) => setSyncTaskToShopping(e.target.checked)}
                      className="rounded accent-amber-700"
                    />
                    <span>افزودن هم‌زمان این مورد به صف «لیست خرید خانه»</span>
                  </label>
                  {syncTaskToShopping && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-amber-900 mb-1">مقدار / تعداد</label>
                        <input
                          type="number"
                          min={1}
                          value={shopSyncQuantity}
                          onChange={(e) => setShopSyncQuantity(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full px-2.5 py-1.5 text-xs border border-amber-200 rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-amber-900 mb-1">واحد</label>
                        <input
                          type="text"
                          value={shopSyncUnit}
                          onChange={(e) => setShopSyncUnit(e.target.value)}
                          placeholder="عدد / کیلو / بسته"
                          className="w-full px-2.5 py-1.5 text-xs border border-amber-200 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-stone-100">
              <button
                type="button"
                onClick={() => {
                  setIsTaskModalOpen(false);
                  setEditingTask(null);
                }}
                className="px-4 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => saveOrCreateTask(true)}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{editingTask ? 'ذخیره و ارسال در پیام‌رسان' : 'ثبت و ارسال در پیام‌رسان'}</span>
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-lg cursor-pointer"
              >
                {editingTask ? 'ذخیره تغییرات' : 'ثبت وظیفه'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Task Category & Color Manager Modal */}
      {isCategoryManagerOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsCategoryManagerOpen(false)}
          title="دسته‌بندی‌ها و رنگ‌بندی وظایف"
          description="افزودن، حذف و انتخاب رنگ دلخواه برای هر دسته از وظایف"
          maxWidth="md"
        >
          <div className="space-y-4">
            <form onSubmit={handleAddCategory} className="flex gap-2">
              <input
                type="text"
                onFocus={() => setFocusedField('newCatInput')}
                onBlur={() => setFocusedField(null)}
                placeholder={focusedField === 'newCatInput' ? '' : 'نام دسته‌بندی جدید'}
                value={newCatInput}
                onChange={(e) => setNewCatInput(e.target.value)}
                className="grow px-3 py-1.5 text-xs border border-stone-200 rounded-lg focus:outline-hidden"
              />
              <button
                type="submit"
                className="hy-btn-primary px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer shrink-0"
              >
                افزودن
              </button>
            </form>

            <div className="space-y-2.5 max-h-72 overflow-y-auto divide-y divide-stone-100">
              {taskCategories.map((cat) => {
                const currentColor =
                  taskCategoryColors[cat] || DEFAULT_TASK_CATEGORY_COLORS[cat] || '#b45309';
                return (
                  <div key={cat} className="pt-2.5 first:pt-0 space-y-2">
                    <div className="flex items-center justify-between text-xs text-stone-800">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: currentColor }}
                        />
                        <span className="font-semibold">{cat}</span>
                      </div>
                      {taskCategories.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat)}
                          className="p-1 text-stone-400 hover:text-rose-600 rounded cursor-pointer"
                          title="حذف دسته‌بندی"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {CATEGORY_COLOR_PALETTE.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => handlePickCategoryColor(cat, swatch.hex)}
                          title={swatch.labelFa}
                          className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                            currentColor === swatch.hex
                              ? 'ring-2 ring-offset-1 ring-stone-900 scale-110'
                              : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setIsCategoryManagerOpen(false)}
                className="px-4 py-2 text-xs font-medium text-stone-700 bg-stone-100 rounded-lg cursor-pointer"
              >
                بستن
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Messenger Dispatch Modal */}
      {isCourierModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsCourierModalOpen(false)}
          title="ارسال برنامه و لیست‌ها در پیام‌رسان"
          description="موارد مورد نظر را انتخاب کنید و متن آماده را در تلگرام، بله یا واتساپ ارسال نمایید."
          maxWidth="2xl"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  مخاطب یا گیرنده پیام
                </label>
                <select
                  value={courierRecipient}
                  onChange={(e) => setCourierRecipient(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white cursor-pointer"
                >
                  <option value="همه اعضای خانواده">همه اعضای خانواده</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name} ({m.relation})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  یادداشت کوتاه (اختیاری)
                </label>
                <input
                  type="text"
                  value={courierNote}
                  onChange={(e) => setCourierNote(e.target.value)}
                  onFocus={() => setFocusedField('courierNote')}
                  onBlur={() => setFocusedField(null)}
                  placeholder={focusedField === 'courierNote' ? '' : 'توضیح کوتاه...'}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {/* Tasks Selection */}
              <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/60 space-y-2">
                <div className="flex items-center justify-between font-bold text-stone-800">
                  <span className="flex items-center gap-1.5">
                    <ListChecks className="w-3.5 h-3.5 text-amber-800" />
                    <span>وظایف ({toPersianDigits(selectedTaskIds.length)})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedTaskIds(
                        selectedTaskIds.length === tasks.length ? [] : tasks.map((t) => t.id)
                      )
                    }
                    className="text-[10px] text-amber-800 hover:underline cursor-pointer"
                  >
                    {selectedTaskIds.length === tasks.length ? 'لغو همه' : 'انتخاب همه'}
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {tasks.length === 0 ? (
                    <div className="text-[11px] text-stone-400 py-2">وظیفه‌ای ثبت نشده</div>
                  ) : (
                    tasks.map((t) => (
                      <label
                        key={t.id}
                        className="flex items-start gap-2 p-1.5 rounded-lg hover:bg-white cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedTaskIds.includes(t.id)}
                          onChange={() => toggleTaskSelection(t.id)}
                          className="mt-0.5 rounded border-stone-300 accent-amber-800"
                        />
                        <span className="text-[11px] text-stone-700 leading-snug">{t.title}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              {/* Shopping Selection */}
              <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/60 space-y-2">
                <div className="flex items-center justify-between font-bold text-stone-800">
                  <span className="flex items-center gap-1.5">
                    <ShoppingCart className="w-3.5 h-3.5 text-emerald-700" />
                    <span>لیست خرید ({toPersianDigits(selectedShoppingIds.length)})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedShoppingIds(
                        selectedShoppingIds.length === pendingShopping.length
                          ? []
                          : pendingShopping.map((s) => s.id)
                      )
                    }
                    className="text-[10px] text-amber-800 hover:underline cursor-pointer"
                  >
                    {selectedShoppingIds.length === pendingShopping.length ? 'لغو همه' : 'در انتظارها'}
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {pendingShopping.length === 0 ? (
                    <div className="text-[11px] text-stone-400 py-2">لیست خرید در انتظار خالی است</div>
                  ) : (
                    pendingShopping.map((s) => (
                      <label
                        key={s.id}
                        className="flex items-start gap-2 p-1.5 rounded-lg hover:bg-white cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedShoppingIds.includes(s.id)}
                          onChange={() => toggleShoppingSelection(s.id)}
                          className="mt-0.5 rounded border-stone-300 accent-amber-800"
                        />
                        <span className="text-[11px] text-stone-700 leading-snug">
                          {s.title} ({toPersianDigits(s.quantity)} {s.unit})
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              {/* Bills Selection */}
              <div className="p-3 rounded-xl border border-stone-200 bg-stone-50/60 space-y-2">
                <div className="flex items-center justify-between font-bold text-stone-800">
                  <span className="flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-rose-600" />
                    <span>قبوض ({toPersianDigits(selectedUtilityIds.length)})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedUtilityIds(
                        selectedUtilityIds.length === unpaidUtilities.length
                          ? []
                          : unpaidUtilities.map((u) => u.id)
                      )
                    }
                    className="text-[10px] text-amber-800 hover:underline cursor-pointer"
                  >
                    {selectedUtilityIds.length === unpaidUtilities.length ? 'لغو همه' : 'همه سررسیدها'}
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {unpaidUtilities.length === 0 ? (
                    <div className="text-[11px] text-stone-400 py-2">قبض پرداخت‌نشده ندارید</div>
                  ) : (
                    unpaidUtilities.map((u) => (
                      <label
                        key={u.id}
                        className="flex items-start gap-2 p-1.5 rounded-lg hover:bg-white cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedUtilityIds.includes(u.id)}
                          onChange={() => toggleUtilitySelection(u.id)}
                          className="mt-0.5 rounded border-stone-300 accent-amber-800"
                        />
                        <span className="text-[11px] text-stone-700 leading-snug">
                          {u.title} ({toPersianDigits(u.dueDate)})
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Unified Preview */}
            <div>
              <div className="flex items-center justify-between text-[11px] text-stone-500 mb-1">
                <span>پیش‌نمایش پیام:</span>
                <span className="font-semibold text-amber-900">
                  تعداد کل موارد: {toPersianDigits(totalCourierSelectedCount)}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-xs whitespace-pre-wrap text-stone-800 leading-relaxed max-h-40 overflow-y-auto">
                {courierMessage}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <a
                href={messengerLinks.telegram}
                target="_blank"
                rel="noreferrer"
                onClick={() => {
                  copyMessengerText(courierMessage);
                  setShareCopiedToast(true);
                  setTimeout(() => setShareCopiedToast(false), 3000);
                }}
                className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-semibold transition-colors"
              >
                <span>تلگرام</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <a
                href={messengerLinks.bale}
                target="_blank"
                rel="noreferrer"
                onClick={() => {
                  copyMessengerText(courierMessage);
                  setShareCopiedToast(true);
                  setTimeout(() => setShareCopiedToast(false), 3000);
                }}
                className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold transition-colors"
              >
                <span>بله (Bale)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <a
                href={messengerLinks.whatsapp}
                target="_blank"
                rel="noreferrer"
                onClick={() => {
                  copyMessengerText(courierMessage);
                  setShareCopiedToast(true);
                  setTimeout(() => setShareCopiedToast(false), 3000);
                }}
                className="flex items-center justify-center gap-2 p-2.5 rounded-xl border border-green-200 bg-green-50 hover:bg-green-100 text-green-900 text-xs font-semibold transition-colors"
              >
                <span>واتساپ</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <button
              type="button"
              onClick={handleCopyCourierMessage}
              className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-stone-500" />
              <span>{shareCopiedToast ? 'متن با موفقیت کپی شد — در پیام‌رسان Paste کنید ✓' : 'کپی متن پیام'}</span>
            </button>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setIsCourierModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-lg cursor-pointer"
              >
                بستن
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Confirm Task Delete */}
      {taskToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setTaskToDelete(null)}
          onConfirm={() => {
            onDeleteTask(taskToDelete.id);
            setTaskToDelete(null);
          }}
          title="حذف وظیفه"
          message={`آیا از حذف وظیفه «${taskToDelete.title}» اطمینان دارید؟`}
        />
      )}
    </div>
  );
};
