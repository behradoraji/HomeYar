import React, { useState, useEffect } from 'react';
import {
  FamilyMember,
  InventoryItem,
  MaintenanceIssue,
  NavigationModule,
  PeriodicMaintenanceSchedule,
  ShoppingItem,
  TaskItem,
  UserRole,
  UtilityService,
} from '../../types';
import { ScannedPurchaseEntry } from '../../services/storageService';
import { TasksModule } from './TasksModule';
import { ShoppingModule } from './ShoppingModule';
import { toPersianDigits } from '../../utils/formatters';
import { ListTodo, ShoppingCart, Boxes, CheckCircle2 } from 'lucide-react';

interface UnifiedTasksShoppingModuleProps {
  initialArea?: 'tasks' | 'shopping';
  homeId: string;
  homeName?: string;
  members: FamilyMember[];
  tasks: TaskItem[];
  shoppingItems: ShoppingItem[];
  inventoryItems: InventoryItem[];
  utilities?: UtilityService[];
  maintenanceIssues?: MaintenanceIssue[];
  schedules?: PeriodicMaintenanceSchedule[];
  currentUserRole?: UserRole;
  currentMemberId?: string;
  currentUserName?: string;
  onNavigate?: (mod: NavigationModule) => void;
  // Task handlers
  onAddTask: (task: Omit<TaskItem, 'id'>) => TaskItem | void;
  onUpdateTask: (task: TaskItem) => void;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  // Shopping & Inventory handlers
  onAddShoppingItem: (
    item: Omit<ShoppingItem, 'id'>,
    options?: { suppressNotification?: boolean }
  ) => void;
  onAddShoppingBatch?: (
    listGroup: string,
    items: Array<Omit<ShoppingItem, 'id' | 'homeId'>>,
    options?: { suppressNotification?: boolean }
  ) => ShoppingItem[] | void;
  onUpdateShoppingItem: (item: ShoppingItem) => void;
  onReassignRecipient?: (
    itemIds: string[],
    recipient: { memberId?: string; memberName?: string }
  ) => void;
  onSendShoppingList?: (payload: {
    recipientName: string;
    recipientMemberId?: string;
    listTitle: string;
    items: ShoppingItem[];
    note?: string;
  }) => void;
  onPurchaseShoppingItem: (
    itemId: string,
    actualPrice: number,
    addToInventory: boolean,
    inventoryMeta?: {
      minThreshold?: number;
      location?: string;
      warehouseId?: string;
      quantity?: number;
      unit?: string;
    }
  ) => void;
  onBatchRecordScanned?: (
    entries: ScannedPurchaseEntry[],
    options: {
      purchaseDate: string;
      addToInventory: boolean;
      recordExpenseTransaction: boolean;
      storeName?: string;
      warehouseId?: string;
    }
  ) => void;
  onTogglePurchased: (itemId: string) => void;
  onDeleteShoppingItem: (itemId: string) => void;
  onAddInventoryItem: (item: Omit<InventoryItem, 'id'>) => void;
  onUpdateInventoryItem: (item: InventoryItem) => void;
  onUpdateInventoryQty: (itemId: string, delta: number) => void;
  onDeleteInventoryItem: (itemId: string) => void;
}

