import React, { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ShoppingItem,
  InventoryItem,
  ShoppingCategory,
  PriorityLevel,
  FamilyMember,
  Warehouse,
  UserRole,
  NavigationDeepLink,
} from '../../types';
import {
  ScannedPurchaseEntry,
  getWarehousesByHome,
  addWarehouse,
  updateWarehouse,
  deleteWarehouse,
  getCategoryColorsByHome,
  setCategoryColor,
} from '../../services/storageService';
import { callAuthenticatedAiEndpoint } from '../../services/aiApiService';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import { getTodayPersian } from '../../utils/persianDate';
import {
  CATEGORY_COLOR_PALETTE,
  DEFAULT_SHOPPING_CATEGORY_COLORS,
} from '../../utils/theme';
import { buildMessengerLinks, copyMessengerText } from '../../utils/messengers';
import {
  ShoppingCart,
  Boxes,
  Plus,
  AlertTriangle,
  Trash2,
  Minus,
  Edit2,
  ScanLine,
  Camera,
  Upload,
  Loader2,
  Sparkles,
  X,
  Palette,
  ListChecks,
  Send,
  Bell,
  Copy,
  ExternalLink,
  CheckSquare,
  Square,
  Check,
  Archive,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CurrencyInput } from '../common/CurrencyInput';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { CameraCaptureModal } from '../common/CameraCaptureModal';

