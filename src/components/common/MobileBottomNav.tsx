import React from 'react';
import {
  LayoutDashboard,
  CheckSquare,
  ShoppingCart,
  Receipt,
  LayoutGrid,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { NavigationModule, AppLanguage } from '../../types';
import { toPersianDigits } from '../../utils/formatters';

interface MobileBottomNavProps {
  activeModule: NavigationModule;
  onNavigate: (module: NavigationModule) => void;
  onOpenMenu: () => void;
  openTasksCount: number;
  pendingShoppingCount: number;
  language?: AppLanguage;
}

const PRIMARY_MODULES: NavigationModule[] = [
  'dashboard',
  'tasks',
  'shopping',
  'finance',
];

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeModule,
  onNavigate,
  onOpenMenu,
  openTasksCount,
  pendingShoppingCount,
  language = 'fa',
}) => {
  const isEn = language === 'en';
  const prefersReducedMotion = useReducedMotion();
  const isMoreActive = !PRIMARY_MODULES.includes(activeModule);

  const navItems: Array<{
    id: NavigationModule;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: 'dashboard',
      label: isEn ? 'Home' : 'خانه',
      icon: LayoutDashboard,
    },
    {
      id: 'tasks',
      label: isEn ? 'Tasks' : 'وظایف',
      icon: CheckSquare,
      badge: openTasksCount > 0 ? openTasksCount : undefined,
    },
    {
      id: 'shopping',
      label: isEn ? 'Shop' : 'خرید',
      icon: ShoppingCart,
      badge: pendingShoppingCount > 0 ? pendingShoppingCount : undefined,
    },
    {
      id: 'finance',
      label: isEn ? 'Finance' : 'مالی',
      icon: Receipt,
    },
  ];

  return (
    <nav
      aria-label={isEn ? 'Primary mobile navigation' : 'ناوبری سریع موبایل و تبلت'}
      className="hy-header lg:hidden fixed bottom-0 inset-x-0 z-30 border-t backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 items-stretch h-[58px] max-w-xl mx-auto px-1.5 py-1 gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                onClick={() => onNavigate(item.id)}
                className="relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer transition-colors hover:bg-[var(--hy-primary-soft)]/60"
                style={{
                  color: isActive ? 'var(--hy-primary)' : 'var(--hy-text-muted)',
                  backgroundColor: isActive ? 'var(--hy-primary-soft)' : undefined,
                }}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobileBottomNavIndicator"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 420, damping: 32 }
                    }
                    className="absolute top-0.5 w-7 h-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--hy-primary)' }}
                  />
                )}
              <div className="relative">
                <Icon className="w-[18px] h-[18px]" />
                {item.badge !== undefined && (
                  <span
                    className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center tabular-nums"
                    style={{
                      backgroundColor: 'var(--hy-primary)',
                      color: 'var(--hy-primary-contrast)',
                    }}
                  >
                    {toPersianDigits(item.badge > 99 ? '99+' : item.badge, language)}
                  </span>
                )}
              </div>
              <span
                className={`text-[10px] leading-none whitespace-nowrap ${
                  isActive ? 'font-bold' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </motion.button>
          );
        })}

        <motion.button
          type="button"
          whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
          onClick={onOpenMenu}
          className="relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer transition-colors hover:bg-[var(--hy-primary-soft)]/60"
          style={{
            color: isMoreActive ? 'var(--hy-primary)' : 'var(--hy-text-muted)',
            backgroundColor: isMoreActive ? 'var(--hy-primary-soft)' : undefined,
          }}
        >
          {isMoreActive && (
            <motion.span
              layoutId="mobileBottomNavIndicator"
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 420, damping: 32 }
              }
              className="absolute top-0.5 w-7 h-0.5 rounded-full"
              style={{ backgroundColor: 'var(--hy-primary)' }}
            />
          )}
          <LayoutGrid className="w-[18px] h-[18px]" />
          <span
            className={`text-[10px] leading-none whitespace-nowrap ${
              isMoreActive ? 'font-bold' : 'font-medium'
            }`}
          >
            {isEn ? 'Menu' : 'بخش‌ها'}
          </span>
        </motion.button>
      </div>
    </nav>
  );
};
