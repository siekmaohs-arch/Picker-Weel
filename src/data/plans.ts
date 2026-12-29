import { ToolId } from '../types/wheel';

export type SubscriptionPlan = 'free' | 'pro';
export type PaymentStatus = 'none' | 'submitted' | 'verified' | 'rejected';

/**
 * Free plan allowlist strictly matching the SmartClass KH specification:
 * Fishing, Color Reading, Stopwatch, Card Flip, Menti Poll, Picker Wheel, and Divide Teams.
 */
export const FREE_TOOL_IDS: readonly ToolId[] = [
  'picker',
  'team',
  'fishing',
  'reading',
  'timer',
  'cards',
  'menti',
] as const;

export const FREE_TOOL_SET: ReadonlySet<ToolId> = new Set<ToolId>(FREE_TOOL_IDS);

export const PRO_FEATURE_LABELS: {
  id: ToolId | 'bonus';
  labelKm: string;
  labelEn: string;
}[] = [
  { id: 'kahoot', labelKm: 'Kahoot! ហ្គេមសំណួរផ្ទាល់', labelEn: 'Kahoot! Live Quiz' },
  { id: 'forms', labelKm: 'Google Form / Exit Ticket', labelEn: 'Google Form / Exit Ticket' },
  { id: 'wayground', labelKm: 'Wayground (Quizizz Studio)', labelEn: 'Wayground (Quizizz Studio)' },
  { id: 'baamboozle', labelKm: 'Baamboozle ហ្គេមប្រកួតក្រុម', labelEn: 'Baamboozle Team Grid' },
  { id: 'swim', labelKm: 'ហ្គេមហែលទឹកប្រណាំង (Swim Race)', labelEn: 'Swimming Race Game' },
  { id: 'yesno', labelKm: 'កង់បង្វិលពិសេសទាំងអស់ (Yes/No, លេខ, អក្សរ, ខេត្ត, ទង់ជាតិ...)', labelEn: 'All extra spinner modes (Yes/No, Number, Letter, Flags...)' },
  { id: 'bonus', labelKm: 'ថែមសិទ្ធិបើកប្រើកម្មវិធីទាំងមូលលើច្រើនឧបករណ៍ (រហូតដល់ 5 ឧបករណ៍)', labelEn: 'Bonus full-app access across up to 5 devices' },
];

export const FREE_FEATURE_LABELS: {
  id: ToolId;
  labelKm: string;
  labelEn: string;
}[] = [
  { id: 'picker', labelKm: 'Picker Wheel (កង់បង្វិលឈ្មោះ)', labelEn: 'Picker Wheel' },
  { id: 'team', labelKm: 'Divide Teams (បែងចែកក្រុម)', labelEn: 'Divide Teams' },
  { id: 'fishing', labelKm: 'Fishing (ស្ទូចត្រី)', labelEn: 'Fishing Pond' },
  { id: 'reading', labelKm: 'Color Reading (អានតាមពណ៌)', labelEn: 'Color Reading' },
  { id: 'timer', labelKm: 'Stopwatch (នាឡិកា)', labelEn: 'Stopwatch' },
  { id: 'cards', labelKm: 'Card Flip (បើកសន្លឹកបៀ)', labelEn: 'Card Flip' },
  { id: 'menti', labelKm: 'Menti Poll (ស្ទង់មតិ)', labelEn: 'Menti Poll' },
];

export interface BillingConfig {
  priceUsd: number;
  durationMonths: number;
  proBonusText: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  qrImageUrl: string;
  khqrPayload: string;
  contactTelegram: string;
}

export const ORIGINAL_PRO_PRICE_USD = 15;

export const DEFAULT_BILLING_CONFIG: BillingConfig = {
  priceUsd: 8,
  durationMonths: 12,
  proBonusText:
    'បើកប្រើបានគ្រប់កម្មវិធីទាំងអស់ក្នុង SmartClass KH + ថែមចំនួនបើកប្រើបានរហូតដល់ 5 ឧបករណ៍!',
  bankName: 'ABA Bank / KHQR',
  accountName: 'SmartClass KH Admin',
  accountNumber: '',
  qrImageUrl: '',
  khqrPayload: '',
  contactTelegram: '',
};

export function isToolFree(toolId: ToolId): boolean {
  return FREE_TOOL_SET.has(toolId);
}

export function isToolAllowedForUser(
  toolId: ToolId,
  isProOrAdmin: boolean
): boolean {
  if (isProOrAdmin) return true;
  return FREE_TOOL_SET.has(toolId);
}

export function addMonthsDate(base: Date, months: number): Date {
  const next = new Date(base.getTime());
  next.setMonth(next.getMonth() + months);
  return next;
}

export const PRELOGIN_PLAN_STORAGE_KEY = 'pw_prelogin_plan_v1';

export interface PreLoginPlanDraft {
  plan: SubscriptionPlan;
  paymentRef: string;
  receiptFileName?: string;
  receiptDataUrl?: string;
  confirmedAt: number;
}

export function savePreLoginPlanDraft(draft: PreLoginPlanDraft): void {
  try {
    localStorage.setItem(PRELOGIN_PLAN_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    try {
      const { receiptDataUrl: _drop, ...fallback } = draft;
      void _drop;
      localStorage.setItem(PRELOGIN_PLAN_STORAGE_KEY, JSON.stringify(fallback));
    } catch {
      // ignore storage quota errors
    }
  }
}

export function loadPreLoginPlanDraft(): PreLoginPlanDraft | null {
  try {
    const raw = localStorage.getItem(PRELOGIN_PLAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PreLoginPlanDraft>;
    if (parsed.plan !== 'free' && parsed.plan !== 'pro') return null;
    const safeReceipt =
      typeof parsed.receiptDataUrl === 'string' &&
      parsed.receiptDataUrl.length <= 80000 &&
      /^data:image\/(jpeg|jpg|png|webp);base64,/.test(parsed.receiptDataUrl)
        ? parsed.receiptDataUrl
        : undefined;
    if (parsed.plan === 'pro' && !safeReceipt) {
      return null;
    }
    return {
      plan: parsed.plan,
      paymentRef: typeof parsed.paymentRef === 'string' ? parsed.paymentRef.slice(0, 100) : '',
      receiptFileName:
        typeof parsed.receiptFileName === 'string' ? parsed.receiptFileName.slice(0, 80) : undefined,
      receiptDataUrl: safeReceipt,
      confirmedAt: typeof parsed.confirmedAt === 'number' ? parsed.confirmedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function clearPreLoginPlanDraft(): void {
  try {
    localStorage.removeItem(PRELOGIN_PLAN_STORAGE_KEY);
  } catch {
    // ignore
  }
}
