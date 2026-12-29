import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ACCESS_CONSTRAINTS,
  INITIAL_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import {
  BillingConfig,
  DEFAULT_BILLING_CONFIG,
  PaymentStatus,
  SubscriptionPlan,
  addMonthsDate,
  clearPreLoginPlanDraft,
  loadPreLoginPlanDraft,
} from '../data/plans';
import {
  BrowserNotifyPermission,
  getBrowserNotifyPermission,
  playAdminAlertChime,
  requestBrowserNotifyPermission,
  showBrowserNotification,
} from '../utils/adminNotify';
import { isValidReceiptDataUrl } from '../utils/receiptCompress';

export type UserRole = 'admin' | 'user';
export type UserApprovalStatus = 'pending' | 'approved' | 'rejected';
export type ShareableTool = 'wayground' | 'baamboozle' | 'kahoot' | 'menti' | 'forms';

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  status: UserApprovalStatus;
  school?: string;
  note?: string;
  plan?: SubscriptionPlan;
  requestedPlan?: SubscriptionPlan;
  paymentStatus?: PaymentStatus;
  paymentRef?: string;
  receiptDataUrl?: string;
  paymentSubmittedAt?: Timestamp | null;
  planExpiresAt?: Timestamp | null;
  maxDevices?: number;
  approvedBy?: string;
  approvedAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SharedLinkRecord {
  id: string;
  title: string;
  tool: ShareableTool;
  code: string;
  url: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface LogSharedLinkInput {
  title: string;
  tool: ShareableTool;
  code: string;
  url: string;
}

function makeLinkId(tool: ShareableTool, code: string): string {
  const safeCode = code.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16) || 'code';
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${tool}_${safeCode}_${ts}_${rand}`.slice(0, 120);
}

function clip(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function isOfflineError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('network-request-failed') ||
    msg.includes('unavailable')
  );
}

export function useUserAccess(
  onNotify?: (msg: string) => void,
  isKm = true,
  onOpenAdminPanel?: () => void
) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);

  // Admin & owner tracking lists
  const [allUsers, setAllUsers] = useState<UserProfileRecord[]>([]);
  const [sharedLinks, setSharedLinks] = useState<SharedLinkRecord[]>([]);
  const [billingConfig, setBillingConfig] = useState<BillingConfig>(DEFAULT_BILLING_CONFIG);
  const [notificationPermission, setNotificationPermission] = useState<BrowserNotifyPermission>(
    () => getBrowserNotifyPermission()
  );

  // Real-time pending-user & payment alert tracking
  const initialUsersLoadedRef = useRef(false);
  const seenPendingIdsRef = useRef<Set<string>>(new Set());
  const seenSubmittedPaymentIdsRef = useRef<Set<string>>(new Set());
  const onNotifyRef = useRef(onNotify);
  const onOpenAdminPanelRef = useRef(onOpenAdminPanel);
  const isKmRef = useRef(isKm);
  onNotifyRef.current = onNotify;
  onOpenAdminPanelRef.current = onOpenAdminPanel;
  isKmRef.current = isKm;

  const isBootstrapAdmin =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();

  const isAdmin =
    isBootstrapAdmin ||
    (Boolean(user?.emailVerified) &&
      profile?.role === 'admin' &&
      profile?.status === 'approved');

  const isApproved =
    isAdmin ||
    (Boolean(user?.emailVerified) && profile?.status === 'approved');

  const isProExpired = Boolean(
    profile?.plan === 'pro' &&
      profile?.planExpiresAt &&
      typeof profile.planExpiresAt.toMillis === 'function' &&
      profile.planExpiresAt.toMillis() <= Date.now()
  );

  const isPro =
    isAdmin ||
    (isApproved && profile?.plan === 'pro' && !isProExpired);

  const activePlan: SubscriptionPlan = isPro ? 'pro' : 'free';
  const paymentPendingCount = useMemo(
    () => allUsers.filter((u) => u.paymentStatus === 'submitted').length,
    [allUsers]
  );

  const isPending = Boolean(user) && !isApproved && profile?.status !== 'rejected';
  const isRejected = Boolean(user) && !isAdmin && profile?.status === 'rejected';
  const pendingUsers = useMemo(
    () => allUsers.filter((u) => u.status === 'pending' || u.paymentStatus === 'submitted'),
    [allUsers]
  );
  const pendingCount = pendingUsers.length;

  // Watch Firebase auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAccessError(null);
      if (!nextUser) {
        setProfile(null);
        setAllUsers([]);
        setSharedLinks([]);
      }
    });
    return unsub;
  }, []);

  // Ensure signed-in verified user has a profile doc & subscribe to live updates
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    const email = user.email || '';
    if (!user.emailVerified || !email) return;

    let cancelled = false;
    let unsubProfile: (() => void) | null = null;
    const userDocRef = doc(db, 'users', uid);

    setProfileLoading(true);

    (async () => {
      try {
        const snap = await getDoc(userDocRef);
        const draft = loadPreLoginPlanDraft();
        const isInitialAdmin =
          email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();

        if (!snap.exists() && !cancelled) {
          const safeName =
            clip(user.displayName || email.split('@')[0] || 'Teacher', ACCESS_CONSTRAINTS.DISPLAY_NAME_MAX) ||
            'Teacher';
          const hasValidReceipt = isValidReceiptDataUrl(draft?.receiptDataUrl);
          const wantsPro = !isInitialAdmin && draft?.plan === 'pro' && hasValidReceipt;
          const missingProReceipt = !isInitialAdmin && draft?.plan === 'pro' && !hasValidReceipt;
          const payload: Record<string, unknown> = {
            uid,
            email: clip(email, 160),
            displayName: safeName,
            role: isInitialAdmin ? 'admin' : 'user',
            status: isInitialAdmin ? 'approved' : 'pending',
            plan: isInitialAdmin ? 'pro' : 'free',
            requestedPlan: isInitialAdmin ? 'pro' : wantsPro ? 'pro' : 'free',
            paymentStatus: isInitialAdmin ? 'verified' : wantsPro ? 'submitted' : 'none',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (wantsPro && draft) {
            payload.paymentSubmittedAt = serverTimestamp();
            payload.paymentRef = clip(
              draft.paymentRef || draft.receiptFileName || 'Paid via QR',
              ACCESS_CONSTRAINTS.PAYMENT_REF_MAX
            );
            payload.receiptDataUrl = draft.receiptDataUrl;
          }
          if (user.photoURL && user.photoURL.length <= 500) {
            payload.photoURL = user.photoURL;
          }
          if (isInitialAdmin) {
            payload.approvedBy = email;
            payload.approvedAt = serverTimestamp();
          }
          await setDoc(userDocRef, payload);
          if (missingProReceipt) {
            onNotifyRef.current?.(
              isKmRef.current
                ? 'សូមថត ឬជ្រើសរូបវិក្កយបត្របង់ប្រាក់ជាមុនសិន ដើម្បីចុះឈ្មោះគម្រោង Pro!'
                : 'Please take or attach a payment receipt screenshot first to register for Pro!'
            );
          }
          if (draft) clearPreLoginPlanDraft();
        } else if (snap.exists() && !cancelled && draft) {
          const existingData = snap.data() as UserProfileRecord;
          if (
            !isInitialAdmin &&
            existingData.role !== 'admin' &&
            existingData.plan !== 'pro' &&
            draft.plan === 'pro'
          ) {
            if (isValidReceiptDataUrl(draft.receiptDataUrl)) {
              const updatePayload: Record<string, unknown> = {
                requestedPlan: 'pro',
                paymentStatus: 'submitted',
                paymentSubmittedAt: serverTimestamp(),
                paymentRef: clip(
                  draft.paymentRef || draft.receiptFileName || 'Paid via QR',
                  ACCESS_CONSTRAINTS.PAYMENT_REF_MAX
                ),
                receiptDataUrl: draft.receiptDataUrl,
                updatedAt: serverTimestamp(),
              };
              await updateDoc(userDocRef, updatePayload);
            } else {
              onNotifyRef.current?.(
                isKmRef.current
                  ? 'សូមថត ឬជ្រើសរូបវិក្កយបត្របង់ប្រាក់ជាមុនសិន ដើម្បីដំឡើងទៅ Pro!'
                  : 'Please take or attach a payment receipt screenshot first to request Pro!'
              );
            }
          }
          clearPreLoginPlanDraft();
        }
      } catch (err) {
        if (!cancelled) {
          if (isOfflineError(err)) {
            setAccessError(
              isKm
                ? 'គ្មានអ៊ីនធឺណិត៖ មិនអាចពិនិត្យសិទ្ធិ Online បានទេ (ឧបករណ៍ Offline នៅប្រើបានធម្មតា)'
                : 'Offline: Cannot verify online approval right now (offline tools still work).'
            );
          } else {
            try {
              handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
            } catch {
              setAccessError(
                isKm
                  ? 'មានបញ្ហាក្នុងការបង្កើតគណនី សូមសាកល្បងម្ដងទៀត'
                  : 'Could not initialize user profile. Please try again.'
              );
            }
          }
        }
      } finally {
        if (!cancelled) {
          unsubProfile = onSnapshot(
            userDocRef,
            (docSnap) => {
              if (docSnap.exists()) {
                setProfile(docSnap.data() as UserProfileRecord);
              }
              setProfileLoading(false);
            },
            (err) => {
              setProfileLoading(false);
              if (isOfflineError(err)) return;
              try {
                handleFirestoreError(err, OperationType.GET, `users/${uid}`);
              } catch {
                // Keep UI graceful
              }
            }
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      if (unsubProfile) unsubProfile();
    };
  }, [authReady, user, isKm]);

  // Subscribe to Admin-managed billing/KHQR configuration for signed-in verified users
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setBillingConfig(DEFAULT_BILLING_CONFIG);
      return;
    }
    const billingRef = doc(db, 'appConfig', 'billing');
    const unsub = onSnapshot(
      billingRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<BillingConfig>;
          setBillingConfig({
            priceUsd:
              typeof data.priceUsd === 'number' && data.priceUsd > 0
                ? data.priceUsd
                : DEFAULT_BILLING_CONFIG.priceUsd,
            durationMonths:
              typeof data.durationMonths === 'number' && data.durationMonths >= 1
                ? data.durationMonths
                : DEFAULT_BILLING_CONFIG.durationMonths,
            proBonusText:
              typeof data.proBonusText === 'string' && data.proBonusText.trim()
                ? data.proBonusText
                : DEFAULT_BILLING_CONFIG.proBonusText,
            bankName: typeof data.bankName === 'string' ? data.bankName : DEFAULT_BILLING_CONFIG.bankName,
            accountName:
              typeof data.accountName === 'string' ? data.accountName : DEFAULT_BILLING_CONFIG.accountName,
            accountNumber: typeof data.accountNumber === 'string' ? data.accountNumber : '',
            qrImageUrl: typeof data.qrImageUrl === 'string' ? data.qrImageUrl : '',
            khqrPayload: typeof data.khqrPayload === 'string' ? data.khqrPayload : '',
            contactTelegram: typeof data.contactTelegram === 'string' ? data.contactTelegram : '',
          });
        } else {
          setBillingConfig(DEFAULT_BILLING_CONFIG);
        }
      },
      () => {
        setBillingConfig(DEFAULT_BILLING_CONFIG);
      }
    );
    return unsub;
  }, [authReady, user]);

  // Admin: live list of all registered users + real-time alerts for new pending registrations & Pro payments
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setAllUsers([]);
      initialUsersLoadedRef.current = false;
      seenPendingIdsRef.current.clear();
      seenSubmittedPaymentIdsRef.current.clear();
      return;
    }
    const usersQuery = query(collection(db, 'users'), limit(100));
    const unsub = onSnapshot(
      usersQuery,
      (snap) => {
        const list: UserProfileRecord[] = [];
        snap.forEach((d) => {
          list.push(d.data() as UserProfileRecord);
        });
        list.sort((a, b) => {
          const payRank = (u: UserProfileRecord) => (u.paymentStatus === 'submitted' ? 0 : 1);
          const pDiff = payRank(a) - payRank(b);
          if (pDiff !== 0) return pDiff;
          const rank: Record<UserApprovalStatus, number> = {
            pending: 0,
            approved: 1,
            rejected: 2,
          };
          const diff = rank[a.status] - rank[b.status];
          if (diff !== 0) return diff;
          const tA = a.createdAt?.toMillis?.() || 0;
          const tB = b.createdAt?.toMillis?.() || 0;
          return tB - tA;
        });

        const currentPending = list.filter((u) => u.status === 'pending');
        const currentPendingIds = new Set(currentPending.map((u) => u.uid));
        const currentSubmitted = list.filter((u) => u.paymentStatus === 'submitted');
        const currentSubmittedIds = new Set(currentSubmitted.map((u) => u.uid));

        if (!initialUsersLoadedRef.current) {
          initialUsersLoadedRef.current = true;
          seenPendingIdsRef.current = currentPendingIds;
          seenSubmittedPaymentIdsRef.current = currentSubmittedIds;
          const totalAttention = new Set([...currentPendingIds, ...currentSubmittedIds]).size;
          if (totalAttention > 0) {
            const km = isKmRef.current;
            onNotifyRef.current?.(
              km
                ? currentSubmitted.length > 0
                  ? `មានសំណើ ${totalAttention} នាក់ (រួមទាំងបង់ប្រាក់ $${DEFAULT_BILLING_CONFIG.priceUsd}/ឆ្នាំ ${currentSubmitted.length} នាក់) រង់ចាំ Approve!`
                  : `មានសំណើចុះឈ្មោះថ្មី ${totalAttention} នាក់ កំពុងរង់ចាំ Approve!`
                : `${totalAttention} user request(s) waiting for approval (${currentSubmitted.length} paid)!`
            );
          }
        } else {
          const newlyPaid = currentSubmitted.filter(
            (u) => !seenSubmittedPaymentIdsRef.current.has(u.uid)
          );
          const newlyAdded = currentPending.filter(
            (u) => !seenPendingIdsRef.current.has(u.uid)
          );
          seenPendingIdsRef.current = currentPendingIds;
          seenSubmittedPaymentIdsRef.current = currentSubmittedIds;

          if (newlyPaid.length > 0) {
            const latest = newlyPaid[0];
            const km = isKmRef.current;
            const title = km
              ? `មាន User បញ្ជាក់ការបង់ប្រាក់ $${DEFAULT_BILLING_CONFIG.priceUsd}/ឆ្នាំ!`
              : `New $${DEFAULT_BILLING_CONFIG.priceUsd}/year Pro Payment Confirmation!`;
            const body = km
              ? `${latest.displayName} (${latest.email}) បានបញ្ជាក់បង់ប្រាក់${
                  latest.paymentRef ? ` • Ref: ${latest.paymentRef}` : ''
                } — ចុចដើម្បីពិនិត្យ & Approve Pro!`
              : `${latest.displayName} (${latest.email}) confirmed payment${
                  latest.paymentRef ? ` • Ref: ${latest.paymentRef}` : ''
                }`;
            playAdminAlertChime();
            onNotifyRef.current?.(body);
            showBrowserNotification(title, body, () => {
              onOpenAdminPanelRef.current?.();
            });
          } else if (newlyAdded.length > 0) {
            const latest = newlyAdded[0];
            const km = isKmRef.current;
            const title = km
              ? 'អ្នកប្រើថ្មីបានចុះឈ្មោះ SmartClass KH'
              : 'New SmartClass KH registration';
            const body = km
              ? `${latest.displayName} (${latest.email}) កំពុងរង់ចាំ Admin Approve${
                  latest.school ? ` • ${latest.school}` : ''
                }`
              : `${latest.displayName} (${latest.email}) is waiting for approval${
                  latest.school ? ` • ${latest.school}` : ''
                }`;
            playAdminAlertChime();
            onNotifyRef.current?.(body);
            showBrowserNotification(title, body, () => {
              onOpenAdminPanelRef.current?.();
            });
          }
        }

        setAllUsers(list);
      },
      (err) => {
        if (isOfflineError(err)) return;
        try {
          handleFirestoreError(err, OperationType.LIST, 'users');
        } catch {
          // Graceful fallback
        }
      }
    );
    return unsub;
  }, [authReady, user, isAdmin]);

  const enableBrowserNotifications = useCallback(async () => {
    const result = await requestBrowserNotifyPermission();
    setNotificationPermission(result);
    if (result === 'granted') {
      playAdminAlertChime();
      showBrowserNotification(
        isKm ? 'បានបើកការជូនដំណឹង SmartClass KH!' : 'SmartClass KH Alerts Enabled!',
        isKm
          ? 'អ្នកនឹងទទួលដំណឹងភ្លាមៗពេលមាន User ថ្មីចុះឈ្មោះរង់ចាំ Approve។'
          : 'You will be alerted immediately when a new user registers.',
        () => onOpenAdminPanelRef.current?.()
      );
      onNotify?.(
        isKm
          ? 'បានបើកការជូនដំណឹងលើឧបករណ៍ជោគជ័យ!'
          : 'Device notifications enabled!'
      );
    } else if (result === 'denied') {
      onNotify?.(
        isKm
          ? 'Browser បានបិទដំណឹង — សូមបើក Notification ក្នុងការកំណត់ Browser'
          : 'Notifications are blocked in your browser settings.'
      );
    } else if (result === 'unsupported') {
      onNotify?.(
        isKm
          ? 'ឧបករណ៍/Browser នេះមិនគាំទ្រ Notification ទេ (នៅតែមានដំណឹងក្នុងកម្មវិធី)'
          : 'This browser does not support desktop notifications.'
      );
    }
    return result;
  }, [isKm, onNotify]);

  // Admin sees all shared links; Approved user sees only their own shared links
  useEffect(() => {
    if (!authReady || !user || (!isAdmin && !isApproved)) {
      setSharedLinks([]);
      return;
    }
    const linksQuery = isAdmin
      ? query(collection(db, 'sharedLinks'), limit(150))
      : query(
          collection(db, 'sharedLinks'),
          where('ownerId', '==', user.uid),
          limit(60)
        );
    const unsub = onSnapshot(
      linksQuery,
      (snap) => {
        const items: SharedLinkRecord[] = [];
        snap.forEach((d) => {
          const data = d.data() as Omit<SharedLinkRecord, 'id'>;
          items.push({ id: d.id, ...data });
        });
        items.sort((a, b) => {
          const tA = a.createdAt?.toMillis?.() || 0;
          const tB = b.createdAt?.toMillis?.() || 0;
          return tB - tA;
        });
        setSharedLinks(items);
      },
      (err) => {
        if (isOfflineError(err)) return;
        try {
          handleFirestoreError(err, OperationType.LIST, 'sharedLinks');
        } catch {
          // Graceful fallback
        }
      }
    );
    return unsub;
  }, [authReady, user, isAdmin, isApproved]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAccessError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      onNotify?.(isKm ? 'ចូលគណនីបានជោគជ័យ!' : 'Signed in successfully!');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') return;
      if (code === 'auth/network-request-failed' || isOfflineError(err)) {
        setAccessError(
          isKm
            ? 'សូមភ្ជាប់អ៊ីនធឺណិតដើម្បីចូលគណនី Google'
            : 'Please connect to the internet to sign in with Google.'
        );
      } else {
        setAccessError(
          isKm
            ? 'មិនអាចចូលគណនី Google បានទេ សូមសាកល្បងម្ដងទៀត'
            : 'Google sign-in failed. Please try again.'
        );
      }
    } finally {
      setAuthBusy(false);
    }
  }, [isKm, onNotify]);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setProfile(null);
      setAllUsers([]);
      setSharedLinks([]);
      onNotify?.(isKm ? 'បានចាកចេញពីគណនី' : 'Signed out');
    } finally {
      setAuthBusy(false);
    }
  }, [isKm, onNotify]);

  const updateOwnProfile = useCallback(
    async (updates: { displayName?: string; school?: string; note?: string }) => {
      if (!user) return false;
      const path = `users/${user.uid}`;
      try {
        const payload: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (updates.displayName !== undefined) {
          const name = clip(updates.displayName, ACCESS_CONSTRAINTS.DISPLAY_NAME_MAX);
          if (name.length >= 1) payload.displayName = name;
        }
        if (updates.school !== undefined) {
          payload.school = clip(updates.school, ACCESS_CONSTRAINTS.SCHOOL_MAX);
        }
        if (updates.note !== undefined) {
          payload.note = clip(updates.note, ACCESS_CONSTRAINTS.NOTE_MAX);
        }
        await updateDoc(doc(db, 'users', user.uid), payload);
        onNotify?.(isKm ? 'បានរក្សាទុកព័ត៌មានគណនី!' : 'Profile updated!');
        return true;
      } catch (err) {
        if (isOfflineError(err)) {
          onNotify?.(isKm ? 'គ្មានអ៊ីនធឺណិត' : 'No internet connection');
          return false;
        }
        try {
          handleFirestoreError(err, OperationType.UPDATE, path);
        } catch {
          onNotify?.(isKm ? 'រក្សាទុកមិនបានជោគជ័យ' : 'Failed to update profile');
        }
        return false;
      }
    },
    [isKm, onNotify, user]
  );

  const submitPlanRequest = useCallback(
    async (input: {
      requestedPlan: SubscriptionPlan;
      paymentRef?: string;
      receiptDataUrl?: string;
      displayName?: string;
      school?: string;
      note?: string;
    }) => {
      if (!user) return false;
      const path = `users/${user.uid}`;
      try {
        const isPaidSubmit = input.requestedPlan === 'pro';
        if (isPaidSubmit && !isValidReceiptDataUrl(input.receiptDataUrl)) {
          onNotify?.(
            isKm
              ? 'សូមថត ឬជ្រើសរូបវិក្កយបត្របង់ប្រាក់ជាមុនសិន!'
              : 'Please take or upload your payment receipt screenshot first!'
          );
          return false;
        }
        const payload: Record<string, unknown> = {
          requestedPlan: input.requestedPlan,
          paymentStatus: isPaidSubmit ? 'submitted' : 'none',
          updatedAt: serverTimestamp(),
        };
        if (isPaidSubmit) {
          payload.paymentSubmittedAt = serverTimestamp();
          payload.paymentRef = clip(
            input.paymentRef || '',
            ACCESS_CONSTRAINTS.PAYMENT_REF_MAX
          );
          payload.receiptDataUrl = input.receiptDataUrl;
        }
        if (input.displayName !== undefined) {
          const name = clip(input.displayName, ACCESS_CONSTRAINTS.DISPLAY_NAME_MAX);
          if (name.length >= 1) payload.displayName = name;
        }
        if (input.school !== undefined) {
          payload.school = clip(input.school, ACCESS_CONSTRAINTS.SCHOOL_MAX);
        }
        if (input.note !== undefined) {
          payload.note = clip(input.note, ACCESS_CONSTRAINTS.NOTE_MAX);
        }
        await updateDoc(doc(db, 'users', user.uid), payload);
        return true;
      } catch (err) {
        if (isOfflineError(err)) {
          onNotify?.(isKm ? 'គ្មានអ៊ីនធឺណិត' : 'No internet connection');
          return false;
        }
        try {
          handleFirestoreError(err, OperationType.UPDATE, path);
        } catch {
          onNotify?.(
            isKm
              ? 'មិនអាចផ្ញើការបញ្ជាក់បានទេ សូមសាកល្បងម្ដងទៀត'
              : 'Could not submit plan request.'
          );
        }
        return false;
      }
    },
    [isKm, onNotify, user]
  );

  const adminUpdateUser = useCallback(
    async (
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
    ) => {
      if (!user || !isAdmin) return false;
      const path = `users/${targetUid}`;
      try {
        const payload: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (updates.role !== undefined) payload.role = updates.role;
        if (updates.status !== undefined) {
          payload.status = updates.status;
          payload.approvedBy = clip(user.email || user.uid, 160);
          payload.approvedAt = serverTimestamp();
        }
        if (updates.plan !== undefined) {
          payload.plan = updates.plan;
          if (updates.plan === 'pro') {
            const months = updates.durationMonths ?? billingConfig.durationMonths ?? 12;
            payload.planExpiresAt = Timestamp.fromDate(addMonthsDate(new Date(), months));
            payload.maxDevices = updates.maxDevices ?? 5;
            if (updates.paymentStatus === undefined) {
              payload.paymentStatus = 'verified';
            }
          } else {
            payload.maxDevices = 1;
          }
        }
        if (updates.paymentStatus !== undefined) {
          payload.paymentStatus = updates.paymentStatus;
        }
        if (updates.maxDevices !== undefined && updates.plan !== 'pro') {
          payload.maxDevices = updates.maxDevices;
        }
        if (updates.note !== undefined) {
          payload.note = clip(updates.note, ACCESS_CONSTRAINTS.NOTE_MAX);
        }
        await updateDoc(doc(db, 'users', targetUid), payload);
        onNotify?.(
          isKm
            ? 'បានធ្វើបច្ចុប្បន្នភាពសិទ្ធិ និងគម្រោងអ្នកប្រើ!'
            : 'Updated user access and plan!'
        );
        return true;
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, path);
        } catch {
          onNotify?.(
            isKm ? 'មិនអាចកែប្រែសិទ្ធិអ្នកប្រើបានទេ' : 'Could not update user access.'
          );
        }
        return false;
      }
    },
    [billingConfig.durationMonths, isAdmin, isKm, onNotify, user]
  );

  const adminSaveBillingConfig = useCallback(
    async (next: BillingConfig) => {
      if (!user || !isAdmin) return false;
      const path = 'appConfig/billing';
      try {
        const cleanQr = next.qrImageUrl.trim().slice(0, 1000);
        if (cleanQr && !/^https:\/\/.+/i.test(cleanQr)) {
          onNotify?.(
            isKm
              ? 'តំណរូប QR ត្រូវតែចាប់ផ្ដើមដោយ https://'
              : 'QR image URL must start with https://'
          );
          return false;
        }
        await setDoc(doc(db, 'appConfig', 'billing'), {
          priceUsd: Math.min(1000, Math.max(0.5, Number(next.priceUsd) || DEFAULT_BILLING_CONFIG.priceUsd)),
          durationMonths: Math.min(60, Math.max(1, Math.round(Number(next.durationMonths) || 12))),
          proBonusText: clip(next.proBonusText, 240),
          bankName: clip(next.bankName, 80),
          accountName: clip(next.accountName, 100),
          accountNumber: clip(next.accountNumber, 60),
          qrImageUrl: cleanQr,
          khqrPayload: clip(next.khqrPayload, 500),
          contactTelegram: clip(next.contactTelegram, 160),
          updatedBy: clip(user.email || user.uid, 160),
          updatedAt: serverTimestamp(),
        });
        onNotify?.(
          isKm
            ? 'បានរក្សាទុកការកំណត់តម្លៃ និង QR បង់ប្រាក់!'
            : 'Saved billing & KHQR payment settings!'
        );
        return true;
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, path);
        } catch {
          onNotify?.(
            isKm ? 'មិនអាចរក្សាទុកការកំណត់បង់ប្រាក់បានទេ' : 'Failed to save billing settings.'
          );
        }
        return false;
      }
    },
    [isAdmin, isKm, onNotify, user]
  );

  const adminDeleteUser = useCallback(
    async (targetUid: string) => {
      if (!user || !isAdmin || targetUid === user.uid) return false;
      const path = `users/${targetUid}`;
      try {
        await deleteDoc(doc(db, 'users', targetUid));
        onNotify?.(isKm ? 'បានលុបគណនីចេញពីបញ្ជី' : 'User removed');
        return true;
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, path);
        } catch {
          onNotify?.(isKm ? 'លុបមិនបានជោគជ័យ' : 'Failed to remove user');
        }
        return false;
      }
    },
    [isAdmin, isKm, onNotify, user]
  );

  const logSharedLink = useCallback(
    async (input: LogSharedLinkInput): Promise<string | null> => {
      if (!user || !user.email || !isApproved) return null;
      const cleanUrl = clip(input.url, ACCESS_CONSTRAINTS.LINK_URL_MAX);
      if (!/^https?:\/\/.+/i.test(cleanUrl)) return null;
      const cleanCode = clip(input.code || 'LINK', ACCESS_CONSTRAINTS.LINK_CODE_MAX) || 'LINK';
      const cleanTitle = clip(input.title || input.tool, ACCESS_CONSTRAINTS.LINK_TITLE_MAX) || input.tool;
      const linkId = makeLinkId(input.tool, cleanCode);
      const path = `sharedLinks/${linkId}`;
      try {
        await setDoc(doc(db, 'sharedLinks', linkId), {
          title: cleanTitle,
          tool: input.tool,
          code: cleanCode,
          url: cleanUrl,
          ownerId: user.uid,
          ownerName: clip(
            profile?.displayName || user.displayName || user.email.split('@')[0] || 'Teacher',
            ACCESS_CONSTRAINTS.DISPLAY_NAME_MAX
          ),
          ownerEmail: clip(user.email, 160),
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return linkId;
      } catch (err) {
        if (isOfflineError(err)) return null;
        try {
          handleFirestoreError(err, OperationType.CREATE, path);
        } catch {
          // Do not interrupt user copy flow if telemetry write fails
        }
        return null;
      }
    },
    [isApproved, profile?.displayName, user]
  );

  const toggleSharedLinkActive = useCallback(
    async (linkId: string, nextActive: boolean) => {
      if (!user || !isApproved) return false;
      const path = `sharedLinks/${linkId}`;
      try {
        await updateDoc(doc(db, 'sharedLinks', linkId), {
          isActive: nextActive,
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.UPDATE, path);
        } catch {
          onNotify?.(isKm ? 'កែប្រែស្ថានភាពមិនបានជោគជ័យ' : 'Could not update link status');
        }
        return false;
      }
    },
    [isApproved, isKm, onNotify, user]
  );

  const deleteSharedLink = useCallback(
    async (linkId: string) => {
      if (!user || !isApproved) return false;
      const path = `sharedLinks/${linkId}`;
      try {
        await deleteDoc(doc(db, 'sharedLinks', linkId));
        onNotify?.(isKm ? 'បានលុបតំណរួចរាល់' : 'Link deleted');
        return true;
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, path);
        } catch {
          onNotify?.(isKm ? 'លុបតំណមិនបានជោគជ័យ' : 'Failed to delete link');
        }
        return false;
      }
    },
    [isApproved, isKm, onNotify, user]
  );

  return {
    authReady,
    user,
    profile,
    profileLoading,
    authBusy,
    accessError,
    isAdmin,
    isApproved,
    isPro,
    isProExpired,
    activePlan,
    billingConfig,
    isPending,
    isRejected,
    pendingCount,
    paymentPendingCount,
    pendingUsers,
    notificationPermission,
    enableBrowserNotifications,
    allUsers,
    sharedLinks,
    signInWithGoogle,
    signOutUser,
    updateOwnProfile,
    submitPlanRequest,
    adminUpdateUser,
    adminSaveBillingConfig,
    adminDeleteUser,
    logSharedLink,
    toggleSharedLinkActive,
    deleteSharedLink,
  };
}
