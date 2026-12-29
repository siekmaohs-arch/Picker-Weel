import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Laptop,
  LogOut,
  Mail,
  MailCheck,
  Smartphone,
  Tablet,
  XCircle,
} from 'lucide-react';
import { AppLanguage } from '../types/wheel';
import { PickerWheelLogo } from './ToolIcons';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { UserProfileRecord } from '../hooks/useUserAccess';
import { INITIAL_ADMIN_EMAIL } from '../lib/firebase';
import {
  buildAdminMailtoHref,
  buildApprovalRequestMessage,
  copyTextSafely,
} from '../utils/adminNotify';
import { BillingConfig, ORIGINAL_PRO_PRICE_USD, SubscriptionPlan } from '../data/plans';
import { PlanPaymentPanel } from './PlanPaymentPanel';
import { PreLoginPlanGate } from './PreLoginPlanGate';

type DeviceCategory = 'phone' | 'pc' | 'tablet';
type OsOption = 'android' | 'ios' | 'windows' | 'mac' | 'android-tablet' | 'ipad';
type OnboardingStep = 'ask' | 'declined' | 'device' | 'register';

interface WelcomeOnboardingModalProps {
  open: boolean;
  language: AppLanguage;
  authReady: boolean;
  user: User | null;
  profile: UserProfileRecord | null;
  profileLoading: boolean;
  authBusy: boolean;
  accessError: string | null;
  isAdmin: boolean;
  isApproved: boolean;
  isPro?: boolean;
  isRejected: boolean;
  billingConfig: BillingConfig;
  reopenedByUser?: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateOwnProfile: (updates: {
    displayName?: string;
    school?: string;
    note?: string;
  }) => Promise<boolean>;
  onSubmitPlan: (input: {
    requestedPlan: SubscriptionPlan;
    paymentRef?: string;
    receiptDataUrl?: string;
    displayName?: string;
    school?: string;
    note?: string;
  }) => Promise<boolean>;
  onComplete: () => void;
  onNotify: (msg: string) => void;
}

const OS_GUIDES: Record<
  OsOption,
  {
    label: string;
    stepsKm: [string, string, string];
    stepsEn: [string, string, string];
  }
