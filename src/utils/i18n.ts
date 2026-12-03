import { AppLanguage, NavigationModule } from '../types';

export const applyDocumentLanguage = (language: AppLanguage) => {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language === 'en' ? 'en' : 'fa';
  document.documentElement.dir = language === 'en' ? 'ltr' : 'rtl';
};

export const MODULE_TITLES_BY_LANG: Record<AppLanguage, Record<NavigationModule, string>> = {
  fa: {
    dashboard: 'داشبورد خانه',
    assets: 'لوازم و دارایی‌ها',
    maintenance: 'تعمیرات و نگهداری',
    finance: 'امور مالی و مخارج',
    installments: 'اقساط و تعهدات ماهانه',
    forecast: 'پیش‌بینی هزینه‌های ماه آینده',
    vehicles: 'خودرو و سرویس‌های نقلیه',
    documents: 'اسناد و گارانتی‌ها',
    family: 'اعضای خانواده و دسترسی‌ها',
    tasks: 'وظایف و کارهای خانه',
    shopping: 'خرید و موجودی انبارک',
    services: 'قبوض و خدمات منزل',
    reminders: 'یادآورها و هشدارها',
    assistant: 'دستیار هوشمند خانه‌یار',
    settings: 'تنظیمات و تم‌های پنل',
  },
  en: {
    dashboard: 'Home Dashboard',
    assets: 'Assets & Appliances',
    maintenance: 'Maintenance & Repairs',
    finance: 'Finance & Expenses',
    installments: 'Installments & Loans',
    forecast: 'Next-Month Expense Forecast',
    vehicles: 'Vehicles & Service Categories',
    documents: 'Documents & Warranties',
    family: 'Family Members',
    tasks: 'Home Tasks & Chores',
    shopping: 'Shopping & Pantry',
    services: 'Utilities & Bills',
    reminders: 'Reminders & Alerts',
    assistant: 'Smart Home Assistant',
    settings: 'Settings & Themes',
  },
};

export const SIDEBAR_SHORT_TITLES_BY_LANG: Record<AppLanguage, Record<NavigationModule, string>> = {
  fa: {
    dashboard: 'داشبورد خانه',
    assets: 'لوازم و دارایی‌ها',
    maintenance: 'تعمیرات و نگهداری',
    finance: 'امور مالی و مخارج',
    installments: 'اقساط و تعهدات',
    forecast: 'پیش‌بینی هزینه‌ها',
    vehicles: 'مدیریت خودرو',
    documents: 'اسناد و گارانتی‌ها',
    family: 'اعضای خانواده',
    tasks: 'وظایف خانه',
    shopping: 'لیست خرید و انبارک',
    services: 'قبوض و خدمات',
    reminders: 'یادآورها و هشدارها',
    assistant: 'دستیار هوشمند خانه‌یار',
    settings: 'تنظیمات و تم‌ها',
  },
  en: {
    dashboard: 'Dashboard',
    assets: 'Assets & Appliances',
    maintenance: 'Maintenance',
    finance: 'Finance & Budget',
    installments: 'Installments',
    forecast: 'Expense Forecast',
    vehicles: 'Vehicles',
    documents: 'Documents',
    family: 'Family Members',
    tasks: 'Home Tasks',
    shopping: 'Shopping & Pantry',
    services: 'Bills & Services',
    reminders: 'Reminders',
    assistant: 'Smart Assistant',
    settings: 'Settings & Themes',
  },
};

export const UI_TEXT: Record<
  AppLanguage,
  {
    appName: string;
    appTagline: string;
    navSectionTitle: string;
    recordingInProperty: string;
    selectHome: string;
    yourHomes: string;
    createNewHome: string;
    notificationsTitle: string;
    clearNotifications: string;
    viewAllReminders: string;
    familyTasksLink: string;
    noNotifications: string;
    smartAssistantBtn: string;
    offlineMode: string;
    syncBtn: string;
    offlineBanner: string;
    languageLabel: string;
    inviteMembersBtn: string;
    logoutBtn: string;
    resetDemoBtn: string;
    localModeBadge: string;
    versionBadge: string;
    roleOwner: string;
    roleAdmin: string;
    roleMember: string;
    roleGuest: string;
    activeAccount: string;
    themeLabel: string;
    settingsBtn: string;
  }
> = {
  fa: {
    appName: 'خانه‌یار',
    appTagline: 'آرامش و نظم هوشمند خانه',
    navSectionTitle: 'بخش‌های مدیریت خانه',
    recordingInProperty: 'در حال ثبت در ملک:',
    selectHome: 'انتخاب ملک',
    yourHomes: 'خانه‌ها و اقامتگاه‌های شما',
    createNewHome: '+ ثبت خانه جدید',
    notificationsTitle: 'اعلان‌ها و رویدادهای خانه',
    clearNotifications: 'پاکسازی',
    viewAllReminders: 'مشاهده همه یادآورها',
    familyTasksLink: 'بخش وظایف خانه',
    noNotifications: 'هیچ اعلان یا رویداد جدیدی وجود ندارد.',
    smartAssistantBtn: 'دستیار هوشمند',
    offlineMode: 'حالت آفلاین',
    syncBtn: 'همگام‌سازی',
    offlineBanner: 'حالت آفلاین · نمایش از حافظه محلی',
    languageLabel: 'زبان برنامه',
    inviteMembersBtn: 'لینک و کد دعوت اعضا',
    logoutBtn: 'خروج از حساب کاربری',
    resetDemoBtn: 'پاک‌سازی داده‌ها',
    localModeBadge: 'همگام‌سازی خودکار',
    versionBadge: 'نسخه ۲.۰',
    roleOwner: 'مالک',
    roleAdmin: 'مدیر خانواده',
    roleMember: 'عضو',
    roleGuest: 'مهمان',
    activeAccount: 'حساب فعال',
    themeLabel: 'تم و رنگ‌بندی پنل',
    settingsBtn: 'تنظیمات و تم‌ها',
  },
  en: {
    appName: 'HomeYar',
    appTagline: 'Calm, Organized Living',
    navSectionTitle: 'Home Workspace',
    recordingInProperty: 'Active property:',
    selectHome: 'Select Property',
    yourHomes: 'Your Properties & Homes',
    createNewHome: '+ Add New Property',
    notificationsTitle: 'Home Notifications & Events',
    clearNotifications: 'Clear all',
    viewAllReminders: 'View all reminders',
    familyTasksLink: 'Home Tasks',
    noNotifications: 'No new notifications or events.',
    smartAssistantBtn: 'AI Assistant',
    offlineMode: 'Offline',
    syncBtn: 'Sync',
    offlineBanner: 'Offline mode · Local cache active',
    languageLabel: 'Language',
    inviteMembersBtn: 'Invite link & code',
    logoutBtn: 'Sign out',
    resetDemoBtn: 'Reset all data',
    localModeBadge: 'Auto-synced',
    versionBadge: 'v2.0',
    roleOwner: 'Owner',
    roleAdmin: 'Admin',
    roleMember: 'Member',
    roleGuest: 'Guest',
    activeAccount: 'Active Account',
    themeLabel: 'Panel Theme',
    settingsBtn: 'Settings & Themes',
  },
};
