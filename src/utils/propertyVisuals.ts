import { Home } from '../types';
import heroHomeImg from '../assets/images/homeyar_hero_home_1794470075027.jpg';
import modernApartmentImg from '../assets/images/modern_apartment_exterior_1794737861955.jpg';
import gardenVillaImg from '../assets/images/garden_villa_exterior_1794737861060.jpg';
import warmInteriorImg from '../assets/images/warm_home_interior_1794737860806.jpg';

export interface PropertyVisualMeta {
  type: Home['type'];
  labelFa: string;
  labelEn: string;
  accentBg: string;
  accentText: string;
  imageUrl: string;
}

export interface SuggestedPropertyPhoto {
  id: string;
  labelFa: string;
  labelEn: string;
  category: Home['type'] | 'all';
  imageUrl: string;
}

const encodeSvg = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;

const APARTMENT_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="bgA" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fef3c7"/>
      <stop offset="100%" stop-color="#f5f5f4"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#bgA)"/>
  <circle cx="540" cy="70" r="34" fill="#fbbf24" opacity="0.35"/>
  <rect x="60" y="290" width="520" height="16" rx="8" fill="#d6d3d1"/>
  <rect x="190" y="68" width="160" height="224" rx="12" fill="#ffffff" stroke="#78350f" stroke-width="4"/>
  <rect x="330" y="114" width="120" height="178" rx="10" fill="#fefce8" stroke="#92400e" stroke-width="4"/>
  <rect x="215" y="96" width="38" height="34" rx="5" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
  <rect x="285" y="96" width="38" height="34" rx="5" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
  <rect x="215" y="150" width="38" height="34" rx="5" fill="#fef3c7" stroke="#92400e" stroke-width="2.5"/>
  <rect x="285" y="150" width="38" height="34" rx="5" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
  <rect x="215" y="204" width="38" height="34" rx="5" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
  <rect x="285" y="204" width="38" height="34" rx="5" fill="#fef3c7" stroke="#92400e" stroke-width="2.5"/>
  <rect x="248" y="250" width="44" height="42" rx="6" fill="#92400e"/>
  <rect x="355" y="142" width="30" height="30" rx="4" fill="#fed7aa" stroke="#92400e" stroke-width="2.5"/>
  <rect x="400" y="142" width="30" height="30" rx="4" fill="#fed7aa" stroke="#92400e" stroke-width="2.5"/>
  <rect x="355" y="192" width="30" height="30" rx="4" fill="#fde68a" stroke="#92400e" stroke-width="2.5"/>
  <rect x="400" y="192" width="30" height="30" rx="4" fill="#fed7aa" stroke="#92400e" stroke-width="2.5"/>
  <circle cx="130" cy="245" r="28" fill="#10b981" opacity="0.85"/>
  <rect x="126" y="264" width="8" height="28" rx="3" fill="#78350f"/>
</svg>
`);

const VILLA_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="bgV" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#d1fae5"/>
      <stop offset="100%" stop-color="#ecfdf5"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#bgV)"/>
  <circle cx="110" cy="76" r="34" fill="#f59e0b" opacity="0.35"/>
  <rect x="55" y="286" width="530" height="18" rx="9" fill="#a7f3d0"/>
  <polygon points="320,76 150,176 490,176" fill="#92400e" stroke="#78350f" stroke-width="4" stroke-linejoin="round"/>
  <rect x="180" y="176" width="280" height="112" rx="8" fill="#ffffff" stroke="#78350f" stroke-width="4"/>
  <rect x="292" y="218" width="56" height="70" rx="8" fill="#b45309"/>
  <rect x="206" y="202" width="54" height="44" rx="6" fill="#fef3c7" stroke="#78350f" stroke-width="3"/>
  <rect x="380" y="202" width="54" height="44" rx="6" fill="#fef3c7" stroke="#78350f" stroke-width="3"/>
  <rect x="388" y="96" width="26" height="44" rx="4" fill="#b45309" stroke="#78350f" stroke-width="3"/>
  <circle cx="118" cy="230" r="34" fill="#059669"/>
  <circle cx="524" cy="236" r="30" fill="#10b981"/>
  <rect x="114" y="256" width="8" height="32" fill="#78350f"/>
  <rect x="520" y="258" width="8" height="30" fill="#78350f"/>
</svg>
`);

const TOWNHOUSE_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="bgT" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#e0f2fe"/>
      <stop offset="100%" stop-color="#f5f5f4"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#bgT)"/>
  <rect x="60" y="288" width="520" height="16" rx="8" fill="#cbd5e1"/>
  <polygon points="180,104 108,162 252,162" fill="#0284c7" stroke="#0369a1" stroke-width="3.5" stroke-linejoin="round"/>
  <rect x="118" y="162" width="124" height="126" fill="#ffffff" stroke="#0369a1" stroke-width="3.5"/>
  <polygon points="320,86 244,148 396,148" fill="#92400e" stroke="#78350f" stroke-width="3.5" stroke-linejoin="round"/>
  <rect x="254" y="148" width="132" height="140" fill="#fffbeb" stroke="#78350f" stroke-width="3.5"/>
  <polygon points="460,104 388,162 532,162" fill="#0d9488" stroke="#0f766e" stroke-width="3.5" stroke-linejoin="round"/>
  <rect x="398" y="162" width="124" height="126" fill="#ffffff" stroke="#0f766e" stroke-width="3.5"/>
  <rect x="158" y="232" width="38" height="56" rx="5" fill="#0369a1"/>
  <rect x="300" y="230" width="40" height="58" rx="5" fill="#92400e"/>
  <rect x="440" y="232" width="38" height="56" rx="5" fill="#0f766e"/>
  <rect x="142" y="182" width="32" height="28" rx="4" fill="#bae6fd" stroke="#0369a1" stroke-width="2"/>
  <rect x="188" y="182" width="32" height="28" rx="4" fill="#bae6fd" stroke="#0369a1" stroke-width="2"/>
  <rect x="280" y="170" width="34" height="32" rx="4" fill="#fde68a" stroke="#78350f" stroke-width="2"/>
  <rect x="328" y="170" width="34" height="32" rx="4" fill="#fde68a" stroke="#78350f" stroke-width="2"/>
  <rect x="422" y="182" width="32" height="28" rx="4" fill="#99f6e4" stroke="#0f766e" stroke-width="2"/>
  <rect x="468" y="182" width="32" height="28" rx="4" fill="#99f6e4" stroke="#0f766e" stroke-width="2"/>