> = {
  android: {
    label: 'Android',
    stepsKm: [
      'បើកតំណនេះដោយកម្មវិធី Google Chrome លើទូរសព្ទ Android។',
      'ចុចប៊ូតុង "តម្លើងកម្មវិធី" ខាងក្រោម (ឬចុច ⋮ នៅជ្រុងស្ដាំខាងលើ → Install app / Add to Home screen)។',
      'តម្លើងរួច ចុច "បន្ទាប់៖ ចុះឈ្មោះតាម Email" ដើម្បីស្នើសុំ Admin Approve។',
    ],
    stepsEn: [
      'Open this link in Google Chrome on your Android phone.',
      'Tap "Install App" below (or tap ⋮ top-right → Install app / Add to Home screen).',
      'Then tap "Next: Register with Email" to request Admin approval.',
    ],
  },
  ios: {
    label: 'iOS (iPhone)',
    stepsKm: [
      'បើកតំណនេះដោយកម្មវិធី Safari លើ iPhone។',
      'ចុចប៊ូតុង Share (រូបប្រអប់មានព្រួញឡើងលើ) នៅរបារខាងក្រោម → "Add to Home Screen"។',
      'តម្លើងរួច ចុច "បន្ទាប់៖ ចុះឈ្មោះតាម Email" ដើម្បីស្នើសុំ Admin Approve។',
    ],
    stepsEn: [
      'Open this link in Safari on your iPhone.',
      'Tap Share (box with upward arrow) at the bottom bar → "Add to Home Screen".',
      'Then tap "Next: Register with Email" to request Admin approval.',
    ],
  },
  windows: {
    label: 'Windows',
    stepsKm: [
      'បើកតំណនេះដោយ Google Chrome ឬ Microsoft Edge លើកុំព្យូទ័រ Windows។',
      'ចុចប៊ូតុង "តម្លើងកម្មវិធី" ខាងក្រោម (ឬចុចរូបតម្លើងនៅចុងរបារ Address Bar)។',
      'តម្លើងរួច ចុច "បន្ទាប់៖ ចុះឈ្មោះតាម Email" ដើម្បីស្នើសុំ Admin Approve។',
    ],
    stepsEn: [
      'Open this link in Google Chrome or Microsoft Edge on Windows.',
      'Click "Install App" below (or click the install icon in the address bar).',
      'Then click "Next: Register with Email" to request Admin approval.',
    ],
  },
  mac: {
    label: 'Mac',
    stepsKm: [
      'បើកតំណនេះដោយ Google Chrome, Edge ឬ Safari លើ Mac។',
      'លើ Chrome/Edge ចុចប៊ូតុង "តម្លើងកម្មវិធី" ខាងក្រោម (លើ Safari ចុច File → Add to Dock)។',
      'តម្លើងរួច ចុច "បន្ទាប់៖ ចុះឈ្មោះតាម Email" ដើម្បីស្នើសុំ Admin Approve។',
    ],
    stepsEn: [
      'Open this link in Chrome, Edge, or Safari on your Mac.',
      'In Chrome/Edge click "Install App" below (in Safari choose File → Add to Dock).',
      'Then click "Next: Register with Email" to request Admin approval.',
    ],
  },
  'android-tablet': {
    label: 'Android Tablet',
    stepsKm: [
      'បើកតំណនេះដោយ Google Chrome លើ Tablet Android។',
      'ចុចប៊ូតុង "តម្លើងកម្មវិធី" ខាងក្រោម (ឬចុច ⋮ → Install app / Add to Home screen)។',
      'តម្លើងរួច ចុច "បន្ទាប់៖ ចុះឈ្មោះតាម Email" ដើម្បីស្នើសុំ Admin Approve។',
    ],
    stepsEn: [
      'Open this link in Google Chrome on your Android Tablet.',
      'Tap "Install App" below (or tap ⋮ → Install app / Add to Home screen).',
      'Then tap "Next: Register with Email" to request Admin approval.',
    ],
  },
  ipad: {
    label: 'iPad',
    stepsKm: [
      'បើកតំណនេះដោយកម្មវិធី Safari លើ iPad។',
      'ចុចប៊ូតុង Share នៅជ្រុងខាងលើស្ដាំ → ជ្រើស "Add to Home Screen" → "Add"។',
      'តម្លើងរួច ចុច "បន្ទាប់៖ ចុះឈ្មោះតាម Email" ដើម្បីស្នើសុំ Admin Approve។',
    ],
    stepsEn: [
      'Open this link in Safari on your iPad.',
      'Tap Share at the top-right → select "Add to Home Screen" → "Add".',
      'Then tap "Next: Register with Email" to request Admin approval.',
    ],
  },
};

function detectInitialDevice(): { device: DeviceCategory; os: OsOption } {
  if (typeof navigator === 'undefined') return { device: 'phone', os: 'android' };
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad/.test(ua) || (/macintosh/.test(ua) && navigator.maxTouchPoints > 1)) {
    return { device: 'tablet', os: 'ipad' };
  }
  if (/iphone|ipod/.test(ua)) return { device: 'phone', os: 'ios' };
  if (/android/.test(ua)) {
    if (/mobile/.test(ua)) return { device: 'phone', os: 'android' };
    return { device: 'tablet', os: 'android-tablet' };
  }
  if (/mac os x|macintosh/.test(ua)) return { device: 'pc', os: 'mac' };
  return { device: 'pc', os: 'windows' };
}