export const UnifiedTasksShoppingModule: React.FC<UnifiedTasksShoppingModuleProps> = ({
  initialArea = 'tasks',
  homeId,
  homeName = 'خانه‌یار',
  members,
  tasks,
  shoppingItems,
  inventoryItems,
  utilities = [],
  maintenanceIssues = [],
  schedules = [],
  currentUserRole = 'owner',
  currentMemberId,
  currentUserName,
  onNavigate,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
  onAddShoppingItem,
  onAddShoppingBatch,
  onUpdateShoppingItem,
  onReassignRecipient,
  onSendShoppingList,
  onPurchaseShoppingItem,
  onBatchRecordScanned,
  onTogglePurchased,
  onDeleteShoppingItem,
  onAddInventoryItem,
  onUpdateInventoryItem,
  onUpdateInventoryQty,
  onDeleteInventoryItem,
}) => {
  const [activeArea, setActiveArea] = useState<'tasks' | 'shopping'>(initialArea);

  useEffect(() => {
    setActiveArea(initialArea);
  }, [initialArea]);

  const openTasksCount = tasks.filter((t) => !t.isCompleted).length;
  const completedTasksCount = tasks.filter((t) => t.isCompleted).length;
  const pendingShoppingCount = shoppingItems.filter((s) => !s.isPurchased).length;
  const lowStockCount = inventoryItems.filter((i) => i.quantity <= i.minThreshold).length;

  return (
    <div className="space-y-5">
      {/* Unified Hub Top Switcher + Live Metrics Strip */}
      <div className="hy-card p-4 sm:p-5 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 p-1 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
          <button
            type="button"
            onClick={() => setActiveArea('tasks')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeArea === 'tasks'
                ? 'hy-btn-primary shadow-xs'
                : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
            }`}
          >
            <ListTodo className="w-4 h-4" />
            <span>وظایف و کارهای خانه</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-black/10 tabular-nums">
              {toPersianDigits(openTasksCount)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveArea('shopping')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeArea === 'shopping'
                ? 'hy-btn-primary shadow-xs'
                : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
            }`}
          >
            <ShoppingCart className="w-4 h-4" />
            <span>خرید، اسکن فاکتور و انبارک</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-black/10 tabular-nums">
              {toPersianDigits(pendingShoppingCount)}
            </span>
          </button>
        </div>

        {/* Compact Summary Metrics Strip */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5 text-[var(--hy-text-muted)]">
            <ListTodo className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
            <span>وظایف باز:</span>
            <strong className="text-[var(--hy-text)] tabular-nums">
              {toPersianDigits(openTasksCount)}
            </strong>
          </div>
          <span aria-hidden="true" className="text-[var(--hy-border-strong)]">·</span>
          <div className="flex items-center gap-1.5 text-[var(--hy-text-muted)]">
            <ShoppingCart className="w-3.5 h-3.5 text-[var(--hy-secondary)]" />
            <span>در انتظار خرید:</span>
            <strong className="text-[var(--hy-text)] tabular-nums">
              {toPersianDigits(pendingShoppingCount)}
            </strong>
          </div>
          <span aria-hidden="true" className="text-[var(--hy-border-strong)]">·</span>
          <div className="flex items-center gap-1.5 text-[var(--hy-text-muted)]">
            <Boxes className="w-3.5 h-3.5 text-amber-600" />
            <span>کمبود انبارک:</span>
            <strong className="text-[var(--hy-text)] tabular-nums">
              {toPersianDigits(lowStockCount)}
            </strong>
          </div>
          <span aria-hidden="true" className="text-[var(--hy-border-strong)] hidden sm:inline">·</span>
          <div className="hidden sm:flex items-center gap-1.5 text-[var(--hy-text-muted)]">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>آرشیو وظایف:</span>
            <strong className="text-[var(--hy-text)] tabular-nums">
              {toPersianDigits(completedTasksCount)}
            </strong>
          </div>
        </div>
      </div>

      {/* Active Unified Area Content */}
      {activeArea === 'tasks' ? (
        <TasksModule
          homeId={homeId}
          members={members}
          tasks={tasks}
          shoppingItems={shoppingItems}
          utilities={utilities}
          maintenanceIssues={maintenanceIssues}
          schedules={schedules}
          currentUserRole={currentUserRole}
          currentMemberId={currentMemberId}
          currentUserName={currentUserName}
          homeName={homeName}
          onNavigate={(mod) => {
            if (mod === 'shopping') {
              setActiveArea('shopping');
            } else {
              onNavigate?.(mod);
            }
          }}
          onAddTask={onAddTask}
          onUpdateTask={onUpdateTask}
          onToggleTask={onToggleTask}
          onDeleteTask={onDeleteTask}
        />
      ) : (
        <ShoppingModule
          homeId={homeId}
          homeName={homeName}
          currentUserRole={currentUserRole}
          shoppingItems={shoppingItems}
          inventoryItems={inventoryItems}
          familyMembers={members}
          onAddShoppingItem={onAddShoppingItem}
          onAddShoppingBatch={onAddShoppingBatch}
          onUpdateShoppingItem={onUpdateShoppingItem}
          onReassignRecipient={onReassignRecipient}
          onSendShoppingList={onSendShoppingList}
          onPurchaseShoppingItem={onPurchaseShoppingItem}
          onBatchRecordScanned={onBatchRecordScanned}
          onTogglePurchased={onTogglePurchased}
          onDeleteShoppingItem={onDeleteShoppingItem}
          onAddInventoryItem={onAddInventoryItem}
          onUpdateInventoryItem={onUpdateInventoryItem}
          onUpdateInventoryQty={onUpdateInventoryQty}
          onDeleteInventoryItem={onDeleteInventoryItem}
        />
      )}
    </div>
  );
};
