import { CustomThemeOverrides, PanelTheme, ThemeMode, ThemeRadiusScale } from '../types';

export interface ThemePalettePreview {
  canvas: string;
  surface: string;
  muted: string;
  primary: string;
  secondary: string;
  text: string;
  border: string;
}

export interface PanelThemeConfig {
  id: PanelTheme;
  labelFa: string;
  labelEn: string;
  taglineFa: string;
  taglineEn: string;
  descriptionFa: string;
  descriptionEn: string;
  primarySwatch: string;
  surfaceSwatch: string;
  secondarySwatch: string;
  defaultModeHint?: ThemeMode;
  lightPreview: ThemePalettePreview;
  darkPreview: ThemePalettePreview;
}

export const PANEL_THEMES: PanelThemeConfig[] = [
  {
    id: 'homey_sage',
    labelFa: 'مریم‌گلی و کرم گرم',
    labelEn: 'Homey Sage',
    taglineFa: 'سبز طبیعی · کرم گرم · زیتونی · بژ',
    taglineEn: 'Sage Green · Warm Cream · Olive · Beige',
    descriptionFa: 'الهام‌گرفته از فضای سبز و آرامش‌بخش خانه با پس‌زمینه کرم طبیعی و کارت‌های روشن',
    descriptionEn: 'Natural botanical greens paired with warm cream paper and soft beige surfaces.',
    primarySwatch: '#3F624D',
    surfaceSwatch: '#F7F4EC',
    secondarySwatch: '#7E8C69',
    lightPreview: {
      canvas: '#F7F4EC',
      surface: '#FFFFFF',
      muted: '#ECE6D8',
      primary: '#3F624D',
      secondary: '#8A9670',
      text: '#1C241E',
      border: '#DED6C4',
    },
    darkPreview: {
      canvas: '#111613',
      surface: '#19221C',
      muted: '#222D26',
      primary: '#6FB089',
      secondary: '#A3B88C',
      text: '#F0F3EE',
      border: '#2D3B32',
    },
  },
  {
    id: 'mediterranean',
    labelFa: 'مدیترانه‌ای و سفال',
    labelEn: 'Mediterranean',
    taglineFa: 'سفالی گرم · شن ساحلی · نارنجی ملایم · زیتونی',
    taglineEn: 'Terracotta · Warm Sand · Muted Orange · Olive',
    descriptionFa: 'ترکیب آفتابی رنگ سفال و شن گرم مدیترانه‌ای با حس صمیمی و پرانرژی خانه',
    descriptionEn: 'Sun-washed terracotta and warm limestone balanced by earthy olive greens.',
    primarySwatch: '#B84E32',
    surfaceSwatch: '#FAF4EB',
    secondarySwatch: '#5E7448',
    lightPreview: {
      canvas: '#FAF4EB',
      surface: '#FFFFFF',
      muted: '#F1E5D4',
      primary: '#B84E32',
      secondary: '#5E7448',
      text: '#271C16',
      border: '#E4D3BE',
    },
    darkPreview: {
      canvas: '#171210',
      surface: '#231A17',
      muted: '#2E221E',
      primary: '#E07A5F',
      secondary: '#94AF79',
      text: '#F7F0EA',
      border: '#3E2F2A',
    },
  },
  {
    id: 'ocean_breeze',
    labelFa: 'نسیم اقیانوس',
    labelEn: 'Ocean Breeze',
    taglineFa: 'پترول عمیق · فیروزه‌ای · آبی ملایم · خنثی روشن',
    taglineEn: 'Deep Teal · Turquoise · Soft Blue · Crisp Neutral',
    descriptionFa: 'طراوت دریایی با رنگ فیروزه‌ای و پترول عمیق روی بوم روشن و شفاف',
    descriptionEn: 'Coastal clarity blending deep teal and turquoise accents over airy neutrals.',
    primarySwatch: '#0F6D7A',
    surfaceSwatch: '#F2F7F8',
    secondarySwatch: '#2596BE',
    lightPreview: {
      canvas: '#F2F7F8',
      surface: '#FFFFFF',
      muted: '#E3EEF0',
      primary: '#0F6D7A',
      secondary: '#2596BE',
      text: '#0F2428',
      border: '#CBE0E4',
    },
    darkPreview: {
      canvas: '#0B1417',
      surface: '#132126',
      muted: '#1B2E35',
      primary: '#3EC1CB',
      secondary: '#60A5FA',
      text: '#ECF6F8',
      border: '#253D46',
    },
  },
  {
    id: 'lavender_dream',
    labelFa: 'رویای اسطوخودوس',
    labelEn: 'Lavender Dream',
    taglineFa: 'اسطوخودوسی · بنفش لطیف · صورتی پاستلی · عاجی گرم',
    taglineEn: 'Lavender · Soft Purple · Pastel Pink · Warm Ivory',
    descriptionFa: 'پالت شاعرانه و لطیف با بنفش اسطوخودوسی، عاجی گرم و جزئیات پاستلی',
    descriptionEn: 'Calm lavender and pastel rose accents framed by warm ivory surfaces.',
    primarySwatch: '#6E4C9E',
    surfaceSwatch: '#FAF7FC',
    secondarySwatch: '#C86D8E',
    lightPreview: {
      canvas: '#FAF7FC',
      surface: '#FFFFFF',
      muted: '#F1EAF6',
      primary: '#6E4C9E',
      secondary: '#C86D8E',
      text: '#221A2B',
      border: '#E3D7ED',
    },
    darkPreview: {
      canvas: '#14101B',
      surface: '#1F1829',
      muted: '#2B2239',
      primary: '#B497E7',
      secondary: '#E598B5',
      text: '#F5EFFA',
      border: '#3A2E4D',
    },
  },
  {
    id: 'sunset',
    labelFa: 'غروب آفتاب',
    labelEn: 'Sunset',
    taglineFa: 'مرجانی · هلویی · کهربایی · بژ گرم',
    taglineEn: 'Coral · Peach · Amber · Warm Beige',
    descriptionFa: 'حس گرمای دلپذیر غروب با تناژ مرجانی، هلویی و کهربایی ملایم',
    descriptionEn: 'Golden-hour warmth pairing coral and peach with amber and warm beige.',
    primarySwatch: '#C9533B',
    surfaceSwatch: '#FBF5EE',
    secondarySwatch: '#D4821C',
    lightPreview: {
      canvas: '#FBF5EE',
      surface: '#FFFFFF',
      muted: '#F5E7D9',
      primary: '#C9533B',
      secondary: '#D4821C',
      text: '#291A14',
      border: '#E9D4C0',
    },
    darkPreview: {
      canvas: '#191210',
      surface: '#251A17',
      muted: '#32231F',
      primary: '#F28466',
      secondary: '#F5B041',
      text: '#FAF1EC',
      border: '#42302B',
    },
  },
  {
    id: 'midnight_luxury',
    labelFa: 'شب لوکس و طلایی',
    labelEn: 'Midnight Luxury',
    taglineFa: 'سرمه‌ای عمیق · ذغالی · طلایی مات · کنتراست بالا',
    taglineEn: 'Deep Navy · Charcoal · Muted Gold · High Contrast',
    descriptionFa: 'طراحی فاخر سرمه‌ای و ذغالی با طلایی شامپاینی، الهام‌گرفته از تم محبوب شب',
    descriptionEn: 'Refined deep navy and charcoal palette accented with muted champagne gold.',
    primarySwatch: '#D6AE5A',
    surfaceSwatch: '#0D1321',
    secondarySwatch: '#3B5284',
    defaultModeHint: 'dark',
    lightPreview: {
      canvas: '#F4F5F8',
      surface: '#FFFFFF',
      muted: '#E8EBF2',
      primary: '#1D2C4D',
      secondary: '#A67C2E',
      text: '#141A29',
      border: '#D3D9E6',
    },
    darkPreview: {
      canvas: '#0B101B',
      surface: '#121929',
      muted: '#1B2438',
      primary: '#D6AE5A',
      secondary: '#6B85BD',
      text: '#F4F5F7',
      border: '#27324A',
    },
  },
];

