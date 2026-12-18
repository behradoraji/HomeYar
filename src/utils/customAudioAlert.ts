export type AudioAlertScope = 'bills' | 'installments';
export type AudioAlertMode = 'custom' | 'chime';
export type AudioAlertSourceType = 'recorded' | 'uploaded';

export interface AudioAlertClipMeta {
  profileKey: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  label?: string;
  sourceType?: AudioAlertSourceType;
  fileName?: string;
  updatedAt: string;
}

export interface AudioAlertConfig {
  homeId: string;
  billsMode: AudioAlertMode;
  installmentsMode: AudioAlertMode;
  autoPlayOnDueLogin: boolean;
  clips: Record<string, AudioAlertClipMeta>;
}

const DB_NAME = 'homeyar_audio_alerts_db';
const DB_VERSION = 1;
const STORE_NAME = 'clips';
const META_PREFIX = 'homeyar_audio_alerts_meta_v1_';
export const AUDIO_CONFIG_UPDATED_EVENT = 'homeyar:audio-config-updated';
export const MAX_AUDIO_RECORD_SECONDS = 45;
export const MAX_AUDIO_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const AUDIO_FILE_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'ogg',
  'oga',
  'm4a',
  'aac',
  'webm',
  'opus',
  'flac',
  'amr',
  '3gp',
  'mp4',
]);

export const isValidAudioFile = (file: File): boolean => {
  if (!file || file.size <= 0) return false;
  const type = (file.type || '').toLowerCase();
  if (type.startsWith('audio/')) return true;
  if (type === 'video/webm' || type === 'video/mp4' || type === 'application/ogg') {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    return AUDIO_FILE_EXTENSIONS.has(ext);
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return AUDIO_FILE_EXTENSIONS.has(ext);
};

export const measureAudioDurationSec = (blob: Blob): Promise<number> => {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      resolve(5);
      return;
    }
    let settled = false;
    let url = '';
    const audio = new Audio();

    const finish = (sec: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      audio.onloadedmetadata = null;
      audio.ondurationchange = null;
      audio.onerror = null;
      if (url) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore
        }
      }
      resolve(Number.isFinite(sec) && sec > 0 ? Math.max(1, Math.round(sec)) : 5);
    };

    const timer = window.setTimeout(() => finish(5), 3500);

    try {
      url = URL.createObjectURL(blob);
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          finish(audio.duration);
        } else {
          // Workaround for Chromium WebM blobs reporting Infinity until seeked
          audio.currentTime = 1e6;
        }
      };
      audio.ondurationchange = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0 && audio.duration !== Infinity) {
          finish(audio.duration);
        }
      };
      audio.onerror = () => finish(5);
      audio.src = url;
    } catch {
      finish(5);
    }
  });
};

export const getScopeDefaultKey = (scope: AudioAlertScope): string =>
  scope === 'bills' ? 'bills_default' : 'installments_default';

export const getBillProfileKey = (billId: string): string => `bill_${billId}`;
export const getInstallmentProfileKey = (installmentId: string): string =>
  `inst_${installmentId}`;

const getDefaultConfig = (homeId: string): AudioAlertConfig => ({
  homeId,
  billsMode: 'chime',
  installmentsMode: 'chime',
  autoPlayOnDueLogin: true,
  clips: {},
});

export const getAudioAlertConfig = (homeId: string): AudioAlertConfig => {
  if (!homeId || typeof window === 'undefined') return getDefaultConfig(homeId || 'default');
  try {
    const raw = window.localStorage.getItem(`${META_PREFIX}${homeId}`);
    if (!raw) return getDefaultConfig(homeId);
    const parsed = JSON.parse(raw) as Partial<AudioAlertConfig>;
    return {
      homeId,
      billsMode: parsed.billsMode === 'custom' ? 'custom' : 'chime',
      installmentsMode: parsed.installmentsMode === 'custom' ? 'custom' : 'chime',
      autoPlayOnDueLogin: parsed.autoPlayOnDueLogin !== false,
      clips: parsed.clips && typeof parsed.clips === 'object' ? parsed.clips : {},
    };
  } catch {
    return getDefaultConfig(homeId);
  }
};

