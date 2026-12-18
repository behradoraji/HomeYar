import { CustomThemeOverrides, PanelTheme, ThemeMode, ThemeRadiusScale } from '../types';

export interface ThemePalettePreview {
  canvas: string;
  surface: string;
  muted: string;
  primary: string;
  primaryContrast: string;
  secondary: string;
  accent: string;
  heroFrom: string;
  heroTo: string;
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
  accentSwatch: string;
  defaultModeHint?: ThemeMode;
  lightPreview: ThemePalettePreview;
  darkPreview: ThemePalettePreview;
}

export const PANEL_THEMES: PanelThemeConfig[] = [
  {
    id: 'midnight_luxury',
    labelFa: 'شب لوکس و طلایی',
    labelEn: 'Midnight Luxury Gold',
    taglineFa: 'سرمه‌ای عمیق · طلایی شامپاینی · لاجوردی · زمرد',
    taglineEn: 'Deep Navy · Champagne Gold · Cobalt · Emerald',
    descriptionFa: 'ترکیب فاخر سرمه‌ای و ذغالی با طلایی شامپاینی، لاجوردی سلطنتی و هایلایت زمردی',
    descriptionEn: 'Signature deep navy and charcoal paired with champagne gold, cobalt slate, and emerald.',
    primarySwatch: '#E2B75B',
    surfaceSwatch: '#090D16',
    secondarySwatch: '#3B5284',
    accentSwatch: '#10B981',
    defaultModeHint: 'dark',
    lightPreview: {
      canvas: '#FAF8F3',
      surface: '#FFFFFF',
      muted: '#F2EFE7',
      primary: '#2E6B56',
      primaryContrast: '#FFFFFF',
      secondary: '#2B9EA4',
      accent: '#C48A2B',
      heroFrom: '#0F2E27',
      heroTo: '#246657',
      text: '#1E2428',
      border: '#E2DFD7',
    },
    darkPreview: {
      canvas: '#0A101F',
      surface: '#121B30',
      muted: '#1B2742',
      primary: '#E2B75B',
      primaryContrast: '#0D1322',
      secondary: '#38B2AC',
      accent: '#34D399',
      heroFrom: '#070C18',
      heroTo: '#162544',
      text: '#F4F7FB',
      border: '#24324E',
    },
  },
  {
    id: 'royal_cobalt',
    labelFa: 'لاجوردی سلطنتی و مس',
    labelEn: 'Royal Cobalt & Copper',
    taglineFa: 'آبی لاجوردی · مس طلایی · فیروزه سلطنتی · نیلی',
    taglineEn: 'Royal Sapphire · Copper Gold · Turquoise · Indigo',
    descriptionFa: 'پالت چندرنگ لوکس با آبی لاجوردی، مس شامپاینی و فیروزه‌ای عمیق برای کنتراست درخشان',
    descriptionEn: 'Imperial sapphire blue woven with burnished copper gold and arctic turquoise highlights.',
    primarySwatch: '#1D4ED8',
    surfaceSwatch: '#0A1020',
    secondarySwatch: '#B46924',
    accentSwatch: '#0F766E',
    defaultModeHint: 'dark',
    lightPreview: {
      canvas: '#F3F6FC',
      surface: '#FFFFFF',
      muted: '#E8EFFA',
      primary: '#1D4ED8',
      primaryContrast: '#FFFFFF',
      secondary: '#B46924',
      accent: '#0F766E',
      heroFrom: '#0E1B47',
      heroTo: '#1D4ED8',
      text: '#101930',
      border: '#D2DFF3',
    },
    darkPreview: {
      canvas: '#0A1020',
      surface: '#111A30',
      muted: '#1E2E52',
      primary: '#60A5FA',
      primaryContrast: '#071126',
      secondary: '#F5B041',
      accent: '#2DD4BF',
      heroFrom: '#060C1C',
      heroTo: '#1B367B',
      text: '#EEF3FC',
      border: '#25365F',
    },
  },
  {
    id: 'forest_sage',
    labelFa: 'زمرد سلطنتی و کهربا',
    labelEn: 'Royal Emerald & Amber',
    taglineFa: 'زمرد عمیق · طلای کهربایی · پترول · یشمی',
    taglineEn: 'Deep Emerald · Amber Gold · Petrol Teal · Jade',
    descriptionFa: 'هارمونی جواهری سبز زمردی و طلای کهربایی در کنار پترول ملایم و پس‌زمینه عمیق',
    descriptionEn: 'Lush forest emerald matched with warm amber gold and refined teal accents.',
    primarySwatch: '#0F5E43',
    surfaceSwatch: '#0A1310',
    secondarySwatch: '#B7791F',
    accentSwatch: '#0F766E',
    defaultModeHint: 'dark',
    lightPreview: {
      canvas: '#F4F8F6',
      surface: '#FFFFFF',
      muted: '#E9F1EC',
      primary: '#0F5E43',
      primaryContrast: '#FFFFFF',
      secondary: '#B7791F',
      accent: '#0F766E',
      heroFrom: '#0A2B1F',
      heroTo: '#166B4D',
      text: '#10211A',
      border: '#D1E2D8',
    },
    darkPreview: {
      canvas: '#0A1310',
      surface: '#111F19',
      muted: '#1D352A',
      primary: '#34D399',
      primaryContrast: '#061A10',
      secondary: '#FBBF24',
      accent: '#5EEAD4',
      heroFrom: '#06100C',
      heroTo: '#144432',
      text: '#EDF7F2',
      border: '#233E32',
    },
  },
  {
    id: 'rose_velvet',
    labelFa: 'مخمل اناری و شامپاین',
    labelEn: 'Rose Velvet & Gold',
    taglineFa: 'اناری مخملی · طلای شامپاینی · اسطوخودوس · مرجانی',
    taglineEn: 'Velvet Crimson · Champagne Gold · Iris · Coral',
    descriptionFa: 'ترکیب مجلل اناری مخملی و رزگلد با طلای شامپاینی و سایه‌های بنفش اشرافی',
    descriptionEn: 'Opulent burgundy rose and iris velvet finished with warm champagne gold.',
    primarySwatch: '#9D2853',
    surfaceSwatch: '#130D11',
    secondarySwatch: '#B37E24',
    accentSwatch: '#6D44B8',
    defaultModeHint: 'dark',
    lightPreview: {
      canvas: '#F9F6F8',
      surface: '#FFFFFF',
      muted: '#F3EAEE',
      primary: '#9D2853',
      primaryContrast: '#FFFFFF',
      secondary: '#B37E24',
      accent: '#6D44B8',
      heroFrom: '#381020',
      heroTo: '#822246',
      text: '#27131C',
      border: '#E5D3DB',
    },
    darkPreview: {
      canvas: '#130D11',
      surface: '#1F131A',
      muted: '#321E2A',
      primary: '#F472B6',
      primaryContrast: '#1F0914',
      secondary: '#F5C463',
      accent: '#B997F2',
      heroFrom: '#14080F',
      heroTo: '#521B32',
      text: '#FAF1F5',
      border: '#3D2533',
    },
  },
  {
    id: 'homey_sage',
    labelFa: 'مریم‌گلی، زیتون و طلا',
    labelEn: 'Homey Sage & Honey',
    taglineFa: 'سبز مریم‌گلی · طلایی عسلی · زیتونی · سفالی',
    taglineEn: 'Sage Green · Honey Gold · Olive · Terracotta',
    descriptionFa: 'نسخه شفاف و متعادل سبز مریم‌گلی روی بوم کتان خنثی و طلای عسلی گرم',
    descriptionEn: 'Botanical sage greens layered on crisp neutral linen with honey gold accents.',
    primarySwatch: '#2D6A4F',
    surfaceSwatch: '#F6F7F5',
    secondarySwatch: '#C48A2B',
    accent: '#B35638',
    accentSwatch: '#B35638',
    lightPreview: {
      canvas: '#FAF8F3',
      surface: '#FFFFFF',
      muted: '#F1EEE6',
      primary: '#2F6F5E',
      primaryContrast: '#FFFFFF',
      secondary: '#2B9EA4',
      accent: '#C48A2B',
      heroFrom: '#163B32',
      heroTo: '#2E7668',
      text: '#1E2428',
      border: '#E2DFD7',
    },
    darkPreview: {
      canvas: '#0B1222',
      surface: '#131D33',
      muted: '#1B2844',
      primary: '#4DB6AC',
      primaryContrast: '#071718',
      secondary: '#52B788',
      accent: '#E9B85B',
      heroFrom: '#081020',
      heroTo: '#1B384A',
      text: '#F3F6FA',
      border: '#253350',
    },
  } as PanelThemeConfig,
  {
    id: 'mediterranean',
    labelFa: 'مدیترانه‌ای و فیروزه',
    labelEn: 'Mediterranean & Teal',
    taglineFa: 'سفالی گرم · فیروزه دریا · طلای توسکانی · مرمری',
    taglineEn: 'Terracotta · Aegean Teal · Tuscan Gold · Alabaster',
    descriptionFa: 'سفال مدیترانه‌ای شفاف در کنار آبی فیروزه‌ای اژه و سطح سفید مرمری',
    descriptionEn: 'Sun-washed terracotta contrasted with Aegean teal and crisp alabaster surfaces.',
    primarySwatch: '#C24B30',
    surfaceSwatch: '#F9F7F5',
    secondarySwatch: '#0E7490',
    accentSwatch: '#C0821B',
    lightPreview: {
      canvas: '#F9F7F5',
      surface: '#FFFFFF',
      muted: '#F2ECE6',
      primary: '#C24B30',
      primaryContrast: '#FFFFFF',
      secondary: '#0E7490',
      accent: '#C0821B',
      heroFrom: '#4A1F15',
      heroTo: '#15596D',
      text: '#221814',
      border: '#E5DDD3',
    },
    darkPreview: {
      canvas: '#121110',
      surface: '#1C1917',
      muted: '#2B2522',
      primary: '#EB7A5C',
      primaryContrast: '#1C0D08',
      secondary: '#38BDF8',
      accent: '#F0BC56',
      heroFrom: '#22120E',
      heroTo: '#134150',
      text: '#F7F2EE',
      border: '#332D28',
    },
  },
  {
    id: 'ocean_breeze',
    labelFa: 'اقیانوس، لاجورد و مرجان',
    labelEn: 'Ocean, Cobalt & Coral',
    taglineFa: 'پترول عمیق · آبی اقیانوس · مرجانی طلایی · فیروزه',
    taglineEn: 'Deep Teal · Cobalt Blue · Coral Gold · Turquoise',
    descriptionFa: 'پترول و فیروزه‌ای عمیق در کنار آبی اقیانوسی و جزئیات گرم مرجانی',
    descriptionEn: 'Deep petrol teal layered with cobalt blue and warm coral-gold highlights.',
    primarySwatch: '#0B7285',
    surfaceSwatch: '#F4F8FA',
    secondarySwatch: '#2563EB',
    accentSwatch: '#C8603A',
    lightPreview: {
      canvas: '#F4F8FA',
      surface: '#FFFFFF',
      muted: '#E9F1F5',
      primary: '#0B7285',
      primaryContrast: '#FFFFFF',
      secondary: '#2563EB',
      accent: '#C8603A',
      heroFrom: '#09323D',
      heroTo: '#1D4ED8',
      text: '#0E1E26',
      border: '#D3E1EA',
    },
    darkPreview: {
      canvas: '#0B1116',
      surface: '#111B22',
      muted: '#1D2D38',
      primary: '#38D1DD',
      primaryContrast: '#06181C',
      secondary: '#60A5FA',
      accent: '#F29A6D',
      heroFrom: '#06151C',
      heroTo: '#163970',
      text: '#EDF6F9',
      border: '#223542',
    },
  },
  {
    id: 'lavender_dream',
    labelFa: 'اسطوخودوس، رزگلد و نیلی',
    labelEn: 'Lavender, Rose & Gold',
    taglineFa: 'بنفش مخملی · رز پاستلی · طلایی نرم · نیلی',
    taglineEn: 'Velvet Violet · Rose Quartz · Soft Gold · Indigo',
    descriptionFa: 'طراحی چندرنگ بنفش اسطوخودوس با رز پاستلی و طلای شامپاینی ظریف',
    descriptionEn: 'Velvet lavender balanced with pastel rose quartz and muted champagne gold.',
    primarySwatch: '#6D44B8',
    surfaceSwatch: '#F7F6FA',
    secondarySwatch: '#C24E7D',
    accentSwatch: '#B38229',
    lightPreview: {
      canvas: '#F7F6FA',
      surface: '#FFFFFF',
      muted: '#EFEBF5',
      primary: '#6D44B8',
      primaryContrast: '#FFFFFF',
      secondary: '#C24E7D',
      accent: '#B38229',
      heroFrom: '#271645',
      heroTo: '#653175',
      text: '#1F1829',
      border: '#DFD7EB',
    },
    darkPreview: {
      canvas: '#100E16',
      surface: '#191523',
      muted: '#29233A',
      primary: '#B191F5',
      primaryContrast: '#140D24',
      secondary: '#F48FB1',
      accent: '#E6BD6A',
      heroFrom: '#150C26',
      heroTo: '#442159',
      text: '#F4EFFB',
      border: '#302944',
    },
  },
  {
    id: 'sunset',
    labelFa: 'غروب یاقوتی و نیلی',
    labelEn: 'Sunset Crimson & Indigo',
    taglineFa: 'مرجانی یاقوتی · طلای زعفرانی · نیلی غروب · کهربا',
    taglineEn: 'Sunset Coral · Saffron Gold · Twilight Indigo · Amber',
    descriptionFa: 'پالت پرشور غروب با مرجانی یاقوتی، طلای زعفرانی و سایه نیلی آسمان شب',
    descriptionEn: 'Sunset coral and saffron gold anchored by deep twilight indigo.',
    primarySwatch: '#C94632',
    surfaceSwatch: '#FAF7F5',
    secondarySwatch: '#D48414',
    accentSwatch: '#4B478F',
    lightPreview: {
      canvas: '#FAF7F5',
      surface: '#FFFFFF',
      muted: '#F3ECE7',
      primary: '#C94632',
      primaryContrast: '#FFFFFF',
      secondary: '#D48414',
      accent: '#4B478F',
      heroFrom: '#421720',
      heroTo: '#8F3C26',
      text: '#241916',
      border: '#E6D9CF',
    },
    darkPreview: {
      canvas: '#131010',
      surface: '#1D1717',
      muted: '#2F2626',
      primary: '#F27A63',
      primaryContrast: '#1C0D0A',
      secondary: '#FBBF24',
      accent: '#8B86DB',
      heroFrom: '#1F0E17',
      heroTo: '#5C2822',
      text: '#FAF2EE',
      border: '#382D2D',
    },
  },
];

export const VALID_PANEL_THEMES: PanelTheme[] = PANEL_THEMES.map((t) => t.id);

export const normalizePanelTheme = (raw?: string | null): PanelTheme => {
  if (!raw) return 'midnight_luxury';
  if (VALID_PANEL_THEMES.includes(raw as PanelTheme)) {
    return raw as PanelTheme;
  }
  const legacyMap: Record<string, PanelTheme> = {
    warm_sand: 'homey_sage',
    teal_haven: 'ocean_breeze',
    olive_linen: 'homey_sage',
    ocean_indigo: 'royal_cobalt',
    sunset_terracotta: 'mediterranean',
    lavender_mist: 'lavender_dream',
    midnight_dark: 'midnight_luxury',
  };
  return legacyMap[raw] || 'midnight_luxury';
};

export const normalizeThemeMode = (raw?: string | null): ThemeMode => {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'dark';
};

export const resolveIsDarkMode = (mode: ThemeMode): boolean => {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return true;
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

export const getContrastTextForHex = (hex: string): string => {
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