interface ShoppingModuleProps {
  homeId: string;
  homeName?: string;
  currentUserRole?: UserRole;
  shoppingItems: ShoppingItem[];
  inventoryItems: InventoryItem[];
  familyMembers: FamilyMember[];
  focusTarget?: NavigationDeepLink | null;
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

const CATEGORY_LABELS: Record<ShoppingCategory, string> = {
  supermarket: 'مواد غذایی و خواربار',
  produce: 'میوه و سبزیجات تازه',
  cleaning_supplies: 'شوینده و بهداشتی',
  tools_repairs: 'ابزار و ملزومات فنی',
  home_decor: 'لوازم و دکور خانه',
  other: 'سایر اقلام',
};

const UNIT_OPTIONS = [
  'عدد',
  'کیلوگرم',
  'گرم',
  'لیتر',
  'بسته',
  'جعبه',
  'بطری',
  'رول',
  'شانه',
  'قوطی',
  'جفت',
  'سایر',
];

export const ShoppingModule: React.FC<ShoppingModuleProps> = ({
  homeId,
  homeName = 'خانه‌یار',
  currentUserRole = 'owner',
  shoppingItems,
  inventoryItems,
  familyMembers,
  focusTarget,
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
  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';
  const [activeTab, setActiveTab] = useState<'shopping' | 'purchased_archive' | 'inventory'>('shopping');
  const [warehouses, setWarehouses] = useState<Warehouse[]>(() => getWarehousesByHome(homeId));
  const [selectedWarehouseFilter, setSelectedWarehouseFilter] = useState<string>('all');
  const [selectedListGroupFilter, setSelectedListGroupFilter] = useState<string>('all');
  const [selectedInventoryIds, setSelectedInventoryIds] = useState<string[]>([]);
  const [inventoryAddedToast, setInventoryAddedToast] = useState<string | null>(null);
  const [categoryColors, setCategoryColorsState] = useState<Record<string, string>>(() => ({
    ...DEFAULT_SHOPPING_CATEGORY_COLORS,
    ...getCategoryColorsByHome(homeId, 'shopping'),
  }));
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [highlightedShopId, setHighlightedShopId] = useState<string | null>(null);

  useEffect(() => {
    setWarehouses(getWarehousesByHome(homeId));
    setCategoryColorsState({
      ...DEFAULT_SHOPPING_CATEGORY_COLORS,
      ...getCategoryColorsByHome(homeId, 'shopping'),
    });
    setSelectedWarehouseFilter('all');
    setSelectedListGroupFilter('all');
    setSelectedInventoryIds([]);
  }, [homeId]);

  useEffect(() => {
    if (!focusTarget || focusTarget.module !== 'shopping') return;
    const rawId = focusTarget.itemId?.trim();
    const rawTitle = focusTarget.itemTitle
      ?.replace(/^لیست خرید جدید[^:]*:\s*/i, '')
      .replace(/^قلم جدید در لیست خرید:\s*/i, '')
      .trim()
      .toLowerCase();

    const matched =
      (rawId && shoppingItems.find((s) => s.id === rawId)) ||
      (rawTitle &&
        shoppingItems.find((s) => {
          const t = s.title.trim().toLowerCase();
          return t === rawTitle || t.includes(rawTitle) || rawTitle.includes(t);
        })) ||
      null;

    if (!matched) {
      setActiveTab('shopping');
      return;
    }

    setActiveTab(matched.isPurchased ? 'purchased_archive' : 'shopping');
    setSelectedListGroupFilter('all');
    setHighlightedShopId(matched.id);

    const t1 = window.setTimeout(() => {
      document.getElementById(`hy-shop-${matched.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 120);
    const t2 = window.setTimeout(() => setHighlightedShopId(null), 3600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusTarget, shoppingItems]);

  // Modals
  const [isAddShoppingOpen, setIsAddShoppingOpen] = useState(false);
  const [editingShopItem, setEditingShopItem] = useState<ShoppingItem | null>(null);
  const [purchasingItem, setPurchasingItem] = useState<ShoppingItem | null>(null);
  const [isAddInventoryOpen, setIsAddInventoryOpen] = useState(false);
  const [editingInvItem, setEditingInvItem] = useState<InventoryItem | null>(null);
  const [isWarehouseManagerOpen, setIsWarehouseManagerOpen] = useState(false);
  const [isCategoryColorModalOpen, setIsCategoryColorModalOpen] = useState(false);

  // Send Shopping List (Notification + Messengers) Modal State
  const [isSendListModalOpen, setIsSendListModalOpen] = useState(false);
  const [sendRecipientMemberId, setSendRecipientMemberId] = useState<string>(
    familyMembers[0]?.id || 'all'
  );
  const [selectedSendItemIds, setSelectedSendItemIds] = useState<string[]>([]);
  const [sendListTitle, setSendListTitle] = useState('');
  const [sendNote, setSendNote] = useState('');
  const [sendNotifDispatched, setSendNotifDispatched] = useState(false);
  const [sendCopiedToast, setSendCopiedToast] = useState(false);
  const [recipientReassignedNotice, setRecipientReassignedNotice] = useState<string | null>(null);
  const [batchNotifyAssignee, setBatchNotifyAssignee] = useState(true);

  const [itemToDelete, setItemToDelete] = useState<{
    id: string;
    title: string;
    type: 'shop' | 'inv';
  } | null>(null);

  // Warehouse form state
  const [editingWarehouse, setEditingWarehouse] = useState<Warehouse | null>(null);
  const [warehouseForm, setWarehouseForm] = useState({ name: '', description: '' });

  // Purchased List / Receipt Scan Modal State
  interface ScannedRow extends ScannedPurchaseEntry {
    rowId: string;
    selected: boolean;
    unitSelect: string;
    customUnit: string;
    rowNumber?: number;
  }
  interface UnreadableScannedRow {
    rowNumber: number;
    rawText: string;
    reason: string;
  }
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [scanImageDataUrl, setScanImageDataUrl] = useState<string>('');
  const [scanRawText, setScanRawText] = useState<string>('');
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanInfoNote, setScanInfoNote] = useState<string | null>(null);
  const [scannedRows, setScannedRows] = useState<ScannedRow[]>([]);
  const [scanUnreadableRows, setScanUnreadableRows] = useState<UnreadableScannedRow[]>([]);
  const [scanStoreName, setScanStoreName] = useState('');
  const [scanPurchaseDate, setScanPurchaseDate] = useState(getTodayPersian().str);
  const [scanAddToInventory, setScanAddToInventory] = useState(true);
  const [scanRecordExpense, setScanRecordExpense] = useState(true);
  const [scanWarehouseId, setScanWarehouseId] = useState<string>(warehouses[0]?.id || '');
  const [isScanCameraOpen, setIsScanCameraOpen] = useState(false);
  const scanFileInputRef = useRef<HTMLInputElement>(null);

  // Multi-item Shopping Batch Row Interface
  interface BatchShoppingRow {
    rowId: string;
    title: string;
    category: ShoppingCategory;
    quantityText: string;
    unitSelect: string;
    customUnit: string;
  }

  const [batchListGroup, setBatchListGroup] = useState('');
  const [batchAssignedMemberId, setBatchAssignedMemberId] = useState(familyMembers[0]?.id || '');
  const [batchCreatedAt, setBatchCreatedAt] = useState(getTodayPersian().str);
  const [batchRows, setBatchRows] = useState<BatchShoppingRow[]>([
    {
      rowId: 'row_init_1',
      title: '',
      category: 'supermarket',
      quantityText: '',
      unitSelect: 'عدد',
      customUnit: '',
    },
  ]);

  // Single Shopping Edit Form
  const [shopForm, setShopForm] = useState<{
    title: string;
    listGroup: string;
    category: ShoppingCategory;
    quantityText: string;
    unitSelect: string;
    customUnit: string;
    actualPrice: number;
    createdAt: string;
    priority: PriorityLevel;
    assignedMemberId: string;
  }>({
    title: '',
    listGroup: '',
    category: 'supermarket',
    quantityText: '',
    unitSelect: 'عدد',
    customUnit: '',
    actualPrice: 0,
    createdAt: getTodayPersian().str,
    priority: 'normal',
    assignedMemberId: familyMembers[0]?.id || '',
  });

  // Purchase Confirmation Form
  const [purchaseForm, setPurchaseForm] = useState<{
    actualPrice: number;
    quantityText: string;
    unitSelect: string;
    customUnit: string;
    addToInventory: boolean;
    minThresholdText: string;
    warehouseId: string;
    location: string;
  }>({
    actualPrice: 0,
    quantityText: '',
    unitSelect: 'عدد',
    customUnit: '',
    addToInventory: true,
    minThresholdText: '',
    warehouseId: warehouses[0]?.id || '',
    location: '',
  });

  // Inventory Add/Edit Form (numeric inputs stored as string so unentered defaults show only as placeholders)
  const [invForm, setInvForm] = useState<{
    title: string;
    category: string;
    quantityText: string;
    minThresholdText: string;
    unitSelect: string;
    customUnit: string;
    warehouseId: string;
    location: string;
    buyerMemberId: string;
  }>({
    title: '',
    category: 'شوینده و بهداشتی',
    quantityText: '',
    minThresholdText: '',
    unitSelect: 'عدد',
    customUnit: '',
    warehouseId: warehouses[0]?.id || '',
    location: '',
    buyerMemberId: '',
  });

  const resolveUnit = (unitSelect: string, customUnit: string) =>
    unitSelect === 'سایر' ? customUnit.trim() || 'عدد' : unitSelect;

  const splitUnit = (unit: string) => {
    if (UNIT_OPTIONS.includes(unit) && unit !== 'سایر') {
      return { unitSelect: unit, customUnit: '' };
    }
    return { unitSelect: 'سایر', customUnit: unit };
  };

  const handleOpenAddShopping = () => {
    setEditingShopItem(null);
    setBatchListGroup('');
    setBatchAssignedMemberId(familyMembers[0]?.id || '');
    setBatchCreatedAt(getTodayPersian().str);
    setBatchNotifyAssignee(true);
    setBatchRows([
      {
        rowId: `row_${Date.now()}_0`,
        title: '',
        category: 'supermarket',
        quantityText: '',
        unitSelect: 'عدد',
        customUnit: '',
      },
    ]);
    setIsAddShoppingOpen(true);
  };

  const handleOpenEditShopping = (item: ShoppingItem) => {
    const { unitSelect, customUnit } = splitUnit(item.unit || 'عدد');
    setEditingShopItem(item);
    setShopForm({
      title: item.title,
      listGroup: item.listGroup || '',
      category: item.category,
      quantityText: String(item.quantity || 1),
      unitSelect,
      customUnit,
      actualPrice: item.actualPrice ?? item.estimatedPrice ?? 0,
      createdAt: item.createdAt || getTodayPersian().str,
      priority: item.priority,
      assignedMemberId: item.assignedMemberId || '',
    });
  };

  const submitBatchShopping = (openSendModalAfter: boolean) => {
    const validRows = batchRows.filter((r) => r.title.trim());
    if (validRows.length === 0) return;

    const assigned = familyMembers.find((m) => m.id === batchAssignedMemberId);
    const createdDate = batchCreatedAt || getTodayPersian().str;
    const resolvedListName = batchListGroup.trim();

    const prepared = validRows.map((row) => ({
      title: row.title.trim(),
      category: row.category,
      quantity: Math.max(0.1, Number(row.quantityText) || 1),
      unit: resolveUnit(row.unitSelect, row.customUnit),
      estimatedPrice: 0,
      createdAt: createdDate,
      isPurchased: false,
      priority: 'normal' as PriorityLevel,
      assignedMemberId: batchAssignedMemberId || undefined,
      assignedMemberName: assigned?.name,
      listGroup: resolvedListName || undefined,
    }));

    let createdItems: ShoppingItem[] = [];
    if (onAddShoppingBatch && prepared.length > 1) {
      const res = onAddShoppingBatch(resolvedListName, prepared, {
        suppressNotification: batchNotifyAssignee,
      });
      if (Array.isArray(res)) {
        createdItems = res;
      }
    } else {
      prepared.forEach((p, idx) => {
        onAddShoppingItem(
          {
            ...p,
            homeId,
          },
          { suppressNotification: batchNotifyAssignee }
        );
        createdItems.push({ ...p, homeId, id: `tmp_send_${Date.now()}_${idx}` });
      });
    }

    if (createdItems.length === 0) {
      createdItems = prepared.map((p, idx) => ({
        ...p,
        homeId,
        id: `tmp_send_${Date.now()}_${idx}`,
      }));
    }

    const recipientLabel = assigned?.name || 'همه اعضای خانواده';
    const listLabel = resolvedListName || `لیست خرید ${createdDate}`;

    if (batchNotifyAssignee && onSendShoppingList) {
      onSendShoppingList({
        recipientName: recipientLabel,
        recipientMemberId: assigned?.id || 'all',
        listTitle: listLabel,
        items: createdItems,
      });
    }

    setIsAddShoppingOpen(false);

    if (openSendModalAfter) {
      setSendRecipientMemberId(assigned?.id || 'all');
      setSendListTitle(listLabel);
      setSendNote('');
      setSendNotifDispatched(batchNotifyAssignee);
      setSelectedSendItemIds(createdItems.map((i) => i.id));
      setIsSendListModalOpen(true);
    }
  };

  const handleSaveBatchShopping = (e: React.FormEvent) => {
    e.preventDefault();
    submitBatchShopping(false);
  };

  const handleSaveShoppingEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingShopItem || !shopForm.title.trim()) return;

    const assigned = familyMembers.find((m) => m.id === shopForm.assignedMemberId);
    const resolvedUnit = resolveUnit(shopForm.unitSelect, shopForm.customUnit);

    onUpdateShoppingItem({
      ...editingShopItem,
      title: shopForm.title.trim(),
      listGroup: shopForm.listGroup.trim() || undefined,
      category: shopForm.category,
      quantity: Math.max(0.1, Number(shopForm.quantityText) || 1),
      unit: resolvedUnit,
      createdAt: shopForm.createdAt || getTodayPersian().str,
      priority: shopForm.priority,
      assignedMemberId: shopForm.assignedMemberId || undefined,
      assignedMemberName: assigned?.name,
      actualPrice: editingShopItem.isPurchased
        ? Math.max(0, Number(shopForm.actualPrice) || 0)
        : editingShopItem.actualPrice,
      estimatedPrice: editingShopItem.isPurchased
        ? Math.max(0, Number(shopForm.actualPrice) || 0)
        : 0,
    });
    setEditingShopItem(null);
  };

  const handleClickTogglePurchase = (item: ShoppingItem) => {
    if (item.isPurchased) {
      onTogglePurchased(item.id);
    } else {
      const { unitSelect, customUnit } = splitUnit(item.unit || 'عدد');
      setPurchaseForm({
        actualPrice: item.actualPrice || 0,
        quantityText: item.quantity ? String(item.quantity) : '',
        unitSelect,
        customUnit,
        addToInventory: true,
        minThresholdText: '',
        warehouseId: warehouses[0]?.id || '',
        location: '',
      });
      setPurchasingItem(item);
    }
  };

  const handleConfirmPurchase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!purchasingItem) return;
    const resolvedUnit = resolveUnit(purchaseForm.unitSelect, purchaseForm.customUnit);
    const resolvedQty = Math.max(0.1, Number(purchaseForm.quantityText) || purchasingItem.quantity || 1);
    const resolvedThresh = Math.max(1, Number(purchaseForm.minThresholdText) || 1);
    const chosenWh = warehouses.find((w) => w.id === purchaseForm.warehouseId);

    onPurchaseShoppingItem(
      purchasingItem.id,
      Math.max(0, Number(purchaseForm.actualPrice) || 0),
      purchaseForm.addToInventory,
      {
        minThreshold: resolvedThresh,
        warehouseId: chosenWh?.id,
        location: purchaseForm.location.trim() || chosenWh?.name || 'انبارک خانه',
        quantity: resolvedQty,
        unit: resolvedUnit,
      }
    );
    setPurchasingItem(null);
  };

  const handleOpenAddInventory = () => {
    setEditingInvItem(null);
    setInvForm({
      title: '',
      category: 'شوینده و بهداشتی',
      quantityText: '',
      minThresholdText: '',
      unitSelect: 'عدد',
      customUnit: '',
      warehouseId:
        selectedWarehouseFilter !== 'all' ? selectedWarehouseFilter : warehouses[0]?.id || '',
      location: '',
      buyerMemberId: '',
    });
    setIsAddInventoryOpen(true);
  };

  const handleOpenEditInventory = (inv: InventoryItem) => {
    const { unitSelect, customUnit } = splitUnit(inv.unit || 'عدد');
    setEditingInvItem(inv);
    setInvForm({
      title: inv.title,
      category: inv.category,
      quantityText: String(inv.quantity),
      minThresholdText: String(inv.minThreshold),
      unitSelect,
      customUnit,
      warehouseId: inv.warehouseId || warehouses[0]?.id || '',
      location: inv.location,
      buyerMemberId: inv.buyerMemberId || '',
    });
  };

  const handleSaveInventory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invForm.title.trim()) return;

    const qty = Math.max(0, Number(invForm.quantityText) || 0);
    const min = Math.max(1, Number(invForm.minThresholdText) || 1);
    const resolvedUnit = resolveUnit(invForm.unitSelect, invForm.customUnit);
    const selectedWh = warehouses.find((w) => w.id === invForm.warehouseId);
    const resolvedLoc = invForm.location.trim() || selectedWh?.name || 'انبارک خانه';
    const buyerMem = familyMembers.find((m) => m.id === invForm.buyerMemberId);

    if (editingInvItem) {
      onUpdateInventoryItem({
        ...editingInvItem,
        warehouseId: selectedWh?.id,
        title: invForm.title.trim(),
        category: invForm.category.trim() || 'عمومی',
        quantity: qty,
        minThreshold: min,
        unit: resolvedUnit,
        location: resolvedLoc,
        isLowStock: qty <= min,
        buyerMemberId: buyerMem?.id,
        buyerMemberName: buyerMem?.name,
      });
      setEditingInvItem(null);
    } else {
      onAddInventoryItem({
        homeId,
        warehouseId: selectedWh?.id,
        title: invForm.title.trim(),
        category: invForm.category.trim() || 'عمومی',
        quantity: qty,
        minThreshold: min,
        unit: resolvedUnit,
        location: resolvedLoc,
        isLowStock: qty <= min,
        buyerMemberId: buyerMem?.id,
        buyerMemberName: buyerMem?.name,
      });
      setIsAddInventoryOpen(false);
    }
  };

  const handleSaveWarehouse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!warehouseForm.name.trim()) return;
    if (editingWarehouse) {
      updateWarehouse({
        ...editingWarehouse,
        name: warehouseForm.name.trim(),
        description: warehouseForm.description.trim() || undefined,
      });
      setEditingWarehouse(null);
    } else {
      addWarehouse(homeId, warehouseForm.name.trim(), warehouseForm.description.trim());
    }
    setWarehouses(getWarehousesByHome(homeId));
    setWarehouseForm({ name: '', description: '' });
  };

  const handleDeleteWarehouse = (whId: string) => {
    deleteWarehouse(whId);
    setWarehouses(getWarehousesByHome(homeId));
    if (selectedWarehouseFilter === whId) {
      setSelectedWarehouseFilter('all');
    }
  };

  const handleChangeCategoryColor = (catKey: ShoppingCategory, hex: string) => {
    setCategoryColor(homeId, 'shopping', catKey, hex);
    setCategoryColorsState((prev) => ({ ...prev, [catKey]: hex }));
  };

  const parseLocalTextFallback = (
    raw: string
  ): { rows: ScannedRow[]; unreadable: UnreadableScannedRow[] } => {
    const normalizeDigits = (s: string) =>
      s
        .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
        .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
    const pendingList = shoppingItems.filter((s) => !s.isPurchased);
    const lines = raw
      .split(/\r?\n|،|؛/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const rows: ScannedRow[] = [];
    const unreadable: UnreadableScannedRow[] = [];

    lines.forEach((line, idx) => {
      const rowNumber = idx + 1;
      let work = normalizeDigits(line).replace(/تومان|ریال/g, '').trim();
      let price = 0;
      const priceMatch = work.match(/(\d{1,3}(?:,\d{3})+|\d{4,})\s*$/);
      if (priceMatch) {
        price = parseInt(priceMatch[1].replace(/,/g, ''), 10) || 0;
        work = work.slice(0, priceMatch.index).trim();
      }
      let quantity = 1;
      let unit = 'عدد';
      const qMatch = work.match(
        /(\d+(?:\.\d+)?)\s*(کیلوگرم|کیلو|گرم|لیتر|بسته|جعبه|بطری|رول|شانه|قوطی|جفت|عدد)/
      );
      if (qMatch) {
        quantity = parseFloat(qMatch[1]) || 1;
        unit = qMatch[2] === 'کیلو' ? 'کیلوگرم' : qMatch[2];
        work = work.replace(qMatch[0], ' ').trim();
      }
      const title = work.replace(/^[-•*\d.)\s]+/, '').trim();
      if (!title || title.length < 2 || /^[؟?!.\-_*#\s\d]+$/.test(title)) {
        unreadable.push({
          rowNumber,
          rawText: line,
          reason: 'متن یا نام کالا در این ردیف قابل تشخیص نبود',
        });
        return;
      }

      const lower = title.toLowerCase();
      const matched = pendingList.find((p) => {
        const pt = p.title.trim().toLowerCase();
        return pt === lower || pt.includes(lower) || lower.includes(pt);
      });

      let category: ShoppingCategory = 'supermarket';
      if (/سیب|پرتقال|موز|خیار|گوجه|پیاز|سبزی|میوه|لیمو/.test(lower)) category = 'produce';
      else if (/مایع|پودر|وایتکس|دستمال|شامپو|صابون|قرص|شوینده/.test(lower))
        category = 'cleaning_supplies';
      else if (/لامپ|پیچ|چسب|باتری|فیلتر|ابزار/.test(lower)) category = 'tools_repairs';

      const split = splitUnit(unit);
      rows.push({
        rowId: `scan_row_${Date.now()}_${idx}`,
        rowNumber,
        selected: true,
        title,
        quantity,
        unit,
        unitSelect: split.unitSelect,
        customUnit: split.customUnit,
        price,
        category,
        matchedPendingId: matched?.id,
      });
    });

    return { rows, unreadable };
  };

  const handleOpenScanModal = () => {
    setScanImageDataUrl('');
    setScanRawText('');
    setScanError(null);
    setScanInfoNote(null);
    setScannedRows([]);
    setScanUnreadableRows([]);
    setScanStoreName('');
    setScanPurchaseDate(getTodayPersian().str);
    setScanAddToInventory(true);
    setScanRecordExpense(true);
    setScanWarehouseId(warehouses[0]?.id || '');
    setIsScanModalOpen(true);
  };

  const inFlightScanRef = useRef(false);

  const runScanAnalysis = async (imageUrl: string, rawTxt: string) => {
    if (inFlightScanRef.current) return;
    if (!imageUrl && !rawTxt.trim()) {
      setScanError('لطفاً تصویر فاکتور/لیست را انتخاب کنید یا متن اقلام خریداری‌شده را بنویسید.');
      return;
    }

    inFlightScanRef.current = true;
    setIsScanning(true);
    setScanError(null);
    setScanInfoNote(null);
    setScanUnreadableRows([]);

    try {
      const apiRes = await callAuthenticatedAiEndpoint('/api/shopping/scan-receipt', {
        homeId,
        imageDataUrl: imageUrl || undefined,
        rawText: rawTxt.trim() || undefined,
        pendingItems: pendingShopping.map((p) => ({ id: p.id, title: p.title })),
      });

      if (!apiRes.ok) {
        if (apiRes.status === 401 || apiRes.status === 403 || apiRes.status === 429) {
          setScanError(
            apiRes.error ||
              'در حال حاضر امکان استفاده از اسکنر هوشمند برای این خانه برقرار نیست.'
          );
          if (rawTxt.trim()) {
            const local = parseLocalTextFallback(rawTxt);
            setScannedRows(local.rows);
            setScanUnreadableRows(local.unreadable);
            setScanInfoNote('اقلام به‌صورت آفلاین از متن استخراج شدند (بدون ارسال به هوش مصنوعی).');
          }
          return;
        }
        throw new Error(apiRes.error || 'Server scan failed');
      }

      const data = apiRes.data;
      if (data.storeName) setScanStoreName(data.storeName);
      if (data.purchaseDate) setScanPurchaseDate(data.purchaseDate);
      if (data.note) setScanInfoNote(data.note);

      const unreadableList: UnreadableScannedRow[] = Array.isArray(data.unreadableRows)
        ? data.unreadableRows.map((u: any) => ({
            rowNumber: Number(u.rowNumber) || 1,
            rawText: String(u.rawText || ''),
            reason: String(u.reason || 'قابل خواندن نبود'),
          }))
        : [];
      setScanUnreadableRows(unreadableList);

      const items = Array.isArray(data.items) ? data.items : [];
      if (items.length > 0) {
        setScannedRows(
          items.map((it: any, idx: number) => {
            const rawUnit = String(it.unit || 'عدد');
            const split = splitUnit(rawUnit);
            return {
              rowId: `scan_row_${Date.now()}_${idx}`,
              rowNumber: Number(it.rowNumber) || idx + 1,
              selected: true,
              title: String(it.title || ''),
              quantity: Math.max(0.1, Number(it.quantity) || 1),
              unit: rawUnit,
              unitSelect: split.unitSelect,
              customUnit: split.customUnit,
              price: Math.max(0, Number(it.price) || 0),
              category: (it.category as ShoppingCategory) || 'supermarket',
              matchedPendingId: it.matchedPendingId,
            };
          })
        );
      } else if (rawTxt.trim()) {
        const local = parseLocalTextFallback(rawTxt);
        setScannedRows(local.rows);
        if (local.unreadable.length > 0) setScanUnreadableRows(local.unreadable);
      } else {
        setScannedRows([
          {
            rowId: `scan_row_${Date.now()}_0`,
            rowNumber: 1,
            selected: true,
            title: '',
            quantity: 1,
            unit: 'عدد',
            unitSelect: 'عدد',
            customUnit: '',
            price: 0,
            category: 'supermarket',
          },
        ]);
      }
    } catch {
      if (rawTxt.trim()) {
        const local = parseLocalTextFallback(rawTxt);
        setScannedRows(local.rows);
        setScanUnreadableRows(local.unreadable);
        setScanInfoNote('تحلیل به‌صورت آفلاین و از روی متن واردشده انجام شد.');
      } else {
        setScanInfoNote('تصویر بارگذاری شد؛ می‌توانید اقلام را در فرم زیر تکمیل کرده و مستقیم به انبار اضافه کنید.');
        setScannedRows((prev) =>
          prev.length > 0
            ? prev
            : [
                {
                  rowId: `scan_row_${Date.now()}_0`,
                  rowNumber: 1,
                  selected: true,
                  title: '',
                  quantity: 1,
                  unit: 'عدد',
                  unitSelect: 'عدد',
                  customUnit: '',
                  price: 0,
                  category: 'supermarket',
                },
              ]
        );
      }
    } finally {
      inFlightScanRef.current = false;
      setIsScanning(false);
    }
  };

  const handleScanImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const imgUrl = reader.result;
        setScanImageDataUrl(imgUrl);
        setScanError(null);
        // Immediately prepare list-style review step & run extraction when photo is uploaded/captured
        void runScanAnalysis(imgUrl, scanRawText);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAnalyzeScan = async () => {
    await runScanAnalysis(scanImageDataUrl, scanRawText);
  };

  const handleAddEmptyScanRow = () => {
    setScannedRows((prev) => [
      ...prev,
      {
        rowId: `scan_row_${Date.now()}_${prev.length}`,
        rowNumber: prev.length + 1,
        selected: true,
        title: '',
        quantity: 1,
        unit: 'عدد',
        unitSelect: 'عدد',
        customUnit: '',
        price: 0,
        category: 'supermarket',
      },
    ]);
  };

  const handleConfirmScannedPurchases = (e: React.FormEvent) => {
    e.preventDefault();
    const validEntries = scannedRows
      .filter((r) => r.selected && r.title.trim())
      .map((r) => ({
        title: r.title.trim(),
        quantity: Math.max(0.1, Number(r.quantity) || 1),
        unit: resolveUnit(r.unitSelect, r.customUnit),
        price: Math.max(0, Number(r.price) || 0),
        category: r.category,
        matchedPendingId: r.matchedPendingId,
      }));

    if (validEntries.length === 0) {
      setScanError('حداقل یک قلم کالای معتبر را انتخاب یا وارد کنید.');
      return;
    }

    if (onBatchRecordScanned) {
      onBatchRecordScanned(validEntries, {
        purchaseDate: scanPurchaseDate || getTodayPersian().str,
        addToInventory: scanAddToInventory,
        recordExpenseTransaction: scanRecordExpense,
        storeName: scanStoreName.trim() || undefined,
        warehouseId: scanWarehouseId || warehouses[0]?.id,
      });
    }
    setIsScanModalOpen(false);
  };

  const pendingShopping = shoppingItems.filter((s) => !s.isPurchased);
  const purchasedShopping = shoppingItems.filter((s) => s.isPurchased);
  const totalPurchasedSpend = purchasedShopping.reduce(
    (sum, s) => sum + (s.actualPrice ?? s.estimatedPrice ?? 0),
    0
  );
  const lowStockCount = inventoryItems.filter((i) => i.isLowStock).length;

  const listGroups = Array.from(
    new Set(
      pendingShopping
        .map((s) => s.listGroup?.trim())
        .filter((g): g is string => Boolean(g))
    )
  );

  // Active tab displays ONLY unpurchased items
  const visibleShoppingItems =
    selectedListGroupFilter === 'all'
      ? pendingShopping
      : pendingShopping.filter((s) => (s.listGroup || '') === selectedListGroupFilter);

  const visibleInventoryItems =
    selectedWarehouseFilter === 'all'
      ? inventoryItems
      : inventoryItems.filter((inv) => {
          if (inv.warehouseId) return inv.warehouseId === selectedWarehouseFilter;
          const matchedWh = warehouses.find((w) => w.id === selectedWarehouseFilter);
          return matchedWh?.isDefault || inv.location === matchedWh?.name;
        });

  const allVisibleShoppingSelected =
    visibleShoppingItems.length > 0 &&
    visibleShoppingItems.every((item) => selectedSendItemIds.includes(item.id));

  const toggleSelectAllVisibleShopping = () => {
    const visibleIds = visibleShoppingItems.map((i) => i.id);
    if (allVisibleShoppingSelected) {
      setSelectedSendItemIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedSendItemIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const allVisibleInventorySelected =
    visibleInventoryItems.length > 0 &&
    visibleInventoryItems.every((inv) => selectedInventoryIds.includes(inv.id));

  const toggleSelectAllVisibleInventory = () => {
    const visibleIds = visibleInventoryItems.map((i) => i.id);
    if (allVisibleInventorySelected) {
      setSelectedInventoryIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedInventoryIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleAddSelectedInventoryToShopping = () => {
    const selectedItems = inventoryItems.filter((inv) =>
      selectedInventoryIds.includes(inv.id)
    );
    if (selectedItems.length === 0) return;

    selectedItems.forEach((inv) => {
      onAddShoppingItem({
        homeId,
        title: inv.title,
        category: 'other',
        quantity: Math.max(1, inv.minThreshold),
        unit: inv.unit || 'عدد',
        estimatedPrice: 0,
        createdAt: getTodayPersian().str,
        isPurchased: false,
        priority: inv.isLowStock ? 'high' : 'normal',
        assignedMemberId: inv.buyerMemberId,
        assignedMemberName: inv.buyerMemberName,
      });
    });

    setInventoryAddedToast(
      `${toPersianDigits(selectedItems.length)} قلم از انبارک به صف خرید اضافه شد.`
    );
    setSelectedInventoryIds([]);
    setTimeout(() => setInventoryAddedToast(null), 3500);
  };

  // Open Send Shopping List Modal helper (preserves manual square checkbox selections)
  const openSendListModal = (opts?: {
    memberId?: string;
    itemIds?: string[];
    listTitle?: string;
  }) => {
    let targetIds: string[];
    if (opts?.itemIds && opts.itemIds.length > 0) {
      targetIds = opts.itemIds;
      setSelectedSendItemIds(opts.itemIds);
    } else if (selectedSendItemIds.length > 0) {
      targetIds = selectedSendItemIds;
    } else if (selectedListGroupFilter !== 'all') {
      const groupPending = shoppingItems.filter(
        (s) => !s.isPurchased && (s.listGroup || '') === selectedListGroupFilter
      );
      targetIds =
        groupPending.length > 0
          ? groupPending.map((s) => s.id)
          : shoppingItems
              .filter((s) => (s.listGroup || '') === selectedListGroupFilter)
              .map((s) => s.id);
      setSelectedSendItemIds(targetIds);
    } else {
      targetIds = pendingShopping.map((s) => s.id);
      setSelectedSendItemIds(targetIds);
    }

    const chosenItems = shoppingItems.filter((s) => targetIds.includes(s.id));
    const inferredMemberId =
      opts?.memberId ||
      chosenItems.find((s) => s.assignedMemberId)?.assignedMemberId ||
      familyMembers[0]?.id ||
      'all';

    setSendRecipientMemberId(inferredMemberId);
    setSendListTitle(
      opts?.listTitle ||
        (selectedListGroupFilter !== 'all' ? selectedListGroupFilter : 'لیست خرید خانه')
    );
    setSendNote('');
    setSendNotifDispatched(false);
    setSendCopiedToast(false);
    setRecipientReassignedNotice(null);
    setIsSendListModalOpen(true);
  };

  const toggleSendItemSelection = (id: string) => {
    setSelectedSendItemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setSendNotifDispatched(false);
  };

  const toggleGroupInSendModal = (groupName: string) => {
    const groupIds = shoppingItems
      .filter((s) => (s.listGroup || '') === groupName && !s.isPurchased)
      .map((s) => s.id);
    const allSelected = groupIds.every((id) => selectedSendItemIds.includes(id));
    if (allSelected) {
      setSelectedSendItemIds((prev) => prev.filter((id) => !groupIds.includes(id)));
    } else {
      setSelectedSendItemIds((prev) => Array.from(new Set([...prev, ...groupIds])));
      if (!sendListTitle || sendListTitle === 'لیست خرید خانه') {
        setSendListTitle(groupName);
      }
    }
    setSendNotifDispatched(false);
  };

  const handleRecipientChangeInModal = (memberId: string) => {
    setSendRecipientMemberId(memberId);
    setSendNotifDispatched(false);

    const memberObj = familyMembers.find((m) => m.id === memberId);
    const targetName =
      memberId === 'all' ? 'همه اعضای خانواده' : memberObj?.name || 'عضو خانواده';

    if (onReassignRecipient && selectedSendItemIds.length > 0) {
      onReassignRecipient(selectedSendItemIds, {
        memberId: memberId === 'all' ? undefined : memberObj?.id,
        memberName: memberId === 'all' ? undefined : memberObj?.name,
      });
      setRecipientReassignedNotice(
        memberId === 'all'
          ? 'خریدار اقلام انتخاب‌شده به حالت عمومی (همه اعضا) در خرید و انبارک تغییر یافت.'
          : `خریدار اقلام انتخاب‌شده به «${targetName}» در لیست خرید و موجودی انبارک تغییر یافت.`
      );
    }
  };

  const selectedRecipientObj = familyMembers.find((m) => m.id === sendRecipientMemberId);
  const resolvedRecipientName =
    sendRecipientMemberId === 'all'
      ? 'همه اعضای خانواده'
      : selectedRecipientObj?.name || 'عضو خانواده';

  const itemsForSendMessage = shoppingItems.filter((s) => selectedSendItemIds.includes(s.id));

  const buildShoppingShareText = () => {
    const lines: string[] = [];
    lines.push(`🛒 ${sendListTitle || 'لیست خرید'} | ملک: ${homeName}`);
    lines.push(`👤 خریدار / گیرنده: ${resolvedRecipientName}`);
    if (sendNote.trim()) {
      lines.push(`💬 یادداشت: ${sendNote.trim()}`);
    }
    if (itemsForSendMessage.length > 0) {
      lines.push('');
      itemsForSendMessage.forEach((it, idx) => {
        lines.push(
          `${toPersianDigits(idx + 1)}. ${it.title} — ${toPersianDigits(it.quantity)} ${it.unit}${
            it.listGroup ? ` (${it.listGroup})` : ''
          }`
        );
      });
    } else {
      lines.push('\n(لطفاً حداقل یک قلم کالا را انتخاب کنید.)');
    }
    return lines.join('\n');
  };

  const shoppingShareMessage = buildShoppingShareText();
  const shoppingMessengerLinks = buildMessengerLinks(shoppingShareMessage);

  const handleDispatchShoppingNotification = () => {
    if (!onSendShoppingList || itemsForSendMessage.length === 0) return;
    if (onReassignRecipient) {
      onReassignRecipient(
        itemsForSendMessage.map((i) => i.id),
        {
          memberId: sendRecipientMemberId === 'all' ? undefined : selectedRecipientObj?.id,
          memberName: sendRecipientMemberId === 'all' ? undefined : selectedRecipientObj?.name,
        }
      );
    }
    onSendShoppingList({
      recipientName: resolvedRecipientName,
      recipientMemberId: sendRecipientMemberId === 'all' ? 'all' : selectedRecipientObj?.id,
      listTitle: sendListTitle || 'لیست خرید خانه',
      items: itemsForSendMessage,
      note: sendNote.trim() || undefined,
    });
    setSendNotifDispatched(true);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="hy-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span>مایحتاج و موجودی خانه</span>
            <span aria-hidden="true">·</span>
            <span>{toPersianDigits(pendingShopping.length)} قلم برای خرید مانده</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            لیست خرید خانوادگی و انبارک هوشمند
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            جمع مبالغ اقلام خریداری‌شده: <span className="font-semibold text-[var(--hy-text)] tabular-nums">{formatCurrency(totalPurchasedSpend)}</span>
            {' · '}
            <span>قیمت پس از خرید نهایی و ورود به انبارک ثبت می‌شود</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdminOrOwner && (
            <button
              type="button"
              onClick={() => setIsCategoryColorModalOpen(true)}
              className="hy-btn-soft flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl cursor-pointer whitespace-nowrap shrink-0"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>رنگ‌بندی دسته‌ها</span>
            </button>
          )}

          {activeTab === 'inventory' ? (
            <>
              {isAdminOrOwner && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsWarehouseManagerOpen(true)}
                    className="hy-btn-soft flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Boxes className="w-3.5 h-3.5" />
                    <span className="tabular-nums">مدیریت انبارها ({toPersianDigits(warehouses.length)})</span>
                  </button>
                  <button
                    onClick={handleOpenAddInventory}
                    className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>ثبت کالا در انبار</span>
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openSendListModal()}
                className="hy-btn-soft flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ارسال لیست (نوتیف / پیام‌رسان)</span>
                {selectedSendItemIds.length > 0 && (
                  <span className="hy-btn-primary px-1.5 py-0.5 text-[10px] rounded-md tabular-nums">
                    {toPersianDigits(selectedSendItemIds.length)}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleOpenScanModal}
                className="hy-btn-soft flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                <ScanLine className="w-4 h-4" />
                <span>اسکن لیست خرید</span>
              </button>
              <button
                onClick={handleOpenAddShopping}
                className="hy-btn-primary flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>ساخت لیست / افزودن کالا</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="hy-segmented flex items-center gap-1 overflow-x-auto max-w-full">
        <button
          onClick={() => setActiveTab('shopping')}
          className={`hy-segmented-btn cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
            activeTab === 'shopping' ? 'hy-segmented-btn-active' : ''
          }`}
        >
          لیست خریدهای مشترک ({toPersianDigits(pendingShopping.length)} در صف خرید)
        </button>
        <button
          onClick={() => setActiveTab('purchased_archive')}
          className={`hy-segmented-btn flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
            activeTab === 'purchased_archive'
              ? 'hy-segmented-btn-active text-[var(--hy-success-text)]'
              : ''
          }`}
        >
          <Archive className="w-3.5 h-3.5 shrink-0" />
          <span>خریدهای انجام‌شده (آرشیو) ({toPersianDigits(purchasedShopping.length)})</span>
        </button>
        <button
          onClick={() => setActiveTab('inventory')}
          className={`hy-segmented-btn flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
            activeTab === 'inventory' ? 'hy-segmented-btn-active' : ''
          }`}
        >
          <span>موجودی و انبارک خانه ({toPersianDigits(inventoryItems.length)} قلم کالا)</span>
          {lowStockCount > 0 && (
            <span className="hy-badge-danger px-2 py-0.5 text-[10px] rounded-full font-bold tabular-nums">
              {toPersianDigits(lowStockCount)} رو به اتمام
            </span>
          )}
        </button>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        >
      {activeTab === 'shopping' ? (
        /* Active Shopping List Tab (Pending Unpurchased Items ONLY) */
        <div className="space-y-4">
          {/* Shopping List Group Filter Bar + Master Select All + Quick Send */}
          <div className="hy-card flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {visibleShoppingItems.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllVisibleShopping}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold transition-colors cursor-pointer ${
                    allVisibleShoppingSelected
                      ? 'hy-btn-primary border-transparent'
                      : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text)] border-[var(--hy-border)]'
                  }`}
                >
                  {allVisibleShoppingSelected ? (
                    <CheckSquare className="w-3.5 h-3.5" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                  <span>انتخاب همه اقلام</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedListGroupFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  selectedListGroupFilter === 'all'
                    ? 'hy-btn-primary'
                    : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                }`}
              >
                همه اقلام در صف ({toPersianDigits(pendingShopping.length)})
              </button>
              {listGroups.map((group) => (
                <button
                  key={group}
                  type="button"
                  onClick={() => setSelectedListGroupFilter(group)}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    selectedListGroupFilter === group
                      ? 'hy-btn-primary'
                      : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>

            {visibleShoppingItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {selectedSendItemIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedSendItemIds([])}
                    className="hy-icon-btn px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] hover:bg-[var(--hy-surface-muted)] cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    لغو انتخاب ({toPersianDigits(selectedSendItemIds.length)})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const manuallyCheckedVisible = visibleShoppingItems.filter((i) =>
                      selectedSendItemIds.includes(i.id)
                    );
                    const manuallyCheckedAll = pendingShopping.filter((i) =>
                      selectedSendItemIds.includes(i.id)
                    );
                    const targetItems =
                      manuallyCheckedVisible.length > 0
                        ? manuallyCheckedVisible
                        : manuallyCheckedAll.length > 0
                          ? manuallyCheckedAll
                          : visibleShoppingItems;

                    const firstAssigneeId =
                      targetItems.find((i) => i.assignedMemberId)?.assignedMemberId ||
                      familyMembers[0]?.id ||
                      'all';
                    openSendListModal({
                      memberId: firstAssigneeId,
                      itemIds: targetItems.map((i) => i.id),
                      listTitle:
                        selectedListGroupFilter !== 'all'
                          ? selectedListGroupFilter
                          : 'لیست خرید خانه',
                    });
                  }}
                  className="hy-btn-soft flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {selectedSendItemIds.length > 0
                      ? `ارسال ${toPersianDigits(selectedSendItemIds.length)} قلم انتخاب‌شده به کاربر`
                      : selectedListGroupFilter !== 'all'
                        ? `ارسال لیست «${selectedListGroupFilter}»`
                        : 'ارسال این لیست به کاربر'}
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {visibleShoppingItems.length === 0 ? (
              <div className="hy-card p-12 text-center rounded-2xl space-y-2">
                <ShoppingCart className="w-10 h-10 text-[var(--hy-text-subtle)] mx-auto" />
                <h3 className="text-sm font-bold text-[var(--hy-text)]">صف خرید فعلی خالی است</h3>
                <p className="text-xs text-[var(--hy-text-muted)]">
                  اقلام خریداری‌شده به بخش «انبارک خانه» و «خریدهای انجام‌شده (آرشیو)» منتقل شده‌اند.
                </p>
              </div>
            ) : (
              visibleShoppingItems.map((item) => {
                const catColor =
                  categoryColors[item.category] ||
                  DEFAULT_SHOPPING_CATEGORY_COLORS[item.category] ||
                  '#475569';
                const isSelectedToSend = selectedSendItemIds.includes(item.id);

                return (
                  <div
                    key={item.id}
                    id={`hy-shop-${item.id}`}
                    className={`hy-card hy-hover-row p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                      highlightedShopId === item.id
                        ? 'border-[var(--hy-primary)] ring-2 ring-[var(--hy-primary)]/40 bg-[var(--hy-primary-soft)]'
                        : isSelectedToSend
                          ? 'border-[var(--hy-primary)] ring-1 ring-[var(--hy-primary)]/30'
                          : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleSendItemSelection(item.id)}
                        className="mt-0.5 text-[var(--hy-text-subtle)] hover:text-[var(--hy-primary)] cursor-pointer shrink-0 transition-colors"
                        title="انتخاب برای ارسال لیست به کاربر یا پیام‌رسان"
                      >
                        {isSelectedToSend ? (
                          <CheckSquare className="w-4 h-4 text-[var(--hy-primary)]" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: catColor }}
                          />
                          <h4 className="text-xs font-semibold text-[var(--hy-text)]">
                            {item.title}
                          </h4>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--hy-text-muted)] mt-1">
                          {item.listGroup && (
                            <>
                              <span className="font-semibold text-[var(--hy-primary)]">فهرست: {item.listGroup}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span className="tabular-nums">مقدار: {toPersianDigits(item.quantity)} {item.unit}</span>
                          <span aria-hidden="true">·</span>
                          <span>دسته: {CATEGORY_LABELS[item.category] || item.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--hy-text-muted)] tabular-nums">
                            تاریخ ثبت: {toPersianDigits(item.createdAt || '1403/08/20')}
                          </span>
                          {item.assignedMemberName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[var(--hy-text)]">
                                خریدار: {item.assignedMemberName}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleClickTogglePurchase(item)}
                        className="hy-btn-success flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>انجام شد و ورود به انبار</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          openSendListModal({
                            memberId: item.assignedMemberId || familyMembers[0]?.id || 'all',
                            itemIds: item.listGroup
                              ? shoppingItems
                                  .filter((s) => !s.isPurchased && s.listGroup === item.listGroup)
                                  .map((s) => s.id)
                              : [item.id],
                            listTitle: item.listGroup || 'لیست خرید خانه',
                          })
                        }
                        className="hy-icon-btn p-1.5 text-[var(--hy-text-muted)] hover:text-[var(--hy-primary)] hover:bg-[var(--hy-primary-soft)] rounded-md transition-colors cursor-pointer"
                        title="ارسال برای کاربر (نوتیف / پیام‌رسان)"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>

                      {isAdminOrOwner && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEditShopping(item)}
                            className="hy-icon-btn p-1.5 text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] hover:bg-[var(--hy-surface-muted)] rounded-md transition-colors cursor-pointer"
                            title="اصلاح کالا، تاریخ یا قیمت"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setItemToDelete({ id: item.id, title: item.title, type: 'shop' })}
                            className="hy-icon-btn p-1.5 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded-md transition-colors cursor-pointer"
                            title="حذف"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : activeTab === 'purchased_archive' ? (
        /* Purchased Archive Tab */
        <div className="space-y-4">
          {purchasedShopping.length === 0 ? (
            <div className="hy-card p-12 text-center rounded-2xl space-y-2">
              <Archive className="w-10 h-10 text-[var(--hy-text-subtle)] mx-auto" />
              <h3 className="text-sm font-bold text-[var(--hy-text)]">آرشیو خریدها هنوز خالی است</h3>
              <p className="text-xs text-[var(--hy-text-muted)]">
                اقلامی که خریدشان تایید شود، در این بخش بایگانی شده و به انبارک افزوده می‌شوند.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {purchasedShopping.map((item) => {
                const displayPrice = item.actualPrice ?? item.estimatedPrice ?? 0;
                const catColor =
                  categoryColors[item.category] ||
                  DEFAULT_SHOPPING_CATEGORY_COLORS[item.category] ||
                  '#475569';

                return (
                  <div
                    key={item.id}
                    id={`hy-shop-${item.id}`}
                    className={`hy-card hy-hover-row p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                      highlightedShopId === item.id
                        ? 'border-[var(--hy-primary)] ring-2 ring-[var(--hy-primary)]/40 bg-[var(--hy-primary-soft)]'
                        : 'border-[var(--hy-success-border)] bg-[var(--hy-success-soft)]/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: catColor }}
                        />
                        <h4 className="text-xs font-bold text-[var(--hy-text)]">{item.title}</h4>
                        <span className="hy-badge-success text-[10px] px-2 py-0.5 rounded-md font-bold whitespace-nowrap shrink-0">
                          خریداری شده ✓
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--hy-text-muted)] mt-1">
                        <span className="tabular-nums">مقدار: {toPersianDigits(item.quantity)} {item.unit}</span>
                        <span aria-hidden="true">·</span>
                        <span>دسته: {CATEGORY_LABELS[item.category] || item.category}</span>
                        {item.assignedMemberName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[var(--hy-text)]">
                              خریدار: {item.assignedMemberName}
                            </span>
                          </>
                        )}
                        {item.purchasedAt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--hy-success-text)] font-medium tabular-nums">
                              تاریخ خرید: {toPersianDigits(item.purchasedAt)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                      {isAdminOrOwner ? (
                        <button
                          type="button"
                          onClick={() => handleOpenEditShopping(item)}
                          className="hy-btn-success font-bold px-2.5 py-1 rounded-lg text-xs tabular-nums cursor-pointer whitespace-nowrap shrink-0"
                          title="ثبت یا اصلاح قیمت خرید"
                        >
                          {displayPrice > 0 ? formatCurrency(displayPrice) : 'ثبت قیمت خرید'}
                        </button>
                      ) : (
                        <span className="hy-badge-success font-bold px-2.5 py-1 rounded-lg text-xs tabular-nums whitespace-nowrap shrink-0">
                          {displayPrice > 0 ? formatCurrency(displayPrice) : 'ثبت‌نشده'}
                        </span>
                      )}

                      {isAdminOrOwner && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleClickTogglePurchase(item)}
                            className="px-2.5 py-1 text-[11px] font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-lg cursor-pointer transition-colors whitespace-nowrap shrink-0"
                            title="بازگشت به صف خرید"
                          >
                            بازگشت به صف
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setItemToDelete({ id: item.id, title: item.title, type: 'shop' })
                            }
                            className="hy-icon-btn p-1.5 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded-md cursor-pointer"
                            title="حذف از آرشیو"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Inventory & Multiple Warehouses Tab */
        <div className="space-y-4">
          {inventoryAddedToast && (
            <div className="hy-alert-success p-3 rounded-xl text-xs font-semibold">
              {inventoryAddedToast}
            </div>
          )}

          {/* Warehouses Selector Strip & Select-All Inventory Bar */}
          <div className="hy-card flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {visibleInventoryItems.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllVisibleInventory}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    allVisibleInventorySelected
                      ? 'hy-btn-primary border-transparent'
                      : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text)] border-[var(--hy-border)]'
                  }`}
                >
                  {allVisibleInventorySelected ? (
                    <CheckSquare className="w-3.5 h-3.5" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                  <span>انتخاب همه اقلام</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedWarehouseFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  selectedWarehouseFilter === 'all'
                    ? 'hy-btn-primary'
                    : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                }`}
              >
                همه انبارها ({toPersianDigits(inventoryItems.length)})
              </button>
              {warehouses.map((wh) => {
                const count = inventoryItems.filter(
                  (inv) =>
                    inv.warehouseId === wh.id ||
                    (!inv.warehouseId && (wh.isDefault || inv.location === wh.name))
                ).length;
                return (
                  <button
                    key={wh.id}
                    type="button"
                    onClick={() => setSelectedWarehouseFilter(wh.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                      selectedWarehouseFilter === wh.id
                        ? 'hy-btn-primary'
                        : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                    }`}
                  >
                    {wh.name} ({toPersianDigits(count)})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedInventoryIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleAddSelectedInventoryToShopping}
                  className="hy-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>
                    افزودن {toPersianDigits(selectedInventoryIds.length)} قلم به لیست خرید
                  </span>
                </button>
              )}

              {isAdminOrOwner && (
                <button
                  type="button"
                  onClick={() => setIsWarehouseManagerOpen(true)}
                  className="text-[var(--hy-primary)] hover:underline font-semibold px-2 py-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  + تعریف انبار جدید
                </button>
              )}
            </div>
          </div>

          {visibleInventoryItems.length === 0 ? (
            <div className="hy-card p-10 text-center rounded-2xl text-xs text-[var(--hy-text-muted)]">
              در این انبار هنوز کالایی ثبت نشده است.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleInventoryItems.map((inv) => {
                const whName =
                  warehouses.find((w) => w.id === inv.warehouseId)?.name || inv.location;
                const isInvSelected = selectedInventoryIds.includes(inv.id);
                return (
                  <div
                    key={inv.id}
                    className={`hy-card p-4 rounded-2xl space-y-3 flex flex-col justify-between transition-all ${
                      isInvSelected
                        ? 'border-[var(--hy-primary)] ring-1 ring-[var(--hy-primary)]/30'
                        : inv.isLowStock
                          ? 'border-[var(--hy-warning-border)] bg-[var(--hy-warning-soft)]/40'
                          : ''
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedInventoryIds((prev) =>
                                prev.includes(inv.id)
                                  ? prev.filter((id) => id !== inv.id)
                                  : [...prev, inv.id]
                              )
                            }
                            className="text-[var(--hy-text-subtle)] hover:text-[var(--hy-primary)] cursor-pointer shrink-0 transition-colors"
                            title="انتخاب کالا"
                          >
                            {isInvSelected ? (
                              <CheckSquare className="w-4 h-4 text-[var(--hy-primary)]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                          <span className="text-[11px] text-[var(--hy-text-muted)] truncate">{inv.category}</span>
                        </div>
                        {inv.isLowStock && (
                          <span className="hy-badge-danger flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
                            <AlertTriangle className="w-3 h-3" />
                            نیاز به خرید مجدد
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-[var(--hy-text)]">{inv.title}</h3>
                      <div className="text-xs text-[var(--hy-text-muted)]">
                        انبار / محل نگهداری: <span className="font-semibold text-[var(--hy-text)]">{whName}</span>
                      </div>
                      {inv.buyerMemberName && (
                        <div className="text-[11px] text-[var(--hy-text-muted)]">
                          خریدار / مسئول: <span className="font-semibold text-[var(--hy-text)]">{inv.buyerMemberName}</span>
                        </div>
                      )}
                      <div className="text-[11px] text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] px-2.5 py-1.5 rounded-lg flex items-center justify-between">
                        <span>حد هشدار خرید مجدد:</span>
                        <span className="font-bold text-[var(--hy-primary)] tabular-nums">
                          کمتر از {toPersianDigits(inv.minThreshold)} {inv.unit}
                        </span>
                      </div>
                    </div>

                    {/* Counter controls */}
                    <div className="pt-2 border-t border-[var(--hy-border)] flex items-center justify-between">
                      <div>
                        <div className="text-[11px] text-[var(--hy-text-muted)]">موجودی فعلی:</div>
                        <div className="text-base font-bold text-[var(--hy-text)] tabular-nums">
                          {toPersianDigits(inv.quantity)}{' '}
                          <span className="text-xs font-normal text-[var(--hy-text-muted)]">{inv.unit}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => onUpdateInventoryQty(inv.id, -1)}
                          className="hy-icon-btn w-7 h-7 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-[var(--hy-text)] flex items-center justify-center cursor-pointer transition-colors"
                          title="کاهش موجودی"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onUpdateInventoryQty(inv.id, 1)}
                          className="hy-btn-primary w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer"
                          title="افزایش موجودی"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        {isAdminOrOwner && (
                          <>
                            <button
                              onClick={() => handleOpenEditInventory(inv)}
                              className="hy-icon-btn p-1.5 text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] rounded-md cursor-pointer"
                              title="ویرایش موجودی و حد هشدار"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                setItemToDelete({ id: inv.id, title: inv.title, type: 'inv' })
                              }
                              className="hy-icon-btn p-1.5 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded-md cursor-pointer"
                              title="حذف"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
        </motion.div>
      </AnimatePresence>

      {/* Multi-Item Shopping List Builder Modal — Spacious 2-Row Item Cards (zero clipped dropdowns) */}
      {isAddShoppingOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsAddShoppingOpen(false)}
          title="ثبت لیست خرید چندموردی"
          description="چندین کالا را یکجا در یک لیست خرید قرار دهید و در صورت نیاز برای خریدار ارسال کنید."
          maxWidth="2xl"
        >
          <form onSubmit={handleSaveBatchShopping} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  نام لیست خرید (اختیاری)
                </label>
                <input
                  type="text"
                  placeholder={focusedField === 'batchGroup' ? '' : 'خرید هفتگی'}
                  value={batchListGroup}
                  onFocus={() => setFocusedField('batchGroup')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setBatchListGroup(e.target.value)}
                  className="hy-input w-full px-3 py-2 text-xs rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  خریدار مسئول
                </label>
                <select
                  value={batchAssignedMemberId}
                  onChange={(e) => setBatchAssignedMemberId(e.target.value)}
                  className="hy-input w-full px-3 py-2 text-xs rounded-lg cursor-pointer"
                >
                  <option value="">همه اعضا</option>
                  {familyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.relation})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <PersianDatePicker
                  label="تاریخ ثبت"
                  value={batchCreatedAt}
                  onChange={(val) => setBatchCreatedAt(val)}
                />
              </div>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto pl-0.5">
              {batchRows.map((row, index) => (
                <div
                  key={row.rowId}
                  className="p-3.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[var(--hy-text)] flex items-center gap-1.5">
                      <ListChecks className="w-3.5 h-3.5 text-[var(--hy-primary)]" />
                      <span>قلم شماره {toPersianDigits(index + 1)}</span>
                    </span>
                    {batchRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setBatchRows((prev) => prev.filter((r) => r.rowId !== row.rowId))
                        }
                        className="text-[11px] text-[var(--hy-danger)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                      >
                        حذف ردیف
                      </button>
                    )}
                  </div>

                  {/* Row 1: Product Title + Full-Width Category Dropdown */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--hy-text-muted)] mb-1">
                        نام کالا <span className="text-[var(--hy-danger)]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={focusedField === `bTitle_${row.rowId}` ? '' : 'برنج طارم'}
                        value={row.title}
                        onFocus={() => setFocusedField(`bTitle_${row.rowId}`)}
                        onBlur={() => setFocusedField(null)}
                        onChange={(e) =>
                          setBatchRows((prev) =>
                            prev.map((r) =>
                              r.rowId === row.rowId ? { ...r, title: e.target.value } : r
                            )
                          )
                        }
                        className="hy-input w-full px-3 py-2 text-xs rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--hy-text-muted)] mb-1">
                        دسته‌بندی کالا
                      </label>
                      <select
                        value={row.category}
                        onChange={(e) =>
                          setBatchRows((prev) =>
                            prev.map((r) =>
                              r.rowId === row.rowId
                                ? { ...r, category: e.target.value as ShoppingCategory }
                                : r
                            )
                          )
                        }
                        className="hy-input w-full px-3 py-2 text-xs rounded-lg cursor-pointer"
                      >
                        {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Row 2: Quantity + Unit Dropdown (plus Custom Unit if 'سایر') */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--hy-text-muted)] mb-1">
                        تعداد / مقدار
                      </label>
                      <input
                        type="number"
                        min="0.1"
                        step="any"
                        placeholder={focusedField === `bQty_${row.rowId}` ? '' : '۱'}
                        value={row.quantityText}
                        onFocus={() => setFocusedField(`bQty_${row.rowId}`)}
                        onBlur={() => setFocusedField(null)}
                        onChange={(e) =>
                          setBatchRows((prev) =>
                            prev.map((r) =>
                              r.rowId === row.rowId ? { ...r, quantityText: e.target.value } : r
                            )
                          )
                        }
                        className="hy-input w-full px-3 py-2 text-xs rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--hy-text-muted)] mb-1">
                        واحد اندازه‌گیری
                      </label>
                      <div className="flex items-center gap-2">
                        <select
                          value={row.unitSelect}
                          onChange={(e) =>
                            setBatchRows((prev) =>
                              prev.map((r) =>
                                r.rowId === row.rowId ? { ...r, unitSelect: e.target.value } : r
                              )
                            )
                          }
                          className="hy-input w-full px-3 py-2 text-xs rounded-lg cursor-pointer"
                        >
                          {UNIT_OPTIONS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                        {row.unitSelect === 'سایر' && (
                          <input
                            type="text"
                            placeholder="نام واحد"
                            value={row.customUnit}
                            onChange={(e) =>
                              setBatchRows((prev) =>
                                prev.map((r) =>
                                  r.rowId === row.rowId ? { ...r, customUnit: e.target.value } : r
                                )
                              )
                            }
                            className="hy-input w-28 shrink-0 px-2.5 py-2 text-xs rounded-lg"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setBatchRows((prev) => [
                  ...prev,
                  {
                    rowId: `row_${Date.now()}_${prev.length}`,
                    title: '',
                    category: 'supermarket',
                    quantityText: '',
                    unitSelect: 'عدد',
                    customUnit: '',
                  },
                ])
              }
              className="hy-btn-soft w-full py-2 rounded-xl border border-dashed border-[var(--hy-primary)] text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>افزودن ردیف کالای دیگر به این لیست</span>
            </button>

            <label className="hy-alert-warning flex items-center gap-2 p-2.5 rounded-xl text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={batchNotifyAssignee}
                onChange={(e) => setBatchNotifyAssignee(e.target.checked)}
                className="rounded accent-[var(--hy-primary)] w-4 h-4"
              />
              <span>
                ارسال نوتیفیکیشن درون‌برنامه‌ای برای{' '}
                {familyMembers.find((m) => m.id === batchAssignedMemberId)?.name || 'همه اعضا'} پس از ثبت
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setIsAddShoppingOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => submitBatchShopping(true)}
                className="hy-btn-soft flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ثبت و ارسال در پیام‌رسان</span>
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                ثبت {toPersianDigits(batchRows.filter((r) => r.title.trim()).length || 1)} قلم در لیست خرید
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Send Shopping List Modal (In-App Notification + Telegram/Bale/WhatsApp/Copy) */}
      {isSendListModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsSendListModalOpen(false)}
          title="ارسال لیست خرید برای کاربر"
          description="گیرنده و لیست(ها) را انتخاب کنید؛ سپس به‌صورت نوتیفیکیشن یا از طریق پیام‌رسان ارسال نمایید."
          maxWidth="2xl"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-[var(--hy-text)] mb-1">
                  کاربر گیرنده لیست
                </label>
                <select
                  value={sendRecipientMemberId}
                  onChange={(e) => handleRecipientChangeInModal(e.target.value)}
                  className="hy-input w-full px-3 py-2 rounded-lg cursor-pointer"
                >
                  <option value="all">همه اعضای خانواده</option>
                  {familyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.relation})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--hy-text)] mb-1">
                  عنوان لیست ارسالی
                </label>
                <input
                  type="text"
                  value={sendListTitle}
                  onChange={(e) => setSendListTitle(e.target.value)}
                  placeholder="خرید هفتگی"
                  className="hy-input w-full px-3 py-2 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--hy-text)] mb-1">
                  توضیح کوتاه (اختیاری)
                </label>
                <input
                  type="text"
                  value={sendNote}
                  onChange={(e) => setSendNote(e.target.value)}
                  placeholder="لطفاً تا عصر تهیه شود"
                  className="hy-input w-full px-3 py-2 rounded-lg"
                />
              </div>
            </div>

            {recipientReassignedNotice && (
              <div className="hy-alert-success p-2.5 rounded-xl text-xs font-medium">
                {recipientReassignedNotice}
              </div>
            )}

            {/* Quick Select by List Group */}
            {listGroups.length > 0 && (
              <div className="p-3 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2 text-xs">
                <div className="font-bold text-[var(--hy-text)]">
                  انتخاب سریع بر اساس عنوان لیست‌ها (امکان انتخاب چند لیست):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {listGroups.map((grp) => {
                    const grpPendingIds = shoppingItems
                      .filter((s) => (s.listGroup || '') === grp && !s.isPurchased)
                      .map((s) => s.id);
                    const isAllPicked =
                      grpPendingIds.length > 0 &&
                      grpPendingIds.every((id) => selectedSendItemIds.includes(id));

                    return (
                      <button
                        key={grp}
                        type="button"
                        onClick={() => toggleGroupInSendModal(grp)}
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          isAllPicked
                            ? 'hy-btn-primary border-transparent'
                            : 'bg-[var(--hy-surface)] text-[var(--hy-text)] border-[var(--hy-border)] hover:border-[var(--hy-primary)]'
                        }`}
                      >
                        {isAllPicked && <Check className="w-3 h-3" />}
                        <span>{grp}</span>
                        <span className="text-[10px] opacity-80 tabular-nums">
                          ({toPersianDigits(grpPendingIds.length)})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Item Checkboxes */}
            <div className="p-3 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] space-y-2 text-xs">
              <div className="flex items-center justify-between font-bold text-[var(--hy-text)]">
                <span>
                  اقلام انتخاب‌شده ({toPersianDigits(itemsForSendMessage.length)} قلم)
                </span>
                <div className="flex items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedSendItemIds(
                        selectedSendItemIds.length === pendingShopping.length
                          ? []
                          : pendingShopping.map((s) => s.id)
                      )
                    }
                    className="text-[var(--hy-primary)] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {selectedSendItemIds.length === pendingShopping.length
                      ? 'لغو همه'
                      : 'انتخاب همه در انتظارها'}
                  </button>
                </div>
              </div>

              <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {pendingShopping.length === 0 ? (
                  <div className="text-[var(--hy-text-muted)] text-[11px] py-2">قلم در انتظار خریدی ثبت نشده است.</div>
                ) : (
                  pendingShopping.map((s) => (
                    <label
                      key={s.id}
                      className="flex items-center gap-2 p-2 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] hover:border-[var(--hy-primary)] cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={selectedSendItemIds.includes(s.id)}
                        onChange={() => toggleSendItemSelection(s.id)}
                        className="rounded border-[var(--hy-border)] accent-[var(--hy-primary)]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[var(--hy-text)] truncate">{s.title}</div>
                        <div className="text-[10px] text-[var(--hy-text-muted)] truncate">
                          {toPersianDigits(s.quantity)} {s.unit}
                          {s.assignedMemberName ? ` · مسئول: ${s.assignedMemberName}` : ''}
                        </div>
                      </div>
                    </label>
                  ))
                )}
              </div>
            </div>

            {/* Formatted Message Preview */}
            <div>
              <div className="text-[11px] text-[var(--hy-text-muted)] mb-1">پیش‌نمایش متن ارسالی:</div>
              <div className="p-3.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-xs whitespace-pre-wrap text-[var(--hy-text)] leading-relaxed max-h-36 overflow-y-auto">
                {shoppingShareMessage}
              </div>
            </div>

            {/* Dispatch 1: In-App Notification */}
            {onSendShoppingList && (
              <div className="hy-alert-warning flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl">
                <div className="text-xs font-semibold flex items-center gap-2">
                  <Bell className="w-4 h-4 shrink-0" />
                  <span>
                    {sendNotifDispatched
                      ? `نوتیفیکیشن لیست خرید برای ${resolvedRecipientName} ارسال شد ✓`
                      : `ارسال اعلان مستقیم (نوتیف) به ${resolvedRecipientName}`}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={itemsForSendMessage.length === 0}
                  onClick={handleDispatchShoppingNotification}
                  className={`flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 ${
                    sendNotifDispatched
                      ? 'hy-btn-success'
                      : 'hy-btn-primary'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{sendNotifDispatched ? 'ارسال شد ✓' : 'ارسال نوتیفیکیشن'}</span>
                </button>
              </div>
            )}

            {/* Dispatch 2: Messengers (Telegram, Bale, WhatsApp, Copy) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <a
                href={shoppingMessengerLinks.telegram}
                target="_blank"
                rel="noreferrer"
                onClick={() => {
                  copyMessengerText(shoppingShareMessage);
                  setSendCopiedToast(true);
                  setTimeout(() => setSendCopiedToast(false), 3000);
                }}
                className="hy-badge-info flex items-center justify-center gap-2 p-2.5 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
              >
                <span>ارسال در تلگرام</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <a
                href={shoppingMessengerLinks.bale}
                target="_blank"
                rel="noreferrer"
                onClick={() => {
                  copyMessengerText(shoppingShareMessage);
                  setSendCopiedToast(true);
                  setTimeout(() => setSendCopiedToast(false), 3000);
                }}
                className="hy-badge-success flex items-center justify-center gap-2 p-2.5 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
              >
                <span>ارسال در بله</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <a
                href={shoppingMessengerLinks.whatsapp}
                target="_blank"
                rel="noreferrer"
                onClick={() => {
                  copyMessengerText(shoppingShareMessage);
                  setSendCopiedToast(true);
                  setTimeout(() => setSendCopiedToast(false), 3000);
                }}
                className="hy-badge-success flex items-center justify-center gap-2 p-2.5 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
              >
                <span>ارسال در واتساپ</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <button
              type="button"
              onClick={async () => {
                await copyMessengerText(shoppingShareMessage);
                setSendCopiedToast(true);
                setTimeout(() => setSendCopiedToast(false), 2800);
              }}
              className="hy-btn-soft w-full flex items-center justify-center gap-2 p-2.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>
                {sendCopiedToast
                  ? 'متن لیست خرید کپی شد — در پیام‌رسان Paste کنید ✓'
                  : 'کپی متن لیست خرید'}
              </span>
            </button>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setIsSendListModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
              >
                بستن
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Single Shopping Item Modal */}
      {editingShopItem && (
        <Modal
          isOpen={true}
          onClose={() => setEditingShopItem(null)}
          title="اصلاح اطلاعات کالا و تاریخ ثبت"
          description="تغییر نام کالا، فهرست، واحد اندازه‌گیری، تاریخ ثبت یا قیمت نهایی خرید"
          maxWidth="md"
        >
          <form onSubmit={handleSaveShoppingEdit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  نام کالا <span className="text-[var(--hy-danger)]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={shopForm.title}
                  onChange={(e) => setShopForm({ ...shopForm, title: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  نام لیست خرید
                </label>
                <input
                  type="text"
                  placeholder="مثال: خرید هفتگی"
                  value={shopForm.listGroup}
                  onChange={(e) => setShopForm({ ...shopForm, listGroup: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">دسته‌بندی</label>
                <select
                  value={shopForm.category}
                  onChange={(e) => setShopForm({ ...shopForm, category: e.target.value as ShoppingCategory })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">خریدار</label>
                <select
                  value={shopForm.assignedMemberId}
                  onChange={(e) => setShopForm({ ...shopForm, assignedMemberId: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
                >
                  <option value="">هر یک از اعضا</option>
                  {familyMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">تعداد / مقدار</label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={shopForm.quantityText}
                  onChange={(e) => setShopForm({ ...shopForm, quantityText: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">واحد</label>
                <select
                  value={shopForm.unitSelect}
                  onChange={(e) => setShopForm({ ...shopForm, unitSelect: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <PersianDatePicker
                label="تاریخ ثبت"
                value={shopForm.createdAt}
                onChange={(val) => setShopForm({ ...shopForm, createdAt: val })}
              />
              {editingShopItem.isPurchased ? (
                <CurrencyInput
                  label="قیمت نهایی خریداری شده"
                  value={shopForm.actualPrice}
                  onChange={(val) => setShopForm({ ...shopForm, actualPrice: val })}
                />
              ) : (
                <div className="flex items-end">
                  <div className="w-full p-2.5 rounded-lg bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-[11px] text-[var(--hy-text-muted)]">
                    قیمت پس از تایید خرید ثبت می‌شود.
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setEditingShopItem(null)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                ثبت تغییرات
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Purchase Confirmation & Add to Chosen Warehouse Modal */}
      {purchasingItem && (
        <Modal
          isOpen={true}
          onClose={() => setPurchasingItem(null)}
          title={`تایید خرید: ${purchasingItem.title}`}
          description="پس از خرید کالا، مبلغ پرداختی را وارد کنید و انبار مقصد را انتخاب نمایید."
          maxWidth="md"
        >
          <form onSubmit={handleConfirmPurchase} className="space-y-4">
            <div>
              <CurrencyInput
                label="قیمت واقعی خریداری‌شده (تومان)"
                placeholder="مثال: ۲۵۰,۰۰۰"
                value={purchaseForm.actualPrice}
                onChange={(val) => setPurchaseForm({ ...purchaseForm, actualPrice: val })}
              />
              <p className="text-[11px] text-[var(--hy-text-muted)] mt-1">
                در صورت وارد کردن مبلغ، هزینه به‌طور خودکار به «مخارج و برداشت‌های خانه» اضافه می‌شود.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  مقدار خریداری شده
                </label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  placeholder={focusedField === 'pQty' ? '' : 'مثال: ۲'}
                  value={purchaseForm.quantityText}
                  onFocus={() => setFocusedField('pQty')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setPurchaseForm({ ...purchaseForm, quantityText: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">واحد</label>
                <select
                  value={purchaseForm.unitSelect}
                  onChange={(e) => setPurchaseForm({ ...purchaseForm, unitSelect: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="hy-alert-warning p-3.5 rounded-xl space-y-3">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={purchaseForm.addToInventory}
                  onChange={(e) => setPurchaseForm({ ...purchaseForm, addToInventory: e.target.checked })}
                  className="rounded accent-[var(--hy-primary)] w-4 h-4"
                />
                <span>افزودن خودکار این کالا به موجودی انبار</span>
              </label>

              {purchaseForm.addToInventory && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--hy-text)] mb-1">
                      انبار مقصد
                    </label>
                    <select
                      value={purchaseForm.warehouseId}
                      onChange={(e) => setPurchaseForm({ ...purchaseForm, warehouseId: e.target.value })}
                      className="hy-input w-full px-3 py-1.5 text-xs rounded-lg cursor-pointer"
                    >
                      {warehouses.map((wh) => (
                        <option key={wh.id} value={wh.id}>
                          {wh.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--hy-text)] mb-1">
                      حد هشدار خرید مجدد
                    </label>
                    <input
                      type="number"
                      min="1"
                      placeholder={focusedField === 'pThresh' ? '' : 'مثال: ۱'}
                      value={purchaseForm.minThresholdText}
                      onFocus={() => setFocusedField('pThresh')}
                      onBlur={() => setFocusedField(null)}
                      onChange={(e) =>
                        setPurchaseForm({ ...purchaseForm, minThresholdText: e.target.value })
                      }
                      className="hy-input w-full px-3 py-1.5 text-xs rounded-lg tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setPurchasingItem(null)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-success px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                ثبت خرید و انتقال به انبار
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Add / Edit Inventory Item Modal */}
      {(isAddInventoryOpen || editingInvItem) && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsAddInventoryOpen(false);
            setEditingInvItem(null);
          }}
          title={editingInvItem ? 'ویرایش کالای انبار و حد هشدار' : 'ثبت کالا در انبار خانه'}
          description="انبار مقصد و حد هشدار کمبود کالا را تعیین کنید."
          maxWidth="md"
        >
          <form onSubmit={handleSaveInventory} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                نام کالا <span className="text-[var(--hy-danger)]">*</span>
              </label>
              <input
                type="text"
                required
                placeholder={focusedField === 'invTitle' ? '' : 'مثال: مایع دستشویی، قهوه یا دستمال'}
                value={invForm.title}
                onFocus={() => setFocusedField('invTitle')}
                onBlur={() => setFocusedField(null)}
                onChange={(e) => setInvForm({ ...invForm, title: e.target.value })}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  انتخاب انبار
                </label>
                <select
                  value={invForm.warehouseId}
                  onChange={(e) => setInvForm({ ...invForm, warehouseId: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
                >
                  {warehouses.map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  جزئیات قفسه / محل دقیق (اختیاری)
                </label>
                <input
                  type="text"
                  placeholder={focusedField === 'invLoc' ? '' : 'مثال: قفسه بالا'}
                  value={invForm.location}
                  onFocus={() => setFocusedField('invLoc')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setInvForm({ ...invForm, location: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  موجودی فعلی
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder={focusedField === 'invQty' ? '' : 'مثال: ۵'}
                  value={invForm.quantityText}
                  onFocus={() => setFocusedField('invQty')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setInvForm({ ...invForm, quantityText: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  حد هشدار اتمام
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  placeholder={focusedField === 'invMin' ? '' : 'مثال: ۲'}
                  value={invForm.minThresholdText}
                  onFocus={() => setFocusedField('invMin')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setInvForm({ ...invForm, minThresholdText: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">واحد</label>
                <select
                  value={invForm.unitSelect}
                  onChange={(e) => setInvForm({ ...invForm, unitSelect: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                خریدار / مسئول کالا (اختیاری)
              </label>
              <select
                value={invForm.buyerMemberId}
                onChange={(e) => setInvForm({ ...invForm, buyerMemberId: e.target.value })}
                className="hy-input w-full px-3.5 py-2 text-sm rounded-lg cursor-pointer"
              >
                <option value="">همه اعضا</option>
                {familyMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.relation})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => {
                  setIsAddInventoryOpen(false);
                  setEditingInvItem(null);
                }}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
              >
                {editingInvItem ? 'ذخیره تغییرات انبار' : 'ذخیره در انبار'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Multiple Warehouses Manager Modal */}
      {isWarehouseManagerOpen && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsWarehouseManagerOpen(false);
            setEditingWarehouse(null);
          }}
          title="مدیریت انبارها و قفسه‌های نگهداری"
          description="می‌توانید چند انبار مجزا (مثل انبارک آشپزخانه، انباری پارکینگ، انبار بالکن) تعریف و مدیریت کنید."
          maxWidth="md"
        >
          <div className="space-y-4">
            <form onSubmit={handleSaveWarehouse} className="space-y-3 p-3.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder={focusedField === 'whName' ? '' : 'نام انبار (مثلاً: انبار پارکینگ)'}
                  value={warehouseForm.name}
                  onFocus={() => setFocusedField('whName')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setWarehouseForm({ ...warehouseForm, name: e.target.value })}
                  className="hy-input px-3 py-1.5 text-xs rounded-lg"
                />
                <input
                  type="text"
                  placeholder={focusedField === 'whDesc' ? '' : 'توضیح کوتاه (اختیاری)'}
                  value={warehouseForm.description}
                  onFocus={() => setFocusedField('whDesc')}
                  onBlur={() => setFocusedField(null)}
                  onChange={(e) => setWarehouseForm({ ...warehouseForm, description: e.target.value })}
                  className="hy-input px-3 py-1.5 text-xs rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                {editingWarehouse && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWarehouse(null);
                      setWarehouseForm({ name: '', description: '' });
                    }}
                    className="px-3 py-1.5 text-xs text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface)] border border-[var(--hy-border)] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    انصراف
                  </button>
                )}
                <button
                  type="submit"
                  className="hy-btn-primary px-4 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {editingWarehouse ? 'ذخیره تغییر نام انبار' : '+ افزودن انبار جدید'}
                </button>
              </div>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {warehouses.map((wh) => (
                <div
                  key={wh.id}
                  className="hy-card p-3 rounded-xl flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[var(--hy-text)]">{wh.name}</div>
                    {wh.description && (
                      <div className="text-[11px] text-[var(--hy-text-muted)] mt-0.5">{wh.description}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWarehouse(wh);
                        setWarehouseForm({ name: wh.name, description: wh.description || '' });
                      }}
                      className="hy-icon-btn p-1.5 text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] rounded-md cursor-pointer"
                      title="ویرایش انبار"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {warehouses.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteWarehouse(wh.id)}
                        className="hy-icon-btn p-1.5 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded-md cursor-pointer"
                        title="حذف انبار"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {/* Shopping Category Color Coding Modal */}
      {isCategoryColorModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsCategoryColorModalOpen(false)}
          title="رنگ‌بندی دسته‌بندی‌های خرید"
          description="رنگ اختصاصی هر دسته خرید را انتخاب کنید."
          maxWidth="md"
        >
          <div className="space-y-3">
            {(Object.entries(CATEGORY_LABELS) as [ShoppingCategory, string][]).map(([key, label]) => {
              const currentColor =
                categoryColors[key] || DEFAULT_SHOPPING_CATEGORY_COLORS[key] || '#475569';
              return (
                <div
                  key={key}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] text-xs"
                >
                  <div className="flex items-center gap-2 font-semibold text-[var(--hy-text)]">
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
                          currentColor === sw.hex ? 'border-[var(--hy-text)] scale-110' : 'border-[var(--hy-surface)]'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {/* Scan Purchased Shopping List / Receipt Modal */}
      {isScanModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsScanModalOpen(false)}
          title="اسکن لیست خریداری شده و فاکتور فروشگاه"
          description="تصویر فاکتور یا یادداشت خرید را آپلود/عکاسی کنید یا متن فهرست را وارد نمایید تا اقلام استخراج و به انبارک اضافه شوند."
          maxWidth="2xl"
        >
          <form onSubmit={handleConfirmScannedPurchases} className="space-y-4">
            {/* Hidden file input */}
            <input
              ref={scanFileInputRef}
              type="file"
              accept="image/*"
              onChange={handleScanImageUpload}
              className="hidden"
            />

            {/* Upload & Text Input Area */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Photo / Camera Box */}
              <div className="p-3.5 rounded-xl border border-dashed border-[var(--hy-border)] bg-[var(--hy-surface-muted)] flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--hy-text)]">تصویر فاکتور یا لیست خرید</span>
                  {scanImageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setScanImageDataUrl('')}
                      className="text-[11px] text-[var(--hy-danger)] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <X className="w-3 h-3" />
                      <span>حذف تصویر</span>
                    </button>
                  )}
                </div>

                {scanImageDataUrl ? (
                  <div className="relative rounded-lg overflow-hidden border border-[var(--hy-border)] bg-[var(--hy-surface)] max-h-36 flex items-center justify-center">
                    <img
                      src={scanImageDataUrl}
                      alt="پیش‌نمایش فاکتور"
                      className="max-h-36 w-auto object-contain"
                    />
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--hy-text-muted)] leading-relaxed">
                    عکس از فاکتور سوپرمارکت، رسید کاغذی یا لیست خرید دست‌نویس خط‌خورده را بارگذاری کنید.
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => scanFileInputRef.current?.click()}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-border)] hover:border-[var(--hy-primary)] text-xs font-semibold text-[var(--hy-text)] cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>انتخاب تصویر</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsScanCameraOpen(true)}
                    className="hy-btn-soft flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>دوربین</span>
                  </button>
                </div>
              </div>

              {/* Text List Box */}
              <div className="hy-card p-3.5 rounded-xl flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[var(--hy-text)]">
                    یا درج متن فهرست خرید
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setScanRawText(
                        'شیر کم‌چرب ۲ بطری ۱۲۰۰۰۰\nگوجه فرنگی ۲ کیلوگرم ۹۵۰۰۰\nقرص ماشین ظرفشویی فینیش ۱ بسته ۴۸۰۰۰۰'
                      )
                    }
                    className="text-[11px] text-[var(--hy-primary)] hover:underline font-medium cursor-pointer whitespace-nowrap"
                  >
                    درج متن نمونه
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={scanRawText}
                  onChange={(e) => setScanRawText(e.target.value)}
                  placeholder="هر قلم در یک سطر؛ مثال:&#10;شیر ۲ بطری ۱۲۰۰۰۰&#10;برنج طارم ۵ کیلوگرم ۶۸۰۰۰۰"
                  className="hy-input w-full px-3 py-2 text-xs rounded-lg resize-none"
                />
              </div>
            </div>

            {/* Analyze Trigger */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleAnalyzeScan}
                disabled={isScanning}
                className="hy-btn-primary flex items-center gap-2 px-4 py-2 rounded-xl disabled:opacity-60 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {isScanning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{isScanning ? 'در حال اسکن و استخراج اقلام...' : 'تحلیل و استخراج اقلام خرید'}</span>
              </button>

              <button
                type="button"
                onClick={handleAddEmptyScanRow}
                className="flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] hover:text-[var(--hy-text)] text-[var(--hy-text-muted)] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>افزودن سطر دستی</span>
              </button>
            </div>

            {scanError && (
              <div className="hy-alert-danger p-2.5 rounded-xl text-xs">
                {scanError}
              </div>
            )}

            {scanInfoNote && (
              <div className="hy-alert-warning p-2.5 rounded-xl text-xs">
                {scanInfoNote}
              </div>
            )}

            {/* Unreadable Row Numbers Alert */}
            {scanUnreadableRows.length > 0 && (
              <div className="hy-alert-warning p-3 rounded-xl text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      ردیف‌های شماره{' '}
                      {scanUnreadableRows.map((u) => toPersianDigits(u.rowNumber)).join('، ')}{' '}
                      قابل خواندن نبودند
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddEmptyScanRow}
                    className="px-2.5 py-1 rounded-lg bg-[var(--hy-surface)] border border-[var(--hy-warning-border)] font-semibold text-[11px] cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    + افزودن ردیف جایگزین
                  </button>
                </div>
                <ul className="space-y-1 text-[11px] opacity-90 pr-5 list-disc">
                  {scanUnreadableRows.map((u) => (
                    <li key={`unread_${u.rowNumber}`}>
                      <strong>ردیف {toPersianDigits(u.rowNumber)}:</strong> {u.reason}
                      {u.rawText ? ` («${u.rawText}»)` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Extracted Items Review Section (Mirrors Batch Shopping List Registration UI) */}
            {(scannedRows.length > 0 || scanImageDataUrl) && (
              <div className="space-y-3 pt-2 border-t border-[var(--hy-border)]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                      نام فروشگاه / محل خرید (اختیاری)
                    </label>
                    <input
                      type="text"
                      placeholder="مثال: هایپراستار، شهروند، تره‌بار..."
                      value={scanStoreName}
                      onChange={(e) => setScanStoreName(e.target.value)}
                      className="hy-input w-full px-3 py-2 text-xs rounded-lg"
                    />
                  </div>
                  <div>
                    <PersianDatePicker
                      label="تاریخ خرید"
                      value={scanPurchaseDate}
                      onChange={(val) => setScanPurchaseDate(val)}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--hy-text)]">
                    اقلام فهرست ({toPersianDigits(scannedRows.length)} ردیف)
                  </span>
                  <button
                    type="button"
                    onClick={handleAddEmptyScanRow}
                    className="flex items-center gap-1 text-xs font-semibold text-[var(--hy-primary)] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ افزودن قلم دیگر</span>
                  </button>
                </div>

                <div className="space-y-3 max-h-72 overflow-y-auto pr-0.5">
                  {scannedRows.map((row, idx) => (
                    <div
                      key={row.rowId}
                      className={`p-3.5 rounded-xl border space-y-3 ${
                        row.selected
                          ? 'bg-[var(--hy-surface-muted)] border-[var(--hy-border)]'
                          : 'bg-[var(--hy-surface-muted)]/50 border-[var(--hy-border)] opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-[11px] font-bold text-[var(--hy-text)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              setScannedRows((prev) =>
                                prev.map((r) =>
                                  r.rowId === row.rowId ? { ...r, selected: e.target.checked } : r
                                )
                              )
                            }
                            className="rounded accent-[var(--hy-primary)] w-4 h-4 shrink-0 cursor-pointer"
                          />
                          <span>قلم شماره {toPersianDigits(row.rowNumber || idx + 1)}</span>
                          {row.matchedPendingId && (
                            <span className="hy-badge-success text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
                              تطبیق با لیست خرید
                            </span>
                          )}
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setScannedRows((prev) => prev.filter((r) => r.rowId !== row.rowId))
                          }
                          className="hy-icon-btn p-1 text-[var(--hy-text-subtle)] hover:text-[var(--hy-danger)] hover:bg-[var(--hy-danger-soft)] rounded-md cursor-pointer"
                          title="حذف این ردیف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Row 1: Item Title + Category */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--hy-text)] mb-1">
                            نام کالا <span className="text-[var(--hy-danger)]">*</span>
                          </label>
                          <input
                            type="text"
                            placeholder="مثال: شیر کم‌چرب، برنج، شوینده"
                            value={row.title}
                            onChange={(e) =>
                              setScannedRows((prev) =>
                                prev.map((r) =>
                                  r.rowId === row.rowId ? { ...r, title: e.target.value } : r
                                )
                              )
                            }
                            className="hy-input w-full px-3 py-2 text-xs font-semibold rounded-lg"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--hy-text)] mb-1">
                            دسته‌بندی کالا
                          </label>
                          <select
                            value={row.category}
                            onChange={(e) =>
                              setScannedRows((prev) =>
                                prev.map((r) =>
                                  r.rowId === row.rowId
                                    ? { ...r, category: e.target.value as ShoppingCategory }
                                    : r
                                )
                              )
                            }
                            className="hy-input w-full px-3 py-2 text-xs rounded-lg cursor-pointer"
                          >
                            {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Row 2: Quantity + Unit + Price */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--hy-text)] mb-1">
                            تعداد / مقدار
                          </label>
                          <input
                            type="number"
                            min="0.1"
                            step="any"
                            value={row.quantity}
                            onChange={(e) =>
                              setScannedRows((prev) =>
                                prev.map((r) =>
                                  r.rowId === row.rowId
                                    ? { ...r, quantity: Math.max(0.1, Number(e.target.value) || 1) }
                                    : r
                                )
                              )
                            }
                            className="hy-input w-full px-3 py-2 text-xs rounded-lg tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[var(--hy-text)] mb-1">
                            واحد اندازه‌گیری
                          </label>
                          <select
                            value={row.unitSelect}
                            onChange={(e) =>
                              setScannedRows((prev) =>
                                prev.map((r) =>
                                  r.rowId === row.rowId
                                    ? {
                                        ...r,
                                        unitSelect: e.target.value,
                                        unit: e.target.value === 'سایر' ? r.customUnit || 'عدد' : e.target.value,
                                      }
                                    : r
                                )
                              )
                            }
                            className="hy-input w-full px-3 py-2 text-xs rounded-lg cursor-pointer"
                          >
                            {UNIT_OPTIONS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                          {row.unitSelect === 'سایر' && (
                            <input
                              type="text"
                              placeholder="واحد دلخواه (مثلاً کارتن)"
                              value={row.customUnit}
                              onChange={(e) =>
                                setScannedRows((prev) =>
                                  prev.map((r) =>
                                    r.rowId === row.rowId
                                      ? { ...r, customUnit: e.target.value, unit: e.target.value || 'عدد' }
                                      : r
                                  )
                                )
                              }
                              className="hy-input mt-1.5 w-full px-3 py-1.5 text-xs rounded-lg"
                            />
                          )}
                        </div>

                        <div>
                          <CurrencyInput
                            label="قیمت (اختیاری)"
                            value={row.price}
                            onChange={(val) =>
                              setScannedRows((prev) =>
                                prev.map((r) =>
                                  r.rowId === row.rowId ? { ...r, price: val } : r
                                )
                              )
                            }
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Summary & Warehouse Destination */}
                <div className="hy-alert-warning p-3.5 rounded-xl space-y-2.5 text-xs">
                  <div className="flex items-center justify-between font-bold">
                    <span>
                      تعداد اقلام انتخابی: {toPersianDigits(scannedRows.filter((r) => r.selected && r.title.trim()).length)} قلم
                    </span>
                    <span className="tabular-nums">
                      جمع کل:{' '}
                      {formatCurrency(
                        scannedRows
                          .filter((r) => r.selected && r.title.trim())
                          .reduce((s, r) => s + (Number(r.price) || 0), 0)
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                    <label className="flex items-center gap-2 text-[11px] font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={scanAddToInventory}
                        onChange={(e) => setScanAddToInventory(e.target.checked)}
                        className="rounded accent-[var(--hy-primary)] w-3.5 h-3.5"
                      />
                      <span>افزودن خودکار اقلام اسکن‌شده به انبار</span>
                    </label>
                    {scanAddToInventory && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold shrink-0">انبار مقصد:</span>
                        <select
                          value={scanWarehouseId}
                          onChange={(e) => setScanWarehouseId(e.target.value)}
                          className="hy-input grow px-2.5 py-1.5 text-xs rounded-lg cursor-pointer"
                        >
                          {warehouses.map((wh) => (
                            <option key={wh.id} value={wh.id}>
                              {wh.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  <label className="flex items-center gap-2 text-[11px] font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scanRecordExpense}
                      onChange={(e) => setScanRecordExpense(e.target.checked)}
                      className="rounded accent-[var(--hy-primary)] w-3.5 h-3.5"
                    />
                    <span>ثبت جمع مبلغ فاکتور به‌عنوان هزینه خرید در بخش امور مالی و مخارج</span>
                  </label>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => setIsScanModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] hover:text-[var(--hy-text)] bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] rounded-xl cursor-pointer whitespace-nowrap"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={scannedRows.filter((r) => r.selected && r.title.trim()).length === 0}
                className="hy-btn-success px-5 py-2 text-xs font-semibold disabled:opacity-50 rounded-xl cursor-pointer whitespace-nowrap"
              >
                ثبت نهایی اقلام خریداری‌شده
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirmation */}
      {itemToDelete && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setItemToDelete(null)}
          onConfirm={() => {
            if (itemToDelete.type === 'shop') {
              onDeleteShoppingItem(itemToDelete.id);
            } else {
              onDeleteInventoryItem(itemToDelete.id);
            }
            setItemToDelete(null);
          }}
          title="حذف قلم کالا"
          message={`آیا از حذف «${itemToDelete.title}» اطمینان دارید؟`}
        />
      )}
      <CameraCaptureModal
        isOpen={isScanCameraOpen}
        onClose={() => setIsScanCameraOpen(false)}
        title="اسکن زنده فاکتور یا لیست خرید با دوربین"
        description="فاکتور فروشگاه یا یادداشت خرید را مقابل دوربین قرار دهید و عکس بگیرید"
        defaultFacingMode="environment"
        onFallbackUpload={() => scanFileInputRef.current?.click()}
        onCapture={(imgUrl) => {
          setScanImageDataUrl(imgUrl);
          setScanError(null);
          void runScanAnalysis(imgUrl, scanRawText);
        }}
      />
    </div>
  );
};
