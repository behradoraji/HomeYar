import React, { useState, useEffect } from 'react';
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
  ChevronLeft,
  ChevronRight,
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

const SIDEBAR_COLLAPSE_KEY = 'homeyar_sidebar_collapsed';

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
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(isCollapsed));
    } catch {
      // Ignore storage error
    }
  }, [isCollapsed]);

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
      titleFa: 'اعضای خانواده و دستیار',
      titleEn: 'Family & Assistant',
      items: [
        { id: 'family', label: labels.family, icon: Users },
        { id: 'assistant', label: labels.assistant, icon: Sparkles },
        { id: 'settings', label: labels.settings, icon: Settings },
      ],
    },
  ];

  const handleItemClick = (id: NavigationModule) => {
    onNavigate(id);
    onCloseMobile();
  };

  const CollapseChevron = isLtr
    ? isCollapsed
      ? ChevronRight
      : ChevronLeft
    : isCollapsed
      ? ChevronLeft
      : ChevronRight;

  return (
    <>
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`hy-sidebar fixed inset-y-0 ${
          isLtr ? 'left-0 border-r' : 'right-0 border-l'
        } z-50 ${isCollapsed ? 'w-64 lg:w-[76px]' : 'w-64'} flex flex-col justify-between transition-[width,transform] duration-200 lg:static lg:translate-x-0 shrink-0 ${
          isOpenMobile
            ? 'translate-x-0'
            : isLtr
              ? '-translate-x-full'
              : 'translate-x-full'
        }`}
      >
        {/* Top: Brand Logo & Collapse Toggle */}
        <div
          className={`px-3.5 py-3.5 border-b flex items-center ${
            isCollapsed ? 'lg:justify-center' : 'justify-between'
          } gap-2`}
          style={{ borderColor: 'var(--hy-border)' }}
        >
          <button
            type="button"
            onClick={() => handleItemClick('dashboard')}
            title={t.appName}
            className="flex items-center gap-2.5 min-w-0 text-start cursor-pointer group"
          >
            <img
              src={homeyarLogo}
              alt={t.appName}
              className="w-9 h-9 rounded-xl object-cover shrink-0 border transition-transform duration-200 group-hover:scale-105"
              style={{ borderColor: 'var(--hy-border)' }}
            />
            <div className={`min-w-0 ${isCollapsed ? 'lg:hidden' : ''}`}>
              <div
                className="font-extrabold tracking-tight text-sm truncate"
                style={{ color: 'var(--hy-text)' }}
              >
                {t.appName}
              </div>
              <div
                className="text-[11px] font-medium truncate mt-0.5"
                style={{ color: 'var(--hy-text-subtle)' }}
              >
                {t.appTagline}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIsCollapsed((c) => !c)}
            title={isLtr ? (isCollapsed ? 'Expand sidebar' : 'Collapse sidebar') : isCollapsed ? 'باز کردن منو' : 'جمع کردن منو'}
            aria-label={isLtr ? 'Toggle sidebar width' : 'تغییر عرض منو'}
            className="hidden lg:inline-flex hy-icon-btn p-1.5 rounded-lg border border-transparent cursor-pointer shrink-0"
            style={{ color: 'var(--hy-text-muted)' }}
          >
            <CollapseChevron className="w-4 h-4" />
          </button>

          <button
            onClick={onCloseMobile}
            className="lg:hidden hy-icon-btn p-1.5 rounded-lg cursor-pointer"
            style={{ color: 'var(--hy-text-muted)' }}
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Middle: Clean Editorial Navigation */}
        <nav className="p-2.5 space-y-3.5 overflow-y-auto grow">
          {navGroups.map((group, idx) => (
            <div
              key={group.titleEn}
              className={`space-y-0.5 ${idx > 0 ? 'pt-3 border-t' : ''}`}
              style={idx > 0 ? { borderColor: 'var(--hy-border)' } : undefined}
            >
              <div
                className={`px-3 pb-1 text-[11px] font-semibold tracking-tight ${
                  isCollapsed ? 'lg:hidden' : ''
                }`}
                style={{ color: 'var(--hy-text-subtle)' }}
              >
                {isLtr ? group.titleEn : group.titleFa}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  activeModule === item.id || Boolean(item.matchAlso?.includes(activeModule));
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => handleItemClick(item.id)}
                    className={`group relative w-full flex items-center ${
                      isCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between px-3'
                    } py-2.5 lg:py-2 rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap ${
                      isActive ? '' : 'hy-nav-btn'
                    }`}
                    style={{
                      color: isActive ? 'var(--hy-primary-contrast)' : 'var(--hy-text-muted)',
                    }}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sidebarActivePill"
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0 rounded-xl"
                        style={{
                          backgroundColor: 'var(--hy-primary)',
                          boxShadow: '0 8px 18px -10px var(--hy-primary)',
                        }}
                      />
                    )}
                    <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0 transition-transform duration-150 group-hover:scale-105" />
                      <span
                        className={`truncate ${isActive ? 'font-bold' : 'font-medium'} ${
                          isCollapsed ? 'lg:hidden' : ''
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                    {item.badge !== undefined && (
                      <span
                        className={`relative z-10 px-1.5 py-0.5 text-[10px] font-bold rounded-md tabular-nums shrink-0 ${
                          isCollapsed
                            ? 'lg:absolute lg:top-1 lg:right-1 lg:px-1 lg:py-0 lg:text-[9px] lg:leading-tight'
                            : ''
                        }`}
                        style={
                          isActive
                            ? {
                                backgroundColor: 'rgba(255,255,255,0.22)',
                                color: 'var(--hy-primary-contrast)',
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
          className={`px-3.5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-3 border-t flex items-center ${
            isCollapsed ? 'lg:justify-center' : 'justify-between'
          } text-[11px]`}
          style={{
            borderColor: 'var(--hy-border)',
            backgroundColor: 'var(--hy-surface)',
            color: 'var(--hy-text-muted)',
          }}
        >
          <span className="flex items-center gap-1.5 font-medium truncate" title={t.localModeBadge}>
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hy-primary)' }} />
            <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>{t.localModeBadge}</span>
          </span>
          <span
            className={`text-[10px] font-mono tabular-nums shrink-0 ${isCollapsed ? 'lg:hidden' : ''}`}
            style={{ color: 'var(--hy-text-subtle)' }}
          >
            {t.versionBadge}
          </span>
        </div>
      </aside>
    </>
  );
};
