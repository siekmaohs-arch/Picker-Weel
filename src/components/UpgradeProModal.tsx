import React from 'react';
import { Crown, X } from 'lucide-react';
import { BillingConfig, SubscriptionPlan } from '../data/plans';
import { PlanPaymentPanel } from './PlanPaymentPanel';

interface UpgradeProModalProps {
  open: boolean;
  language: 'km' | 'en';
  lockedToolName?: string;
  billingConfig: BillingConfig;
  userEmail: string;
  userName: string;
  userSchool?: string;
  userNote?: string;
  initialPaymentRef?: string;
  paymentAlreadySubmitted?: boolean;
  isPro?: boolean;
  onClose: () => void;
  onSubmitPlan: (input: {
    requestedPlan: SubscriptionPlan;
    paymentRef?: string;
    receiptDataUrl?: string;
  }) => Promise<boolean>;
  onNotify: (msg: string) => void;
}

export const UpgradeProModal: React.FC<UpgradeProModalProps> = ({
  open,
  language,
  lockedToolName,
  billingConfig,
  userEmail,
  userName,
  userSchool,
  userNote,
  initialPaymentRef,
  paymentAlreadySubmitted,
  isPro,
  onClose,
  onSubmitPlan,
  onNotify,
}) => {
  if (!open) return null;
  const isKm = language === 'km';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#182810]/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade to SmartClass KH Pro"
    >
      <div className="w-full max-w-3xl max-h-[92vh] bg-[#F7FAF4] border border-[#C6D1BD] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="bg-amber-600 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg leading-tight truncate">
                {isKm
                  ? `ដំឡើងទៅ Pro ($${billingConfig.priceUsd} / ១ ឆ្នាំ)`
                  : `Upgrade to Pro ($${billingConfig.priceUsd} / 1 Year)`}
              </h2>
              <p className="text-xs text-amber-100 truncate">
                {lockedToolName
                  ? isKm
                    ? `កម្មវិធី "${lockedToolName}" សម្រាប់តែគម្រោងបង់ថ្លៃ Pro ប៉ុណ្ណោះ`
                    : `"${lockedToolName}" is included in the Pro plan`
                  : isKm
                    ? 'ប្រើបានគ្រប់កម្មវិធីទាំងអស់ក្នុង SmartClass KH'
                    : 'Unlock every tool in SmartClass KH'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/20 text-white cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto">
          <PlanPaymentPanel
            language={language}
            billingConfig={billingConfig}
            userEmail={userEmail}
            userName={userName}
            userSchool={userSchool}
            userNote={userNote}
            initialPlan="pro"
            initialPaymentRef={initialPaymentRef}
            paymentAlreadySubmitted={paymentAlreadySubmitted}
            isPro={isPro}
            compact
            onSubmitPlan={onSubmitPlan}
            onNotify={onNotify}
            onAfterConfirm={onClose}
          />
        </div>
      </div>
    </div>
  );
};
