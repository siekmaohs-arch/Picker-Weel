import { useCallback, useEffect, useState } from 'react';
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

export function useUserAccess(onNotify?: (msg: string) => void, isKm = true) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);

  // Admin & owner tracking lists
  const [allUsers, setAllUsers] = useState<UserProfileRecord[]>([]);
  const [sharedLinks, setSharedLinks] = useState<SharedLinkRecord[]>([]);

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

  const isPending = Boolean(user) && !isApproved && profile?.status !== 'rejected';
  const isRejected = Boolean(user) && !isAdmin && profile?.status === 'rejected';
  const pendingCount = allUsers.filter((u) => u.status === 'pending').length;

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
        if (!snap.exists() && !cancelled) {
          const isInitialAdmin =
            email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();
          const safeName =
            clip(user.displayName || email.split('@')[0] || 'Teacher', ACCESS_CONSTRAINTS.DISPLAY_NAME_MAX) ||
            'Teacher';
          const payload: Record<string, unknown> = {
            uid,
            email: clip(email, 160),
            displayName: safeName,
            role: isInitialAdmin ? 'admin' : 'user',
            status: isInitialAdmin ? 'approved' : 'pending',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (user.photoURL && user.photoURL.length <= 500) {
            payload.photoURL = user.photoURL;
          }
          if (isInitialAdmin) {
            payload.approvedBy = email;
            payload.approvedAt = serverTimestamp();
          }
          await setDoc(userDocRef, payload);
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

  // Admin: live list of all registered users
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setAllUsers([]);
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

  const adminUpdateUser = useCallback(
    async (
      targetUid: string,
      updates: { role?: UserRole; status?: UserApprovalStatus; note?: string }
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
        if (updates.note !== undefined) {
          payload.note = clip(updates.note, ACCESS_CONSTRAINTS.NOTE_MAX);
        }
        await updateDoc(doc(db, 'users', targetUid), payload);
        onNotify?.(
          isKm
            ? 'បានធ្វើបច្ចុប្បន្នភាពសិទ្ធិអ្នកប្រើប្រាស់!'
            : 'Updated user access!'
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
    isPending,
    isRejected,
    pendingCount,
    allUsers,
    sharedLinks,
    signInWithGoogle,
    signOutUser,
    updateOwnProfile,
    adminUpdateUser,
    adminDeleteUser,
    logSharedLink,
    toggleSharedLinkActive,
    deleteSharedLink,
  };
}