export const VALID_PANEL_THEMES: PanelTheme[] = PANEL_THEMES.map((t) => t.id);

export const normalizePanelTheme = (raw?: string | null): PanelTheme => {
  if (!raw) return 'homey_sage';
  if (VALID_PANEL_THEMES.includes(raw as PanelTheme)) {
    return raw as PanelTheme;
  }
  const legacyMap: Record<string, PanelTheme> = {
    warm_sand: 'homey_sage',
    forest_sage: 'homey_sage',
    teal_haven: 'ocean_breeze',
    olive_linen: 'homey_sage',
    royal_cobalt: 'ocean_breeze',
    ocean_indigo: 'ocean_breeze',
    rose_velvet: 'lavender_dream',
    sunset_terracotta: 'mediterranean',
    lavender_mist: 'lavender_dream',
    midnight_dark: 'midnight_luxury',
  };
  return legacyMap[raw] || 'homey_sage';
};

export const normalizeThemeMode = (raw?: string | null): ThemeMode => {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'light';
};

export const resolveIsDarkMode = (mode: ThemeMode): boolean => {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
};

export const getThemeConfig = (theme: PanelTheme): PanelThemeConfig => {
  return PANEL_THEMES.find((t) => t.id === theme) || PANEL_THEMES[0];
};

