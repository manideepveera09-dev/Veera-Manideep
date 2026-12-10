import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  CampusRole,
  ItemMatch,
  ItemSecret,
  NotificationItem,
  PreferredContact,
  PublicItem,
  RecoveryRecord,
  UserPrivateInfo,
  UserPublicProfile,
  VerificationClaim,
} from '../types/findit';
import { OperationType, db, handleFirestoreError } from './firebase';

const DEMO_STORAGE_KEY = 'findit_demo_state_v3';

export interface DemoStoreState {
  items: PublicItem[];
  matches: ItemMatch[];
  claims: VerificationClaim[];
  recoveries: RecoveryRecord[];
  notifications: NotificationItem[];
  profile: UserPublicProfile;
  privateInfo: UserPrivateInfo;
  demoRole: 'member' | 'admin';
}

export function loadDemoState(): DemoStoreState | null {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as DemoStoreState;
  } catch {
    return null;
  }
}

export function saveDemoState(state: DemoStoreState): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors on localStorage
  }
}

export function clearDemoState(): void {
  try {
    localStorage.removeItem(DEMO_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function checkFirestoreAdminDoc(uid: string): Promise<boolean> {
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchUserProfile(uid: string): Promise<{
  publicProfile: UserPublicProfile | null;
  privateInfo: UserPrivateInfo | null;
}> {
  try {
    const [pubSnap, privSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid, 'public', 'profile')),
      getDoc(doc(db, 'users', uid, 'private', 'info')),
    ]);

    const pub = pubSnap.exists() ? pubSnap.data() : null;
    const priv = privSnap.exists() ? privSnap.data() : null;

    return {
      publicProfile: pub
        ? {
            uid: pub.uid,
            displayName: pub.displayName,
            department: pub.department,
            campusRole: pub.campusRole,
            photoUrl: pub.photoUrl,
            createdAt: toIso(pub.createdAt),
            updatedAt: toIso(pub.updatedAt),
          }
        : null,
      privateInfo: priv
        ? {
            uid: priv.uid,
            email: priv.email,
            phone: priv.phone,
            preferredContact: priv.preferredContact,
            updatedAt: toIso(priv.updatedAt),
          }
        : null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function saveUserRegistration(
  user: User,
  input: {
    displayName: string;
    department: string;
    campusRole: CampusRole;
    phone: string;
    preferredContact: PreferredContact;
  },
  isNewProfile: boolean
): Promise<void> {
  const pubRef = doc(db, 'users', user.uid, 'public', 'profile');
  const privRef = doc(db, 'users', user.uid, 'private', 'info');

  try {
    const batch = writeBatch(db);
    if (isNewProfile) {
      batch.set(pubRef, {
        uid: user.uid,
        displayName: input.displayName.trim().slice(0, 80),
        department: input.department.trim().slice(0, 80),
        campusRole: input.campusRole,
        photoUrl: (user.photoURL || '').slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(privRef, {
        uid: user.uid,
        email: (user.email || '').slice(0, 160),
        phone: input.phone.trim().slice(0, 32),
        preferredContact: input.preferredContact,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(pubRef, {
        displayName: input.displayName.trim().slice(0, 80),
        department: input.department.trim().slice(0, 80),
        campusRole: input.campusRole,
        updatedAt: serverTimestamp(),
      });
      batch.set(
        privRef,
        {
          uid: user.uid,
          email: (user.email || '').slice(0, 160),
          phone: input.phone.trim().slice(0, 32),
          preferredContact: input.preferredContact,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function fetchPublicItemsFromFirestore(): Promise<PublicItem[]> {
  try {
    const q = query(
      collection(db, 'items'),
      where('isPublic', '==', true),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...data,
        id: d.id,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      } as PublicItem;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'items');
  }
}

export async function fetchUserWorkspaceCollections(
  uid: string,
  isAdmin: boolean
): Promise<{
  matches: ItemMatch[];
  claims: VerificationClaim[];
  recoveries: RecoveryRecord[];
  notifications: NotificationItem[];
}> {
  try {
    const matchesPromise = isAdmin
      ? getDocs(query(collection(db, 'matches'), orderBy('createdAt', 'desc'), limit(50)))
      : Promise.all([
          getDocs(query(collection(db, 'matches'), where('lostReporterId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'matches'), where('foundReporterId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'matches'), where('createdByUid', '==', uid), limit(30))),
        ]);

    const claimsPromise = isAdmin
      ? getDocs(query(collection(db, 'claims'), orderBy('createdAt', 'desc'), limit(50)))
      : Promise.all([
          getDocs(query(collection(db, 'claims'), where('claimantId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'claims'), where('itemReporterId', '==', uid), limit(30))),
        ]);

    const recPromise = isAdmin
      ? getDocs(query(collection(db, 'recoveries'), orderBy('createdAt', 'desc'), limit(50)))
      : Promise.all([
          getDocs(query(collection(db, 'recoveries'), where('claimantId', '==', uid), limit(30))),
          getDocs(query(collection(db, 'recoveries'), where('finderId', '==', uid), limit(30))),
        ]);

    const notifPromise = getDocs(
      query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(40))
    );

    const [mRes, cRes, rRes, nSnap] = await Promise.all([
      matchesPromise,
      claimsPromise,
      recPromise,
      notifPromise,
    ]);

    const dedupe = <T extends { id: string }>(
      snaps: Array<{ docs: Array<{ id: string; data: () => Record<string, unknown> }> }>
    ): T[] => {
      const map = new Map<string, T>();
      for (const s of snaps) {
        for (const d of s.docs) {
          const data = d.data();
          map.set(d.id, {
            ...data,
            id: d.id,
            createdAt: toIso(data.createdAt),
            updatedAt: data.updatedAt ? toIso(data.updatedAt) : toIso(data.createdAt),
          } as unknown as T);
        }
      }
      return Array.from(map.values()).sort((a, b) =>
        String((b as { createdAt?: string }).createdAt || '').localeCompare(
          String((a as { createdAt?: string }).createdAt || '')
        )
      );
    };

    const matches = Array.isArray(mRes)
      ? dedupe<ItemMatch>(mRes)
      : dedupe<ItemMatch>([mRes]);
    const claims = Array.isArray(cRes)
      ? dedupe<VerificationClaim>(cRes)
      : dedupe<VerificationClaim>([cRes]);
    const recoveries = Array.isArray(rRes)
      ? dedupe<RecoveryRecord>(rRes)
      : dedupe<RecoveryRecord>([rRes]);
    const notifications = dedupe<NotificationItem>([nSnap]);

    return { matches, claims, recoveries, notifications };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workspace-collections');
  }
}

export async function createFirestoreItemWithSecret(
  item: Omit<PublicItem, 'createdAt' | 'updatedAt'>,
  secret: Omit<ItemSecret, 'createdAt' | 'updatedAt'>
): Promise<void> {
  try {
    const itemRef = doc(db, 'items', item.id);
    const secretRef = doc(db, 'item_secrets', item.id);

    await setDoc(itemRef, {
      ...item,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(secretRef, {
      ...secret,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `items/${item.id}`);
  }
}

export async function getFirestoreItemSecret(itemId: string): Promise<ItemSecret | null> {
  try {
    const snap = await getDoc(doc(db, 'item_secrets', itemId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      ...d,
      createdAt: toIso(d.createdAt),
      updatedAt: toIso(d.updatedAt),
    } as ItemSecret;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `item_secrets/${itemId}`);
  }
}

export async function saveFirestoreMatch(
  match: Omit<ItemMatch, 'createdAt' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'matches', match.id), {
      ...match,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `matches/${match.id}`);
  }
}

export async function createFirestoreClaim(
  claim: Omit<VerificationClaim, 'createdAt' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'claims', claim.id), {
      ...claim,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `claims/${claim.id}`);
  }
}

export async function updateFirestoreClaimVerdict(
  claimId: string,
  updates: Partial<
    Pick<
      VerificationClaim,
      'verificationScore' | 'aiDecision' | 'aiReasoning' | 'status' | 'adminNote' | 'reviewedBy'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'claims', claimId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `claims/${claimId}`);
  }
}

export async function createFirestoreRecovery(
  recovery: Omit<RecoveryRecord, 'createdAt' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'recoveries', recovery.id), {
      ...recovery,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `recoveries/${recovery.id}`);
  }
}

export async function updateFirestoreRecoveryStage(
  recoveryId: string,
  stage: RecoveryRecord['stage'],
  agentNotes?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'recoveries', recoveryId), {
      stage,
      ...(agentNotes ? { agentNotes } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `recoveries/${recoveryId}`);
  }
}

export async function createFirestoreNotification(
  notif: Omit<NotificationItem, 'createdAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'notifications', notif.id), {
      ...notif,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${notif.id}`);
  }
}

export async function markFirestoreNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      read: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function seedSampleItemsToFirestore(
  user: User,
  sampleItems: PublicItem[]
): Promise<number> {
  try {
    const existingSnap = await getDocs(query(collection(db, 'items'), where('isPublic', '==', true), limit(1)));
    if (!existingSnap.empty) {
      return 0;
    }

    const batch = writeBatch(db);
    const subset = sampleItems.slice(0, 6);
    for (const item of subset) {
      const ref = doc(db, 'items', `${item.id}-${user.uid.slice(0, 6)}`);
      batch.set(ref, {
        ...item,
        id: ref.id,
        reporterId: user.uid,
        reporterDisplayName: user.displayName || item.reporterDisplayName,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return subset.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'items/seed');
  }
}
