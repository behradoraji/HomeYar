import express from 'express';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import nodemailer from 'nodemailer';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '15mb' }));

// CORS headers for Web & Capacitor Android (https://localhost / capacitor://localhost)
const ALLOWED_CORS_ORIGINS = new Set<string>([
  'http://localhost:3000',
  'https://localhost:3000',
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
  'ionic://localhost',
]);
if (process.env.APP_URL) {
  try {
    ALLOWED_CORS_ORIGINS.add(new URL(process.env.APP_URL).origin);
  } catch {
    // Ignore malformed APP_URL
  }
}

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Firebase-Id-Token');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

const sanitizeErrorForLog = (err: unknown): string => {
  const e = err as any;
  const raw = String(e?.message || e || 'Unknown error');
  const redacted = raw
    .replace(/AIza[0-9A-Za-z_\-]{20,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer [REDACTED]')
    .replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]');
  const status = e?.status || e?.code;
  const name = e?.name || 'Error';
  return status ? `${name} (${status}): ${redacted.slice(0, 240)}` : `${name}: ${redacted.slice(0, 240)}`;
};

const logServerErrorSafe = (scope: string, err: unknown) => {
  console.error(`[${scope}]`, sanitizeErrorForLog(err));
};

// Initialize GoogleGenAI SDK safely
let ai: GoogleGenAI | null = null;
let ttsAi: GoogleGenAI | null = null;
if (process.env.GEMINI_API_KEY) {
  try {
    ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    ttsAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  } catch (err) {
    logServerErrorSafe('GoogleGenAI Init', err);
  }
}

const isTransientGeminiError = (err: any): boolean => {
  const status = Number(err?.status || err?.code || 0);
  if (status === 408 || status === 429 || (status >= 500 && status < 600)) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('abort') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('fetch failed') ||
    msg.includes('network') ||
    msg.includes('unavailable') ||
    msg.includes('deadline')
  );
};

const getGeminiErrorStatusAndMessage = (err: any): { status: number; message: string } => {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || err || '').toLowerCase();
  if (status === 403 || msg.includes('permission_denied') || msg.includes('api_key_invalid')) {
    return {
      status: 403,
      message: 'دسترسی به سرویس هوش مصنوعی معتبر نیست. لطفاً کلید API را در تنظیمات بررسی کنید.',
    };
  }
  if (status === 429 || msg.includes('resource_exhausted')) {
    return {
      status: 429,
      message: 'سهمیه موقت سرویس هوش مصنوعی پر شده است. لطفاً چند لحظه دیگر دوباره تلاش کنید.',
    };
  }
  if (status === 404 || msg.includes('not_found')) {
    return {
      status: 502,
      message: 'مدل هوش مصنوعی در دسترس نیست. لطفاً مجدداً امتحان کنید.',
    };
  }
  if (msg.includes('timeout') || msg.includes('abort') || status === 408 || status === 504) {
    return {
      status: 504,
      message: 'پاسخ‌گویی سرویس هوش مصنوعی بیش از حد معمول طول کشید. لطفاً دوباره امتحان کنید.',
    };
  }
  return {
    status: 502,
    message: 'سرویس هوش مصنوعی موقتاً در دسترس نیست. لطفاً لحظاتی بعد دوباره تلاش کنید.',
  };
};

const generateContentSingleAttempt = async (
  client: GoogleGenAI,
  params: {
    model: string;
    contents: any;
    config?: Record<string, any>;
    timeoutMs: number;
  }
) => {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`Gemini request timed out after ${params.timeoutMs}ms`));
  }, params.timeoutMs);
  try {
    return await client.models.generateContent({
      model: params.model,
      contents: params.contents,
      config: {
        ...(params.config || {}),
        abortSignal: controller.signal,
      },
    });
  } finally {
    clearTimeout(timer);
  }
};

const generateContentResilient = async (
  client: GoogleGenAI,
  options: {
    primaryModel?: string;
    fallbackModel?: string;
    contents: any;
    config?: Record<string, any>;
    primaryTimeoutMs?: number;
    fallbackTimeoutMs?: number;
  }
) => {
  const primaryModel = options.primaryModel || 'gemini-4-hydrogen';
  const fallbackModel = options.fallbackModel || 'gemini-3.5-flash-lite';
  const primaryTimeoutMs = options.primaryTimeoutMs ?? 20000;
  const fallbackTimeoutMs = options.fallbackTimeoutMs ?? 20000;

  try {
    return await generateContentSingleAttempt(client, {
      model: primaryModel,
      contents: options.contents,
      config: options.config,
      timeoutMs: primaryTimeoutMs,
    });
  } catch (primaryErr: any) {
    if (!fallbackModel || fallbackModel === primaryModel || !isTransientGeminiError(primaryErr)) {
      throw primaryErr;
    }
    const fallbackConfig = { ...(options.config || {}) };
    if (fallbackModel === 'gemini-3.5-flash-lite') {
      delete fallbackConfig.thinkingConfig;
    }
    return await generateContentSingleAttempt(client, {
      model: fallbackModel,
      contents: options.contents,
      config: fallbackConfig,
      timeoutMs: fallbackTimeoutMs,
    });
  }
};

const clipText = (val: unknown, maxLen = 100): string => {
  if (val === null || val === undefined) return '';
  const s = String(val).replace(/\s+/g, ' ').trim();
  return s.length > maxLen ? `${s.slice(0, maxLen)}…` : s;
};

const compactAssistantHomeContext = (rawCtx: Record<string, any>) => {
  const ctx = rawCtx && typeof rawCtx === 'object' ? rawCtx : {};
  const mapList = <T>(arr: any, limit: number, mapper: (item: any) => T): T[] =>
    Array.isArray(arr) ? arr.slice(0, limit).map(mapper) : [];

  return {
    homeName: clipText(ctx.homeName, 60),
    city: clipText(ctx.city, 40),
    homeType: clipText(ctx.homeType, 30),
    membersCount: Number(ctx.membersCount) || 0,
    memberNames: mapList(ctx.memberNames, 10, (n) => clipText(n, 40)),
    assets: mapList(ctx.assets, 15, (a) => ({
      name: clipText(a?.name, 50),
      brand: clipText(a?.brand, 30),
      model: clipText(a?.model, 30),
      room: clipText(a?.room, 30),
      status: clipText(a?.status, 20),
      warrantyExpiryDate: clipText(a?.warrantyExpiryDate, 20),
    })),
    expiringWarranties: mapList(ctx.expiringWarranties, 8, (w) => ({
      name: clipText(w?.name, 50),
      brand: clipText(w?.brand, 30),
      warrantyExpiryDate: clipText(w?.warrantyExpiryDate, 20),
      daysLeft: w?.daysLeft ?? null,
    })),
    activeRepairs: mapList(ctx.activeRepairs, 10, (r) => ({
      title: clipText(r?.title, 60),
      priority: r?.priority,
      status: r?.status,
    })),
    dueSchedules: mapList(ctx.dueSchedules, 8, (s) => ({
      title: clipText(s?.title, 50),
      assetName: clipText(s?.assetName, 40),
      nextDueDate: clipText(s?.nextDueDate, 20),
    })),
    unpaidBills: mapList(ctx.unpaidBills, 10, (b) => ({
      title: clipText(b?.title, 50),
      amount: Number(b?.amount) || 0,
      dueDate: clipText(b?.dueDate, 20),
      status: b?.status,
    })),
    lowStockItems: mapList(ctx.lowStockItems, 12, (i) => ({
      title: clipText(i?.title, 40),
      quantity: i?.quantity,
      minThreshold: i?.minThreshold,
      unit: clipText(i?.unit, 20),
    })),
    pendingShopping: mapList(ctx.pendingShopping, 12, (s) => ({
      title: clipText(s?.title, 40),
      quantity: s?.quantity,
      unit: clipText(s?.unit, 20),
    })),
    openTasks: mapList(ctx.openTasks, 12, (t) => ({
      title: clipText(t?.title, 50),
      dueDate: clipText(t?.dueDate, 20),
      priority: t?.priority,
      assignedTo: clipText(t?.assignedTo, 30),
    })),
    installments: mapList(ctx.installments, 8, (i) => ({
      title: clipText(i?.title, 50),
      installmentAmount: Number(i?.installmentAmount) || 0,
      paidInstallments: i?.paidInstallments,
      totalInstallments: i?.totalInstallments,
      nextDueDate: clipText(i?.nextDueDate, 20),
    })),
    vehicles: mapList(ctx.vehicles, 6, (v) => ({
      name: clipText(v?.name, 40),
      brand: clipText(v?.brand, 30),
      model: clipText(v?.model, 30),
      plateNumber: clipText(v?.plateNumber, 25),
      currentMileageKm: v?.currentMileageKm,
      nextOilChangeKm: v?.nextOilChangeKm,
      thirdPartyInsuranceExpiry: clipText(v?.thirdPartyInsuranceExpiry, 20),
      technicalInspectionExpiry: clipText(v?.technicalInspectionExpiry, 20),
    })),
    upcomingReminders: mapList(ctx.upcomingReminders, 10, (r) => ({
      title: clipText(r?.title, 50),
      dueDate: clipText(r?.dueDate, 20),
      urgency: r?.urgency,
      type: r?.type,
    })),
    recurringTemplates: mapList(ctx.recurringTemplates, 10, (r) => ({
      title: clipText(r?.title, 50),
      kind: r?.kind,
      amount: Number(r?.amount) || 0,
      dayOfMonth: r?.dayOfMonth,
    })),
    documentsCount: Number(ctx.documentsCount) || 0,
    nextMonthForecast: ctx.nextMonthForecast || null,
    budgetSummary: ctx.budgetSummary || null,
  };
};

// Health check (strictly minimal — no internal details, keys, or capability flags)
app.get('/api/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ status: 'ok' });
});

// Offline Sync Queue Endpoint
interface SyncedRecord {
  id: string;
  entity: string;
  action: string;
  label: string;
  createdAt: string;
  syncedAt: string;
}
const syncedMutationLog: SyncedRecord[] = [];
let lastServerSyncAt: string | null = null;

app.get('/api/sync/status', (_req, res) => {
  res.json({
    status: 'ok',
    lastSyncAt: lastServerSyncAt,
    totalSyncedEvents: syncedMutationLog.length,
  });
});

app.post('/api/sync', (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 100) : [];
    const now = new Date().toISOString();
    items.forEach((item: { id?: string; entity?: string; action?: string; label?: string; createdAt?: string }) => {
      if (item && item.id && !syncedMutationLog.some((existing) => existing.id === item.id)) {
        syncedMutationLog.unshift({
          id: String(item.id).slice(0, 128),
          entity: String(item.entity || 'homeyar_data').slice(0, 80),
          action: String(item.action || 'update').slice(0, 32),
          label: String(item.label || 'تغییر محلی').slice(0, 160),
          createdAt: String(item.createdAt || now).slice(0, 40),
          syncedAt: now,
        });
      }
    });
    if (syncedMutationLog.length > 200) {
      syncedMutationLog.length = 200;
    }
    lastServerSyncAt = now;
    res.json({
      success: true,
      syncedCount: items.length,
      serverTimestamp: now,
    });
  } catch (err: any) {
    console.error('Sync processing failed:', err);
    res.status(500).json({ error: 'Sync processing failed' });
  }
});

// Data directory & token helpers (used across auth, notifications, invites, and multi-device sync)
interface ServerUserRecord {
  id: string;
  name: string;
  username: string;
  identifier: string;
  email?: string;
  phone?: string;
  passwordHash: string;
  language: 'fa' | 'en';
  createdAt: string;
}

interface ServerInviteRecord {
  code: string;
  homeId: string;
  homeName: string;
  role: 'owner' | 'admin' | 'member' | 'guest';
  relation: string;
  invitedName?: string;
  createdByName: string;
  createdByUserId?: string;
  createdAt: string;
  redeemedCount: number;
}

interface ServerHomeBundleRecord {
  homeId: string;
  ownerUserId: string;
  allowedUserIds: string[];
  allowedIdentifiers: string[];
  home: Record<string, any>;
  members: Array<Record<string, any>>;
  dataByCollection: Record<string, any>;
  updatedAt: string;
  updatedByUserId: string;
}

const DATA_DIR = path.resolve(__dirname, '.data');
const AUTH_USERS_FILE = path.join(DATA_DIR, 'auth-users.json');
const INVITES_FILE = path.join(DATA_DIR, 'invites.json');
const HOME_SYNC_FILE = path.join(DATA_DIR, 'home-sync-store.json');
const SESSION_SECRET_FILE = path.join(DATA_DIR, '.session-secret');

const ensureDataDir = () => {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
};

const getServerAuthSecret = (): string => {
  if (process.env.AUTH_TOKEN_SECRET && process.env.AUTH_TOKEN_SECRET.trim().length >= 16) {
    return process.env.AUTH_TOKEN_SECRET.trim();
  }
  ensureDataDir();
  if (fs.existsSync(SESSION_SECRET_FILE)) {
    const existing = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600 });
  return generated;
};

const SERVER_AUTH_SECRET = getServerAuthSecret();

const loadPersistedUsers = (): ServerUserRecord[] => {
  try {
    if (!fs.existsSync(AUTH_USERS_FILE)) return [];
    const raw = fs.readFileSync(AUTH_USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const savePersistedUsers = (users: ServerUserRecord[]) => {
  try {
    ensureDataDir();
    fs.writeFileSync(AUTH_USERS_FILE, JSON.stringify(users, null, 2), { mode: 0o600 });
  } catch (err) {
    console.error('Failed to persist auth users store:', err);
  }
};

const loadPersistedInvites = (): Map<string, ServerInviteRecord> => {
  const map = new Map<string, ServerInviteRecord>();
  try {
    if (!fs.existsSync(INVITES_FILE)) return map;
    const raw = fs.readFileSync(INVITES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      parsed.forEach((item: ServerInviteRecord) => {
        if (item && item.code) {
          map.set(item.code, item);
        }
      });
    }
  } catch {
    // Ignore corrupt invite file
  }
  return map;
};

const savePersistedInvites = (invites: Map<string, ServerInviteRecord>) => {
  try {
    ensureDataDir();
    fs.writeFileSync(INVITES_FILE, JSON.stringify(Array.from(invites.values()), null, 2), { mode: 0o600 });
  } catch (err) {
    console.error('Failed to persist invites store:', err);
  }
};

const loadPersistedHomeSyncStore = (): Record<string, ServerHomeBundleRecord> => {
  try {
    if (!fs.existsSync(HOME_SYNC_FILE)) return {};
    const raw = fs.readFileSync(HOME_SYNC_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const savePersistedHomeSyncStore = (store: Record<string, ServerHomeBundleRecord>) => {
  try {
    ensureDataDir();
    fs.writeFileSync(HOME_SYNC_FILE, JSON.stringify(store, null, 2), { mode: 0o600 });
  } catch (err) {
    console.error('Failed to persist home sync store:', err);
  }
};

const serverUsers: ServerUserRecord[] = loadPersistedUsers();
const serverInvites: Map<string, ServerInviteRecord> = loadPersistedInvites();
const homeSyncStore: Record<string, ServerHomeBundleRecord> = loadPersistedHomeSyncStore();

const verifyTokenString = (
  tokenRaw: string
): { userId: string; username: string; email?: string } | null => {
  const token = tokenRaw.trim();
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SERVER_AUTH_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.sub || !parsed?.exp || Date.now() > Number(parsed.exp)) {
      return null;
    }
    return {
      userId: String(parsed.sub),
      username: String(parsed.username || ''),
      email: typeof parsed.email === 'string' && parsed.email.includes('@') ? parsed.email : undefined,
    };
  } catch {
    return null;
  }
};

const verifyBearerSession = (
  req: express.Request
): { userId: string; username: string; email?: string } | null => {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  return verifyTokenString(authHeader.slice(7));
};

const verifyRequestSession = (
  req: express.Request
): { userId: string; username: string; email?: string } | null => {
  const fromHeader = verifyBearerSession(req);
  if (fromHeader) return fromHeader;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  return queryToken ? verifyTokenString(queryToken) : null;
};

const collectIdentifiersForSession = (session: {
  userId: string;
  username: string;
  email?: string;
}): string[] => {
  const set = new Set<string>();
  const cleanId = (val?: string) => {
    const v = String(val || '').trim().toLowerCase();
    if (v) set.add(v);
  };
  cleanId(session.userId);
  cleanId(session.username);
  cleanId(session.email);
  const userRecord = serverUsers.find((u) => u.id === session.userId || u.username === session.username);
  if (userRecord) {
    cleanId(userRecord.id);
    cleanId(userRecord.username);
    cleanId(userRecord.identifier);
    cleanId(userRecord.email);
    cleanId(userRecord.phone);
  }
  return Array.from(set);
};

const userCanAccessServerHome = (
  homeId: string,
  session: { userId: string; username: string; email?: string }
): boolean => {
  const bundle = homeSyncStore[homeId];
  if (!bundle) {
    return false;
  }
  if (bundle.ownerUserId === session.userId) return true;
  if (Array.isArray(bundle.allowedUserIds) && bundle.allowedUserIds.includes(session.userId)) return true;
  const sessionIds = collectIdentifiersForSession(session);
  if (
    Array.isArray(bundle.allowedIdentifiers) &&
    bundle.allowedIdentifiers.some((id) => sessionIds.includes(String(id).toLowerCase()))
  ) {
    return true;
  }
  if (Array.isArray(bundle.members)) {
    return bundle.members.some((m: any) => {
      if (!m || typeof m !== 'object') return false;
      const candidates = [m.uid, m.userId, m.id, m.username, m.identifier, m.email, m.phone]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(Boolean);
      return candidates.some((c) => sessionIds.includes(c));
    });
  }
  return false;
};

const isServerHomeAdminOrOwner = (
  homeId: string,
  session: { userId: string; username: string; email?: string }
): boolean => {
  const bundle = homeSyncStore[homeId];
  if (!bundle) {
    return false;
  }
  const sessionIds = collectIdentifiersForSession(session);
  if (bundle.ownerUserId === session.userId) return true;
  if (
    bundle.home?.ownerId &&
    sessionIds.includes(String(bundle.home.ownerId).trim().toLowerCase())
  ) {
    return true;
  }
  if (Array.isArray(bundle.members)) {
    const matched = bundle.members.find((m: any) => {
      if (!m || typeof m !== 'object') return false;
      const candidates = [m.uid, m.userId, m.id, m.username, m.identifier, m.email, m.phone]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(Boolean);
      return candidates.some((c) => sessionIds.includes(c));
    });
    if (matched) {
      return matched.role === 'owner' || matched.role === 'admin';
    }
  }
  return false;
};

// Firebase Web/Android Home Access Verification (Default-Deny) + AI Governance Store
const loadFirebaseAppletConfig = (): { apiKey?: string; projectId?: string; firestoreDatabaseId?: string } | null => {
  try {
    const candidateCfgPaths = [
      path.resolve(__dirname, 'firebase-applet-config.json'),
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
    ];
    const foundPath = candidateCfgPaths.find((p) => fs.existsSync(p));
    if (!foundPath) return null;
    return JSON.parse(fs.readFileSync(foundPath, 'utf8'));
  } catch {
    return null;
  }
};

const firebaseTokenUidCache = new Map<string, { uid: string; email?: string; expiresAt: number }>();
const firestoreHomeAclCache = new Map<string, { allowed: boolean; isAdmin: boolean; expiresAt: number }>();

const verifyFirebaseIdTokenIdentity = async (
  firebaseIdToken: string
): Promise<{ uid: string; email?: string } | null> => {
  const token = firebaseIdToken.trim();
  if (!token || token.length < 32) return null;
  const tokenDigest = crypto.createHash('sha256').update(token).digest('hex');
  const cached = firebaseTokenUidCache.get(tokenDigest);
  if (cached && cached.expiresAt > Date.now()) {
    return { uid: cached.uid, email: cached.email };
  }

  const firebaseCfg = loadFirebaseAppletConfig();
  const apiKey = String(firebaseCfg?.apiKey || '');
  if (!apiKey) return null;

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!lookupRes.ok) return null;
    const data = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string }>;
    };
    const fbUser = data?.users?.[0];
    if (!fbUser?.localId) return null;
    firebaseTokenUidCache.set(tokenDigest, {
      uid: fbUser.localId,
      email: fbUser.email?.toLowerCase(),
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
    if (firebaseTokenUidCache.size > 500) {
      const oldestKey = firebaseTokenUidCache.keys().next().value;
      if (oldestKey) firebaseTokenUidCache.delete(oldestKey);
    }
    return { uid: fbUser.localId, email: fbUser.email?.toLowerCase() };
  } catch {
    return null;
  }
};

const verifyHomeAccess = async (
  homeId: string,
  session: { userId: string; username: string; email?: string },
  firebaseIdToken?: string
): Promise<{ allowed: boolean; isAdmin: boolean }> => {
  const cleanHomeId = String(homeId || '').trim();
  if (!cleanHomeId || !/^[a-zA-Z0-9_\-]{1,128}$/.test(cleanHomeId)) {
    return { allowed: false, isAdmin: false };
  }

  // 1. Check server-synced home store first
  if (homeSyncStore[cleanHomeId]) {
    if (userCanAccessServerHome(cleanHomeId, session)) {
      return {
        allowed: true,
        isAdmin: isServerHomeAdminOrOwner(cleanHomeId, session),
      };
    }
  }

  // 2. Verify Firestore home membership via caller's verified Firebase ID token
  const rawFbToken = String(firebaseIdToken || '').trim();
  if (!rawFbToken) {
    return { allowed: false, isAdmin: false };
  }

  const fbCacheKey = `${session.userId}::${cleanHomeId}`;
  const cachedAcl = firestoreHomeAclCache.get(fbCacheKey);
  if (cachedAcl && cachedAcl.expiresAt > Date.now()) {
    return { allowed: cachedAcl.allowed, isAdmin: cachedAcl.isAdmin };
  }

  const fbIdentity = await verifyFirebaseIdTokenIdentity(rawFbToken);
  if (!fbIdentity || fbIdentity.uid !== session.userId) {
    return { allowed: false, isAdmin: false };
  }

  const firebaseCfg = loadFirebaseAppletConfig();
  const projectId = String(firebaseCfg?.projectId || '');
  const databaseId = String(firebaseCfg?.firestoreDatabaseId || '(default)');
  if (!projectId) {
    return { allowed: false, isAdmin: false };
  }

  try {
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/homes/${encodeURIComponent(cleanHomeId)}`;
    const docRes = await fetch(docUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${rawFbToken}` },
      signal: AbortSignal.timeout(6000),
    });
    if (!docRes.ok) {
      firestoreHomeAclCache.set(fbCacheKey, {
        allowed: false,
        isAdmin: false,
        expiresAt: Date.now() + 15 * 1000,
      });
      return { allowed: false, isAdmin: false };
    }
    const docJson = (await docRes.json()) as {
      fields?: {
        ownerId?: { stringValue?: string };
        memberUids?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        adminUids?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
      };
    };
    const fields = docJson?.fields || {};
    const ownerId = String(fields.ownerId?.stringValue || '');
    const memberUids = Array.isArray(fields.memberUids?.arrayValue?.values)
      ? fields.memberUids!.arrayValue!.values!.map((v) => String(v?.stringValue || '')).filter(Boolean)
      : [];
    const adminUids = Array.isArray(fields.adminUids?.arrayValue?.values)
      ? fields.adminUids!.arrayValue!.values!.map((v) => String(v?.stringValue || '')).filter(Boolean)
      : [];

    const allowed = ownerId === session.userId || memberUids.includes(session.userId);
    const isAdmin = allowed && (ownerId === session.userId || adminUids.includes(session.userId));
    firestoreHomeAclCache.set(fbCacheKey, {
      allowed,
      isAdmin,
      expiresAt: Date.now() + 60 * 1000,
    });
    if (firestoreHomeAclCache.size > 500) {
      const oldestKey = firestoreHomeAclCache.keys().next().value;
      if (oldestKey) firestoreHomeAclCache.delete(oldestKey);
    }
    return { allowed, isAdmin };
  } catch {
    return { allowed: false, isAdmin: false };
  }
};

// AI Consumption, Quotas, Rate Limiting & Duplicate/Concurrency Governance
type AiEndpointCategory = 'chat' | 'scan' | 'tts';

interface AiCategoryUsageBucket {
  requests: number;
  geminiCalls: number;
  cachedHits: number;
  localFallbacks: number;
  inputTokens: number;
  outputTokens: number;
}

interface AiUsagePeriodBucket {
  requests: number;
  geminiCalls: number;
  cachedHits: number;
  inputTokens: number;
  outputTokens: number;
  byCategory: Record<AiEndpointCategory, AiCategoryUsageBucket>;
  byUser: Record<
    string,
    {
      name?: string;
      requests: number;
      inputTokens: number;
      outputTokens: number;
      lastUsedAt: string;
    }
  >;
}

interface HomeAiQuotaConfig {
  dailyRequestLimit: number;
  monthlyRequestLimit: number;
  dailyTokenLimit: number;
  monthlyTokenLimit: number;
  chatDailyLimit: number;
  scanDailyLimit: number;
  ttsDailyLimit: number;
  updatedAt?: string;
  updatedByUserId?: string;
}

interface AiUsageHomeRecord {
  quota: HomeAiQuotaConfig;
  daily: Record<string, AiUsagePeriodBucket>;
  monthly: Record<string, AiUsagePeriodBucket>;
}

const DEFAULT_HOME_AI_QUOTA: HomeAiQuotaConfig = {
  dailyRequestLimit: 100,
  monthlyRequestLimit: 2000,
  dailyTokenLimit: 250000,
  monthlyTokenLimit: 5000000,
  chatDailyLimit: 70,
  scanDailyLimit: 30,
  ttsDailyLimit: 50,
};

const AI_RATE_LIMITS: Record<
  AiEndpointCategory | 'meta',
  { userPerMinute: number; homePerMinute: number; windowMs: number }
> = {
  chat: { userPerMinute: 12, homePerMinute: 25, windowMs: 60_000 },
  scan: { userPerMinute: 8, homePerMinute: 15, windowMs: 60_000 },
  tts: { userPerMinute: 15, homePerMinute: 30, windowMs: 60_000 },
  meta: { userPerMinute: 30, homePerMinute: 60, windowMs: 60_000 },
};

const AI_USAGE_FILE = path.join(DATA_DIR, 'ai-usage-store.json');

const createEmptyCategoryBucket = (): AiCategoryUsageBucket => ({
  requests: 0,
  geminiCalls: 0,
  cachedHits: 0,
  localFallbacks: 0,
  inputTokens: 0,
  outputTokens: 0,
});

const createEmptyPeriodBucket = (): AiUsagePeriodBucket => ({
  requests: 0,
  geminiCalls: 0,
  cachedHits: 0,
  inputTokens: 0,
  outputTokens: 0,
  byCategory: {
    chat: createEmptyCategoryBucket(),
    scan: createEmptyCategoryBucket(),
    tts: createEmptyCategoryBucket(),
  },
  byUser: {},
});

