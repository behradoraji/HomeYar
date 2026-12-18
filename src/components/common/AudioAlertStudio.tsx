import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Play,
  Trash2,
  Upload,
  Volume2,
  CheckCircle2,
  AlertCircle,
  Zap,
  CalendarClock,
  FileAudio,
  Loader2,
} from 'lucide-react';
import { AppLanguage, InstallmentPlan, UtilityService } from '../../types';
import { toPersianDigits } from '../../utils/formatters';
import {
  AudioAlertClipMeta,
  AudioAlertConfig,
  AudioAlertMode,
  AudioAlertScope,
  MAX_AUDIO_RECORD_SECONDS,
  MAX_AUDIO_UPLOAD_BYTES,
  deleteAudioAlertBlob,
  getAudioAlertConfig,
  getBillProfileKey,
  getInstallmentProfileKey,
  getScopeDefaultKey,
  isValidAudioFile,
  measureAudioDurationSec,
  pickSupportedRecordingMimeType,
  playProfileAudioAlert,
  playSystemChime,
  saveAudioAlertBlob,
  saveAudioAlertConfig,
  stopActiveAlertAudio,
} from '../../utils/customAudioAlert';
import { Modal } from './Modal';

interface AudioAlertStudioProps {
  isOpen: boolean;
  onClose: () => void;
  homeId: string;
  utilities: UtilityService[];
  installments: InstallmentPlan[];
  initialScope?: AudioAlertScope;
  initialItemId?: string;
  language?: AppLanguage;
  onConfigUpdated?: (config: AudioAlertConfig) => void;
}