export interface CategoryColorOption {
  hex: string;
  labelFa: string;
}

export const CATEGORY_COLOR_PALETTE: CategoryColorOption[] = [
  { hex: '#3F624D', labelFa: 'سبز مریم‌گلی' },
  { hex: '#B84E32', labelFa: 'سفالی' },
  { hex: '#0F6D7A', labelFa: 'پترول اقیانوسی' },
  { hex: '#6E4C9E', labelFa: 'اسطوخودوس' },
  { hex: '#D4821C', labelFa: 'کهربایی' },
  { hex: '#059669', labelFa: 'زمردی' },
  { hex: '#2563EB', labelFa: 'لاجوردی' },
  { hex: '#DC2626', labelFa: 'زرشکی' },
  { hex: '#475569', labelFa: 'سربی' },
];

export const DEFAULT_FINANCE_CATEGORY_COLORS: Record<string, string> = {
  utilities: '#C9533B',
  building_charge: '#D4821C',
  maintenance: '#2563EB',
  groceries: '#3F624D',
  household_goods: '#6E4C9E',
  internet_comms: '#0F6D7A',
  taxes_insurance: '#059669',
  petty_cash_deposit: '#059669',
  other: '#475569',
};

export const DEFAULT_SHOPPING_CATEGORY_COLORS: Record<string, string> = {
  supermarket: '#3F624D',
  produce: '#16A34A',
  cleaning_supplies: '#0F6D7A',
  tools_repairs: '#D4821C',
  home_decor: '#6E4C9E',
  other: '#475569',
};

export const DEFAULT_ASSET_CATEGORY_COLORS: Record<string, string> = {
  kitchen: '#D4821C',
  audio_video: '#2563EB',
  hvac: '#0F6D7A',
  furniture: '#6E4C9E',
  cleaning: '#059669',
  office: '#475569',
  facility: '#C9533B',
  general: '#3F624D',
};

export const DEFAULT_TASK_CATEGORY_COLORS: Record<string, string> = {
  'نظافت و تمیزکاری': '#0F6D7A',
  'تعمیرات و تأسیسات': '#C9533B',
  'خرید و سوپرمارکت': '#3F624D',
  'باغبانی و گیاهان': '#16A34A',
  'قبوض و امور اداری': '#2563EB',
  'متفرقه و روزمره': '#6E4C9E',
};