const cloneQuotaConfig = (q?: Partial<HomeAiQuotaConfig>): HomeAiQuotaConfig => ({
  dailyRequestLimit:
    typeof q?.dailyRequestLimit === 'number' && Number.isFinite(q.dailyRequestLimit)
      ? Math.max(0, Math.round(q.dailyRequestLimit))
      : DEFAULT_HOME_AI_QUOTA.dailyRequestLimit,
  monthlyRequestLimit:
    typeof q?.monthlyRequestLimit === 'number' && Number.isFinite(q.monthlyRequestLimit)
      ? Math.max(0, Math.round(q.monthlyRequestLimit))
      : DEFAULT_HOME_AI_QUOTA.monthlyRequestLimit,
  dailyTokenLimit:
    typeof q?.dailyTokenLimit === 'number' && Number.isFinite(q.dailyTokenLimit)
      ? Math.max(0, Math.round(q.dailyTokenLimit))
      : DEFAULT_HOME_AI_QUOTA.dailyTokenLimit,
  monthlyTokenLimit:
    typeof q?.monthlyTokenLimit === 'number' && Number.isFinite(q.monthlyTokenLimit)
      ? Math.max(0, Math.round(q.monthlyTokenLimit))
      : DEFAULT_HOME_AI_QUOTA.monthlyTokenLimit,
  chatDailyLimit:
    typeof q?.chatDailyLimit === 'number' && Number.isFinite(q.chatDailyLimit)
      ? Math.max(0, Math.round(q.chatDailyLimit))
      : DEFAULT_HOME_AI_QUOTA.chatDailyLimit,
  scanDailyLimit:
    typeof q?.scanDailyLimit === 'number' && Number.isFinite(q.scanDailyLimit)
      ? Math.max(0, Math.round(q.scanDailyLimit))
      : DEFAULT_HOME_AI_QUOTA.scanDailyLimit,
  ttsDailyLimit:
    typeof q?.ttsDailyLimit === 'number' && Number.isFinite(q.ttsDailyLimit)
      ? Math.max(0, Math.round(q.ttsDailyLimit))
      : DEFAULT_HOME_AI_QUOTA.ttsDailyLimit,
  ...(q?.updatedAt ? { updatedAt: q.updatedAt } : {}),
  ...(q?.updatedByUserId ? { updatedByUserId: q.updatedByUserId } : {}),
});

const loadPersistedAiUsageStore = (): Record<string, AiUsageHomeRecord> => {
  try {
    if (!fs.existsSync(AI_USAGE_FILE)) return {};
    const raw = fs.readFileSync(AI_USAGE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const savePersistedAiUsageStore = (store: Record<string, AiUsageHomeRecord>) => {
  try {
    ensureDataDir();
    fs.writeFileSync(AI_USAGE_FILE, JSON.stringify(store, null, 2), { mode: 0o600 });
  } catch (err) {
    logServerErrorSafe('AI Usage Persist', err);
  }
};

const aiUsageStore: Record<string, AiUsageHomeRecord> = loadPersistedAiUsageStore();

const getTehranDateAndMonthKeys = (now = new Date()): { dateKey: string; monthKey: string } => {
  try {
    const dateKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
    return { dateKey, monthKey: dateKey.slice(0, 7) };
  } catch {
    const iso = now.toISOString().slice(0, 10);
    return { dateKey: iso, monthKey: iso.slice(0, 7) };
  }
};

const ensureHomeAiRecord = (homeId: string): AiUsageHomeRecord => {
  if (!aiUsageStore[homeId]) {
    aiUsageStore[homeId] = {
      quota: cloneQuotaConfig(),
      daily: {},
      monthly: {},
    };
  } else {
    aiUsageStore[homeId].quota = cloneQuotaConfig(aiUsageStore[homeId].quota);
    if (!aiUsageStore[homeId].daily || typeof aiUsageStore[homeId].daily !== 'object') {
      aiUsageStore[homeId].daily = {};
    }
    if (!aiUsageStore[homeId].monthly || typeof aiUsageStore[homeId].monthly !== 'object') {
      aiUsageStore[homeId].monthly = {};
    }
  }
  return aiUsageStore[homeId];
};

const normalizePeriodBucket = (raw?: Partial<AiUsagePeriodBucket>): AiUsagePeriodBucket => {
  const base = createEmptyPeriodBucket();
  if (!raw || typeof raw !== 'object') return base;
  base.requests = Number(raw.requests) || 0;
  base.geminiCalls = Number(raw.geminiCalls) || 0;
  base.cachedHits = Number(raw.cachedHits) || 0;
  base.inputTokens = Number(raw.inputTokens) || 0;
  base.outputTokens = Number(raw.outputTokens) || 0;
  (['chat', 'scan', 'tts'] as AiEndpointCategory[]).forEach((cat) => {
    const src = raw.byCategory?.[cat];
    if (src && typeof src === 'object') {
      base.byCategory[cat] = {
        requests: Number(src.requests) || 0,
        geminiCalls: Number(src.geminiCalls) || 0,
        cachedHits: Number(src.cachedHits) || 0,
        localFallbacks: Number(src.localFallbacks) || 0,
        inputTokens: Number(src.inputTokens) || 0,
        outputTokens: Number(src.outputTokens) || 0,
      };
    }
  });
  if (raw.byUser && typeof raw.byUser === 'object') {
    Object.entries(raw.byUser).forEach(([uid, uVal]) => {
      if (uVal && typeof uVal === 'object') {
        base.byUser[uid] = {
          name: typeof uVal.name === 'string' ? uVal.name.slice(0, 80) : undefined,
          requests: Number(uVal.requests) || 0,
          inputTokens: Number(uVal.inputTokens) || 0,
          outputTokens: Number(uVal.outputTokens) || 0,
          lastUsedAt: String(uVal.lastUsedAt || ''),
        };
      }
    });
  }
  return base;
};

const getHomeUsageSnapshot = (homeId: string) => {
  const record = ensureHomeAiRecord(homeId);
  const { dateKey, monthKey } = getTehranDateAndMonthKeys();
  const daily = normalizePeriodBucket(record.daily[dateKey]);
  const monthly = normalizePeriodBucket(record.monthly[monthKey]);
  return {
    homeId,
    dateKey,
    monthKey,
    quota: cloneQuotaConfig(record.quota),
    daily,
    monthly,
  };
};

const pruneOldAiUsagePeriods = (record: AiUsageHomeRecord) => {
  const dailyKeys = Object.keys(record.daily).sort();
  if (dailyKeys.length > 45) {
    dailyKeys.slice(0, dailyKeys.length - 45).forEach((k) => delete record.daily[k]);
  }
  const monthKeys = Object.keys(record.monthly).sort();
  if (monthKeys.length > 12) {
    monthKeys.slice(0, monthKeys.length - 12).forEach((k) => delete record.monthly[k]);
  }
};

const checkHomeAiQuota = (
  homeId: string,
  category: AiEndpointCategory
): {
  allowed: boolean;
  scope?: 'daily_requests' | 'monthly_requests' | 'daily_tokens' | 'monthly_tokens' | 'category_daily_requests';
  error?: string;
  quota: HomeAiQuotaConfig;
  daily: AiUsagePeriodBucket;
  monthly: AiUsagePeriodBucket;
} => {
  const snap = getHomeUsageSnapshot(homeId);
  const { quota, daily, monthly } = snap;
  const dailyTokens = daily.inputTokens + daily.outputTokens;
  const monthlyTokens = monthly.inputTokens + monthly.outputTokens;
  const catDailyRequests = daily.byCategory[category]?.requests || 0;
  const catDailyLimit =
    category === 'chat'
      ? quota.chatDailyLimit
      : category === 'scan'
        ? quota.scanDailyLimit
        : quota.ttsDailyLimit;

  const categoryLabels: Record<AiEndpointCategory, string> = {
    chat: 'گفتگو و دستیار',
    scan: 'اسکن تصویر و قبض',
    tts: 'تبدیل متن به صوت',
  };

  if (daily.requests >= quota.dailyRequestLimit) {
    return {
      allowed: false,
      scope: 'daily_requests',
      error: `سقف مصرف روزانه درخواست‌های هوشمند این خانه (${quota.dailyRequestLimit} درخواست) به پایان رسیده است. مدیر خانه می‌تواند سقف را در بخش «مصرف و سهمیه» تنظیم کند.`,
      quota,
      daily,
      monthly,
    };
  }
  if (monthly.requests >= quota.monthlyRequestLimit) {
    return {
      allowed: false,
      scope: 'monthly_requests',
      error: `سقف مصرف ماهانه درخواست‌های هوشمند این خانه (${quota.monthlyRequestLimit} درخواست) به پایان رسیده است.`,
      quota,
      daily,
      monthly,
    };
  }
  if (dailyTokens >= quota.dailyTokenLimit) {
    return {
      allowed: false,
      scope: 'daily_tokens',
      error: `سقف توکن روزانه این خانه به پایان رسیده است. تا بازنشانی روز بعد درخواست جدیدی به هوش مصنوعی ارسال نمی‌شود.`,
      quota,
      daily,
      monthly,
    };
  }
  if (monthlyTokens >= quota.monthlyTokenLimit) {
    return {
      allowed: false,
      scope: 'monthly_tokens',
      error: `سقف توکن ماهانه این خانه به پایان رسیده است.`,
      quota,
      daily,
      monthly,
    };
  }
  if (catDailyRequests >= catDailyLimit) {
    return {
      allowed: false,
      scope: 'category_daily_requests',
      error: `سقف روزانه بخش «${categoryLabels[category]}» برای این خانه (${catDailyLimit} درخواست) تکمیل شده است.`,
      quota,
      daily,
      monthly,
    };
  }
  return { allowed: true, quota, daily, monthly };
};

const recordAiUsage = (params: {
  homeId: string;
  userId: string;
  userName?: string;
  category: AiEndpointCategory;
  outcome: 'gemini' | 'cached' | 'local_fallback';
  inputTokens?: number;
  outputTokens?: number;
}) => {
  const record = ensureHomeAiRecord(params.homeId);
  const { dateKey, monthKey } = getTehranDateAndMonthKeys();
  const daily = normalizePeriodBucket(record.daily[dateKey]);
  const monthly = normalizePeriodBucket(record.monthly[monthKey]);

  const inTok = Math.max(0, Math.round(Number(params.inputTokens) || 0));
  const outTok = Math.max(0, Math.round(Number(params.outputTokens) || 0));
  const nowIso = new Date().toISOString();

  const applyToBucket = (bucket: AiUsagePeriodBucket) => {
    const cat = bucket.byCategory[params.category];
    if (params.outcome === 'gemini') {
      bucket.requests += 1;
      bucket.geminiCalls += 1;
      bucket.inputTokens += inTok;
      bucket.outputTokens += outTok;
      cat.requests += 1;
      cat.geminiCalls += 1;
      cat.inputTokens += inTok;
      cat.outputTokens += outTok;
    } else if (params.outcome === 'cached') {
      bucket.cachedHits += 1;
      cat.cachedHits += 1;
    } else {
      cat.localFallbacks += 1;
    }

    const prevUser = bucket.byUser[params.userId] || {
      name: params.userName ? String(params.userName).slice(0, 80) : undefined,
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      lastUsedAt: nowIso,
    };
    bucket.byUser[params.userId] = {
      name: (params.userName ? String(params.userName).slice(0, 80) : prevUser.name) || params.userId,
      requests: prevUser.requests + (params.outcome === 'gemini' ? 1 : 0),
      inputTokens: prevUser.inputTokens + (params.outcome === 'gemini' ? inTok : 0),
      outputTokens: prevUser.outputTokens + (params.outcome === 'gemini' ? outTok : 0),
      lastUsedAt: nowIso,
    };
  };

  applyToBucket(daily);
  applyToBucket(monthly);
  record.daily[dateKey] = daily;
  record.monthly[monthKey] = monthly;
  pruneOldAiUsagePeriods(record);
  savePersistedAiUsageStore(aiUsageStore);
};

const extractGeminiUsageTokens = (
  response: any,
  fallbackInputChars = 0,
  fallbackOutputChars = 0
): { inputTokens: number; outputTokens: number } => {
  const usage = response?.usageMetadata || response?.usage || {};
  const promptRaw = Number(
    usage.promptTokenCount ?? usage.input_tokens ?? usage.prompt_token_count ?? 0
  );
  const candidateRaw = Number(
    usage.candidatesTokenCount ?? usage.output_tokens ?? usage.candidates_token_count ?? 0
  );
  const totalRaw = Number(usage.totalTokenCount ?? usage.total_tokens ?? 0);

  let inputTokens = Number.isFinite(promptRaw) && promptRaw > 0 ? Math.round(promptRaw) : 0;
  let outputTokens = Number.isFinite(candidateRaw) && candidateRaw > 0 ? Math.round(candidateRaw) : 0;

  if (inputTokens === 0 && outputTokens === 0 && totalRaw > 0) {
    inputTokens = Math.round(totalRaw * 0.65);
    outputTokens = Math.max(1, totalRaw - inputTokens);
  }
  if (inputTokens === 0 && fallbackInputChars > 0) {
    inputTokens = Math.max(1, Math.ceil(fallbackInputChars / 3.5));
  }
  if (outputTokens === 0 && fallbackOutputChars > 0) {
    outputTokens = Math.max(1, Math.ceil(fallbackOutputChars / 3.5));
  }
  return { inputTokens, outputTokens };
};

// Sliding-window rate limiter (separate per-user AND per-home, separate per category)
const aiRateWindowUser = new Map<string, number[]>();
const aiRateWindowHome = new Map<string, number[]>();

const checkAndConsumeAiRateLimit = (params: {
  userId: string;
  homeId: string;
  category: AiEndpointCategory | 'meta';
}): { allowed: boolean; code?: string; retryAfterSec?: number; error?: string } => {
  const cfg = AI_RATE_LIMITS[params.category];
  const now = Date.now();
  const cutoff = now - cfg.windowMs;

  const userKey = `${params.category}::u::${params.userId}`;
  const homeKey = `${params.category}::h::${params.homeId}`;

  const uTimestamps = (aiRateWindowUser.get(userKey) || []).filter((t) => t > cutoff);
  if (uTimestamps.length >= cfg.userPerMinute) {
    const oldest = uTimestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + cfg.windowMs - now) / 1000));
    aiRateWindowUser.set(userKey, uTimestamps);
    return {
      allowed: false,
      code: 'RATE_LIMIT_USER',
      retryAfterSec,
      error: `تعداد درخواست‌های شما در این بخش بیش از حد مجاز (${cfg.userPerMinute} بار در دقیقه) است. لطفاً ${retryAfterSec} ثانیه دیگر تلاش کنید.`,
    };
  }

  const hTimestamps = (aiRateWindowHome.get(homeKey) || []).filter((t) => t > cutoff);
  if (hTimestamps.length >= cfg.homePerMinute) {
    const oldest = hTimestamps[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + cfg.windowMs - now) / 1000));
    aiRateWindowHome.set(homeKey, hTimestamps);
    return {
      allowed: false,
      code: 'RATE_LIMIT_HOME',
      retryAfterSec,
      error: `تعداد درخواست‌های هم‌زمان اعضای این خانه بیش از سقف مجاز (${cfg.homePerMinute} بار در دقیقه) است. لطفاً ${retryAfterSec} ثانیه صبر کنید.`,
    };
  }

  uTimestamps.push(now);
  hTimestamps.push(now);
  aiRateWindowUser.set(userKey, uTimestamps);
  aiRateWindowHome.set(homeKey, hTimestamps);
  return { allowed: true };
};

// In-flight concurrency guard + duplicate request short-window cache
const activeUserCategoryCounts = new Map<string, number>();
const activeHomeAiCounts = new Map<string, number>();
const inFlightAiPromises = new Map<string, Promise<{ status: number; body: any }>>();
const aiDedupResponseCache = new Map<string, { status: number; body: any; expiresAt: number }>();

const computeSha256 = (input: string): string =>
  crypto.createHash('sha256').update(input).digest('hex');

const getCachedDedupResponse = (key: string): { status: number; body: any } | null => {
  const entry = aiDedupResponseCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    aiDedupResponseCache.delete(key);
    return null;
  }
  return { status: entry.status, body: entry.body };
};

const setCachedDedupResponse = (key: string, status: number, body: any, ttlMs: number) => {
  if (status < 200 || status >= 300) return;
  aiDedupResponseCache.set(key, { status, body, expiresAt: Date.now() + ttlMs });
  if (aiDedupResponseCache.size > 200) {
    const oldestKey = aiDedupResponseCache.keys().next().value;
    if (oldestKey) aiDedupResponseCache.delete(oldestKey);
  }
};

const executeWithAiDedupAndConcurrency = async (params: {
  dedupKey: string;
  userId: string;
  homeId: string;
  category: AiEndpointCategory;
  cacheTtlMs: number;
  runner: () => Promise<{ status: number; body: any; cacheable?: boolean }>;
}): Promise<{ status: number; body: any; fromCache: boolean; coalesced: boolean; rejectedConcurrency?: boolean }> => {
  // 1. Short-window dedup cache hit
  const cached = getCachedDedupResponse(params.dedupKey);
  if (cached) {
    return { status: cached.status, body: { ...cached.body, cached: true }, fromCache: true, coalesced: false };
  }

  // 2. Identical request already in-flight -> coalesce (no second Gemini call!)
  const existingInFlight = inFlightAiPromises.get(params.dedupKey);
  if (existingInFlight) {
    const result = await existingInFlight;
    return { status: result.status, body: { ...result.body, deduplicated: true }, fromCache: false, coalesced: true };
  }

  // 3. Reject overlapping concurrent different requests per user+category (1 max) or home (4 max)
  const userSlotKey = `${params.userId}::${params.category}`;
  const currentUserActive = activeUserCategoryCounts.get(userSlotKey) || 0;
  if (currentUserActive >= 1) {
    return {
      status: 429,
      body: {
        code: 'AI_CONCURRENT_REQUEST',
        error: 'درخواست قبلی شما در این بخش هنوز در حال پردازش است. لطفاً چند لحظه صبر کنید.',
      },
      fromCache: false,
      coalesced: false,
      rejectedConcurrency: true,
    };
  }
  const currentHomeActive = activeHomeAiCounts.get(params.homeId) || 0;
  if (currentHomeActive >= 4) {
    return {
      status: 429,
      body: {
        code: 'AI_HOME_BUSY',
        error: 'تعداد درخواست‌های هم‌زمان هوش مصنوعی این خانه به سقف مجاز رسیده است. لطفاً لحظاتی صبر کنید.',
      },
      fromCache: false,
      coalesced: false,
      rejectedConcurrency: true,
    };
  }

  activeUserCategoryCounts.set(userSlotKey, currentUserActive + 1);
  activeHomeAiCounts.set(params.homeId, currentHomeActive + 1);

  const workPromise = (async () => {
    try {
      const outcome = await params.runner();
      if (outcome.cacheable !== false && outcome.status >= 200 && outcome.status < 300) {
        setCachedDedupResponse(params.dedupKey, outcome.status, outcome.body, params.cacheTtlMs);
      }
      return { status: outcome.status, body: outcome.body };
    } finally {
      inFlightAiPromises.delete(params.dedupKey);
      const uNext = Math.max(0, (activeUserCategoryCounts.get(userSlotKey) || 1) - 1);
      if (uNext === 0) activeUserCategoryCounts.delete(userSlotKey);
      else activeUserCategoryCounts.set(userSlotKey, uNext);

      const hNext = Math.max(0, (activeHomeAiCounts.get(params.homeId) || 1) - 1);
      if (hNext === 0) activeHomeAiCounts.delete(params.homeId);
      else activeHomeAiCounts.set(params.homeId, hNext);
    }
  })();

  inFlightAiPromises.set(params.dedupKey, workPromise);
  const res = await workPromise;
  return { status: res.status, body: res.body, fromCache: false, coalesced: false };
};

// Unified Auth + Home Access Guard helper for AI endpoints
const authenticateAiHomeRequest = async (
  req: express.Request,
  res: express.Response,
  options: { category: AiEndpointCategory | 'meta'; requireAdmin?: boolean }
): Promise<{
  session: { userId: string; username: string; email?: string };
  homeId: string;
  isAdmin: boolean;
} | null> => {
  const session = verifyBearerSession(req);
  if (!session) {
    res.status(401).json({
      code: 'INVALID_SESSION',
      error: 'نشست شما معتبر نیست یا منقضی شده است. لطفاً مجدداً وارد حساب کاربری شوید.',
    });
    return null;
  }

  const rawHomeId =
    req.method === 'GET' ? String(req.query.homeId || '') : String(req.body?.homeId || req.query.homeId || '');
  const homeId = rawHomeId.trim();
  if (!homeId || !/^[a-zA-Z0-9_\-]{1,128}$/.test(homeId)) {
    res.status(400).json({
      code: 'INVALID_HOME_ID',
      error: 'شناسه خانه معتبر ارسال نشده است.',
    });
    return null;
  }

  const firebaseIdToken = String(req.headers['x-firebase-id-token'] || '').trim() || undefined;
  const acl = await verifyHomeAccess(homeId, session, firebaseIdToken);
  if (!acl.allowed) {
    res.status(403).json({
      code: 'HOME_ACCESS_DENIED',
      error: 'شما مجوز دسترسی به سرویس هوشمند این خانه را ندارید.',
    });
    return null;
  }

  if (options.requireAdmin && !acl.isAdmin) {
    res.status(403).json({
      code: 'HOME_ADMIN_REQUIRED',
      error: 'فقط مالک یا مدیر خانه مجاز به تغییر تنظیمات سهمیه هوش مصنوعی است.',
    });
    return null;
  }

  const rate = checkAndConsumeAiRateLimit({
    userId: session.userId,
    homeId,
    category: options.category,
  });
  if (!rate.allowed) {
    if (rate.retryAfterSec) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
    }
    res.status(429).json({
      code: rate.code || 'RATE_LIMIT',
      category: options.category,
      retryAfterSec: rate.retryAfterSec || 10,
      error: rate.error,
    });
    return null;
  }

  return { session, homeId, isAdmin: acl.isAdmin };
};

// AI Usage & Quota Governance Endpoints
app.get('/api/ai/usage', async (req, res) => {
  try {
    const authCtx = await authenticateAiHomeRequest(req, res, { category: 'meta' });
    if (!authCtx) return;

    const snap = getHomeUsageSnapshot(authCtx.homeId);
    return res.json({
      success: true,
      homeId: authCtx.homeId,
      canEditQuota: authCtx.isAdmin,
      dateKey: snap.dateKey,
      monthKey: snap.monthKey,
      quota: snap.quota,
      daily: snap.daily,
      monthly: snap.monthly,
      rateLimits: {
        chat: {
          userPerMinute: AI_RATE_LIMITS.chat.userPerMinute,
          homePerMinute: AI_RATE_LIMITS.chat.homePerMinute,
        },
        scan: {
          userPerMinute: AI_RATE_LIMITS.scan.userPerMinute,
          homePerMinute: AI_RATE_LIMITS.scan.homePerMinute,
        },
        tts: {
          userPerMinute: AI_RATE_LIMITS.tts.userPerMinute,
          homePerMinute: AI_RATE_LIMITS.tts.homePerMinute,
        },
      },
    });
  } catch (err) {
    logServerErrorSafe('AI Usage GET', err);
    return res.status(500).json({ error: 'خطا در دریافت آمار مصرف هوش مصنوعی.' });
  }
});

app.put('/api/ai/quota', async (req, res) => {
  try {
    const authCtx = await authenticateAiHomeRequest(req, res, {
      category: 'meta',
      requireAdmin: true,
    });
    if (!authCtx) return;

    const body = (req.body || {}) as Partial<HomeAiQuotaConfig>;
    const clampInt = (val: unknown, fallback: number, min: number, max: number): number => {
      if (val === undefined || val === null || val === '') return fallback;
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, Math.round(n)));
    };

    const record = ensureHomeAiRecord(authCtx.homeId);
    const prev = record.quota;

    const nextDailyReq = clampInt(body.dailyRequestLimit, prev.dailyRequestLimit, 0, 100000);
    const nextMonthlyReq = Math.max(
      nextDailyReq,
      clampInt(body.monthlyRequestLimit, prev.monthlyRequestLimit, 0, 2000000)
    );
    const nextDailyTok = clampInt(body.dailyTokenLimit, prev.dailyTokenLimit, 0, 50000000);
    const nextMonthlyTok = Math.max(
      nextDailyTok,
      clampInt(body.monthlyTokenLimit, prev.monthlyTokenLimit, 0, 500000000)
    );

    const updatedQuota: HomeAiQuotaConfig = {
      dailyRequestLimit: nextDailyReq,
      monthlyRequestLimit: nextMonthlyReq,
      dailyTokenLimit: nextDailyTok,
      monthlyTokenLimit: nextMonthlyTok,
      chatDailyLimit: clampInt(body.chatDailyLimit, prev.chatDailyLimit, 0, 100000),
      scanDailyLimit: clampInt(body.scanDailyLimit, prev.scanDailyLimit, 0, 100000),
      ttsDailyLimit: clampInt(body.ttsDailyLimit, prev.ttsDailyLimit, 0, 100000),
      updatedAt: new Date().toISOString(),
      updatedByUserId: authCtx.session.userId,
    };

    record.quota = updatedQuota;
    savePersistedAiUsageStore(aiUsageStore);

    return res.json({
      success: true,
      homeId: authCtx.homeId,
      quota: updatedQuota,
    });
  } catch (err) {
    logServerErrorSafe('AI Quota PUT', err);
    return res.status(500).json({ error: 'خطا در ذخیره سقف مصرف هوش مصنوعی.' });
  }
});

const userExistsInBundle = (
  bundle: ServerHomeBundleRecord,
  targetUser: ServerUserRecord
): boolean => {
  const targetIds = new Set(
    [targetUser.id, targetUser.username, targetUser.identifier, targetUser.email, targetUser.phone]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean)
  );
  if (targetIds.has(String(bundle.ownerUserId || '').toLowerCase())) return true;
  if (
    Array.isArray(bundle.allowedUserIds) &&
    bundle.allowedUserIds.some((id) => targetIds.has(String(id).toLowerCase()))
  ) {
    return true;
  }
  if (Array.isArray(bundle.members)) {
    return bundle.members.some((m: any) => {
      if (!m || typeof m !== 'object') return false;
      return [m.uid, m.userId, m.id, m.username, m.identifier, m.email, m.phone].some((v) =>
        targetIds.has(String(v || '').trim().toLowerCase())
      );
    });
  }
  return false;
};