export const WelcomeOnboardingModal: React.FC<WelcomeOnboardingModalProps> = ({
  open,
  language,
  authReady,
  user,
  profile,
  profileLoading,
  authBusy,
  accessError,
  isAdmin,
  isApproved,
  isPro = false,
  isRejected,
  billingConfig,
  reopenedByUser = false,
  onSignIn,
  onSignOut,
  onUpdateOwnProfile,
  onSubmitPlan,
  onComplete,
  onNotify,
}) => {
  const isKm = language === 'km';
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [step, setStep] = useState<OnboardingStep>('ask');
  const [device, setDevice] = useState<DeviceCategory>('phone');
  const [os, setOs] = useState<OsOption>('android');
  const [showManualHint, setShowManualHint] = useState(false);

  // Profile info form for pending/rejected user
  const [editName, setEditName] = useState('');
  const [editSchool, setEditSchool] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [copiedRequest, setCopiedRequest] = useState(false);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open) return;

    if (justOpened) {
      const detected = detectInitialDevice();
      setDevice(detected.device);
      setOs(detected.os);
      setShowManualHint(false);
      // Reopened from menu by an approved user / Admin: jump straight to Device & Install guide
      if (reopenedByUser && isApproved) {
        setStep('device');
      } else if (user && !isApproved) {
        setStep('register');
      } else {
        setStep('ask');
      }
      return;
    }

    // If a pending/rejected user just signed in while already on the modal, keep them on the status view
    if (user && !isApproved && step !== 'register') {
      setStep('register');
    }
  }, [open, user, isApproved, reopenedByUser, step]);

  useEffect(() => {
    if (profile) {
      setEditName(profile.displayName || user?.displayName || '');
      setEditSchool(profile.school || '');
      setEditNote(profile.note || '');
    } else if (user) {
      setEditName(user.displayName || '');
      setEditSchool('');
      setEditNote('');
    }
  }, [profile, user]);

  if (!open) return null;

  const handleSelectDevice = (next: DeviceCategory) => {
    setDevice(next);
    setShowManualHint(false);
    if (next === 'phone') setOs('android');
    else if (next === 'pc') setOs('windows');
    else setOs('ipad');
  };

  const handleInstallClick = async () => {
    if (isInstalled) {
      onNotify(
        isKm
          ? 'បានតម្លើងរួចហើយ! សូមចុះឈ្មោះតាម Email'
          : 'Already installed! Please continue to Email registration.'
      );
      setStep('register');
      return;
    }

    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onNotify(
          isKm
            ? 'តម្លើង SmartClass KH ជោគជ័យ! ឥឡូវសូមចុះឈ្មោះតាម Email'
            : 'Installed! Now register with your Email to request approval.'
        );
        setStep('register');
        return;
      }
    }

    setShowManualHint(true);
    onNotify(
      isKm
        ? 'សូមធ្វើតាម ៣ ជំហានខាងក្រោមដើម្បីតម្លើង រួចចុច "បន្ទាប់៖ ចុះឈ្មោះតាម Email"'
        : 'Follow the 3 steps below, then tap Next to register with Email.'
    );
  };

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await onUpdateOwnProfile({
        displayName: editName,
        school: editSchool,
        note: editNote,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const osOptionsForDevice: OsOption[] =
    device === 'phone'
      ? ['android', 'ios']
      : device === 'pc'
        ? ['windows', 'mac']
        : ['android-tablet', 'ipad'];

  const guide = OS_GUIDES[os];

  const stepIndex = step === 'ask' || step === 'declined' ? 1 : step === 'device' ? 2 : 3;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#182810]/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="SmartClass KH Welcome & Registration"
    >
      <div className="w-full max-w-3xl max-h-[94dvh] sm:max-h-[92vh] bg-white border border-[#C6D1BD] rounded-t-2xl sm:rounded-xl shadow-2xl overflow-hidden flex flex-col">
        {/* Top brand band */}
        <div className="bg-[#245308] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-white rounded-xl p-1 shrink-0 shadow-sm">
              <PickerWheelLogo size={38} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-lg sm:text-xl leading-tight truncate">
                SmartClass KH
              </h2>
              <p className="text-xs text-[#DCEFD0]">
                {isKm
                  ? 'ថ្នាក់រៀនឆ្លាត • តម្លើង → ចុះឈ្មោះ Email → រង់ចាំ Admin Approve'
                  : 'Install → Register with Email → Wait for Admin Approval'}
              </p>
            </div>
          </div>

          {isApproved && (
            <button
              type="button"
              onClick={onComplete}
              className="px-3 py-1.5 rounded-md bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer shrink-0"
            >
              {isKm ? 'ចូលប្រើ' : 'Enter App'}
            </button>
          )}
        </div>

        {/* 3-Step Progress Bar */}
        {step !== 'declined' && (
          <div className="px-5 py-2.5 bg-[#EFF4EA] border-b border-[#DCE2D6] grid grid-cols-3 gap-2 text-[11px] font-bold">
            <div
              className={`flex items-center justify-center gap-1.5 py-1 rounded ${
                stepIndex === 1 ? 'bg-[#245308] text-white' : 'text-[#245308]'
              }`}
            >
              <span>1.</span>
              <span className="truncate">{isKm ? 'បញ្ជាក់ការប្រើ' : 'Confirm'}</span>
            </div>
            <div
              className={`flex items-center justify-center gap-1.5 py-1 rounded ${
                stepIndex === 2
                  ? 'bg-[#245308] text-white'
                  : stepIndex > 2
                    ? 'text-[#245308]'
                    : 'text-[#6A7562]'
              }`}
            >
              <span>2.</span>
              <span className="truncate">{isKm ? 'ឧបករណ៍ & Install' : 'Device & Install'}</span>
            </div>
            <div
              className={`flex items-center justify-center gap-1.5 py-1 rounded ${
                stepIndex === 3 ? 'bg-[#245308] text-white' : 'text-[#6A7562]'
              }`}
            >
              <span>3.</span>
              <span className="truncate">{isKm ? 'Email & Approve' : 'Email & Approve'}</span>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto pw-scroll p-4 sm:p-6 pb-[calc(20px+env(safe-area-inset-bottom))] bg-[#F6F8F4]">
          {accessError && (
            <div className="mb-4 px-3.5 py-2.5 rounded border border-red-200 bg-red-50 text-red-800 text-xs font-medium">
              {accessError}
            </div>
          )}

          {/* Step 1: Yes / No Question */}
          {step === 'ask' && (
            <div className="bg-white border border-[#D4DCD0] rounded-xl p-6 text-center space-y-5 shadow-sm">
              <span className="inline-block px-3 py-1 rounded-full bg-[#EBF5E3] text-[#245308] text-xs font-bold border border-[#C6D1BD]">
                {isKm ? 'សំណួរទី ១' : 'Question 1'}
              </span>

              <h3 className="font-display font-bold text-xl sm:text-2xl text-[#181C16] leading-snug">
                {isKm
                  ? 'តើអ្នកពិតជាចង់ប្រើកម្មវិធី SmartClass KH នេះមែនទេ?'
                  : 'Do you want to use SmartClass KH?'}
              </h3>

              <p className="text-sm text-[#4C5744] max-w-md mx-auto leading-relaxed">
                {isKm
                  ? 'សម្រាប់អ្នកចុះឈ្មោះដំបូង៖ បន្ទាប់ពីតម្លើងកម្មវិធី សូមចុះឈ្មោះតាម Email (Google) ហើយរង់ចាំ Admin Approve ទើបចូលប្រើបាន។'
                  : 'First-time users: after installing, register with your Google Email and wait for Admin approval before entering.'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 max-w-md mx-auto">
                <button
                  type="button"
                  onClick={() => setStep('device')}
                  className="py-3.5 px-5 rounded-xl bg-[#245308] hover:bg-[#1B3F06] text-white font-bold text-base inline-flex items-center justify-center gap-2 shadow-md cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span>{isKm ? 'បាទ' : 'Yes'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep('declined')}
                  className="py-3.5 px-5 rounded-xl bg-white hover:bg-red-50 text-[#343E2D] hover:text-red-700 border-2 border-[#C6D1BD] hover:border-red-300 font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <XCircle className="w-5 h-5" />
                  <span>{isKm ? 'ទេ' : 'No'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Declined Screen */}
          {step === 'declined' && (
            <div className="bg-white border border-[#D4DCD0] rounded-xl p-6 text-center space-y-4 shadow-sm">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#F2F5EF] text-[#596452] flex items-center justify-center">
                <XCircle className="w-7 h-7" />
              </div>
              <h3 className="font-display font-bold text-xl text-[#181C16]">
                {isKm ? 'អរគុណដែលបានចូលទស្សនា!' : 'Thank you for visiting!'}
              </h3>
              <p className="text-sm text-[#4C5744] max-w-sm mx-auto leading-relaxed">
                {isKm
                  ? 'អ្នកអាចបិទផ្ទាំង Browser នេះបាន ឬចុច "ត្រឡប់ក្រោយ" ប្រសិនបើអ្នកចង់ប្រើកម្មវិធី SmartClass KH វិញ។'
                  : 'You may close this tab, or go back if you would like to register for SmartClass KH.'}
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep('ask')}
                  className="px-4 py-2 rounded-lg bg-[#245308] hover:bg-[#1B3F06] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{isKm ? 'ត្រឡប់ក្រោយ' : 'Go Back'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Select Device & Install */}
          {step === 'device' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-base sm:text-lg text-[#181C16]">
                  {isKm
                    ? '១. ជ្រើសរើសឧបករណ៍ដែលត្រូវភ្ជាប់ & តម្លើង'
                    : '1. Choose your device & install'}
                </h3>
                <button
                  type="button"
                  onClick={() => setStep('ask')}
                  className="text-xs font-semibold text-[#4C5744] hover:text-[#181C16] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isKm ? 'ថយក្រោយ' : 'Back'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => handleSelectDevice('phone')}
                  className={`p-4 rounded-xl border-2 text-center flex flex-col items-center gap-2 transition-all cursor-pointer ${
                    device === 'phone'
                      ? 'bg-[#EBF5E3] border-[#245308] text-[#181C16] shadow-sm'
                      : 'bg-white border-[#D4DCD0] text-[#343E2D] hover:border-[#95A886]'
                  }`}
                >
                  <Smartphone
                    className={`w-8 h-8 ${device === 'phone' ? 'text-[#245308]' : 'text-[#596452]'}`}
                  />
                  <div>
                    <div className="font-bold text-sm">Smart Phone</div>
                    <div className="text-[11px] text-[#596452]">Android / iOS</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectDevice('pc')}
                  className={`p-4 rounded-xl border-2 text-center flex flex-col items-center gap-2 transition-all cursor-pointer ${
                    device === 'pc'
                      ? 'bg-[#EBF5E3] border-[#245308] text-[#181C16] shadow-sm'
                      : 'bg-white border-[#D4DCD0] text-[#343E2D] hover:border-[#95A886]'
                  }`}
                >
                  <Laptop
                    className={`w-8 h-8 ${device === 'pc' ? 'text-[#245308]' : 'text-[#596452]'}`}
                  />
                  <div>
                    <div className="font-bold text-sm">PC</div>
                    <div className="text-[11px] text-[#596452]">Windows / Mac</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectDevice('tablet')}
                  className={`p-4 rounded-xl border-2 text-center flex flex-col items-center gap-2 transition-all cursor-pointer ${
                    device === 'tablet'
                      ? 'bg-[#EBF5E3] border-[#245308] text-[#181C16] shadow-sm'
                      : 'bg-white border-[#D4DCD0] text-[#343E2D] hover:border-[#95A886]'
                  }`}
                >
                  <Tablet
                    className={`w-8 h-8 ${device === 'tablet' ? 'text-[#245308]' : 'text-[#596452]'}`}
                  />
                  <div>
                    <div className="font-bold text-sm">Tablet / iPad</div>
                    <div className="text-[11px] text-[#596452]">Android / iPad</div>
                  </div>
                </button>
              </div>

              <div
                className={`bg-white rounded-xl border p-4 space-y-3 ${
                  showManualHint ? 'border-amber-400 ring-2 ring-amber-100' : 'border-[#D4DCD0]'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {osOptionsForDevice.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setOs(opt);
                        setShowManualHint(false);
                      }}
                      className={`px-3 py-1 rounded-md text-xs font-bold border cursor-pointer transition-colors ${
                        os === opt
                          ? 'bg-[#245308] text-white border-[#245308]'
                          : 'bg-[#F6F8F4] text-[#2B3326] border-[#C6D1BD] hover:bg-[#EBF5E3]'
                      }`}
                    >
                      {OS_GUIDES[opt].label}
                    </button>
                  ))}
                </div>

                {showManualHint && !isInstallable && !isInstalled && (
                  <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                    {isKm
                      ? 'សូមតម្លើងដោយដៃតាម ៣ ជំហានខាងក្រោម រួចចុច "បន្ទាប់៖ ចុះឈ្មោះតាម Email"៖'
                      : 'Install manually using the 3 steps below, then click Next to register with Email:'}
                  </p>
                )}

                <ol className="space-y-2 text-xs sm:text-sm text-[#252E20] leading-relaxed">
                  {(isKm ? guide.stepsKm : guide.stepsEn).map((line, i) => (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#245308] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {!isApproved && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 text-xs sm:text-sm text-amber-950 font-semibold leading-relaxed">
                  {isKm
                    ? `🔒 ចំណាំសំខាន់៖ ការតម្លើងកម្មវិធី (Install) មិនទាន់អនុញ្ញាតឱ្យប្រើកម្មវិធីណាមួយបានទេ។ សូមចុច "បន្ទាប់៖ ជ្រើសគម្រោង Free ឬ Pro" ដើម្បីចុះឈ្មោះ (បើ Pro ត្រូវបង់ប្រាក់ $${billingConfig.priceUsd}/១ ឆ្នាំ${
                        billingConfig.priceUsd < ORIGINAL_PRO_PRICE_USD
                          ? ` បញ្ចុះពី $${ORIGINAL_PRO_PRICE_USD}`
                          : ''
                      } និងថត/ភ្ជាប់វិក្កយបត្រជាចាំបាច់) ហើយរង់ចាំ Admin Approve ទើបចូលប្រើបាន!`
                    : `🔒 Important: Installing the app does not unlock any tools yet. Please continue to choose Free or Pro (Pro requires $${billingConfig.priceUsd}/year payment${
                        billingConfig.priceUsd < ORIGINAL_PRO_PRICE_USD
                          ? ` — discounted from $${ORIGINAL_PRO_PRICE_USD}`
                          : ''
                      } — with a required receipt photo) and wait for Admin approval.`}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="flex-1 py-3 px-4 rounded-xl bg-[#245308] hover:bg-[#1B3F06] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-md cursor-pointer transition-colors"
                >
                  {isInstalled ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isKm ? 'បានតម្លើងរួចរាល់' : 'Already Installed'}</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>{isKm ? 'តម្លើងកម្មវិធី (Install)' : 'Install App'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => (isApproved ? onComplete() : setStep('register'))}
                  className="flex-1 py-3 px-4 rounded-xl bg-white hover:bg-[#EEF3EA] border-2 border-[#245308] text-[#245308] font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>
                    {isApproved
                      ? isKm
                        ? 'ត្រឡប់ទៅកម្មវិធី SmartClass KH'
                        : 'Back to SmartClass KH'
                      : isKm
                        ? 'បន្ទាប់៖ ជ្រើស Free / Pro & ចុះឈ្មោះ'
                        : 'Next: Choose Free / Pro & Register'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Register via Email (Google) & Wait for Admin Approval */}
          {step === 'register' && (
            <div className="space-y-4">
              {!authReady ? (
                <div className="bg-white border border-[#D4DCD0] rounded-xl p-8 text-center text-sm text-[#4C5744]">
                  {isKm ? 'កំពុងពិនិត្យគណនី...' : 'Checking account...'}
                </div>
              ) : !user ? (
                <PreLoginPlanGate
                  language={language}
                  billingConfig={billingConfig}
                  authBusy={authBusy}
                  onSignIn={onSignIn}
                  onNotify={onNotify}
                  onBack={() => setStep('device')}
                  backLabel={isKm ? 'តម្លើង App' : 'Install'}
                />
              ) : isApproved ? (
                <div className="bg-white border border-emerald-200 rounded-xl p-6 text-center space-y-4 shadow-sm">
                  <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h3 className="font-display font-bold text-xl text-[#181C16]">
                    {isAdmin
                      ? isKm
                        ? 'សូមស្វាគមន៍ Admin!'
                        : 'Welcome, Admin!'
                      : isKm
                        ? 'គណនីត្រូវបាន Admin Approve រួចរាល់!'
                        : 'Account Approved!'}
                  </h3>
                  <p className="text-sm text-[#4C5744]">
                    {profile?.displayName || user.displayName || user.email} ({user.email})
                  </p>
                  <button
                    type="button"
                    onClick={onComplete}
                    className="py-3 px-6 rounded-xl bg-[#245308] hover:bg-[#1B3F06] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
                  >
                    <span>{isKm ? 'ចូលប្រើ SmartClass KH' : 'Enter SmartClass KH'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="bg-white border border-amber-300 rounded-xl p-5 shadow-sm space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-11 h-11 rounded-full shrink-0 flex items-center justify-center ${
                          isRejected ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {isRejected ? (
                          <XCircle className="w-6 h-6" />
                        ) : (
                          <Clock className="w-6 h-6" />
                        )}
                      </div>
                      <div>
                        <h3 className="font-display font-bold text-base sm:text-lg text-[#181C16]">
                          {profileLoading
                            ? isKm
                              ? 'កំពុងពិនិត្យស្ថានភាពគណនី...'
                              : 'Checking approval status...'
                            : isRejected
                              ? isKm
                                ? 'គណនីមិនទាន់ត្រូវបាន Admin Approve ទេ'
                                : 'Access request was declined'
                              : isKm
                                ? 'កំពុងរង់ចាំ Admin Approve!'
                                : 'Waiting for Admin Approval!'}
                        </h3>
                        <p className="text-xs text-[#596452] mt-0.5">{user.email}</p>
                        <p className="text-sm text-[#343E2D] mt-1.5 leading-relaxed">
                          {isRejected
                            ? isKm
                              ? 'សូមទាក់ទង Admin ឬធ្វើបច្ចុប្បន្នភាពឈ្មោះសាលារៀនខាងក្រោម ដើម្បីឱ្យ Admin ពិនិត្យម្ដងទៀត។'
                              : 'Please contact the Admin or update your school details below.'
                            : isKm
                              ? 'សំណើរបស់អ្នកត្រូវបានផ្ញើទៅ Admin រួចហើយ។ នៅពេល Admin ចុច Approve កម្មវិធីនឹងបើកឱ្យអ្នកចូលប្រើដោយស្វ័យប្រវត្តិ!'
                              : 'Your request has been sent to the Admin. As soon as they click Approve, this screen will unlock automatically!'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onSignOut}
                      disabled={authBusy}
                      className="px-2.5 py-1.5 rounded border border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-xs font-semibold text-[#2B3326] inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{isKm ? 'ប្ដូរ Email' : 'Switch'}</span>
                    </button>
                  </div>

                  <form
                    onSubmit={handleSaveDetails}
                    className="grid sm:grid-cols-2 gap-3 pt-4 border-t border-[#E6ECE2]"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                        {isKm ? 'ឈ្មោះបង្ហាញ' : 'Display Name'}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-[#245308]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                        {isKm ? 'សាលារៀន / ថ្នាក់' : 'School / Class'}
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        placeholder={isKm ? 'ឧ. វិទ្យាល័យ ...' : 'e.g. High School ...'}
                        value={editSchool}
                        onChange={(e) => setEditSchool(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-[#245308]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                        {isKm ? 'សារផ្ញើជូន Admin (ស្រេចចិត្ត)' : 'Message to Admin (optional)'}
                      </label>
                      <input
                        type="text"
                        maxLength={300}
                        placeholder={
                          isKm ? 'ឧ. ខ្ញុំជាគ្រូបង្រៀនថ្នាក់ទី ១១' : 'e.g. Teacher for Grade 11'
                        }
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-[#245308]"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="px-4 py-2 rounded-lg bg-[#245308] hover:bg-[#1B3F06] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {savingProfile
                          ? isKm
                            ? 'កំពុងរក្សាទុក...'
                            : 'Saving...'
                          : isKm
                            ? 'រក្សាទុកព័ត៌មានជូន Admin'
                            : 'Save Details for Admin'}
                      </button>
                    </div>
                  </form>

                  {/* 2-Plan Selection (Free vs Paid $8/year Pro + KHQR Scan & Confirmation Popup) */}
                  <div className="pt-4 border-t border-[#E6ECE2] space-y-2.5">
                    <div className="text-xs sm:text-sm font-bold text-[#181C16]">
                      {isKm
                        ? `ជ្រើសរើសគម្រោងប្រើប្រាស់ (Free ឬ បង់ថ្លៃ $${billingConfig.priceUsd} / ១ ឆ្នាំ)៖`
                        : `Choose your plan (Free or Paid $${billingConfig.priceUsd} / 1 Year):`}
                    </div>
                    <PlanPaymentPanel
                      language={language}
                      billingConfig={billingConfig}
                      userEmail={user.email || ''}
                      userName={editName || profile?.displayName || user.displayName || ''}
                      userSchool={editSchool || profile?.school || ''}
                      userNote={editNote || profile?.note || ''}
                      initialPlan={profile?.requestedPlan || 'free'}
                      initialPaymentRef={profile?.paymentRef || ''}
                      paymentAlreadySubmitted={profile?.paymentStatus === 'submitted'}
                      isPro={isPro}
                      compact
                      onSubmitPlan={(input) =>
                        onSubmitPlan({
                          requestedPlan: input.requestedPlan,
                          paymentRef: input.paymentRef,
                          receiptDataUrl: input.receiptDataUrl,
                          displayName: editName || undefined,
                          school: editSchool || undefined,
                          note: editNote || undefined,
                        })
                      }
                      onNotify={onNotify}
                    />
                  </div>

                  {/* Instant Notify Admin section */}
                  {(() => {
                    const reqInfo = {
                      displayName: editName || profile?.displayName || user.displayName || '',
                      email: user.email || '',
                      school: editSchool || profile?.school || '',
                      note: editNote || profile?.note || '',
                      plan: profile?.requestedPlan || 'free',
                      paymentRef: profile?.paymentRef || '',
                      priceUsd: billingConfig.priceUsd,
                      isKm,
                    };
                    const mailtoHref = buildAdminMailtoHref(reqInfo);
                    const messageText = buildApprovalRequestMessage(reqInfo);

                    return (
                      <div className="pt-4 border-t border-[#E6ECE2] space-y-2.5">
                        <div className="text-xs font-bold text-[#181C16]">
                          {isKm
                            ? '📣 ជូនដំណឹងទៅ Admin ភ្លាមៗដើម្បីឆាប់ទទួលបាន Approve៖'
                            : '📣 Notify Admin now for faster approval:'}
                        </div>
                        <p className="text-xs text-[#4C5744] leading-relaxed">
                          {isKm
                            ? `ប្រព័ន្ធបានផ្ញើដំណឹងផ្ទាល់ទៅ Admin រួចហើយ។ អ្នកក៏អាចចុចផ្ញើ Email ទៅ ${INITIAL_ADMIN_EMAIL} ឬចម្លងសារផ្ញើតាម Telegram / Messenger បានដែរ។`
                            : `Your request is already visible live to the Admin. You can also email ${INITIAL_ADMIN_EMAIL} or copy the request message for Telegram / Messenger.`}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <a
                            href={mailtoHref}
                            className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>
                              {isKm ? 'ផ្ញើ Email ជូន Admin' : 'Email Admin'}
                            </span>
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextSafely(messageText);
                              if (ok) {
                                setCopiedRequest(true);
                                window.setTimeout(() => setCopiedRequest(false), 2200);
                                onNotify(
                                  isKm
                                    ? 'បានចម្លងសារស្នើសុំរួចហើយ! សូមផ្ញើទៅ Admin តាម Telegram/Messenger'
                                    : 'Request message copied! Send it to the Admin.'
                                );
                              }
                            }}
                            className="px-3.5 py-2 rounded-lg border border-[#C6D1BD] bg-[#F7FAF4] hover:bg-[#EBF3E5] text-[#245308] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            {copiedRequest ? (
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {copiedRequest
                                ? isKm
                                  ? 'បានចម្លងរួច!'
                                  : 'Copied!'
                                : isKm
                                  ? 'ចម្លងសារផ្ញើ Telegram / Messenger'
                                  : 'Copy Message for Telegram / Messenger'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
