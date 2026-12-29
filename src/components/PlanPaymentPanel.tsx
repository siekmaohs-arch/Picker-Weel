import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ImagePlus,
  Lock,
  Mail,
  QrCode,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { compressReceiptImage } from '../utils/receiptCompress';
import {
  BillingConfig,
  FREE_FEATURE_LABELS,
  ORIGINAL_PRO_PRICE_USD,
  PRO_FEATURE_LABELS,
  SubscriptionPlan,
} from '../data/plans';
import {
  buildAdminMailtoHref,
  buildApprovalRequestMessage,
  copyTextSafely,
} from '../utils/adminNotify';
import { INITIAL_ADMIN_EMAIL } from '../lib/firebase';

interface PlanPaymentPanelProps {
  language: 'km' | 'en';
  billingConfig: BillingConfig;
  userEmail: string;
  userName: string;
  userSchool?: string;
  userNote?: string;
  initialPlan?: SubscriptionPlan;
  initialPaymentRef?: string;
  paymentAlreadySubmitted?: boolean;
  isPro?: boolean;
  compact?: boolean;
  onSubmitPlan: (input: {
    requestedPlan: SubscriptionPlan;
    paymentRef?: string;
    receiptDataUrl?: string;
  }) => Promise<boolean>;
  onNotify: (msg: string) => void;
  onAfterConfirm?: () => void;
}

