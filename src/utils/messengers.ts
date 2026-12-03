export interface MessengerLinks {
  telegram: string;
  bale: string;
  whatsapp: string;
}

/**
 * Generates reliable share links for Telegram, Bale, and WhatsApp.
 * Note: Bale (`ble.ir/share/url`) renders a blank page in modern browsers,
 * so Bale routes directly to `https://web.bale.ai/` while copying the formatted text
 * cleanly into the clipboard for instant pasting.
 */
export const buildMessengerLinks = (message: string, shareUrl?: string): MessengerLinks => {
  const safeUrl =
    shareUrl || (typeof window !== 'undefined' ? window.location.origin : 'https://homeyar.app');

  return {
    telegram: `https://t.me/share/url?url=${encodeURIComponent(safeUrl)}&text=${encodeURIComponent(message)}`,
    bale: 'https://web.bale.ai/',
    whatsapp: `https://wa.me/?text=${encodeURIComponent(message)}`,
  };
};

export const copyMessengerText = async (message: string): Promise<boolean> => {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(message);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const el = document.createElement('textarea');
    el.value = message;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
};
