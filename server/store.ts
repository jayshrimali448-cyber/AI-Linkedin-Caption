import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AccessTier,
  CaptionCategory,
  CaptionLanguage,
  CaptionLength,
  CaptionRecord,
  CaptionTone,
  PaymentRecord,
  UserProfile,
} from '../src/types.ts';

export const TRIAL_DURATION_DAYS = 30;
export const PLAN_DURATION_DAYS = 30;
export const PLAN_PRICE_INR = 99;
export const PLAN_AMOUNT_PAISE = 9900;
export const PLAN_NAME = 'Studio Pro — 1 Month';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: 'user' | 'admin';
  authProvider: 'email';
  createdAt: string;
  trialEndsAt: string;
  subscriptionStartAt: string | null;
  subscriptionExpiresAt: string | null;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  adminVerified: boolean;
  createdAt: string;
  expiresAt: string;
}

export interface StoredOrder {
  id: string;
  orderId: string;
  paymentId: string | null;
  userId: string;
  amountPaise: number;
  currency: string;
  planName: string;
  mode: 'test' | 'live';
  status: 'created' | 'verified' | 'failed';
  createdAt: string;
  verifiedAt: string | null;
}

export interface StoredCaption {
  id: string;
  userId: string;
  topic: string;
  details: string;
  category: CaptionCategory;
  tone: CaptionTone;
  language: CaptionLanguage;
  length: CaptionLength;
  caption: string;
  hashtags: string[];
  hookAlternatives: string[];
  imageName: string | null;
  imageType: string | null;
  saved: boolean;
  createdAt: string;
}

interface StoreData {
  users: StoredUser[];
  sessions: StoredSession[];
  captions: StoredCaption[];
  orders: StoredOrder[];
  adminCredential: {
    passwordHash: string;
    claimedAt: string;
  } | null;
}

let dataDir = path.resolve(process.cwd(), '.data');
let storePath = path.join(dataDir, 'studio-store.json');

function emptyStore(): StoreData {
  return {
    users: [],
    sessions: [],
    captions: [],
    orders: [],
    adminCredential: null,
  };
}

let cachedStore: StoreData | null = null;

function ensureDir(): void {
  try {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
  } catch {
    dataDir = path.join(os.tmpdir(), 'aspireya-caption-studio');
    storePath = path.join(dataDir, 'studio-store.json');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
  }
}

export function loadStore(): StoreData {
  if (cachedStore) {
    return cachedStore;
  }
  ensureDir();
  if (!fs.existsSync(storePath)) {
    cachedStore = emptyStore();
    saveStore(cachedStore);
    return cachedStore;
  }
  try {
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    cachedStore = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      captions: Array.isArray(parsed.captions) ? parsed.captions : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      adminCredential: parsed.adminCredential ?? null,
    };
  } catch {
    cachedStore = emptyStore();
  }
  return cachedStore;
}

export function saveStore(data: StoreData): void {
  ensureDir();
  const tempPath = `${storePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, storePath);
  cachedStore = data;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: string, adminVerified = false): string {
  const store = loadStore();
  const now = Date.now();
  store.sessions = store.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  const rawToken = crypto.randomBytes(32).toString('hex');
  store.sessions.push({
    tokenHash: hashToken(rawToken),
    userId,
    adminVerified,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
  });
  saveStore(store);
  return rawToken;
}

export function getSessionByToken(rawToken: string): StoredSession | null {
  const store = loadStore();
  const now = Date.now();
  const tokenHash = hashToken(rawToken);
  const found = store.sessions.find(
    (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > now,
  );
  return found ?? null;
}

export function revokeSession(rawToken: string): void {
  const store = loadStore();
  const tokenHash = hashToken(rawToken);
  store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
  saveStore(store);
}

export function toUserProfile(user: StoredUser, captionCount: number): UserProfile {
  const now = Date.now();
  const trialEndMs = new Date(user.trialEndsAt).getTime();
  const subEndMs = user.subscriptionExpiresAt ? new Date(user.subscriptionExpiresAt).getTime() : 0;

  const subscriptionActive = Boolean(user.subscriptionExpiresAt && subEndMs > now);
  const trialActive = trialEndMs > now;

  const trialDaysRemaining = trialActive ? Math.max(0, Math.ceil((trialEndMs - now) / DAY_MS)) : 0;
  const subscriptionDaysRemaining = subscriptionActive
    ? Math.max(0, Math.ceil((subEndMs - now) / DAY_MS))
    : 0;

  let accessTier: AccessTier = 'expired';
  if (subscriptionActive) {
    accessTier = 'subscribed';
  } else if (trialActive) {
    accessTier = 'trial';
  }

  let subscriptionStatus: 'none' | 'active' | 'expired' = 'none';
  if (subscriptionActive) {
    subscriptionStatus = 'active';
  } else if (user.subscriptionExpiresAt) {
    subscriptionStatus = 'expired';
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    authProvider: user.authProvider,
    createdAt: user.createdAt,
    trialEndsAt: user.trialEndsAt,
    subscriptionStatus,
    subscriptionStartAt: user.subscriptionStartAt,
    subscriptionExpiresAt: user.subscriptionExpiresAt,
    trialDaysRemaining,
    subscriptionDaysRemaining,
    accessTier,
    canGenerate: subscriptionActive || trialActive,
    captionCount,
  };
}

export function toCaptionRecord(c: StoredCaption): CaptionRecord {
  return { ...c };
}

export function toPaymentRecord(order: StoredOrder, user?: StoredUser): PaymentRecord {
  return {
    id: order.id,
    orderId: order.orderId,
    paymentId: order.paymentId,
    userId: order.userId,
    userName: user?.name,
    userEmail: user?.email,
    amountPaise: order.amountPaise,
    amountINR: Math.round(order.amountPaise / 100),
    currency: order.currency,
    planName: order.planName,
    mode: order.mode,
    status: order.status,
    createdAt: order.createdAt,
    verifiedAt: order.verifiedAt,
  };
}

export function extendSubscription(user: StoredUser, days = PLAN_DURATION_DAYS): void {
  const now = Date.now();
  const currentExpiry = user.subscriptionExpiresAt ? new Date(user.subscriptionExpiresAt).getTime() : 0;
  const isRenewingActive = currentExpiry > now;
  const baseTime = isRenewingActive ? currentExpiry : now;

  if (!isRenewingActive || !user.subscriptionStartAt) {
    user.subscriptionStartAt = new Date(now).toISOString();
  }
  user.subscriptionExpiresAt = new Date(baseTime + days * DAY_MS).toISOString();
}