export const AudioAlertStudio: React.FC<AudioAlertStudioProps> = ({
  isOpen,
  onClose,
  homeId,
  utilities,
  installments,
  initialScope = 'bills',
  initialItemId = '',
  language = 'fa',
  onConfigUpdated,
}) => {
  const isEn = language === 'en';
  const [scope, setScope] = useState<AudioAlertScope>(initialScope);
  const [selectedItemId, setSelectedItemId] = useState<string>(initialItemId);
  const [inputTab, setInputTab] = useState<'record' | 'upload'>('record');
  const [config, setConfig] = useState<AudioAlertConfig>(() => getAudioAlertConfig(homeId));
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [playingProfileKey, setPlayingProfileKey] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [levelBars, setLevelBars] = useState<number[]>([18, 28, 22, 34, 24, 30, 18, 26]);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const meterFrameRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen) return;
    setScope(initialScope);
    setSelectedItemId(initialItemId);
    setConfig(getAudioAlertConfig(homeId));
    setStatusMessage(null);
    setIsDragOver(false);
  }, [isOpen, homeId, initialScope, initialItemId]);

  const cleanupRecordingHandles = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (meterFrameRef.current !== null) {
      window.cancelAnimationFrame(meterFrameRef.current);
      meterFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore
      }
      audioCtxRef.current = null;
    }
    setLevelBars([18, 28, 22, 34, 24, 30, 18, 26]);
  };

  useEffect(() => {
    return () => {
      cleanupRecordingHandles();
      stopActiveAlertAudio();
    };
  }, []);

  const activeProfileKey = selectedItemId
    ? scope === 'installments'
      ? getInstallmentProfileKey(selectedItemId)
      : getBillProfileKey(selectedItemId)
    : getScopeDefaultKey(scope);

  const activeClip = config.clips[activeProfileKey];
  const scopeDefaultClip = config.clips[getScopeDefaultKey(scope)];
  const currentMode = scope === 'installments' ? config.installmentsMode : config.billsMode;
  const isPlayingActive = playingProfileKey === activeProfileKey;

  const currentItemsList =
    scope === 'installments'
      ? installments.filter((i) => i.status !== 'completed')
      : utilities.filter((u) => u.paymentStatus !== 'paid');

  const selectedLabel = (() => {
    if (!selectedItemId) {
      return scope === 'installments'
        ? isEn
          ? 'Default alert for all installments'
          : 'هشدار پیش‌فرض همه اقساط'
        : isEn
          ? 'Default alert for all utility bills'
          : 'هشدار پیش‌فرض همه قبوض';
    }
    if (scope === 'installments') {
      return installments.find((i) => i.id === selectedItemId)?.title || selectedItemId;
    }
    return utilities.find((u) => u.id === selectedItemId)?.title || selectedItemId;
  })();

  const resolveClipLabel = (clip: AudioAlertClipMeta): string => {
    if (clip.profileKey === 'bills_default') {
      return isEn ? 'Default alert · All bills' : 'هشدار پیش‌فرض همه قبوض';
    }
    if (clip.profileKey === 'installments_default') {
      return isEn ? 'Default alert · All installments' : 'هشدار پیش‌فرض همه اقساط';
    }
    if (clip.profileKey.startsWith('bill_')) {
      const id = clip.profileKey.slice(5);
      return utilities.find((u) => u.id === id)?.title || clip.label || id;
    }
    if (clip.profileKey.startsWith('inst_')) {
      const id = clip.profileKey.slice(5);
      return installments.find((i) => i.id === id)?.title || clip.label || id;
    }
    return clip.label || clip.profileKey;
  };

  const savedClipsList = Object.values(config.clips).sort((a, b) =>
    (b.updatedAt || '').localeCompare(a.updatedAt || '')
  );

  const updateConfig = (next: AudioAlertConfig) => {
    setConfig(next);
    saveAudioAlertConfig(next);
    onConfigUpdated?.(next);
  };

  const handleModeChange = (mode: AudioAlertMode) => {
    const next: AudioAlertConfig = {
      ...config,
      billsMode: scope === 'bills' ? mode : config.billsMode,
      installmentsMode: scope === 'installments' ? mode : config.installmentsMode,
    };
    updateConfig(next);
  };

  const handleToggleAutoPlay = () => {
    updateConfig({
      ...config,
      autoPlayOnDueLogin: !config.autoPlayOnDueLogin,
    });
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        cleanupRecordingHandles();
      }
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    setStatusMessage(null);
    stopActiveAlertAudio();
    setPlayingProfileKey(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setInputTab('upload');
      setStatusMessage({
        type: 'error',
        text: isEn
          ? 'Microphone recording is not supported in this browser. Switched to audio file upload.'
          : 'ضبط مستقیم از میکروفون در این مرورگر پشتیبانی نمی‌شود. می‌توانید از بخش بارگذاری فایل صوتی استفاده کنید.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      startTimeRef.current = Date.now();
      setRecordingSec(0);

      const mimeType = pickSupportedRecordingMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audioCtx = new AudioCtx();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 32;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tickMeter = () => {
          analyser.getByteFrequencyData(data);
          const nextBars = Array.from({ length: 8 }, (_, idx) => {
            const val = data[idx % data.length] || 0;
            return Math.max(14, Math.min(100, Math.round((val / 255) * 100)));
          });
          setLevelBars(nextBars);
          meterFrameRef.current = window.requestAnimationFrame(tickMeter);
        };
        meterFrameRef.current = window.requestAnimationFrame(tickMeter);
      } catch {
        // Fallback if WebAudio analyser unavailable
      }

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        const elapsedSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const finalBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || mimeType || 'audio/webm',
        });
        cleanupRecordingHandles();
        setIsRecording(false);

        if (finalBlob.size < 256) {
          setStatusMessage({
            type: 'error',
            text: isEn
              ? 'Recorded audio was empty. Please speak near the microphone and try again.'
              : 'صدای ضبط‌شده خالی بود. لطفاً نزدیک‌تر به میکروفون صحبت کنید و دوباره امتحان کنید.',
          });
          return;
        }

        try {
          const next = await saveAudioAlertBlob(
            homeId,
            activeProfileKey,
            finalBlob,
            elapsedSec,
            selectedLabel,
            { sourceType: 'recorded' }
          );
          setConfig(next);
          onConfigUpdated?.(next);
          setStatusMessage({
            type: 'success',
            text: isEn
              ? `Custom voice alert saved (${elapsedSec}s).`
              : `هشدار صوتی اختصاصی با موفقیت ضبط و ذخیره شد (${toPersianDigits(elapsedSec)} ثانیه).`,
          });
        } catch {
          setStatusMessage({
            type: 'error',
            text: isEn
              ? 'Failed saving audio clip to local storage.'
              : 'ذخیره‌سازی فایل صوتی در حافظه دستگاه انجام نشد.',
          });
        }
      };

      recorder.start(250);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setRecordingSec(sec);
        if (sec >= MAX_AUDIO_RECORD_SECONDS) {
          stopRecording();
        }
      }, 250);
    } catch {
      cleanupRecordingHandles();
      setIsRecording(false);
      setStatusMessage({
        type: 'error',
        text: isEn
          ? 'Microphone permission denied or no microphone detected.'
          : 'دسترسی به میکروفون تایید نشد یا میکروفونی متصل نیست.',
      });
    }
  };

  const processUploadedFile = async (file: File) => {
    setStatusMessage(null);
    stopActiveAlertAudio();
    setPlayingProfileKey(null);

    if (!isValidAudioFile(file)) {
      setStatusMessage({
        type: 'error',
        text: isEn
          ? 'Unsupported file format. Please choose MP3, M4A, WAV, OGG, AAC or WEBM audio.'
          : 'فرمت فایل معتبر نیست. لطفاً فایل صوتی با فرمت MP3، M4A، WAV، OGG یا AAC انتخاب کنید.',
      });
      return;
    }

    if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
      setStatusMessage({
        type: 'error',
        text: isEn
          ? 'Audio file must be 5 MB or smaller.'
          : 'حجم فایل صوتی نباید بیشتر از ۵ مگابایت باشد.',
      });
      return;
    }

    setIsUploading(true);
    try {
      const detectedSec = await measureAudioDurationSec(file);
      const next = await saveAudioAlertBlob(
        homeId,
        activeProfileKey,
        file,
        detectedSec,
        selectedLabel,
        { sourceType: 'uploaded', fileName: file.name }
      );
      setConfig(next);
      onConfigUpdated?.(next);
      setStatusMessage({
        type: 'success',
        text: isEn
          ? `Audio file "${file.name}" (${detectedSec}s) saved for "${selectedLabel}".`
          : `فایل صوتی «${file.name}» (${toPersianDigits(detectedSec)} ثانیه) برای «${selectedLabel}» ذخیره شد.`,
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: isEn ? 'Could not save uploaded audio.' : 'خطا در ذخیره فایل صوتی انتخاب‌شده.',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleUploadAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processUploadedFile(file);
  };

  const handleDropFile = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (isRecording || isUploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processUploadedFile(file);
    }
  };

  const handlePreviewPlay = async (profileKeyToPlay = activeProfileKey) => {
    if (playingProfileKey === profileKeyToPlay) {
      stopActiveAlertAudio();
      setPlayingProfileKey(null);
      return;
    }
    setStatusMessage(null);
    const clipExists = Boolean(config.clips[profileKeyToPlay]);
    if (profileKeyToPlay === activeProfileKey && currentMode === 'chime' && !clipExists && !scopeDefaultClip) {
      playSystemChime(scope);
      return;
    }

    setPlayingProfileKey(profileKeyToPlay);
    const res = await playProfileAudioAlert({
      homeId,
      scope: profileKeyToPlay.startsWith('inst') ? 'installments' : 'bills',
      itemId: profileKeyToPlay === activeProfileKey ? selectedItemId || undefined : undefined,
      profileKeyOverride: profileKeyToPlay !== activeProfileKey ? profileKeyToPlay : undefined,
      forceCustom: profileKeyToPlay !== activeProfileKey || Boolean(activeClip || scopeDefaultClip),
      onEnded: () => setPlayingProfileKey(null),
    });

    if (res === 'blocked') {
      setPlayingProfileKey(null);
      setStatusMessage({
        type: 'error',
        text: isEn
          ? 'Could not decode or auto-play this audio format in the current browser.'
          : 'پخش این فایل صوتی در مرورگر فعلی با محدودیت مواجه شد. می‌توانید فرمت MP3 یا ضبط مستقیم را امتحان کنید.',
      });
    }
  };

  const handleDeleteClip = async (keyToDelete = activeProfileKey) => {
    stopActiveAlertAudio();
    setPlayingProfileKey(null);
    const next = await deleteAudioAlertBlob(homeId, keyToDelete);
    setConfig(next);
    onConfigUpdated?.(next);
    setStatusMessage({
      type: 'success',
      text: isEn ? 'Custom audio clip removed.' : 'فایل صوتی اختصاصی حذف شد.',
    });
  };

  const handleClose = () => {
    if (isRecording) stopRecording();
    stopActiveAlertAudio();
    setPlayingProfileKey(null);
    onClose();
  };

  const formatClipSubtitle = (clip: AudioAlertClipMeta): string => {
    const kb = Math.max(1, Math.round(clip.sizeBytes / 1024));
    const sourceText =
      clip.sourceType === 'uploaded'
        ? clip.fileName
          ? isEn
            ? `Uploaded (${clip.fileName})`
            : `فایل آپلودشده (${clip.fileName})`
          : isEn
            ? 'Uploaded audio'
            : 'فایل صوتی آپلودشده'
        : isEn
          ? 'Voice recording'
          : 'صدای ضبط‌شده';
    return isEn
      ? `${sourceText} · ${clip.durationSec}s · ${kb} KB`
      : `${sourceText} · ${toPersianDigits(clip.durationSec)} ثانیه · ${toPersianDigits(kb)} کیلوبایت`;
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={isEn ? 'Custom Voice & Audio Alert Studio' : 'استودیو ضبط و آپلود فایل صوتی هشدار سررسید'}
      description={
        isEn
          ? 'Record your voice or upload an audio file for utility bills and installments due dates.'
          : 'ضبط صدای اختصاصی یا آپلود فایل صوتی (MP3 / M4A / WAV / OGG) برای یادآوری سررسید قبوض و اقساط'
      }
      maxWidth="lg"
    >
      <div className="space-y-4">
        {/* Scope Tabs: Bills vs Installments */}
        <div className="hy-segmented w-full grid grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setScope('bills');
              setSelectedItemId('');
              stopActiveAlertAudio();
              setPlayingProfileKey(null);
            }}
            className={`hy-segmented-btn flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
              scope === 'bills' ? 'hy-segmented-btn-active' : ''
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>{isEn ? 'Utility Bills Alert' : 'هشدار صوتی قبوض'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setScope('installments');
              setSelectedItemId('');
              stopActiveAlertAudio();
              setPlayingProfileKey(null);
            }}
            className={`hy-segmented-btn flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${
              scope === 'installments' ? 'hy-segmented-btn-active' : ''
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5 shrink-0" />
            <span>{isEn ? 'Installments Alert' : 'هشدار صوتی اقساط'}</span>
          </button>
        </div>

        {/* Target Selection (Default for Scope or Specific Item) */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold block" style={{ color: 'var(--hy-text)' }}>
            {isEn ? 'Alert Target' : 'مورد هدف برای پخش هشدار'}
          </label>
          <select
            value={selectedItemId}
            onChange={(e) => {
              setSelectedItemId(e.target.value);
              stopActiveAlertAudio();
              setPlayingProfileKey(null);
            }}
            className="hy-input w-full px-3 py-2 text-xs rounded-xl cursor-pointer"
          >
            <option value="">
              {scope === 'installments'
                ? isEn
                  ? 'Default alert for all installments'
                  : 'هشدار پیش‌فرض برای همه اقساط'
                : isEn
                  ? 'Default alert for all bills'
                  : 'هشدار پیش‌فرض برای همه قبوض'}
            </option>
            {currentItemsList.map((item) => {
              const itemKey =
                scope === 'installments'
                  ? getInstallmentProfileKey(item.id)
                  : getBillProfileKey(item.id);
              const hasClip = Boolean(config.clips[itemKey]);
              return (
                <option key={item.id} value={item.id}>
                  {item.title} {hasClip ? (isEn ? '· Custom Audio ✓' : '· دارای فایل/صدای اختصاصی ✓') : ''}
                </option>
              );
            })}
          </select>
        </div>

        {/* Active Target Status + Input Method Selector */}
        <div
          className="p-4 rounded-2xl border space-y-4"
          style={{
            backgroundColor: 'var(--hy-surface-muted)',
            borderColor: 'var(--hy-border)',
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold truncate" style={{ color: 'var(--hy-text)' }}>
                {selectedLabel}
              </div>
              <div className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--hy-text-muted)' }}>
                {activeClip
                  ? formatClipSubtitle(activeClip)
                  : scopeDefaultClip && selectedItemId
                    ? isEn
                      ? 'No item-specific audio yet (falls back to default alert).'
                      : 'هنوز صدای اختصاصی برای این مورد ثبت نشده (از هشدار پیش‌فرض استفاده می‌شود).'
                    : isEn
                      ? 'No custom audio yet (plays system chime).'
                      : 'هنوز فایل یا صدای اختصاصی ثبت نشده است (زنگ سیستم پخش می‌شود).'}
              </div>
            </div>

            {activeClip && (
              <span className="hy-badge-success px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 whitespace-nowrap">
                {activeClip.sourceType === 'uploaded'
                  ? isEn
                    ? 'Uploaded Audio'
                    : 'فایل آپلودشده'
                  : isEn
                    ? 'Recorded Voice'
                    : 'صدای ضبط‌شده'}
              </span>
            )}
          </div>

          {/* Method Switcher: Record Microphone vs Upload Audio File */}
          <div className="hy-segmented w-full grid grid-cols-2">
            <button
              type="button"
              onClick={() => setInputTab('record')}
              disabled={isRecording}
              className={`hy-segmented-btn flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                inputTab === 'record' ? 'hy-segmented-btn-active' : ''
              }`}
            >
              <Mic className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? 'Record Microphone' : 'ضبط مستقیم با میکروفون'}</span>
            </button>
            <button
              type="button"
              onClick={() => setInputTab('upload')}
              disabled={isRecording}
              className={`hy-segmented-btn flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                inputTab === 'upload' ? 'hy-segmented-btn-active' : ''
              }`}
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? 'Upload Audio File' : 'آپلود فایل صوتی'}</span>
            </button>
          </div>

          {inputTab === 'record' ? (
            /* Live Microphone Visualizer + Timer */
            <div
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border"
              style={{
                backgroundColor: 'var(--hy-surface)',
                borderColor: 'var(--hy-border)',
              }}
            >
              <div className="flex items-center gap-1.5 h-8" aria-hidden="true">
                {levelBars.map((bar, idx) => (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full transition-all duration-100"
                    style={{
                      height: `${isRecording ? bar : 22}%`,
                      backgroundColor: isRecording ? 'var(--hy-danger)' : 'var(--hy-primary)',
                      opacity: isRecording ? 0.95 : 0.45,
                    }}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2 font-mono text-xs tabular-nums" style={{ color: 'var(--hy-text)' }}>
                <span>
                  {isEn
                    ? `${recordingSec}s / ${MAX_AUDIO_RECORD_SECONDS}s`
                    : `${toPersianDigits(recordingSec)} / ${toPersianDigits(MAX_AUDIO_RECORD_SECONDS)} ثانیه`}
                </span>
              </div>
            </div>
          ) : (
            /* Drag & Drop / File Picker Upload Zone */
            <label
              onDragOver={(e) => {
                e.preventDefault();
                if (!isRecording && !isUploading) setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDropFile}
              className="flex flex-col items-center justify-center text-center gap-2 px-4 py-5 rounded-xl border-2 border-dashed cursor-pointer transition-colors"
              style={{
                backgroundColor: isDragOver ? 'var(--hy-primary-soft)' : 'var(--hy-surface)',
                borderColor: isDragOver ? 'var(--hy-primary)' : 'var(--hy-border-strong)',
                color: 'var(--hy-text)',
              }}
            >
              {isUploading ? (
                <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--hy-primary)' }} />
              ) : (
                <FileAudio className="w-6 h-6" style={{ color: 'var(--hy-primary)' }} />
              )}
              <div className="text-xs font-semibold">
                {isUploading
                  ? isEn
                    ? 'Saving audio file...'
                    : 'در حال بررسی و ذخیره فایل صوتی...'
                  : isEn
                    ? 'Click to browse or drag & drop an audio file here'
                    : 'برای انتخاب فایل کلیک کنید یا فایل صوتی را اینجا بکشید و رها کنید'}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--hy-text-muted)' }}>
                {isEn
                  ? 'Supports MP3, M4A, WAV, OGG, AAC, WEBM · Max 5 MB'
                  : 'پشتیبانی از MP3، M4A، WAV، OGG، AAC، WEBM · حداکثر ۵ مگابایت'}
              </div>
              <input
                type="file"
                accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.webm,.opus,.flac,.amr"
                onChange={handleUploadAudio}
                className="hidden"
                disabled={isRecording || isUploading}
              />
            </label>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {inputTab === 'record' && (
              !isRecording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="hy-btn-danger flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'Record Voice' : 'شروع ضبط صدا'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="hy-btn-primary flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5 shrink-0" />
                  <span>{isEn ? 'Stop & Save' : 'توقف و ذخیره'}</span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => handlePreviewPlay(activeProfileKey)}
              disabled={isRecording || isUploading}
              className="hy-btn-soft flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {isPlayingActive ? <Square className="w-3.5 h-3.5 shrink-0" /> : <Play className="w-3.5 h-3.5 shrink-0" />}
              <span>
                {isPlayingActive
                  ? isEn
                    ? 'Stop Playback'
                    : 'توقف پخش'
                  : isEn
                    ? 'Preview Alert'
                    : 'پخش آزمایشی'}
              </span>
            </button>

            <label
              className="hy-hover-item inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'var(--hy-surface)',
                borderColor: 'var(--hy-border)',
                color: 'var(--hy-text)',
              }}
            >
              <Upload className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--hy-primary)' }} />
              <span>{isEn ? 'Choose File' : 'انتخاب فایل صوتی'}</span>
              <input
                type="file"
                accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.webm,.opus,.flac,.amr"
                onChange={handleUploadAudio}
                className="hidden"
                disabled={isRecording || isUploading}
              />
            </label>

            {activeClip && (
              <button
                type="button"
                onClick={() => handleDeleteClip(activeProfileKey)}
                disabled={isRecording || isUploading}
                className="hy-hover-item flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-xl border cursor-pointer disabled:opacity-50 whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--hy-danger-soft)',
                  borderColor: 'var(--hy-danger-border)',
                  color: 'var(--hy-danger-text)',
                }}
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'Delete' : 'حذف صدا'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Saved Custom Clips Quick List */}
        {savedClipsList.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--hy-text)' }}>
              <span>
                {isEn
                  ? `Saved Audio Alerts (${savedClipsList.length})`
                  : `صداهای ذخیره‌شده فعلی (${toPersianDigits(savedClipsList.length)})`}
              </span>
            </div>
            <div
              className="rounded-xl border divide-y max-h-40 overflow-y-auto"
              style={{
                backgroundColor: 'var(--hy-surface)',
                borderColor: 'var(--hy-border)',
              }}
            >
              {savedClipsList.map((clip) => {
                const isClipPlaying = playingProfileKey === clip.profileKey;
                const isClipInst = clip.profileKey.startsWith('inst');
                return (
                  <div
                    key={clip.profileKey}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--hy-border)' }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setScope(isClipInst ? 'installments' : 'bills');
                        if (clip.profileKey === 'bills_default' || clip.profileKey === 'installments_default') {
                          setSelectedItemId('');
                        } else if (clip.profileKey.startsWith('bill_')) {
                          setSelectedItemId(clip.profileKey.slice(5));
                        } else if (clip.profileKey.startsWith('inst_')) {
                          setSelectedItemId(clip.profileKey.slice(5));
                        }
                      }}
                      className="min-w-0 text-right flex-1 cursor-pointer hover:opacity-80"
                    >
                      <div className="font-semibold truncate" style={{ color: 'var(--hy-text)' }}>
                        {resolveClipLabel(clip)}
                      </div>
                      <div className="text-[11px] truncate tabular-nums" style={{ color: 'var(--hy-text-muted)' }}>
                        {isClipInst ? (isEn ? 'Installments' : 'اقساط') : isEn ? 'Utility Bills' : 'قبوض'} ·{' '}
                        {clip.sourceType === 'uploaded' ? (isEn ? 'File' : 'فایل') : isEn ? 'Recorded' : 'ضبط'} ·{' '}
                        {isEn ? `${clip.durationSec}s` : `${toPersianDigits(clip.durationSec)} ثانیه`}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePreviewPlay(clip.profileKey)}
                        className="hy-icon-btn p-1.5 rounded-lg cursor-pointer"
                        style={{ color: isClipPlaying ? 'var(--hy-primary)' : 'var(--hy-text-muted)' }}
                        title={isClipPlaying ? (isEn ? 'Stop' : 'توقف') : isEn ? 'Play' : 'پخش'}
                      >
                        {isClipPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClip(clip.profileKey)}
                        className="hy-icon-btn p-1.5 rounded-lg cursor-pointer"
                        style={{ color: 'var(--hy-danger-text)' }}
                        title={isEn ? 'Delete' : 'حذف'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Mode & Auto-Play Preferences */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            className="p-3.5 rounded-xl border space-y-2"
            style={{
              backgroundColor: 'var(--hy-surface)',
              borderColor: 'var(--hy-border)',
            }}
          >
            <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--hy-text)' }}>
              <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--hy-primary)' }} />
              <span>
                {scope === 'installments'
                  ? isEn
                    ? 'Installments Playback Mode'
                    : 'حالت پخش هشدار اقساط'
                  : isEn
                    ? 'Bills Playback Mode'
                    : 'حالت پخش هشدار قبوض'}
              </span>
            </div>
            <div className="hy-segmented w-full grid grid-cols-2">
              <button
                type="button"
                onClick={() => handleModeChange('custom')}
                className={`hy-segmented-btn cursor-pointer whitespace-nowrap ${
                  currentMode === 'custom' ? 'hy-segmented-btn-active' : ''
                }`}
              >
                {isEn ? 'Custom Audio' : 'صدای اختصاصی'}
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('chime')}
                className={`hy-segmented-btn cursor-pointer whitespace-nowrap ${
                  currentMode === 'chime' ? 'hy-segmented-btn-active' : ''
                }`}
              >
                {isEn ? 'System Chime' : 'زنگ استاندارد'}
              </button>
            </div>
          </div>

          <div
            className="p-3.5 rounded-xl border flex items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--hy-surface)',
              borderColor: 'var(--hy-border)',
            }}
          >
            <div>
              <div className="text-xs font-bold" style={{ color: 'var(--hy-text)' }}>
                {isEn ? 'Auto-play on due alerts' : 'پخش خودکار در زمان سررسید'}
              </div>
              <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: 'var(--hy-text-muted)' }}>
                {isEn
                  ? 'Play alert audio when due bills or installments are detected.'
                  : 'پخش خودکار صدا هنگام مشاهده هشدار سررسید قبض یا قسط.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.autoPlayOnDueLogin}
              onClick={handleToggleAutoPlay}
              className="w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0"
              style={{
                backgroundColor: config.autoPlayOnDueLogin
                  ? 'var(--hy-primary)'
                  : 'var(--hy-border-strong)',
              }}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  config.autoPlayOnDueLogin
                    ? isEn
                      ? 'translate-x-5'
                      : '-translate-x-5'
                    : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {statusMessage && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              statusMessage.type === 'success' ? 'hy-alert-success' : 'hy-alert-danger'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t" style={{ borderColor: 'var(--hy-border)' }}>
          <button
            type="button"
            onClick={handleClose}
            className="hy-btn-primary px-5 py-2 text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
          >
            {isEn ? 'Done' : 'بستن'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
