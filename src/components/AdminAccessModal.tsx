import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  Eye,
  Link2,
  LogOut,
  Mail,
  Pencil,
  Plus,
  QrCode,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { AppLanguage } from '../types/wheel';
import { INITIAL_ADMIN_EMAIL } from '../lib/firebase';
import type {
  LogSharedLinkInput,
  ShareableTool,
  SharedLinkRecord,
  UserApprovalStatus,
  UserProfileRecord,
  UserRole,
} from '../hooks/useUserAccess';
import {
  BrowserNotifyPermission,
  buildAdminMailtoHref,
  buildApprovalRequestMessage,
  copyTextSafely,
} from '../utils/adminNotify';
import {
  BillingConfig,
  DEFAULT_BILLING_CONFIG,
  ORIGINAL_PRO_PRICE_USD,
  PaymentStatus,
  SubscriptionPlan,
} from '../data/plans';
import { PreLoginPlanGate } from './PreLoginPlanGate';

const STORAGE_PUBLIC_URL_KEY = 'pw_menti_public_url_v1';

interface AdminAccessModalProps {
  open: boolean;
  language: AppLanguage;
  user: User | null;
  profile: UserProfileRecord | null;
  profileLoading: boolean;
  authBusy: boolean;
  accessError: string | null;
  isAdmin: boolean;
  isApproved: boolean;
  isPro?: boolean;
  billingConfig?: BillingConfig;
  isPending: boolean;
  isRejected: boolean;
  allUsers: UserProfileRecord[];
  sharedLinks: SharedLinkRecord[];
  onClose: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateOwnProfile: (updates: {
    displayName?: string;
    school?: string;
    note?: string;
  }) => Promise<boolean>;
  onAdminUpdateUser: (
    targetUid: string,
    updates: {
      role?: UserRole;
      status?: UserApprovalStatus;
      plan?: SubscriptionPlan;
      paymentStatus?: PaymentStatus;
      durationMonths?: number;
      maxDevices?: number;
      note?: string;
    }
  ) => Promise<boolean>;
  onAdminSaveBillingConfig?: (next: BillingConfig) => Promise<boolean>;
  onOpenUpgradePro?: () => void;
  onAdminDeleteUser: (targetUid: string) => Promise<boolean>;
  onLogSharedLink: (input: LogSharedLinkInput) => Promise<string | null>;
  onToggleSharedLinkActive: (linkId: string, nextActive: boolean) => Promise<boolean>;
  onDeleteSharedLink: (linkId: string) => Promise<boolean>;
  notificationPermission?: BrowserNotifyPermission;
  onEnableBrowserNotifications?: () => Promise<BrowserNotifyPermission>;
  onNotify: (msg: string) => void;
}

const TOOL_META: Record<
  ShareableTool,
  { label: string; labelKm: string; queryKey: string; badgeClass: string }
> = {
  wayground: {
    label: 'Wayground',
    labelKm: 'Wayground',
    queryKey: 'wayground',
    badgeClass: 'bg-[#FFF0F8] text-[#B80D70] border-[#F3B8D9]',
  },
  baamboozle: {
    label: 'Baamboozle',
    labelKm: 'Baamboozle',
    queryKey: 'baamboozle',
    badgeClass: 'bg-[#FFF8D6] text-[#5B21B6] border-[#EAD062]',
  },
  kahoot: {
    label: 'Kahoot!',
    labelKm: 'Kahoot!',
    queryKey: 'kahoot',
    badgeClass: 'bg-[#F5F0FF] text-[#46178F] border-[#C9B3EC]',
  },
  menti: {
    label: 'Menti Poll',
    labelKm: 'ស្ទង់មតិ Menti',
    queryKey: 'poll',
    badgeClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]',
  },
  forms: {
    label: 'Google Form',
    labelKm: 'Google Form',
    queryKey: 'form',
    badgeClass: 'bg-[#EBF2E8] text-[#1F6E0A] border-[#A7C79E]',
  },
};

