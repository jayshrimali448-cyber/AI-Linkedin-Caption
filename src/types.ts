export type CaptionCategory =
  | 'Internship'
  | 'Project'
  | 'Education'
  | 'Achievement'
  | 'Certificate'
  | 'Workshop'
  | 'Career Update';

export type CaptionTone = 'Professional' | 'Creative' | 'Formal' | 'Friendly';

export type CaptionLanguage = 'English' | 'Marathi' | 'Hindi';

export type CaptionLength = 'Short' | 'Medium' | 'Long';

export const CAPTION_CATEGORIES: CaptionCategory[] = [
  'Internship',
  'Project',
  'Education',
  'Achievement',
  'Certificate',
  'Workshop',
  'Career Update',
];

export const CAPTION_TONES: CaptionTone[] = [
  'Professional',
  'Creative',
  'Formal',
  'Friendly',
];

export const CAPTION_LANGUAGES: CaptionLanguage[] = [
  'English',
  'Marathi',
  'Hindi',
];

export const CAPTION_LENGTHS: { value: CaptionLength; label: string; hint: string }[] = [
  { value: 'Short', label: 'Short', hint: '60–100 words' },
  { value: 'Medium', label: 'Medium', hint: '120–190 words' },
  { value: 'Long', label: 'Long', hint: '220–320 words' },
];

export type AccessTier = 'trial' | 'subscribed' | 'expired';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  authProvider: 'email';
  createdAt: string;
  trialEndsAt: string;
  subscriptionStatus: 'none' | 'active' | 'expired';
  subscriptionStartAt: string | null;
  subscriptionExpiresAt: string | null;
  trialDaysRemaining: number;
  subscriptionDaysRemaining: number;
  accessTier: AccessTier;
  canGenerate: boolean;
  captionCount: number;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
  paymentMode: 'test' | 'live';
  planPriceINR: number;
}

export interface CaptionRecord {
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

export interface PaymentRecord {
  id: string;
  orderId: string;
  paymentId: string | null;
  userId: string;
  userName?: string;
  userEmail?: string;
  amountPaise: number;
  amountINR: number;
  currency: string;
  planName: string;
  mode: 'test' | 'live';
  status: 'created' | 'verified' | 'failed';
  createdAt: string;
  verifiedAt: string | null;
}

export interface BillingStatus {
  planName: string;
  planPriceINR: number;
  planDurationDays: number;
  paymentMode: 'test' | 'live';
  razorpayConfigured: boolean;
  user: UserProfile;
  payments: PaymentRecord[];
}

export interface CreateOrderResponse {
  orderId: string;
  amountPaise: number;
  amountINR: number;
  currency: string;
  mode: 'test' | 'live';
  keyId: string | null;
  planName: string;
  testCheckoutSignature?: string;
  prefill: {
    name: string;
    email: string;
  };
}

export interface AdminStatus {
  configuredByEnv: boolean;
  claimed: boolean;
  hasAdminAccess: boolean;
}

export interface AdminOverview {
  metrics: {
    totalUsers: number;
    activeTrials: number;
    activeSubscribers: number;
    expiredUsers: number;
    totalCaptions: number;
    verifiedPayments: number;
    totalRevenueINR: number;
    paymentMode: 'test' | 'live';
  };
  users: UserProfile[];
  payments: PaymentRecord[];
}

export type PosterCategory =
  | 'Internship'
  | 'College Project'
  | 'Certificate'
  | 'Achievement'
  | 'Workshop'
  | 'Company Promotion'
  | 'Festival';

export const POSTER_CATEGORIES: PosterCategory[] = [
  'Internship',
  'College Project',
  'Certificate',
  'Achievement',
  'Workshop',
  'Company Promotion',
  'Festival',
];

export interface PosterCopySuggestion {
  badge: string;
  heading: string;
  subtitle: string;
  footer: string;
  accentColor: string;
  backgroundColor: string;
}