const grantServerUserAccessToHomeBundle = (
  homeId: string,
  session: { userId: string; username: string; email?: string },
  targetUser: ServerUserRecord,
  memberMeta?: {
    name?: string;
    relation?: string;
    role?: string;
    avatar?: string;
    homeName?: string;
  }
) => {
  if (!homeId || !/^[a-zA-Z0-9_\-]{1,128}$/.test(homeId)) return;
  const now = new Date().toISOString();
  let bundle = homeSyncStore[homeId];
  if (!bundle) {
    bundle = {
      homeId,
      ownerUserId: session.userId,
      allowedUserIds: [session.userId],
      allowedIdentifiers: collectIdentifiersForSession(session),
      home: {
        id: homeId,
        name: memberMeta?.homeName || 'خانه من',
        type: 'apartment',
        address: '',
        city: '',
        areaSqm: 0,
        ownerId: session.userId,
        ownerName: session.username || 'مالک خانه',
        userRole: 'owner',
        createdAt: now,
      },
      members: [],
      dataByCollection: {},
      updatedAt: now,
      updatedByUserId: session.userId,
    };
    homeSyncStore[homeId] = bundle;
  }

  const allowedIds = new Set<string>(bundle.allowedUserIds || []);
  allowedIds.add(session.userId);
  allowedIds.add(targetUser.id);
  bundle.allowedUserIds = Array.from(allowedIds);

  const allowedIdents = new Set<string>(
    (bundle.allowedIdentifiers || [])
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean)
  );
  collectIdentifiersForSession(session).forEach((ident) => allowedIdents.add(ident));
  [targetUser.id, targetUser.username, targetUser.identifier, targetUser.email, targetUser.phone]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean)
    .forEach((ident) => allowedIdents.add(ident));
  bundle.allowedIdentifiers = Array.from(allowedIdents);

  if (!Array.isArray(bundle.members)) {
    bundle.members = [];
  }

  const targetIds = new Set(
    [targetUser.id, targetUser.username, targetUser.email, targetUser.phone]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const existingMemIdx = bundle.members.findIndex((m: any) => {
    if (!m || typeof m !== 'object') return false;
    const vals = [m.userId, m.uid, m.username, m.identifier, m.email, m.phone]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean);
    if (vals.some((v) => targetIds.has(v))) return true;
    return (
      Boolean(memberMeta?.name) &&
      typeof m.name === 'string' &&
      m.name.trim().toLowerCase() === memberMeta!.name!.trim().toLowerCase()
    );
  });

  if (existingMemIdx >= 0) {
    bundle.members[existingMemIdx] = {
      ...bundle.members[existingMemIdx],
      userId: targetUser.id,
      uid: targetUser.id,
      username: targetUser.username,
      name: memberMeta?.name || bundle.members[existingMemIdx].name || targetUser.name,
      email: targetUser.email || bundle.members[existingMemIdx].email || '',
      phone: targetUser.phone || bundle.members[existingMemIdx].phone || '',
      role: memberMeta?.role || bundle.members[existingMemIdx].role || 'member',
      relation: memberMeta?.relation || bundle.members[existingMemIdx].relation || 'عضو خانواده',
      ...(memberMeta?.avatar ? { avatar: memberMeta.avatar } : {}),
    };
  } else {
    bundle.members.push({
      id: `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      homeId,
      userId: targetUser.id,
      uid: targetUser.id,
      username: targetUser.username,
      name: memberMeta?.name || targetUser.name,
      relation: memberMeta?.relation || 'عضو خانواده',
      role: memberMeta?.role || 'member',
      email: targetUser.email || '',
      phone: targetUser.phone || '',
      avatar: memberMeta?.avatar || '👨‍💻',
      joinedDate: now,
    });
  }

  bundle.updatedAt = now;
  bundle.updatedByUserId = session.userId;
  savePersistedHomeSyncStore(homeSyncStore);
  broadcastSseEvent(homeId, 'home_sync', {
    homeId,
    updatedAt: now,
    updatedByUserId: session.userId,
  });
};

const ALLOWED_NOTIFICATION_MODULES = new Set([
  'dashboard',
  'assets',
  'services',
  'maintenance',
  'documents',
  'shopping',
  'tasks',
  'finance',
  'reminders',
  'family',
  'settings',
  'installments',
  'vehicles',
  'forecast',
  'assistant',
]);

// Real-Time Cross-Browser Notification & Sync Relay (SSE + Push)
interface RelayedNotification {
  id: string;
  homeId: string;
  title: string;
  message: string;
  senderName?: string;
  targetMemberId?: string;
  targetMemberName?: string;
  targetModule?: string;
  targetItemId?: string;
  timestamp: string;
  type: string;
}

const notificationSseClients = new Map<string, Set<express.Response>>();
const recentRelayedNotifications = new Map<string, RelayedNotification[]>();

const broadcastSseEvent = (homeId: string, eventName: string, payload: unknown) => {
  const clients = notificationSseClients.get(homeId);
  if (!clients || clients.size === 0) return;
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  clients.forEach((clientRes) => {
    try {
      clientRes.write(frame);
    } catch {
      // Ignore closed stream
    }
  });
};

app.get('/api/notifications/stream', (req, res) => {
  const session = verifyRequestSession(req);
  if (!session) {
    return res.status(401).json({ error: 'Authentication required for notification stream' });
  }

  const homeId = String(req.query.homeId || '').trim();
  if (!homeId || !/^[a-zA-Z0-9_\-]{1,128}$/.test(homeId)) {
    return res.status(400).json({ error: 'Valid homeId is required' });
  }

  if (!userCanAccessServerHome(homeId, session)) {
    return res.status(403).json({ error: 'Access denied for this home stream' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  if (!notificationSseClients.has(homeId)) {
    notificationSseClients.set(homeId, new Set());
  }
  const clients = notificationSseClients.get(homeId)!;
  clients.add(res);

  res.write(`event: connected\ndata: ${JSON.stringify({ homeId })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    clients.delete(res);
    if (clients.size === 0) {
      notificationSseClients.delete(homeId);
    }
  });
});

app.post('/api/notifications/push', async (req, res) => {
  try {
    const session = verifyBearerSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Authentication required to push notifications' });
    }

    const body = req.body as Partial<RelayedNotification>;
    const homeId = String(body?.homeId || '').trim();
    const id = String(body?.id || '').trim();
    if (!homeId || !id || !body?.title || !/^[a-zA-Z0-9_\-]{1,128}$/.test(homeId)) {
      return res.status(400).json({ error: 'Invalid notification payload' });
    }

    const fbToken = String(req.headers['x-firebase-id-token'] || '').trim() || undefined;
    const acl = await verifyHomeAccess(homeId, session, fbToken);
    if (!acl.allowed) {
      return res.status(403).json({ error: 'Access denied for this home notifications' });
    }

    const rawTargetModule = typeof body.targetModule === 'string' ? body.targetModule.trim() : '';
    const safeTargetModule = ALLOWED_NOTIFICATION_MODULES.has(rawTargetModule) ? rawTargetModule : undefined;
    const safeTargetItemId =
      typeof body.targetItemId === 'string' && body.targetItemId.trim()
        ? body.targetItemId.trim().slice(0, 128)
        : undefined;

    const notif: RelayedNotification = {
      id: id.slice(0, 128),
      homeId,
      title: String(body.title).slice(0, 200),
      message: String(body.message || '').slice(0, 1000),
      senderName: body.senderName ? String(body.senderName).slice(0, 120) : undefined,
      targetMemberId: body.targetMemberId ? String(body.targetMemberId).slice(0, 128) : undefined,
      targetMemberName: body.targetMemberName ? String(body.targetMemberName).slice(0, 120) : undefined,
      targetModule: safeTargetModule,
      targetItemId: safeTargetItemId,
      timestamp: String(body.timestamp || new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })).slice(0, 60),
      type: String(body.type || 'system').slice(0, 60),
    };

    const history = recentRelayedNotifications.get(homeId) || [];
    if (!history.some((n) => n.id === notif.id)) {
      recentRelayedNotifications.set(homeId, [notif, ...history].slice(0, 30));
      broadcastSseEvent(homeId, 'notification', notif);
    }

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Relay push failed' });
  }
});

const normalizeDigits = (raw: string): string =>
  raw
    .trim()
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

const isValidEnglishUsername = (raw: string): boolean =>
  /^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/.test(raw.trim());

const parseContactInfo = (
  rawContact?: string,
  rawEmail?: string,
  rawPhone?: string
): { email?: string; phone?: string; valid: boolean } => {
  let email: string | undefined;
  let phone: string | undefined;

  const checkEmail = (val: string): string | undefined => {
    const clean = normalizeDigits(val).toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) ? clean : undefined;
  };

  const checkPhone = (val: string): string | undefined => {
    const clean = normalizeDigits(val).replace(/[\s()-]/g, '');
    if (/^(09\d{9}|\+?[1-9]\d{8,14})$/.test(clean)) {
      return clean;
    }
    return undefined;
  };

  if (rawEmail && rawEmail.trim()) {
    email = checkEmail(rawEmail);
    if (!email) return { valid: false };
  }
  if (rawPhone && rawPhone.trim()) {
    phone = checkPhone(rawPhone);
    if (!phone) return { valid: false };
  }
  if (rawContact && rawContact.trim()) {
    const normalized = normalizeDigits(rawContact);
    if (normalized.includes('@')) {
      email = checkEmail(normalized);
      if (!email) return { valid: false };
    } else {
      phone = checkPhone(normalized);
      if (!phone) return { valid: false };
    }
  }

  return { email, phone, valid: Boolean(email || phone) };
};

const maskEmailAddress = (email: string): string => {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
};

const maskPhoneNumber = (phone: string): string => {
  if (phone.length < 7) return '***';
  return `${phone.slice(0, 4)}***${phone.slice(-3)}`;
};

const hashPasswordSimpleLegacy = (raw: string): string => {
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash << 5) - hash + raw.charCodeAt(i);
    hash |= 0;
  }
  return `hy_${Math.abs(hash).toString(16)}_${raw.length}`;
};

const hashPasswordServer = (raw: string): string => {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(raw, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
};

const verifyPasswordServer = (raw: string, storedHash: string): boolean => {
  if (!storedHash) return false;
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const derived = crypto.scryptSync(raw, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  }
  return storedHash === hashPasswordSimpleLegacy(raw);
};

const signSessionToken = (user: { id: string; username: string; email?: string }): string => {
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      username: user.username,
      email: user.email || undefined,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SERVER_AUTH_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
};

const isSafeExternalHttpsUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

const isEmailDeliveryConfigured = (): boolean =>
  Boolean(
    (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) ||
      process.env.RESEND_API_KEY
  );

const isSmsDeliveryConfigured = (): boolean =>
  Boolean(process.env.SMS_WEBHOOK_URL && isSafeExternalHttpsUrl(process.env.SMS_WEBHOOK_URL));

const sendVerificationEmail = async (params: {
  to: string;
  code: string;
  userName: string;
  language: 'fa' | 'en';
  purpose?: 'password_reset' | 'data_wipe';
}): Promise<void> => {
  const isWipe = params.purpose === 'data_wipe';

  const subject = isWipe
    ? params.language === 'en'
      ? 'HomeYar — Verification Code to Clear All Data'
      : 'خانه‌یار — کد تایید پاک‌سازی کامل داده‌ها'
    : params.language === 'en'
      ? 'HomeYar — Password Reset Verification Code'
      : 'خانه‌یار — کد بازیابی رمز عبور';

  const text = isWipe
    ? params.language === 'en'
      ? `Hello ${params.userName},\n\nYour HomeYar verification code to permanently CLEAR ALL DATA is: ${params.code}\nThis code expires in 10 minutes. Only enter it inside HomeYar if you intend to wipe all records.\n`
      : `سلام ${params.userName} عزیز،\n\nکد تایید برای پاک‌سازی کامل تمامی داده‌های پنل خانه‌یار: ${params.code}\nاین کد تا ۱۰ دقیقه معتبر است. تنها در صورت اطمینان از حذف کامل داده‌ها آن را در برنامه وارد کنید.\n`
    : params.language === 'en'
      ? `Hello ${params.userName},\n\nYour HomeYar password reset code is: ${params.code}\nThis code expires in 10 minutes. Never share it with anyone.\n`
      : `سلام ${params.userName} عزیز،\n\nکد بازیابی رمز عبور حساب خانه‌یار شما: ${params.code}\nاین کد تا ۱۰ دقیقه معتبر است. لطفاً آن را در اختیار دیگران قرار ندهید.\n`;

  const html = isWipe
    ? params.language === 'en'
      ? `<div style="font-family:sans-serif;padding:24px;background:#fff1f2;border:1px solid #fecdd3;border-radius:12px;">
          <h2 style="color:#9f1239;margin:0 0 12px;">Confirm Full Data Wipe — HomeYar</h2>
          <p style="color:#334155;">Hello ${params.userName}, enter the verification code below to permanently delete all data and reset your panel:</p>
          <div style="font-size:28px;font-weight:bold;letter-spacing:6px;padding:14px 20px;background:#ffffff;border:1px solid #fda4af;border-radius:10px;display:inline-block;margin:12px 0;color:#be123c;">${params.code}</div>
          <p style="color:#64748b;font-size:12px;">Valid for 10 minutes. If you did not request a data wipe, do not share this code.</p>
        </div>`
      : `<div dir="rtl" style="font-family:Tahoma,sans-serif;padding:24px;background:#fff1f2;border:1px solid #fecdd3;border-radius:12px;text-align:right;">
          <h2 style="color:#9f1239;margin:0 0 12px;">تایید پاک‌سازی کامل داده‌های خانه‌یار</h2>
          <p style="color:#334155;">سلام ${params.userName}، برای حذف کامل تمام داده‌ها و شروع مجدد پنل، کد ۶ رقمی زیر را در برنامه وارد کنید:</p>
          <div dir="ltr" style="font-size:28px;font-weight:bold;letter-spacing:6px;padding:14px 20px;background:#ffffff;border:1px solid #fda4af;border-radius:10px;display:inline-block;margin:12px 0;color:#be123c;">${params.code}</div>
          <p style="color:#64748b;font-size:12px;">اعتبار این کد ۱۰ دقیقه است. در صورت عدم درخواست پاک‌سازی، این پیام را نادیده بگیرید.</p>
        </div>`
    : params.language === 'en'
      ? `<div style="font-family:sans-serif;padding:24px;background:#f8fafc;border-radius:12px;">
          <h2 style="color:#0f172a;margin:0 0 12px;">HomeYar Password Recovery</h2>
          <p style="color:#334155;">Hello ${params.userName}, use the verification code below to reset your password:</p>
          <div style="font-size:28px;font-weight:bold;letter-spacing:6px;padding:14px 20px;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;display:inline-block;margin:12px 0;color:#0f766e;">${params.code}</div>
          <p style="color:#64748b;font-size:12px;">Valid for 10 minutes. If you did not request this, ignore this email.</p>
        </div>`
      : `<div dir="rtl" style="font-family:Tahoma,sans-serif;padding:24px;background:#f8fafc;border-radius:12px;text-align:right;">
          <h2 style="color:#0f172a;margin:0 0 12px;">بازیابی رمز عبور خانه‌یار</h2>
          <p style="color:#334155;">سلام ${params.userName}، برای تغییر رمز عبور خود از کد تایید زیر استفاده کنید:</p>
          <div dir="ltr" style="font-size:28px;font-weight:bold;letter-spacing:6px;padding:14px 20px;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;display:inline-block;margin:12px 0;color:#0f766e;">${params.code}</div>
          <p style="color:#64748b;font-size:12px;">اعتبار این کد ۱۰ دقیقه است و نباید در اختیار کسی قرار گیرد.</p>
        </div>`;

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: params.to,
      subject,
      text,
      html,
    });
    return;
  }

  if (process.env.RESEND_API_KEY) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || 'HomeYar <onboarding@resend.dev>',
        to: [params.to],
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      throw new Error(`Email provider error (${resp.status}): ${errBody}`);
    }
    return;
  }

  throw new Error('EMAIL_DELIVERY_NOT_CONFIGURED');
};

const sendRecoverySms = async (params: {
  to: string;
  code: string;
  language: 'fa' | 'en';
}): Promise<void> => {
  const webhookUrl = process.env.SMS_WEBHOOK_URL || '';
  if (!webhookUrl || !isSafeExternalHttpsUrl(webhookUrl)) {
    throw new Error('SMS_DELIVERY_NOT_CONFIGURED');
  }

  const message =
    params.language === 'en'
      ? `HomeYar verification code: ${params.code} (valid 10 mins)`
      : `خانه‌یار | کد بازیابی رمز عبور: ${params.code} (اعتبار ۱۰ دقیقه)`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (process.env.SMS_API_KEY) {
    headers.Authorization = `Bearer ${process.env.SMS_API_KEY}`;
    headers['x-api-key'] = process.env.SMS_API_KEY;
  }

  const resp = await fetch(webhookUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      to: params.to,
      phone: params.to,
      receptor: params.to,
      code: params.code,
      token: params.code,
      sender: process.env.SMS_SENDER || 'HomeYar',
      message,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    throw new Error(`SMS provider error (${resp.status}): ${errBody}`);
  }
};

const findServerUserByIdentifier = (rawId: string): ServerUserRecord | undefined => {
  const cleanId = normalizeDigits(rawId).toLowerCase();
  if (!cleanId) return undefined;
  return serverUsers.find(
    (u) =>
      u.username === cleanId ||
      u.identifier === cleanId ||
      (u.email && u.email.toLowerCase() === cleanId) ||
      (u.phone && u.phone === cleanId.replace(/[\s()-]/g, ''))
  );
};

app.post('/api/auth/register', (req, res) => {
  try {
    const {
      name,
      username,
      identifier,
      contact,
      email,
      phone,
      password,
      language,
      rehydrateWithoutEmail,
    } = req.body as {
      name?: string;
      username?: string;
      identifier?: string;
      contact?: string;
      email?: string;
      phone?: string;
      password?: string;
      language?: 'fa' | 'en';
      rehydrateWithoutEmail?: boolean;
    };

    const cleanName = String(name || '').trim();
    const cleanUsername = String(username || identifier || '').trim().toLowerCase();
    const cleanPassword = String(password || '').trim();
    const resolvedLang: 'fa' | 'en' = language === 'en' ? 'en' : 'fa';
    const parsedContact = parseContactInfo(contact, email, phone);

    if (!cleanName || !cleanUsername || cleanPassword.length < 4) {
      return res.status(400).json({
        error:
          resolvedLang === 'en'
            ? 'Please enter your full name, English username, and a password (min 4 chars).'
            : 'لطفاً نام و نام خانوادگی، نام کاربری انگلیسی و رمز عبور (حداقل ۴ کاراکتر) را وارد کنید.',
      });
    }

    if (!isValidEnglishUsername(cleanUsername)) {
      return res.status(400).json({
        error:
          resolvedLang === 'en'
            ? 'Username must consist of English letters/numbers only (min 3 chars).'
            : 'نام کاربری ورود باید فقط شامل حروف و اعداد انگلیسی (حداقل ۳ کاراکتر) باشد.',
      });
    }

    if (!parsedContact.email && rehydrateWithoutEmail !== true) {
      return res.status(400).json({
        error:
          resolvedLang === 'en'
            ? 'A valid email address is required for password recovery.'
            : 'وارد کردن یک آدرس ایمیل معتبر برای ارسال کد بازیابی رمز عبور الزامی است.',
      });
    }

    const exists = serverUsers.find(
      (u) =>
        u.username === cleanUsername ||
        u.identifier === cleanUsername ||
        (parsedContact.email && u.email === parsedContact.email) ||
        (parsedContact.phone && u.phone === parsedContact.phone)
    );
    if (exists) {
      return res.status(409).json({
        error:
          resolvedLang === 'en'
            ? 'An account with this username, email, or phone already exists. Please sign in.'
            : 'حسابی با این نام کاربری، ایمیل یا شماره موبایل قبلاً ثبت شده است. لطفاً وارد شوید.',
      });
    }

    const user: ServerUserRecord = {
      id: `usr_${Date.now()}`,
      name: cleanName,
      username: cleanUsername,
      identifier: cleanUsername,
      email: parsedContact.email,
      phone: parsedContact.phone,
      passwordHash: hashPasswordServer(cleanPassword),
      language: resolvedLang,
      createdAt: new Date().toISOString(),
    };
    serverUsers.push(user);
    savePersistedUsers(serverUsers);

    // Link newly registered user to any pre-existing home where their email/phone was already added
    let homeStoreChanged = false;
    const regContacts = [parsedContact.email, parsedContact.phone]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean);
    if (regContacts.length > 0) {
      Object.values(homeSyncStore).forEach((bundle) => {
        if (!bundle || !Array.isArray(bundle.members)) return;
        const matchedIdx = bundle.members.findIndex((m: any) => {
          if (!m || typeof m !== 'object') return false;
          const mEmail = String(m.email || '').trim().toLowerCase();
          const mPhone = String(m.phone || '').trim().toLowerCase();
          return (mEmail && regContacts.includes(mEmail)) || (mPhone && regContacts.includes(mPhone));
        });
        if (matchedIdx >= 0) {
          bundle.allowedUserIds = Array.from(new Set([...(bundle.allowedUserIds || []), user.id]));
          bundle.allowedIdentifiers = Array.from(
            new Set([...(bundle.allowedIdentifiers || []), user.id, user.username, ...regContacts])
          );
          bundle.members[matchedIdx] = {
            ...bundle.members[matchedIdx],
            userId: user.id,
            uid: user.id,
            username: user.username,
          };
          homeStoreChanged = true;
        }
      });
      if (homeStoreChanged) {
        savePersistedHomeSyncStore(homeSyncStore);
      }
    }

    const token = signSessionToken(user);

    return res.json({
      success: true,
      session: {
        userId: user.id,
        name: user.name,
        username: user.username,
        identifier: user.username,
        language: user.language,
        loggedInAt: new Date().toISOString(),
        token,
      },
    });
  } catch (err: any) {
    console.error('Registration failed:', err);
    return res.status(500).json({ error: 'ثبت‌نام با خطای سرور مواجه شد. لطفاً دوباره تلاش کنید.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { username, identifier, password } = req.body as {
      username?: string;
      identifier?: string;
      password?: string;
    };
    const cleanId = normalizeDigits(String(username || identifier || '')).toLowerCase();
    const cleanPassword = String(password || '').trim();

    if (/[^\x00-\x7F]/.test(cleanId)) {
      return res.status(400).json({
        error: 'نام کاربری باید فقط با حروف انگلیسی یا شماره/ایمیل معتبر وارد شود.',
      });
    }

    const found = findServerUserByIdentifier(cleanId);
    if (!found) {
      return res.status(401).json({
        error: 'نام کاربری یا رمز عبور مطابقت ندارد.',
        code: 'USER_NOT_FOUND',
      });
    }
    if (!verifyPasswordServer(cleanPassword, found.passwordHash)) {
      return res.status(401).json({
        error: 'نام کاربری یا رمز عبور مطابقت ندارد.',
        code: 'INVALID_CREDENTIALS',
      });
    }

    // Upgrade legacy hash automatically on successful login
    if (!found.passwordHash.startsWith('scrypt:')) {
      found.passwordHash = hashPasswordServer(cleanPassword);
      savePersistedUsers(serverUsers);
    }

    const token = signSessionToken(found);

    return res.json({
      success: true,
      userContact: {
        email: found.email,
        phone: found.phone,
      },
      session: {
        userId: found.id,
        name: found.name,
        username: found.username,
        identifier: found.username,
        language: found.language,
        loggedInAt: new Date().toISOString(),
        token,
      },
    });
  } catch (err: any) {
    console.error('Login failed:', err);
    return res.status(500).json({ error: 'ورود با خطای سرور مواجه شد. لطفاً دوباره تلاش کنید.' });
  }
});

app.get('/api/auth/session', (req, res) => {
  const session = verifyBearerSession(req);
  if (!session) {
    return res.status(401).json({
      valid: false,
      code: 'INVALID_SESSION',
      error: 'نشست شما معتبر نیست یا منقضی شده است. لطفاً یک بار خارج شده و مجدداً وارد شوید.',
    });
  }
  return res.json({
    valid: true,
    userId: session.userId,
    username: session.username,
    email: session.email,
  });
});

app.post('/api/auth/google-session', async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken) {
      return res.status(400).json({ error: 'Missing Firebase ID token' });
    }
    const candidateCfgPaths = [
      path.resolve(__dirname, 'firebase-applet-config.json'),
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
    ];
    const firebaseCfgPath = candidateCfgPaths.find((p) => fs.existsSync(p));
    if (!firebaseCfgPath) {
      return res.status(500).json({ error: 'Firebase configuration missing on server' });
    }
    const firebaseCfg = JSON.parse(fs.readFileSync(firebaseCfgPath, 'utf8'));
    const apiKey = String(firebaseCfg?.apiKey || '');
    if (!apiKey) {
      return res.status(500).json({ error: 'Firebase API key missing' });
    }

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!lookupRes.ok) {
      return res.status(401).json({ error: 'Invalid Firebase ID token' });
    }
    const lookupData = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; displayName?: string }>;
    };
    const fbUser = lookupData?.users?.[0];
    if (!fbUser?.localId) {
      return res.status(401).json({ error: 'Invalid Firebase user' });
    }
    const handle = (fbUser.email?.split('@')[0] || fbUser.localId)
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '_');
    const token = signSessionToken({
      id: fbUser.localId,
      username: handle,
      email: fbUser.email ? fbUser.email.toLowerCase() : undefined,
    });
    return res.json({
      success: true,
      token,
      user: {
        userId: fbUser.localId,
        username: handle,
        email: fbUser.email ? fbUser.email.toLowerCase() : undefined,
      },
    });
  } catch (err: any) {
    console.error('Google session verification failed:', err);
    return res.status(500).json({ error: 'خطا در تایید نشست گوگل' });
  }
});

interface ResetCodeEntry {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastRequestedAt: number;
  channel: 'email' | 'sms';
}

const serverResetCodes: Map<string, ResetCodeEntry> = new Map();
const resetIpWindow: Map<string, { count: number; resetAt: number }> = new Map();

interface WipeCodeEntry {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastRequestedAt: number;
  email: string;
}

const serverWipeCodes: Map<string, WipeCodeEntry> = new Map();
const wipeIpWindow: Map<string, { count: number; resetAt: number }> = new Map();

const hashOtp = (username: string, code: string): string =>
  crypto.createHmac('sha256', SERVER_AUTH_SECRET).update(`${username}:${code}`).digest('hex');

