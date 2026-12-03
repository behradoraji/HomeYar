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
    primarySwatch: '#D6AE5A',
    surfaceSwatch: '#0D1321',
    secondarySwatch: '#3B5284',
    accentSwatch: '#10B981',
    defaultModeHint: 'dark',
    lightPreview: {
      canvas: '#F4F5F8',
      surface: '#FFFFFF',
      muted: '#E8EBF2',
      primary: '#1D2C4D',
      primaryContrast: '#FFFFFF',
      secondary: '#A67C2E',
      accent: '#0F766E',
      heroFrom: '#0B1222',
      heroTo: '#243763',
      text: '#141A29',
      border: '#D3D9E6',
    },
    darkPreview: {
      canvas: '#0B101B',
      surface: '#121929',
      muted: '#1B2438',
      primary: '#D6AE5A',
      primaryContrast: '#101520',
      secondary: '#7C96CC',
      accent: '#34D399',
      heroFrom: '#070B14',
      heroTo: '#1C2C4F',
      text: '#F4F5F7',
      border: '#27324A',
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
    surfaceSwatch: '#0C1631',
    secondarySwatch: '#C2782D',
    accentSwatch: '#0D9488',
    defaultModeHint: 'dark',
    lightPreview: {
      canvas: '#F2F5FB',
      surface: '#FFFFFF',
      muted: '#E6ECF8',
      primary: '#1E40AF',
      primaryContrast: '#FFFFFF',
      secondary: '#B46924',
      accent: '#0F766E',
      heroFrom: '#0F1C47',
      heroTo: '#23459E',
      text: '#111A30',
      border: '#D0DAEE',
    },
    darkPreview: {
      canvas: '#091024',
      surface: '#101A36',
      muted: '#18254A',
      primary: '#60A5FA',
      primaryContrast: '#071126',
      secondary: '#E5A852',
      accent: '#2DD4BF',
      heroFrom: '#060C1C',
      heroTo: '#1B3375',
      text: '#EEF3FC',
      border: '#24345E',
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
    primarySwatch: '#14533C',
    surfaceSwatch: '#0C1D16',
    secondarySwatch: '#C68B2C',
    accentSwatch: '#0F766E',
    defaultModeHint: 'dark',
    lightPreview: {
      canvas: '#F2F7F4',
      surface: '#FFFFFF',
      muted: '#E4EFE9',
      primary: '#14533C',
      primaryContrast: '#FFFFFF',
      secondary: '#B7791F',
      accent: '#0F766E',
      heroFrom: '#0B2B1F',
      heroTo: '#1E6147',
      text: '#11221B',
      border: '#CCE0D5',
    },
    darkPreview: {
      canvas: '#0A1510',
      surface: '#112119',
      muted: '#182E23',
      primary: '#4ADE9A',
      primaryContrast: '#061A10',
      secondary: '#E8B349',
      accent: '#5EEAD4',
      heroFrom: '#06100C',
      heroTo: '#174230',
      text: '#EDF7F2',
      border: '#233D30',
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
    primarySwatch: '#8C2D4E',
    surfaceSwatch: '#1B0E17',
    secondarySwatch: '#C59234',
    accentSwatch: '#7C52B5',
    defaultModeHint: 'dark',
    lightPreview: {
      canvas: '#FAF3F6',
      surface: '#FFFFFF',
      muted: '#F2E5EB',
      primary: '#8C2D4E',
      primaryContrast: '#FFFFFF',
      secondary: '#B37E24',
      accent: '#6E4C9E',
      heroFrom: '#3B1121',
      heroTo: '#782644',
      text: '#29131C',
      border: '#E5CED8',
    },
    darkPreview: {
      canvas: '#160B12',
      surface: '#21111B',
      muted: '#2D1725',
      primary: '#F082A7',
      primaryContrast: '#210912',
      secondary: '#E5BA63',
      accent: '#B997F2',
      heroFrom: '#12070E',
      heroTo: '#4F1B30',
      text: '#FAF0F4',
      border: '#3F2133',
    },
  },
  {
    id: 'homey_sage',
    labelFa: 'مریم‌گلی، زیتون و طلا',
    labelEn: 'Homey Sage & Honey',
    taglineFa: 'سبز مریم‌گلی · طلایی عسلی · زیتونی · سفالی',
    taglineEn: 'Sage Green · Honey Gold · Olive · Terracotta',
    descriptionFa: 'نسخه چندرنگ گرم و خانگی با سبز مریم‌گلی، طلایی عسلی و زیتونی متعادل',
    descriptionEn: 'Botanical sage greens layered with honey gold, warm cream, and olive accents.',
    primarySwatch: '#355E49',
    surfaceSwatch: '#F7F4EC',
    secondarySwatch: '#B3822D',
    accentSwatch: '#A65638',
    lightPreview: {
      canvas: '#F7F4EC',
      surface: '#FFFFFF',
      muted: '#ECE6D8',
      primary: '#355E49',
      primaryContrast: '#FFFFFF',
      secondary: '#B3822D',
      accent: '#9E5338',
      heroFrom: '#1C3628',
      heroTo: '#3D634B',
      text: '#1C241E',
      border: '#DED6C4',
    },
    darkPreview: {
      canvas: '#101612',
      surface: '#18221B',
      muted: '#212E25',
      primary: '#6FB089',
      primaryContrast: '#0D1711',
      secondary: '#DFB664',
      accent: '#E0886B',
      heroFrom: '#0B140F',
      heroTo: '#234230',
      text: '#F0F3EE',
      border: '#2D3B32',
    },
  },
  {
    id: 'mediterranean',
    labelFa: 'مدیترانه‌ای و فیروزه',
    labelEn: 'Mediterranean & Teal',
    taglineFa: 'سفالی گرم · فیروزه دریا · طلای توسکانی · زیتونی',
    taglineEn: 'Terracotta · Aegean Teal · Tuscan Gold · Olive',
    descriptionFa: 'سفال مدیترانه‌ای در کنار آبی فیروزه‌ای اژه و طلای آفتابی توسکانی',
    descriptionEn: 'Sun-washed terracotta contrasted with Aegean teal and Tuscan gold.',
    primarySwatch: '#B84E32',
    surfaceSwatch: '#FAF4EB',
    secondarySwatch: '#166F7B',
    accentSwatch: '#C48B28',
    lightPreview: {
      canvas: '#FAF4EB',
      surface: '#FFFFFF',
      muted: '#F1E5D4',
      primary: '#B84E32',
      primaryContrast: '#FFFFFF',
      secondary: '#166F7B',
      accent: '#B88021',
      heroFrom: '#4A2117',
      heroTo: '#1E545E',
      text: '#271C16',
      border: '#E4D3BE',
    },
    darkPreview: {
      canvas: '#161110',
      surface: '#221916',
      muted: '#2D211D',
      primary: '#E07A5F',
      primaryContrast: '#1A0F0C',
      secondary: '#4EC5D1',
      accent: '#E8B959',
      heroFrom: '#21120E',
      heroTo: '#193C44',
      text: '#F7F0EA',
      border: '#3E2F2A',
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
    primarySwatch: '#0F6D7A',
    surfaceSwatch: '#F2F7F8',
    secondarySwatch: '#2563EB',
    accentSwatch: '#C8643B',
    lightPreview: {
      canvas: '#F2F7F8',
      surface: '#FFFFFF',
      muted: '#E3EEF0',
      primary: '#0F6D7A',
      primaryContrast: '#FFFFFF',
      secondary: '#2563EB',
      accent: '#C4643B',
      heroFrom: '#0A3540',
      heroTo: '#1D4ED8',
      text: '#0F2428',
      border: '#CBE0E4',
    },
    darkPreview: {
      canvas: '#0A1317',
      surface: '#111F24',
      muted: '#192C33',
      primary: '#3EC1CB',
      primaryContrast: '#061A1D',
      secondary: '#60A5FA',
      accent: '#F29A6D',
      heroFrom: '#06161C',
      heroTo: '#16376B',
      text: '#ECF6F8',
      border: '#253D46',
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
    primarySwatch: '#6E4C9E',
    surfaceSwatch: '#FAF7FC',
    secondarySwatch: '#C85C84',
    accentSwatch: '#B8872C',
    lightPreview: {
      canvas: '#FAF7FC',
      surface: '#FFFFFF',
      muted: '#F1EAF6',
      primary: '#6E4C9E',
      primaryContrast: '#FFFFFF',
      secondary: '#C85C84',
      accent: '#B38229',
      heroFrom: '#2C1B47',
      heroTo: '#6B3468',
      text: '#221A2B',
      border: '#E3D7ED',
    },
    darkPreview: {
      canvas: '#130F1A',
      surface: '#1D1727',
      muted: '#281F37',
      primary: '#B497E7',
      primaryContrast: '#160F24',
      secondary: '#EC8CB0',
      accent: '#E6BD6A',
      heroFrom: '#170E26',
      heroTo: '#472252',
      text: '#F5EFFA',
      border: '#3A2E4D',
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
    primarySwatch: '#C94A38',
    surfaceSwatch: '#FBF5EE',
    secondarySwatch: '#D48817',
    accentSwatch: '#4B478F',
    lightPreview: {
      canvas: '#FBF5EE',
      surface: '#FFFFFF',
      muted: '#F5E7D9',
      primary: '#C94A38',
      primaryContrast: '#FFFFFF',
      secondary: '#C97F16',
      accent: '#4B478F',
      heroFrom: '#451822',
      heroTo: '#8C3E26',
      text: '#291A14',
      border: '#E9D4C0',
    },
    darkPreview: {
      canvas: '#181111',
      surface: '#23191A',
      muted: '#302223',
      primary: '#F28466',
      primaryContrast: '#1C0E0A',
      secondary: '#F5B642',
      accent: '#8B86DB',
      heroFrom: '#1E0E17',
      heroTo: '#592924',
      text: '#FAF1EC',
      border: '#423031',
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