function formatDate(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  try {
    return ts.toDate().toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function buildStudentUrl(baseRaw: string, tool: ShareableTool, code: string): string {
  let base = '';
  const trimmed = baseRaw.trim();
  if (trimmed) {
    try {
      const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        parsed.search = '';
        parsed.hash = '';
        base = parsed.toString();
      }
    } catch {
      base = '';
    }
  }
  if (!base && typeof window !== 'undefined') {
    base = `${window.location.origin}${window.location.pathname}`;
  }
  if (!base) return '';
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}${TOOL_META[tool].queryKey}=${encodeURIComponent(code.trim())}`;
}

export const AdminAccessModal: React.FC<AdminAccessModalProps> = ({
  open,
  language,
  user,
  profile,
  profileLoading,
  authBusy,
  accessError,
  isAdmin,
  isApproved,
  isPro = false,
  billingConfig = DEFAULT_BILLING_CONFIG,
  isPending,
  isRejected,
  allUsers,
  sharedLinks,
  onClose,
  onSignIn,
  onSignOut,
  onUpdateOwnProfile,
  onAdminUpdateUser,
  onAdminSaveBillingConfig,
  onOpenUpgradePro,
  onAdminDeleteUser,
  onLogSharedLink,
  onToggleSharedLinkActive,
  onDeleteSharedLink,
  notificationPermission = 'default',
  onEnableBrowserNotifications,
  onNotify,
}) => {
  const isKm = language === 'km';
  const [activeTab, setActiveTab] = useState<'users' | 'links' | 'share' | 'billing'>('users');
  const [billingDraft, setBillingDraft] = useState<BillingConfig>(billingConfig);
  const [savingBilling, setSavingBilling] = useState(false);
  const [userFilter, setUserFilter] = useState<'all' | UserApprovalStatus>('all');
  const [toolFilter, setToolFilter] = useState<'all' | ShareableTool>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Editable profile details
  const [editName, setEditName] = useState('');
  const [editSchool, setEditSchool] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [showProfileEditor, setShowProfileEditor] = useState(false);

  // Quick Share form state
  const [shareTool, setShareTool] = useState<ShareableTool>('wayground');
  const [shareTitle, setShareTitle] = useState('');
  const [shareCode, setShareCode] = useState('');
  const [publicBaseUrl, setPublicBaseUrl] = useState('');
  const [submittingLink, setSubmittingLink] = useState(false);

  // QR preview modal inside panel
  const [qrTarget, setQrTarget] = useState<{ title: string; code: string; url: string } | null>(null);
  const [qrImage, setQrImage] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [receiptLightbox, setReceiptLightbox] = useState<{
    uid: string;
    name: string;
    email: string;
    ref?: string;
    src: string;
    canApprovePro: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    if (isAdmin) {
      setActiveTab((prev) =>
        prev === 'users' || prev === 'links' || prev === 'share' || prev === 'billing'
          ? prev
          : 'users'
      );
    } else {
      setActiveTab('share');
    }
    setBillingDraft(billingConfig);
    try {
      setPublicBaseUrl(localStorage.getItem(STORAGE_PUBLIC_URL_KEY) || '');
    } catch {
      // ignore
    }
  }, [open, isAdmin, billingConfig]);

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

  useEffect(() => {
    if (!qrTarget) {
      setQrImage('');
      return;
    }
    QRCode.toDataURL(qrTarget.url, {
      width: 360,
      margin: 2,
      color: { dark: '#181C16', light: '#FFFFFF' },
    })
      .then(setQrImage)
      .catch(() => setQrImage(''));
  }, [qrTarget]);

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (userFilter !== 'all' && u.status !== userFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.school || '').toLowerCase().includes(q)
      );
    });
  }, [allUsers, userFilter, searchTerm]);

  const filteredLinks = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sharedLinks.filter((l) => {
      if (toolFilter !== 'all' && l.tool !== toolFilter) return false;
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        l.ownerName.toLowerCase().includes(q) ||
        l.ownerEmail.toLowerCase().includes(q)
      );
    });
  }, [sharedLinks, toolFilter, searchTerm]);

  const stats = useMemo(() => {
    const pending = allUsers.filter((u) => u.status === 'pending').length;
    const approved = allUsers.filter((u) => u.status === 'approved').length;
    const activeLinks = sharedLinks.filter((l) => l.isActive).length;
    return {
      totalUsers: allUsers.length,
      pending,
      approved,
      activeLinks,
      totalLinks: sharedLinks.length,
    };
  }, [allUsers, sharedLinks]);

  if (!open) return null;

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedId(id);
        onNotify(isKm ? 'បានចម្លង Link រួចរាល់!' : 'Link copied!');
        setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
      })
      .catch(() => {
        onNotify(isKm ? 'មិនអាចចម្លងបានទេ' : 'Copy failed');
      });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const ok = await onUpdateOwnProfile({
        displayName: editName,
        school: editSchool,
        note: editNote,
      });
      if (ok) {
        setShowProfileEditor(false);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateSharedLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = shareCode.trim() || String(Math.floor(100000 + Math.random() * 900000));
    const cleanTitle =
      shareTitle.trim() || `${TOOL_META[shareTool].label} (${cleanCode})`;
    const url = buildStudentUrl(publicBaseUrl, shareTool, cleanCode);
    if (!url) {
      onNotify(isKm ? 'សូមបញ្ចូលតំណ Link ត្រឹមត្រូវ' : 'Please enter a valid URL.');
      return;
    }

    try {
      if (publicBaseUrl.trim()) {
        localStorage.setItem(STORAGE_PUBLIC_URL_KEY, publicBaseUrl.trim());
      }
    } catch {
      // ignore
    }

    setSubmittingLink(true);
    try {
      const id = await onLogSharedLink({
        title: cleanTitle,
        tool: shareTool,
        code: cleanCode,
        url,
      });
      if (id) {
        setShareTitle('');
        setShareCode('');
        setQrTarget({ title: cleanTitle, code: cleanCode, url });
        onNotify(
          isKm
            ? 'បានបង្កើត និងរក្សាទុកតំណសម្រាប់សិស្ស!'
            : 'Student link created and logged!'
        );
      } else {
        onNotify(
          isKm
            ? 'សូមភ្ជាប់អ៊ីនធឺណិត ហើយពិនិត្យថា Admin បានអនុម័តរួចហើយ'
            : 'Please check your connection and approval status.'
        );
      }
    } finally {
      setSubmittingLink(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={isKm ? 'គ្រប់គ្រង Admin និង User' : 'Admin and User Management'}
      onClick={isApproved ? onClose : undefined}
    >
      <div
        className="w-full max-w-4xl max-h-[94dvh] sm:max-h-[90vh] bg-white border border-[#C6D1BD] rounded-t-2xl sm:rounded-lg shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#245308] text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md bg-white/15 flex items-center justify-center shrink-0">
              {isAdmin ? <ShieldCheck className="w-5 h-5" /> : <Users className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg leading-tight truncate">
                {isKm
                  ? isAdmin
                    ? 'ផ្ទាំងគ្រប់គ្រង Admin & User'
                    : 'គណនី User & សិទ្ធិដាក់លីង'
                  : isAdmin
                    ? 'Admin & User Dashboard'
                    : 'User Account & Link Access'}
              </h2>
              <p className="text-xs text-[#DCEFD0] truncate">
                {isKm
                  ? 'គ្រូ/User ត្រូវរង់ចាំ Admin អនុម័ត • សិស្សចូលលេងតាម Link មិនបាច់ Login'
                  : 'Teachers await Admin approval • Students join links without logging in'}
              </p>
            </div>
          </div>
          {isApproved && (
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-white/15 transition-colors cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto pw-scroll p-3.5 sm:p-5 pb-[calc(16px+env(safe-area-inset-bottom))] bg-[#F6F8F4]">
          {accessError && (
            <div className="mb-4 px-3.5 py-2.5 rounded border border-red-200 bg-red-50 text-red-800 text-xs font-medium">
              {accessError}
            </div>
          )}

          {/* Signed-out view: Choose Free or Paid (+ Receipt) BEFORE Google Sign-In */}
          {!user ? (
            <div className="max-w-3xl mx-auto">
              <PreLoginPlanGate
                language={language}
                billingConfig={billingConfig}
                authBusy={authBusy}
                onSignIn={onSignIn}
                onNotify={onNotify}
                showStudentHints
              />
            </div>
          ) : (
            <>
              {/* Account summary bar */}
              <div className="mb-4 bg-white border border-[#D4DCD0] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User'}
                      className="w-10 h-10 rounded-full object-cover border border-[#C6D1BD]"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#EBF5E3] text-[#245308] font-bold flex items-center justify-center">
                      {(profile?.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[#181C16] truncate">
                        {profile?.displayName || user.displayName || user.email}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                          isAdmin
                            ? 'bg-[#245308] text-white border-[#245308]'
                            : 'bg-[#EEF2EB] text-[#2B3326] border-[#C6D1BD]'
                        }`}
                      >
                        {isAdmin ? 'ADMIN' : 'USER'}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                          isApproved
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : isRejected
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {isApproved
                          ? isKm
                            ? 'បានអនុម័ត'
                            : 'Approved'
                          : isRejected
                            ? isKm
                              ? 'បានបដិសេធ'
                              : 'Rejected'
                            : isKm
                              ? 'រង់ចាំអនុម័ត'
                              : 'Pending'}
                      </span>
                    </div>
                    <p className="text-xs text-[#596452] truncate">{user.email}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isApproved && !isAdmin && !isPro && onOpenUpgradePro && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenUpgradePro();
                      }}
                      className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>
                        {isKm
                          ? `ដំឡើង Pro ($${billingConfig.priceUsd}/ឆ្នាំ)`
                          : `Upgrade Pro ($${billingConfig.priceUsd}/yr)`}
                      </span>
                    </button>
                  )}
                  {isApproved && (
                    <button
                      type="button"
                      onClick={() => setShowProfileEditor((v) => !v)}
                      className={`px-3 py-1.5 rounded border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        showProfileEditor
                          ? 'border-[#245308] bg-[#EBF5E3] text-[#245308]'
                          : 'border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-[#245308]'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{isKm ? 'កែឈ្មោះ' : 'Edit Name'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onSignOut}
                    disabled={authBusy}
                    className="px-3 py-1.5 rounded border border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-xs font-semibold text-[#2B3326] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{isKm ? 'ចាកចេញ' : 'Sign Out'}</span>
                  </button>
                </div>
              </div>

              {/* Inline Profile Editor for Admin & Approved Users */}
              {isApproved && showProfileEditor && (
                <form
                  onSubmit={handleSaveProfile}
                  className="mb-4 bg-white border border-[#245308]/30 rounded-lg p-4 shadow-sm grid sm:grid-cols-2 gap-3"
                >
                  <div>
                    <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                      {isKm ? 'ឈ្មោះបង្ហាញ (Display Name)' : 'Display Name'}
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
                  <div className="sm:col-span-2 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowProfileEditor(false)}
                      className="px-3.5 py-1.5 rounded border border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-xs font-semibold text-[#2B3326] cursor-pointer"
                    >
                      {isKm ? 'បោះបង់' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="px-4 py-1.5 rounded bg-[#245308] hover:bg-[#1B3F06] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {savingProfile
                        ? isKm
                          ? 'កំពុងរក្សាទុក...'
                          : 'Saving...'
                        : isKm
                          ? 'រក្សាទុកឈ្មោះ'
                          : 'Save Name'}
                    </button>
                  </div>
                </form>
              )}

              {/* Pending or Rejected Gate */}
              {!isApproved && !profileLoading && (
                <div className="bg-white border border-amber-200 rounded-lg p-5 shadow-sm">
                  <div className="flex items-start gap-3 mb-4">
                    <div
                      className={`w-11 h-11 rounded-full shrink-0 flex items-center justify-center ${
                        isRejected
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {isRejected ? (
                        <XCircle className="w-6 h-6" />
                      ) : (
                        <Clock className="w-6 h-6" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-base text-[#181C16]">
                        {isRejected
                          ? isKm
                            ? 'គណនីរបស់អ្នកមិនទាន់ត្រូវបានអនុម័តទេ'
                            : 'Your access request was declined'
                          : isKm
                            ? 'កំពុងរង់ចាំការអនុម័តពី Admin'
                            : 'Waiting for Admin Approval'}
                      </h3>
                      <p className="text-sm text-[#4C5744] mt-0.5 leading-relaxed">
                        {isRejected
                          ? isKm
                            ? 'សូមទាក់ទង Admin ឬធ្វើបច្ចុប្បន្នភាពព័ត៌មានសាលារៀនរបស់អ្នកខាងក្រោម ដើម្បីឱ្យ Admin ពិនិត្យម្ដងទៀត។'
                            : 'Please contact the Admin or update your details below so they can review your request.'
                          : isKm
                            ? 'សំណើរបស់អ្នកត្រូវបានផ្ញើទៅ Admin រួចហើយ។ នៅពេល Admin ចុច "អនុម័ត" អ្នកនឹងអាចដាក់លីងឱ្យសិស្សចូលលេងបានភ្លាមៗដោយស្វ័យប្រវត្តិ។'
                            : 'Your request is visible to the Admin in real time. Once approved, you will immediately unlock student link sharing without refreshing.'}
                      </p>
                      {profile?.note && isRejected && (
                        <p className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2.5 py-1.5">
                          {isKm ? 'ចំណាំ៖ ' : 'Note: '}
                          {profile.note}
                        </p>
                      )}
                    </div>
                  </div>

                  <form onSubmit={handleSaveProfile} className="grid sm:grid-cols-2 gap-3 pt-4 border-t border-[#E6ECE2]">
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
                        placeholder={isKm ? 'ឧ. ខ្ញុំជាគ្រូបង្រៀនគណិតវិទ្យា...' : 'e.g. Math teacher for Grade 11'}
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-[#245308]"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="px-4 py-2 rounded bg-[#245308] hover:bg-[#1B3F06] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {savingProfile
                          ? isKm
                            ? 'កំពុងរក្សាទុក...'
                            : 'Saving...'
                          : isKm
                            ? 'រក្សាទុកព័ត៌មានឱ្យ Admin ស្គាល់'
                            : 'Save Details for Admin'}
                      </button>
                    </div>
                  </form>

                  {/* Instant Notify Admin helper */}
                  <div className="mt-4 pt-4 border-t border-[#E6ECE2] flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#181C16] mr-1">
                      {isKm ? 'ជូនដំណឹង Admin ភ្លាមៗ៖' : 'Notify Admin now:'}
                    </span>
                    <a
                      href={buildAdminMailtoHref({
                        displayName: editName || profile?.displayName || user.displayName || '',
                        email: user.email || '',
                        school: editSchool || profile?.school || '',
                        note: editNote || profile?.note || '',
                        isKm,
                      })}
                      className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>{isKm ? 'ផ្ញើ Email ជូន Admin' : 'Email Admin'}</span>
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        const msg = buildApprovalRequestMessage({
                          displayName: editName || profile?.displayName || user.displayName || '',
                          email: user.email || '',
                          school: editSchool || profile?.school || '',
                          note: editNote || profile?.note || '',
                          isKm,
                        });
                        const ok = await copyTextSafely(msg);
                        if (ok) {
                          onNotify(
                            isKm
                              ? 'បានចម្លងសារស្នើសុំ! សូមផ្ញើទៅ Admin តាម Telegram / Messenger'
                              : 'Request message copied!'
                          );
                        }
                      }}
                      className="px-3 py-1.5 rounded border border-[#C6D1BD] bg-[#F7FAF4] hover:bg-[#EBF3E5] text-[#245308] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{isKm ? 'ចម្លងសារស្នើសុំ' : 'Copy Request Message'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Loading state for profile */}
              {profileLoading && !isApproved && (
                <div className="bg-white border border-[#D4DCD0] rounded-lg p-8 text-center text-sm text-[#4C5744]">
                  {isKm ? 'កំពុងពិនិត្យសិទ្ធិគណនី...' : 'Checking account access...'}
                </div>
              )}

              {/* Approved User & Admin Workspace */}
              {isApproved && (
                <div className="space-y-4">
                  {/* KPI Row for Admin */}
                  {isAdmin && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-white border border-amber-200 rounded-lg p-3">
                        <div className="text-[11px] font-semibold text-amber-800">
                          {isKm ? 'រង់ចាំអនុម័ត' : 'Pending'}
                        </div>
                        <div className="text-2xl font-bold font-mono-num text-amber-700 mt-0.5">
                          {stats.pending}
                        </div>
                      </div>
                      <div className="bg-white border border-emerald-200 rounded-lg p-3">
                        <div className="text-[11px] font-semibold text-emerald-800">
                          {isKm ? 'បានអនុម័ត' : 'Approved'}
                        </div>
                        <div className="text-2xl font-bold font-mono-num text-emerald-700 mt-0.5">
                          {stats.approved}
                        </div>
                      </div>
                      <div className="bg-white border border-[#D4DCD0] rounded-lg p-3">
                        <div className="text-[11px] font-semibold text-[#4C5744]">
                          {isKm ? 'User សរុប' : 'Total Users'}
                        </div>
                        <div className="text-2xl font-bold font-mono-num text-[#181C16] mt-0.5">
                          {stats.totalUsers}
                        </div>
                      </div>
                      <div className="bg-white border border-[#D4DCD0] rounded-lg p-3">
                        <div className="text-[11px] font-semibold text-[#4C5744]">
                          {isKm ? 'តំណសិស្ស' : 'Student Links'}
                        </div>
                        <div className="text-2xl font-bold font-mono-num text-[#245308] mt-0.5">
                          {stats.totalLinks}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tabs */}
                  <div className="flex flex-wrap gap-2 border-b border-[#D4DCD0] pb-2">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('users');
                          setSearchTerm('');
                        }}
                        className={`px-3.5 py-2 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          activeTab === 'users'
                            ? 'bg-[#245308] text-white'
                            : 'bg-white text-[#2B3326] border border-[#D4DCD0] hover:bg-[#EEF3EA]'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>{isKm ? 'អ្នកប្រើប្រាស់ & អនុម័ត' : 'Users & Approvals'}</span>
                        {stats.pending > 0 && (
                          <span className="ml-1 px-1.5 py-0.2 rounded-full bg-amber-400 text-[#181C16] text-[10px] font-extrabold">
                            {stats.pending}
                          </span>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('links');
                        setSearchTerm('');
                      }}
                      className={`px-3.5 py-2 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        activeTab === 'links'
                          ? 'bg-[#245308] text-white'
                          : 'bg-white text-[#2B3326] border border-[#D4DCD0] hover:bg-[#EEF3EA]'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>
                        {isAdmin
                          ? isKm
                            ? 'តាមដានតំណសិស្ស'
                            : 'Track Student Links'
                          : isKm
                            ? 'តំណសិស្សរបស់ខ្ញុំ'
                            : 'My Student Links'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('share')}
                      className={`px-3.5 py-2 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        activeTab === 'share'
                          ? 'bg-[#245308] text-white'
                          : 'bg-white text-[#2B3326] border border-[#D4DCD0] hover:bg-[#EEF3EA]'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {isKm ? 'ដាក់លីងឱ្យសិស្សចូលលេង' : 'Share Student Link'}
                      </span>
                    </button>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('billing')}
                        className={`px-3.5 py-2 rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          activeTab === 'billing'
                            ? 'bg-amber-600 text-white'
                            : 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>{isKm ? 'តម្លៃ & KHQR' : 'Pricing & KHQR'}</span>
                      </button>
                    )}
                  </div>

                  {/* Tab 1: Admin Users & Approvals */}
                  {isAdmin && activeTab === 'users' && (
                    <div className="space-y-3">
                      {/* Admin real-time alert controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F7FAF4] border border-[#C6D1BD] rounded-lg px-3.5 py-2.5">
                        <div className="flex items-center gap-2 text-xs text-[#2B3326] min-w-0">
                          {notificationPermission === 'granted' ? (
                            <BellRing className="w-4 h-4 text-emerald-700 shrink-0" />
                          ) : (
                            <Bell className="w-4 h-4 text-amber-700 shrink-0" />
                          )}
                          <span className="font-semibold">
                            {notificationPermission === 'granted'
                              ? isKm
                                ? 'បានបើកការជូនដំណឹងលើឧបករណ៍ — អ្នកនឹងទទួលដំណឹងភ្លាមៗពេលមាន User ថ្មីចុះឈ្មោះ'
                                : 'Device alerts ON — you will be notified immediately on new sign-ups'
                              : isKm
                                ? 'បើកការជូនដំណឹងលើឧបករណ៍ ដើម្បីដឹងភ្លាមៗពេលមាន User ថ្មីចុះឈ្មោះ'
                                : 'Turn on device alerts to get notified instantly on new sign-ups'}
                          </span>
                        </div>
                        {onEnableBrowserNotifications &&
                          notificationPermission !== 'granted' &&
                          notificationPermission !== 'unsupported' && (
                            <button
                              type="button"
                              onClick={() => {
                                void onEnableBrowserNotifications();
                              }}
                              className="px-3 py-1.5 rounded bg-[#245308] hover:bg-[#1B3F06] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                            >
                              <BellRing className="w-3.5 h-3.5" />
                              <span>{isKm ? 'បើកដំណឹងលើឧបករណ៍' : 'Enable Alerts'}</span>
                            </button>
                          )}
                      </div>

                      {stats.pending > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-300 rounded-lg px-3.5 py-2.5">
                          <div className="text-xs font-bold text-amber-900">
                            {isKm
                              ? `🔔 មានសំណើចុះឈ្មោះ ${stats.pending} នាក់ កំពុងរង់ចាំ Approve!`
                              : `🔔 ${stats.pending} registration request(s) waiting for approval!`}
                          </div>
                          {userFilter !== 'pending' && (
                            <button
                              type="button"
                              onClick={() => setUserFilter('pending')}
                              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                            >
                              {isKm ? 'បង្ហាញតែអ្នករង់ចាំ' : 'Show Pending Only'}
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setUserFilter(st)}
                              className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer border ${
                                userFilter === st
                                  ? 'bg-[#2B5B0B] text-white border-[#2B5B0B]'
                                  : 'bg-white text-[#343E2D] border-[#D4DCD0]'
                              }`}
                            >
                              {st === 'all'
                                ? isKm
                                  ? 'ទាំងអស់'
                                  : 'All'
                                : st === 'pending'
                                  ? isKm
                                    ? 'រង់ចាំ'
                                    : 'Pending'
                                  : st === 'approved'
                                    ? isKm
                                      ? 'បានអនុម័ត'
                                      : 'Approved'
                                    : isKm
                                      ? 'បដិសេធ'
                                      : 'Rejected'}
                            </button>
                          ))}
                        </div>
                        <input
                          type="search"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder={isKm ? 'ស្វែងរកឈ្មោះ ឬ Email...' : 'Search name or email...'}
                          className="px-3 py-1.5 text-xs border border-[#C6D1BD] rounded bg-white w-full sm:w-56 focus:outline-none focus:border-[#245308]"
                        />
                      </div>

                      {filteredUsers.length === 0 ? (
                        <div className="bg-white border border-[#D4DCD0] rounded-lg p-6 text-center text-sm text-[#596452]">
                          {isKm ? 'មិនមានអ្នកប្រើប្រាស់ក្នុងបញ្ជីនេះទេ' : 'No matching users found.'}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {filteredUsers.map((u) => {
                            const isRootAdmin =
                              u.email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();
                            return (
                              <div
                                key={u.uid}
                                className="bg-white border border-[#D4DCD0] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-sm text-[#181C16]">
                                      {u.displayName}
                                    </span>
                                    <span
                                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                        u.role === 'admin'
                                          ? 'bg-[#245308] text-white border-[#245308]'
                                          : 'bg-[#F2F5EF] text-[#343E2D] border-[#CBD4C4]'
                                      }`}
                                    >
                                      {u.role.toUpperCase()}
                                    </span>
                                    <span
                                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                        u.status === 'approved'
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : u.status === 'rejected'
                                            ? 'bg-red-50 text-red-700 border-red-200'
                                            : 'bg-amber-50 text-amber-800 border-amber-200'
                                      }`}
                                    >
                                      {u.status === 'approved'
                                        ? isKm
                                          ? 'អនុម័តហើយ'
                                          : 'Approved'
                                        : u.status === 'rejected'
                                          ? isKm
                                            ? 'បដិសេធ'
                                            : 'Rejected'
                                          : isKm
                                            ? 'រង់ចាំអនុម័ត'
                                            : 'Pending'}
                                    </span>
                                    <span
                                      className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded border inline-flex items-center gap-0.5 ${
                                        u.plan === 'pro'
                                          ? 'bg-amber-200 text-amber-950 border-amber-400'
                                          : 'bg-[#F2F5EF] text-[#4C5744] border-[#CBD4C4]'
                                      }`}
                                    >
                                      {u.plan === 'pro' && <Crown className="w-2.5 h-2.5" />}
                                      {u.plan === 'pro'
                                        ? `PRO $${billingConfig.priceUsd}/yr`
                                        : 'FREE'}
                                    </span>
                                    {u.paymentStatus === 'submitted' && (
                                      <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-orange-100 text-orange-900 border border-orange-400">
                                        {isKm
                                          ? `បានបង់ប្រាក់$${billingConfig.priceUsd}!`
                                          : `Paid $${billingConfig.priceUsd}!`}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-[#596452] truncate mt-0.5">
                                    {u.email}
                                    {u.school ? ` • ${u.school}` : ''}
                                  </p>
                                  {(u.paymentRef || u.requestedPlan === 'pro' || u.receiptDataUrl) && (
                                    <div className="mt-1 bg-amber-50 px-2 py-1.5 rounded border border-amber-200 flex flex-wrap items-center justify-between gap-2">
                                      <p className="text-xs font-semibold text-amber-900">
                                        {isKm ? 'សំណើគម្រោង៖ ' : 'Requested: '}
                                        {u.requestedPlan === 'pro'
                                          ? `Pro ($${billingConfig.priceUsd}/1 ${isKm ? 'ឆ្នាំ' : 'year'})`
                                          : 'Free'}
                                        {u.paymentRef ? ` • Ref: ${u.paymentRef}` : ''}
                                        {u.plan === 'pro' && u.planExpiresAt
                                          ? ` • ${isKm ? 'ផុតកំណត់៖ ' : 'Expires: '}${formatDate(u.planExpiresAt)}`
                                          : ''}
                                        {u.plan === 'pro' && u.maxDevices
                                          ? ` • ${u.maxDevices} ${isKm ? 'ឧបករណ៍' : 'devices'}`
                                          : ''}
                                      </p>
                                        {u.receiptDataUrl ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setReceiptLightbox({
                                                uid: u.uid,
                                                name: u.displayName,
                                                email: u.email,
                                                ref: u.paymentRef,
                                                src: u.receiptDataUrl || '',
                                                canApprovePro:
                                                  !isRootAdmin &&
                                                  (u.status !== 'approved' ||
                                                    u.plan !== 'pro' ||
                                                    u.paymentStatus === 'submitted'),
                                              })
                                            }
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white hover:bg-amber-100 border border-amber-400 text-amber-950 text-[11px] font-bold cursor-pointer shrink-0 shadow-xs"
                                          >
                                            <img
                                              src={u.receiptDataUrl}
                                              alt="Receipt"
                                              className="w-6 h-6 rounded object-cover border border-amber-300"
                                            />
                                            <Eye className="w-3.5 h-3.5 text-amber-700" />
                                            <span>{isKm ? 'មើលវិក្កយបត្រ' : 'View Receipt'}</span>
                                          </button>
                                        ) : (
                                          u.requestedPlan === 'pro' &&
                                          u.plan !== 'pro' && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-800 border border-red-300 text-[10px] font-bold shrink-0">
                                              <XCircle className="w-3 h-3" />
                                              {isKm ? 'គ្មានរូបវិក្កយបត្រ' : 'No Receipt'}
                                            </span>
                                          )
                                        )}
                                      </div>
                                    )}
                                  {u.note && (
                                    <p className="text-xs text-[#3F4A37] mt-1 bg-[#F6F8F4] px-2 py-1 rounded border border-[#E4EAE0]">
                                      {u.note}
                                    </p>
                                  )}
                                  <p className="text-[11px] text-[#7A8472] mt-1">
                                    {isKm ? 'ចុះឈ្មោះ៖ ' : 'Joined: '}
                                    {formatDate(u.createdAt)}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  {!isRootAdmin && (
                                    <>
                                      {u.receiptDataUrl &&
                                        (u.status !== 'approved' ||
                                          u.plan !== 'pro' ||
                                          u.paymentStatus === 'submitted') && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setReceiptLightbox({
                                                uid: u.uid,
                                                name: u.displayName,
                                                email: u.email,
                                                ref: u.paymentRef,
                                                src: u.receiptDataUrl || '',
                                                canApprovePro: true,
                                              })
                                            }
                                            className="px-2.5 py-1.5 rounded bg-white hover:bg-amber-50 text-amber-900 border border-amber-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <Eye className="w-3.5 h-3.5" />
                                            <span>{isKm ? 'មើលវិក្កយបត្រ' : 'View Receipt'}</span>
                                          </button>
                                        )}
                                      {(u.status !== 'approved' || u.plan !== 'pro' || u.paymentStatus === 'submitted') && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onAdminUpdateUser(u.uid, {
                                              status: 'approved',
                                              plan: 'pro',
                                              paymentStatus: 'verified',
                                              durationMonths: billingConfig.durationMonths,
                                              maxDevices: 5,
                                            })
                                          }
                                          className="px-2.5 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <Crown className="w-3.5 h-3.5" />
                                          <span>
                                            {isKm
                                              ? `Approve Pro ($${billingConfig.priceUsd}/ឆ្នាំ)`
                                              : `Approve Pro`}
                                          </span>
                                        </button>
                                      )}
                                      {u.status !== 'approved' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onAdminUpdateUser(u.uid, {
                                              status: 'approved',
                                              plan: 'free',
                                            })
                                          }
                                          className="px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          <span>{isKm ? 'Approve Free' : 'Approve Free'}</span>
                                        </button>
                                      )}
                                      {u.status === 'approved' && u.plan === 'pro' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onAdminUpdateUser(u.uid, {
                                              plan: 'free',
                                              paymentStatus: 'none',
                                            })
                                          }
                                          className="px-2.5 py-1.5 rounded border border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-[#4C5744] text-xs font-semibold cursor-pointer"
                                        >
                                          {isKm ? 'ប្ដូរទៅ Free' : 'Set Free'}
                                        </button>
                                      )}
                                      {u.status !== 'rejected' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onAdminUpdateUser(u.uid, { status: 'rejected' })
                                          }
                                          className="px-2.5 py-1.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <XCircle className="w-3.5 h-3.5" />
                                          <span>
                                            {u.status === 'approved'
                                              ? isKm
                                                ? 'ដកសិទ្ធិ'
                                                : 'Suspend'
                                              : isKm
                                                ? 'បដិសេធ'
                                                : 'Reject'}
                                          </span>
                                        </button>
                                      )}
                                      {u.status === 'approved' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onAdminUpdateUser(u.uid, {
                                              role: u.role === 'admin' ? 'user' : 'admin',
                                            })
                                          }
                                          className="px-2.5 py-1.5 rounded border border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-[#245308] text-xs font-semibold cursor-pointer"
                                        >
                                          {u.role === 'admin'
                                            ? isKm
                                              ? 'ដក Admin'
                                              : 'Make User'
                                            : isKm
                                              ? 'តែងតាំង Admin'
                                              : 'Make Admin'}
                                        </button>
                                      )}
                                      {u.uid !== user.uid && (
                                        <button
                                          type="button"
                                          onClick={() => onAdminDeleteUser(u.uid)}
                                          className="p-1.5 rounded border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                                          title={isKm ? 'លុបគណនី' : 'Remove user'}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </>
                                  )}
                                  {isRootAdmin && (
                                    <span className="text-[11px] font-semibold text-[#245308] px-2">
                                      {isKm ? 'Admin ដើម' : 'Primary Admin'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 2: Student Links Tracker */}
                  {activeTab === 'links' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setToolFilter('all')}
                            className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer border ${
                              toolFilter === 'all'
                                ? 'bg-[#2B5B0B] text-white border-[#2B5B0B]'
                                : 'bg-white text-[#343E2D] border-[#D4DCD0]'
                            }`}
                          >
                            {isKm ? 'ទាំងអស់' : 'All'}
                          </button>
                          {(Object.keys(TOOL_META) as ShareableTool[]).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setToolFilter(t)}
                              className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer border ${
                                toolFilter === t
                                  ? 'bg-[#2B5B0B] text-white border-[#2B5B0B]'
                                  : 'bg-white text-[#343E2D] border-[#D4DCD0]'
                              }`}
                            >
                              {TOOL_META[t].label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="search"
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          placeholder={isKm ? 'ស្វែងរកកូដ ឬ ចំណងជើង...' : 'Search code or title...'}
                          className="px-3 py-1.5 text-xs border border-[#C6D1BD] rounded bg-white w-full sm:w-56 focus:outline-none focus:border-[#245308]"
                        />
                      </div>

                      {filteredLinks.length === 0 ? (
                        <div className="bg-white border border-[#D4DCD0] rounded-lg p-6 text-center text-sm text-[#596452]">
                          {isKm
                            ? 'មិនទាន់មានតំណសិស្សនៅឡើយទេ — ចុច "ដាក់លីងឱ្យសិស្សចូលលេង" ដើម្បីចាប់ផ្ដើម!'
                            : 'No student links logged yet — use "Share Student Link" to create one!'}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {filteredLinks.map((link) => {
                            const meta = TOOL_META[link.tool] || TOOL_META.wayground;
                            return (
                              <div
                                key={link.id}
                                className={`bg-white border rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                                  link.isActive ? 'border-[#D4DCD0]' : 'border-dashed border-gray-300 opacity-75'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${meta.badgeClass}`}
                                    >
                                      {isKm ? meta.labelKm : meta.label}
                                    </span>
                                    <span className="font-semibold text-sm text-[#181C16] truncate">
                                      {link.title}
                                    </span>
                                    <span className="text-xs font-mono font-bold px-1.5 py-0.5 bg-[#F2F5EF] text-[#245308] rounded">
                                      {link.code}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#596452] truncate mt-1">
                                    {link.url}
                                  </p>
                                  <p className="text-[11px] text-[#7A8472] mt-0.5">
                                    {isAdmin ? `${link.ownerName} (${link.ownerEmail}) • ` : ''}
                                    {formatDate(link.createdAt)}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(link.id, link.url)}
                                    className="px-2.5 py-1.5 rounded bg-[#245308] hover:bg-[#1B3F06] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    {copiedId === link.id ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isKm ? 'ចម្លង' : 'Copy'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setQrTarget({
                                        title: link.title,
                                        code: link.code,
                                        url: link.url,
                                      })
                                    }
                                    className="p-1.5 rounded border border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-[#245308] cursor-pointer"
                                    title="QR Code"
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                  </button>
                                  <a
                                    href={link.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 rounded border border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-[#245308]"
                                    title={isKm ? 'បើក Link' : 'Open link'}
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => onToggleSharedLinkActive(link.id, !link.isActive)}
                                    className={`px-2 py-1.5 rounded text-[11px] font-bold border cursor-pointer ${
                                      link.isActive
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-gray-100 text-gray-600 border-gray-300'
                                    }`}
                                  >
                                    {link.isActive
                                      ? isKm
                                        ? 'បើក'
                                        : 'Active'
                                      : isKm
                                        ? 'បិទ'
                                        : 'Paused'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteSharedLink(link.id)}
                                    className="p-1.5 rounded border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer"
                                    title={isKm ? 'លុបតំណ' : 'Delete link'}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tab 3: Quick Share Student Link */}
                  {activeTab === 'share' && (
                    <form
                      onSubmit={handleCreateSharedLink}
                      className="bg-white border border-[#D4DCD0] rounded-lg p-4 sm:p-5 space-y-4"
                    >
                      <div>
                        <h3 className="font-display font-bold text-base text-[#181C16]">
                          {isKm
                            ? 'បង្កើត & កត់ត្រាតំណឱ្យសិស្សចូលលេង'
                            : 'Create & Log a Student Play Link'}
                        </h3>
                        <p className="text-xs text-[#596452] mt-0.5">
                          {isKm
                            ? 'តំណដែលអ្នកបង្កើតនៅទីនេះ និងពី Wayground / Baamboozle នឹងត្រូវបានកត់ត្រាសម្រាប់ Admin តាមដាន។ សិស្សអាចចូលលេងបានដោយមិនបាច់ Login។'
                            : 'Links created here are tracked for monitoring. Students can join and play immediately without logging in.'}
                        </p>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm ? 'ជ្រើសឧបករណ៍ / ហ្គេម' : 'Classroom Tool'}
                          </label>
                          <select
                            value={shareTool}
                            onChange={(e) => setShareTool(e.target.value as ShareableTool)}
                            className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-[#245308]"
                          >
                            {(Object.keys(TOOL_META) as ShareableTool[]).map((t) => (
                              <option key={t} value={t}>
                                {isKm ? TOOL_META[t].labelKm : TOOL_META[t].label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm ? 'លេខកូដ / PIN (ទុកទំនេរដើម្បីបង្កើតស្វ័យប្រវត្តិ)' : 'Code / PIN (optional)'}
                          </label>
                          <input
                            type="text"
                            maxLength={64}
                            value={shareCode}
                            onChange={(e) => setShareCode(e.target.value)}
                            placeholder="e.g. 482910"
                            className="w-full px-3 py-2 text-sm font-mono border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-[#245308]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm ? 'ចំណងជើងមេរៀន / សកម្មភាព' : 'Lesson / Activity Title'}
                          </label>
                          <input
                            type="text"
                            maxLength={160}
                            value={shareTitle}
                            onChange={(e) => setShareTitle(e.target.value)}
                            placeholder={isKm ? 'ឧ. សំណួរគណិតវិទ្យាថ្នាក់ទី ១១' : 'e.g. Grade 11 Math Quiz'}
                            className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-[#245308]"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm
                              ? 'តំណគេហទំព័រ Public (ស្រេចចិត្ត ឧ. https://...web.app)'
                              : 'Public App URL override (optional, e.g. https://...web.app)'}
                          </label>
                          <input
                            type="text"
                            value={publicBaseUrl}
                            onChange={(e) => setPublicBaseUrl(e.target.value)}
                            placeholder={
                              typeof window !== 'undefined'
                                ? `${window.location.origin}${window.location.pathname}`
                                : 'https://your-app.web.app/'
                            }
                            className="w-full px-3 py-2 text-xs font-mono border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-[#245308]"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={submittingLink}
                          className="px-4 py-2.5 rounded-md bg-[#245308] hover:bg-[#1B3F06] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                        >
                          <QrCode className="w-4 h-4" />
                          <span>
                            {submittingLink
                              ? isKm
                                ? 'កំពុងបង្កើត...'
                                : 'Creating...'
                              : isKm
                                ? 'បង្កើត Link & QR សម្រាប់សិស្ស'
                                : 'Generate Student Link & QR'}
                          </span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Tab 4: Admin Pricing & KHQR Settings */}
                  {isAdmin && activeTab === 'billing' && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!onAdminSaveBillingConfig) return;
                        setSavingBilling(true);
                        try {
                          await onAdminSaveBillingConfig(billingDraft);
                        } finally {
                          setSavingBilling(false);
                        }
                      }}
                      className="bg-white border border-amber-300 rounded-lg p-4 sm:p-5 space-y-4 shadow-sm"
                    >
                      <div>
                        <h3 className="font-display font-bold text-base text-[#181C16] flex items-center gap-2">
                          <CreditCard className="w-5 h-5 text-amber-700" />
                          <span>
                            {isKm
                              ? `កំណត់តម្លៃ Pro ($${billingDraft.priceUsd} / ១ ឆ្នាំ) និង QR បង់ប្រាក់ (KHQR)`
                              : `Configure Pro Pricing ($${billingDraft.priceUsd} / Year) & KHQR Payment`}
                          </span>
                        </h3>
                        <p className="text-xs text-[#596452] mt-0.5">
                          {isKm
                            ? 'ព័ត៌មាននេះនឹងបង្ហាញដល់អ្នកប្រើប្រាស់ពេលពួកគេជ្រើសរើសគម្រោងបង់ថ្លៃ Pro និងស្គែនបង់ប្រាក់។'
                            : 'Displayed automatically when users pick the Paid Pro plan and scan to pay.'}
                        </p>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm ? 'តម្លៃ (USD)' : 'Price (USD)'}
                            {billingDraft.priceUsd < ORIGINAL_PRO_PRICE_USD && (
                              <span className="ml-1.5 text-[11px] font-medium text-amber-700">
                                ({isKm
                                  ? `តម្លៃដើម $${ORIGINAL_PRO_PRICE_USD} → បញ្ចុះមក $${billingDraft.priceUsd}`
                                  : `Was $${ORIGINAL_PRO_PRICE_USD} → $${billingDraft.priceUsd}`})
                              </span>
                            )}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            step="0.5"
                            required
                            value={billingDraft.priceUsd}
                            onChange={(e) =>
                              setBillingDraft((prev) => ({
                                ...prev,
                                priceUsd: Number(e.target.value) || DEFAULT_BILLING_CONFIG.priceUsd,
                              }))
                            }
                            className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-amber-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm ? 'រយៈពេល (ខែ)' : 'Duration (Months)'}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={60}
                            required
                            value={billingDraft.durationMonths}
                            onChange={(e) =>
                              setBillingDraft((prev) => ({
                                ...prev,
                                durationMonths: Number(e.target.value) || 12,
                              }))
                            }
                            className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-amber-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm ? 'ឈ្មោះធនាគារ / KHQR' : 'Bank Name / KHQR'}
                          </label>
                          <input
                            type="text"
                            maxLength={80}
                            placeholder="ABA Bank / KHQR"
                            value={billingDraft.bankName}
                            onChange={(e) =>
                              setBillingDraft((prev) => ({ ...prev, bankName: e.target.value }))
                            }
                            className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-amber-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm ? 'ឈ្មោះម្ចាស់គណនី' : 'Account Holder Name'}
                          </label>
                          <input
                            type="text"
                            maxLength={100}
                            placeholder="SIEK MAO"
                            value={billingDraft.accountName}
                            onChange={(e) =>
                              setBillingDraft((prev) => ({ ...prev, accountName: e.target.value }))
                            }
                            className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-amber-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm ? 'លេខគណនីធនាគារ' : 'Account Number'}
                          </label>
                          <input
                            type="text"
                            maxLength={60}
                            placeholder="000 000 000"
                            value={billingDraft.accountNumber}
                            onChange={(e) =>
                              setBillingDraft((prev) => ({
                                ...prev,
                                accountNumber: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 text-sm font-mono border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-amber-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm ? 'Telegram សម្រាប់ផ្ញើវិក្កយបត្រ (ស្រេចចិត្ត)' : 'Telegram for Receipts (optional)'}
                          </label>
                          <input
                            type="text"
                            maxLength={160}
                            placeholder="@username ឬ https://t.me/..."
                            value={billingDraft.contactTelegram}
                            onChange={(e) =>
                              setBillingDraft((prev) => ({
                                ...prev,
                                contactTelegram: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-amber-600"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm
                              ? 'តំណរូបភាព KHQR (HTTPS URL — ស្រេចចិត្ត)'
                              : 'KHQR Image URL (https://... — optional)'}
                          </label>
                          <input
                            type="url"
                            maxLength={1000}
                            placeholder="https://.../my-khqr.png"
                            value={billingDraft.qrImageUrl}
                            onChange={(e) =>
                              setBillingDraft((prev) => ({ ...prev, qrImageUrl: e.target.value }))
                            }
                            className="w-full px-3 py-2 text-xs font-mono border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-amber-600"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm
                              ? 'កូដ KHQR ឬតំណបង់ប្រាក់ (បើគ្មានរូបភាព ប្រព័ន្ធនឹងបង្កើត QR ស្វ័យប្រវត្តិ)'
                              : 'KHQR Payload or Payment Link (auto-generates QR if no image URL)'}
                          </label>
                          <input
                            type="text"
                            maxLength={500}
                            placeholder="https://pay.ababank.com/..."
                            value={billingDraft.khqrPayload}
                            onChange={(e) =>
                              setBillingDraft((prev) => ({ ...prev, khqrPayload: e.target.value }))
                            }
                            className="w-full px-3 py-2 text-xs font-mono border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-amber-600"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-[#343E2D] mb-1">
                            {isKm ? 'សារអត្ថប្រយោជន៍បន្ថែមសម្រាប់ Pro' : 'Pro Bonus Description'}
                          </label>
                          <input
                            type="text"
                            maxLength={240}
                            value={billingDraft.proBonusText}
                            onChange={(e) =>
                              setBillingDraft((prev) => ({
                                ...prev,
                                proBonusText: e.target.value,
                              }))
                            }
                            className="w-full px-3 py-2 text-sm border border-[#C6D1BD] rounded bg-white focus:outline-none focus:border-amber-600"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={savingBilling}
                          className="px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60"
                        >
                          {savingBilling
                            ? isKm
                              ? 'កំពុងរក្សាទុក...'
                              : 'Saving...'
                            : isKm
                              ? 'រក្សាទុកការកំណត់តម្លៃ & KHQR'
                              : 'Save Pricing & KHQR Settings'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Inline QR Popup */}
        {qrTarget && (
          <div
            className="fixed inset-0 z-60 bg-black/60 flex items-center justify-center p-4"
            onClick={() => setQrTarget(null)}
          >
            <div
              className="w-full max-w-sm bg-white rounded-xl border border-[#C6D1BD] p-5 text-center shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-base text-[#181C16] truncate">
                  {qrTarget.title}
                </h4>
                <button
                  type="button"
                  onClick={() => setQrTarget(null)}
                  className="p-1 rounded hover:bg-gray-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-xs font-mono font-bold text-[#245308] bg-[#EBF5E3] rounded py-1">
                {isKm ? 'កូដចូលរួម៖ ' : 'Join Code: '}
                {qrTarget.code}
              </div>
              {qrImage && (
                <img
                  src={qrImage}
                  alt="Student Join QR"
                  className="w-52 h-52 mx-auto rounded-lg border border-[#D4DCD0] p-2 bg-white"
                />
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={qrTarget.url}
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-[#F6F8F4] border border-[#D4DCD0] rounded"
                />
                <button
                  type="button"
                  onClick={() => handleCopy('qr-modal', qrTarget.url)}
                  className="px-3 py-1.5 rounded bg-[#245308] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === 'qr-modal' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isKm ? 'ចម្លង' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Receipt Lightbox Modal */}
        {receiptLightbox && (
          <div
            className="fixed inset-0 z-70 bg-black/75 flex items-center justify-center p-4"
            onClick={() => setReceiptLightbox(null)}
          >
            <div
              className="w-full max-w-lg bg-white rounded-xl border border-[#C6D1BD] p-4 shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="font-display font-bold text-base text-[#181C16] truncate">
                    {isKm ? 'វិក្កយបត្របង់ប្រាក់៖ ' : 'Payment Receipt: '}
                    {receiptLightbox.name}
                  </h4>
                  <p className="text-xs text-[#596452] truncate">
                    {receiptLightbox.email}
                    {receiptLightbox.ref ? ` • ${receiptLightbox.ref}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptLightbox(null)}
                  className="p-1 rounded hover:bg-gray-100 cursor-pointer shrink-0"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="bg-[#F6F8F4] rounded-lg border border-[#DCE2D6] p-2 flex items-center justify-center">
                <img
                  src={receiptLightbox.src}
                  alt="Submitted payment receipt"
                  className="max-h-[60vh] w-auto object-contain rounded"
                />
              </div>
              {receiptLightbox.canApprovePro && (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setReceiptLightbox(null)}
                    className="px-3 py-2 rounded-lg border border-[#C6D1BD] bg-white hover:bg-[#F3F6F0] text-[#4C5744] text-xs font-semibold cursor-pointer"
                  >
                    {isKm ? 'បិទ' : 'Close'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const targetUid = receiptLightbox.uid;
                      const ok = await onAdminUpdateUser(targetUid, {
                        status: 'approved',
                        plan: 'pro',
                        paymentStatus: 'verified',
                        durationMonths: billingConfig.durationMonths,
                        maxDevices: 5,
                      });
                      if (ok) setReceiptLightbox(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Crown className="w-4 h-4" />
                    <span>
                      {isKm
                        ? `Approve Pro ($${billingConfig.priceUsd}/ឆ្នាំ)`
                        : `Approve Pro ($${billingConfig.priceUsd}/yr)`}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
