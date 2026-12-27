import { INITIAL_ADMIN_EMAIL } from '../lib/firebase';

export type BrowserNotifyPermission = 'default' | 'granted' | 'denied' | 'unsupported';

export function getBrowserNotifyPermission(): BrowserNotifyPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotifyPermission(): Promise<BrowserNotifyPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function showBrowserNotification(
  title: string,
  body: string,
  onClick?: () => void
): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    const notification = new Notification(title, {
      body,
      tag: 'smartclass-kh-admin-approval',
    });
    if (onClick) {
      notification.onclick = () => {
        try {
          window.focus();
        } catch {
          // ignore
        }
        onClick();
        notification.close();
      };
    }
    return true;
  } catch {
    return false;
  }
}

export function playAdminAlertChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [659.25, 880]; // E5 -> A5 gentle two-note chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Browser autoplay policies may block sound before interaction
  }
}

export interface ApprovalRequestInfo {
  displayName: string;
  email: string;
  school?: string;
  note?: string;
  plan?: 'free' | 'pro';
  paymentRef?: string;
  priceUsd?: number;
  isKm: boolean;
}

export function getAppBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

export function buildApprovalRequestMessage(info: ApprovalRequestInfo): string {
  const appUrl = getAppBaseUrl();
  const name = info.displayName.trim() || info.email;
  const school = info.school?.trim();
  const note = info.note?.trim();
  const payRef = info.paymentRef?.trim();
  const price = info.priceUsd ?? 5;

  if (info.isKm) {
    const planLabel =
      info.plan === 'pro'
        ? `បង់ថ្លៃ Pro ($${price}/ឆ្នាំ — ប្រើបានគ្រប់កម្មវិធី + ថែមសិទ្ធិបើកប្រើពេញ)`
        : 'Free (Fishing, Color Reading, Stopwatch, Card Flip, Menti Poll, Picker Wheel, Divide Teams)';
    const lines = [
      info.plan === 'pro'
        ? `ជម្រាបសួរ Admin SmartClass KH! (បញ្ជាក់បង់ប្រាក់ $${price}/ឆ្នាំ)`
        : 'ជម្រាបសួរ Admin SmartClass KH!',
      info.plan === 'pro'
        ? 'ខ្ញុំបានស្គែនបង់ប្រាក់រួចហើយ សូមជួយពិនិត្យ និង Approve គណនី Pro របស់ខ្ញុំផង៖'
        : 'ខ្ញុំបានចុះឈ្មោះប្រើប្រាស់រួចហើយ សូមជួយ Approve គណនីរបស់ខ្ញុំផង៖',
      `- ឈ្មោះ៖ ${name}`,
      `- Email៖ ${info.email}`,
      `- គម្រោង៖ ${planLabel}`,
    ];
    if (payRef) lines.push(`- លេខយោង/ធនាគារបង់ប្រាក់៖ ${payRef}`);
    if (school) lines.push(`- សាលារៀន / ថ្នាក់៖ ${school}`);
    if (note) lines.push(`- សារ៖ ${note}`);
    if (appUrl) lines.push(`- តំណកម្មវិធី៖ ${appUrl}`);
    return lines.join('\n');
  }

  const planLabelEn =
    info.plan === 'pro'
      ? `Pro Paid ($${price}/year — All Tools + Full-App Bonus)`
      : 'Free (Fishing, Color Reading, Stopwatch, Card Flip, Menti Poll, Picker Wheel, Divide Teams)';
  const lines = [
    info.plan === 'pro'
      ? `Hello SmartClass KH Admin! (Pro $${price}/year Payment Confirmation)`
      : 'Hello SmartClass KH Admin,',
    info.plan === 'pro'
      ? 'I have scanned and paid. Please verify and approve my Pro account:'
      : 'I have just registered and would like to request approval:',
    `- Name: ${name}`,
    `- Email: ${info.email}`,
    `- Plan: ${planLabelEn}`,
  ];
  if (payRef) lines.push(`- Payment Reference: ${payRef}`);
  if (school) lines.push(`- School / Class: ${school}`);
  if (note) lines.push(`- Note: ${note}`);
  if (appUrl) lines.push(`- App link: ${appUrl}`);
  return lines.join('\n');
}

export function buildAdminMailtoHref(info: ApprovalRequestInfo): string {
  const name = info.displayName.trim() || info.email;
  const price = info.priceUsd ?? 5;
  const subject = info.isKm
    ? info.plan === 'pro'
      ? `[SmartClass KH] បញ្ជាក់បង់ប្រាក់ Pro $${price}/ឆ្នាំ៖ ${name}`
      : `[SmartClass KH] ស្នើសុំ Approve គណនី Free៖ ${name}`
    : info.plan === 'pro'
      ? `[SmartClass KH] Pro $${price}/year Payment Confirmation: ${name}`
      : `[SmartClass KH] Free Approval Request: ${name}`;
  const body = buildApprovalRequestMessage(info);
  return `mailto:${encodeURIComponent(INITIAL_ADMIN_EMAIL)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
