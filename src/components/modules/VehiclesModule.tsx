import React, { useEffect, useMemo, useState } from 'react';
import {
  FamilyMember,
  FuelType,
  UserRole,
  Vehicle,
  VehicleLogCategory,
  VehicleLogMainGroup,
  VehicleServiceLog,
  VehicleType,
  NavigationDeepLink,
} from '../../types';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import { getDaysUntilPersianDate, getTodayPersian } from '../../utils/persianDate';
import {
  Car,
  Plus,
  Wrench,
  ShieldCheck,
  Fuel,
  FileCheck2,
  Gauge,
  Edit2,
  Trash2,
  AlertTriangle,
  Receipt,
  CheckCircle2,
  Disc,
  BatteryCharging,
  Droplets,
  Sparkles,
  FileWarning,
  Settings2,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { PersianDatePicker } from '../common/PersianDatePicker';
import { CurrencyInput } from '../common/CurrencyInput';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { IranPlateBadge, IranPlateInput } from '../common/IranLicensePlate';

const parseKmInput = (raw: string): number => {
  const ascii = raw
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString())
    .replace(/\D/g, '');
  return ascii ? Math.max(0, parseInt(ascii, 10) || 0) : 0;
};

interface VehiclesModuleProps {
  homeId: string;
  vehicles: Vehicle[];
  vehicleLogs: VehicleServiceLog[];
  familyMembers: FamilyMember[];
  currentUserRole?: UserRole;
  focusTarget?: NavigationDeepLink | null;
  onAddVehicle: (vehicle: Omit<Vehicle, 'id'>) => void;
  onUpdateVehicle: (vehicle: Vehicle) => void;
  onDeleteVehicle: (id: string) => void;
  onAddVehicleLog: (log: Omit<VehicleServiceLog, 'id'>) => void;
  onDeleteVehicleLog: (logId: string) => void;
}

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  sedan: 'خودرو سواری (سدان / هاچ‌بک)',
  suv: 'شاسی‌بلند / کراس‌اور',
  pickup: 'وانت / پیکاپ',
  van: 'ون / مینی‌بوس',
  motorcycle: 'موتورسیکلت',
  hybrid_ev: 'هیبریدی / تمام‌برقی',
  other: 'سایر وسایل نقلیه',
};

export const FUEL_TYPE_LABELS: Record<FuelType, string> = {
  petrol: 'بنزین',
  cng_petrol: 'دوگانه‌سوز (بنزین + CNG)',
  diesel: 'گازوئیل',
  hybrid: 'هیبرید',
  electric: 'تمام‌برقی',
};

export const VEHICLE_LOG_GROUPS: Record<
  VehicleLogMainGroup,
  {
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
    categories: Array<{ id: VehicleLogCategory; label: string }>;
  }
> = {
  periodic_service: {
    label: 'سرویس‌های دوره‌ای و نگهداری',
    description: 'روغن موتور، فیلترها، تسمه تایم، ضدیخ، شمع و سرویس‌های کیلومتری',
    icon: Gauge,
    tone: 'text-sky-700 bg-sky-50 border-sky-200',
    categories: [
      { id: 'engine_oil', label: 'تعویض روغن موتور و فیلترها' },
      { id: 'gearbox_oil', label: 'روغن گیربکس و هیدرولیک' },
      { id: 'timing_belt', label: 'تسمه تایم و تسمه دینام' },
      { id: 'cooling_ac', label: 'ضدیخ، رادیاتور و سرویس کولر' },
      { id: 'spark_injector', label: 'شمع، وایر و شستشوی انژکتور' },
    ],
  },
  repair_parts: {
    label: 'تعمیرات فنی و قطعات مصرفی',
    description: 'لنت و دیسک ترمز، لاستیک، باتری، جلوبندی و صافکاری/کارواش',
    icon: Wrench,
    tone: 'text-amber-700 bg-amber-50 border-amber-200',
    categories: [
      { id: 'brake_pads', label: 'لنت، دیسک و سیستم ترمز' },
      { id: 'tires_alignment', label: 'لاستیک، رینگ، بالانس و پنچرگیری' },
      { id: 'battery_electrical', label: 'باتری، دینام، استارت و برق' },
      { id: 'suspension_steering', label: 'جلوبندی، کمک‌فنر و فرمان' },
      { id: 'body_paint_wash', label: 'صافکاری، نقاشی و کارواش / دیتیلینگ' },
    ],
  },
  insurance_legal: {
    label: 'بیمه، معاینه فنی و مدارک قانونی',
    description: 'بیمه شخص ثالث، بیمه بدنه، معاینه فنی، عوارض و جرایم',
    icon: ShieldCheck,
    tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    categories: [
      { id: 'third_party_insurance', label: 'تمدید بیمه شخص ثالث' },
      { id: 'body_insurance', label: 'تمدید بیمه بدنه' },
      { id: 'technical_inspection', label: 'معاینه فنی خودرو' },
      { id: 'vehicle_tax_tolls', label: 'عوارض آزادراه، طرح ترافیک و سالانه' },
      { id: 'fines_violations', label: 'پرداخت خلافی و جرایم' },
    ],
  },
  fuel_tolls: {
    label: 'سوخت، پارکینگ و هزینه‌های جاری',
    description: 'بنزین، شارژ، پارکینگ و سایر هزینه‌های روزمره خودرو',
    icon: Fuel,
    tone: 'text-purple-700 bg-purple-50 border-purple-200',
    categories: [
      { id: 'fuel', label: 'سوخت‌گیری (بنزین / گاز / شارژ)' },
      { id: 'parking_care', label: 'پارکینگ و نگهداری' },
      { id: 'other', label: 'سایر هزینه‌های خودرو' },
    ],
  },
};