export const PlanPaymentPanel: React.FC<PlanPaymentPanelProps> = ({
  language,
  billingConfig,
  userEmail,
  userName,
  userSchool,
  userNote,
  initialPlan = 'free',
  initialPaymentRef = '',
  paymentAlreadySubmitted = false,
  isPro = false,
  compact = false,
  onSubmitPlan,
  onNotify,
  onAfterConfirm,
}) => {
  const isKm = language === 'km';
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan>(initialPlan);
  const [paymentRef, setPaymentRef] = useState(initialPaymentRef);
  const [receiptName, setReceiptName] = useState('');
  const [receiptPreview, setReceiptPreview] = useState('');
  const [compressingReceipt, setCompressingReceipt] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmPopup, setConfirmPopup] = useState<{
    plan: SubscriptionPlan;
    ref: string;
    timeLabel: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedPlan(initialPlan);
  }, [initialPlan]);

  useEffect(() => {
    if (initialPaymentRef) setPaymentRef(initialPaymentRef);
  }, [initialPaymentRef]);

  useEffect(() => {
    if (billingConfig.qrImageUrl) {
      setQrDataUrl('');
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
    billingConfig.qrImageUrl,
    billingConfig.khqrPayload,
    billingConfig.contactTelegram,
    billingConfig.bankName,
    billingConfig.accountName,
    billingConfig.accountNumber,
    billingConfig.priceUsd,
    billingConfig.durationMonths,
  ]);

  const handleCopy = async (key: string, text: string, successKm: string, successEn: string) => {
    const ok = await copyTextSafely(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
      onNotify(isKm ? successKm : successEn);
    }
  };

  const handleConfirmFree = async () => {
    setSubmitting(true);
    try {
      const ok = await onSubmitPlan({ requestedPlan: 'free' });
      if (ok) {
        onNotify(
          isKm
            ? 'បានជ្រើសរើសគម្រោង Free រួចរាល់!'
            : 'Free plan selected!'
        );
        onAfterConfirm?.();
      }
    } finally {
      setSubmitting(false);
    }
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
      onNotify(isKm ? 'បានភ្ជាប់រូបវិក្កយបត្ររួចរាល់!' : 'Receipt photo attached!');
    } catch {
      onNotify(
        isKm
          ? 'មិនអាចអានរូបភាពនេះបានទេ សូមថត ឬជ្រើសរូបផ្សេង'
          : 'Could not process this image.'
      );
    } finally {
      setCompressingReceipt(false);
    }
  };

  const handleConfirmPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptPreview) {
      onNotify(
        isKm
          ? 'សូមថត ឬភ្ជាប់រូបវិក្កយបត្របង់ប្រាក់ជាមុនសិន!'
          : 'Please take or attach a photo of your payment receipt first!'
      );
      return;
    }
    setSubmitting(true);
    try {
      const cleanRef = paymentRef.trim();
      const combinedRef =
        cleanRef && receiptName
          ? `${cleanRef} | ${receiptName}`.slice(0, 100)
          : (cleanRef || `Receipt: ${receiptName || 'photo'}`).slice(0, 100);
      const ok = await onSubmitPlan({
        requestedPlan: 'pro',
        paymentRef: combinedRef,
        receiptDataUrl: receiptPreview,
      });
      if (ok) {
        const nowStr = new Date().toLocaleString([], {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        setConfirmPopup({
          plan: 'pro',
          ref: combinedRef,
          timeLabel: nowStr,
        });
        onNotify(
          isKm
            ? `បានផ្ញើវិក្កយបត្របង់ប្រាក់ $${billingConfig.priceUsd}/ឆ្នាំ ទៅ Admin រួចហើយ!`
            : `Payment receipt for $${billingConfig.priceUsd}/yr sent to Admin!`
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const telegramHref = (() => {
    const raw = billingConfig.contactTelegram.trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://t.me/${raw.replace(/^@/, '')}`;
  })();

  const reqInfo = {
    displayName: userName,
    email: userEmail,
    school: userSchool,
    note: userNote,
    plan: 'pro' as const,
    paymentRef: confirmPopup?.ref ?? paymentRef,
    priceUsd: billingConfig.priceUsd,
    isKm,
  };

  return (
    <div className="space-y-4">
      {/* 2 Plan Comparison Cards */}
      <div className={`grid ${compact ? 'sm:grid-cols-2' : 'md:grid-cols-2'} gap-3`}>
        {/* Plan 1: FREE */}
        <button
          type="button"
          onClick={() => setSelectedPlan('free')}
          className={`text-left rounded-xl border-2 p-4 transition-all cursor-pointer flex flex-col justify-between ${
            selectedPlan === 'free'
              ? 'border-[#245308] bg-[#F2F8EE] shadow-md'
              : 'border-[#D4DCD0] bg-white hover:border-[#9EB094]'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wide text-[#245308] bg-[#E2EFDA] px-2 py-0.5 rounded">
                {isKm ? 'គម្រោងទី ១ • FREE' : 'Plan 1 • FREE'}
              </span>
              <span className="text-xl font-extrabold font-mono-num text-[#181C16]">$0</span>
            </div>
            <h4 className="font-display font-bold text-base text-[#181C16]">
              {isKm ? 'ចុះឈ្មោះប្រើឥតគិតថ្លៃ' : 'Free Plan'}
            </h4>
            <p className="text-xs text-[#596452] mt-0.5">
              {isKm
                ? 'ប្រើបានកម្មវិធីសំខាន់ទាំង ៧ ដូចខាងក្រោម៖'
                : 'Includes these 7 core classroom tools:'}
            </p>
            <ul className="mt-3 space-y-1.5">
              {FREE_FEATURE_LABELS.map((item) => (
                <li key={item.id} className="flex items-start gap-1.5 text-xs text-[#2B3326]">
                  <Check className="w-3.5 h-3.5 text-[#245308] shrink-0 mt-0.5" />
                  <span>{isKm ? item.labelKm : item.labelEn}</span>
                </li>
              ))}
            </ul>
          </div>
          <div
            className={`mt-4 pt-2.5 border-t border-[#DDE6D6] text-xs font-bold flex items-center justify-between ${
              selectedPlan === 'free' ? 'text-[#245308]' : 'text-[#596452]'
            }`}
          >
            <span>
              {selectedPlan === 'free'
                ? isKm
                  ? '✓ កំពុងជ្រើសរើស Free'
                  : '✓ Selected Free'
                : isKm
                  ? 'ចុចជ្រើសរើស Free'
                  : 'Choose Free'}
            </span>
          </div>
        </button>

        {/* Plan 2: PAID DISCOUNTED $8 / 1 YEAR (was $15) */}
        <button
          type="button"
          onClick={() => setSelectedPlan('pro')}
          className={`text-left rounded-xl border-2 p-4 transition-all cursor-pointer flex flex-col justify-between relative overflow-hidden ${
            selectedPlan === 'pro'
              ? 'border-amber-600 bg-amber-50/90 shadow-md'
              : 'border-amber-300 bg-gradient-to-b from-amber-50/40 to-white hover:border-amber-500'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-extrabold uppercase tracking-wide text-amber-950 bg-amber-300 px-2 py-0.5 rounded inline-flex items-center gap-1">
                  <Crown className="w-3 h-3" />
                  {isKm ? 'គម្រោងទី ២ • PRO ពេញ' : 'Plan 2 • PRO FULL'}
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
                <span className="text-xl font-extrabold font-mono-num text-red-700">
                  ${billingConfig.priceUsd}
                </span>
                <span className="block text-[10px] font-bold text-amber-800 mt-0.5">
                  /{isKm ? '១ ឆ្នាំ' : '1 year'}
                </span>
              </div>
            </div>
            <h4 className="font-display font-bold text-base text-[#181C16]">
              {isKm
                ? `បង់ថ្លៃ $${billingConfig.priceUsd} / ១ ឆ្នាំ (ប្រើបានគ្រប់កម្មវិធី)`
                : `Paid $${billingConfig.priceUsd} / 1 Year (All Tools)`}
            </h4>
            <p className="text-xs text-amber-900 mt-0.5 font-semibold">
              {isKm
                ? 'រួមទាំង Free ទាំង ៧ + ដោះសោកម្មវិធីបន្ថែមទាំងអស់៖'
                : 'Includes all 7 Free tools + unlocks everything:'}
            </p>
            <ul className="mt-3 space-y-1.5">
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
            {billingConfig.proBonusText && (
              <div className="mt-2.5 bg-amber-100/90 border border-amber-300 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-amber-950">
                {billingConfig.proBonusText}
              </div>
            )}
          </div>
          <div
            className={`mt-4 pt-2.5 border-t border-amber-200 text-xs font-bold flex items-center justify-between ${
              selectedPlan === 'pro' ? 'text-amber-900' : 'text-amber-800'
            }`}
          >
            <span>
              {isPro
                ? isKm
                  ? '✓ អ្នកមានគម្រោង Pro រួចហើយ'
                  : '✓ Active Pro Plan'
                : selectedPlan === 'pro'
                  ? isKm
                    ? `✓ កំពុងជ្រើសរើស Pro ($${billingConfig.priceUsd}/ឆ្នាំ)`
                    : `✓ Selected Pro ($${billingConfig.priceUsd}/year)`
                  : isKm
                    ? `ចុចជ្រើសរើស Pro ($${billingConfig.priceUsd}/ឆ្នាំ)`
                    : `Upgrade to Pro ($${billingConfig.priceUsd}/year)`}
            </span>
          </div>
        </button>
      </div>

      {/* Selected Free confirmation button */}
      {selectedPlan === 'free' && !isPro && (
        <div className="bg-white border border-[#C6D1BD] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#4C5744] max-w-md leading-relaxed">
            {isKm
              ? `អ្នកអាចចាប់ផ្ដើមប្រើ Free ជាមួយកម្មវិធីទាំង ៧ (Fishing, Color Reading, Stopwatch, Card Flip, Menti Poll, Picker Wheel, Divide Teams) ហើយអាចដំឡើងទៅ Pro $${billingConfig.priceUsd}/ឆ្នាំ (បញ្ចុះពី $${ORIGINAL_PRO_PRICE_USD}) ពេលក្រោយបានគ្រប់ពេល។`
              : `Start free with the 7 core tools and upgrade to Pro ($${billingConfig.priceUsd}/year, was $${ORIGINAL_PRO_PRICE_USD}) anytime.`}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirmFree()}
            className="px-4 py-2.5 rounded-lg bg-[#245308] hover:bg-[#1B3F06] text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
          >
            {submitting
              ? isKm
                ? 'កំពុងរក្សាទុក...'
                : 'Saving...'
              : isKm
                ? 'ជ្រើសរើសគម្រោង Free'
                : 'Continue with Free'}
          </button>
        </div>
      )}

      {/* Selected Pro KHQR Payment & Post-Scan Confirmation */}
      {selectedPlan === 'pro' && !isPro && (
        <form
          onSubmit={handleConfirmPaid}
          className="bg-white border-2 border-amber-400 rounded-xl p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="font-display font-bold text-base text-[#181C16] flex items-center gap-1.5">
                <QrCode className="w-5 h-5 text-amber-700" />
                <span>
                  {isKm
                    ? `ស្គែនបង់ប្រាក់ $${billingConfig.priceUsd} / ១ ឆ្នាំ (KHQR)`
                    : `Scan to Pay $${billingConfig.priceUsd} / 1 Year (KHQR)`}
                </span>
              </h4>
              <p className="text-xs text-[#596452] mt-0.5">
                {isKm
                  ? 'ស្គែន QR ខាងក្រោមដើម្បីបង់ប្រាក់ រួចចុចប៊ូតុង "ខ្ញុំបានស្គែនបង់ប្រាក់រួចហើយ" ដើម្បីឱ្យលោតសារបញ្ជាក់ និងជូនដំណឹង Admin។'
                  : 'Scan the QR below to pay, then click "I have scanned & paid" to trigger your confirmation popup and alert Admin.'}
              </p>
            </div>
            {paymentAlreadySubmitted && (
              <span className="px-2.5 py-1 rounded-full bg-amber-100 border border-amber-400 text-amber-950 text-[11px] font-bold">
                {isKm ? 'កំពុងរង់ចាំ Admin ផ្ទៀងផ្ទាត់' : 'Payment awaiting verification'}
              </span>
            )}
          </div>

          <div className="grid sm:grid-cols-[190px_1fr] gap-4 items-center">
            {/* QR Code Display */}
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
                    <Lock className="w-5 h-5 mr-1" /> QR
                  </div>
                )}
              </div>
              <div className="text-[10px] text-[#596452] font-semibold mt-1.5 text-center truncate max-w-full">
                {billingConfig.bankName || 'ABA Bank / KHQR'}
              </div>
            </div>

            {/* Bank Account Details & Payment Reference Form */}
            <div className="space-y-3">
              <div className="bg-[#FFFBEB] border border-amber-200 rounded-lg p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B5B3E]">{isKm ? 'ធនាគារ៖' : 'Bank:'}</span>
                  <span className="font-bold text-[#181C16]">
                    {billingConfig.bankName || 'ABA Bank / KHQR'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B5B3E]">{isKm ? 'ឈ្មោះគណនី៖' : 'Account Name:'}</span>
                  <span className="font-bold text-[#181C16]">
                    {billingConfig.accountName || 'SmartClass KH Admin'}
                  </span>
                </div>
                {billingConfig.accountNumber && (
                  <div className="flex items-center justify-between gap-2">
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
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-200">
                  <span className="text-[#6B5B3E]">{isKm ? 'តម្លៃបញ្ចុះហើយ៖' : 'Promo Price:'}</span>
                  <span className="font-extrabold font-mono-num text-red-700">
                    {billingConfig.priceUsd < ORIGINAL_PRO_PRICE_USD && (
                      <span className="text-[#7A7060] line-through mr-1.5">
                        ${ORIGINAL_PRO_PRICE_USD}
                      </span>
                    )}
                    ${billingConfig.priceUsd}.00 / {billingConfig.durationMonths}{' '}
                    {isKm ? 'ខែ (១ ឆ្នាំ)' : 'months'}
                  </span>
                </div>
              </div>

              {/* Receipt photo capture / upload (REQUIRED) */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#2B3326]">
                  {isKm
                    ? 'ថត ឬភ្ជាប់រូបវិក្កយបត្របង់ប្រាក់ (ចាំបាច់) *'
                    : 'Take or Attach Payment Receipt Photo (Required) *'}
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
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Camera className="w-3.5 h-3.5" />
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
                    className="px-3 py-1.5 rounded-lg border-2 border-dashed border-amber-500 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{isKm ? 'ជ្រើសរូប Screenshot' : 'Upload Image'}</span>
                  </button>
                </div>
                {receiptPreview ? (
                  <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-300 rounded-lg p-2">
                    <img
                      src={receiptPreview}
                      alt="Receipt preview"
                      className="w-12 h-12 rounded object-cover border border-emerald-400 shrink-0"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="font-bold text-emerald-800">
                        {isKm ? '✓ បានភ្ជាប់រូបវិក្កយបត្រ' : '✓ Receipt attached'}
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
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-red-700 font-semibold">
                    {isKm
                      ? '* តម្រូវឱ្យថត ឬភ្ជាប់រូបវិក្កយបត្រជាមុនសិន'
                      : '* Receipt photo is required'}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#2B3326] mb-1">
                  {isKm
                    ? 'លេខយោងបង់ប្រាក់ / ឈ្មោះអ្នកផ្ញើ (ស្រេចចិត្ត)'
                    : 'Transaction ref / sender name (optional)'}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder={
                    isKm
                      ? 'ឧ. ABA • លេខកន្ទុយ 1234 ឬ ឈ្មោះអ្នកបង់'
                      : 'e.g. ABA Ref #1234 or payer name'
                  }
                  className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded-lg bg-white focus:outline-none focus:border-amber-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={submitting || !receiptPreview || compressingReceipt}
                  className="flex-1 min-w-[210px] py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {submitting
                      ? isKm
                        ? 'កំពុងផ្ញើការបញ្ជាក់...'
                        : 'Submitting...'
                      : !receiptPreview
                        ? isKm
                          ? 'សូមថត ឬជ្រើសរូបវិក្កយបត្រជាមុន'
                          : 'Attach Receipt Photo First'
                        : isKm
                          ? 'ខ្ញុំបានស្គែនបង់ប្រាក់រួចហើយ'
                          : 'I Have Scanned & Paid'}
                  </span>
                </button>
                {telegramHref && (
                  <a
                    href={telegramHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-3 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 font-bold text-xs inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Telegram</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Post-Scan Payment Confirmation Popup Modal */}
      {confirmPopup && (
        <div
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Payment confirmation"
        >
          <div className="w-full max-w-md bg-white border-2 border-emerald-500 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-emerald-700 text-white px-5 py-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-7 h-7 shrink-0" />
                <div>
                  <h3 className="font-display font-bold text-base leading-tight">
                    {isKm ? 'បញ្ជាក់ការបង់ប្រាក់ជោគជ័យ!' : 'Payment Confirmation Sent!'}
                  </h3>
                  <p className="text-[11px] text-emerald-100">
                    SmartClass KH Pro • ${billingConfig.priceUsd} / 1 Year
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConfirmPopup(null);
                  onAfterConfirm?.();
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
                  ? `សូមអរគុណ! ប្រព័ន្ធបានកត់ត្រាការបញ្ជាក់បង់ប្រាក់ $${billingConfig.priceUsd} / ១ ឆ្នាំ របស់អ្នក និងបានជូនដំណឹងទៅ Admin ភ្លាមៗហើយ។ ក្រោយពេល Admin ផ្ទៀងផ្ទាត់រួច គណនីរបស់អ្នកនឹងបើកប្រើបានគ្រប់កម្មវិធីទាំងអស់ដោយស្វ័យប្រវត្តិ!`
                  : `Thank you! Your $${billingConfig.priceUsd}/year payment confirmation has been recorded and sent to the Admin live. Once verified, all Pro tools will unlock automatically!`}
              </p>

              <div className="bg-[#F4FAF0] border border-emerald-200 rounded-xl p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-[#596452]">{isKm ? 'គណនី៖' : 'Account:'}</span>
                  <span className="font-bold text-[#181C16] truncate">{userEmail}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#596452]">{isKm ? 'គម្រោង៖' : 'Plan:'}</span>
                  <span className="font-bold text-amber-800">
                    Pro (${billingConfig.priceUsd} / 1 {isKm ? 'ឆ្នាំ' : 'year'})
                  </span>
                </div>
                {confirmPopup.ref && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#596452]">{isKm ? 'លេខយោង៖' : 'Ref:'}</span>
                    <span className="font-mono-num font-bold text-[#245308]">
                      {confirmPopup.ref}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-[#596452]">{isKm ? 'ពេលវេលា៖' : 'Time:'}</span>
                  <span className="font-semibold text-[#2B3326]">{confirmPopup.timeLabel}</span>
                </div>
                <div className="pt-1.5 border-t border-emerald-200 text-emerald-800 font-bold flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isKm
                      ? 'ថែមសិទ្ធិបើកប្រើកម្មវិធីទាំងមូលរហូតដល់ 5 ឧបករណ៍'
                      : 'Includes full-app bonus access up to 5 devices'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={buildAdminMailtoHref(reqInfo)}
                  className="flex-1 py-2.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{isKm ? 'ផ្ញើ Email ជូន Admin' : 'Email Receipt'}</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      'popupMsg',
                      buildApprovalRequestMessage(reqInfo),
                      'បានចម្លងសារបញ្ជាក់បង់ប្រាក់!',
                      'Confirmation message copied!'
                    )
                  }
                  className="flex-1 py-2.5 px-3 rounded-lg border border-[#C6D1BD] bg-[#F7FAF4] hover:bg-[#EBF3E5] text-[#245308] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedKey === 'popupMsg' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{isKm ? 'ចម្លងសារ Telegram' : 'Copy Telegram Msg'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setConfirmPopup(null);
                  onAfterConfirm?.();
                }}
                className="w-full py-2.5 rounded-xl bg-[#245308] hover:bg-[#1B3F06] text-white text-sm font-bold cursor-pointer"
              >
                {isKm ? 'យល់ព្រម / បិទផ្ទាំង' : 'OK, Got It'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
