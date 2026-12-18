import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Modal } from './Modal';
import { AppLanguage } from '../../types';
import { isEmbeddedIframe } from '../../services/storageService';
import {
  Camera,
  Check,
  ExternalLink,
  Loader2,
  RefreshCw,
  RotateCcw,
  Upload,
  AlertTriangle,
} from 'lucide-react';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
  title?: string;
  description?: string;
  defaultFacingMode?: 'environment' | 'user';
  language?: AppLanguage;
  onFallbackUpload?: () => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  title,
  description,
  defaultFacingMode = 'environment',
  language = 'fa',
  onFallbackUpload,
}) => {
  const isEn = language === 'en';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(defaultFacingMode);
  const [isStarting, setIsStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [blockedInIframe, setBlockedInIframe] = useState(false);
  const [capturedDataUrl, setCapturedDataUrl] = useState<string | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      try {
        streamRef.current.getTracks().forEach((track) => track.stop());
      } catch {
        // Ignore stop errors
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCameraStream = useCallback(
    async (requestedFacing: 'environment' | 'user') => {
      stopCameraStream();
      setCameraError(null);
      setBlockedInIframe(false);
      setIsStarting(true);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setIsStarting(false);
        setCameraError(
          isEn
            ? 'Live camera access is not supported in this browser context.'
            : 'دسترسی مستقیم به دوربین در این مرورگر پشتیبانی نمی‌شود یا در حالت ناامن است.'
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          // Fallback to any available video device
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err: any) {
        const errName = String(err?.name || '').toLowerCase();
        const embedded = isEmbeddedIframe();
        if (errName.includes('notallowed') || errName.includes('permission')) {
          setBlockedInIframe(embedded);
          setCameraError(
            embedded
              ? isEn
                ? 'Camera access is blocked inside the embedded preview frame. Open in a standalone tab or choose an image file.'
                : 'دسترسی دوربین داخل پنجره پیش‌نمایش محدود شده است. می‌توانید برنامه را در تب مستقل باز کنید یا تصویر را انتخاب نمایید.'
              : isEn
                ? 'Camera permission was denied. Please allow camera access in browser settings.'
                : 'اجازه دسترسی به دوربین داده نشد. لطفاً دسترسی دوربین را در مرورگر فعال کنید.'
          );
        } else if (errName.includes('notfound') || errName.includes('devicesnotfound')) {
          setCameraError(
            isEn
              ? 'No camera device was detected on this system.'
              : 'دوربینی روی این دستگاه شناسایی نشد.'
          );
        } else {
          setCameraError(
            isEn
              ? 'Could not start the camera stream. Another app may be using it.'
              : 'راه‌اندازی دوربین با خطا مواجه شد. مطمئن شوید دوربین توسط برنامه دیگری اشغال نیست.'
          );
        }
      } finally {
        setIsStarting(false);
      }
    },
    [isEn, stopCameraStream]
  );

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      setCapturedDataUrl(null);
      setCameraError(null);
      return;
    }

    setFacingMode(defaultFacingMode);
    setCapturedDataUrl(null);
    void startCameraStream(defaultFacingMode);

    return () => {
      stopCameraStream();
    };
  }, [isOpen, defaultFacingMode, startCameraStream, stopCameraStream]);

  const handleToggleCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    setCapturedDataUrl(null);
    void startCameraStream(next);
  };

  const handleTakeSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    setCapturedDataUrl(dataUrl);
    stopCameraStream();
  };

  const handleRetake = () => {
    setCapturedDataUrl(null);
    void startCameraStream(facingMode);
  };

  const handleConfirmPhoto = () => {
    if (!capturedDataUrl) return;
    const result = capturedDataUrl;
    stopCameraStream();
    onCapture(result);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        stopCameraStream();
        onClose();
      }}
      title={title || (isEn ? 'Live Camera Scan' : 'عکسبرداری و اسکن زنده با دوربین')}
      description={
        description ||
        (isEn
          ? 'Position the document, receipt, or barcode cleanly inside the frame'
          : 'فاکتور، بارکد قبض یا سند را در کادر دوربین قرار دهید و عکس بگیرید')
      }
      maxWidth="lg"
      zIndexClass="z-[70]"
    >
      <div className="space-y-4">
        <div className="relative rounded-2xl overflow-hidden border border-[var(--hy-border-strong)] bg-black aspect-[4/3] flex items-center justify-center">
          {capturedDataUrl ? (
            <img
              src={capturedDataUrl}
              alt={isEn ? 'Captured preview' : 'پیش‌نمایش عکس گرفته‌شده'}
              className="w-full h-full object-contain bg-black"
            />
          ) : cameraError ? (
            <div className="p-5 text-center space-y-3 max-w-sm">
              <div className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center bg-rose-500/20 text-rose-300">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <p className="text-xs text-white/90 leading-relaxed">{cameraError}</p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {blockedInIframe && (
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hy-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Open in New Tab' : 'باز کردن در تب مستقل'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void startCameraStream(facingMode)}
                  className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Retry Camera' : 'تلاش مجدد دوربین'}</span>
                </button>
                {onFallbackUpload && (
                  <button
                    type="button"
                    onClick={() => {
                      stopCameraStream();
                      onClose();
                      onFallbackUpload();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white text-slate-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Choose File Instead' : 'انتخاب از گالری / فایل'}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
              />
              {/* Subtle framing guide */}
              <div className="pointer-events-none absolute inset-5 border-2 border-dashed border-white/40 rounded-2xl" />
              {isStarting && (
                <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-2 text-white text-xs">
                  <Loader2 className="w-6 h-6 animate-spin" />
                  <span>{isEn ? 'Starting camera...' : 'در حال راه‌اندازی دوربین...'}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Camera Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {!capturedDataUrl && !cameraError && (
              <button
                type="button"
                onClick={handleToggleCamera}
                disabled={isStarting}
                className="hy-btn-neutral px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  {facingMode === 'environment'
                    ? isEn
                      ? 'Front Camera'
                      : 'دوربین سلفی'
                    : isEn
                      ? 'Rear Camera'
                      : 'دوربین پشت'}
                </span>
              </button>
            )}
            {onFallbackUpload && !capturedDataUrl && !cameraError && (
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  onClose();
                  onFallbackUpload();
                }}
                className="hy-btn-neutral px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isEn ? 'Pick File' : 'انتخاب فایل'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 mr-auto">
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                onClose();
              }}
              className="hy-btn-neutral px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            >
              {isEn ? 'Cancel' : 'انصراف'}
            </button>

            {capturedDataUrl ? (
              <>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="hy-btn-neutral px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Retake' : 'عکس مجدد'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPhoto}
                  className="hy-btn-primary px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{isEn ? 'Use Photo' : 'تایید و استفاده از عکس'}</span>
                </button>
              </>
            ) : (
              !cameraError && (
                <button
                  type="button"
                  onClick={handleTakeSnapshot}
                  disabled={isStarting}
                  className="hy-btn-primary px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  <span>{isEn ? 'Take Photo' : 'گرفتن عکس'}</span>
                </button>
              )
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
