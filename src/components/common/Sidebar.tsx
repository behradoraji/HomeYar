import React from 'react';
import {
  LayoutDashboard,
  Tv2,
  Wrench,
  Receipt,
  FileText,
  Users,
  CheckSquare,
  Zap,
  Bell,
  Sparkles,
  Settings,
  X,
  ShieldCheck,
  CalendarClock,
  TrendingUp,
  Car,
  ShoppingCart,
} from 'lucide-react';
import { NavigationModule, AppLanguage } from '../../types';
import { toPersianDigits } from '../../utils/formatters';
import { SIDEBAR_SHORT_TITLES_BY_LANG, UI_TEXT } from '../../utils/i18n';
import { motion } from 'motion/react';
import homeyarLogo from '../../assets/images/homeyar_logo.png';

interface SidebarProps {
  activeModule: NavigationModule;
  onNavigate: (module: NavigationModule) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  remindersCount: number;
  openTasksCount: number;
  pendingShoppingCount?: number;
  pendingRepairsCount: number;
  onResetData?: () => void;
  language?: AppLanguage;
}

interface NavItem {
  id: NavigationModule;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  matchAlso?: NavigationModule[];
}

interface NavGroup {
  titleFa: string;
  titleEn: string;
  items: NavItem[];
}

const BRAND_LOGO_URL = homeyarLogo;

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onNavigate,
  isOpenMobile,
  onCloseMobile,
  remindersCount,
  openTasksCount,
  pendingShoppingCount = 0,
  pendingRepairsCount,
  language = 'fa',
}) => {
  const labels = SIDEBAR_SHORT_TITLES_BY_LANG[language];
  const t = UI_TEXT[language];
  const isLtr = language === 'en';

  const navGroups: NavGroup[] = [
    {
      titleFa: 'خانه و برنامه روزانه',
      titleEn: 'Daily Living',
      items: [
        { id: 'dashboard', label: labels.dashboard, icon: LayoutDashboard },
        {
          id: 'tasks',
          label: labels.tasks,
          icon: CheckSquare,
          badge: openTasksCount > 0 ? openTasksCount : undefined,
        },
        {
          id: 'shopping',
          label: labels.shopping,
          icon: ShoppingCart,
          badge: pendingShoppingCount > 0 ? pendingShoppingCount : undefined,
        },
        {
          id: 'reminders',
          label: labels.reminders,
          icon: Bell,
          badge: remindersCount > 0 ? remindersCount : undefined,
        },
      ],
    },
    {
      titleFa: 'مالی و خدمات',
      titleEn: 'Finance & Utilities',
      items: [
        { id: 'finance', label: labels.finance, icon: Receipt },
        { id: 'installments', label: labels.installments, icon: CalendarClock },
        { id: 'forecast', label: labels.forecast, icon: TrendingUp },
        { id: 'services', label: labels.services, icon: Zap },
      ],
    },
    {
      titleFa: 'اموال، خودرو و نگهداری',
      titleEn: 'Assets, Vehicles & Upkeep',
      items: [
        { id: 'assets', label: labels.assets, icon: Tv2 },
        { id: 'vehicles', label: labels.vehicles, icon: Car },
        {
          id: 'maintenance',
          label: labels.maintenance,
          icon: Wrench,
          badge: pendingRepairsCount > 0 ? pendingRepairsCount : undefined,
        },
        { id: 'documents', label: labels.documents, icon: FileText },
      ],
    },
    {
      titleFa: 'اعضای خانواده و دسترسی‌ها',
      titleEn: 'Family & Access',
      items: [
        { id: 'family', label: labels.family, icon: Users },
      ],
    },
    {
      titleFa: 'هوشمندسازی و تنظیمات',
      titleEn: 'Assistant & Settings',
      items: [
        { id: 'assistant', label: labels.assistant, icon: Sparkles },
        { id: 'settings', label: labels.settings, icon: Settings },
      ],
    },
  ];

  const handleItemClick = (id: NavigationModule) => {
    onNavigate(id);
    onCloseMobile();
  };

  return (
    <>
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`hy-sidebar fixed inset-y-0 ${isLtr ? 'left-0 border-r' : 'right-0 border-l'} z-50 w-68 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpenMobile
            ? 'translate-x-0'
            : isLtr
              ? '-translate-x-full'
              : 'translate-x-full'
        }`}
      >
        {/* Top: Brand Logo & Title */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--hy-border)' }}
        >
          <button
            type="button"
            onClick={() => handleItemClick('dashboard')}
            className="flex items-center gap-3 min-w-0 text-start cursor-pointer group"
          >
            <img
              src={BRAND_LOGO_URL}
              alt={t.appName}
              className="w-10 h-10 rounded-xl object-cover shadow-xs shrink-0 ring-1 ring-black/5 transition-transform duration-200 group-hover:scale-105"
            />
            <div className="min-w-0">
              <div className="font-extrabold tracking-tight text-base flex items-center gap-1.5" style={{ color: 'var(--hy-text)' }}>
                <span className="truncate">{t.appName}</span>
                <span
                  className="text-[11px] font-bold px-1.5 py-0.5 rounded-md"
                  style={{ backgroundColor: 'var(--hy-primary-soft)', color: 'var(--hy-primary)' }}
                >
                  HomeYar
                </span>
              </div>
              <div className="text-[11px] font-medium truncate mt-0.5" style={{ color: 'var(--hy-text-muted)' }}>
                {t.appTagline}
              </div>
            </div>
          </button>

          <button
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg cursor-pointer transition-colors"
            style={{ color: 'var(--hy-text-muted)' }}
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Middle: Grouped Navigation items */}
        <nav className="p-3.5 space-y-3.5 overflow-y-auto grow">
          {navGroups.map((group, idx) => (
            <div
              key={group.titleEn}
              className={`space-y-1 ${idx > 0 ? 'pt-3 border-t' : ''}`}
              style={idx > 0 ? { borderColor: 'var(--hy-border)' } : undefined}
            >
              <div className="px-2.5 pb-1.5 flex items-center gap-2">
                <span
                  className="w-1.5 h-3.5 rounded-full shrink-0"
                  style={{
                    backgroundColor:
                      idx % 3 === 0
                        ? 'var(--hy-primary)'
                        : idx % 3 === 1
                          ? 'var(--hy-secondary)'
                          : 'var(--hy-accent, var(--hy-secondary))',
                  }}
                  aria-hidden="true"
                />
                <span
                  className="text-[11px] font-extrabold tracking-tight shrink-0"
                  style={{ color: 'var(--hy-text)' }}
                >
                  {isLtr ? group.titleEn : group.titleFa}
                </span>
                <span
                  className="h-px flex-1 opacity-60"
                  style={{ backgroundColor: 'var(--hy-border-strong)' }}
                  aria-hidden="true"
                />
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  activeModule === item.id || Boolean(item.matchAlso?.includes(activeModule));
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item.id)}
                    className="relative w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                    style={{
                      color: isActive ? 'var(--hy-primary-contrast)' : 'var(--hy-text-muted)',
                    }}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sidebarActivePill"
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0 rounded-xl shadow-xs"
                        style={{ backgroundColor: 'var(--hy-primary)' }}
                      />
                    )}
                    <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className={`truncate ${isActive ? 'font-bold' : 'font-medium'}`}>
                        {item.label}
                      </span>
                    </div>
                    {item.badge !== undefined && (
                      <span
                        className="relative z-10 px-1.5 py-0.5 text-[10px] font-bold rounded-full tabular-nums shrink-0"
                        style={
                          isActive
                            ? {
                                backgroundColor: 'rgba(255,255,255,0.22)',
                                color: 'var(--hy-primary-contrast)',
                              }
                            : idx % 2 === 1
                              ? {
                                  backgroundColor: 'var(--hy-secondary-soft)',
                                  color: 'var(--hy-secondary)',
                                }
                              : {
                                  backgroundColor: 'var(--hy-primary-soft)',
                                  color: 'var(--hy-primary)',
                                }
                        }
                      >
                        {toPersianDigits(item.badge, language)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom: Clean Footer Metadata */}
        <div
          className="px-4 py-3.5 border-t space-y-2"
          style={{
            borderColor: 'var(--hy-border)',
            backgroundColor: 'var(--hy-surface-muted)',
          }}
        >
          <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--hy-text-muted)' }}>
            <span className="flex items-center gap-1.5 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
              <span>{t.localModeBadge}</span>
            </span>
            <span className="text-[10px] font-mono tabular-nums" style={{ color: 'var(--hy-text-subtle)' }}>
              {t.versionBadge}
            </span>
          </div>
        </div>
      </aside>
    </>
  );
};
