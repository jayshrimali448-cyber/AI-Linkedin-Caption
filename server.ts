import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  PLAN_AMOUNT_PAISE,
  PLAN_DURATION_DAYS,
  PLAN_NAME,
  PLAN_PRICE_INR,
  TRIAL_DURATION_DAYS,
  createSession,
  extendSubscription,
  getSessionByToken,
  hashPassword,
  loadStore,
  revokeSession,
  safeEqualString,
  saveStore,
  toCaptionRecord,
  toPaymentRecord,
  toUserProfile,
  verifyPassword,
  type StoredSession,
  type StoredUser,
} from './server/store.ts';
import { generateLinkedInCaption, suggestPosterCopy } from './server/gemini.ts';
import {
  CAPTION_CATEGORIES,
  CAPTION_LANGUAGES,
  CAPTION_LENGTHS,
  CAPTION_TONES,
  POSTER_CATEGORIES,
  type CaptionCategory,
  type CaptionLanguage,
  type CaptionLength,
  type CaptionTone,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const parsedPort = Number.parseInt(process.env.PORT ?? '', 10);
const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
const DAY_MS = 24 * 60 * 60 * 1000;
const TEST_CHECKOUT_SECRET = crypto.randomBytes(32).toString('hex');
const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_CATEGORIES = new Set<string>(CAPTION_CATEGORIES);
const VALID_POSTER_CATEGORIES = new Set<string>(POSTER_CATEGORIES);
const VALID_TONES = new Set<string>(CAPTION_TONES);
const VALID_LANGUAGES = new Set<string>(CAPTION_LANGUAGES);
const VALID_LENGTHS = new Set<string>(CAPTION_LENGTHS.map((l) => l.value));

interface AuthedRequest extends Request {
  authUser?: StoredUser;
  authSession?: StoredSession;
  authToken?: string;
}

function getRazorpayConfig(): { keyId: string; keySecret: string; isLive: boolean } {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const isLive = Boolean(keyId && keySecret);
  return { keyId, keySecret, isLive };
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function countUserCaptions(userId: string): number {
  const store = loadStore();
  let count = 0;
  for (const c of store.captions) {
    if (c.userId === userId) count += 1;
  }
  return count;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const session = getSessionByToken(token);
  if (!session) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  const store = loadStore();
  const user = store.users.find((u) => u.id === session.userId);
  if (!user) {
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }
  req.authUser = user;
  req.authSession = session;
  req.authToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || !req.authSession) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!req.authSession.adminVerified && req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Admin verification required to access this resource.' });
    return;
  }
  next();
}

