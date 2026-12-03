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

// Initialize GoogleGenAI SDK safely
let ai: GoogleGenAI | null = null;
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
  } catch (err) {
    console.error('Failed to initialize GoogleGenAI client:', err);
  }
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'HomeYar (خانه‌یار)',
    aiAvailable: Boolean(ai),
    timestamp: new Date().toISOString(),
  });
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
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const now = new Date().toISOString();
    items.forEach((item: { id?: string; entity?: string; action?: string; label?: string; createdAt?: string }) => {
      if (item && item.id && !syncedMutationLog.some((existing) => existing.id === item.id)) {
        syncedMutationLog.unshift({
          id: String(item.id),
          entity: String(item.entity || 'homeyar_data'),
          action: String(item.action || 'update'),
          label: String(item.label || 'تغییر محلی'),
          createdAt: String(item.createdAt || now),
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
    res.status(500).json({ error: 'Sync processing failed', details: err?.message || String(err) });
  }
});

// Real-Time Cross-Browser Notification Relay (SSE + Push)
interface RelayedNotification {
  id: string;
  homeId: string;
  title: string;
  message: string;
  senderName?: string;
  targetMemberId?: string;
  targetMemberName?: string;
  timestamp: string;
  type: string;
}

const notificationSseClients = new Map<string, Set<express.Response>>();
const recentRelayedNotifications = new Map<string, RelayedNotification[]>();

app.get('/api/notifications/stream', (req, res) => {
  const homeId = String(req.query.homeId || '').trim();
  if (!homeId) {
    return res.status(400).json({ error: 'homeId is required' });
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

app.post('/api/notifications/push', (req, res) => {
  try {
    const body = req.body as Partial<RelayedNotification>;
    const homeId = String(body?.homeId || '').trim();
    const id = String(body?.id || '').trim();
    if (!homeId || !id || !body?.title) {
      return res.status(400).json({ error: 'Invalid notification payload' });
    }

    const notif: RelayedNotification = {
      id,
      homeId,
      title: String(body.title).slice(0, 200),
      message: String(body.message || '').slice(0, 1000),
      senderName: body.senderName ? String(body.senderName).slice(0, 120) : undefined,
      targetMemberId: body.targetMemberId ? String(body.targetMemberId).slice(0, 128) : undefined,
      targetMemberName: body.targetMemberName ? String(body.targetMemberName).slice(0, 120) : undefined,
      timestamp: String(body.timestamp || new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })),
      type: String(body.type || 'system').slice(0, 60),
    };

    const history = recentRelayedNotifications.get(homeId) || [];
    if (!history.some((n) => n.id === notif.id)) {
      recentRelayedNotifications.set(homeId, [notif, ...history].slice(0, 30));
      const clients = notificationSseClients.get(homeId);
      if (clients && clients.size > 0) {
        const frame = `event: notification\ndata: ${JSON.stringify(notif)}\n\n`;
        clients.forEach((clientRes) => {
          try {
            clientRes.write(frame);
          } catch {
            // Ignore closed stream
          }
        });
      }
    }

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Relay push failed' });
  }
});

// Authentication & Home Invite Store & Endpoints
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
  createdAt: string;
  redeemedCount: number;
}

const DATA_DIR = path.resolve(__dirname, '.data');
const AUTH_USERS_FILE = path.join(DATA_DIR, 'auth-users.json');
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

const serverUsers: ServerUserRecord[] = loadPersistedUsers();
const serverInvites: Map<string, ServerInviteRecord> = new Map();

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

const signSessionToken = (user: { id: string; username: string }): string => {
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      username: user.username,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SERVER_AUTH_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
};

const verifyBearerSession = (
  req: express.Request
): { userId: string; username: string } | null => {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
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
    return { userId: String(parsed.sub), username: String(parsed.username || '') };
  } catch {
    return null;
  }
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

const sendRecoveryEmail = async (params: {
  to: string;
  code: string;
  userName: string;
  language: 'fa' | 'en';
}): Promise<void> => {
  const subject =
    params.language === 'en'
      ? 'HomeYar — Password Reset Verification Code'
      : 'خانه‌یار — کد بازیابی رمز عبور';

  const text =
    params.language === 'en'
      ? `Hello ${params.userName},\n\nYour HomeYar password reset code is: ${params.code}\nThis code expires in 10 minutes. Never share it with anyone.\n`
      : `سلام ${params.userName} عزیز،\n\nکد بازیابی رمز عبور حساب خانه‌یار شما: ${params.code}\nاین کد تا ۱۰ دقیقه معتبر است. لطفاً آن را در اختیار دیگران قرار ندهید.\n`;

  const html =
    params.language === 'en'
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
    const { name, username, identifier, contact, email, phone, password, language } = req.body as {
      name?: string;
      username?: string;
      identifier?: string;
      contact?: string;
      email?: string;
      phone?: string;
      password?: string;
      language?: 'fa' | 'en';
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

    if (!parsedContact.email) {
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
    return res.status(500).json({ error: 'Registration failed', details: err?.message || String(err) });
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
    if (!found || !verifyPasswordServer(cleanPassword, found.passwordHash)) {
      return res.status(401).json({
        error: 'نام کاربری یا رمز عبور مطابقت ندارد.',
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
    return res.status(500).json({ error: 'Login failed', details: err?.message || String(err) });
  }
});

app.post('/api/auth/google-session', async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken) {
      return res.status(400).json({ error: 'Missing Firebase ID token' });
    }
    const firebaseCfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(firebaseCfgPath)) {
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
    const token = signSessionToken({ id: fbUser.localId, username: handle });
    return res.json({ success: true, token });
  } catch (err: any) {
    return res.status(500).json({ error: 'Google session verification failed', details: err?.message || String(err) });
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

const hashOtp = (username: string, code: string): string =>
  crypto.createHmac('sha256', SERVER_AUTH_SECRET).update(`${username}:${code}`).digest('hex');

app.post('/api/auth/admin-register-member', (req, res) => {
  try {
    const session = verifyBearerSession(req);
    if (!session) {
      return res.status(401).json({
        error: 'نشست شما معتبر نیست یا منقضی شده است. لطفاً یک بار خارج شده و مجدداً وارد شوید.',
      });
    }

    const { name, username, identifier, email, phone, password, language } = req.body as {
      name?: string;
      username?: string;
      identifier?: string;
      email?: string;
      phone?: string;
      password?: string;
      language?: 'fa' | 'en';
    };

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

    const existing = serverUsers.find(
      (u) => u.username === cleanUsername || u.identifier === cleanUsername
    );
    if (existing) {
      existing.name = cleanName;
      existing.username = cleanUsername;
      existing.passwordHash = hashPasswordServer(cleanPassword);
      existing.language = resolvedLang;
      if (parsedContact.email) existing.email = parsedContact.email;
      if (parsedContact.phone) existing.phone = parsedContact.phone;
      savePersistedUsers(serverUsers);
      return res.json({ success: true, userId: existing.id, updated: true });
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
    return res.json({ success: true, userId: user.id, updated: false });
  } catch (err: any) {
    return res.status(500).json({ error: 'Member registration failed', details: err?.message || String(err) });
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
      await sendRecoveryEmail({
        to: found.email,
        code: otpCode,
        userName: found.name,
        language: found.language,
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
        error: 'نشست شما معتبر نیست یا منقضی شده است. لطفاً یک بار خارج شده و مجدداً وارد شوید.',
      });
    }

    if (!found) {
      const createdUser: ServerUserRecord = {
        id: `usr_${Date.now()}`,
        name: String(name || 'کاربر خانه‌یار').trim(),
        username: cleanId,
        identifier: cleanId,
        passwordHash: hashPasswordServer(cleanPass),
        language: 'fa',
        createdAt: new Date().toISOString(),
      };
      serverUsers.push(createdUser);
      savePersistedUsers(serverUsers);
    } else {
      found.passwordHash = hashPasswordServer(cleanPass);
      savePersistedUsers(serverUsers);
    }

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: 'Password reset failed', details: err?.message || String(err) });
  }
});

app.post('/api/invites/create', (req, res) => {
  try {
    const { code, homeId, homeName, role, relation, invitedName, createdByName } = req.body as Partial<ServerInviteRecord>;
    const normalizedCode = String(code || `HY-${Math.random().toString(36).substring(2, 10)}`).trim();

    const record: ServerInviteRecord = {
      code: normalizedCode,
      homeId: String(homeId || 'home_1'),
      homeName: String(homeName || 'خانه‌یار'),
      role: role || 'member',
      relation: String(relation || 'عضو خانواده'),
      invitedName: invitedName ? String(invitedName).trim() : undefined,
      createdByName: String(createdByName || 'مدیر خانه'),
      createdAt: new Date().toISOString(),
      redeemedCount: 0,
    };

    serverInvites.set(normalizedCode, record);
    return res.json({ success: true, invite: record });
  } catch (err: any) {
    return res.status(500).json({ error: 'Invite creation failed', details: err?.message || String(err) });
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
  return res.json({ success: true, invite });
});

app.patch('/api/invites/:code', (req, res) => {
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
  const { invitedName, relation, role } = req.body || {};
  const updated: ServerInviteRecord = {
    ...invite,
    invitedName: invitedName !== undefined ? String(invitedName).trim() || undefined : invite.invitedName,
    relation: relation !== undefined ? String(relation).trim() || invite.relation : invite.relation,
    role: role || invite.role,
  };
  serverInvites.set(matchedKey, updated);
  return res.json({ success: true, invite: updated });
});

app.delete('/api/invites/:code', (req, res) => {
  const code = String(req.params.code || '').trim();
  if (serverInvites.has(code)) {
    serverInvites.delete(code);
    return res.json({ success: true });
  }
  for (const k of serverInvites.keys()) {
    if (k.toUpperCase() === code.toUpperCase()) {
      serverInvites.delete(k);
      return res.json({ success: true });
    }
  }
  return res.json({ success: true });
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
    const { imageDataUrl, rawText, pendingItems } = req.body as {
      imageDataUrl?: string;
      rawText?: string;
      pendingItems?: Array<{ id: string; title: string }>;
    };

    if (!imageDataUrl && !rawText?.trim()) {
      return res.status(400).json({ error: 'لطفاً تصویر فاکتور/لیست یا متن اقلام خریداری‌شده را وارد کنید.' });
    }

    const pendingList = Array.isArray(pendingItems) ? pendingItems : [];
    const matchPendingItem = (title: string): string | undefined => {
      const clean = title.trim().toLowerCase();
      if (!clean) return undefined;
      const found = pendingList.find((p) => {
        const pt = p.title.trim().toLowerCase();
        return pt === clean || pt.includes(clean) || clean.includes(pt);
      });
      return found?.id;
    };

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

        let receiptTimer: ReturnType<typeof setTimeout> | undefined;
        const timeoutPromise = new Promise<never>((_, reject) => {
          receiptTimer = setTimeout(() => reject(new Error('Receipt scan timeout')), 30000);
        });

        const aiPromise = ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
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

        let response: any;
        try {
          response = await Promise.race([aiPromise, timeoutPromise]);
        } finally {
          if (receiptTimer) clearTimeout(receiptTimer);
        }
        const parsed = JSON.parse((response.text ?? '{}').trim());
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

        return res.json({
          success: true,
          source: 'gemini',
          storeName: parsed.storeName || '',
          purchaseDate: parsed.purchaseDate || '',
          items: normalizedItems,
          unreadableRows,
        });
      } catch (aiErr) {
        console.warn('Gemini receipt scan fallback activated:', aiErr);
      }
    }

    // Fallback when API key isn't set or AI call fails
    if (rawText?.trim()) {
      const parsedLocal = parseReceiptTextLines(rawText);
      const parsedItems = parsedLocal.items.map((it) => ({
        ...it,
        matchedPendingId: matchPendingItem(it.title),
      }));
      return res.json({
        success: true,
        source: 'local_parser',
        storeName: '',
        purchaseDate: '',
        items: parsedItems,
        unreadableRows: parsedLocal.unreadableRows,
      });
    }

    return res.json({
      success: true,
      source: 'manual_assist',
      storeName: '',
      purchaseDate: '',
      items: [],
      unreadableRows: [],
      note: 'تصویر با موفقیت بارگذاری شد. اطلاعات اقلام را در ردیف‌های زیر تکمیل یا در کادر متن وارد کنید تا به انبار اضافه شوند.',
    });
  } catch (err: any) {
    console.error('Receipt scan error:', err);
    return res.status(500).json({
      error: 'خطا در تحلیل لیست یا فاکتور خرید.',
      details: err?.message || String(err),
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
    const { imageDataUrl, rawBarcode } = req.body as {
      imageDataUrl?: string;
      rawBarcode?: string;
    };

    if (!imageDataUrl && !rawBarcode?.trim()) {
      return res.status(400).json({ error: 'لطفاً تصویر بارکد/قبض یا کد ۲۶ رقمی را وارد کنید.' });
    }

    if (rawBarcode?.trim() && !imageDataUrl) {
      const decoded = decodeIranianBillBarcode(rawBarcode);
      if (!decoded.billingId && !decoded.paymentId) {
        return res.status(400).json({
          error: 'کد بارکد معتبر نبود. بارکد قبض استاندارد ۲۶ رقم (۱۳ رقم شناسه قبض + ۱۳ رقم شناسه پرداخت) است.',
        });
      }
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

    if (ai && imageDataUrl) {
      try {
        const match = imageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (match) {
          const parts = [
            {
              inlineData: {
                mimeType: match[1] || 'image/jpeg',
                data: match[2],
              },
            },
            {
              text: `از روی تصویر قبض خدماتی یا بارکد زیر، اطلاعات قبض را با دقت استخراج و در قالب JSON استاندارد برگردانید:
- barcode26: رشته ۲۶ رقمی بارکد قبض (در صورت خواندن)
- billingId: شناسه قبض (فقط ارقام انگلیسی)
- paymentId: شناسه پرداخت (فقط ارقام انگلیسی)
- billAmount: مبلغ قابل پرداخت به «تومان» (اگر به ریال نوشته شده، بر ۱۰ تقسیم کنید)
- dueDate: مهلت پرداخت به فرمت تاریخ شمسی YYYY/MM/DD (مثلاً ۱۴۰۵/۰۹/۱۵)
- serviceType: یکی از موارد electricity, water, gas, internet, building_charge, waste_cleaning
- title: عنوان کوتاه قبض به فارسی (مثلاً قبض برق واحد)
- provider: نام سازمان یا شرکت ارائه‌دهنده
- period: دوره صورت‌حساب (مثلاً آبان و آذر ۱۴۰۵)
${rawBarcode?.trim() ? `\nبارکد یا متن تکمیلی:\n${rawBarcode.trim()}` : ''}`,
            },
          ];

          let billTimer: ReturnType<typeof setTimeout> | undefined;
          const timeoutPromise = new Promise<never>((_, reject) => {
            billTimer = setTimeout(() => reject(new Error('Bill scan timeout')), 30000);
          });
          const aiPromise = ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: { parts },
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

          let response: any;
          try {
            response = await Promise.race([aiPromise, timeoutPromise]);
          } finally {
            if (billTimer) clearTimeout(billTimer);
          }
          const parsed = JSON.parse((response.text ?? '{}').trim());

          // Cross-check with deterministic Iranian 26-digit decoder when digits are present
          const combinedRaw =
            parsed.barcode26 ||
            rawBarcode ||
            (parsed.billingId && parsed.paymentId
              ? `${String(parsed.billingId).padStart(13, '0')}${String(parsed.paymentId).padStart(13, '0')}`
              : '');
          const barDecoded = combinedRaw ? decodeIranianBillBarcode(combinedRaw) : null;

          return res.json({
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
          });
        }
      } catch (aiErr) {
        console.warn('Gemini bill scan fallback activated:', aiErr);
      }
    }

    if (rawBarcode?.trim()) {
      const decoded = decodeIranianBillBarcode(rawBarcode);
      return res.json({
        success: true,
        source: 'barcode_decoder',
        decoded: { ...decoded, dueDate: '', period: '' },
      });
    }

    return res.json({
      success: false,
      source: 'manual_assist',
      error: 'بارکد تصویر در حالت آفلاین خوانده نشد؛ لطفاً کد ۲۶ رقمی بارکد را در کادر وارد کنید یا مشخصات را دستی تکمیل نمایید.',
    });
  } catch (err: any) {
    console.error('Bill barcode scan error:', err);
    return res.status(500).json({
      error: 'خطا در تحلیل بارکد یا تصویر قبض.',
      details: err?.message || String(err),
    });
  }
});

// Extract structured voice/text commands for creating tasks, shopping items, reminders, expenses, or maintenance tickets
const parsePersianAssistantAction = (
  userPrompt: string,
  members: Array<{ id?: string; name?: string }> = []
): {
  type:
    | 'create_task'
    | 'create_shopping'
    | 'create_reminder'
    | 'create_expense'
    | 'create_maintenance';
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
    description?: string;
  };
  expense?: {
    title: string;
    amount: number;
    category: string;
    notes?: string;
  };
  maintenance?: {
    title: string;
    priority: 'low' | 'normal' | 'high' | 'urgent';
    description?: string;
  };
} | null => {
  const text = userPrompt.trim();
  if (!text) return null;

  // Normalize Persian digits to English
  const normalized = text
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

  // 1. Shopping command intent
  const isShoppingCmd =
    /(به لیست خرید|لیست خرید|سبد خرید|خرید اضافه|باید بخر|لازم دار|بخرم|بخریم|خریدنی)/i.test(
      normalized
    ) && !/وظیفه|یادآور|هزینه|تراکنش/.test(normalized);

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
          shoppingItems,
        };
      }
    }
  }

  // 2. Expense recording command intent (e.g. "ثبت هزینه ۵۰۰ هزار تومان تعمیر شیرآلات" or "۲۰۰۰۰۰ تومان خرج سوپرمارکت کردم")
  const isExpenseCmd =
    /(ثبت هزینه|ثبت تراکنش|ثبت مخارج|هزینه جدید|خرج کردم|پرداخت کردم)/.test(normalized) &&
    !/پیش‌بینی|بودجه|تحلیل/.test(normalized);
  if (isExpenseCmd) {
    const amountMatch = normalized.match(/(\d[\d,\.]*)\s*(میلیون|تومان|تومن|هزار)?/);
    if (amountMatch) {
      const rawNum = Number(amountMatch[1].replace(/,/g, '')) || 0;
      const unitWord = amountMatch[2] || '';
      const amount =
        unitWord === 'میلیون'
          ? Math.round(rawNum * 1000000)
          : unitWord === 'هزار'
            ? Math.round(rawNum * 1000)
            : Math.round(rawNum);
      if (amount > 0) {
        const cleanedTitle = normalized
          .replace(/(ثبت هزینه|ثبت تراکنش|ثبت مخارج|هزینه جدید|خرج کردم|پرداخت کردم)/g, '')
          .replace(/(\d[\d,\.]*)\s*(میلیون|تومان|تومن|هزار)?/g, '')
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
        return {
          type: 'create_expense',
          expense: {
            title: cleanedTitle,
            amount,
            category,
            notes: 'ثبت مستقیم از گفتگوی دستیار هوشمند',
          },
        };
      }
    }
  }

  // 3. Reminder creation command intent
  const isReminderCmd =
    /(ثبت یادآور|تنظیم یادآور|یادآور جدید|یادآوری کن|هشدار ثبت کن|سررسید ثبت کن)/.test(normalized);
  if (isReminderCmd) {
    const remTitle = normalized
      .replace(
        /^(لطفاً|لطفا|میشه)?\s*(یک|یه)?\s*(ثبت یادآور|تنظیم یادآور|یادآور جدید|یادآور|یادآوری کن|هشدار ثبت کن|سررسید ثبت کن)\s*(برای|بابت)?\s*[:：-]?\s*/i,
        ''
      )
      .replace(/(رو|را)?\s*(ثبت کن|اضافه کن|بزار|تنظیم کن)$/i, '')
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
        reminder: {
          title: remTitle,
          type: remType,
          urgency: /فوری|مهم|امروز/.test(normalized) ? 'urgent' : 'normal',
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
        task: {
          title: taskTitle,
          priority,
          assignedToName: matchedMemberName,
          category,
        },
      };
    }
  }

  return null;
};

