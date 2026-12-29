import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ImagePlus,
  Mail,
  MailCheck,
  QrCode,
  Send,
  Shield,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { compressReceiptImage } from '../utils/receiptCompress';
import {
  BillingConfig,
  FREE_FEATURE_LABELS,
  ORIGINAL_PRO_PRICE_USD,
  PRO_FEATURE_LABELS,
  PreLoginPlanDraft,
  SubscriptionPlan,
  loadPreLoginPlanDraft,
  savePreLoginPlanDraft,
} from '../data/plans';
import {
  buildAdminMailtoHref,
  buildApprovalRequestMessage,
  copyTextSafely,
} from '../utils/adminNotify';
import { INITIAL_ADMIN_EMAIL } from '../lib/firebase';

type PreLoginStage = 'choose' | 'pay' | 'login';

interface PreLoginPlanGateProps {
  language: 'km' | 'en';
  billingConfig: BillingConfig;
  authBusy: boolean;
  onSignIn: () => void;
  onNotify: (msg: string) => void;
  onBack?: () => void;
  backLabel?: string;
  showStudentHints?: boolean;
}

export const PreLoginPlanGate: React.FC<PreLoginPlanGateProps> = ({
  language,
  billingConfig,
  authBusy,
  onSignIn,
  onNotify,
  onBack,
  backLabel,
  showStudentHints = false,
}) => {
  const isKm = language === 'km';
  const [stage, setStage] = useState<PreLoginStage>(() => {
    const saved = loadPreLoginPlanDraft();
    if (saved) return 'login';
    return 'choose';
  });
  const [confirmedDraft, setConfirmedDraft] = useState<PreLoginPlanDraft | null>(() =>
    loadPreLoginPlanDraft()
  );
  const [paymentRef, setPaymentRef] = useState('');
  const [receiptName, setReceiptName] = useState('');
  const [receiptPreview, setReceiptPreview] = useState('');
  const [compressingReceipt, setCompressingReceipt] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showReceiptPopup, setShowReceiptPopup] = useState(false);
  const [isDirectAdminLogin, setIsDirectAdminLogin] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (stage !== 'pay' || billingConfig.qrImageUrl) {
      return;
    }
    const payload =
      billingConfig.khqrPayload.trim() ||
      billingConfig.contactTelegram.trim() ||
      (billingConfig.accountNumber
        ? `${billingConfig.bankName} | ${billingConfig.accountName} | ${billingConfig.accountNumber} | $${billingConfig.priceUsd}`
        : `SmartClass KH Pro $${billingConfig.priceUsd}/${billingConfig.durationMonths}mo | ${INITIAL_ADMIN_EMAIL}`);

    QRCode.toDataURL(payload, {
      width: 240,
      margin: 2,
      color: { dark: '#181C16', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [
    stage,
    billingConfig.qrImageUrl,
    billingConfig.khqrPayload,
    billingConfig.contactTelegram,
    billingConfig.bankName,
    billingConfig.accountName,
    billingConfig.accountNumber,
    billingConfig.priceUsd,
    billingConfig.durationMonths,
  ]);

  const handleCopy = async (key: string, text: string, msgKm: string, msgEn: string) => {
    const ok = await copyTextSafely(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
      onNotify(isKm ? msgKm : msgEn);
    }
  };

  const handlePickFree = () => {
    const draft: PreLoginPlanDraft = {
      plan: 'free',
      paymentRef: '',
      confirmedAt: Date.now(),
    };
    savePreLoginPlanDraft(draft);
    setConfirmedDraft(draft);
    setIsDirectAdminLogin(false);
    setStage('login');
  };

  const handlePickPaid = () => {
    setIsDirectAdminLogin(false);
    setStage('pay');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify(
        isKm
          ? 'សូមជ្រើសរើសឯកសាររូបភាពវិក្កយបត្រ (JPG/PNG)'
          : 'Please choose an image file.'
      );
      return;
    }
    setCompressingReceipt(true);
    try {
      const compressed = await compressReceiptImage(file);
      setReceiptName(file.name.slice(0, 60));
      setReceiptPreview(compressed);
      onNotify(
        isKm
          ? 'បានភ្ជាប់រូបវិក្កយបត្ររួចរាល់!'
          : 'Receipt photo attached!'
      );
    } catch {
      onNotify(
        isKm
          ? 'មិនអាចអានរូបភាពនេះបានទេ សូមថត ឬជ្រើសរូបផ្សេង'
          : 'Could not process this image. Please try another photo.'
      );
    } finally {
      setCompressingReceipt(false);
    }
  };

  const handleSubmitReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRef = paymentRef.trim();
    if (!receiptPreview) {
      onNotify(
        isKm
          ? 'សូមថត ឬជ្រើសរើសរូបវិក្កយបត្របង់ប្រាក់ជាមុនសិន ទើបអាចចុះឈ្មោះ Pro បាន!'
          : 'Please take or attach a photo of your payment receipt before registering for Pro!'
      );
      return;
    }
    const combinedRef =
      cleanRef && receiptName
        ? `${cleanRef} | ${receiptName}`.slice(0, 100)
        : (cleanRef || `Receipt: ${receiptName || 'photo'}`).slice(0, 100);

    const draft: PreLoginPlanDraft = {
      plan: 'pro',
      paymentRef: combinedRef,
      receiptFileName: receiptName || undefined,
      receiptDataUrl: receiptPreview,
      confirmedAt: Date.now(),
    };
    savePreLoginPlanDraft(draft);
    setConfirmedDraft(draft);
    setShowReceiptPopup(true);
    onNotify(
      isKm
        ? 'បានទទួលវិក្កយបត្រ! ឥឡូវសូមជ្រើសរើសគណនី Google ដើម្បីចុះឈ្មោះ Pro និងរង់ចាំ Admin Approve'
        : 'Receipt saved! Now choose your Google account to complete Pro registration.'
    );
  };

  const telegramHref = (() => {
    const raw = billingConfig.contactTelegram.trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://t.me/${raw.replace(/^@/, '')}`;
  })();

  const reqInfo = {
    displayName: isKm ? 'អ្នកប្រើថ្មី' : 'New User',
    email: isKm ? '(នឹងភ្ជាប់ពេល Sign in Google)' : '(linked on Google Sign-In)',
    plan: 'pro' as SubscriptionPlan,
    paymentRef: confirmedDraft?.paymentRef || paymentRef,
    priceUsd: billingConfig.priceUsd,
    isKm,
  };

  return (
    <div className="space-y-4">
      {/* Stage indicator */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
        <span
          className={`px-2.5 py-1 rounded-full ${
            stage === 'choose'
              ? 'bg-[#245308] text-white'
              : 'bg-[#E2EFDA] text-[#245308]'
          }`}
        >
          1. {isKm ? 'ជ្រើសគម្រោង (Free / បង់លុយ)' : 'Choose Plan'}
        </span>
        <span className="text-[#96A38C]">→</span>
        {stage === 'pay' || confirmedDraft?.plan === 'pro' ? (
          <>
            <span
              className={`px-2.5 py-1 rounded-full ${
                stage === 'pay'
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              2. {isKm ? 'បង់ប្រាក់ & ផ្ញើវិក្កយបត្រ' : 'Pay & Send Receipt'}
            </span>
            <span className="text-[#96A38C]">→</span>
          </>
        ) : null}
        <span
          className={`px-2.5 py-1 rounded-full ${
            stage === 'login'
              ? 'bg-[#245308] text-white'
              : 'bg-[#EDF1EA] text-[#596452]'
          }`}
        >
          {stage === 'pay' || confirmedDraft?.plan === 'pro' ? '3.' : '2.'}{' '}
          {isKm ? 'រើសគណនី Google → រង់ចាំ Approve' : 'Sign in with Google → Admin Approve'}
        </span>
      </div>

      {/* Stage 1: Choose FREE or PAID ($8/year discounted from $15) */}
      {stage === 'choose' && (
        <div className="space-y-4">
          <div className="text-center space-y-1">
            <h3 className="font-display font-bold text-lg sm:text-xl text-[#181C16]">
              {isKm
                ? 'សូមជ្រើសរើសគម្រោងមុននឹងចូលគណនី (Login)'
                : 'Choose a plan before signing in'}
            </h3>
            <p className="text-xs sm:text-sm text-[#4C5744]">
              {isKm
                ? `ជ្រើសរើស Free ឬ បង់ថ្លៃ Pro (${
                    billingConfig.priceUsd < ORIGINAL_PRO_PRICE_USD
                      ? `បញ្ចុះពី $${ORIGINAL_PRO_PRICE_USD} សល់ត្រឹម $${billingConfig.priceUsd}`
                      : `$${billingConfig.priceUsd}`
                  }/១ ឆ្នាំ — ត្រូវថត/ភ្ជាប់រូបវិក្កយបត្រជាចាំបាច់) ដើម្បីបន្តទៅចូលគណនី Google និងរង់ចាំ Admin Approve។`
                : `Pick Free or Paid Pro (${
                    billingConfig.priceUsd < ORIGINAL_PRO_PRICE_USD
                      ? `discounted from $${ORIGINAL_PRO_PRICE_USD} to $${billingConfig.priceUsd}`
                      : `$${billingConfig.priceUsd}`
                  }/year — payment receipt photo required), then sign in with Google for Admin approval.`}
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            {/* FREE */}
            <div className="rounded-xl border-2 border-[#C6D1BD] bg-white p-4 flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-extrabold uppercase bg-[#E2EFDA] text-[#245308] px-2 py-0.5 rounded">
                    {isKm ? 'Free • ឥតគិតថ្លៃ' : 'FREE'}
                  </span>
                  <span className="text-2xl font-extrabold font-mono-num text-[#181C16]">$0</span>
                </div>
                <h4 className="font-display font-bold text-base text-[#181C16]">
                  {isKm ? 'ចុះឈ្មោះប្រើ Free' : 'Register Free'}
                </h4>
                <ul className="mt-2.5 space-y-1.5">
                  {FREE_FEATURE_LABELS.map((item) => (
                    <li key={item.id} className="flex items-start gap-1.5 text-xs text-[#2B3326]">
                      <Check className="w-3.5 h-3.5 text-[#245308] shrink-0 mt-0.5" />
                      <span>{isKm ? item.labelKm : item.labelEn}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={handlePickFree}
                className="mt-4 w-full py-2.5 px-4 rounded-xl bg-[#245308] hover:bg-[#1B3F06] text-white text-sm font-bold cursor-pointer transition-colors"
              >
                {isKm ? 'រើស Free → ចូលគណនី Google' : 'Choose Free → Sign In'}
              </button>
            </div>

            {/* PAID Pro ($8/year discounted from $15) */}
            <div className="rounded-xl border-2 border-amber-500 bg-gradient-to-b from-amber-50/70 to-white p-4 flex flex-col justify-between shadow-md">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-xs font-extrabold uppercase bg-amber-300 text-amber-950 px-2 py-0.5 rounded inline-flex items-center gap-1">
                      <Crown className="w-3 h-3" />
                      PRO
                    </span>
                    {billingConfig.priceUsd < ORIGINAL_PRO_PRICE_USD && (
                      <span className="text-[10px] font-extrabold bg-red-600 text-white px-1.5 py-0.5 rounded">
                        {isKm ? 'បញ្ចុះតម្លៃពិសេស' : 'PROMO'}
                      </span>
                    )}
                  </div>
                  <div className="text-right leading-none shrink-0">
                    {billingConfig.priceUsd < ORIGINAL_PRO_PRICE_USD && (
                      <span className="text-xs font-bold font-mono-num text-[#7A7060] line-through mr-1">
                        ${ORIGINAL_PRO_PRICE_USD}
                      </span>
                    )}
                    <span className="text-2xl font-extrabold font-mono-num text-red-700">
                      ${billingConfig.priceUsd}
                    </span>
                    <span className="block text-[10px] font-bold text-amber-900 mt-0.5">
                      /{isKm ? '១ ឆ្នាំ' : '1 year'}
                    </span>
                  </div>
                </div>
                <h4 className="font-display font-bold text-base text-[#181C16]">
                  {isKm
                    ? `ចុះឈ្មោះបង់លុយ $${billingConfig.priceUsd} / ១ ឆ្នាំ`
                    : `Paid Pro $${billingConfig.priceUsd} / 1 Year`}
                </h4>
                <ul className="mt-2.5 space-y-1.5">
                  {PRO_FEATURE_LABELS.map((item) => (
                    <li
                      key={item.id}
                      className={`flex items-start gap-1.5 text-xs ${
                        item.id === 'bonus' ? 'font-bold text-amber-950' : 'text-[#2B3326]'
                      }`}
                    >
                      {item.id === 'bonus' ? (
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <Check className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                      )}
                      <span>{isKm ? item.labelKm : item.labelEn}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={handlePickPaid}
                className="mt-4 w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold cursor-pointer transition-colors"
              >
                {isKm
                  ? `បង់លុយ $${billingConfig.priceUsd}/ឆ្នាំ → ផ្ញើវិក្កយបត្រ`
                  : `Pay $${billingConfig.priceUsd}/yr → Send Receipt`}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8DD]">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="px-3 py-1.5 rounded-lg border border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-xs font-semibold text-[#2B3326] inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{backLabel || (isKm ? 'ត្រឡប់ក្រោយ' : 'Back')}</span>
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => {
                setIsDirectAdminLogin(true);
                setStage('login');
              }}
              className="text-xs font-semibold text-[#245308] hover:underline cursor-pointer"
            >
              {isKm
                ? 'មានគណនីរួចហើយ ឬ Admin? ចូលគណនីផ្ទាល់ →'
                : 'Already approved or Admin? Sign in directly →'}
            </button>
          </div>
        </div>
      )}

      {/* Stage 2: Paid Plan — Scan KHQR, Pay, Attach Receipt & Confirm BEFORE Login */}
      {stage === 'pay' && (
        <form
          onSubmit={handleSubmitReceipt}
          className="bg-white border-2 border-amber-400 rounded-xl p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base sm:text-lg text-[#181C16] flex items-center gap-2">
                <QrCode className="w-5 h-5 text-amber-700" />
                <span>
                  {isKm
                    ? `ស្គែនបង់ប្រាក់ $${billingConfig.priceUsd} / ១ ឆ្នាំ & ផ្ញើវិក្កយបត្រ`
                    : `Scan to Pay $${billingConfig.priceUsd} / 1 Year & Send Receipt`}
                </span>
              </h3>
              <p className="text-xs text-[#596452] mt-0.5">
                {isKm
                  ? 'ស្គែនបង់ប្រាក់ និងភ្ជាប់វិក្កយបត្ររួច ទើបអាចចូលជ្រើសរើសគណនី Google បាន។'
                  : 'Complete payment and attach your receipt to unlock Google account sign-in.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStage('choose')}
              className="px-2.5 py-1 rounded border border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-xs font-semibold text-[#2B3326] inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isKm ? 'ប្ដូរគម្រោង' : 'Change Plan'}</span>
            </button>
          </div>

          <div className="grid sm:grid-cols-[190px_1fr] gap-4 items-start">
            {/* QR Code */}
            <div className="bg-white border border-amber-300 rounded-xl p-3 flex flex-col items-center justify-center shadow-inner">
              <div className="w-full text-center bg-[#D9232D] text-white text-[10px] font-extrabold py-1 rounded-t-md tracking-wider">
                KHQR • ${billingConfig.priceUsd}.00 USD
              </div>
              <div className="p-2 bg-white border-x border-b border-[#E5E7EB] rounded-b-md flex items-center justify-center w-full">
                {billingConfig.qrImageUrl ? (
                  <img
                    src={billingConfig.qrImageUrl}
                    alt="KHQR Payment Code"
                    className="w-36 h-36 object-contain rounded"
                  />
                ) : qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Payment QR Code"
                    className="w-36 h-36 object-contain rounded"
                  />
                ) : (
                  <div className="w-36 h-36 flex items-center justify-center text-xs text-[#6B7280]">
                    QR
                  </div>
                )}
              </div>
              <div className="text-[10px] text-[#596452] font-semibold mt-1.5 text-center truncate max-w-full">
                {billingConfig.bankName || 'ABA Bank / KHQR'}
              </div>
            </div>

            {/* Payment Details + Receipt Upload */}
            <div className="space-y-3">
              <div className="bg-[#FFFBEB] border border-amber-200 rounded-lg p-3 space-y-1 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B3E]">{isKm ? 'ធនាគារ៖' : 'Bank:'}</span>
                  <span className="font-bold text-[#181C16]">{billingConfig.bankName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B3E]">{isKm ? 'ឈ្មោះគណនី៖' : 'Account Name:'}</span>
                  <span className="font-bold text-[#181C16]">{billingConfig.accountName}</span>
                </div>
                {billingConfig.accountNumber && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B5B3E]">{isKm ? 'លេខគណនី៖' : 'Account #:'}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          'acct',
                          billingConfig.accountNumber,
                          'បានចម្លងលេខគណនី!',
                          'Account number copied!'
                        )
                      }
                      className="font-mono-num font-bold text-[#245308] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{billingConfig.accountNumber}</span>
                      {copiedKey === 'acct' ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                )}
                <div className="flex justify-between gap-2 pt-1 border-t border-amber-200">
                  <span className="text-[#6B5B3E]">{isKm ? 'តម្លៃបញ្ចុះហើយ៖' : 'Promo Price:'}</span>
                  <span className="font-extrabold font-mono-num text-red-700">
                    {billingConfig.priceUsd < ORIGINAL_PRO_PRICE_USD && (
                      <span className="text-[#7A7060] line-through mr-1.5">
                        ${ORIGINAL_PRO_PRICE_USD}
                      </span>
                    )}
                    ${billingConfig.priceUsd}.00 / {isKm ? '១ ឆ្នាំ' : '1 year'}
                  </span>
                </div>
              </div>

              {/* Attach / capture receipt photo (REQUIRED for Pro) */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#2B3326]">
                  {isKm
                    ? 'ថត ឬភ្ជាប់រូបវិក្កយបត្របង់ប្រាក់ (ចាំបាច់សម្រាប់ Pro) *'
                    : 'Take or Attach Payment Receipt Photo (Required for Pro) *'}
                </label>
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    void handleFileChange(e);
                  }}
                  className="hidden"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    void handleFileChange(e);
                  }}
                  className="hidden"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={compressingReceipt}
                    onClick={() => cameraInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Camera className="w-4 h-4" />
                    <span>
                      {compressingReceipt
                        ? isKm
                          ? 'កំពុងរៀបចំរូប...'
                          : 'Processing...'
                        : isKm
                          ? 'ថតរូបវិក្កយបត្រ'
                          : 'Take Photo'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={compressingReceipt}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-lg border-2 border-dashed border-amber-500 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>
                      {receiptName
                        ? isKm
                          ? 'ប្ដូររូបវិក្កយបត្រ'
                          : 'Change Image'
                        : isKm
                          ? 'ជ្រើសរូប Screenshot'
                          : 'Upload Screenshot'}
                    </span>
                  </button>
                </div>
                {receiptPreview ? (
                  <div className="flex items-center gap-2.5 bg-emerald-50 border border-emerald-300 rounded-lg p-2">
                    <img
                      src={receiptPreview}
                      alt="Receipt preview"
                      className="w-14 h-14 rounded-md object-cover border border-emerald-400 shrink-0"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="font-bold text-emerald-800">
                        {isKm ? '✓ បានភ្ជាប់រូបវិក្កយបត្ររួចរាល់' : '✓ Receipt photo attached'}
                      </div>
                      <div className="text-[11px] text-emerald-700 truncate">{receiptName}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptPreview('');
                        setReceiptName('');
                      }}
                      className="p-1 rounded hover:bg-emerald-200/70 text-emerald-900 cursor-pointer"
                      aria-label="Remove receipt"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-red-700 font-semibold">
                    {isKm
                      ? '* តម្រូវឱ្យថត ឬភ្ជាប់រូបវិក្កយបត្រជាមុនសិន ទើបអាចបន្តចុះឈ្មោះ Pro បាន'
                      : '* A payment receipt photo is required to register for Pro'}
                  </p>
                )}
              </div>

              {/* Transaction reference */}
              <div>
                <label className="block text-xs font-bold text-[#2B3326] mb-1">
                  {isKm
                    ? 'លេខយោងប្រតិបត្តិការ / ឈ្មោះអ្នកបង់ (បំពេញបន្ថែម)'
                    : 'Transaction Reference / Sender Name'}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder={
                    isKm ? 'ឧ. ABA Ref #123456 ឬ ឈ្មោះអ្នកផ្ញើ' : 'e.g. ABA Ref #123456'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded-lg bg-white focus:outline-none focus:border-amber-600"
                />
              </div>

              <button
                type="submit"
                disabled={!receiptPreview || compressingReceipt}
                className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isKm
                    ? !receiptPreview
                      ? 'សូមថត ឬជ្រើសរូបវិក្កយបត្រជាមុនសិន'
                      : 'ផ្ញើវិក្កយបត្រ & បន្តទៅរើសគណនី Google'
                    : !receiptPreview
                      ? 'Attach Receipt Photo First'
                      : 'Submit Receipt & Continue to Sign In'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Stage 3: Google Account Sign-In (unlocked after plan selection & receipt submission for Paid) */}
      {stage === 'login' && (
        <div className="max-w-md mx-auto bg-white border border-[#D4DCD0] rounded-xl p-6 text-center shadow-sm space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#EBF5E3] text-[#245308] flex items-center justify-center">
            {isDirectAdminLogin ? (
              <Shield className="w-7 h-7" />
            ) : (
              <MailCheck className="w-7 h-7" />
            )}
          </div>

          <h3 className="font-display font-bold text-lg sm:text-xl text-[#181C16]">
            {isDirectAdminLogin
              ? isKm
                ? 'ចូលគណនី Google (Admin / User ចាស់)'
                : 'Sign in with Google (Admin / Existing User)'
              : isKm
                ? 'ជ្រើសរើសគណនី Google ដើម្បីចូល'
                : 'Choose Google Account to Sign In'}
          </h3>

          {!isDirectAdminLogin && confirmedDraft && (
            <div
              className={`text-xs rounded-lg px-3 py-2 border font-semibold ${
                confirmedDraft.plan === 'pro'
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-[#F2F8EE] border-[#C6D1BD] text-[#245308]'
              }`}
            >
              {confirmedDraft.plan === 'pro' ? (
                <>
                  {isKm
                    ? `✓ បានបញ្ជាក់ការបង់ប្រាក់ Pro ($${billingConfig.priceUsd}/១ ឆ្នាំ)`
                    : `✓ Pro ($${billingConfig.priceUsd}/yr) receipt submitted`}
                  {confirmedDraft.paymentRef ? ` • ${confirmedDraft.paymentRef}` : ''}
                </>
              ) : isKm ? (
                '✓ បានជ្រើសរើសគម្រោង Free (7 កម្មវិធី)'
              ) : (
                '✓ Free Plan selected (7 tools)'
              )}
            </div>
          )}

          <p className="text-sm text-[#4C5744] leading-relaxed">
            {isDirectAdminLogin
              ? isKm
                ? 'ចូលដោយគណនី Google របស់ Admin ឬគណនីដែលបាន Approve រួចហើយ។'
                : 'Sign in with your Admin or previously approved Google account.'
              : isKm
                ? 'ចុចប៊ូតុងខាងក្រោមដើម្បីរើសគណនី Google របស់អ្នក។ ក្រោយពេលចូលរួច សំណើរបស់អ្នកនឹងផ្ញើទៅ Admin ដើម្បី Approve ភ្លាមៗ!'
                : 'Click below to pick your Google account. Your selected plan will be sent to the Admin for approval automatically!'}
          </p>

          <button
            type="button"
            onClick={onSignIn}
            disabled={authBusy}
            className="w-full py-3 px-4 rounded-xl bg-[#245308] hover:bg-[#1B3F06] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow cursor-pointer transition-colors"
          >
            <UserCheck className="w-4 h-4" />
            <span>
              {authBusy
                ? isKm
                  ? 'កំពុងភ្ជាប់...'
                  : 'Signing in...'
                : isKm
                  ? 'ចូលដោយគណនី Google'
                  : 'Continue with Google'}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => setStage('choose')}
              className="text-xs font-semibold text-[#4C5744] hover:text-[#245308] inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isKm ? 'ត្រឡប់ទៅរើសគម្រោង' : 'Change Plan'}</span>
            </button>
            {receiptPreview && confirmedDraft?.plan === 'pro' && (
              <span className="text-[11px] font-semibold text-emerald-700">
                {isKm ? '✓ រូបវិក្កយបត្រភ្ជាប់រួច' : '✓ Receipt attached'}
              </span>
            )}
          </div>

          {showStudentHints && (
            <div className="pt-3 border-t border-[#E6ECE2] text-left text-xs text-[#4C5744] space-y-1">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#245308] shrink-0 mt-0.5" />
                <span>
                  {isKm
                    ? 'សិស្សបើក Link / ស្កេន QR ចូលលេងបានភ្លាម មិនបាច់ Login ទេ'
                    : 'Students can open shared links and QR codes with no login required.'}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirmation popup right after submitting receipt (before Google Sign-In) */}
      {showReceiptPopup && (
        <div
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border-2 border-emerald-500 rounded-2xl shadow-2xl overflow-hidden">
            <div className="bg-emerald-700 text-white px-5 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-7 h-7 shrink-0" />
                <div>
                  <h3 className="font-display font-bold text-base leading-tight">
                    {isKm ? 'បានបញ្ជាក់ការបង់ប្រាក់ & វិក្កយបត្រ!' : 'Receipt Confirmed!'}
                  </h3>
                  <p className="text-[11px] text-emerald-100">
                    Pro • ${billingConfig.priceUsd} / 1 {isKm ? 'ឆ្នាំ' : 'Year'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowReceiptPopup(false);
                  setStage('login');
                }}
                className="p-1 rounded hover:bg-white/20 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-[#2B3326] leading-relaxed">
                {isKm
                  ? `សូមអរគុណ! ការបង់ប្រាក់ $${billingConfig.priceUsd} / ១ ឆ្នាំ និងវិក្កយបត្ររបស់អ្នកត្រូវបានកត់ត្រារួចហើយ។ សូមចុចប៊ូតុងខាងក្រោមដើម្បីជ្រើសរើសគណនី Google ចូល ហើយរង់ចាំ Admin Approve!`
                  : `Thank you! Your $${billingConfig.priceUsd}/year payment & receipt are recorded. Now continue to choose your Google account and wait for Admin approval!`}
              </p>

              <div className="flex flex-wrap gap-2">
                <a
                  href={buildAdminMailtoHref(reqInfo)}
                  className="flex-1 py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{isKm ? 'ផ្ញើវិក្កយបត្រតាម Email' : 'Email Receipt'}</span>
                </a>
                {telegramHref ? (
                  <a
                    href={telegramHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Telegram</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        'rcpt',
                        buildApprovalRequestMessage(reqInfo),
                        'បានចម្លងសារបញ្ជាក់បង់ប្រាក់!',
                        'Message copied!'
                      )
                    }
                    className="flex-1 py-2 px-3 rounded-lg border border-[#C6D1BD] bg-[#F7FAF4] text-[#245308] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{isKm ? 'ចម្លងសារ Telegram' : 'Copy Message'}</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowReceiptPopup(false);
                  setStage('login');
                }}
                className="w-full py-3 rounded-xl bg-[#245308] hover:bg-[#1B3F06] text-white text-sm font-bold cursor-pointer"
              >
                {isKm ? 'បន្តទៅជ្រើសរើសគណនី Google →' : 'Continue to Google Sign-In →'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
