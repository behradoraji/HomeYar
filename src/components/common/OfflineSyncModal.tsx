import React, { useEffect, useState } from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  Clock,
  Trash2,
  ShieldCheck,
  Database,
  Cloud,
} from 'lucide-react';
import { Modal } from './Modal';
import {
  OfflineSyncSnapshot,
  syncPendingQueueNow,
  clearSyncedQueueHistory,
  setSimulatedOffline,
} from '../../services/offlineSyncService';
import {
  CloudSyncState,
  forceCloudResync,
  getCloudSyncState,
  subscribeToCloudSync,
} from '../../services/firebaseSyncService';
import {
  getAuthSession,
  getServerSyncStatus,
  subscribeToServerSync,
  pullServerSyncBundle,
  pushServerSyncBundle,
  ServerSyncStatus,
} from '../../services/storageService';
import { signInWithGoogleFirebase } from '../../firebase';
import { toPersianDigits } from '../../utils/formatters';

interface OfflineSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  snapshot: OfflineSyncSnapshot;
}

export const OfflineSyncModal: React.FC<OfflineSyncModalProps> = ({
  isOpen,
  onClose,
  snapshot,
}) => {
  const [cloud, setCloud] = useState<CloudSyncState>(() => getCloudSyncState());
  const [serverSync, setServerSync] = useState<ServerSyncStatus>(() => getServerSyncStatus());
  const authSession = getAuthSession();

  useEffect(() => {
    if (!isOpen) return;
    const unsubCloud = subscribeToCloudSync(setCloud);
    const unsubServer = subscribeToServerSync(setServerSync);
    return () => {
      unsubCloud();
      unsubServer();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const syncedCount = snapshot.queue.filter((q) => q.status === 'synced').length;
  const hasServerSyncSession = !cloud.firebaseUid && Boolean(authSession?.token);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="حافظه آفلاین و همگام‌سازی بین دستگاه‌ها"
      description="وضعیت همگام‌سازی ابری، اتصال بین دستگاه‌های کاربران عادی و صف تغییرات آفلاین"
      maxWidth="md"
    >
      <div className="space-y-4">
        {/* Shared Web + Android Cloud Sync or Standard Account Server Sync Status */}
        <div
          className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            cloud.firebaseUid || (hasServerSyncSession && serverSync.state !== 'error')
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
              : 'bg-sky-50/70 border-sky-200 text-sky-950'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Cloud className="w-4 h-4 shrink-0" />
              <span>
                {cloud.firebaseUid
                  ? `همگام‌سازی ابری گوگل فعال (${cloud.firebaseEmail || cloud.firebaseDisplayName || 'گوگل'})`
                  : hasServerSyncSession
                    ? 'همگام‌سازی حساب عادی بین دستگاه‌ها فعال است'
                    : 'همگام‌سازی ابری غیرفعال'}
              </span>
            </div>
            <p className="text-[11px] opacity-85 leading-relaxed">
              {cloud.firebaseUid
                ? `${toPersianDigits(cloud.syncedHomesCount)} ملک در پایگاه‌داده ابری مشترک متصل است و در وب و اپ زنده همگام می‌شود.`
                : hasServerSyncSession
                  ? `حساب «${authSession?.name}» (${serverSync.homesCount > 0 ? `${toPersianDigits(serverSync.homesCount)} خانه همگام‌شده` : 'آماده همگام‌سازی'}) به‌صورت خودکار با سایر دستگاه‌های اعضای خانه همگام می‌شود.`
                  : 'برای اشتراک‌گذاری زنده داده‌ها بین دستگاه‌های مختلف، وارد حساب کاربری شوید یا حساب گوگل را متصل کنید.'}
            </p>
            {hasServerSyncSession && serverSync.lastSyncedAt && (
              <div className="text-[10px] opacity-75">
                آخرین همگام‌سازی سرور:{' '}
                {new Date(serverSync.lastSyncedAt).toLocaleTimeString('fa-IR', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            )}
          </div>
          {cloud.firebaseUid ? (
            <button
              type="button"
              disabled={cloud.isSyncing}
              onClick={() => void forceCloudResync()}
              className="hy-btn-success px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
            >
              {cloud.isSyncing ? 'در حال همگام‌سازی...' : 'بروزرسانی ابری'}
            </button>
          ) : hasServerSyncSession ? (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={serverSync.state === 'syncing' || !snapshot.isOnline}
                onClick={async () => {
                  await pullServerSyncBundle();
                  await pushServerSyncBundle();
                }}
                className="hy-btn-success px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {serverSync.state === 'syncing' ? 'در حال همگام‌سازی...' : 'همگام‌سازی بین دستگاه‌ها'}
              </button>
              <button
                type="button"
                onClick={() => void signInWithGoogleFirebase()}
                className="hy-btn-info px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer"
              >
                اتصال گوگل
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogleFirebase()}
              className="hy-btn-info px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
            >
              اتصال حساب گوگل
            </button>
          )}
        </div>

        {/* Connection & Service Worker Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div
            className={`p-3.5 rounded-xl border ${
              snapshot.isOnline
                ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              {snapshot.isOnline ? (
                <Wifi className="w-4 h-4 text-emerald-700" />
              ) : (
                <WifiOff className="w-4 h-4 text-amber-800" />
              )}
              <span>{snapshot.isOnline ? 'متصل به اینترنت (آنلاین)' : 'حالت آفلاین فعال'}</span>
            </div>
            <p className="text-[11px] opacity-85 mt-1">
              {snapshot.isOnline
                ? 'تغییرات بلافاصله ذخیره و با سرور همگام می‌شوند.'
                : 'اطلاعات از LocalStorage نمایش داده شده و تغییرات صف‌بندی می‌شوند.'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-muted)] text-[var(--hy-text)]">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Database className="w-4 h-4 text-[var(--hy-primary)]" />
              <span>Service Worker و کش آفلاین</span>
            </div>
            <p className="text-[11px] text-[var(--hy-text-muted)] mt-1">
              {snapshot.swControlling
                ? 'فعال و آماده سرویس‌دهی بدون اینترنت ✓'
                : snapshot.swRegistered
                  ? 'ثبت شده — در بارگذاری بعدی کنترل کش فعال می‌شود'
                  : 'حافظه محلی LocalStorage فعال است'}
            </p>
            {snapshot.lastSyncedAt && (
              <div className="text-[10px] text-[var(--hy-text-subtle)] mt-1">
                آخرین همگام‌سازی: {snapshot.lastSyncedAt}
              </div>
            )}
          </div>
        </div>

        {/* Offline Mode Simulation Toggle for testing */}
        <div className="p-3 rounded-xl border border-[var(--hy-border)] bg-[var(--hy-surface-elevated)] flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[var(--hy-text)]">حالت آفلاین آزمایشی (تست صف همگام‌سازی)</div>
            <div className="text-[11px] text-[var(--hy-text-muted)]">
              با فعال کردن این گزینه می‌توانید ثبت تغییرات در صف آفلاین و همگام‌سازی پس از اتصال را آزمایش کنید.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSimulatedOffline(!snapshot.isSimulatedOffline)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
              snapshot.isSimulatedOffline
                ? 'hy-btn-primary'
                : 'bg-[var(--hy-surface-muted)] text-[var(--hy-text)] hover:opacity-90'
            }`}
          >
            {snapshot.isSimulatedOffline ? 'بازگشت به آنلاین' : 'قطع اتصال آزمایشی'}
          </button>
        </div>

        {/* Queue Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-xs font-bold text-[var(--hy-text)]">
            صف تغییرات همگام‌سازی ({toPersianDigits(snapshot.pendingCount)} در انتظار ·{' '}
            {toPersianDigits(syncedCount)} همگام‌شده)
          </div>
          <div className="flex items-center gap-2">
            {syncedCount > 0 && (
              <button
                type="button"
                onClick={clearSyncedQueueHistory}
                className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[var(--hy-text-muted)] bg-[var(--hy-surface-muted)] hover:text-[var(--hy-text)] rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>پاکسازی همگام‌شده‌ها</span>
              </button>
            )}
            <button
              type="button"
              disabled={!snapshot.isOnline || snapshot.pendingCount === 0 || snapshot.isSyncing}
              onClick={() => void syncPendingQueueNow()}
              className="hy-btn-primary flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50 rounded-xl cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${snapshot.isSyncing ? 'animate-spin' : ''}`} />
              <span>{snapshot.isSyncing ? 'در حال همگام‌سازی...' : 'همگام‌سازی فوری صف'}</span>
            </button>
          </div>
        </div>

        {/* Queue List */}
        <div className="max-h-60 overflow-y-auto space-y-2 border border-[var(--hy-border)] rounded-xl p-2.5 bg-[var(--hy-surface-muted)]">
          {snapshot.queue.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--hy-text-subtle)] space-y-1">
              <ShieldCheck className="w-7 h-7 text-emerald-500 mx-auto" />
              <div>همه داده‌های خانه ذخیره و به‌روز هستند. صف تغییر معوقه‌ای وجود ندارد.</div>
            </div>
          ) : (
            snapshot.queue.map((item) => (
              <div
                key={item.id}
                className="p-2.5 rounded-lg bg-[var(--hy-surface-elevated)] border border-[var(--hy-border)] flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.status === 'pending' ? (
                    <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--hy-text)] truncate">{item.label}</div>
                    <div className="text-[10px] text-[var(--hy-text-subtle)]">
                      بخش: {item.entity} · ثبت در {item.createdAtFa}
                    </div>
                  </div>
                </div>

                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                    item.status === 'pending'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {item.status === 'pending' ? 'در صف همگام‌سازی' : `همگام شد (${item.syncedAt || '✓'})`}
                </span>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end pt-2 border-t border-[var(--hy-border)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[var(--hy-text)] bg-[var(--hy-surface-muted)] rounded-lg cursor-pointer"
          >
            بستن
          </button>
        </div>
      </div>
    </Modal>
  );
};
