import defaultUserAvatarImg from '../assets/images/homeyar_user_avatar_1794470077347.jpg';
import defaultHeroHomeImg from '../assets/images/homeyar_hero_home_1794470075027.jpg';
import defaultAssetFridgeImg from '../assets/images/homeyar_asset_fridge_1794470075374.jpg';
import defaultAssetWasherImg from '../assets/images/homeyar_asset_washer_1794470076124.jpg';

export {
  defaultUserAvatarImg,
  defaultHeroHomeImg,
  defaultAssetFridgeImg,
  defaultAssetWasherImg,
};

const LEGACY_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/homeyar_user_avatar_1794470077347.jpg': defaultUserAvatarImg,
  '/src/assets/images/homeyar_hero_home_1794470075027.jpg': defaultHeroHomeImg,
  '/src/assets/images/homeyar_asset_fridge_1794470075374.jpg': defaultAssetFridgeImg,
  '/src/assets/images/homeyar_asset_washer_1794470076124.jpg': defaultAssetWasherImg,
};

/**
 * Resolves legacy dev-only "/src/assets/..." string URLs stored in existing user data
 * so they map cleanly to Vite-bundled asset URLs in production & Capacitor builds.
 */
export const resolveBundledAssetUrl = (url?: string | null): string => {
  if (!url) return '';
  return LEGACY_ASSET_MAP[url] || url;
};

export const isImageAvatarValue = (val?: string | null): boolean => {
  if (!val) return false;
  return (
    val.startsWith('http://') ||
    val.startsWith('https://') ||
    val.startsWith('/') ||
    val.startsWith('data:') ||
    val.startsWith('assets/') ||
    val.startsWith('blob:')
  );
};