export const saveAudioAlertConfig = (config: AudioAlertConfig): void => {
  if (!config.homeId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${META_PREFIX}${config.homeId}`, JSON.stringify(config));
    window.dispatchEvent(
      new CustomEvent(AUDIO_CONFIG_UPDATED_EVENT, {
        detail: { homeId: config.homeId, config },
      })
    );
  } catch {
    // Ignore storage quota issues
  }
};

const openAudioDb = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unsupported'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open audio alert database'));
  });
};

const makeRecordKey = (homeId: string, profileKey: string): string => `${homeId}::${profileKey}`;

export const saveAudioAlertBlob = async (
  homeId: string,
  profileKey: string,
  blob: Blob,
  durationSec: number,
  label?: string,
  sourceMeta?: { sourceType?: AudioAlertSourceType; fileName?: string }
): Promise<AudioAlertConfig> => {
  const db = await openAudioDb();
  const key = makeRecordKey(homeId, profileKey);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed saving audio clip'));
    });
  } finally {
    db.close();
  }

  const cfg = getAudioAlertConfig(homeId);
  const scope: AudioAlertScope = profileKey.startsWith('inst') ? 'installments' : 'bills';
  const inferredMime =
    blob.type ||
    (sourceMeta?.fileName?.toLowerCase().endsWith('.mp3')
      ? 'audio/mpeg'
      : sourceMeta?.fileName?.toLowerCase().endsWith('.wav')
        ? 'audio/wav'
        : sourceMeta?.fileName?.toLowerCase().endsWith('.m4a')
          ? 'audio/mp4'
          : 'audio/webm');

  const next: AudioAlertConfig = {
    ...cfg,
    billsMode: scope === 'bills' ? 'custom' : cfg.billsMode,
    installmentsMode: scope === 'installments' ? 'custom' : cfg.installmentsMode,
    clips: {
      ...cfg.clips,
      [profileKey]: {
        profileKey,
        mimeType: inferredMime,
        sizeBytes: blob.size,
        durationSec: Math.max(1, Math.round(durationSec || 1)),
        label,
        sourceType: sourceMeta?.sourceType || 'recorded',
        fileName: sourceMeta?.fileName,
        updatedAt: new Date().toISOString(),
      },
    },
  };
  saveAudioAlertConfig(next);
  return next;
};

export const getAudioAlertBlob = async (
  homeId: string,
  profileKey: string
): Promise<Blob | null> => {
  let db: IDBDatabase | null = null;
  try {
    db = await openAudioDb();
    const key = makeRecordKey(homeId, profileKey);
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error || new Error('Failed reading audio clip'));
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
};

export const deleteAudioAlertBlob = async (
  homeId: string,
  profileKey: string
): Promise<AudioAlertConfig> => {
  let db: IDBDatabase | null = null;
  try {
    db = await openAudioDb();
    const key = makeRecordKey(homeId, profileKey);
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed deleting audio clip'));
    });
  } catch {
    // Ignore IDB failure and clean metadata anyway
  } finally {
    db?.close();
  }

  const cfg = getAudioAlertConfig(homeId);
  const nextClips = { ...cfg.clips };
  delete nextClips[profileKey];
  const hasRemainingBills = Object.keys(nextClips).some((k) => k.startsWith('bill'));
  const hasRemainingInst = Object.keys(nextClips).some((k) => k.startsWith('inst'));

  const next: AudioAlertConfig = {
    ...cfg,
    billsMode: hasRemainingBills ? cfg.billsMode : 'chime',
    installmentsMode: hasRemainingInst ? cfg.installmentsMode : 'chime',
    clips: nextClips,
  };
  saveAudioAlertConfig(next);
  return next;
};

export const pickSupportedRecordingMimeType = (): string => {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // Continue
    }
  }
  return '';
};

export const playSystemChime = (variant: AudioAlertScope = 'bills'): void => {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = variant === 'installments' ? [587.33, 739.99, 880] : [660, 880, 660];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.085, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.14);
    });
    window.setTimeout(() => {
      try {
        void ctx.close();
      } catch {
        // Ignore
      }
    }, 950);
  } catch {
    // Ignore autoplay restrictions
  }
};

let activeAudioElement: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeStopCallback: (() => void) | null = null;

export const stopActiveAlertAudio = (): void => {
  if (activeAudioElement) {
    try {
      activeAudioElement.onended = null;
      activeAudioElement.onerror = null;
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignore
    }
    activeAudioElement = null;
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // Ignore
    }
    activeObjectUrl = null;
  }
  if (activeStopCallback) {
    const cb = activeStopCallback;
    activeStopCallback = null;
    try {
      cb();
    } catch {
      // Ignore
    }
  }
};

export const playProfileAudioAlert = async (options: {
  homeId: string;
  scope: AudioAlertScope;
  itemId?: string;
  profileKeyOverride?: string;
  forceCustom?: boolean;
  onEnded?: () => void;
}): Promise<'custom' | 'chime' | 'blocked'> => {
  const {
    homeId,
    scope,
    itemId,
    profileKeyOverride,
    forceCustom = false,
    onEnded,
  } = options;
  const cfg = getAudioAlertConfig(homeId);
  const activeMode = scope === 'installments' ? cfg.installmentsMode : cfg.billsMode;

  if (!forceCustom && activeMode === 'chime') {
    playSystemChime(scope);
    onEnded?.();
    return 'chime';
  }

  const candidateKeys: string[] = [];
  if (profileKeyOverride) {
    candidateKeys.push(profileKeyOverride);
  } else {
    if (itemId) {
      candidateKeys.push(
        scope === 'installments' ? getInstallmentProfileKey(itemId) : getBillProfileKey(itemId)
      );
    }
    candidateKeys.push(getScopeDefaultKey(scope));
  }

  let matchedBlob: Blob | null = null;
  for (const key of candidateKeys) {
    if (cfg.clips[key] || forceCustom) {
      const blob = await getAudioAlertBlob(homeId, key);
      if (blob) {
        matchedBlob = blob;
        break;
      }
    }
  }

  if (!matchedBlob) {
    playSystemChime(scope);
    onEnded?.();
    return 'chime';
  }

  try {
    stopActiveAlertAudio();
    const url = URL.createObjectURL(matchedBlob);
    const audio = new Audio(url);
    activeAudioElement = audio;
    activeObjectUrl = url;
    activeStopCallback = onEnded || null;

    audio.onended = () => {
      stopActiveAlertAudio();
    };
    audio.onerror = () => {
      stopActiveAlertAudio();
    };
    await audio.play();
    return 'custom';
  } catch {
    stopActiveAlertAudio();
    playSystemChime(scope);
    return 'blocked';
  }
};

export const playSequentialAudioAlerts = (
  homeId: string,
  queue: Array<{ scope: AudioAlertScope; itemId?: string }>
): void => {
  if (!queue.length) return;
  const [first, ...rest] = queue;
  void playProfileAudioAlert({
    homeId,
    scope: first.scope,
    itemId: first.itemId,
    onEnded: () => {
      if (rest.length > 0) {
        window.setTimeout(() => {
          playSequentialAudioAlerts(homeId, rest);
        }, 350);
      }
    },
  });
};