function signHmacSha256(secret: string, payload: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // Health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    const rzp = getRazorpayConfig();
    res.json({
      ok: true,
      service: 'AI LinkedIn Caption Studio',
      paymentMode: rzp.isLive ? 'live' : 'test',
    });
  });

  // Google Sign-In status (transparently reports configuration requirement since Firebase setup was declined)
  app.get('/api/auth/google-status', (_req: Request, res: Response) => {
    res.json({
      configured: false,
      message:
        'Google Sign-In requires Firebase Authentication or Google OAuth credentials. Continue with Email and Password below, or connect Firebase to enable Google Sign-In.',
    });
  });

  // Register
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Please enter your full name (2 to 80 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const store = loadStore();
    if (store.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const now = Date.now();
    const newUser: StoredUser = {
      id: `usr_${crypto.randomBytes(10).toString('hex')}`,
      name,
      email,
      passwordHash: hashPassword(password),
      role: 'user',
      authProvider: 'email',
      createdAt: new Date(now).toISOString(),
      trialEndsAt: new Date(now + TRIAL_DURATION_DAYS * DAY_MS).toISOString(),
      subscriptionStartAt: null,
      subscriptionExpiresAt: null,
    };

    store.users.push(newUser);
    saveStore(store);

    const token = createSession(newUser.id, false);
    const rzp = getRazorpayConfig();
    res.status(201).json({
      token,
      user: toUserProfile(newUser, 0),
      paymentMode: rzp.isLive ? 'live' : 'test',
      planPriceINR: PLAN_PRICE_INR,
    });
  });

  // Login
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Please enter both your email address and password.' });
      return;
    }

    const store = loadStore();
    const user = store.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSession(user.id, user.role === 'admin');
    const rzp = getRazorpayConfig();
    res.json({
      token,
      user: toUserProfile(user, countUserCaptions(user.id)),
      paymentMode: rzp.isLive ? 'live' : 'test',
      planPriceINR: PLAN_PRICE_INR,
    });
  });

  // Logout
  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.authToken) {
      revokeSession(req.authToken);
    }
    res.json({ ok: true });
  });

  // Current user session
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const rzp = getRazorpayConfig();
    res.json({
      user: toUserProfile(user, countUserCaptions(user.id)),
      paymentMode: rzp.isLive ? 'live' : 'test',
      planPriceINR: PLAN_PRICE_INR,
    });
  });

  // Generate LinkedIn caption via Gemini AI (enforces trial & subscription limits server-side)
  app.post('/api/captions/generate', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const profile = toUserProfile(user, countUserCaptions(user.id));

    if (!profile.canGenerate) {
      res.status(402).json({
        error:
          'Your 30-day free trial has ended. Subscribe to Studio Pro (₹99 for 1 month) to continue generating LinkedIn captions.',
        code: 'SUBSCRIPTION_REQUIRED',
      });
      return;
    }

    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const details = typeof req.body?.details === 'string' ? req.body.details.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category : '';
    const tone = typeof req.body?.tone === 'string' ? req.body.tone : '';
    const language = typeof req.body?.language === 'string' ? req.body.language : '';
    const length = typeof req.body?.length === 'string' ? req.body.length : '';
    const imageBase64Raw = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const imageMimeType = typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType.trim() : '';
    const imageName = typeof req.body?.imageName === 'string' ? req.body.imageName.trim().slice(0, 120) : null;

    if (topic.length < 3 || topic.length > 200) {
      res.status(400).json({ error: 'Please enter a topic between 3 and 200 characters.' });
      return;
    }
    if (details.length < 10 || details.length > 3000) {
      res.status(400).json({ error: 'Please provide activity details (10 to 3000 characters).' });
      return;
    }
    if (!VALID_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Please select a valid post category.' });
      return;
    }
    if (!VALID_TONES.has(tone)) {
      res.status(400).json({ error: 'Please select a valid tone.' });
      return;
    }
    if (!VALID_LANGUAGES.has(language)) {
      res.status(400).json({ error: 'Please select English, Marathi, or Hindi.' });
      return;
    }
    if (!VALID_LENGTHS.has(length)) {
      res.status(400).json({ error: 'Please select Short, Medium, or Long length.' });
      return;
    }

    let validatedBase64: string | undefined;
    let validatedMime: string | undefined;
    if (imageBase64Raw) {
      if (!ALLOWED_IMAGE_MIME.has(imageMimeType)) {
        res.status(400).json({ error: 'Unsupported image format. Please upload PNG, JPG, or WebP.' });
        return;
      }
      const cleanedBase64 = imageBase64Raw.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const estimatedBytes = Math.floor((cleanedBase64.length * 3) / 4);
      if (estimatedBytes > 5 * 1024 * 1024) {
        res.status(400).json({ error: 'Image must be 5 MB or smaller.' });
        return;
      }
      validatedBase64 = cleanedBase64;
      validatedMime = imageMimeType;
    }

    try {
      const result = await generateLinkedInCaption({
        topic,
        details,
        category: category as CaptionCategory,
        tone: tone as CaptionTone,
        language: language as CaptionLanguage,
        length: length as CaptionLength,
        imageBase64: validatedBase64,
        imageMimeType: validatedMime,
      });

      const store = loadStore();
      const record = {
        id: `cap_${crypto.randomBytes(10).toString('hex')}`,
        userId: user.id,
        topic,
        details,
        category: category as CaptionCategory,
        tone: tone as CaptionTone,
        language: language as CaptionLanguage,
        length: length as CaptionLength,
        caption: result.caption,
        hashtags: result.hashtags,
        hookAlternatives: result.hookAlternatives,
        imageName: validatedBase64 ? imageName || 'Uploaded image' : null,
        imageType: validatedMime ?? null,
        saved: false,
        createdAt: new Date().toISOString(),
      };
      store.captions.unshift(record);
      saveStore(store);

      res.status(201).json({
        caption: toCaptionRecord(record),
        user: toUserProfile(user, countUserCaptions(user.id)),
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to generate caption right now. Please try again.';
      const status =
        message.includes('API_KEY') || message.includes('PERMISSION_DENIED') || message.includes('403')
          ? 503
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 502;
      res.status(status).json({ error: message });
    }
  });

  // AI poster copy & palette suggestion (uses gemini-helium, enforces trial/subscription limits)
  app.post('/api/posters/suggest', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const profile = toUserProfile(user, countUserCaptions(user.id));

    if (!profile.canGenerate) {
      res.status(402).json({
        error:
          'Your Free Trial Has Ended. Subscribe for ₹99 for 1 month to unlock AI poster suggestions.',
        code: 'SUBSCRIPTION_REQUIRED',
      });
      return;
    }

    const category = typeof req.body?.category === 'string' ? req.body.category : '';
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'English';
    const imageBase64Raw = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const imageMimeType = typeof req.body?.imageMimeType === 'string' ? req.body.imageMimeType.trim() : '';

    if (!VALID_POSTER_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Please select a valid poster category.' });
      return;
    }
    if (prompt.length < 4 || prompt.length > 600) {
      res.status(400).json({ error: 'Enter a short poster topic (4 to 600 characters).' });
      return;
    }
    if (!VALID_LANGUAGES.has(language)) {
      res.status(400).json({ error: 'Please select English, Marathi, or Hindi.' });
      return;
    }

    let validatedBase64: string | undefined;
    let validatedMime: string | undefined;
    if (imageBase64Raw) {
      if (!ALLOWED_IMAGE_MIME.has(imageMimeType)) {
        res.status(400).json({ error: 'Unsupported image format. Please upload PNG, JPG, or WebP.' });
        return;
      }
      const cleaned = imageBase64Raw.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const estimatedBytes = Math.floor((cleaned.length * 3) / 4);
      if (estimatedBytes > 5 * 1024 * 1024) {
        res.status(400).json({ error: 'Image must be 5 MB or smaller.' });
        return;
      }
      validatedBase64 = cleaned;
      validatedMime = imageMimeType;
    }

    try {
      const suggestion = await suggestPosterCopy({
        category,
        prompt,
        language: language as CaptionLanguage,
        imageBase64: validatedBase64,
        imageMimeType: validatedMime,
      });
      res.json({ suggestion });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to generate poster copy right now.';
      const status =
        message.includes('API_KEY') || message.includes('PERMISSION_DENIED') || message.includes('403')
          ? 503
          : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 502;
      res.status(status).json({ error: message });
    }
  });

  // Caption history (user-scoped)
  app.get('/api/captions', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const savedOnly = req.query.savedOnly === 'true';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const store = loadStore();
    const list = store.captions
      .filter((c) => c.userId === user.id)
      .filter((c) => (!savedOnly ? true : c.saved))
      .filter((c) => (!category || category === 'All' ? true : c.category === category))
      .filter((c) => {
        if (!q) return true;
        return (
          c.topic.toLowerCase().includes(q) ||
          c.caption.toLowerCase().includes(q) ||
          c.hashtags.some((h) => h.toLowerCase().includes(q))
        );
      })
      .map(toCaptionRecord);

    res.json({ captions: list });
  });

  // Save / Unsave caption (ownership check)
  app.patch('/api/captions/:id/save', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const captionId = req.params.id;
    const store = loadStore();
    const record = store.captions.find((c) => c.id === captionId && c.userId === user.id);
    if (!record) {
      res.status(404).json({ error: 'Caption not found.' });
      return;
    }
    const nextSaved = typeof req.body?.saved === 'boolean' ? req.body.saved : !record.saved;
    record.saved = nextSaved;
    saveStore(store);
    res.json({ caption: toCaptionRecord(record) });
  });

  // Delete caption (ownership check)
  app.delete('/api/captions/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const captionId = req.params.id;
    const store = loadStore();
    const idx = store.captions.findIndex((c) => c.id === captionId && c.userId === user.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Caption not found.' });
      return;
    }
    store.captions.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  // Billing status
  app.get('/api/billing/status', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const store = loadStore();
    const rzp = getRazorpayConfig();
    const payments = store.orders
      .filter((o) => o.userId === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((o) => toPaymentRecord(o, user));

    res.json({
      planName: PLAN_NAME,
      planPriceINR: PLAN_PRICE_INR,
      planDurationDays: PLAN_DURATION_DAYS,
      paymentMode: rzp.isLive ? 'live' : 'test',
      razorpayConfigured: rzp.isLive,
      user: toUserProfile(user, countUserCaptions(user.id)),
      payments,
    });
  });

  // Create Razorpay order (live API if credentials provided, signed server-side Test Mode otherwise)
  app.post('/api/payments/create-order', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const profile = toUserProfile(user, countUserCaptions(user.id));
    if (profile.accessTier === 'trial') {
      res.status(400).json({
        error: `Your free trial is active (${profile.trialDaysRemaining} days remaining). Subscription is only required after your trial ends.`,
      });
      return;
    }
    if (profile.accessTier === 'subscribed') {
      res.status(400).json({
        error: `Your subscription is already active until ${profile.subscriptionExpiresAt ? new Date(profile.subscriptionExpiresAt).toLocaleDateString('en-IN') : 'expiry'}.`,
      });
      return;
    }
    const rzp = getRazorpayConfig();
    const receipt = `rcpt_${crypto.randomBytes(6).toString('hex')}`;

    try {
      let orderId: string;
      let mode: 'test' | 'live' = 'test';
      let testCheckoutSignature: string | undefined;

      if (rzp.isLive) {
        const authHeader = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`).toString('base64');
        const response = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authHeader}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: PLAN_AMOUNT_PAISE,
            currency: 'INR',
            receipt,
            notes: {
              userId: user.id,
              plan: PLAN_NAME,
              brand: 'Aspireya Consulting',
            },
          }),
        });
        if (!response.ok) {
          const errText = await response.text();
          throw new Error(`Razorpay order creation failed (${response.status}): ${errText}`);
        }
        const orderData = (await response.json()) as { id?: string };
        if (!orderData.id) {
          throw new Error('Razorpay did not return an order ID.');
        }
        orderId = orderData.id;
        mode = 'live';
      } else {
        orderId = `order_test_${crypto.randomBytes(8).toString('hex')}`;
        mode = 'test';
        testCheckoutSignature = signHmacSha256(
          TEST_CHECKOUT_SECRET,
          `${orderId}|${user.id}|${PLAN_AMOUNT_PAISE}`,
        );
      }

      const store = loadStore();
      store.orders.unshift({
        id: `payrec_${crypto.randomBytes(8).toString('hex')}`,
        orderId,
        paymentId: null,
        userId: user.id,
        amountPaise: PLAN_AMOUNT_PAISE,
        currency: 'INR',
        planName: PLAN_NAME,
        mode,
        status: 'created',
        createdAt: new Date().toISOString(),
        verifiedAt: null,
      });
      saveStore(store);

      res.status(201).json({
        orderId,
        amountPaise: PLAN_AMOUNT_PAISE,
        amountINR: PLAN_PRICE_INR,
        currency: 'INR',
        mode,
        keyId: rzp.isLive ? rzp.keyId : null,
        planName: PLAN_NAME,
        testCheckoutSignature,
        prefill: {
          name: user.name,
          email: user.email,
        },
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to initiate payment order right now.';
      res.status(502).json({ error: message });
    }
  });

  // Verify payment strictly server-side before activating or renewing subscription
  app.post('/api/payments/verify', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const orderId = typeof req.body?.razorpay_order_id === 'string' ? req.body.razorpay_order_id.trim() : '';
    const paymentId = typeof req.body?.razorpay_payment_id === 'string' ? req.body.razorpay_payment_id.trim() : '';
    const signature = typeof req.body?.razorpay_signature === 'string' ? req.body.razorpay_signature.trim() : '';
    const testCheckoutSignature =
      typeof req.body?.test_checkout_signature === 'string' ? req.body.test_checkout_signature.trim() : '';

    if (!orderId || !paymentId) {
      res.status(400).json({ error: 'Missing order ID or payment ID for verification.' });
      return;
    }

    const store = loadStore();
    const order = store.orders.find((o) => o.orderId === orderId && o.userId === user.id);
    if (!order) {
      res.status(404).json({ error: 'Payment order not found for this account.' });
      return;
    }
    if (order.status === 'verified') {
      res.status(409).json({ error: 'This payment order has already been verified and applied.' });
      return;
    }
    if (order.status === 'failed') {
      res.status(400).json({ error: 'This payment order was marked failed. Please start a new payment.' });
      return;
    }
    if (order.amountPaise !== PLAN_AMOUNT_PAISE || order.currency !== 'INR') {
      res.status(400).json({ error: 'Order amount mismatch. Payment verification rejected.' });
      return;
    }

    if (order.mode === 'live') {
      const rzp = getRazorpayConfig();
      if (!rzp.isLive) {
        res.status(503).json({ error: 'Razorpay live credentials are not configured on the server.' });
        return;
      }
      if (!signature) {
        res.status(400).json({ error: 'Missing Razorpay signature.' });
        return;
      }
      const expected = signHmacSha256(rzp.keySecret, `${orderId}|${paymentId}`);
      if (!safeEqualString(expected, signature)) {
        order.status = 'failed';
        saveStore(store);
        res.status(400).json({ error: 'Payment signature verification failed. Subscription was not activated.' });
        return;
      }
    } else {
      // Test Mode: still require valid server-issued HMAC challenge proving the order originated from our backend
      const expectedChallenge = signHmacSha256(
        TEST_CHECKOUT_SECRET,
        `${orderId}|${user.id}|${order.amountPaise}`,
      );
      if (!testCheckoutSignature || !safeEqualString(expectedChallenge, testCheckoutSignature)) {
        order.status = 'failed';
        saveStore(store);
        res.status(400).json({ error: 'Invalid test payment challenge signature.' });
        return;
      }
      if (!/^pay_test_[a-zA-Z0-9_-]{8,40}$/.test(paymentId)) {
        res.status(400).json({ error: 'Invalid test payment reference.' });
        return;
      }
    }

    const storedUser = store.users.find((u) => u.id === user.id);
    if (!storedUser) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    order.paymentId = paymentId;
    order.status = 'verified';
    order.verifiedAt = new Date().toISOString();
    extendSubscription(storedUser, PLAN_DURATION_DAYS);
    saveStore(store);

    res.json({
      ok: true,
      payment: toPaymentRecord(order, storedUser),
      user: toUserProfile(storedUser, countUserCaptions(storedUser.id)),
      message: 'Payment verified. Studio Pro is now active for 1 month.',
    });
  });

  // Mark cancelled or failed test payment honestly
  app.post('/api/payments/mark-failed', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    const store = loadStore();
    const order = store.orders.find((o) => o.orderId === orderId && o.userId === user.id);
    if (order && order.status === 'created') {
      order.status = 'failed';
      saveStore(store);
    }
    res.json({ ok: true });
  });

  // Admin status
  app.get('/api/admin/status', requireAuth, (req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const configuredByEnv = Boolean(getEnvAdminPasscode());
    res.json({
      configuredByEnv,
      claimed: Boolean(store.adminCredential),
      hasAdminAccess: Boolean(req.authSession?.adminVerified || req.authUser?.role === 'admin'),
    });
  });

  // One-time first-run admin claim when ADMIN_PASSCODE env var is unset
  app.post('/api/admin/claim', requireAuth, (req: AuthedRequest, res: Response) => {
    const envPass = getEnvAdminPasscode();
    if (envPass) {
      res.status(403).json({
        error: 'An admin passcode is already configured via environment variables. Use it to unlock.',
      });
      return;
    }
    const store = loadStore();
    if (store.adminCredential) {
      res.status(409).json({ error: 'Admin access has already been claimed. Enter your passcode to unlock.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({ error: 'Choose an admin passcode between 8 and 128 characters.' });
      return;
    }

    store.adminCredential = {
      passwordHash: hashPassword(passcode),
      claimedAt: new Date().toISOString(),
    };

    const user = store.users.find((u) => u.id === req.authUser!.id);
    if (user) {
      user.role = 'admin';
    }
    const session = store.sessions.find((s) => s.tokenHash === req.authSession!.tokenHash);
    if (session) {
      session.adminVerified = true;
    }
    saveStore(store);

    res.json({
      ok: true,
      user: user ? toUserProfile(user, countUserCaptions(user.id)) : undefined,
    });
  });

  // Unlock admin dashboard with passcode (env var overrides claimed hash)
  app.post('/api/admin/unlock', requireAuth, (req: AuthedRequest, res: Response) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Please enter the admin passcode.' });
      return;
    }

    const envPass = getEnvAdminPasscode();
    const store = loadStore();
    let valid = false;
    if (envPass) {
      valid = safeEqualString(envPass, passcode);
    } else if (store.adminCredential) {
      valid = verifyPassword(passcode, store.adminCredential.passwordHash);
    } else {
      res.status(400).json({ error: 'Admin passcode has not been set yet. Complete initial setup first.' });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'Incorrect admin passcode.' });
      return;
    }

    const session = store.sessions.find((s) => s.tokenHash === req.authSession!.tokenHash);
    if (session) {
      session.adminVerified = true;
    }
    const user = store.users.find((u) => u.id === req.authUser!.id);
    if (user) {
      user.role = 'admin';
    }
    saveStore(store);

    res.json({
      ok: true,
      user: user ? toUserProfile(user, countUserCaptions(user.id)) : undefined,
    });
  });

  // Admin overview (users, payments, metrics)
  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req: AuthedRequest, res: Response) => {
    const store = loadStore();
    const rzp = getRazorpayConfig();
    const captionCounts = new Map<string, number>();
    for (const c of store.captions) {
      captionCounts.set(c.userId, (captionCounts.get(c.userId) ?? 0) + 1);
    }
    const userMap = new Map<string, StoredUser>();
    for (const u of store.users) {
      userMap.set(u.id, u);
    }

    const users = store.users
      .map((u) => toUserProfile(u, captionCounts.get(u.id) ?? 0))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const payments = store.orders
      .map((o) => toPaymentRecord(o, userMap.get(o.userId)))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const verifiedOrders = store.orders.filter((o) => o.status === 'verified');
    const totalRevenueINR = Math.round(
      verifiedOrders.reduce((sum, o) => sum + o.amountPaise, 0) / 100,
    );

    res.json({
      metrics: {
        totalUsers: users.length,
        activeTrials: users.filter((u) => u.accessTier === 'trial').length,
        activeSubscribers: users.filter((u) => u.accessTier === 'subscribed').length,
        expiredUsers: users.filter((u) => u.accessTier === 'expired').length,
        totalCaptions: store.captions.length,
        verifiedPayments: verifiedOrders.length,
        totalRevenueINR,
        paymentMode: rzp.isLive ? 'live' : 'test',
      },
      users,
      payments,
    });
  });

  // Admin user subscription management
  app.post(
    '/api/admin/users/:id/subscription',
    requireAuth,
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const targetId = req.params.id;
      const action = typeof req.body?.action === 'string' ? req.body.action : '';
      const store = loadStore();
      const targetUser = store.users.find((u) => u.id === targetId);
      if (!targetUser) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const now = Date.now();
      if (action === 'extend_30d') {
        extendSubscription(targetUser, PLAN_DURATION_DAYS);
      } else if (action === 'reset_trial') {
        targetUser.trialEndsAt = new Date(now + TRIAL_DURATION_DAYS * DAY_MS).toISOString();
      } else if (action === 'expire_access') {
        targetUser.trialEndsAt = new Date(now - 60_000).toISOString();
        targetUser.subscriptionExpiresAt = new Date(now - 60_000).toISOString();
      } else {
        res.status(400).json({ error: 'Invalid subscription action.' });
        return;
      }

      saveStore(store);
      res.json({
        ok: true,
        user: toUserProfile(targetUser, countUserCaptions(targetUser.id)),
      });
    },
  );

  // Unknown API routes return JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Mount Vite middleware in dev or serve static dist in production
  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production';

  const mountStaticDist = () => {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  };

  if (!isProd) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      if (fs.existsSync(path.join(distDir, 'index.html'))) {
        mountStaticDist();
      } else {
        throw err;
      }
    }
  } else if (fs.existsSync(path.join(distDir, 'index.html'))) {
    mountStaticDist();
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    const rzp = getRazorpayConfig();
    console.log(
      `AI LinkedIn Caption Studio listening on 0.0.0.0:${PORT} (env: ${
        isProd ? 'production' : 'development'
      }, payments: ${rzp.isLive ? 'live' : 'test'})`,
    );
  });

  server.on('error', (err) => {
    console.error('Server failed to bind:', err);
    process.exit(1);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