// Smart Home Assistant AI endpoint
app.post('/api/ai/assistant', async (req, res) => {
  try {
    const { prompt, homeContext, history, imageDataUrl, audioDataUrl } = req.body as {
      prompt?: string;
      homeContext?: Record<string, any>;
      history?: Array<{ sender: 'user' | 'assistant'; text: string }>;
      imageDataUrl?: string;
      audioDataUrl?: string;
    };

    if (!prompt && !imageDataUrl && !audioDataUrl) {
      return res.status(400).json({ error: 'متن پیام، تصویر یا صدا ارسال نشده است.' });
    }

    const userPrompt = String(
      prompt ||
        (audioDataUrl
          ? 'لطفاً به این پیام صوتی فارسی کاربر گوش دهید، پاسخ دقیق بدهید و در صورت درخواست ثبت، اکشن متناسب بسازید.'
          : 'لطفاً این تصویر را بررسی و راهنمایی کنید.')
    ).trim();
    const ctx = homeContext || {};
    const contextMembers = Array.isArray(ctx.members) ? ctx.members : [];
    const parsedAction = prompt
      ? parsePersianAssistantAction(userPrompt, contextMembers)
      : null;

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
      if (/یادآور|سررسید|تقویم|هشدار/.test(combined)) {
        actions.push({ module: 'reminders', label: 'تقویم یادآورها و هشدارها' });
      }
      if (/وظیفه|کار|مسئول/.test(combined)) {
        actions.push({ module: 'tasks', label: 'مدیریت وظایف خانه' });
      }
      return actions.slice(0, 3);
    };

    if (ai) {
      try {
        const recentHistoryText = Array.isArray(history) && history.length > 0
          ? history
              .slice(-8)
              .map((h) => `${h.sender === 'user' ? 'کاربر' : 'دستیار'}: ${h.text}`)
              .join('\n')
          : '';

        const systemInstruction = `شما «دستیار هوشمند خانه‌یار (HomeYar Smart Home & Family Advisor)» هستید؛ دستیار متخصص، دقیق، کاربردی و صمیمی مدیریت خانه و خانواده ایرانی.

وظایف اصلی شما:
۱. تحلیل داده‌های زنده اقامتگاه کاربر که در JSON زیر ارسال شده (شامل لوازم، تعمیرات، قبوض، اقساط و تعهدات ماهانه، خودروها و کیلومتر تعویض روغن/بیمه‌ها، اسناد و مدارک، یادآورها، پیش‌بینی هزینه ماه آینده، وظایف و انبارک) و ارائه پاسخ‌های دقیق، عددی و شخصی‌سازی‌شده.
۲. عیب‌یابی فنی گام‌به‌گام لوازم خانگی و نکات سرویس خودرو همراه با هشدارهای ایمنی.
۳. تحلیل بودجه، اقساط، تعهدات ثابت و پیش‌بینی مخارج ماه آینده با راهکارهای عملی صرفه‌جویی.
۴. اگر کاربر تصویر یا پیام صوتی ارسال کرد، جزئیات صدا/تصویر را با دقت بخوانید یا بشنوید و راه‌حل دقیق بدهید. اگر پیام صوتی ارسال شده است، خلاصه/متن دقیق صحبت کاربر را درون تگ <!--TRANSCRIPT:متن گفتار کاربر--> در انتهای پاسخ بنویسید.
۵. اگر کاربر درخواست ثبت وظیفه، اقلام خرید، یادآور، هزینه مالی یا گزارش تعمیر داد، در انتهای پاسخ یکی از تگ‌های دقیق زیر را اضافه کنید (فقط هنگام درخواست ثبت):
<!--ACTION:{"type":"create_task","task":{"title":"عنوان کار","priority":"normal","assignedToName":"نام عضو یا خالی"}}-->
<!--ACTION:{"type":"create_shopping","shoppingItems":[{"title":"نام کالا","quantity":1,"unit":"عدد","category":"supermarket"}]}-->
<!--ACTION:{"type":"create_reminder","reminder":{"title":"عنوان یادآور","type":"bill","urgency":"urgent","description":"توضیح"}}-->
<!--ACTION:{"type":"create_expense","expense":{"title":"عنوان هزینه","amount":250000,"category":"other"}}-->
<!--ACTION:{"type":"create_maintenance","maintenance":{"title":"عنوان خرابی","priority":"high","description":"توضیح"}}-->

قوانین نگارش:
- کاملاً به زبان فارسی روان، ساختاریافته با تیترهای **پررنگ**، بولت‌گذاری (•) و شماره‌گذاری واضح بنویسید.
- مختصر، کاربردی و مستقیم بنویسید و از کلی‌گویی پرهیز کنید.

اطلاعات زنده خانه کاربر:
${JSON.stringify(ctx)}
${recentHistoryText ? `\nخلاصه گفتگوی اخیر:\n${recentHistoryText}` : ''}`;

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

        let assistantTimer: ReturnType<typeof setTimeout> | undefined;
        const timeoutPromise = new Promise<never>((_, reject) => {
          assistantTimer = setTimeout(() => reject(new Error('AI request timeout')), 45000);
        });

        const aiPromise = ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction,
          },
        });

        let response: any;
        try {
          response = await Promise.race([aiPromise, timeoutPromise]);
        } finally {
          if (assistantTimer) clearTimeout(assistantTimer);
        }
        const rawReplyText: string = response?.text || '';
        if (rawReplyText) {
          let aiAction: any = null;
          let transcriptText = '';
          let cleanReply = rawReplyText;

          const transcriptMatch = rawReplyText.match(/<!--TRANSCRIPT:([\s\S]*?)-->/);
          if (transcriptMatch && transcriptMatch[1]) {
            transcriptText = transcriptMatch[1].trim();
            cleanReply = cleanReply.replace(/<!--TRANSCRIPT:[\s\S]*?-->/g, '').trim();
          }

          const actionMatch = cleanReply.match(/<!--ACTION:([\s\S]*?)-->/);
          if (actionMatch && actionMatch[1]) {
            try {
              aiAction = JSON.parse(actionMatch[1].trim());
            } catch {
              // Ignore malformed tag
            }
            cleanReply = cleanReply.replace(/<!--ACTION:[\s\S]*?-->/g, '').trim();
          }

          const transcriptAction =
            !aiAction && !parsedAction && transcriptText
              ? parsePersianAssistantAction(transcriptText, contextMembers)
              : null;
          const finalAction = aiAction || parsedAction || transcriptAction || undefined;

          return res.json({
            reply: cleanReply,
            transcript: transcriptText || undefined,
            source: 'gemini',
            assistantAction: finalAction,
            suggestedActions: buildSuggestedActions(`${transcriptText} ${cleanReply}`),
          });
        }
      } catch (aiErr) {
        console.warn('Gemini request encountered an issue, serving data-driven local advisor:', aiErr);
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

    if (parsedAction?.type === 'create_shopping' && parsedAction.shoppingItems?.length) {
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
    } else if (parsedAction?.type === 'create_reminder' && parsedAction.reminder) {
      fallbackReply = `🔔 **یادآور جدید تنظیم شد:**
• **عنوان:** ${parsedAction.reminder.title}
• **اولویت:** ${parsedAction.reminder.urgency === 'urgent' ? 'فوری' : 'عادی'}

این یادآور در تقویم **یادآورها و هشدارها** ثبت شد تا در موعد مقرر به شما یادآوری شود.`;
    } else if (parsedAction?.type === 'create_expense' && parsedAction.expense) {
      fallbackReply = `💸 **هزینه مالی ثبت شد:**
• **بابت:** ${parsedAction.expense.title}
• **مبلغ:** ${formatToman(parsedAction.expense.amount)}

تراکنش در بخش **امور مالی و بودجه** ذخیره و در محاسبه مخارج ماه اعمال گردید.`;
    } else if (parsedAction?.type === 'create_maintenance' && parsedAction.maintenance) {
      fallbackReply = `🔧 **گزارش خرابی ثبت شد:**
• **موضوع:** ${parsedAction.maintenance.title}
• **اولویت:** ${parsedAction.maintenance.priority === 'urgent' ? 'فوری' : 'بالا'}

در بخش **تعمیرات و نگهداری** می‌توانید برای آن نوبت تکنسین یا هزینه ثبت کنید.`;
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
    } else if (
      lower.includes('وضعیت کلی') ||
      lower.includes('تحلیل کامل') ||
      lower.includes('گزارش') ||
      lower.includes('خلاصه') ||
      lower.includes('عقب‌افتاده')
    ) {
      const unpaidTotal = unpaidBills.reduce((s, b) => s + (Number(b.amount) || 0), 0);
      const monthlyInstallments = activeInstallments.reduce((s, i) => s + (Number(i.installmentAmount) || 0), 0);
      fallbackReply = `📊 **گزارش هوشمند وضعیت کنونی «${ctx.homeName || 'خانه شما'}»:**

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
• **تعمیرات و سرویس:** ${
        activeRepairs.length > 0
          ? `${toFa(activeRepairs.length)} مورد تعمیر باز (${activeRepairs.map((r) => r.title || r).slice(0, 3).join('، ')})`
          : 'مورد تعمیری باز وجود ندارد ✓'
      }
• **خودروها و یادآورها:** ${toFa(vehiclesList.length)} خودرو ثبت‌شده · ${toFa(upcomingReminders.length)} یادآور فعال · ${toFa(expiringAssets.length)} هشدار گارانتی.
• **انبارک، خرید و وظایف:** ${toFa(lowStockItems.length)} کمبود انبارک · ${toFa(pendingShopping.length)} قلم خرید · ${toFa(openTasks.length)} وظیفه باز.`;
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

    return res.json({
      reply: fallbackReply,
      source: 'smart_local_advisor',
      assistantAction: parsedAction || undefined,
      suggestedActions: buildSuggestedActions(fallbackReply),
    });
  } catch (err: any) {
    console.error('Assistant API error:', err);
    return res.status(500).json({
      error: 'خطا در ارتباط با سرور دستیار هوشمند.',
      details: err?.message || String(err),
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
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`HomeYar Server running on port ${PORT}`);
  });
}

startServer();