app.post('/api/auth/admin-register-member', async (req, res) => {
  try {
    const session = verifyBearerSession(req);
    if (!session) {
      return res.status(401).json({
        code: 'INVALID_SESSION',
        error: 'نشست شما معتبر نیست یا منقضی شده است. لطفاً یک بار خارج شده و مجدداً وارد شوید.',
      });
    }

    const {
      homeId,
      homeName,
      name,
      username,
      identifier,
      email,
      phone,
      password,
      language,
      role,
      relation,
      avatar,
    } = req.body as {
      homeId?: string;
      homeName?: string;
      name?: string;
      username?: string;
      identifier?: string;
      email?: string;
      phone?: string;
      password?: string;
      language?: 'fa' | 'en';
      role?: 'owner' | 'admin' | 'member' | 'guest';
      relation?: string;
      avatar?: string;
    };

    const cleanHomeId = String(homeId || '').trim();
    if (cleanHomeId) {
      const fbToken = String(req.headers['x-firebase-id-token'] || '').trim() || undefined;
      const acl = await verifyHomeAccess(cleanHomeId, session, fbToken);
      if (!acl.allowed || !acl.isAdmin) {
        return res.status(403).json({
          error: 'فقط مدیر یا مالک خانه اجازه ثبت مستقیم حساب برای اعضای این خانه را دارد.',
        });
      }
    }

    const cleanName = String(name || '').trim();
    const cleanUsername = String(username || identifier || '').trim().toLowerCase();
    const cleanPassword = String(password || '').trim();
    const resolvedLang: 'fa' | 'en' = language === 'en' ? 'en' : 'fa';
    const parsedContact = parseContactInfo(undefined, email, phone);

    if (!cleanName || !cleanUsername || cleanPassword.length < 4) {
      return res.status(400).json({
        error: 'لطفاً نام و نام خانوادگی، نام کاربری انگلیسی و رمز عبور اولیه (حداقل ۴ کاراکتر) را وارد کنید.',
      });
    }

    if (!isValidEnglishUsername(cleanUsername)) {
      return res.status(400).json({
        error: 'نام کاربری عضو باید فقط با حروف و اعداد انگلیسی (حداقل ۳ کاراکتر) وارد شود.',
      });
    }

    if ((role === 'admin' || role === 'owner') && !parsedContact.email) {
      return res.status(400).json({
        error: 'برای ایجاد حساب با دسترسی «مدیر خانواده» یا «مالک»، ثبت یک آدرس ایمیل معتبر الزامی است.',
      });
    }

    if (email && String(email).trim() && !parsedContact.email) {
      return res.status(400).json({
        error: 'فرمت آدرس ایمیل وارد شده معتبر نیست.',
      });
    }

    const memberMeta = {
      name: cleanName,
      relation: relation ? String(relation).trim() : 'عضو خانواده',
      role: role || 'member',
      avatar: avatar ? String(avatar) : undefined,
      homeName: homeName ? String(homeName).trim() : undefined,
    };

    const existing = serverUsers.find(
      (u) => u.username === cleanUsername || u.identifier === cleanUsername
    );
    if (existing) {
      const targetBundle = cleanHomeId ? homeSyncStore[cleanHomeId] : undefined;
      const belongsToCallerAdminHome =
        existing.id === session.userId ||
        (targetBundle &&
          isServerHomeAdminOrOwner(cleanHomeId, session) &&
          userExistsInBundle(targetBundle, existing));
      if (!belongsToCallerAdminHome) {
        return res.status(409).json({
          error: 'این نام کاربری قبلاً برای حساب دیگری ثبت شده است. لطفاً نام کاربری متفاوتی انتخاب کنید.',
        });
      }
      existing.name = cleanName;
      existing.username = cleanUsername;
      existing.passwordHash = hashPasswordServer(cleanPassword);
      existing.language = resolvedLang;
      if (parsedContact.email) existing.email = parsedContact.email;
      if (parsedContact.phone) existing.phone = parsedContact.phone;
      savePersistedUsers(serverUsers);
      if (cleanHomeId) {
        grantServerUserAccessToHomeBundle(cleanHomeId, session, existing, memberMeta);
      }
      return res.json({ success: true, userId: existing.id, username: existing.username, updated: true });
    }

    const user: ServerUserRecord = {
      id: `usr_${Date.now()}`,
      name: cleanName,
      username: cleanUsername,
      identifier: cleanUsername,
      email: parsedContact.email,
      phone: parsedContact.phone,
      passwordHash: hashPasswordServer(cleanPassword),
      language: resolvedLang,
      createdAt: new Date().toISOString(),
    };
    serverUsers.push(user);
    savePersistedUsers(serverUsers);
    if (cleanHomeId) {
      grantServerUserAccessToHomeBundle(cleanHomeId, session, user, memberMeta);
    }
    return res.json({ success: true, userId: user.id, username: user.username, updated: false });
  } catch (err: any) {
    console.error('Member registration failed:', err);
    return res.status(500).json({ error: 'ثبت حساب عضو خانواده با خطا مواجه شد.' });
  }
});

app.post('/api/auth/request-reset', async (req, res) => {
  try {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const ipStats = resetIpWindow.get(ip);
    if (ipStats && now < ipStats.resetAt) {
      if (ipStats.count >= 12) {
        return res.status(429).json({
          error: 'تعداد درخواست‌های بازیابی رمز عبور بیش از حد مجاز است. لطفاً چند دقیقه صبر کنید.',
        });
      }
      ipStats.count += 1;
    } else {
      resetIpWindow.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    }

    const rawId = String(req.body?.identifier || '');
    const preferredChannel = (req.body?.preferredChannel || 'auto') as 'auto' | 'email' | 'sms';
    const cleanId = normalizeDigits(rawId).toLowerCase();

    if (!cleanId) {
      return res.status(400).json({ error: 'نام کاربری، ایمیل یا شماره موبایل ثبت‌شده را وارد کنید.' });
    }

    const found = findServerUserByIdentifier(cleanId);

    if (!found) {
      if (!isEmailDeliveryConfigured()) {
        return res.status(503).json({
          deliveryConfigured: false,
          error:
            'سرویس ارسال ایمیل (SMTP) روی سرور تنظیم نشده است. لطفاً مقادیر SMTP_HOST، SMTP_PORT، SMTP_USER و SMTP_PASS را در تنظیمات سرور قرار دهید یا از مدیر خانه بخواهید رمز را بازنشانی کند.',
        });
      }
      return res.status(404).json({
        error: 'حساب کاربری با این نام کاربری یا ایمیل یافت نشد.',
      });
    }

    // Determine registered contact channel on the server record (email-first; SMS only if gateway configured)
    let targetChannel: 'email' | 'sms' | null = null;
    if (preferredChannel === 'sms') {
      if (!isSmsDeliveryConfigured()) {
        return res.status(400).json({
          error: 'درگاه پیامک در حال حاضر متصل نیست؛ لطفاً بازیابی را از طریق ایمیل انجام دهید.',
        });
      }
      if (!found.phone) {
        return res.status(400).json({
          error: 'برای این حساب شماره موبایل ثبت نشده است.',
        });
      }
      targetChannel = 'sms';
    } else if (found.email) {
      targetChannel = 'email';
    } else if (found.phone && isSmsDeliveryConfigured()) {
      targetChannel = 'sms';
    }

    if (!targetChannel) {
      return res.status(400).json({
        error:
          'برای این حساب آدرس ایمیل ثبت نشده است (در حال حاضر بازیابی رمز فقط از طریق ایمیل امکان‌پذیر است). لطفاً از مدیر یا مالک خانه بخواهید از بخش اعضای خانواده رمز شما را بازنشانی کند.',
      });
    }

    if (targetChannel === 'email' && !isEmailDeliveryConfigured()) {
      return res.status(503).json({
        deliveryConfigured: false,
        error:
          'سرویس ارسال ایمیل (SMTP) روی سرور تنظیم نشده است و امکان ارسال امن کد تایید وجود ندارد. لطفاً SMTP_USER و SMTP_PASS را در تنظیمات سرور وارد کنید یا از مدیر خانه بخواهید رمز را بازنشانی کند.',
      });
    }

    if (targetChannel === 'sms' && !isSmsDeliveryConfigured()) {
      return res.status(503).json({
        deliveryConfigured: false,
        error: 'درگاه پیامک روی سرور تنظیم نشده است. لطفاً از بازیابی ایمیلی استفاده کنید.',
      });
    }

    const existingOtp = serverResetCodes.get(found.username);
    if (existingOtp && now - existingOtp.lastRequestedAt < 45 * 1000) {
      const waitSec = Math.ceil((45 * 1000 - (now - existingOtp.lastRequestedAt)) / 1000);
      return res.status(429).json({
        error: `لطفاً ${waitSec} ثانیه تا درخواست مجدد کد بازیابی صبر کنید.`,
      });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    serverResetCodes.set(found.username, {
      codeHash: hashOtp(found.username, otpCode),
      expiresAt: now + 10 * 60 * 1000,
      attempts: 0,
      lastRequestedAt: now,
      channel: targetChannel,
    });

    if (targetChannel === 'email' && found.email) {
      await sendVerificationEmail({
        to: found.email,
        code: otpCode,
        userName: found.name,
        language: found.language,
        purpose: 'password_reset',
      });
      return res.json({
        success: true,
        deliveryChannel: 'email',
        maskedDestination: maskEmailAddress(found.email),
        expiresInMinutes: 10,
      });
    }

    if (targetChannel === 'sms' && found.phone) {
      await sendRecoverySms({
        to: found.phone,
        code: otpCode,
        language: found.language,
      });
      return res.json({
        success: true,
        deliveryChannel: 'sms',
        maskedDestination: maskPhoneNumber(found.phone),
        expiresInMinutes: 10,
      });
    }

    return res.status(400).json({ error: 'امکان ارسال کد بازیابی فراهم نشد.' });
  } catch (err: any) {
    console.error('Reset request delivery error:', err);
    return res.status(502).json({
      error: 'خطا در ارسال کد تایید به ایمیل یا موبایل. لطفاً تنظیمات سرویس ارسال سرور را بررسی کنید.',
    });
  }
});

app.post('/api/auth/reset-password', (req, res) => {
  try {
    const { mode, identifier, verificationInput, newPassword, name } = req.body as {
      mode?: 'admin' | 'self';
      identifier?: string;
      verificationInput?: string;
      newPassword?: string;
      name?: string;
    };

    const cleanId = normalizeDigits(String(identifier || '')).toLowerCase();
    const cleanPass = String(newPassword || '').trim();
    if (!cleanId || cleanPass.length < 4) {
      return res.status(400).json({ error: 'شناسه حساب و رمز عبور جدید (حداقل ۴ کاراکتر) الزامی است.' });
    }

    const found = findServerUserByIdentifier(cleanId);

    if (mode !== 'admin') {
      if (!found) {
        return res.status(403).json({ error: 'کد تایید نامعتبر یا منقضی شده است.' });
      }

      const resetEntry = serverResetCodes.get(found.username);
      const cleanVerify = normalizeDigits(String(verificationInput || '')).trim();

      if (!resetEntry || resetEntry.expiresAt <= Date.now()) {
        serverResetCodes.delete(found.username);
        return res.status(403).json({ error: 'کد تایید منقضی شده است. لطفاً دوباره کد جدید دریافت کنید.' });
      }

      resetEntry.attempts += 1;
      if (resetEntry.attempts > 5) {
        serverResetCodes.delete(found.username);
        return res.status(429).json({
          error: 'تعداد تلاش‌های اشتباه بیش از حد مجاز بود. لطفاً کد جدید درخواست کنید.',
        });
      }

      const expectedBuf = Buffer.from(resetEntry.codeHash, 'hex');
      const actualBuf = Buffer.from(hashOtp(found.username, cleanVerify), 'hex');
      const matchesCode =
        /^\d{6}$/.test(cleanVerify) &&
        expectedBuf.length === actualBuf.length &&
        crypto.timingSafeEqual(expectedBuf, actualBuf);

      if (!matchesCode) {
        return res.status(403).json({ error: 'کد تایید ۶ رقمی وارد شده نادرست است.' });
      }

      serverResetCodes.delete(found.username);
      found.passwordHash = hashPasswordServer(cleanPass);
      savePersistedUsers(serverUsers);
      return res.json({ success: true });
    }

    // Admin reset mode requires an authenticated server session token
    const session = verifyBearerSession(req);
    if (!session) {
      return res.status(401).json({
        code: 'INVALID_SESSION',
        error: 'نشست شما معتبر نیست یا منقضی شده است. لطفاً یک بار خارج شده و مجدداً وارد شوید.',
      });
    }

    const cleanHomeId = String((req.body as any)?.homeId || '').trim();
    if (cleanHomeId && !isServerHomeAdminOrOwner(cleanHomeId, session)) {
      return res.status(403).json({
        error: 'فقط مدیر یا مالک خانه اجازه بازنشانی رمز اعضای این خانه را دارد.',
      });
    }

    if (found && found.id !== session.userId) {
      const callerAdminBundles = Object.values(homeSyncStore).filter((b) =>
        isServerHomeAdminOrOwner(b.homeId, session)
      );
      if (callerAdminBundles.length > 0 && !callerAdminBundles.some((b) => userExistsInBundle(b, found))) {
        return res.status(403).json({
          error: 'شما مجاز به تغییر رمز این حساب کاربری نیستید.',
        });
      }
    }

    let targetUser: ServerUserRecord;
    if (!found) {
      targetUser = {
        id: `usr_${Date.now()}`,
        name: String(name || 'کاربر خانه‌یار').trim(),
        username: cleanId,
        identifier: cleanId,
        passwordHash: hashPasswordServer(cleanPass),
        language: 'fa',
        createdAt: new Date().toISOString(),
      };
      serverUsers.push(targetUser);
      savePersistedUsers(serverUsers);
    } else {
      found.passwordHash = hashPasswordServer(cleanPass);
      targetUser = found;
      savePersistedUsers(serverUsers);
    }

    if (cleanHomeId) {
      grantServerUserAccessToHomeBundle(cleanHomeId, session, targetUser, {
        name: String(name || targetUser.name).trim(),
      });
    }

    return res.json({ success: true, userId: targetUser.id, username: targetUser.username });
  } catch (err: any) {
    console.error('Password reset failed:', err);
    return res.status(500).json({ error: 'بازنشانی رمز عبور با خطای سرور مواجه شد.' });
  }
});

app.post('/api/auth/request-wipe-code', async (req, res) => {
  try {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const ipStats = wipeIpWindow.get(ip);
    if (ipStats && now < ipStats.resetAt) {
      if (ipStats.count >= 10) {
        return res.status(429).json({
          error: 'تعداد درخواست‌های کد تایید پاک‌سازی بیش از حد مجاز است. لطفاً چند دقیقه صبر کنید.',
        });
      }
      ipStats.count += 1;
    } else {
      wipeIpWindow.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    }

    const authHeader = String(req.headers.authorization || '').trim();
    const session = authHeader ? verifyBearerSession(req) : null;
    if (authHeader && !session) {
      return res.status(401).json({
        error: 'نشست شما منقضی شده یا نامعتبر است. لطفاً مجدداً وارد حساب خود شوید.',
      });
    }

    const rawIdentifier = String(session?.username || req.body?.identifier || '').trim();
    const rawEmail = String(req.body?.email || '').trim();
    const parsedEmail = parseContactInfo(undefined, rawEmail).email;
    const found = rawIdentifier ? findServerUserByIdentifier(rawIdentifier) : undefined;
    const resolvedLang: 'fa' | 'en' =
      req.body?.language === 'en' || found?.language === 'en' ? 'en' : 'fa';

    // Require either a valid authenticated session OR a registered server user with a stored email
    if (!session && !found?.email) {
      return res.status(401).json({
        error:
          resolvedLang === 'en'
            ? 'Please sign in again before requesting a data-wipe verification code.'
            : 'برای ارسال کد تایید پاک‌سازی داده‌ها، لطفاً یک‌بار خارج شده و مجدداً وارد حساب خود شوید.',
      });
    }

    // Bind strictly to authenticated account/server email first; only fall back to parsedEmail if account has no stored email
    const targetEmail = session
      ? session.email || found?.email || parsedEmail
      : found?.email;

    if (!targetEmail) {
      return res.status(400).json({
        error:
          resolvedLang === 'en'
            ? 'No valid email address is registered for the admin account. Please register an admin email in Family Members first.'
            : 'برای حساب مدیر/مالک خانه هیچ آدرس ایمیل معتبری ثبت نشده است. ابتدا در بخش «اعضای خانواده» یک ایمیل برای مدیر ثبت کنید.',
      });
    }

    if (!isEmailDeliveryConfigured()) {
      return res.status(503).json({
        deliveryConfigured: false,
        error:
          resolvedLang === 'en'
            ? 'Email delivery (SMTP / Resend) is not configured on the server. Data wipe verification codes can only be sent via email.'
            : 'سرویس ارسال ایمیل (SMTP یا Resend) روی سرور تنظیم نشده است. کد تایید پاک‌سازی داده‌ها حتماً باید از طریق ایمیل ارسال شود.',
      });
    }

    const existingWipe = serverWipeCodes.get(targetEmail);
    if (existingWipe && now - existingWipe.lastRequestedAt < 45 * 1000) {
      const waitSec = Math.ceil((45 * 1000 - (now - existingWipe.lastRequestedAt)) / 1000);
      return res.status(429).json({
        error:
          resolvedLang === 'en'
            ? `Please wait ${waitSec} seconds before requesting another verification code.`
            : `لطفاً ${waitSec} ثانیه تا درخواست مجدد کد تایید صبر کنید.`,
      });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    serverWipeCodes.set(targetEmail, {
      codeHash: hashOtp(`wipe:${targetEmail}`, otpCode),
      expiresAt: now + 10 * 60 * 1000,
      attempts: 0,
      lastRequestedAt: now,
      email: targetEmail,
    });

    await sendVerificationEmail({
      to: targetEmail,
      code: otpCode,
      userName: String(req.body?.userName || found?.name || (resolvedLang === 'en' ? 'Admin' : 'مدیر خانه')),
      language: resolvedLang,
      purpose: 'data_wipe',
    });

    return res.json({
      success: true,
      deliveryChannel: 'email',
      maskedDestination: maskEmailAddress(targetEmail),
      expiresInMinutes: 10,
    });
  } catch (err: any) {
    console.error('Data wipe verification email error:', err);
    return res.status(502).json({
      error: 'خطا در ارسال کد تایید پاک‌سازی به ایمیل. لطفاً تنظیمات ارسال ایمیل سرور را بررسی کنید.',
    });
  }
});

app.post('/api/auth/verify-wipe-code', (req, res) => {
  try {
    const authHeader = String(req.headers.authorization || '').trim();
    const session = authHeader ? verifyBearerSession(req) : null;
    if (authHeader && !session) {
      return res.status(401).json({
        error: 'نشست شما منقضی شده است. لطفاً مجدداً وارد شوید.',
      });
    }

    const rawIdentifier = String(session?.username || req.body?.identifier || '').trim();
    const rawEmail = String(req.body?.email || '').trim();
    const cleanCode = normalizeDigits(String(req.body?.code || '')).trim();
    const parsedEmail = parseContactInfo(undefined, rawEmail).email;
    const found = rawIdentifier ? findServerUserByIdentifier(rawIdentifier) : undefined;

    const targetEmail = session
      ? session.email || found?.email || parsedEmail
      : found?.email;

    if (!targetEmail) {
      return res.status(400).json({
        error: 'ایمیل مدیر برای بررسی کد تایید مشخص نیست.',
      });
    }

    const entry = serverWipeCodes.get(targetEmail);
    if (!entry || entry.expiresAt <= Date.now()) {
      serverWipeCodes.delete(targetEmail);
      return res.status(403).json({
        error: 'کد تایید منقضی شده یا درخواست نشده است. لطفاً دوباره کد جدید دریافت کنید.',
      });
    }

    entry.attempts += 1;
    if (entry.attempts > 5) {
      serverWipeCodes.delete(targetEmail);
      return res.status(429).json({
        error: 'تعداد تلاش‌های اشتباه بیش از حد مجاز بود. لطفاً کد جدید به ایمیل درخواست کنید.',
      });
    }

    const expectedBuf = Buffer.from(entry.codeHash, 'hex');
    const actualBuf = Buffer.from(hashOtp(`wipe:${targetEmail}`, cleanCode), 'hex');
    const matchesCode =
      /^\d{6}$/.test(cleanCode) &&
      expectedBuf.length === actualBuf.length &&
      crypto.timingSafeEqual(expectedBuf, actualBuf);

    if (!matchesCode) {
      return res.status(403).json({
        error: 'کد تایید ۶ رقمی وارد شده نادرست است.',
      });
    }

    serverWipeCodes.delete(targetEmail);
    return res.json({ success: true, verified: true });
  } catch (err: any) {
    console.error('Wipe verification failed:', err);
    return res.status(500).json({ error: 'بررسی کد تایید پاک‌سازی با خطا مواجه شد.' });
  }
});

app.put('/api/auth/profile', (req, res) => {
  try {
    const session = verifyBearerSession(req);
    if (!session) {
      return res.status(401).json({
        code: 'INVALID_SESSION',
        error: 'نشست شما منقضی شده یا معتبر نیست. لطفاً مجدداً وارد شوید.',
      });
    }

    const {
      name,
      email,
      phone,
      avatar,
      currentPassword,
      newPassword,
      language,
    } = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      avatar?: string;
      currentPassword?: string;
      newPassword?: string;
      language?: 'fa' | 'en';
    };

    const cleanName = String(name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'نام نمایشی نمی‌تواند خالی باشد.' });
    }

    const rawEmail = String(email || '').trim();
    const rawPhone = String(phone || '').trim();
    const parsedContact = parseContactInfo(undefined, rawEmail || undefined, rawPhone || undefined);
    if (rawEmail && !parsedContact.email) {
      return res.status(400).json({ error: 'فرمت آدرس ایمیل وارد شده معتبر نیست.' });
    }

    const cleanNewPass = String(newPassword || '').trim();
    if (cleanNewPass && cleanNewPass.length < 4) {
      return res.status(400).json({ error: 'رمز عبور جدید باید حداقل ۴ کاراکتر باشد.' });
    }

    const found = serverUsers.find(
      (u) => u.id === session.userId || (session.username && u.username === session.username)
    );
    const previousName = found?.name || '';

    if (found) {
      if (parsedContact.email) {
        const emailConflict = serverUsers.find(
          (u) => u.id !== found.id && u.email && u.email.toLowerCase() === parsedContact.email
        );
        if (emailConflict) {
          return res.status(409).json({
            error: 'این آدرس ایمیل قبلاً برای حساب دیگری ثبت شده است.',
          });
        }
      }
      if (parsedContact.phone) {
        const phoneConflict = serverUsers.find(
          (u) => u.id !== found.id && u.phone && u.phone === parsedContact.phone
        );
        if (phoneConflict) {
          return res.status(409).json({
            error: 'این شماره تماس قبلاً برای حساب دیگری ثبت شده است.',
          });
        }
      }

      if (cleanNewPass) {
        const cleanCurrent = String(currentPassword || '').trim();
        if (!cleanCurrent || !verifyPasswordServer(cleanCurrent, found.passwordHash)) {
          return res.status(403).json({
            error: 'رمز عبور فعلی نادرست است.',
          });
        }
        found.passwordHash = hashPasswordServer(cleanNewPass);
      }

      found.name = cleanName;
      found.email = rawEmail ? parsedContact.email : undefined;
      found.phone = rawPhone ? parsedContact.phone : undefined;
      if (language === 'fa' || language === 'en') {
        found.language = language;
      }
      savePersistedUsers(serverUsers);
    }

    const safeAvatar =
      typeof avatar === 'string' && avatar.trim() && avatar.length <= 280_000
        ? avatar.trim()
        : undefined;

    const now = new Date().toISOString();
    const touchedHomes: string[] = [];
    Object.values(homeSyncStore).forEach((bundle) => {
      if (!userCanAccessServerHome(bundle.homeId, session)) return;
      let changed = false;

      if (bundle.home && bundle.home.ownerId === session.userId && bundle.home.ownerName !== cleanName) {
        bundle.home = { ...bundle.home, ownerName: cleanName };
        changed = true;
      }

      const sessionEmail = (session.email || '').toLowerCase();
      if (Array.isArray(bundle.members)) {
        bundle.members = bundle.members.map((m: any) => {
          const matchesId = m?.id === session.userId;
          const matchesEmail =
            Boolean(sessionEmail) &&
            typeof m?.email === 'string' &&
            m.email.toLowerCase() === sessionEmail;
          const matchesName =
            Boolean(previousName) &&
            typeof m?.name === 'string' &&
            m.name.trim().toLowerCase() === previousName.trim().toLowerCase();
          if (matchesId || matchesEmail || matchesName) {
            changed = true;
            return {
              ...m,
              name: cleanName,
              email: rawEmail ? parsedContact.email : m.email,
              phone: rawPhone ? parsedContact.phone : m.phone,
              avatar: safeAvatar !== undefined ? safeAvatar : m.avatar,
            };
          }
          return m;
        });
      }

      if (parsedContact.email && Array.isArray(bundle.allowedIdentifiers)) {
        if (!bundle.allowedIdentifiers.includes(parsedContact.email)) {
          bundle.allowedIdentifiers.push(parsedContact.email);
          changed = true;
        }
      }

      if (changed) {
        bundle.updatedAt = now;
        bundle.updatedByUserId = session.userId;
        touchedHomes.push(bundle.homeId);
      }
    });

    if (touchedHomes.length > 0) {
      savePersistedHomeSyncStore(homeSyncStore);
      touchedHomes.forEach((hId) => {
        broadcastSseEvent(hId, 'home_sync', {
          homeId: hId,
          updatedAt: now,
          updatedByUserId: session.userId,
        });
      });
    }

    const updatedToken = signSessionToken({
      id: found?.id || session.userId,
      username: found?.username || session.username,
      email: found ? found.email : parsedContact.email || session.email,
    });

    return res.json({
      success: true,
      userContact: {
        email: found ? found.email : parsedContact.email || session.email,
        phone: found ? found.phone : parsedContact.phone,
      },
      session: {
        userId: found?.id || session.userId,
        name: cleanName,
        username: found?.username || session.username,
        identifier: found?.username || session.username,
        language: found?.language || (language === 'en' ? 'en' : 'fa'),
        loggedInAt: now,
        token: updatedToken,
      },
    });
  } catch (err: any) {
    console.error('Profile update failed:', err);
    return res.status(500).json({ error: 'به‌روزرسانی پروفایل با خطای سرور مواجه شد.' });
  }
});

app.post('/api/invites/create', async (req, res) => {
  try {
    const session = verifyBearerSession(req);
    if (!session) {
      return res.status(401).json({
        code: 'INVALID_SESSION',
        error: 'نشست شما معتبر نیست. لطفاً مجدداً وارد شوید.',
      });
    }
    const { code, homeId, homeName, role, relation, invitedName, createdByName } = req.body as Partial<ServerInviteRecord>;
    const normalizedHomeId = String(homeId || '').trim();
    if (!normalizedHomeId) {
      return res.status(400).json({ error: 'شناسه خانه نامعتبر است.' });
    }
    const fbToken = String(req.headers['x-firebase-id-token'] || '').trim() || undefined;
    const acl = await verifyHomeAccess(normalizedHomeId, session, fbToken);
    if (!acl.allowed || !acl.isAdmin) {
      return res.status(403).json({ error: 'فقط مدیر یا مالک خانه می‌تواند کد دعوت بسازد.' });
    }
    const normalizedCode = String(code || `HY-${Math.random().toString(36).substring(2, 10)}`).trim();
    const safeRole = role === 'admin' || role === 'member' || role === 'guest' || role === 'owner' ? role : 'member';

    const record: ServerInviteRecord = {
      code: normalizedCode,
      homeId: normalizedHomeId,
      homeName: String(homeName || 'خانه‌یار'),
      role: safeRole,
      relation: String(relation || 'عضو خانواده'),
      invitedName: invitedName ? String(invitedName).trim() : undefined,
      createdByName: String(createdByName || 'مدیر خانه'),
      createdByUserId: session.userId,
      createdAt: new Date().toISOString(),
      redeemedCount: 0,
    };

    serverInvites.set(normalizedCode, record);
    savePersistedInvites(serverInvites);

    // Ensure creator/home sync store allows invited user access once created
    if (homeSyncStore[record.homeId] && !homeSyncStore[record.homeId].allowedUserIds.includes(session.userId)) {
      homeSyncStore[record.homeId].allowedUserIds.push(session.userId);
      savePersistedHomeSyncStore(homeSyncStore);
    }

    return res.json({ success: true, invite: record });
  } catch (err: any) {
    console.error('Invite creation failed:', err);
    return res.status(500).json({ error: 'ایجاد کد دعوت با خطا مواجه شد.' });
  }
});