</svg>
`);

const OTHER_OFFICE_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="bgO" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f5f5f4"/>
      <stop offset="100%" stop-color="#e7e5e4"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" fill="url(#bgO)"/>
  <rect x="64" y="288" width="512" height="16" rx="8" fill="#d6d3d1"/>
  <rect x="210" y="72" width="220" height="216" rx="14" fill="#ffffff" stroke="#78350f" stroke-width="4"/>
  <rect x="236" y="102" width="168" height="26" rx="6" fill="#fef3c7" stroke="#92400e" stroke-width="2.5"/>
  <rect x="236" y="144" width="168" height="26" rx="6" fill="#fef3c7" stroke="#92400e" stroke-width="2.5"/>
  <rect x="236" y="186" width="168" height="26" rx="6" fill="#fef3c7" stroke="#92400e" stroke-width="2.5"/>
  <rect x="286" y="232" width="68" height="56" rx="8" fill="#92400e"/>
  <circle cx="144" cy="240" r="24" fill="#d97706" opacity="0.45"/>
  <circle cx="496" cy="240" r="24" fill="#d97706" opacity="0.45"/>
</svg>
`);

export const PROPERTY_VISUALS: Record<Home['type'], PropertyVisualMeta> = {
  apartment: {
    type: 'apartment',
    labelFa: 'آپارتمان مسکونی',
    labelEn: 'Apartment',
    accentBg: 'bg-[var(--hy-warning-soft)] border-[var(--hy-warning-border)]',
    accentText: 'text-[var(--hy-warning-text)]',
    imageUrl: APARTMENT_SVG,
  },
  villa: {
    type: 'villa',
    labelFa: 'ویلا یا خانه حیاط‌دار',
    labelEn: 'Villa / Detached House',
    accentBg: 'bg-[var(--hy-success-soft)] border-[var(--hy-success-border)]',
    accentText: 'text-[var(--hy-success-text)]',
    imageUrl: VILLA_SVG,
  },
  townhouse: {
    type: 'townhouse',
    labelFa: 'تاون‌هاوس / مجتمع',
    labelEn: 'Townhouse / Complex',
    accentBg: 'bg-[var(--hy-info-soft)] border-[var(--hy-info-border)]',
    accentText: 'text-[var(--hy-info-text)]',
    imageUrl: TOWNHOUSE_SVG,
  },
  other: {
    type: 'other',
    labelFa: 'دفتر کار یا سایر',
    labelEn: 'Office / Other',
    accentBg: 'bg-[var(--hy-surface-muted)] border-[var(--hy-border)]',
    accentText: 'text-[var(--hy-text)]',
    imageUrl: OTHER_OFFICE_SVG,
  },
};

export const SUGGESTED_PROPERTY_PHOTOS: SuggestedPropertyPhoto[] = [
  {
    id: 'preset_modern_apt',
    labelFa: 'آپارتمان مدرن شهری',
    labelEn: 'Modern Apartment',
    category: 'apartment',
    imageUrl: modernApartmentImg,
  },
  {
    id: 'preset_garden_villa',
    labelFa: 'ویلای باغی و استخردار',
    labelEn: 'Garden Villa',
    category: 'villa',
    imageUrl: gardenVillaImg,
  },
  {
    id: 'preset_warm_interior',
    labelFa: 'فضای نشیمن گرم خانوادگی',
    labelEn: 'Warm Family Living Room',
    category: 'all',
    imageUrl: warmInteriorImg,
  },
  {
    id: 'preset_classic_home',
    labelFa: 'خانه دنج و روشن',
    labelEn: 'Bright Residence',
    category: 'townhouse',
    imageUrl: heroHomeImg,
  },
  {
    id: 'preset_svg_apartment',
    labelFa: 'طرح گرافیکی آپارتمان',
    labelEn: 'Apartment Illustration',
    category: 'apartment',
    imageUrl: APARTMENT_SVG,
  },
  {
    id: 'preset_svg_villa',
    labelFa: 'طرح گرافیکی ویلا',
    labelEn: 'Villa Illustration',
    category: 'villa',
    imageUrl: VILLA_SVG,
  },
];

export const getPropertyVisualByType = (type?: Home['type']): PropertyVisualMeta => {
  return PROPERTY_VISUALS[type || 'apartment'] || PROPERTY_VISUALS.apartment;
};