export const getVehicleLogCategoryLabel = (cat: VehicleLogCategory): string => {
  for (const grp of Object.values(VEHICLE_LOG_GROUPS)) {
    const found = grp.categories.find((c) => c.id === cat);
    if (found) return found.label;
  }
  return 'سایر';
};

export const VehiclesModule: React.FC<VehiclesModuleProps> = ({
  homeId,
  vehicles,
  vehicleLogs,
  familyMembers,
  currentUserRole = 'owner',
  focusTarget,
  onAddVehicle,
  onUpdateVehicle,
  onDeleteVehicle,
  onAddVehicleLog,
  onDeleteVehicleLog,
}) => {
  const today = useMemo(() => getTodayPersian().str, []);
  const isAdminOrOwner = currentUserRole === 'owner' || currentUserRole === 'admin';

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('all');
  const [activeGroupFilter, setActiveGroupFilter] = useState<'all' | VehicleLogMainGroup>('all');
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'categories' | 'history'>('overview');
  const [highlightedVehicleId, setHighlightedVehicleId] = useState<string | null>(null);

  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [deletingVehicleId, setDeletingVehicleId] = useState<string | null>(null);

  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);

  useEffect(() => {
    if (!focusTarget || focusTarget.module !== 'vehicles') return;
    const rawId = focusTarget.itemId?.trim();
    const rawTitle = focusTarget.itemTitle?.trim().toLowerCase();

    const matched =
      (rawId && vehicles.find((v) => v.id === rawId)) ||
      (rawTitle &&
        vehicles.find((v) => {
          const n = v.name.trim().toLowerCase();
          return rawTitle.includes(n) || n.includes(rawTitle);
        })) ||
      null;

    if (!matched) return;
    setSelectedVehicleId(matched.id);
    setActiveSubTab('overview');
    setHighlightedVehicleId(matched.id);

    const t1 = window.setTimeout(() => {
      document.getElementById(`hy-vehicle-${matched.id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 120);
    const t2 = window.setTimeout(() => setHighlightedVehicleId(null), 3600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [focusTarget, vehicles]);

  const [vehicleForm, setVehicleForm] = useState<{
    name: string;
    vehicleType: VehicleType;
    brand: string;
    model: string;
    year: string;
    plateNumber: string;
    color: string;
    fuelType: FuelType;
    currentMileageKm: number;
    nextOilChangeKm: number;
    nextServiceDate: string;
    thirdPartyInsuranceExpiry: string;
    bodyInsuranceExpiry: string;
    technicalInspectionExpiry: string;
    fuelCardNumber: string;
    driverMemberName: string;
    notes: string;
  }>({
    name: '',
    vehicleType: 'sedan',
    brand: '',
    model: '',
    year: '',
    plateNumber: '',
    color: '',
    fuelType: 'petrol',
    currentMileageKm: 0,
    nextOilChangeKm: 0,
    nextServiceDate: '',
    thirdPartyInsuranceExpiry: '',
    bodyInsuranceExpiry: '',
    technicalInspectionExpiry: '',
    fuelCardNumber: '',
    driverMemberName: familyMembers[0]?.name || '',
    notes: '',
  });

  const [logForm, setLogForm] = useState<{
    vehicleId: string;
    mainGroup: VehicleLogMainGroup;
    category: VehicleLogCategory;
    title: string;
    date: string;
    mileageKm: number;
    nextDueMileageKm: number;
    nextDueDate: string;
    cost: number;
    serviceCenterName: string;
    recordAsExpense: boolean;
    notes: string;
  }>({
    vehicleId: vehicles[0]?.id || '',
    mainGroup: 'periodic_service',
    category: 'engine_oil',
    title: '',
    date: today,
    mileageKm: vehicles[0]?.currentMileageKm || 0,
    nextDueMileageKm: 0,
    nextDueDate: '',
    cost: 0,
    serviceCenterName: '',
    recordAsExpense: true,
    notes: '',
  });

  const filteredVehicles = useMemo(() => {
    if (selectedVehicleId === 'all') return vehicles;
    return vehicles.filter((v) => v.id === selectedVehicleId);
  }, [vehicles, selectedVehicleId]);

  const filteredLogs = useMemo(() => {
    return vehicleLogs.filter((l) => {
      if (selectedVehicleId !== 'all' && l.vehicleId !== selectedVehicleId) return false;
      if (activeGroupFilter !== 'all' && l.mainGroup !== activeGroupFilter) return false;
      return true;
    });
  }, [vehicleLogs, selectedVehicleId, activeGroupFilter]);

  const totalVehiclesSpend = useMemo(
    () => filteredLogs.reduce((sum, l) => sum + (l.cost || 0), 0),
    [filteredLogs]
  );

  // Upcoming legal / service alerts across selected vehicles
  const vehicleAlerts = useMemo(() => {
    const list: Array<{
      id: string;
      vehicleName: string;
      label: string;
      dueDate?: string;
      daysLeft?: number;
      kmLeft?: number;
      isUrgent: boolean;
    }> = [];

    filteredVehicles.forEach((v) => {
      const checkDate = (label: string, dateStr?: string) => {
        if (!dateStr) return;
        const d = getDaysUntilPersianDate(dateStr);
        if (d <= 30) {
          list.push({
            id: `${v.id}_${label}`,
            vehicleName: v.name,
            label,
            dueDate: dateStr,
            daysLeft: d,
            isUrgent: d <= 7,
          });
        }
      };

      checkDate('انقضای بیمه شخص ثالث', v.thirdPartyInsuranceExpiry);
      checkDate('انقضای بیمه بدنه', v.bodyInsuranceExpiry);
      checkDate('سررسید معاینه فنی', v.technicalInspectionExpiry);
      checkDate('موعد سرویس دوره‌ای', v.nextServiceDate);

      if (v.nextOilChangeKm && v.nextOilChangeKm > 0) {
        const kmDiff = v.nextOilChangeKm - v.currentMileageKm;
        if (kmDiff <= 1000) {
          list.push({
            id: `${v.id}_oil_km`,
            vehicleName: v.name,
            label: 'تعویض روغن موتور (کیلومتری)',
            kmLeft: kmDiff,
            isUrgent: kmDiff <= 250,
          });
        }
      }
    });

    return list;
  }, [filteredVehicles]);

  // Group spending summary per main category
  const groupTotals = useMemo(() => {
    const totals: Record<VehicleLogMainGroup, { count: number; totalCost: number }> = {
      periodic_service: { count: 0, totalCost: 0 },
      repair_parts: { count: 0, totalCost: 0 },
      insurance_legal: { count: 0, totalCost: 0 },
      fuel_tolls: { count: 0, totalCost: 0 },
    };
    vehicleLogs
      .filter((l) => selectedVehicleId === 'all' || l.vehicleId === selectedVehicleId)
      .forEach((l) => {
        const grp = totals[l.mainGroup] || totals.periodic_service;
        grp.count += 1;
        grp.totalCost += l.cost || 0;
      });
    return totals;
  }, [vehicleLogs, selectedVehicleId]);

  const openAddVehicleModal = () => {
    setEditingVehicle(null);
    setVehicleForm({
      name: '',
      vehicleType: 'sedan',
      brand: '',
      model: '',
      year: '',
      plateNumber: '',
      color: '',
      fuelType: 'petrol',
      currentMileageKm: 0,
      nextOilChangeKm: 0,
      nextServiceDate: '',
      thirdPartyInsuranceExpiry: '',
      bodyInsuranceExpiry: '',
      technicalInspectionExpiry: '',
      fuelCardNumber: '',
      driverMemberName: familyMembers[0]?.name || '',
      notes: '',
    });
    setIsVehicleModalOpen(true);
  };

  const openEditVehicleModal = (v: Vehicle) => {
    setEditingVehicle(v);
    setVehicleForm({
      name: v.name,
      vehicleType: v.vehicleType,
      brand: v.brand,
      model: v.model,
      year: v.year || '',
      plateNumber: v.plateNumber,
      color: v.color || '',
      fuelType: v.fuelType,
      currentMileageKm: v.currentMileageKm,
      nextOilChangeKm: v.nextOilChangeKm || 0,
      nextServiceDate: v.nextServiceDate || '',
      thirdPartyInsuranceExpiry: v.thirdPartyInsuranceExpiry || '',
      bodyInsuranceExpiry: v.bodyInsuranceExpiry || '',
      technicalInspectionExpiry: v.technicalInspectionExpiry || '',
      fuelCardNumber: v.fuelCardNumber || '',
      driverMemberName: v.driverMemberName || '',
      notes: v.notes || '',
    });
    setIsVehicleModalOpen(true);
  };

  const openAddLogModal = (
    presetGroup?: VehicleLogMainGroup,
    presetCat?: VehicleLogCategory
  ) => {
    const targetV =
      (selectedVehicleId !== 'all'
        ? vehicles.find((v) => v.id === selectedVehicleId)
        : vehicles[0]) || vehicles[0];
    const grp = presetGroup || 'periodic_service';
    const cat = presetCat || VEHICLE_LOG_GROUPS[grp].categories[0].id;

    setLogForm({
      vehicleId: targetV?.id || '',
      mainGroup: grp,
      category: cat,
      title: presetCat ? getVehicleLogCategoryLabel(presetCat) : '',
      date: today,
      mileageKm: targetV?.currentMileageKm || 0,
      nextDueMileageKm: 0,
      nextDueDate: '',
      cost: 0,
      serviceCenterName: '',
      recordAsExpense: true,
      notes: '',
    });
    setIsLogModalOpen(true);
  };

  const handleSaveVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleForm.name.trim()) return;

    const payload = {
      homeId,
      name: vehicleForm.name.trim(),
      vehicleType: vehicleForm.vehicleType,
      brand: vehicleForm.brand.trim(),
      model: vehicleForm.model.trim(),
      year: vehicleForm.year.trim() || undefined,
      plateNumber: vehicleForm.plateNumber.trim(),
      color: vehicleForm.color.trim() || undefined,
      fuelType: vehicleForm.fuelType,
      currentMileageKm: Math.max(0, Number(vehicleForm.currentMileageKm) || 0),
      nextOilChangeKm:
        vehicleForm.nextOilChangeKm > 0 ? Number(vehicleForm.nextOilChangeKm) : undefined,
      nextServiceDate: vehicleForm.nextServiceDate || undefined,
      thirdPartyInsuranceExpiry: vehicleForm.thirdPartyInsuranceExpiry || undefined,
      bodyInsuranceExpiry: vehicleForm.bodyInsuranceExpiry || undefined,
      technicalInspectionExpiry: vehicleForm.technicalInspectionExpiry || undefined,
      fuelCardNumber: vehicleForm.fuelCardNumber.trim() || undefined,
      driverMemberName: vehicleForm.driverMemberName.trim() || undefined,
      notes: vehicleForm.notes.trim() || undefined,
    };

    if (editingVehicle) {
      onUpdateVehicle({ ...editingVehicle, ...payload });
    } else {
      onAddVehicle(payload);
    }

    setIsVehicleModalOpen(false);
    setEditingVehicle(null);
  };

  const handleSaveLog = (e: React.FormEvent) => {
    e.preventDefault();
    const targetV = vehicles.find((v) => v.id === logForm.vehicleId);
    if (!targetV || !logForm.title.trim()) return;

    onAddVehicleLog({
      homeId,
      vehicleId: targetV.id,
      vehicleName: targetV.name,
      mainGroup: logForm.mainGroup,
      category: logForm.category,
      title: logForm.title.trim(),
      date: logForm.date || today,
      mileageKm: logForm.mileageKm > 0 ? logForm.mileageKm : undefined,
      nextDueMileageKm: logForm.nextDueMileageKm > 0 ? logForm.nextDueMileageKm : undefined,
      nextDueDate: logForm.nextDueDate || undefined,
      cost: Math.max(0, Math.round(logForm.cost || 0)),
      serviceCenterName: logForm.serviceCenterName.trim() || undefined,
      recordAsExpense: logForm.recordAsExpense,
      notes: logForm.notes.trim() || undefined,
    });

    setIsLogModalOpen(false);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="hy-card p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--hy-text-muted)] mb-1">
            <span>مدیریت کامل وسایل نقلیه خانواده</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{toPersianDigits(vehicles.length)} خودرو ثبت‌شده</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--hy-text)]">
            خودرو، دسته‌بندی سرویس‌ها و مخارج نقلیه
          </h2>
          <p className="text-xs text-[var(--hy-text-muted)] mt-0.5">
            ثبت مشخصات فنی، پلاک، کیلومتر کارکرد، سرویس‌های دوره‌ای، بیمه شخص ثالث و بدنه، معاینه فنی و سوخت
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {vehicles.length > 0 && (
            <button
              type="button"
              onClick={() => openAddLogModal()}
              className="hy-btn-soft inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border border-[var(--hy-primary-soft-border)] cursor-pointer"
            >
              <Wrench className="w-4 h-4" />
              <span>ثبت سرویس / هزینه خودرو</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAddVehicleModal}
            className="hy-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>افزودن خودرو جدید</span>
          </button>
        </div>
      </div>

      {/* Empty State if no vehicles yet */}
      {vehicles.length === 0 ? (
        <div className="space-y-6">
          <div className="hy-card p-10 rounded-2xl text-center space-y-3">
            <Car className="w-11 h-11 text-[var(--hy-primary)] mx-auto" />
            <h3 className="text-sm font-bold text-[var(--hy-text)]">
              هنوز خودرویی در این خانه ثبت نشده است
            </h3>
            <p className="text-xs text-[var(--hy-text-muted)] max-w-md mx-auto leading-relaxed">
              خودرو یا موتورسیکلت خانواده را ثبت کنید تا زمان تعویض روغن، تسمه تایم، تمدید بیمه شخص ثالث و بدنه، معاینه فنی و تمام هزینه‌های خودرو به‌صورت منظم پیگیری شوند.
            </p>
            <button
              type="button"
              onClick={openAddVehicleModal}
              className="hy-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ثبت اولین خودرو</span>
            </button>
          </div>

          {/* Preview of Complete Vehicle Categories */}
          <div className="hy-card p-5 rounded-2xl space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-[var(--hy-border)]">
              <Settings2 className="w-4 h-4 text-[var(--hy-primary)]" />
              <h3 className="text-sm font-bold text-[var(--hy-text)]">
                دسته‌بندی‌های کامل خودرو در خانه‌یار
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(Object.entries(VEHICLE_LOG_GROUPS) as Array<[VehicleLogMainGroup, typeof VEHICLE_LOG_GROUPS.periodic_service]>).map(
                ([grpKey, grp]) => {
                  const Icon = grp.icon;
                  return (
                    <div
                      key={grpKey}
                      className="p-4 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] space-y-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <div className={`p-2 rounded-lg border ${grp.tone}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[var(--hy-text)]">{grp.label}</div>
                          <div className="text-[11px] text-[var(--hy-text-muted)]">{grp.description}</div>
                        </div>
                      </div>
                      <ul className="space-y-1 pr-2 text-[11px] text-[var(--hy-text-muted)]">
                        {grp.categories.map((c) => (
                          <li key={c.id} className="flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--hy-primary)] shrink-0" />
                            <span>{c.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                }
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Vehicle Selector + Sub-navigation Tabs */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 bg-[var(--hy-surface)] p-1 rounded-xl border border-[var(--hy-border)] text-xs font-semibold">
              <button
                type="button"
                onClick={() => setSelectedVehicleId('all')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                  selectedVehicleId === 'all'
                    ? 'hy-btn-primary'
                    : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                }`}
              >
                همه خودروها ({toPersianDigits(vehicles.length)})
              </button>
              {vehicles.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVehicleId(v.id)}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors flex items-center gap-1.5 ${
                    selectedVehicleId === v.id
                      ? 'hy-btn-primary'
                      : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                  }`}
                >
                  <Car className="w-3.5 h-3.5" />
                  <span>{v.name}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 bg-[var(--hy-surface)] p-1 rounded-xl border border-[var(--hy-border)] text-xs font-semibold">
              {(
                [
                  { id: 'overview', label: 'مشخصات و وضعیت بیمه‌ها' },
                  { id: 'categories', label: 'دسته‌بندی‌های خودرو' },
                  { id: 'history', label: `سوابق و هزینه‌ها (${toPersianDigits(filteredLogs.length)})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    activeSubTab === tab.id
                      ? 'hy-btn-primary'
                      : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Alerts Strip if any expiry/mileage is near */}
          {vehicleAlerts.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <span>هشدار سررسید مدارک و سرویس خودرو ({toPersianDigits(vehicleAlerts.length)} مورد)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {vehicleAlerts.map((al) => (
                  <div
                    key={al.id}
                    className="p-2.5 rounded-xl bg-white border border-amber-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-stone-900 truncate">{al.vehicleName}</div>
                      <div className="text-[11px] text-stone-600 truncate">{al.label}</div>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 tabular-nums ${
                        al.isUrgent ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {al.kmLeft !== undefined
                        ? al.kmLeft <= 0
                          ? 'رد شده!'
                          : `${toPersianDigits(al.kmLeft)} کم مانده`
                        : al.daysLeft !== undefined
                          ? al.daysLeft < 0
                            ? 'منقضی شده!'
                            : `${toPersianDigits(al.daysLeft)} روز مانده`
                          : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 1: Overview & Vehicle Cards */}
          {activeSubTab === 'overview' && (
            <div className="space-y-5">
              {/* Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="hy-card p-4 rounded-2xl space-y-1">
                  <div className="text-xs text-[var(--hy-text-muted)]">جمع کل هزینه‌های خودرو</div>
                  <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
                    {formatCurrency(totalVehiclesSpend)}
                  </div>
                </div>
                <div className="hy-card p-4 rounded-2xl space-y-1">
                  <div className="text-xs text-[var(--hy-text-muted)]">سرویس و مدارک نزدیک سررسید</div>
                  <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
                    {toPersianDigits(vehicleAlerts.length)} مورد
                  </div>
                </div>
                <div className="hy-card p-4 rounded-2xl space-y-1">
                  <div className="text-xs text-[var(--hy-text-muted)]">تعداد سوابق ثبت‌شده</div>
                  <div className="text-lg font-extrabold text-[var(--hy-text)] tabular-nums">
                    {toPersianDigits(filteredLogs.length)} رکورد
                  </div>
                </div>
              </div>

              {/* Vehicle Specification Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredVehicles.map((v) => (
                  <div
                    key={v.id}
                    id={`hy-vehicle-${v.id}`}
                    className={`hy-card p-5 rounded-2xl space-y-4 transition-all ${
                      highlightedVehicleId === v.id
                        ? 'ring-2 ring-[var(--hy-primary)] border-[var(--hy-primary)]'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl hy-btn-soft border border-[var(--hy-primary-soft-border)] flex items-center justify-center shrink-0">
                          <Car className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-[var(--hy-text)] truncate">
                            {v.name}
                          </h3>
                          <div className="text-[11px] text-[var(--hy-text-muted)] flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span>{VEHICLE_TYPE_LABELS[v.vehicleType]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{FUEL_TYPE_LABELS[v.fuelType]}</span>
                            {v.year && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">مدل {toPersianDigits(v.year)}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {isAdminOrOwner && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditVehicleModal(v)}
                            className="p-2 rounded-lg text-[var(--hy-text-muted)] hover:bg-[var(--hy-surface-muted)] cursor-pointer"
                            title="ویرایش مشخصات خودرو"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingVehicleId(v.id)}
                            className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="حذف خودرو"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Specs Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                        <div className="text-[10px] text-[var(--hy-text-muted)] mb-1">پلاک</div>
                        <div className="mt-0.5">
                          <IranPlateBadge
                            plateNumber={v.plateNumber}
                            isMotorcycle={v.vehicleType === 'motorcycle'}
                          />
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                        <div className="text-[10px] text-[var(--hy-text-muted)]">کارکرد فعلی</div>
                        <div className="font-bold text-[var(--hy-text)] mt-0.5 tabular-nums">
                          {toPersianDigits(v.currentMileageKm.toLocaleString())} کیلومتر
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)]">
                        <div className="text-[10px] text-[var(--hy-text-muted)]">تعویض روغن بعدی</div>
                        <div className="font-bold text-[var(--hy-text)] mt-0.5 tabular-nums">
                          {v.nextOilChangeKm
                            ? `${toPersianDigits(v.nextOilChangeKm.toLocaleString())} کم`
                            : 'تعیین نشده'}
                        </div>
                      </div>
                    </div>

                    {/* Insurance & Inspection Deadlines */}
                    <div className="divide-y divide-[var(--hy-border)] text-xs border border-[var(--hy-border)] rounded-xl overflow-hidden">
                      <div className="px-3 py-2 flex items-center justify-between bg-[var(--hy-surface)]">
                        <span className="text-[var(--hy-text-muted)] flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          بیمه شخص ثالث
                        </span>
                        <span className="font-semibold text-[var(--hy-text)] tabular-nums">
                          {v.thirdPartyInsuranceExpiry
                            ? toPersianDigits(v.thirdPartyInsuranceExpiry)
                            : 'ثبت نشده'}
                        </span>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between bg-[var(--hy-surface)]">
                        <span className="text-[var(--hy-text-muted)] flex items-center gap-1.5">
                          <FileWarning className="w-3.5 h-3.5 text-sky-600" />
                          بیمه بدنه
                        </span>
                        <span className="font-semibold text-[var(--hy-text)] tabular-nums">
                          {v.bodyInsuranceExpiry
                            ? toPersianDigits(v.bodyInsuranceExpiry)
                            : 'ثبت نشده'}
                        </span>
                      </div>
                      <div className="px-3 py-2 flex items-center justify-between bg-[var(--hy-surface)]">
                        <span className="text-[var(--hy-text-muted)] flex items-center gap-1.5">
                          <FileCheck2 className="w-3.5 h-3.5 text-amber-600" />
                          معاینه فنی
                        </span>
                        <span className="font-semibold text-[var(--hy-text)] tabular-nums">
                          {v.technicalInspectionExpiry
                            ? toPersianDigits(v.technicalInspectionExpiry)
                            : 'ثبت نشده'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="text-[11px] text-[var(--hy-text-subtle)] truncate">
                        {v.driverMemberName ? `راننده اصلی: ${v.driverMemberName}` : ''}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVehicleId(v.id);
                          openAddLogModal('periodic_service', 'engine_oil');
                        }}
                        className="hy-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--hy-primary-soft-border)] cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>ثبت سرویس یا هزینه</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: Complete Structured Vehicle Categories */}
          {activeSubTab === 'categories' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(Object.entries(VEHICLE_LOG_GROUPS) as Array<[VehicleLogMainGroup, typeof VEHICLE_LOG_GROUPS.periodic_service]>).map(
                ([grpKey, grp]) => {
                  const Icon = grp.icon;
                  const summary = groupTotals[grpKey];
                  return (
                    <div key={grpKey} className="hy-card p-5 rounded-2xl space-y-4">
                      <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--hy-border)]">
                        <div className="flex items-center gap-2.5">
                          <div className={`p-2.5 rounded-xl border ${grp.tone}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-[var(--hy-text)]">{grp.label}</h3>
                            <p className="text-[11px] text-[var(--hy-text-muted)]">{grp.description}</p>
                          </div>
                        </div>
                        <div className="text-left text-[11px] shrink-0 tabular-nums">
                          <div className="font-bold text-[var(--hy-text)]">
                            {formatCurrency(summary.totalCost)}
                          </div>
                          <div className="text-[var(--hy-text-subtle)]">
                            {toPersianDigits(summary.count)} مورد
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {grp.categories.map((cat) => {
                          const catCount = vehicleLogs.filter(
                            (l) =>
                              l.category === cat.id &&
                              (selectedVehicleId === 'all' || l.vehicleId === selectedVehicleId)
                          ).length;
                          const catCost = vehicleLogs
                            .filter(
                              (l) =>
                                l.category === cat.id &&
                                (selectedVehicleId === 'all' || l.vehicleId === selectedVehicleId)
                            )
                            .reduce((s, l) => s + (l.cost || 0), 0);

                          return (
                            <div
                              key={cat.id}
                              className="p-2.5 rounded-xl bg-[var(--hy-surface-muted)] border border-[var(--hy-border)] flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-[var(--hy-text)] truncate">
                                  {cat.label}
                                </div>
                                <div className="text-[10px] text-[var(--hy-text-subtle)] tabular-nums">
                                  {catCount > 0
                                    ? `${toPersianDigits(catCount)} بار · مجموع ${formatCurrency(catCost)}`
                                    : 'هنوز موردی ثبت نشده'}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => openAddLogModal(grpKey, cat.id)}
                                className="hy-btn-soft inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-[var(--hy-primary-soft-border)] shrink-0 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>ثبت</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}

          {/* TAB 3: Vehicle Service & Cost History */}
          {activeSubTab === 'history' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5 bg-[var(--hy-surface)] p-1 rounded-xl border border-[var(--hy-border)] text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setActiveGroupFilter('all')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                    activeGroupFilter === 'all'
                      ? 'hy-btn-primary'
                      : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                  }`}
                >
                  همه دسته‌ها
                </button>
                {(Object.entries(VEHICLE_LOG_GROUPS) as Array<[VehicleLogMainGroup, typeof VEHICLE_LOG_GROUPS.periodic_service]>).map(
                  ([key, grp]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveGroupFilter(key)}
                      className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                        activeGroupFilter === key
                          ? 'hy-btn-primary'
                          : 'text-[var(--hy-text-muted)] hover:text-[var(--hy-text)]'
                      }`}
                    >
                      {grp.label}
                    </button>
                  )
                )}
              </div>

              {filteredLogs.length === 0 ? (
                <div className="hy-card p-10 rounded-2xl text-center space-y-2">
                  <Receipt className="w-9 h-9 text-[var(--hy-text-subtle)] mx-auto" />
                  <p className="text-xs font-semibold text-[var(--hy-text)]">
                    هنوز سابقه سرویس یا هزینه‌ای در این دسته ثبت نشده است
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      openAddLogModal(
                        activeGroupFilter === 'all' ? 'periodic_service' : activeGroupFilter
                      )
                    }
                    className="hy-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer mt-2"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>ثبت سابقه جدید</span>
                  </button>
                </div>
              ) : (
                <div className="hy-card rounded-2xl divide-y divide-[var(--hy-border)]">
                  {filteredLogs.map((log) => {
                    const grpMeta =
                      VEHICLE_LOG_GROUPS[log.mainGroup] || VEHICLE_LOG_GROUPS.periodic_service;
                    const GrpIcon = grpMeta.icon;
                    return (
                      <div
                        key={log.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className={`p-2 rounded-xl border shrink-0 ${grpMeta.tone}`}>
                            <GrpIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--hy-text-muted)]">
                              <span className="font-bold text-[var(--hy-primary)]">
                                {log.vehicleName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{getVehicleLogCategoryLabel(log.category)}</span>
                            </div>
                            <div className="text-xs font-bold text-[var(--hy-text)]">
                              {log.title}
                            </div>
                            <div className="text-[11px] text-[var(--hy-text-subtle)] flex flex-wrap items-center gap-2 tabular-nums">
                              <span>تاریخ: {toPersianDigits(log.date)}</span>
                              {log.mileageKm && log.mileageKm > 0 && (
                                <span>· کارکرد: {toPersianDigits(log.mileageKm.toLocaleString())} کم</span>
                              )}
                              {log.nextDueDate && (
                                <span>· موعد بعدی: {toPersianDigits(log.nextDueDate)}</span>
                              )}
                              {log.serviceCenterName && <span>· مرکز: {log.serviceCenterName}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <div className="text-left">
                            <div className="text-sm font-extrabold text-[var(--hy-text)] tabular-nums">
                              {formatCurrency(log.cost)}
                            </div>
                            {log.recordAsExpense && (
                              <div className="text-[10px] text-emerald-700 flex items-center gap-1 justify-end">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>ثبت در امور مالی</span>
                              </div>
                            )}
                          </div>
                          {isAdminOrOwner && (
                            <button
                              type="button"
                              onClick={() => setDeletingLogId(log.id)}
                              className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="حذف سابقه"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Add / Edit Vehicle Modal */}
      {isVehicleModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => {
            setIsVehicleModalOpen(false);
            setEditingVehicle(null);
          }}
          title={editingVehicle ? 'ویرایش مشخصات خودرو' : 'ثبت خودرو یا وسیله نقلیه جدید'}
          description="مشخصات کامل وسیله نقلیه، نوع سوخت، کارکرد و تاریخ سررسید بیمه‌ها و معاینه فنی را وارد کنید."
          maxWidth="lg"
        >
          <form onSubmit={handleSaveVehicle} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  نام یا عنوان خودرو <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="مثال: پژو ۲۰۷ سفید، خودرو خانواده"
                  value={vehicleForm.name}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, name: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  نوع وسیله نقلیه
                </label>
                <select
                  value={vehicleForm.vehicleType}
                  onChange={(e) => {
                    const nextType = e.target.value as VehicleType;
                    const wasMoto = vehicleForm.vehicleType === 'motorcycle';
                    const isNextMoto = nextType === 'motorcycle';
                    setVehicleForm({
                      ...vehicleForm,
                      vehicleType: nextType,
                      plateNumber: wasMoto !== isNextMoto ? '' : vehicleForm.plateNumber,
                    });
                  }}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl cursor-pointer"
                >
                  {(Object.keys(VEHICLE_TYPE_LABELS) as VehicleType[]).map((vt) => (
                    <option key={vt} value={vt}>
                      {VEHICLE_TYPE_LABELS[vt]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  برند / سازنده
                </label>
                <input
                  type="text"
                  placeholder="ایران‌خودرو، هیوندای..."
                  value={vehicleForm.brand}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, brand: e.target.value })}
                  className="hy-input w-full px-3 py-2 text-sm rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  مدل و تیپ
                </label>
                <input
                  type="text"
                  placeholder="پانوراما اتومات"
                  value={vehicleForm.model}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, model: e.target.value })}
                  className="hy-input w-full px-3 py-2 text-sm rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  سال ساخت
                </label>
                <input
                  type="text"
                  placeholder="۱۴۰۲"
                  value={vehicleForm.year}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, year: e.target.value })}
                  className="hy-input w-full px-3 py-2 text-sm rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  نوع سوخت
                </label>
                <select
                  value={vehicleForm.fuelType}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, fuelType: e.target.value as FuelType })
                  }
                  className="hy-input w-full px-3 py-2 text-sm rounded-xl cursor-pointer"
                >
                  {(Object.keys(FUEL_TYPE_LABELS) as FuelType[]).map((ft) => (
                    <option key={ft} value={ft}>
                      {FUEL_TYPE_LABELS[ft]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1.5">
                {vehicleForm.vehicleType === 'motorcycle'
                  ? 'شماره پلاک موتورسیکلت (استاندارد ایران)'
                  : 'شماره پلاک خودرو (استاندارد ایران)'}
              </label>
              <IranPlateInput
                isMotorcycle={vehicleForm.vehicleType === 'motorcycle'}
                value={vehicleForm.plateNumber}
                onChange={(formatted) => setVehicleForm({ ...vehicleForm, plateNumber: formatted })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  کیلومتر کارکرد فعلی
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="0"
                  value={vehicleForm.currentMileageKm > 0 ? String(vehicleForm.currentMileageKm) : ''}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) =>
                    setVehicleForm({
                      ...vehicleForm,
                      currentMileageKm: parseKmInput(e.target.value),
                    })
                  }
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl tabular-nums text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  کیلومتر تعویض روغن بعدی
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="0"
                  value={vehicleForm.nextOilChangeKm > 0 ? String(vehicleForm.nextOilChangeKm) : ''}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) =>
                    setVehicleForm({
                      ...vehicleForm,
                      nextOilChangeKm: parseKmInput(e.target.value),
                    })
                  }
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl tabular-nums text-left"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <PersianDatePicker
                label="انقضای بیمه شخص ثالث (اختیاری)"
                value={vehicleForm.thirdPartyInsuranceExpiry}
                onChange={(val) =>
                  setVehicleForm({ ...vehicleForm, thirdPartyInsuranceExpiry: val })
                }
              />
              <PersianDatePicker
                label="انقضای بیمه بدنه (اختیاری)"
                value={vehicleForm.bodyInsuranceExpiry}
                onChange={(val) => setVehicleForm({ ...vehicleForm, bodyInsuranceExpiry: val })}
              />
              <PersianDatePicker
                label="سررسید معاینه فنی (اختیاری)"
                value={vehicleForm.technicalInspectionExpiry}
                onChange={(val) =>
                  setVehicleForm({ ...vehicleForm, technicalInspectionExpiry: val })
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  استفاده‌کننده / راننده اصلی
                </label>
                <select
                  value={vehicleForm.driverMemberName}
                  onChange={(e) =>
                    setVehicleForm({ ...vehicleForm, driverMemberName: e.target.value })
                  }
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl cursor-pointer"
                >
                  <option value="">— انتخاب نشده —</option>
                  {familyMembers.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                      {m.relation ? ` (${m.relation})` : ''}
                    </option>
                  ))}
                  {vehicleForm.driverMemberName &&
                    !familyMembers.some((m) => m.name === vehicleForm.driverMemberName) && (
                      <option value={vehicleForm.driverMemberName}>
                        {vehicleForm.driverMemberName}
                      </option>
                    )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  رنگ / کارت سوخت (اختیاری)
                </label>
                <input
                  type="text"
                  placeholder="مثال: سفید صدفی"
                  value={vehicleForm.color}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, color: e.target.value })}
                  className="hy-input w-full px-3.5 py-2 text-sm rounded-xl"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--hy-border)]">
              <button
                type="button"
                onClick={() => {
                  setIsVehicleModalOpen(false);
                  setEditingVehicle(null);
                }}
                className="px-4 py-2 text-xs font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] rounded-xl cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer"
              >
                {editingVehicle ? 'ذخیره تغییرات' : 'ثبت خودرو'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Add Service / Vehicle Log Modal */}
      {isLogModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => setIsLogModalOpen(false)}
          title="ثبت سرویس، بیمه یا هزینه خودرو"
          description="دسته مربوطه را انتخاب کنید تا سوابق خودرو و در صورت نیاز امور مالی خانه به‌طور خودکار به‌روزرسانی شوند."
          maxWidth="md"
        >
          <form onSubmit={handleSaveLog} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">خودرو</label>
                <select
                  value={logForm.vehicleId}
                  onChange={(e) => setLogForm({ ...logForm, vehicleId: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white"
                  required
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.plateNumber || 'بدون پلاک'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  گروه اصلی خودرو
                </label>
                <select
                  value={logForm.mainGroup}
                  onChange={(e) => {
                    const nextGroup = e.target.value as VehicleLogMainGroup;
                    const firstCat = VEHICLE_LOG_GROUPS[nextGroup].categories[0].id;
                    setLogForm({
                      ...logForm,
                      mainGroup: nextGroup,
                      category: firstCat,
                      title: logForm.title || getVehicleLogCategoryLabel(firstCat),
                    });
                  }}
                  className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white"
                >
                  {(Object.entries(VEHICLE_LOG_GROUPS) as Array<[VehicleLogMainGroup, typeof VEHICLE_LOG_GROUPS.periodic_service]>).map(
                    ([k, g]) => (
                      <option key={k} value={k}>
                        {g.label}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                دسته‌بندی تخصصی
              </label>
              <select
                value={logForm.category}
                onChange={(e) => {
                  const nextCat = e.target.value as VehicleLogCategory;
                  setLogForm({
                    ...logForm,
                    category: nextCat,
                    title: getVehicleLogCategoryLabel(nextCat),
                  });
                }}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg bg-white"
              >
                {VEHICLE_LOG_GROUPS[logForm.mainGroup].categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                شرح دقیق سرویس یا هزینه <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="مثال: تعویض روغن بهران ۵W30 + فیلتر هوا و روغن"
                value={logForm.title}
                onChange={(e) => setLogForm({ ...logForm, title: e.target.value })}
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <PersianDatePicker
                label="تاریخ انجام"
                value={logForm.date}
                onChange={(val) => setLogForm({ ...logForm, date: val })}
              />
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  مبلغ هزینه (تومان)
                </label>
                <CurrencyInput
                  value={logForm.cost}
                  onChange={(val) => setLogForm({ ...logForm, cost: val })}
                  placeholder="مبلغ هزینه"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  کیلومتر فعلی
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="0"
                  value={logForm.mileageKm > 0 ? String(logForm.mileageKm) : ''}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) =>
                    setLogForm({ ...logForm, mileageKm: parseKmInput(e.target.value) })
                  }
                  className="hy-input w-full px-3 py-2 text-sm rounded-xl tabular-nums text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--hy-text)] mb-1">
                  کیلومتر سررسید بعدی
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="0"
                  value={logForm.nextDueMileageKm > 0 ? String(logForm.nextDueMileageKm) : ''}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) =>
                    setLogForm({ ...logForm, nextDueMileageKm: parseKmInput(e.target.value) })
                  }
                  className="hy-input w-full px-3 py-2 text-sm rounded-xl tabular-nums text-left"
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <PersianDatePicker
                  label="موعد تمدید / سرویس بعدی"
                  value={logForm.nextDueDate}
                  onChange={(val) => setLogForm({ ...logForm, nextDueDate: val })}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                نام تعمیرگاه / مرکز خدمات / بیمه (اختیاری)
              </label>
              <input
                type="text"
                placeholder="مثال: نمایندگی ایران‌خودرو یا بیمه ایران"
                value={logForm.serviceCenterName}
                onChange={(e) =>
                  setLogForm({ ...logForm, serviceCenterName: e.target.value })
                }
                className="w-full px-3.5 py-2 text-sm border border-stone-200 rounded-lg"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer select-none bg-stone-50 p-3 rounded-xl border border-stone-200">
              <input
                type="checkbox"
                checked={logForm.recordAsExpense}
                onChange={(e) =>
                  setLogForm({ ...logForm, recordAsExpense: e.target.checked })
                }
                className="rounded border-stone-300"
              />
              <span>مبلغ این سرویس/بیمه به‌صورت خودکار در لیست هزینه‌های امور مالی ثبت شود</span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setIsLogModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-stone-600 bg-stone-100 rounded-lg cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-lg cursor-pointer"
              >
                ثبت در پرونده خودرو
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deletingVehicleId && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setDeletingVehicleId(null)}
          onConfirm={() => {
            onDeleteVehicle(deletingVehicleId);
            if (selectedVehicleId === deletingVehicleId) setSelectedVehicleId('all');
            setDeletingVehicleId(null);
          }}
          title="حذف خودرو"
          message="آیا از حذف این خودرو و تمامی سوابق سرویس آن اطمینان دارید؟"
          confirmLabel="بله، حذف شود"
          danger={true}
        />
      )}

      {deletingLogId && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setDeletingLogId(null)}
          onConfirm={() => {
            onDeleteVehicleLog(deletingLogId);
            setDeletingLogId(null);
          }}
          title="حذف سابقه سرویس خودرو"
          message="آیا از حذف این رکورد مطمئن هستید؟"
          confirmLabel="حذف"
          danger={true}
        />
      )}
    </div>
  );
};