app.get('/api/invites/:code', (req, res) => {
  const code = String(req.params.code || '').trim();
  let invite = serverInvites.get(code);
  if (!invite) {
    for (const [k, v] of serverInvites.entries()) {
      if (k.toUpperCase() === code.toUpperCase()) {
        invite = v;
        break;
      }
    }
  }
  if (!invite) {
    return res.status(404).json({ error: 'کد دعوت یافت نشد یا منقضی شده است.' });
  }
  return res.json({ success: true, invite });
});

app.post('/api/invites/redeem', (req, res) => {
  const session = verifyBearerSession(req);
  const code = String(req.body?.code || '').trim();
  let matchedKey = code;
  let invite = serverInvites.get(code);
  if (!invite) {
    for (const [k, v] of serverInvites.entries()) {
      if (k.toUpperCase() === code.toUpperCase()) {
        matchedKey = k;
        invite = v;
        break;
      }
    }
  }
  if (!invite) {
    return res.status(404).json({ error: 'کد دعوت معتبر نیست.' });
  }
  invite.redeemedCount += 1;
  serverInvites.set(matchedKey, invite);
  savePersistedInvites(serverInvites);

  // Grant the redeeming authenticated user access to this home's server sync bundle
  if (session && homeSyncStore[invite.homeId]) {
    const bundle = homeSyncStore[invite.homeId];
    if (!bundle.allowedUserIds.includes(session.userId)) {
      bundle.allowedUserIds.push(session.userId);
    }
    collectIdentifiersForSession(session).forEach((ident) => {
      if (!bundle.allowedIdentifiers.includes(ident)) {
        bundle.allowedIdentifiers.push(ident);
      }
    });
    savePersistedHomeSyncStore(homeSyncStore);
    broadcastSseEvent(invite.homeId, 'home_sync', {
      homeId: invite.homeId,
      updatedAt: new Date().toISOString(),
      updatedByUserId: session.userId,
    });
  }

  return res.json({ success: true, invite });
});

app.patch('/api/invites/:code', (req, res) => {
  const session = verifyBearerSession(req);
  if (!session) {
    return res.status(401).json({
      code: 'INVALID_SESSION',
      error: 'نشست شما معتبر نیست. لطفاً مجدداً وارد شوید.',
    });
  }
  const code = String(req.params.code || '').trim();
  let matchedKey = code;
  let invite = serverInvites.get(code);
  if (!invite) {
    for (const [k, v] of serverInvites.entries()) {
      if (k.toUpperCase() === code.toUpperCase()) {
        matchedKey = k;
        invite = v;
        break;
      }
    }
  }
  if (!invite) {
    return res.status(404).json({ error: 'کد دعوت یافت نشد.' });
  }
  const canManageInvite =
    invite.createdByUserId === session.userId ||
    (homeSyncStore[invite.homeId] ? isServerHomeAdminOrOwner(invite.homeId, session) : !invite.createdByUserId);
  if (!canManageInvite) {
    return res.status(403).json({ error: 'فقط مدیر یا سازنده کد دعوت مجاز به ویرایش آن است.' });
  }
  const { invitedName, relation, role } = req.body || {};
  const safeRole =
    role === 'admin' || role === 'member' || role === 'guest' || role === 'owner'
      ? role
      : invite.role;
  const updated: ServerInviteRecord = {
    ...invite,
    invitedName: invitedName !== undefined ? String(invitedName).trim() || undefined : invite.invitedName,
    relation: relation !== undefined ? String(relation).trim() || invite.relation : invite.relation,
    role: safeRole,
  };
  serverInvites.set(matchedKey, updated);
  savePersistedInvites(serverInvites);
  return res.json({ success: true, invite: updated });
});

app.delete('/api/invites/:code', (req, res) => {
  const session = verifyBearerSession(req);
  if (!session) {
    return res.status(401).json({
      code: 'INVALID_SESSION',
      error: 'نشست شما معتبر نیست. لطفاً مجدداً وارد شوید.',
    });
  }
  const code = String(req.params.code || '').trim();
  let matchedKey: string | null = null;
  let invite = serverInvites.get(code);
  if (invite) {
    matchedKey = code;
  } else {
    for (const [k, v] of serverInvites.entries()) {
      if (k.toUpperCase() === code.toUpperCase()) {
        matchedKey = k;
        invite = v;
        break;
      }
    }
  }
  if (!invite || !matchedKey) {
    return res.json({ success: true });
  }
  const canManageInvite =
    invite.createdByUserId === session.userId ||
    (homeSyncStore[invite.homeId] ? isServerHomeAdminOrOwner(invite.homeId, session) : !invite.createdByUserId);
  if (!canManageInvite) {
    return res.status(403).json({ error: 'فقط مدیر یا سازنده کد دعوت مجاز به لغو آن است.' });
  }
  serverInvites.delete(matchedKey);
  savePersistedInvites(serverInvites);
  return res.json({ success: true });
});

// Multi-Device Home Sync Bundle Endpoints for Non-Google (Username/Password) Users
app.get('/api/sync/homes-bundle', (req, res) => {
  try {
    const session = verifyBearerSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Authentication required to pull synced homes' });
    }

    const sessionIds = collectIdentifiersForSession(session);
    const accessibleBundles: ServerHomeBundleRecord[] = [];

    Object.values(homeSyncStore).forEach((bundle) => {
      if (!bundle || !bundle.homeId) return;
      const memberMatches =
        Array.isArray(bundle.members) &&
        bundle.members.find((m: any) => {
          if (!m || typeof m !== 'object') return false;
          const candidates = [m.uid, m.userId, m.id, m.username, m.identifier, m.email, m.phone]
            .map((v) => String(v || '').trim().toLowerCase())
            .filter(Boolean);
          return candidates.some((c) => sessionIds.includes(c));
        });

      const isAllowed =
        bundle.ownerUserId === session.userId ||
        (Array.isArray(bundle.allowedUserIds) && bundle.allowedUserIds.includes(session.userId)) ||
        (Array.isArray(bundle.allowedIdentifiers) &&
          bundle.allowedIdentifiers.some((id) => sessionIds.includes(String(id).toLowerCase()))) ||
        Boolean(memberMatches);

      if (isAllowed) {
        const enrichedMembers = Array.isArray(bundle.members)
          ? bundle.members.map((m: any) => {
              if (!m || typeof m !== 'object') return m;
              const lookupIds = [m.userId, m.uid, m.username, m.identifier, m.email, m.phone]
                .map((v) => String(v || '').trim().toLowerCase())
                .filter(Boolean);
              const linkedUser = lookupIds.length
                ? serverUsers.find((u) => {
                    const uVals = [u.id, u.username, u.identifier, u.email, u.phone]
                      .map((v) => String(v || '').trim().toLowerCase())
                      .filter(Boolean);
                    return uVals.some((uv) => lookupIds.includes(uv));
                  })
                : undefined;
              if (!linkedUser) return m;
              return {
                ...m,
                userId: m.userId || linkedUser.id,
                uid: m.uid || linkedUser.id,
                username: m.username || linkedUser.username,
              };
            })
          : [];

        const resolvedRole =
          bundle.ownerUserId === session.userId || bundle.home?.ownerId === session.userId
            ? 'owner'
            : (memberMatches as any)?.role || bundle.home?.userRole || 'member';

        accessibleBundles.push({
          ...bundle,
          home: {
            ...(bundle.home || { id: bundle.homeId }),
            userRole: resolvedRole,
          },
          members: enrichedMembers,
        });
      }
    });

    accessibleBundles.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    return res.json({
      success: true,
      bundles: accessibleBundles,
      serverTimestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Failed to load synced homes:', err);
    return res.status(500).json({ error: 'بارگذاری داده‌های همگام‌سازی با خطا مواجه شد.' });
  }
});

app.post('/api/sync/homes-bundle', (req, res) => {
  try {
    const session = verifyBearerSession(req);
    if (!session) {
      return res.status(401).json({ error: 'Authentication required to push synced homes' });
    }

    const incomingBundles = Array.isArray(req.body?.bundles) ? req.body.bundles : [];
    const now = new Date().toISOString();
    const updatedHomeIds: string[] = [];
    let aclOnlyUpdated = false;

    incomingBundles.forEach((incoming: any) => {
      const homeId = String(incoming?.homeId || '').trim();
      if (!homeId || !/^[a-zA-Z0-9_\-]{1,128}$/.test(homeId)) return;

      const existing = homeSyncStore[homeId];
      if (existing && !userCanAccessServerHome(homeId, session)) {
        return;
      }

      const allowedUserIds = new Set<string>(existing?.allowedUserIds || []);
      const allowedIdentifiers = new Set<string>(existing?.allowedIdentifiers || []);

      allowedUserIds.add(existing?.ownerUserId || session.userId);
      allowedUserIds.add(session.userId);
      collectIdentifiersForSession(session).forEach((ident) => allowedIdentifiers.add(ident));

      const rawMembersList: Array<Record<string, any>> = Array.isArray(incoming?.members)
        ? incoming.members
        : [];
      const existingMembersList: Array<Record<string, any>> = Array.isArray(existing?.members)
        ? existing.members
        : [];

      const membersList = rawMembersList.map((m) => {
        if (!m || typeof m !== 'object') return m;
        const prevMember = existingMembersList.find((em) => em && em.id === m.id);
        const mergedMember: Record<string, any> = {
          ...m,
          userId: m.userId || prevMember?.userId,
          uid: m.uid || prevMember?.uid,
          username: m.username || prevMember?.username,
          email: m.email || prevMember?.email || '',
          phone: m.phone || prevMember?.phone || '',
        };
        const candidates = [
          mergedMember.userId,
          mergedMember.uid,
          mergedMember.id,
          mergedMember.username,
          mergedMember.identifier,
          mergedMember.email,
          mergedMember.phone,
        ]
          .map((v) => String(v || '').trim().toLowerCase())
          .filter(Boolean);
        candidates.forEach((c) => {
          allowedIdentifiers.add(c);
          const matchedUser = findServerUserByIdentifier(c);
          if (matchedUser) {
            allowedUserIds.add(matchedUser.id);
            if (!mergedMember.userId) mergedMember.userId = matchedUser.id;
            if (!mergedMember.uid) mergedMember.uid = matchedUser.id;
            if (!mergedMember.username) mergedMember.username = matchedUser.username;
          }
        });
        if (typeof mergedMember.userId === 'string' && mergedMember.userId.trim()) {
          allowedUserIds.add(mergedMember.userId.trim());
        }
        if (typeof mergedMember.uid === 'string' && mergedMember.uid.trim()) {
          allowedUserIds.add(mergedMember.uid.trim());
        }
        return mergedMember;
      });

      const incomingUpdatedAt = typeof incoming?.updatedAt === 'string' ? incoming.updatedAt : now;
      if (existing && existing.updatedAt && incomingUpdatedAt < existing.updatedAt && incoming?.forceOverwrite !== true) {
        // Still merge access control list and preserved member metadata even if client payload is older
        existing.allowedUserIds = Array.from(allowedUserIds);
        existing.allowedIdentifiers = Array.from(allowedIdentifiers);
        aclOnlyUpdated = true;
        return;
      }

      const dataByCollection =
        incoming?.dataByCollection && typeof incoming.dataByCollection === 'object'
          ? incoming.dataByCollection
          : {};

      homeSyncStore[homeId] = {
        homeId,
        ownerUserId: existing?.ownerUserId || String(incoming?.home?.ownerId || session.userId),
        allowedUserIds: Array.from(allowedUserIds),
        allowedIdentifiers: Array.from(allowedIdentifiers),
        home: incoming?.home && typeof incoming.home === 'object' ? incoming.home : { id: homeId },
        members: membersList,
        dataByCollection,
        updatedAt: now,
        updatedByUserId: session.userId,
      };
      updatedHomeIds.push(homeId);
    });

    if (updatedHomeIds.length > 0 || aclOnlyUpdated) {
      savePersistedHomeSyncStore(homeSyncStore);
    }
    if (updatedHomeIds.length > 0) {
      updatedHomeIds.forEach((hId) => {
        broadcastSseEvent(hId, 'home_sync', {
          homeId: hId,
          updatedAt: now,
          updatedByUserId: session.userId,
        });
      });
    }

    return res.json({
      success: true,
      updatedHomeIds,
      serverTimestamp: now,
    });
  } catch (err: any) {
    console.error('Failed to save synced homes:', err);
    return res.status(500).json({ error: 'ذخیره داده‌های همگام‌سازی با خطا مواجه شد.' });
  }
});

// Deterministic Persian/English Shopping List & Receipt Text Parser
const normalizeDigitsToEnglish = (input: string): string =>
  input
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d).toString())
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());

const guessShoppingCategory = (title: string): string => {
  const t = title.toLowerCase();
  if (/سیب|پرتقال|موز|خیار|گوجه|پیاز|سبزی|میوه|لیمو|کاهو|هویج|بادمجان/.test(t)) return 'produce';
  if (/مایع|پودر|وایتکس|دستمال|شامپو|صابون|قرص ظرف|شوینده|اسکاچ|جرم/.test(t)) return 'cleaning_supplies';
  if (/لامپ|پیچ|چسب|باتری|فیلتر|آچار|ابزار|سیم|پریز|لوله/.test(t)) return 'tools_repairs';
  if (/گلدون|گلدان|شمع|حوله|ملحفه|کوسن|دکور|ظرف|لیوان/.test(t)) return 'home_decor';
  if (/شیر|پنیر|ماست|نان|برنج|روغن|گوشت|مرغ|تخم|چای|قهوه|ماکارونی|رب|شکر|کره/.test(t)) return 'supermarket';
  return 'supermarket';
};

const parseReceiptTextLines = (rawText: string) => {
  const rawLines = rawText
    .split(/\r?\n|،|؛/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const unitRegex = /(کیلوگرم|کیلو|گرم|لیتر|بسته|جعبه|بطری|رول|شانه|قوطی|جفت|عدد)/;
  const items: Array<{
    rowNumber: number;
    title: string;
    quantity: number;
    unit: string;
    price: number;
    category: string;
  }> = [];
  const unreadableRows: Array<{
    rowNumber: number;
    rawText: string;
    reason: string;
  }> = [];

  rawLines.forEach((line, idx) => {
    const rowNumber = idx + 1;
    if (line.length < 2 || /[?؟□]{2,}/.test(line)) {
      unreadableRows.push({
        rowNumber,
        rawText: line,
        reason: 'متن این ردیف ناخوانا یا ناقص است',
      });
      return;
    }

    const normalized = normalizeDigitsToEnglish(line).replace(/تومان|ریال/g, '').trim();
    let price = 0;
    let working = normalized;
    const priceMatch = working.match(/(\d{1,3}(?:,\d{3})+|\d{4,})\s*$/);
    if (priceMatch) {
      price = parseInt(priceMatch[1].replace(/,/g, ''), 10) || 0;
      working = working.slice(0, priceMatch.index).trim();
    }

    let quantity = 1;
    let unit = 'عدد';
    const qtyUnitMatch = working.match(/(\d+(?:\.\d+)?)\s*(کیلوگرم|کیلو|گرم|لیتر|بسته|جعبه|بطری|رول|شانه|قوطی|جفت|عدد)/);
    if (qtyUnitMatch) {
      quantity = parseFloat(qtyUnitMatch[1]) || 1;
      unit = qtyUnitMatch[2] === 'کیلو' ? 'کیلوگرم' : qtyUnitMatch[2];
      working = working.replace(qtyUnitMatch[0], ' ').trim();
    } else {
      const trailingQty = working.match(/\s(\d+(?:\.\d+)?)$/);
      if (trailingQty) {
        quantity = parseFloat(trailingQty[1]) || 1;
        working = working.slice(0, trailingQty.index).trim();
      }
      const unitOnly = working.match(unitRegex);
      if (unitOnly) {
        unit = unitOnly[1] === 'کیلو' ? 'کیلوگرم' : unitOnly[1];
        working = working.replace(unitOnly[0], ' ').trim();
      }
    }

    const cleanTitle = working.replace(/^[-•*۰-۹\d.)\s]+/, '').replace(/[-:×]+$/, '').trim();
    const hasLetters = /[\u0600-\u06FFa-zA-Z]{2,}/.test(cleanTitle);
    if (!cleanTitle || !hasLetters) {
      unreadableRows.push({
        rowNumber,
        rawText: line,
        reason: 'نام کالا در این ردیف قابل تشخیص نبود',
      });
      return;
    }

    items.push({
      rowNumber,
      title: cleanTitle,
      quantity,
      unit,
      price,
      category: guessShoppingCategory(cleanTitle),
    });
  });

  return { items, unreadableRows };
};

// Scan Purchased Shopping List / Receipt Endpoint (Image or Text)
app.post('/api/shopping/scan-receipt', async (req, res) => {
  try {
    const authCtx = await authenticateAiHomeRequest(req, res, { category: 'scan' });
    if (!authCtx) return;

    const { imageDataUrl, rawText, pendingItems } = req.body as {
      homeId?: string;
      imageDataUrl?: string;
      rawText?: string;
      pendingItems?: Array<{ id: string; title: string }>;
    };

    if (!imageDataUrl && !rawText?.trim()) {
      return res.status(400).json({ error: 'لطفاً تصویر فاکتور/لیست یا متن اقلام خریداری‌شده را وارد کنید.' });
    }
    if (imageDataUrl && imageDataUrl.length > 12_000_000) {
      return res.status(400).json({ error: 'حجم تصویر فاکتور بسیار زیاد است. لطفاً تصویر کوچک‌تری انتخاب کنید.' });
    }

    const pendingList = Array.isArray(pendingItems) ? pendingItems.slice(0, 60) : [];
    const matchPendingItem = (title: string): string | undefined => {
      const clean = title.trim().toLowerCase();
      if (!clean) return undefined;
      const found = pendingList.find((p) => {
        const pt = String(p?.title || '').trim().toLowerCase();
        return pt === clean || pt.includes(clean) || clean.includes(pt);
      });
      return found?.id;
    };

    const payloadFingerprint = computeSha256(
      JSON.stringify({
        homeId: authCtx.homeId,
        rawText: String(rawText || '').trim(),
        imageHash: imageDataUrl ? computeSha256(imageDataUrl) : '',
        pendingIds: pendingList.map((p) => p?.id || '').join(','),
      })
    );
    const dedupKey = `scan_receipt::${authCtx.session.userId}::${authCtx.homeId}::${payloadFingerprint}`;

    const execResult = await executeWithAiDedupAndConcurrency({
      dedupKey,
      userId: authCtx.session.userId,
      homeId: authCtx.homeId,
      category: 'scan',
      cacheTtlMs: 20_000,
      runner: async () => {
        const quotaCheck = checkHomeAiQuota(authCtx.homeId, 'scan');
        if (!quotaCheck.allowed) {
          return {
            status: 429,
            cacheable: false,
            body: {
              code: 'AI_QUOTA_EXCEEDED',
              scope: quotaCheck.scope,
              error: quotaCheck.error,
              quota: quotaCheck.quota,
            },
          };
        }

        if (ai) {
          try {
            const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

            if (imageDataUrl && imageDataUrl.startsWith('data:')) {
              const match = imageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
              if (match) {
                parts.push({
                  inlineData: {
                    mimeType: match[1] || 'image/jpeg',
                    data: match[2],
                  },
                });
              }
            }

            const promptText = `شما یک سامانه هوشمند استخراج اقلام از فاکتور فروشگاه و لیست خریدهای دست‌نویس هستید.
تمام اقلام خریداری‌شده را از تصویر و/یا متن زیر با دقت به ترتیب ردیف (۱-مبنا از بالا به پایین) استخراج کنید و در قالب JSON استاندارد برگردانید.
قوانین مهم:
- شماره ردیف (rowNumber) هر قلم را از ۱ به بالا مشخص کنید.
- نام کالا (title) را به فارسی روان و تمیز بنویسید.
- تعداد/مقدار (quantity) به صورت عدد (پیش‌فرض ۱).
- واحد (unit) یکی از موارد زیر باشد: عدد، کیلوگرم، گرم، لیتر، بسته، جعبه، بطری، رول، شانه، قوطی، جفت.
- قیمت کل ردیف کالا (price) به «تومان» و عدد صحیح باشد (اگر قیمت به ریال نوشته شده، بر ۱۰ تقسیم کنید؛ اگر قیمت نوشته نشده ۰ بگذارید).
- دسته‌بندی (category) یکی از این مقادیر دقیق باشد: supermarket, produce, cleaning_supplies, tools_repairs, home_decor, other.
- بسیار مهم: اگر هر ردیف از لیست یا فاکتور به دلیل ناخوانا بودن دست‌خط، تاری، بریدگی یا مخدوش بودن قابل خواندن یا تشخیص قطعی نیست، حتماً شماره ردیف دقیق آن را در آرایه unreadableRows با fieldهای rowNumber (شماره ردیف)، rawText (متن ناقص یا شرح کوتاه) و reason (دلیل ناخوانا بودن به فارسی) قرار دهید تا به کاربر اعلام شود.
${rawText?.trim() ? `\nمتن تکمیلی یا لیست:\n${rawText.trim()}` : ''}`;

            parts.push({ text: promptText });

            const response: any = await generateContentResilient(ai, {
              primaryModel: 'gemini-4-hydrogen',
              fallbackModel: 'gemini-3.5-flash-lite',
              contents: { parts },
              primaryTimeoutMs: 22000,
              fallbackTimeoutMs: 22000,
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    storeName: { type: Type.STRING, description: 'Store or supermarket name if visible' },
                    purchaseDate: { type: Type.STRING, description: 'Jalali date YYYY/MM/DD if visible, else empty' },
                    items: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          rowNumber: { type: Type.NUMBER },
                          title: { type: Type.STRING },
                          quantity: { type: Type.NUMBER },
                          unit: { type: Type.STRING },
                          price: { type: Type.NUMBER },
                          category: { type: Type.STRING },
                        },
                      },
                    },
                    unreadableRows: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          rowNumber: { type: Type.NUMBER },
                          rawText: { type: Type.STRING },
                          reason: { type: Type.STRING },
                        },
                      },
                    },
                  },
                },
              },
            });

            const rawRespText = (response?.text ?? '{}').trim();
            const parsed = JSON.parse(rawRespText);
            const extracted = Array.isArray(parsed.items) ? parsed.items : [];
            const unreadableRows = Array.isArray(parsed.unreadableRows)
              ? parsed.unreadableRows
                  .filter((r: any) => r && Number(r.rowNumber) > 0)
                  .map((r: any) => ({
                    rowNumber: Number(r.rowNumber),
                    rawText: String(r.rawText || '').trim(),
                    reason: String(r.reason || 'ردیف قابل خواندن نبود').trim(),
                  }))
              : [];

            const normalizedItems = extracted
              .filter((it: any) => it && typeof it.title === 'string' && it.title.trim())
              .map((it: any, idx: number) => ({
                rowNumber: Number(it.rowNumber) || idx + 1,
                title: String(it.title).trim(),
                quantity: Math.max(0.1, Number(it.quantity) || 1),
                unit: String(it.unit || 'عدد').trim() || 'عدد',
                price: Math.max(0, Math.round(Number(it.price) || 0)),
                category: [
                  'supermarket',
                  'produce',
                  'cleaning_supplies',
                  'tools_repairs',
                  'home_decor',
                  'other',
                ].includes(it.category)
                  ? it.category
                  : guessShoppingCategory(String(it.title)),
                matchedPendingId: matchPendingItem(String(it.title)),
              }));

            const tok = extractGeminiUsageTokens(
              response,
              promptText.length + (imageDataUrl ? 600 : 0),
              rawRespText.length
            );
            recordAiUsage({
              homeId: authCtx.homeId,
              userId: authCtx.session.userId,
              userName: authCtx.session.username,
              category: 'scan',
              outcome: 'gemini',
              inputTokens: tok.inputTokens,
              outputTokens: tok.outputTokens,
            });

            return {
              status: 200,
              body: {
                success: true,
                source: 'gemini',
                storeName: parsed.storeName || '',
                purchaseDate: parsed.purchaseDate || '',
                items: normalizedItems,
                unreadableRows,
                usage: tok,
              },
            };
          } catch (aiErr) {
            logServerErrorSafe('Receipt Scan Gemini', aiErr);
          }
        }

        // Fallback when API key isn't set or AI call fails
        if (rawText?.trim()) {
          const parsedLocal = parseReceiptTextLines(rawText);
          const parsedItems = parsedLocal.items.map((it) => ({
            ...it,
            matchedPendingId: matchPendingItem(it.title),
          }));
          recordAiUsage({
            homeId: authCtx.homeId,
            userId: authCtx.session.userId,
            userName: authCtx.session.username,
            category: 'scan',
            outcome: 'local_fallback',
          });
          return {
            status: 200,
            body: {
              success: true,
              source: 'local_parser',
              storeName: '',
              purchaseDate: '',
              items: parsedItems,
              unreadableRows: parsedLocal.unreadableRows,
            },
          };
        }

        return {
          status: 200,
          cacheable: false,
          body: {
            success: true,
            source: 'manual_assist',
            storeName: '',
            purchaseDate: '',
            items: [],
            unreadableRows: [],
            note: 'تصویر با موفقیت بارگذاری شد. اطلاعات اقلام را در ردیف‌های زیر تکمیل یا در کادر متن وارد کنید تا به انبار اضافه شوند.',
          },
        };
      },
    });

    if (execResult.fromCache) {
      recordAiUsage({
        homeId: authCtx.homeId,
        userId: authCtx.session.userId,
        userName: authCtx.session.username,
        category: 'scan',
        outcome: 'cached',
      });
    }

    return res.status(execResult.status).json(execResult.body);
  } catch (err) {
    logServerErrorSafe('Receipt Scan', err);
    return res.status(500).json({
      error: 'خطا در تحلیل لیست یا فاکتور خرید.',
    });
  }
});

// Deterministic Iranian 26-digit Utility Bill Barcode Decoder
const decodeIranianBillBarcode = (rawInput: string) => {
  const digitsOnly = normalizeDigitsToEnglish(rawInput || '').replace(/\D/g, '');
  let billingId = '';
  let paymentId = '';

  if (digitsOnly.length >= 26) {
    const trimmed = digitsOnly.slice(0, 26);
    billingId = trimmed.slice(0, 13).replace(/^0+/, '') || trimmed.slice(0, 13);
    paymentId = trimmed.slice(13, 26);
  } else {
    const parts = normalizeDigitsToEnglish(rawInput || '')
      .trim()
      .split(/[\s\-_/]+/)
      .filter((p) => /^\d{6,13}$/.test(p));
    if (parts.length >= 2) {
      billingId = parts[0];
      paymentId = parts[1];
    }
  }

  let serviceType = 'electricity';
  let title = 'قبض خدماتی';
  let provider = 'سازمان مربوطه';

  if (billingId.length >= 2) {
    const typeDigit = billingId[billingId.length - 2];
    const typeMap: Record<string, { serviceType: string; title: string; provider: string }> = {
      '1': { serviceType: 'water', title: 'قبض آب مصرفی', provider: 'شرکت آب و فاضلاب' },
      '2': { serviceType: 'electricity', title: 'قبض برق', provider: 'شرکت توزیع نیروی برق' },
      '3': { serviceType: 'gas', title: 'قبض گاز', provider: 'شرکت ملی گاز ایران' },
      '4': { serviceType: 'internet', title: 'قبض تلفن ثابت / مخابرات', provider: 'شرکت مخابرات ایران' },
      '5': { serviceType: 'internet', title: 'قبض تلفن همراه', provider: 'اپراتور تلفن همراه' },
      '6': { serviceType: 'building_charge', title: 'عوارض شهرداری', provider: 'شهرداری' },
    };
    if (typeMap[typeDigit]) {
      serviceType = typeMap[typeDigit].serviceType;
      title = typeMap[typeDigit].title;
      provider = typeMap[typeDigit].provider;
    }
  }

  // Standard Iranian Payment ID encodes amount in 1,000 Rials (= 100 Toman) before the final 5 digits
  let billAmount = 0;
  if (paymentId.length >= 6) {
    const cleanPay = paymentId.replace(/^0+/, '') || paymentId;
    if (cleanPay.length > 5) {
      const amountUnits = parseInt(cleanPay.slice(0, -5), 10) || 0;
      billAmount = Math.max(0, amountUnits * 100);
    }
  }

  const normalizedPaymentId = paymentId.replace(/^0+/, '') || paymentId;

  return {
    barcode26: digitsOnly.length >= 26 ? digitsOnly.slice(0, 26) : '',
    billingId,
    paymentId: normalizedPaymentId,
    serviceType,
    title,
    provider,
    billAmount,
  };
};