const isValidHexColor = (val?: string): val is string =>
  Boolean(val && /^#[0-9a-fA-F]{6}$/.test(val.trim()));

const hexToRgb = (hex: string): { r: number; g: number; b: number } => {
  const clean = hex.replace('#', '');
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
};

const adjustHexBrightness = (hex: string, amount: number): string => {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0');
  return `#${toHex(r + amount)}${toHex(g + amount)}${toHex(b + amount)}`;
};

const getContrastTextForHex = (hex: string): string => {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#11181C' : '#FFFFFF';
};

const RADIUS_SCALE_TOKENS: Record<
  ThemeRadiusScale,
  { sm: string; md: string; lg: string; xl: string }
> = {
  compact: { sm: '0.375rem', md: '0.625rem', lg: '0.875rem', xl: '1.125rem' },
  balanced: { sm: '0.625rem', md: '1rem', lg: '1.375rem', xl: '1.75rem' },
  rounded: { sm: '0.875rem', md: '1.25rem', lg: '1.75rem', xl: '2.25rem' },
};

export const CUSTOM_PRIMARY_SWATCHES: Array<{ hex: string; labelFa: string; labelEn: string }> = [
  { hex: '#3F624D', labelFa: 'سبز مریم‌گلی', labelEn: 'Sage' },
  { hex: '#B84E32', labelFa: 'سفالی', labelEn: 'Terracotta' },
  { hex: '#0F6D7A', labelFa: 'پترول', labelEn: 'Deep Teal' },
  { hex: '#6E4C9E', labelFa: 'اسطوخودوس', labelEn: 'Lavender' },
  { hex: '#C9533B', labelFa: 'مرجانی', labelEn: 'Coral' },
  { hex: '#D6AE5A', labelFa: 'طلایی لوکس', labelEn: 'Champagne' },
  { hex: '#1D4ED8', labelFa: 'لاجوردی', labelEn: 'Royal Blue' },
  { hex: '#059669', labelFa: 'زمردی', labelEn: 'Emerald' },
];

export const CUSTOM_SECONDARY_SWATCHES: Array<{ hex: string; labelFa: string; labelEn: string }> = [
  { hex: '#7E8C69', labelFa: 'زیتونی', labelEn: 'Olive' },
  { hex: '#2596BE', labelFa: 'فیروزه‌ای', labelEn: 'Turquoise' },
  { hex: '#C86D8E', labelFa: 'رز پاستلی', labelEn: 'Pastel Rose' },
  { hex: '#D4821C', labelFa: 'کهربایی', labelEn: 'Amber' },
  { hex: '#3B5284', labelFa: 'سرمه‌ای', labelEn: 'Slate Navy' },
  { hex: '#10B981', labelFa: 'نعنایی', labelEn: 'Mint' },
];

export const applyPanelTheme = (
  theme: PanelTheme,
  mode: ThemeMode = 'light',
  customOverrides?: CustomThemeOverrides
) => {
  if (typeof document === 'undefined') return;
  const normalizedTheme = normalizePanelTheme(theme);
  const normalizedMode = normalizeThemeMode(mode);
  const isDark = resolveIsDarkMode(normalizedMode);
  const root = document.documentElement;

  root.setAttribute('data-theme', normalizedTheme);
  root.setAttribute('data-theme-mode', normalizedMode);
  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const style = root.style;
  if (isValidHexColor(customOverrides?.primaryColor)) {
    const primary = customOverrides!.primaryColor.trim();
    const { r, g, b } = hexToRgb(primary);
    style.setProperty('--hy-primary', primary);
    style.setProperty(
      '--hy-primary-hover',
      adjustHexBrightness(primary, isDark ? 18 : -18)
    );
    style.setProperty('--hy-primary-soft', `rgba(${r}, ${g}, ${b}, ${isDark ? 0.18 : 0.12})`);
    style.setProperty('--hy-primary-soft-border', `rgba(${r}, ${g}, ${b}, ${isDark ? 0.38 : 0.28})`);
    style.setProperty('--hy-primary-contrast', getContrastTextForHex(primary));
  } else {
    style.removeProperty('--hy-primary');
    style.removeProperty('--hy-primary-hover');
    style.removeProperty('--hy-primary-soft');
    style.removeProperty('--hy-primary-soft-border');
    style.removeProperty('--hy-primary-contrast');
  }

  if (isValidHexColor(customOverrides?.secondaryColor)) {
    const secondary = customOverrides!.secondaryColor.trim();
    const { r, g, b } = hexToRgb(secondary);
    style.setProperty('--hy-secondary', secondary);
    style.setProperty('--hy-secondary-soft', `rgba(${r}, ${g}, ${b}, ${isDark ? 0.18 : 0.13})`);
  } else {
    style.removeProperty('--hy-secondary');
    style.removeProperty('--hy-secondary-soft');
  }

  if (isValidHexColor(customOverrides?.canvasColor)) {
    const canvas = customOverrides!.canvasColor.trim();
    style.setProperty('--hy-bg', canvas);
    style.setProperty('--hy-sidebar-bg', canvas);
  } else {
    style.removeProperty('--hy-bg');
    style.removeProperty('--hy-sidebar-bg');
  }

  if (customOverrides?.radiusScale && RADIUS_SCALE_TOKENS[customOverrides.radiusScale]) {
    const tokens = RADIUS_SCALE_TOKENS[customOverrides.radiusScale];
    style.setProperty('--hy-radius-sm', tokens.sm);
    style.setProperty('--hy-radius-md', tokens.md);
    style.setProperty('--hy-radius-lg', tokens.lg);
    style.setProperty('--hy-radius-xl', tokens.xl);
  } else {
    style.removeProperty('--hy-radius-sm');
    style.removeProperty('--hy-radius-md');
    style.removeProperty('--hy-radius-lg');
    style.removeProperty('--hy-radius-xl');
  }

  // Sync browser meta theme-color for sleek mobile/PWA top bar integration
  const config = getThemeConfig(normalizedTheme);
  const preview = isDark ? config.darkPreview : config.lightPreview;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute(
      'content',
      isValidHexColor(customOverrides?.canvasColor)
        ? customOverrides!.canvasColor.trim()
        : preview.canvas
    );
  }
};