// Scan Utility Bill Barcode or Image Endpoint
app.post('/api/bills/scan-barcode', async (req, res) => {
  try {
    const authCtx = await authenticateAiHomeRequest(req, res, { category: 'scan' });
    if (!authCtx) return;

    const { imageDataUrl, rawBarcode } = req.body as {
      homeId?: string;
      imageDataUrl?: string;
      rawBarcode?: string;
    };

    if (!imageDataUrl && !rawBarcode?.trim()) {
      return res.status(400).json({ error: 'لطفاً تصویر بارکد/قبض یا کد ۲۶ رقمی را وارد کنید.' });
    }
    if (imageDataUrl && imageDataUrl.length > 12_000_000) {
      return res.status(400).json({ error: 'حجم تصویر بارکد بسیار زیاد است. لطفاً تصویر کوچک‌تری انتخاب کنید.' });
    }

    // Deterministic 26-digit decoder without image never calls Gemini or consumes AI token quota
    if (rawBarcode?.trim() && !imageDataUrl) {
      const decoded = decodeIranianBillBarcode(rawBarcode);
      if (!decoded.billingId && !decoded.paymentId) {
        return res.status(400).json({
          error: 'کد بارکد معتبر نبود. بارکد قبض استاندارد ۲۶ رقم (۱۳ رقم شناسه قبض + ۱۳ رقم شناسه پرداخت) است.',
        });
      }
      recordAiUsage({
        homeId: authCtx.homeId,
        userId: authCtx.session.userId,
        userName: authCtx.session.username,
        category: 'scan',
        outcome: 'local_fallback',
      });
      return res.json({
        success: true,
        source: 'barcode_decoder',
        decoded: {
          ...decoded,
          dueDate: '',
          period: '',
        },
      });
    }

    const payloadFingerprint = computeSha256(
      JSON.stringify({
        homeId: authCtx.homeId,
        rawBarcode: String(rawBarcode || '').trim(),
        imageHash: imageDataUrl ? computeSha256(imageDataUrl) : '',
      })
    );
    const dedupKey = `scan_bill::${authCtx.session.userId}::${authCtx.homeId}::${payloadFingerprint}`;

    const execResult = await executeWithAiDedupAndConcurrency({
      dedupKey,
      userId: authCtx.session.userId,
      homeId: authCtx.homeId,
      category: 'scan',
      cacheTtlMs: 20_000,
      runner: async () => {
        const quotaCheck = checkHomeAiQuota(authCtx.homeId, 'scan');
        if (!quotaCheck.allowed) {
          return {
            status: 429,
            cacheable: false,
            body: {
              code: 'AI_QUOTA_EXCEEDED',
              scope: quotaCheck.scope,
              error: quotaCheck.error,
              quota: quotaCheck.quota,
            },
          };
        }

        if (ai && imageDataUrl) {
          try {
            const match = imageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
            if (match) {
              const billPrompt = `از روی تصویر قبض خدماتی یا بارکد زیر، اطلاعات قبض را با دقت استخراج و در قالب JSON استاندارد برگردانید:
- barcode26: رشته ۲۶ رقمی بارکد قبض (در صورت خواندن)
- billingId: شناسه قبض (فقط ارقام انگلیسی)
- paymentId: شناسه پرداخت (فقط ارقام انگلیسی)
- billAmount: مبلغ قابل پرداخت به «تومان» (اگر به ریال نوشته شده، بر ۱۰ تقسیم کنید)
- dueDate: مهلت پرداخت به فرمت تاریخ شمسی YYYY/MM/DD (مثلاً ۱۴۰۵/۰۹/۱۵)
- serviceType: یکی از موارد electricity, water, gas, internet, building_charge, waste_cleaning
- title: عنوان کوتاه قبض به فارسی (مثلاً قبض برق واحد)
- provider: نام سازمان یا شرکت ارائه‌دهنده
- period: دوره صورت‌حساب (مثلاً آبان و آذر ۱۴۰۵)
${rawBarcode?.trim() ? `\nبارکد یا متن تکمیلی:\n${rawBarcode.trim()}` : ''}`;

              const parts = [
                {
                  inlineData: {
                    mimeType: match[1] || 'image/jpeg',
                    data: match[2],
                  },
                },
                {
                  text: billPrompt,
                },
              ];

              const response: any = await generateContentResilient(ai, {
                primaryModel: 'gemini-4-hydrogen',
                fallbackModel: 'gemini-3.5-flash-lite',
                contents: { parts },
                primaryTimeoutMs: 22000,
                fallbackTimeoutMs: 22000,
                config: {
                  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      barcode26: { type: Type.STRING },
                      billingId: { type: Type.STRING },
                      paymentId: { type: Type.STRING },
                      billAmount: { type: Type.NUMBER },
                      dueDate: { type: Type.STRING },
                      serviceType: { type: Type.STRING },
                      title: { type: Type.STRING },
                      provider: { type: Type.STRING },
                      period: { type: Type.STRING },
                    },
                  },
                },
              });
              const rawRespText = (response?.text ?? '{}').trim();
              const parsed = JSON.parse(rawRespText);

              const combinedRaw =
                parsed.barcode26 ||
                rawBarcode ||
                (parsed.billingId && parsed.paymentId
                  ? `${String(parsed.billingId).padStart(13, '0')}${String(parsed.paymentId).padStart(13, '0')}`
                  : '');
              const barDecoded = combinedRaw ? decodeIranianBillBarcode(combinedRaw) : null;

              const tok = extractGeminiUsageTokens(response, billPrompt.length + 600, rawRespText.length);
              recordAiUsage({
                homeId: authCtx.homeId,
                userId: authCtx.session.userId,
                userName: authCtx.session.username,
                category: 'scan',
                outcome: 'gemini',
                inputTokens: tok.inputTokens,
                outputTokens: tok.outputTokens,
              });

              return {
                status: 200,
                body: {
                  success: true,
                  source: 'gemini_bill_scanner',
                  decoded: {
                    barcode26: barDecoded?.barcode26 || String(parsed.barcode26 || ''),
                    billingId: normalizeDigitsToEnglish(String(parsed.billingId || barDecoded?.billingId || '')).replace(/\D/g, ''),
                    paymentId: normalizeDigitsToEnglish(String(parsed.paymentId || barDecoded?.paymentId || '')).replace(/\D/g, ''),
                    billAmount: Math.max(0, Math.round(Number(parsed.billAmount) || barDecoded?.billAmount || 0)),
                    dueDate: String(parsed.dueDate || '').trim(),
                    serviceType: String(parsed.serviceType || barDecoded?.serviceType || 'electricity'),
                    title: String(parsed.title || barDecoded?.title || 'قبض خدماتی'),
                    provider: String(parsed.provider || barDecoded?.provider || ''),
                    period: String(parsed.period || ''),
                  },
                  usage: tok,
                },
              };
            }
          } catch (aiErr) {
            logServerErrorSafe('Bill Scan Gemini', aiErr);
          }
        }

        if (rawBarcode?.trim()) {
          const decoded = decodeIranianBillBarcode(rawBarcode);
          recordAiUsage({
            homeId: authCtx.homeId,
            userId: authCtx.session.userId,
            userName: authCtx.session.username,
            category: 'scan',
            outcome: 'local_fallback',
          });
          return {
            status: 200,
            body: {
              success: true,
              source: 'barcode_decoder',
              decoded: { ...decoded, dueDate: '', period: '' },
            },
          };
        }

        return {
          status: 200,
          cacheable: false,
          body: {
            success: false,
            source: 'manual_assist',
            error: 'بارکد تصویر در حالت آفلاین خوانده نشد؛ لطفاً کد ۲۶ رقمی بارکد را در کادر وارد کنید یا مشخصات را دستی تکمیل نمایید.',
          },
        };
      },
    });

    if (execResult.fromCache) {
      recordAiUsage({
        homeId: authCtx.homeId,
        userId: authCtx.session.userId,
        userName: authCtx.session.username,
        category: 'scan',
        outcome: 'cached',
      });
    }

    return res.status(execResult.status).json(execResult.body);
  } catch (err) {
    logServerErrorSafe('Bill Barcode Scan', err);
    return res.status(500).json({
      error: 'خطا در تحلیل بارکد یا تصویر قبض.',
    });
  }
});

// Extract structured voice/text commands for single auto-actions + multi-item quick-confirmation cards (finance & calendar)
type ParsedAssistantAction = {
  type:
    | 'create_task'
    | 'create_shopping'
    | 'create_reminder'
    | 'create_expense'
    | 'create_maintenance'
    | 'set_budget'
    | 'create_recurring'
    | 'create_calendar_note'
    | 'create_member';
  label?: string;
  task?: {
    title: string;
    priority: 'low' | 'normal' | 'medium' | 'high' | 'urgent';
    assignedToName?: string;
    category?: string;
  };
  shoppingItems?: Array<{
    title: string;
    quantity: number;
    unit: string;
    category: string;
  }>;
  reminder?: {
    title: string;
    type: 'bill' | 'maintenance' | 'warranty' | 'document' | 'shopping' | 'task' | 'installment' | 'vehicle';
    urgency: 'normal' | 'urgent';
    dueDate?: string;
    description?: string;
  };
  expense?: {
    title: string;
    amount: number;
    category: string;
    date?: string;
    notes?: string;
  };
  maintenance?: {
    title: string;
    priority: 'low' | 'normal' | 'high' | 'urgent';
    description?: string;
  };
  budget?: {
    monthlyLimit: number;
    month?: string;
  };
  recurring?: {
    title: string;
    kind: 'bill' | 'expense';
    category: string;
    amount: number;
    dayOfMonth: number;
  };
  calendarNote?: {
    date?: string;
    dayOffset?: number;
    eventTitle: string;
    note: string;
  };
  member?: {
    name: string;
    relation?: string;
    role?: 'admin' | 'member' | 'guest';
    phone?: string;
    email?: string;
    username?: string;
    password?: string;
  };
};

const parseAmountToman = (str: string): number => {
  const match = str.match(/(\d[\d,\.]*)\s*(میلیون|میلیارد|تومان|تومن|هزار)?/);
  if (!match) return 0;
  const rawNum = Number(match[1].replace(/,/g, '')) || 0;
  const unitWord = match[2] || '';
  if (unitWord === 'میلیارد') return Math.round(rawNum * 1000000000);
  if (unitWord === 'میلیون') return Math.round(rawNum * 1000000);
  if (unitWord === 'هزار') return Math.round(rawNum * 1000);
  return Math.round(rawNum);
};

const extractJalaliDateToken = (str: string): { date?: string; dayOffset?: number } => {
  const explicit = str.match(/(14\d{2})[\/\-](0?[1-9]|1[0-2])[\/\-](0?[1-9]|[12]\d|3[01])/);
  if (explicit) {
    const y = explicit[1];
    const m = explicit[2].padStart(2, '0');
    const d = explicit[3].padStart(2, '0');
    return { date: `${y}/${m}/${d}` };
  }
  if (/پس‌فردا|پس فردا/.test(str)) return { dayOffset: 2 };
  if (/فردا/.test(str)) return { dayOffset: 1 };
  if (/امروز/.test(str)) return { dayOffset: 0 };
  return {};
};

const parseSinglePersianCommandClause = (
  clause: string,
  members: Array<{ id?: string; name?: string }> = []
): ParsedAssistantAction | null => {
  const normalized = clause
    .trim()
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (!normalized || normalized.length < 3) return null;

  // A. Monthly Budget setting intent (e.g. "سقف بودجه این ماه را ۲۰ میلیون تومان بگذار")
  if (/(بودجه|سقف بودجه|سقف هزینه|تنظیم بودجه)/.test(normalized) && /\d/.test(normalized) && !/(تحلیل|گزارش|وضعیت|چقدر|پیش‌بینی|پیش بینی)/.test(normalized)) {
    const limit = parseAmountToman(normalized);
    if (limit >= 10000) {
      return {
        type: 'set_budget',
        label: `تنظیم سقف بودجه ماهانه: ${limit.toLocaleString('en-US')} تومان`,
        budget: {
          monthlyLimit: limit,
        },
      };
    }
  }

  // B. Recurring monthly template intent (e.g. "قبض اینترنت ماهانه ۴۰۰ هزار تومان روز ۱۵ ام ثبت کن" or "هزینه ثابت شارژ ساختمان ماهانه ...")
  if (/(تکرارشونده|هر ماه|ماهانه|ثابت ماهانه)/.test(normalized) && /(ثبت|اضافه|ایجاد|تنظیم|بگذار|تعریف)/.test(normalized) && /\d/.test(normalized)) {
    const amount = parseAmountToman(normalized);
    if (amount > 0) {
      const dayMatch = normalized.match(/روز\s*(\d{1,2})/);
      const dayOfMonth = dayMatch ? Math.min(29, Math.max(1, Number(dayMatch[1]))) : 1;
      const isBill = /(قبض|برق|آب|گاز|تلفن|اینترنت|شارژ)/.test(normalized);
      const category = /برق/.test(normalized)
        ? 'electricity'
        : /آب/.test(normalized)
          ? 'water'
          : /گاز/.test(normalized)
            ? 'gas'
            : /اینترنت|تلفن|موبایل/.test(normalized)
              ? 'internet'
              : /شارژ/.test(normalized)
                ? 'building_charge'
                : isBill
                  ? 'other'
                  : 'utilities';
      const title = normalized
        .replace(/(هر ماه|ماهانه|تکرارشونده|ثابت ماهانه|ثبت کن|اضافه کن|ایجاد کن|تنظیم کن|بگذار|تعریف کن)/g, '')
        .replace(/روز\s*\d{1,2}(ام|م)?/g, '')
        .replace(/(\d[\d,\.]*)\s*(میلیون|میلیارد|تومان|تومن|هزار)?/g, '')
        .replace(/\s+/g, ' ')
        .trim() || (isBill ? 'قبض تکرارشونده ماهانه' : 'هزینه ثابت ماهانه');

      return {
        type: 'create_recurring',
        label: `تعریف الگوی تکرارشونده «${title}» (${amount.toLocaleString('en-US')} تومان · روز ${dayOfMonth})`,
        recurring: {
          title,
          kind: isBill ? 'bill' : 'expense',
          category,
          amount,
          dayOfMonth,
        },
      };
    }
  }

  // C. Calendar Note intent (e.g. "یادداشت تقویم برای فردا تماس با تعمیرکار پکیج")
  if (/(یادداشت تقویم|در تقویم بنویس|روی تقویم|یادداشت روز|نوت تقویم|یادداشت تاریخ)/.test(normalized)) {
    const dateInfo = extractJalaliDateToken(normalized);
    const noteBody = normalized
      .replace(/(یادداشت تقویم|در تقویم بنویس|روی تقویم|یادداشت روز|نوت تقویم|یادداشت تاریخ|برای|بابت|در تاریخ|امروز|فردا|پس‌فردا|پس فردا|ثبت کن|بنویس|اضافه کن)/g, ' ')
      .replace(/(14\d{2})[\/\-](0?[1-9]|1[0-2])[\/\-](0?[1-9]|[12]\d|3[01])/g, '')
      .replace(/\s+/g, ' ')
      .trim() || 'یادداشت رویداد تقویم';
    return {
      type: 'create_calendar_note',
      label: `ثبت یادداشت در تقویم: ${noteBody}`,
      calendarNote: {
        date: dateInfo.date,
        dayOffset: dateInfo.dayOffset ?? (dateInfo.date ? undefined : 0),
        eventTitle: noteBody.slice(0, 60),
        note: noteBody,
      },
    };
  }

  // 1. Shopping command intent
  const isShoppingCmd =
    /(به لیست خرید|لیست خرید|سبد خرید|خرید اضافه|باید بخر|لازم دار|بخرم|بخریم|خریدنی)/i.test(
      normalized
    ) && !/وظیفه|یادآور|هزینه|تراکنش|بودجه|تقویم/.test(normalized);

  if (isShoppingCmd) {
    const normalizeSpokenNumbers = (str: string) =>
      str
        .replace(/(^|\s)(یک|یه)(\s+)/g, '$11$3')
        .replace(/(^|\s)(دوتا|دو)(\s+)/g, '$12$3')
        .replace(/(^|\s)(سه‌تا|سه تا|سه)(\s+)/g, '$13$3')
        .replace(/(^|\s)(چهارتا|چهار)(\s+)/g, '$14$3')
        .replace(/(^|\s)(پنج‌تا|پنج تا|پنج)(\s+)/g, '$15$3')
        .replace(/(^|\s)(شش‌تا|شش تا|شش|شیش)(\s+)/g, '$16$3')
        .replace(/(^|\s)(هفت‌تا|هفت تا|هفت)(\s+)/g, '$17$3')
        .replace(/(^|\s)(هشت‌تا|هشت تا|هشت)(\s+)/g, '$18$3')
        .replace(/(^|\s)(نه‌تا|نه تا|نه)(\s+)/g, '$19$3')
        .replace(/(^|\s)(ده‌تا|ده تا|ده)(\s+)/g, '$110$3');

    const payload = normalizeSpokenNumbers(
      normalized
        .replace(
          /^(لطفاً|لطفا|میشه|می‌شه|می شه)?\s*(این‌ها را|اینا رو|این موارد را|موارد زیر را|اقلام زیر را)?\s*(به|توی|در)?\s*(لیست خرید|سبد خرید)\s*(منزل|خانه)?\s*(اضافه کن|بزار|بگذار|ثبت کن|بنویس|وارد کن)?\s*[:：-]?\s*/i,
          ''
        )
        .replace(
          /\s*(رو|را)?\s*(به لیست خرید|به سبد خرید)?\s*(اضافه کن|بزار|بگذار|ثبت کن|بنویس|وارد کن)$/i,
          ''
        )
        .replace(/^(باید|لازم داریم|قراره)\s+/i, '')
        .replace(/\s+(بخرم|بخریم|بخرید|لازم داریم)$/i, '')
        .trim()
    );

    if (payload.length >= 2) {
      const chunks = payload
        .split(/[،,\n]+|\s+و\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);

      if (chunks.length > 0) {
        const shoppingItems = chunks.slice(0, 12).map((chunk) => {
          const parsed = parseReceiptTextLines(chunk).items[0];
          const cleanTitle = (parsed?.title || chunk).replace(/\s+/g, ' ').trim();
          return {
            title: cleanTitle,
            quantity: parsed?.quantity || 1,
            unit: parsed?.unit || 'عدد',
            category: parsed?.category || guessShoppingCategory(chunk),
          };
        });
        return {
          type: 'create_shopping',
          label: `افزودن ${shoppingItems.length} قلم به لیست خرید`,
          shoppingItems,
        };
      }
    }
  }

  // 2. Expense recording command intent
  const isExpenseCmd =
    /(ثبت هزینه|ثبت تراکنش|ثبت مخارج|هزینه جدید|خرج کردم|پرداخت کردم)/.test(normalized) &&
    !/پیش‌بینی|تحلیل/.test(normalized);
  if (isExpenseCmd) {
    const amount = parseAmountToman(normalized);
    if (amount > 0) {
      const cleanedTitle = normalized
        .replace(/(ثبت هزینه|ثبت تراکنش|ثبت مخارج|هزینه جدید|خرج کردم|پرداخت کردم)/g, '')
        .replace(/(\d[\d,\.]*)\s*(میلیون|میلیارد|تومان|تومن|هزار)?/g, '')
        .replace(/(بابت|برای|به مبلغ|تومان|تومن|در|را|رو)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || 'هزینه ثبت‌شده توسط دستیار';
      const category = /قبض|برق|آب|گاز/.test(normalized)
        ? 'utilities'
        : /شارژ/.test(normalized)
          ? 'building_charge'
          : /تعمیر|سرویس|خودرو|تعویض/.test(normalized)
            ? 'maintenance'
            : /میوه|نان|شیر|سوپرمارکت|غذا|گوشت/.test(normalized)
              ? 'groceries'
              : /اینترنت|موبایل/.test(normalized)
                ? 'internet_comms'
                : /بیمه|قسط|وام/.test(normalized)
                  ? 'taxes_insurance'
                  : 'other';
      const dateInfo = extractJalaliDateToken(normalized);
      return {
        type: 'create_expense',
        label: `ثبت هزینه «${cleanedTitle}» (${amount.toLocaleString('en-US')} تومان)`,
        expense: {
          title: cleanedTitle,
          amount,
          category,
          date: dateInfo.date,
          notes: 'ثبت مستقیم از گفتگوی دستیار هوشمند',
        },
      };
    }
  }

  // 3. Reminder creation command intent
  const isReminderCmd =
    /(ثبت یادآور|تنظیم یادآور|یادآور جدید|یادآوری کن|هشدار ثبت کن|سررسید ثبت کن)/.test(normalized);
  if (isReminderCmd) {
    const dateInfo = extractJalaliDateToken(normalized);
    const remTitle = normalized
      .replace(
        /^(لطفاً|لطفا|میشه)?\s*(یک|یه)?\s*(ثبت یادآور|تنظیم یادآور|یادآور جدید|یادآور|یادآوری کن|هشدار ثبت کن|سررسید ثبت کن)\s*(برای|بابت)?\s*[:：-]?\s*/i,
        ''
      )
      .replace(/(رو|را)?\s*(ثبت کن|اضافه کن|بزار|تنظیم کن)$/i, '')
      .replace(/(14\d{2})[\/\-](0?[1-9]|1[0-2])[\/\-](0?[1-9]|[12]\d|3[01])/g, '')
      .trim();
    if (remTitle.length >= 2) {
      const remType: 'bill' | 'maintenance' | 'warranty' | 'document' | 'shopping' | 'task' | 'installment' | 'vehicle' =
        /قبض|برق|آب|گاز|اینترنت/.test(normalized)
          ? 'bill'
          : /قسط|وام/.test(normalized)
            ? 'installment'
            : /خودرو|ماشین|بیمه|معاینه|روغن/.test(normalized)
              ? 'vehicle'
              : /تعمیر|سرویس|پکیج|کولر/.test(normalized)
                ? 'maintenance'
                : /گارانتی/.test(normalized)
                  ? 'warranty'
                  : /مدرک|سند|گذرنامه/.test(normalized)
                    ? 'document'
                    : 'task';
      return {
        type: 'create_reminder',
        label: `ثبت یادآور «${remTitle}»`,
        reminder: {
          title: remTitle,
          type: remType,
          urgency: /فوری|مهم|امروز/.test(normalized) ? 'urgent' : 'normal',
          dueDate: dateInfo.date,
          description: 'ثبت‌شده توسط دستیار هوشمند',
        },
      };
    }
  }

  // 4. Maintenance issue creation command intent
  const isMaintenanceCmd =
    /(گزارش خرابی|ثبت خرابی|ثبت تعمیر|درخواست تعمیر)/.test(normalized);
  if (isMaintenanceCmd) {
    const issueTitle = normalized
      .replace(
        /^(لطفاً|لطفا|میشه)?\s*(یک|یه)?\s*(گزارش خرابی|ثبت خرابی|ثبت تعمیر|درخواست تعمیر)\s*(برای)?\s*[:：-]?\s*/i,
        ''
      )
      .replace(/(رو|را)?\s*(ثبت کن|ایجاد کن|بفرست)$/i, '')
      .trim();
    if (issueTitle.length >= 2) {
      return {
        type: 'create_maintenance',
        label: `ثبت گزارش تعمیر «${issueTitle}»`,
        maintenance: {
          title: issueTitle,
          priority: /فوری|اورژانسی|نشتی|برق/.test(normalized) ? 'urgent' : 'high',
          description: 'ثبت خودکار از دستیار هوشمند خانه‌یار',
        },
      };
    }
  }

  // 5. Task command intent
  const isTaskCmd =
    /(وظیفه|کار جدید|یادم بنداز|یادآوری ثبت|ثبت کار|ثبت وظیفه|تسک|به عهده|انجام بده|انجام بدم|باید انجام)/i.test(
      normalized
    );

  if (isTaskCmd) {
    let matchedMemberName: string | undefined;
    for (const m of members) {
      if (m?.name && normalized.includes(m.name.trim())) {
        matchedMemberName = m.name.trim();
        break;
      }
    }

    const taskTitle = normalized
      .replace(
        /^(لطفاً|لطفا|میشه)?\s*(یک|یه)?\s*(وظیفه جدید|وظیفه|کار جدید|کار|تسک|یادآور)\s*(برای\s+[\u0600-\u06FF\s]{2,25})?\s*(ثبت کن|اضافه کن|بنویس|ایجاد کن|بساز)?\s*[:：-]?\s*/i,
        ''
      )
      .replace(/^(یادم بنداز که|یادم بنداز|یادآوری کن)\s*/i, '')
      .replace(/(رو|را)?\s*(در وظایف|به عنوان وظیفه|ثبت کن|اضافه کن)$/i, '')
      .trim();

    if (taskTitle.length >= 2) {
      const priority: 'low' | 'normal' | 'high' | 'urgent' =
        /فوری|اورژانسی|امروز حتما/.test(normalized)
          ? 'urgent'
          : /مهم|زود|سریع/.test(normalized)
            ? 'high'
            : 'normal';

      const category = /تعمیر|سرویس|فیلتر|لوله|پکیج/.test(normalized)
        ? 'تعمیرات و تأسیسات'
        : /تمیز|نظافت|شستشو|گردگیری/.test(normalized)
          ? 'نظافت و تمیزکاری'
          : /خرید|سوپرمارکت/.test(normalized)
            ? 'خرید و سوپرمارکت'
            : /قبض|پرداخت|بانک/.test(normalized)
              ? 'قبوض و امور اداری'
              : /گیاه|گل|باغ/.test(normalized)
                ? 'باغبانی و گیاهان'
                : 'متفرقه و روزمره';

      return {
        type: 'create_task',
        label: `ثبت وظیفه «${taskTitle}»`,
        task: {
          title: taskTitle,
          priority,
          assignedToName: matchedMemberName,
          category,
        },
      };
    }
  }

  // 5.5 Family member creation command intent (e.g. "یک عضو جدید به نام سارا با نسبت همسر اضافه کن")
  const hasNonMemberDomainKeyword =
    /(لیست خرید|سبد خرید|خرید|وظیفه|کار جدید|تسک|یادآور|هزینه|تراکنش|بودجه|تقویم|الگوی|تکرارشونده|خرابی|تعمیر|قسط|قبض|یادداشت)/.test(
      normalized
    );
  const hasMemberVerb =
    /(اضافه کن|بیافزا|بیفزا|ثبت کن|وارد کن|ایجاد کن|بساز|عضو کن|اضافه بشه|اضافه شود)/.test(
      normalized
    );
  const hasMemberSignal =
    /(عضو|اعضا|اعضای خانواده|خانواده|به خانه|شخص|نفر|کاربر|مهمان|همسر|فرزند|پسر|دختر|پدر|مادر|برادر|خواهر|پدربزرگ|مادربزرگ|فامیل|دوست|هم‌خانه|همخانه|به نام|به اسم|با نام|نام کاربری)/.test(
      normalized
    );

  if (!hasNonMemberDomainKeyword && hasMemberVerb && hasMemberSignal) {
    const emailMatch = normalized.match(/[^\s@]+@[^\s@]+\.[^\s@]{2,}/);
    const phoneMatch = normalized.match(/(?:\+?98|0)9\d{9}/);
    const usernameMatch = normalized.match(
      /(?:نام کاربری|یوزرنیم|username)\s*[:：=]?\s*([a-zA-Z0-9._-]{3,32})/i
    );
    const passwordMatch = normalized.match(
      /(?:رمز عبور|پسورد|رمز|password)\s*[:：=]?\s*([^\s،,]{4,40})/i
    );

    const role: 'admin' | 'member' | 'guest' = /(مدیر|ادمین|admin)/i.test(normalized)
      ? 'admin'
      : /(مهمان|guest)/i.test(normalized)
        ? 'guest'
        : 'member';

    const relationCandidates = [
      'همسر',
      'فرزند',
      'پسر',
      'دختر',
      'پدر',
      'مادر',
      'برادر',
      'خواهر',
      'پدربزرگ',
      'مادربزرگ',
      'هم‌خانه',
      'همخانه',
      'فامیل',
      'دوست',
      'مهمان',
    ];
    let detectedRelation = role === 'guest' ? 'مهمان' : 'عضو خانواده';
    for (const rel of relationCandidates) {
      if (new RegExp(`(?:نسبت|عنوان|نقش)?\\s*${rel}(?:م|ش|ی)?(?:\\s|$)`).test(normalized)) {
        detectedRelation = rel === 'همخانه' ? 'هم‌خانه' : rel;
        break;
      }
    }

    let candidateName = normalized;
    if (emailMatch) candidateName = candidateName.replace(emailMatch[0], ' ');
    if (phoneMatch) candidateName = candidateName.replace(phoneMatch[0], ' ');
    if (usernameMatch) candidateName = candidateName.replace(usernameMatch[0], ' ');
    if (passwordMatch) candidateName = candidateName.replace(passwordMatch[0], ' ');

    const explicitNamedMatch = candidateName.match(
      /(?:به نام|به اسم|با نام)\s+([^\n،,]+?)(?=\s+(?:با نسبت|با نقش|به عنوان|به اعضای|به خانواده|به خانه|نسبت|نقش|شماره|موبایل|ایمیل|نام کاربری|رمز|اضافه|ثبت|وارد|ایجاد|بساز|عضو)|$)/
    );
    if (explicitNamedMatch?.[1]) {
      candidateName = explicitNamedMatch[1];
    } else {
      candidateName = candidateName
        .replace(
          /^(لطفاً|لطفا|میشه|می‌شه|می شه)?\s*(یک|یه)?\s*(عضو جدید|شخص جدید|فرد جدید|کاربر جدید|عضو|اعضای خانواده|اعضا|شخص|شخصی|نفر|نفری|فردی|کاربر|مهمان جدید|مهمان)?\s*(به نام|به اسم|با نام)?\s*/i,
          ''
        )
        .replace(
          /(?:با نسبت|نسبت|به عنوان|با نقش|نقش)\s*(?:همسر|فرزند|پسر|دختر|پدر|مادر|برادر|خواهر|پدربزرگ|مادربزرگ|هم‌خانه|همخانه|فامیل|دوست|مهمان|عضو خانواده|عضو عادی|عضو|مدیر خانواده|مدیر|ادمین)/gi,
          ' '
        )
        .replace(
          /(?:به اعضای خانواده|به اعضا|به خانواده|به خانه|به لیست اعضا|عضو خانواده|به عنوان عضو)/gi,
          ' '
        )
        .replace(/(?:\s|^)(رو|را|هم)(?=\s|$)/g, ' ')
        .replace(
          /(اضافه کن|بیافزا|بیفزا|ثبت کن|وارد کن|ایجاد کن|بساز|عضو کن|اضافه بشه|اضافه شود)/gi,
          ' '
        );
    }

    const cleanedName = candidateName
      .replace(/^[:：\-–—]+|[:：\-–—]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const invalidStopNames = new Set([
      'کسی',
      'یک نفر',
      'نفر',
      'شخص',
      'فرد',
      'عضو',
      'جدید',
      'کاربر',
      'مهمان',
      'اعضا',
      'خانواده',
    ]);

    if (cleanedName.length >= 2 && !invalidStopNames.has(cleanedName)) {
      return {
        type: 'create_member',
        label: `افزودن عضو «${cleanedName}»`,
        member: {
          name: cleanedName,
          relation: detectedRelation,
          role,
          phone: phoneMatch?.[0],
          email: emailMatch?.[0]?.toLowerCase(),
          username: usernameMatch?.[1]?.toLowerCase(),
          password: passwordMatch?.[1],
        },
      };
    }
  }

  return null;
};

const isQuickConfirmActionType = (type: ParsedAssistantAction['type']): boolean =>
  type === 'create_expense' ||
  type === 'set_budget' ||
  type === 'create_recurring' ||
  type === 'create_calendar_note' ||
  type === 'create_reminder';

const parsePersianAssistantActions = (
  userPrompt: string,
  members: Array<{ id?: string; name?: string }> = []
): {
  autoAction: ParsedAssistantAction | null;
  pendingActions: ParsedAssistantAction[];
} => {
  const text = userPrompt.trim();
  if (!text) return { autoAction: null, pendingActions: [] };

  // Try whole prompt first, and also split multi-clause sentences separated by newline, semicolon, or " و " followed by an action verb
  const singleWhole = parseSinglePersianCommandClause(text, members);
  const rawClauses = text
    .split(/\r?\n|؛|\s+سپس\s+|\s+بعدش\s+|\s+و\s+(?=(?:ثبت|تنظیم|یادآور|یادداشت|سقف|بودجه|هزینه|خرج|خرید|وظیفه|گزارش|عضو|افزودن|اضافه|در\s+تقویم))/)
    .map((c) => c.trim())
    .filter((c) => c.length >= 3);

  const collected: ParsedAssistantAction[] = [];
  if (rawClauses.length > 1) {
    rawClauses.forEach((c) => {
      const parsed = parseSinglePersianCommandClause(c, members);
      if (parsed) collected.push(parsed);
    });
  }
  if (collected.length === 0 && singleWhole) {
    collected.push(singleWhole);
  }

  // Route financial & calendar actions to pendingActions for quick confirmation; keep single routine actions fast unless combined
  if (collected.length > 1) {
    return {
      autoAction: null,
      pendingActions: collected.map((a, idx) => ({ ...a, id: `act_${Date.now()}_${idx}` }) as any),
    };
  }
  const only = collected[0] || null;
  if (!only) return { autoAction: null, pendingActions: [] };

  if (isQuickConfirmActionType(only.type)) {
    return {
      autoAction: null,
      pendingActions: [{ ...only, id: `act_${Date.now()}_0` } as any],
    };
  }
  return { autoAction: only, pendingActions: [] };
};

// Smart Home Assistant AI endpoint
app.post('/api/ai/assistant', async (req, res) => {
  try {
    const authCtx = await authenticateAiHomeRequest(req, res, { category: 'chat' });
    if (!authCtx) return;

    const { prompt, homeContext, history, imageDataUrl, audioDataUrl } = req.body as {
      homeId?: string;
      prompt?: string;
      homeContext?: Record<string, any>;
      history?: Array<{ sender: 'user' | 'assistant'; text: string }>;
      imageDataUrl?: string;
      audioDataUrl?: string;
    };

    if (!prompt && !imageDataUrl && !audioDataUrl) {
      return res.status(400).json({ error: 'متن پیام، تصویر یا صدا ارسال نشده است.' });
    }
    if (imageDataUrl && imageDataUrl.length > 12_000_000) {
      return res.status(400).json({ error: 'حجم تصویر ارسالی بسیار زیاد است. لطفاً تصویر کوچک‌تری انتخاب کنید.' });
    }
    if (audioDataUrl && audioDataUrl.length > 12_000_000) {
      return res.status(400).json({ error: 'حجم فایل صوتی ارسالی بسیار زیاد است. لطفاً فایل کوتاه‌تری ارسال کنید.' });
    }

    const userPrompt = String(
      prompt ||
        (audioDataUrl
          ? 'لطفاً به این پیام صوتی فارسی کاربر گوش دهید، پاسخ دقیق بدهید و در صورت درخواست ثبت، اکشن متناسب بسازید.'
          : 'لطفاً این تصویر را بررسی و راهنمایی کنید.')
    ).trim();
    const ctx = homeContext && typeof homeContext === 'object' ? homeContext : {};
    const contextMembers = Array.isArray(ctx.members) ? ctx.members : [];
    const parsedBundle = prompt
      ? parsePersianAssistantActions(userPrompt, contextMembers)
      : { autoAction: null, pendingActions: [] };
    const parsedAction = parsedBundle.autoAction;
    const parsedPendingActions = parsedBundle.pendingActions;

    // Compute suggested navigation actions based on prompt / context
    const buildSuggestedActions = (text: string) => {
      const combined = `${userPrompt} ${text}`.toLowerCase();
      const actions: Array<{ module: string; label: string }> = [];
      if (/تعمیر|پکیج|خراب|لوله|کولر|ارور|سرویس|فیلتر|برق|شوفاژ/.test(combined)) {
        actions.push({ module: 'maintenance', label: 'ثبت / پیگیری در تعمیرات' });
      }
      if (/قسط|اقساط|وام|بدهی|تسهیلات/.test(combined)) {
        actions.push({ module: 'installments', label: 'مدیریت اقساط و وام‌ها' });
      }
      if (/خودرو|ماشین|موتور|پلاک|روغن|معاینه|بیمه شخص ثالث/.test(combined)) {
        actions.push({ module: 'vehicles', label: 'بخش خودرو و سرویس‌ها' });
      }
      if (/پیش‌بینی|ماه آینده|آینده|روند هزینه|بودجه پیشنهادی/.test(combined)) {
        actions.push({ module: 'forecast', label: 'نمودار پیش‌بینی مخارج' });
      }
      if (/بودجه|هزینه|مالی|خرج|پول|تومان|تراکنش|صرفه‌جویی/.test(combined)) {
        actions.push({ module: 'finance', label: 'مشاهده امور مالی و بودجه' });
      }
      if (/گارانتی|دستگاه|سریال|یخچال|لباسشویی|وسیله/.test(combined)) {
        actions.push({ module: 'assets', label: 'بررسی لوازم و گارانتی‌ها' });
      }
      if (/سند|مدرک|اسناد/.test(combined)) {
        actions.push({ module: 'documents', label: 'بایگانی اسناد و مدارک' });
      }
      if (/قبض|برق|آب|گاز|اینترنت|شارژ/.test(combined)) {
        actions.push({ module: 'services', label: 'مشاهده قبوض و پرداخت' });
      }
      if (/خرید|انبار|موجودی|کمبود|اقلام/.test(combined)) {
        actions.push({ module: 'shopping', label: 'مشاهده لیست خرید و انبارک' });
      }
      if (/یادآور|سررسید|تقویم|هشدار|یادداشت/.test(combined)) {
        actions.push({ module: 'reminders', label: 'تقویم یادآورها و هشدارها' });
      }
      if (/وظیفه|کار|مسئول/.test(combined)) {
        actions.push({ module: 'tasks', label: 'مدیریت وظایف خانه' });
      }
      if (/عضو|اعضا|خانواده|مهمان|نسبت/.test(combined)) {
        actions.push({ module: 'family', label: 'مشاهده اعضای خانواده' });
      }
      return actions.slice(0, 3);
    };

    const payloadFingerprint = computeSha256(
      JSON.stringify({
        homeId: authCtx.homeId,
        prompt: userPrompt,
        imageHash: imageDataUrl ? computeSha256(imageDataUrl) : '',
        audioHash: audioDataUrl ? computeSha256(audioDataUrl) : '',
        lastTurn: Array.isArray(history) && history.length > 0 ? history[history.length - 1]?.text?.slice(0, 120) : '',
      })
    );
    const dedupKey = `chat::${authCtx.session.userId}::${authCtx.homeId}::${payloadFingerprint}`;

    const execResult = await executeWithAiDedupAndConcurrency({
      dedupKey,
      userId: authCtx.session.userId,
      homeId: authCtx.homeId,
      category: 'chat',
      cacheTtlMs: 15_000,
      runner: async () => {
        const quotaCheck = checkHomeAiQuota(authCtx.homeId, 'chat');
        if (!quotaCheck.allowed) {
          return {
            status: 429,
            cacheable: false,
            body: {
              code: 'AI_QUOTA_EXCEEDED',
              scope: quotaCheck.scope,
              error: quotaCheck.error,
              quota: quotaCheck.quota,
            },
          };
        }

        if (ai) {
          const compactCtx = compactAssistantHomeContext(ctx);
          const recentHistoryText =
            Array.isArray(history) && history.length > 0
              ? history
                  .slice(-6)
                  .map((h) => `${h.sender === 'user' ? 'کاربر' : 'دستیار'}: ${clipText(h.text, 350)}`)
                  .join('\n')
              : '';

          const systemInstruction = `شما «دستیار هوشمند خانه‌یار» هستید؛ مشاور تخصصی مدیریت خانه و خانواده ایرانی.
پاسخ‌ها را دقیق، عددی، کاربردی و خوش‌خوان (با بولت‌گذاری و بخش‌های **پررنگ**) و به زبان فارسی روان، کوتاه و مفید بنویسید (مگر اینکه کاربر توضیح کامل بخواهد).
اگر کاربر تصویر یا پیام صوتی فرستاد، دقیق بررسی کنید؛ برای پیام صوتی در انتهای پاسخ <!--TRANSCRIPT:متن گفتار کاربر--> بگذارید.
برای عملیات مالی (هزینه، بودجه، الگوی تکرارشونده) یا تقویم (یادآور، یادداشت تقویم) و نیز عملیات چندتایی، تگ <!--ACTIONS:[...]--> بگذارید؛ برای تک‌عملیات ساده (وظیفه، خرید، خرابی) از <!--ACTION:{...}--> استفاده کنید:
- {"type":"create_expense","label":"عنوان","expense":{"title":"عنوان","amount":250000,"category":"other","date":"۱۴۰۵/۰۹/۰۱"}}
- {"type":"set_budget","label":"تنظیم بودجه","budget":{"monthlyLimit":20000000}}
- {"type":"create_recurring","label":"الگوی ماهانه","recurring":{"title":"اینترنت","kind":"bill","category":"internet","amount":400000,"dayOfMonth":15}}
- {"type":"create_calendar_note","label":"یادداشت تقویم","calendarNote":{"dayOffset":1,"eventTitle":"عنوان","note":"متن"}}
- {"type":"create_reminder","label":"یادآور","reminder":{"title":"عنوان","type":"bill","urgency":"urgent","description":"توضیح"}}
- {"type":"create_task","label":"ثبت وظیفه","task":{"title":"عنوان","priority":"normal","assignedToName":""}}
- {"type":"create_shopping","label":"خرید","shoppingItems":[{"title":"نام کالا","quantity":1,"unit":"عدد","category":"supermarket"}]}
- {"type":"create_maintenance","label":"ثبت خرابی","maintenance":{"title":"عنوان","priority":"high","description":"توضیح"}}
- {"type":"create_member","label":"افزودن عضو","member":{"name":"نام کامل عضو","relation":"همسر یا فرزند یا عضو خانواده","role":"member","phone":"","email":"","username":"","password":""}}
وقتی تگ <!--ACTIONS:[...]--> تولید می‌کنید، اطلاع دهید کارت تایید سریع آماده است.
بسیار مهم: برنامه فقط زمانی تغییری را در دیتابیس/لیست خانه ذخیره می‌کند که تگ معتبر <!--ACTION:{...}--> یا <!--ACTIONS:[...]--> در پاسخ شما باشد؛ بنابراین هرگز بدون قرار دادن تگ معتبر ادعا نکنید عضوی اضافه شد یا موردی ثبت گردید. اگر کاربر نام فردی که باید اضافه شود را ننوشته، ابتدا نام (و در صورت نیاز نسبت/نقش) را بپرسید.

داده‌های خانه:
${JSON.stringify(compactCtx)}
${recentHistoryText ? `\nگفتگوی اخیر:\n${recentHistoryText}` : ''}`;

          const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

          if (imageDataUrl && imageDataUrl.startsWith('data:')) {
            const match = imageDataUrl.match(/^data:([^;]+)(?:;[^,]*)?,(.+)$/);
            if (match) {
              parts.push({
                inlineData: {
                  mimeType: (match[1] || 'image/jpeg').split(';')[0].trim(),
                  data: match[2],
                },
              });
            }
          }

          if (audioDataUrl && audioDataUrl.startsWith('data:')) {
            const match = audioDataUrl.match(/^data:([^,;]*)(?:;[^,]*)?;base64,(.+)$/);
            if (match) {
              const rawMime = (match[1] || '').split(';')[0].trim();
              const safeAudioMime =
                rawMime && !rawMime.includes('octet-stream') ? rawMime : 'audio/webm';
              parts.push({
                inlineData: {
                  mimeType: safeAudioMime,
                  data: match[2],
                },
              });
            }
          }

          parts.push({ text: userPrompt });

          try {
            const hasMedia = Boolean(imageDataUrl || audioDataUrl);
            const response: any = await generateContentResilient(ai, {
              primaryModel: 'gemini-4-hydrogen',
              fallbackModel: 'gemini-3.5-flash-lite',
              contents: { parts },
              primaryTimeoutMs: hasMedia ? 24000 : 18000,
              fallbackTimeoutMs: 22000,
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                systemInstruction,
              },
            });

            const rawReplyText: string = response?.text || '';
            if (rawReplyText) {
              let aiAction: any = null;
              let aiPendingActions: any[] = [];
              let transcriptText = '';
              let cleanReply = rawReplyText;

              const transcriptMatch = rawReplyText.match(/<!--TRANSCRIPT:([\s\S]*?)-->/);
              if (transcriptMatch && transcriptMatch[1]) {
                transcriptText = transcriptMatch[1].trim();
                cleanReply = cleanReply.replace(/<!--TRANSCRIPT:[\s\S]*?-->/g, '').trim();
              }

              const actionsMatch = cleanReply.match(/<!--ACTIONS:([\s\S]*?)-->/);
              if (actionsMatch && actionsMatch[1]) {
                try {
                  const arr = JSON.parse(actionsMatch[1].trim());
                  if (Array.isArray(arr)) {
                    aiPendingActions = arr.map((a, idx) => ({ ...a, id: a.id || `act_${Date.now()}_${idx}` }));
                  }
                } catch {
                  // Ignore malformed tag
                }
                cleanReply = cleanReply.replace(/<!--ACTIONS:[\s\S]*?-->/g, '').trim();
              }

              const actionMatch = cleanReply.match(/<!--ACTION:([\s\S]*?)-->/);
              if (actionMatch && actionMatch[1]) {
                try {
                  const singleObj = JSON.parse(actionMatch[1].trim());
                  if (singleObj && singleObj.type) {
                    if (isQuickConfirmActionType(singleObj.type) || aiPendingActions.length > 0) {
                      aiPendingActions.push({ ...singleObj, id: `act_${Date.now()}_single` });
                    } else {
                      aiAction = singleObj;
                    }
                  }
                } catch {
                  // Ignore malformed tag
                }
                cleanReply = cleanReply.replace(/<!--ACTION:[\s\S]*?-->/g, '').trim();
              }

              const transcriptBundle =
                !aiAction &&
                aiPendingActions.length === 0 &&
                !parsedAction &&
                parsedPendingActions.length === 0 &&
                transcriptText
                  ? parsePersianAssistantActions(transcriptText, contextMembers)
                  : { autoAction: null, pendingActions: [] };

              const finalPending =
                aiPendingActions.length > 0
                  ? aiPendingActions
                  : parsedPendingActions.length > 0
                    ? parsedPendingActions
                    : transcriptBundle.pendingActions;

              const finalAction =
                finalPending.length > 0
                  ? undefined
                  : aiAction || parsedAction || transcriptBundle.autoAction || undefined;

              const tok = extractGeminiUsageTokens(
                response,
                systemInstruction.length + userPrompt.length + (hasMedia ? 600 : 0),
                rawReplyText.length
              );
              recordAiUsage({
                homeId: authCtx.homeId,
                userId: authCtx.session.userId,
                userName: authCtx.session.username,
                category: 'chat',
                outcome: 'gemini',
                inputTokens: tok.inputTokens,
                outputTokens: tok.outputTokens,
              });

              return {
                status: 200,
                body: {
                  reply: cleanReply,
                  transcript: transcriptText || undefined,
                  source: 'gemini',
                  assistantAction: finalAction,
                  pendingActions: finalPending.length > 0 ? finalPending : undefined,
                  suggestedActions: buildSuggestedActions(`${transcriptText} ${cleanReply}`),
                  usage: tok,
                },
              };
            }
          } catch (aiErr: any) {
            logServerErrorSafe('Assistant Gemini', aiErr);
            if (!parsedAction && parsedPendingActions.length === 0) {
              const errInfo = getGeminiErrorStatusAndMessage(aiErr);
              return {
                status: errInfo.status,
                cacheable: false,
                body: { error: errInfo.message },
              };
            }
          }
        }

    // Smart data-driven advisor fallback analyzing full live homeContext
    const toFa = (n: number | string) =>
      String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
    const formatToman = (v: number) => `${toFa(Math.round(v).toLocaleString('en-US'))} تومان`;

    const lower = userPrompt.toLowerCase();
    const assetsList: any[] = Array.isArray(ctx.assets) ? ctx.assets : [];
    const activeRepairs: any[] = Array.isArray(ctx.activeRepairs) ? ctx.activeRepairs : [];
    const unpaidBills: any[] = Array.isArray(ctx.unpaidBills) ? ctx.unpaidBills : [];
    const lowStockItems: any[] = Array.isArray(ctx.lowStockItems) ? ctx.lowStockItems : [];
    const pendingShopping: any[] = Array.isArray(ctx.pendingShopping) ? ctx.pendingShopping : [];
    const openTasks: any[] = Array.isArray(ctx.openTasks) ? ctx.openTasks : [];
    const expiringAssets: any[] = Array.isArray(ctx.expiringWarranties) ? ctx.expiringWarranties : [];
    const activeInstallments: any[] = Array.isArray(ctx.installments) ? ctx.installments : [];
    const vehiclesList: any[] = Array.isArray(ctx.vehicles) ? ctx.vehicles : [];
    const upcomingReminders: any[] = Array.isArray(ctx.upcomingReminders) ? ctx.upcomingReminders : [];
    const nextMonthForecast = ctx.nextMonthForecast || null;
    const budgetSummary = ctx.budgetSummary || null;

    let fallbackReply = '';

    if (parsedPendingActions.length > 0) {
      const bullets = parsedPendingActions
        .map((a, idx) => `${toFa(idx + 1)}. ${a.label || a.type}`)
        .join('\n');
      fallbackReply = `⚡ **عملیات پیشنهادی آماده تایید سریع است:**
لطفاً موارد زیر را بررسی کرده و برای ثبت نهایی در برنامه روی دکمه **«تایید و ثبت در برنامه»** کلیک کنید:
${bullets}`;
    } else if (parsedAction?.type === 'create_shopping' && parsedAction.shoppingItems?.length) {
      const summary = parsedAction.shoppingItems
        .map((it) => `${it.title} (${toFa(it.quantity)} ${it.unit})`)
        .join('، ');
      fallbackReply = `🛒 **درخواست خرید ثبت شد:**
اقلام زیر با موفقیت به لیست خرید «${ctx.homeName || 'خانه شما'}» اضافه شدند:
• ${summary}

می‌توانید در بخش **خرید و انبارک** این موارد را مشاهده، به عضو خانواده ارسال یا پس از خرید به انبار وارد کنید.`;
    } else if (parsedAction?.type === 'create_task' && parsedAction.task) {
      fallbackReply = `✅ **وظیفه جدید ثبت شد:**
• **عنوان:** ${parsedAction.task.title}
${parsedAction.task.assignedToName ? `• **مسئول انجام:** ${parsedAction.task.assignedToName}\n` : ''}• **دسته‌بندی:** ${parsedAction.task.category || 'متفرقه و روزمره'}

این وظیفه در فهرست **وظایف و کارها** ذخیره شد تا در موعد مقرر پیگیری شود.`;
    } else if (parsedAction?.type === 'create_maintenance' && parsedAction.maintenance) {
      fallbackReply = `🔧 **گزارش خرابی ثبت شد:**
• **موضوع:** ${parsedAction.maintenance.title}
• **اولویت:** ${parsedAction.maintenance.priority === 'urgent' ? 'فوری' : 'بالا'}

در بخش **تعمیرات و نگهداری** می‌توانید برای آن نوبت تکنسین یا هزینه ثبت کنید.`;
    } else if (parsedAction?.type === 'create_member' && parsedAction.member) {
      const roleLabel =
        parsedAction.member.role === 'admin'
          ? 'مدیر خانواده'
          : parsedAction.member.role === 'guest'
            ? 'مهمان'
            : 'عضو خانواده';
      fallbackReply = `👥 **درخواست افزودن عضو جدید آماده و ارسال شد:**
• **نام عضو:** ${parsedAction.member.name}
• **نسبت:** ${parsedAction.member.relation || 'عضو خانواده'}
• **نقش دسترسی:** ${roleLabel}${parsedAction.member.phone ? `\n• **شماره تماس:** ${toFa(parsedAction.member.phone)}` : ''}

برای صدور کد دعوت یا تنظیم حساب ورود مستقیم می‌توانید به بخش **اعضای خانواده** مراجعه کنید.`;
    } else if (
      /(عضو|اعضا|کسی رو اضافه|افزودن عضو|به خانواده اضافه)/.test(lower) &&
      !/(لیست خرید|وظیفه|هزینه)/.test(lower)
    ) {
      fallbackReply = `👥 **برای افزودن عضو جدید به خانه «${ctx.homeName || 'شما'}»:**
لطفاً نام عضو مورد نظر (و در صورت نیاز نسبت یا نقش او) را بنویسید، مثلاً:
• «عضو جدید به نام **سارا محمدی** با نسبت **همسر** اضافه کن»
• «**رضا کریمی** رو به عنوان **مهمان** اضافه کن»
• یا «**علی** با نام کاربری **ali_home** و رمز **123456** اضافه کن»`;
    } else if (audioDataUrl && !prompt?.trim()) {
      fallbackReply = `🎙️ **پیام صوتی شما دریافت و ثبت شد:**
صدای شما با موفقیت ارسال گردید. در حال حاضر سرویس پردازش مستقیم فایل صوتی در سرور در دسترس نیست (یا کلید هوش مصنوعی تنظیم نشده است).
• می‌توانید در کنار فایل صوتی متن کوتاهی هم بنویسید یا در مرورگر Chrome از قابلیت تبدیل هم‌زمان گفتار به متن استفاده کنید تا دستور شما بلافاصله اجرا شود.`;
    } else if (imageDataUrl) {
      fallbackReply = `📷 **بررسی تصویر ارسالی:**
تصویر شما دریافت شد. برای تحلیل دقیق بینایی تصویر (تشخیص خودکار کد خطای نمایشگر دستگاه یا جزئیات فنی روی برچسب)، نیاز به فعال بودن سرویس آنلاین هوش مصنوعی است.
• اگر روی نمایشگر دستگاه کدی (مثل E1، F05، H20 یا چشمک زدن چراغ) دیده می‌شود، همان کد همراه با نام دستگاه را بنویسید تا راه‌حل دقیق را ارائه دهم.
• با توجه به لیست لوازم ثبت‌شده در «${ctx.homeName || 'خانه شما'}» (${toFa(assetsList.length)} دستگاه)، می‌توانید در بخش **تعمیرات و نگهداری** این عکس را ضمیمه گزارش خرابی کنید.`;
    } else if (/قسط|اقساط|وام|تسهیلات|بدهی/.test(lower)) {
      const monthlySum = activeInstallments.reduce((s, i) => s + (Number(i.installmentAmount) || 0), 0);
      fallbackReply = activeInstallments.length > 0
        ? `💳 **گزارش هوشمند اقساط و تعهدات «${ctx.homeName || 'خانه'}»:**
• **تعداد اقساط فعال:** ${toFa(activeInstallments.length)} پرونده
• **تعهد ماهانه مجموع اقساط:** ${formatToman(monthlySum)}

**جزئیات اقساط جاری:**
${activeInstallments.slice(0, 5).map((i, idx) => `${toFa(idx + 1)}. **${i.title}** — مبلغ ${formatToman(i.installmentAmount || 0)} · سررسید بعدی: ${toFa(i.nextDueDate || '-')} (${toFa(i.paidInstallments || 0)} از ${toFa(i.totalInstallments || 0)} قسط پرداخت‌شده)`).join('\n')}

💡 با ثبت پرداخت در بخش **مدیریت اقساط**، هزینه به‌طور خودکار در امور مالی ثبت و سررسید ماه بعد در تقویم به‌روز می‌شود.`
        : `💳 **وضعیت اقساط و وام‌ها:**
در حال حاضر هیچ قسط فعالی برای «${ctx.homeName || 'خانه'}» ثبت نشده است. از بخش **مدیریت اقساط** می‌توانید وام‌ها یا خریدهای قسطی را با تاریخ شروع ثبت کنید تا سررسید همه ماه‌ها در تقویم مشخص شود.`;
    } else if (/خودرو|ماشین|موتور|پلاک|تعویض روغن|معاینه فنی|بیمه خودرو|بیمه شخص/.test(lower)) {
      fallbackReply = vehiclesList.length > 0
        ? `🚗 **گزارش ناوگان خودرو و موتور در «${ctx.homeName || 'خانه'}»:**
${vehiclesList.map((v, idx) => {
  const oilRemain = v.nextOilChangeKm && v.currentMileageKm ? v.nextOilChangeKm - v.currentMileageKm : null;
  return `${toFa(idx + 1)}. **${v.name}** (${v.plateNumber ? `پلاک ${v.plateNumber}` : `${v.brand || ''} ${v.model || ''}`.trim()})
• کیلومتر فعلی: ${toFa((v.currentMileageKm || 0).toLocaleString('en-US'))} کیلومتر${oilRemain !== null ? ` · مانده تا تعویض روغن: ${oilRemain <= 0 ? 'فوری (گذشته!)' : `${toFa(oilRemain)} کیلومتر`}` : ''}${v.thirdPartyInsuranceExpiry ? `\n• بیمه شخص ثالث: ${toFa(v.thirdPartyInsuranceExpiry)}` : ''}${v.technicalInspectionExpiry ? ` · معاینه فنی: ${toFa(v.technicalInspectionExpiry)}` : ''}`;
}).join('\n\n')}`
        : `🚗 **بخش خودرو:** هنوز خودرو یا موتورسیکلتی ثبت نشده است. از بخش **خودرو** می‌توانید پلاک، کیلومتر تعویض روغن بعدی و سررسید بیمه‌ها را ثبت کنید.`;
    } else if (/پیش‌بینی|ماه آینده|بودجه پیشنهادی|الگوی مصرف/.test(lower)) {
      fallbackReply = nextMonthForecast
        ? `📈 **پیش‌بینی مخارج و بودجه پیشنهادی ماه آینده:**
• **برآورد هزینه متغیر و میانگین تاریخی:** ${formatToman(nextMonthForecast.predictedVariable || 0)}
• **تعهدات ثابت ماهانه (اقساط + قبوض):** ${formatToman(nextMonthForecast.fixedCommitments || 0)}
• **مجموع هزینه پیش‌بینی‌شده ماه آینده:** ${formatToman(nextMonthForecast.totalPredicted || 0)}
• **سقف بودجه پیشنهادی (با حاشیه اطمینان):** ${formatToman(nextMonthForecast.recommendedBudget || 0)}

💡 برای مشاهده نمودار تفکیکی و اعمال مستقیم این بودجه، وارد بخش **پیش‌بینی مخارج** شوید.`
        : `📈 داده‌های مالی کافی برای پیش‌بینی دقیق در حال جمع‌آوری است. با ثبت تراکنش‌ها و اقساط، الگوریتم میانگین متحرک به‌طور خودکار بودجه ماه آینده را پیشنهاد می‌دهد.`;
    } else if (/یادآور|سررسید|تقویم|برنامه هفته/.test(lower)) {
      fallbackReply = upcomingReminders.length > 0
        ? `📅 **سررسیدها و یادآورهای پیش‌رو در «${ctx.homeName || 'خانه'}»:**
${upcomingReminders.slice(0, 6).map((r, idx) => `${toFa(idx + 1)}. **${r.title}** — تاریخ: ${toFa(r.dueDate || '-')} (${r.urgency === 'urgent' ? 'فوری' : 'عادی'})`).join('\n')}

می‌توانید در **یادآورها و هشدارها** روی هر رویداد یادداشت بگذارید یا برای اعضای خانواده نوتیفیکیشن بفرستید.`
        : `📅 در حال حاضر یادآور باز یا معوقه‌ای ثبت نشده است. از اینجا هم می‌توانید بگویید: «ثبت یادآور پرداخت قبض برق».`;
    } else if (/(وظیفه|وظایف|کارها|کار امروز|کارهای باز|عقب‌افتاده)/.test(lower) && !lower.includes('گزارش کامل')) {
      fallbackReply = openTasks.length > 0
        ? `✅ **فهرست وظایف باز و پیگیری‌های «${ctx.homeName || 'خانه'}» (${toFa(openTasks.length)} مورد):**
${openTasks.slice(0, 8).map((t, idx) => `${toFa(idx + 1)}. **${t.title}**${t.assignedTo ? ` — مسئول: ${t.assignedTo}` : ''}${t.dueDate ? ` · سررسید: ${toFa(t.dueDate)}` : ''}`).join('\n')}

💡 می‌توانید همین‌جا بنویسید: «وظیفه جدید ثبت کن شستشوی فیلتر کولر» تا بلافاصله ثبت شود.`
        : `✅ **وظایف خانه:** تمامی وظایف ثبت‌شده انجام شده‌اند و کار بازی باقی نمانده است.`;
    } else if (/(قبض|قبوض|پرداختی|بدهی قبض)/.test(lower) && !/(هزینه|بودجه|پیش‌بینی|گزارش کامل)/.test(lower)) {
      const unpaidTotal = unpaidBills.reduce((s, b) => s + (Number(b.amount) || 0), 0);
      fallbackReply = unpaidBills.length > 0
        ? `⚡ **قبوض در انتظار پرداخت «${ctx.homeName || 'خانه'}»:**
• **تعداد قبض معوق/جاری:** ${toFa(unpaidBills.length)} قبض (جمع: **${formatToman(unpaidTotal)}**)

${unpaidBills.slice(0, 6).map((b, idx) => `${toFa(idx + 1)}. **${b.title}** — مبلغ ${formatToman(b.amount || 0)}${b.dueDate ? ` · مهلت پرداخت: ${toFa(b.dueDate)}` : ''}`).join('\n')}

💡 در بخش **سرویس‌ها و قبوض** می‌توانید رسید پرداخت را ثبت یا زنگ هشدار صوتی اختصاصی تنظیم کنید.`
        : `⚡ **وضعیت قبوض:** تمام قبوض ثبت‌شده این خانه تسویه شده‌اند ✓`;
    } else if (
      lower.includes('وضعیت کلی') ||
      lower.includes('تحلیل کامل') ||
      lower.includes('گزارش') ||
      lower.includes('خلاصه') ||
      lower.includes('اولویت') ||
      lower.includes('امروز')
    ) {
      const unpaidTotal = unpaidBills.reduce((s, b) => s + (Number(b.amount) || 0), 0);
      const monthlyInstallments = activeInstallments.reduce((s, i) => s + (Number(i.installmentAmount) || 0), 0);
      fallbackReply = `📊 **خلاصه زنده و اولویت‌های «${ctx.homeName || 'خانه شما'}»:**

• **مالی و بودجه:** ${
        budgetSummary
          ? `از بودجه ${formatToman(budgetSummary.allocated || 0)} تاکنون **${formatToman(budgetSummary.spent || 0)}** (${toFa(budgetSummary.percent || 0)}٪) هزینه شده است.${
              budgetSummary.topCategory ? ` بیشترین هزینه مربوط به «${budgetSummary.topCategory}» است.` : ''
            }`
          : 'بودجه ماهانه هنوز تنظیم نشده است.'
      }
• **اقساط و تعهدات فعال:** ${
        activeInstallments.length > 0
          ? `${toFa(activeInstallments.length)} قسط فعال (تعهد ماهانه **${formatToman(monthlyInstallments)}**)`
          : 'قسط فعالی ثبت نشده است ✓'
      }
• **قبوض در انتظار پرداخت:** ${
        unpaidBills.length > 0
          ? `${toFa(unpaidBills.length)} قبض پرداخت‌نشده به مجموع **${formatToman(unpaidTotal)}** (${unpaidBills.map((b) => b.title).slice(0, 3).join('، ')})`
          : 'تمام قبوض فعلی تسویه شده‌اند ✓'
      }
• **وظایف باز:** ${
        openTasks.length > 0
          ? `${toFa(openTasks.length)} وظیفه (${openTasks.slice(0, 3).map((t) => t.title).join('، ')})`
          : 'همه وظایف انجام شده‌اند ✓'
      }
• **تعمیرات و سرویس:** ${
        activeRepairs.length > 0
          ? `${toFa(activeRepairs.length)} مورد تعمیر باز (${activeRepairs.map((r) => r.title || r).slice(0, 3).join('، ')})`
          : 'مورد تعمیری باز وجود ندارد ✓'
      }
• **خودرو، خرید و انبارک:** ${toFa(vehiclesList.length)} خودرو · ${toFa(pendingShopping.length)} قلم خرید · ${toFa(lowStockItems.length)} کمبود انبارک · ${toFa(expiringAssets.length)} هشدار گارانتی.`;
    } else if (lower.includes('گارانتی') || lower.includes('انقضا')) {
      fallbackReply = expiringAssets.length > 0
        ? `🛡️ **بررسی اعتبار گارانتی لوازم «${ctx.homeName || 'خانه'}»:**
تعداد **${toFa(expiringAssets.length)} وسیله** نیاز به توجه فوری دارند:
${expiringAssets.map((a, i) => `${toFa(i + 1)}. **${a.name}** (${a.brand || ''}) — تاریخ اعتبار: ${a.warrantyExpiryDate}`).join('\n')}

💡 **پیشنهاد خانه‌یار:** پیش از پایان اعتبار گارانتی، سرویس دوره‌ای رایگان یا بررسی سلامت فنی این دستگاه‌ها را از نمایندگی مجاز پیگیری کنید و تصویر برگه گارانتی را در بخش «اسناد» ذخیره نمایید.`
        : `🛡️ **وضعیت گارانتی لوازم خانه:**
در بین ${toFa(assetsList.length)} وسیله ثبت‌شده در «${ctx.homeName || 'خانه'}»، هیچ دستگاهی در ۳۰ روز آینده منقضی نمی‌شود و همه گارانتی‌ها معتبر هستند.`;
    } else if (lower.includes('انبار') || lower.includes('موجودی') || lower.includes('کمبود') || lower.includes('خرید')) {
      fallbackReply = `📦 **گزارش هوشمند انبارک و لیست خرید:**
• **کالاهای رو به اتمام (${toFa(lowStockItems.length)} مورد):** ${
        lowStockItems.length > 0
          ? lowStockItems.map((i) => `${i.title} (باقی‌مانده: ${toFa(i.quantity)} ${i.unit})`).join('، ')
          : 'موجودی همه کالاهای انبار کافی است ✓'
      }
• **صف خرید فعلی (${toFa(pendingShopping.length)} قلم):** ${
        pendingShopping.length > 0
          ? pendingShopping.slice(0, 5).map((s) => `${s.title} (${toFa(s.quantity)} ${s.unit})`).join('، ')
          : 'صف خرید خالی است.'
      }

💡 می‌توانید اقلام رو به اتمام را مستقیماً به لیست خرید اضافه کرده و برای یکی از اعضای خانواده ارسال کنید.`;
    } else if (lower.includes('پکیج') || lower.includes('فشار') || lower.includes('آب گرم') || lower.includes('شوفاژ')) {
      const boiler = assetsList.find((a) => /پکیج|شوفاژ|موتورخانه/.test(`${a.name} ${a.model}`));
      fallbackReply = `🔧 **راهنمای تخصصی عیب‌یابی پکیج شوفاژ${boiler ? ` (${boiler.name} ${boiler.brand || ''})` : ''}:**
۱. **تنظیم فشار بار:** شیر پرکن مشکی یا آبی کوچک زیر پکیج را به سمت چپ (پادساعتگرد) باز کنید.
۲. **حد مجاز:** عقربه مانومتر را زیر نظر بگیرید تا دقیقاً بین **۱.۵ تا ۱.۸ بار** برسد، سپس بلافاصله شیر پرکن را محکم ببندید.
۳. **هواگیری رادیاتورها:** در صورت سرد بودن بخش بالایی رادیاتور، پیچ هواگیری را کمی باز کنید تا هوا خارج شده و آب یکدست بیاید.
⚠️ **نکته ایمنی:** اگر فشار مدام افت می‌کند یا از زیر دستگاه آب چکه می‌کند، شیر فلکه ورودی آب و گاز را ببندید و از بخش «تعمیرات» درخواست سرویس‌کار ثبت کنید.`;
    } else if (lower.includes('یخچال') || lower.includes('فیلتر') || lower.includes('ساید')) {
      fallbackReply = `🧊 **راهنمای نگهداری تخصصی یخچال و فریزر:**
• **تعویض فیلتر آب:** فیلتر آب داخلی/پشت یخچال حداکثر هر **۶ ماه یک‌بار** باید تعویض شود تا به پمپ یخ‌ساز فشار نیاید و طعم آب تغییر نکند.
• **گردگیری کندانسور:** هر ۶ ماه با جاروبرقی گردوغبار لوله‌های پشت/زیر یخچال را تمیز کنید (کاهش مصرف برق تا ۱۵٪).
• **دمای استاندارد:** یخچال بین **۳ تا ۴ درجه** و فریزر **منفی ۱۸ تا منفی ۲۰ درجه** سانتی‌گراد.`;
    } else if (lower.includes('لباسشویی') || lower.includes('بوش') || lower.includes('تکان') || lower.includes('لرزش')) {
      fallbackReply = `🧺 **راهنمای رفع لرزش و نگهداری ماشین لباسشویی:**
• **تراز کردن پایه‌ها:** هر ۴ پایه زیر دستگاه باید کاملاً روی زمین سفت باشد (تکان قطری با دست نداشته باشد)؛ مهره‌های قفلی پایه‌ها را سفت کنید.
• **تمیز کردن فیلتر پمپ:** فیلتر تخلیه پایین سمت راست را هر ۲ ماه یک‌بار باز کرده و سکه یا پرزها را تخلیه کنید.
• **جرم‌گیری دیگ:** هر دو ماه یک شستشوی خالی با دمای ۶۰ درجه و جرم‌گیر استاندارد اجرا کنید تا بوی نامطبوع و رسوب از بین برود.`;
    } else if (lower.includes('فصلی') || lower.includes('پاییز') || lower.includes('زمستان') || lower.includes('تابستان') || lower.includes('سرویس')) {
      const assetNames = assetsList.slice(0, 6).map((a) => `${a.name}${a.brand ? ` (${a.brand})` : ''}`);
      fallbackReply = `🛠️ **چک‌لیست سرویس فصلی اختصاصی برای «${ctx.homeName || 'خانه شما'}»:**
${assetNames.length > 0 ? `بر اساس لوازم ثبت‌شده شما (${assetNames.join('، ')}):\n` : ''}۱. **سیستم گرمایش/سرمایش:** بررسی فشار پکیج (۱.۵ بار)، هواگیری رادیاتورها و شستشوی فیلترهای اسپلیت.
۲. **آب‌بندی و عایق:** بازبینی درزگیر پنجره‌ها و تمیز کردن کفشور بالکن و تراس پیش از بارندگی.
۳. **لوازم آشپزخانه:** تعویض فیلتر یخچال ساید، تمیز کردن فیلتر ماشین لباسشویی و جرم‌گیری ظرفشویی.
۴. **تأسیسات ایمنی:** تست محافظ برق یخچال و پکیج و بررسی فشار شیر اصلی آب.`;
    } else if (lower.includes('قبض') || lower.includes('برق') || lower.includes('گاز') || lower.includes('هزینه') || lower.includes('بودجه') || lower.includes('مالی') || lower.includes('انرژی')) {
      const unpaidTotal = unpaidBills.reduce((s, b) => s + (Number(b.amount) || 0), 0);
      fallbackReply = `💰 **تحلیل هوشمند مالی، قبوض و صرفه‌جویی انرژی:**
${
  budgetSummary
    ? `• **وضعیت بودجه ماه جاری:** هزینه ثبت‌شده **${formatToman(budgetSummary.spent || 0)}** از سقف **${formatToman(budgetSummary.allocated || 0)}** (${toFa(budgetSummary.percent || 0)}٪).`
    : ''
}
${
  unpaidBills.length > 0
    ? `• **قبوض پرداخت‌نشده:** ${toFa(unpaidBills.length)} مورد به مبلغ **${formatToman(unpaidTotal)}** (${unpaidBills.map((b) => b.title).join('، ')}).`
    : '• **قبوض:** تمام قبوض جاری پرداخت شده‌اند ✓'
}

💡 **۳ راهکار فوری کاهش هزینه:**
۱. استفاده از ماشین لباسشویی و ظرفشویی را به ساعات کم‌باری (پس از ۲۲ شب یا پیش از ۱۲ ظهر) منتقل کنید.
۲. دمای پکیج را در زمستان روی ۴۵ تا ۵۵ درجه تنظیم و پنجره‌ها را درزگیری کنید (کاهش حدود ۲۰٪ مصرف گاز).
۳. هزینه‌های خرد روزانه را در ماژول مالی ثبت و از نمودار پیش‌بینی ماه آینده برای کنترل سقف بودجه استفاده کنید.`;
    } else {
      fallbackReply = `سلام! من **دستیار هوشمند خانه‌یار** هستم و به اطلاعات زنده خانه «${ctx.homeName || 'شما'}» دسترسی دارم:

• **دارایی‌ها و خودرو:** ${toFa(assetsList.length)} وسیله · ${toFa(vehiclesList.length)} خودرو · ${toFa(expiringAssets.length)} هشدار گارانتی
• **تعهدات و امور جاری:** ${toFa(activeInstallments.length)} قسط فعال · ${toFa(unpaidBills.length)} قبض پرداخت‌نشده · ${toFa(activeRepairs.length)} تعمیر باز · ${toFa(lowStockItems.length)} کمبود انبارک

می‌توانید از میکروفون یا پیام متنی برای پرسش یا دستور مستقیم استفاده کنید، مثلاً:
• «به لیست خرید اضافه کن ۲ کیلو سیب زمینی و شیر»
• «وظیفه جدید ثبت کن شستشوی فیلتر کولر»
• «ثبت یادآور تمدید بیمه خودرو»
• «ثبت هزینه ۴۵۰ هزار تومان تعمیر پکیج»
• «گزارش اقساط، خودروها و پیش‌بینی مخارج ماه آینده را بده»`;
    }

        recordAiUsage({
          homeId: authCtx.homeId,
          userId: authCtx.session.userId,
          userName: authCtx.session.username,
          category: 'chat',
          outcome: 'local_fallback',
        });

        return {
          status: 200,
          body: {
            reply: fallbackReply,
            source: 'smart_local_advisor',
            assistantAction: parsedPendingActions.length === 0 ? parsedAction || undefined : undefined,
            pendingActions: parsedPendingActions.length > 0 ? parsedPendingActions : undefined,
            suggestedActions: buildSuggestedActions(fallbackReply),
          },
        };
      },
    });

    if (execResult.fromCache) {
      recordAiUsage({
        homeId: authCtx.homeId,
        userId: authCtx.session.userId,
        userName: authCtx.session.username,
        category: 'chat',
        outcome: 'cached',
      });
    }

    return res.status(execResult.status).json(execResult.body);
  } catch (err) {
    logServerErrorSafe('Assistant API', err);
    return res.status(500).json({
      error: 'خطا در ارتباط با سرور دستیار هوشمند.',
    });
  }
});

const ALLOWED_TTS_VOICES = new Set([
  'Kore',
  'Zephyr',
  'Puck',
  'Charon',
  'Fenrir',
  'Aoede',
  'Leda',
]);

app.post('/api/ai/tts', async (req, res) => {
  try {
    const authCtx = await authenticateAiHomeRequest(req, res, { category: 'tts' });
    if (!authCtx) return;

    const rawText = String(req.body?.text || '').trim();
    const requestedVoice = String(req.body?.voiceName || 'Kore').trim();
    const requestedStyle = String(
      req.body?.style || 'Speak naturally, warmly, clearly, and politely at a comfortable pace.'
    ).trim();

    const cleanedText = rawText
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/\*\*|__|~~|`|#+/g, '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      .replace(/[•✓⚡🔧🛒✅📊📦🛡️⚠️📷💡🎙️🛠️🧊🧺💰]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 2400);

    if (!cleanedText) {
      return res.status(400).json({ error: 'متن معتبر برای تبدیل به گفتار ارسال نشده است.' });
    }

    const safeVoice = ALLOWED_TTS_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';
    const payloadHash = computeSha256(`${safeVoice}::${requestedStyle}::${cleanedText}`);
    const dedupKey = `tts::${authCtx.homeId}::${payloadHash}`;

    const execResult = await executeWithAiDedupAndConcurrency({
      dedupKey,
      userId: authCtx.session.userId,
      homeId: authCtx.homeId,
      category: 'tts',
      cacheTtlMs: 5 * 60 * 1000,
      runner: async () => {
        const quotaCheck = checkHomeAiQuota(authCtx.homeId, 'tts');
        if (!quotaCheck.allowed) {
          return {
            status: 429,
            cacheable: false,
            body: {
              code: 'AI_QUOTA_EXCEEDED',
              scope: quotaCheck.scope,
              error: quotaCheck.error,
              quota: quotaCheck.quota,
              fallbackToBrowser: true,
            },
          };
        }

        if (!ttsAi) {
          return {
            status: 503,
            cacheable: false,
            body: {
              error: 'سرویس تبدیل متن به گفتار در دسترس نیست.',
              fallbackToBrowser: true,
            },
          };
        }

        try {
          const ttsResponse: any = await generateContentSingleAttempt(ttsAi, {
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanedText,
                    speechMetadata: {
                      style: requestedStyle,
                    },
                  } as any,
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: safeVoice,
                  },
                },
              },
            },
            timeoutMs: 25000,
          });

          const inlinePart = ttsResponse?.candidates?.[0]?.content?.parts?.find(
            (p: any) => p?.inlineData?.data
          );
          const audioBase64 = inlinePart?.inlineData?.data;
          const mimeType = inlinePart?.inlineData?.mimeType || 'audio/wav';

          if (!audioBase64) {
            return {
              status: 502,
              cacheable: false,
              body: {
                error: 'خروجی صوتی از سرویس هوشمند دریافت نشد.',
                fallbackToBrowser: true,
              },
            };
          }

          const tok = extractGeminiUsageTokens(
            ttsResponse,
            cleanedText.length,
            Math.max(150, Math.ceil(String(audioBase64).length / 400))
          );
          recordAiUsage({
            homeId: authCtx.homeId,
            userId: authCtx.session.userId,
            userName: authCtx.session.username,
            category: 'tts',
            outcome: 'gemini',
            inputTokens: tok.inputTokens,
            outputTokens: tok.outputTokens,
          });

          return {
            status: 200,
            body: {
              success: true,
              audioBase64,
              mimeType,
              voiceName: safeVoice,
              usage: tok,
            },
          };
        } catch (err) {
          logServerErrorSafe('TTS Gemini', err);
          const errInfo = getGeminiErrorStatusAndMessage(err);
          return {
            status: errInfo.status,
            cacheable: false,
            body: {
              error: errInfo.message,
              fallbackToBrowser: true,
            },
          };
        }
      },
    });

    if (execResult.fromCache) {
      recordAiUsage({
        homeId: authCtx.homeId,
        userId: authCtx.session.userId,
        userName: authCtx.session.username,
        category: 'tts',
        outcome: 'cached',
      });
    }

    return res.status(execResult.status).json(execResult.body);
  } catch (err) {
    logServerErrorSafe('TTS API', err);
    return res.status(502).json({
      error: 'خطا در تبدیل متن به گفتار.',
      fallbackToBrowser: true,
    });
  }
});

// Setup Vite in development or serve static in production
async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        port: Number(PORT),
        hmr: process.env.DISABLE_HMR === 'true' ? false : {
          server: httpServer,
        },
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`HomeYar Server running on port ${PORT}`);
  });
}

if (process.env.HOMEYAR_TEST_MODE !== '1') {
  startServer();
}

export { app };

export const __testControl =
  process.env.HOMEYAR_TEST_MODE === '1'
    ? {
        setAiClients: (nextAi: any, nextTtsAi: any) => {
          ai = nextAi;
          ttsAi = nextTtsAi;
        },
        clearRateAndDedupState: () => {
          aiRateWindowUser.clear();
          aiRateWindowHome.clear();
          activeUserCategoryCounts.clear();
          activeHomeAiCounts.clear();
          inFlightAiPromises.clear();
          aiDedupResponseCache.clear();
          firestoreHomeAclCache.clear();
          firebaseTokenUidCache.clear();
        },
        resetHomeUsageForTest: (homeId: string) => {
          delete aiUsageStore[homeId];
          savePersistedAiUsageStore(aiUsageStore);
        },
        getRateLimits: () => AI_RATE_LIMITS,
      }
    : undefined;

