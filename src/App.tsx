import { useCallback, useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { AlertTriangle, Bell, Menu, Plus, X } from 'lucide-react';
import { AccountRegistrationView } from './components/AccountRegistrationView';
import { AdminConsoleView } from './components/AdminConsoleView';
import { ItemsDirectoryView } from './components/ItemsDirectoryView';
import { MatchLabView } from './components/MatchLabView';
import { NotificationsPopover } from './components/NotificationsPopover';
import { OverviewView } from './components/OverviewView';
import { RecoveryTrackerView } from './components/RecoveryTrackerView';
import { ReportItemModal, ReportSubmissionPayload } from './components/ReportItemModal';
import { SidebarNav, WorkspaceView } from './components/SidebarNav';
import { VerifyClaimModal, VerifyResultSummary } from './components/VerifyClaimModal';
import {
  callIntakeAgent,
  callMatchingAgent,
  callNotificationAgent,
  callRecoveryAgent,
  callVerificationAgent,
  fetchSampleData,
  registerDemoSecret,
} from './lib/agentClient';
import { auth, isBootstrapAdmin, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  DemoStoreState,
  checkFirestoreAdminDoc,
  clearDemoState,
  createFirestoreClaim,
  createFirestoreItemWithSecret,
  createFirestoreNotification,
  createFirestoreRecovery,
  fetchPublicItemsFromFirestore,
  fetchUserProfile,
  fetchUserWorkspaceCollections,
  getFirestoreItemSecret,
  loadDemoState,
  markFirestoreNotificationRead,
  saveDemoState,
  saveFirestoreMatch,
  saveUserRegistration,
  seedSampleItemsToFirestore,
  updateFirestoreClaimVerdict,
  updateFirestoreRecoveryStage,
} from './lib/finditService';
import {
  AgentActivityEntry,
  AgentName,
  CampusRole,
  ItemMatch,
  ItemType,
  NotificationItem,
  PreferredContact,
  PublicItem,
  RecoveryRecord,
  RecoveryStage,
  UserPrivateInfo,
  UserPublicProfile,
  VerificationClaim,
} from './types/findit';

const DEMO_DEFAULT_PROFILE: UserPublicProfile = {
  uid: 'demo-user-maya',
  displayName: 'Maya Lin',
  department: 'Computer Science',
  campusRole: 'student',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const DEMO_DEFAULT_PRIVATE: UserPrivateInfo = {
  uid: 'demo-user-maya',
  email: 'maya.lin@campus.edu',
  phone: '',
  preferredContact: 'in_app',
  updatedAt: new Date().toISOString(),
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);

  const [activeView, setActiveView] = useState<WorkspaceView>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [loadingData, setLoadingData] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const initialDemo = typeof window !== 'undefined' ? loadDemoState() : null;

  const [items, setItems] = useState<PublicItem[]>(initialDemo?.items || []);
  const [matches, setMatches] = useState<ItemMatch[]>(initialDemo?.matches || []);
  const [claims, setClaims] = useState<VerificationClaim[]>(initialDemo?.claims || []);
  const [recoveries, setRecoveries] = useState<RecoveryRecord[]>(initialDemo?.recoveries || []);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    initialDemo?.notifications || []
  );
  const [profile, setProfile] = useState<UserPublicProfile | null>(
    initialDemo?.profile || DEMO_DEFAULT_PROFILE
  );
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(
    initialDemo?.privateInfo || DEMO_DEFAULT_PRIVATE
  );
  const [demoRole, setDemoRole] = useState<'member' | 'admin'>(
    initialDemo?.demoRole || 'member'
  );

  const [activeAgent, setActiveAgent] = useState<AgentName | null>(null);
  const [traces, setTraces] = useState<AgentActivityEntry[]>([]);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportDefaultType, setReportDefaultType] = useState<ItemType>('lost');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [verifyTargetItem, setVerifyTargetItem] = useState<PublicItem | null>(null);
  const [verifyTargetMatch, setVerifyTargetMatch] = useState<ItemMatch | null>(null);
  const [verifySubmitting, setVerifySubmitting] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResultSummary | null>(null);

  const [isMatching, setIsMatching] = useState(false);

  const isCloudAuth = Boolean(firebaseUser);
  const isAdmin = isCloudAuth ? isBootstrapAdmin(firebaseUser) || hasAdminDoc : demoRole === 'admin';
  const currentUid = firebaseUser?.uid || profile?.uid || 'demo-user-maya';
  const currentUserName =
    profile?.displayName || firebaseUser?.displayName || firebaseUser?.email || 'Maya Lin';

  const appendTraces = useCallback((entries: AgentActivityEntry[]) => {
    setTraces((prev) => [...entries, ...prev].slice(0, 20));
  }, []);

  const persistDemo = useCallback(
    (next: Partial<DemoStoreState>) => {
      if (firebaseUser) return;
      const snapshot: DemoStoreState = {
        items: next.items ?? items,
        matches: next.matches ?? matches,
        claims: next.claims ?? claims,
        recoveries: next.recoveries ?? recoveries,
        notifications: next.notifications ?? notifications,
        profile: next.profile ?? profile ?? DEMO_DEFAULT_PROFILE,
        privateInfo: next.privateInfo ?? privateInfo ?? DEMO_DEFAULT_PRIVATE,
        demoRole: next.demoRole ?? demoRole,
      };
      saveDemoState(snapshot);
    },
    [firebaseUser, items, matches, claims, recoveries, notifications, profile, privateInfo, demoRole]
  );

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load workspace data when auth state resolves
  const hydrateWorkspace = useCallback(async () => {
    if (!authReady) return;
    setLoadingData(true);
    setErrorBanner(null);

    try {
      if (firebaseUser) {
        const [adminDocExists, userProfiles, publicItems] = await Promise.all([
          checkFirestoreAdminDoc(firebaseUser.uid),
          fetchUserProfile(firebaseUser.uid),
          fetchPublicItemsFromFirestore(),
        ]);

        const adminFlag = isBootstrapAdmin(firebaseUser) || adminDocExists;
        setHasAdminDoc(adminDocExists);

        const ws = await fetchUserWorkspaceCollections(firebaseUser.uid, adminFlag);

        setProfile(
          userProfiles.publicProfile || {
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || 'FINDIT Member',
            department: '',
            campusRole: 'student',
            photoUrl: firebaseUser.photoURL || '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }
        );
        setPrivateInfo(
          userProfiles.privateInfo || {
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            phone: '',
            preferredContact: 'in_app',
            updatedAt: new Date().toISOString(),
          }
        );

        setItems(publicItems);
        setMatches(ws.matches);
        setClaims(ws.claims);
        setRecoveries(ws.recoveries);
        setNotifications(ws.notifications);
      } else {
        const cached = loadDemoState();
        if (cached && Array.isArray(cached.items) && cached.items.length > 0) {
          setItems(cached.items);
          setMatches(cached.matches || []);
          setClaims(cached.claims || []);
          setRecoveries(cached.recoveries || []);
          setNotifications(cached.notifications || []);
          setProfile(cached.profile || DEMO_DEFAULT_PROFILE);
          setPrivateInfo(cached.privateInfo || DEMO_DEFAULT_PRIVATE);
          setDemoRole(cached.demoRole || 'member');
        } else {
          const sample = await fetchSampleData();
          const initial: DemoStoreState = {
            items: sample.items,
            matches: sample.matches,
            claims: sample.claims,
            recoveries: sample.recoveries,
            notifications: sample.notifications,
            profile: DEMO_DEFAULT_PROFILE,
            privateInfo: DEMO_DEFAULT_PRIVATE,
            demoRole: 'member',
          };
          saveDemoState(initial);
          setItems(initial.items);
          setMatches(initial.matches);
          setClaims(initial.claims);
          setRecoveries(initial.recoveries);
          setNotifications(initial.notifications);
          setProfile(initial.profile);
          setPrivateInfo(initial.privateInfo);
          setDemoRole('member');
        }
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setLoadingData(false);
    }
  }, [authReady, firebaseUser]);

  useEffect(() => {
    hydrateWorkspace();
  }, [hydrateWorkspace]);

  const handleSignInGoogle = async () => {
    setErrorBanner(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Google Sign-In failed or was cancelled.');
    }
  };

  const handleSignOut = async () => {
    setErrorBanner(null);
    try {
      await signOutUser();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Sign out failed.');
    }
  };

  const handleSaveProfile = async (input: {
    displayName: string;
    department: string;
    campusRole: CampusRole;
    phone: string;
    preferredContact: PreferredContact;
  }) => {
    const now = new Date().toISOString();
    if (firebaseUser) {
      const existing = await fetchUserProfile(firebaseUser.uid);
      await saveUserRegistration(firebaseUser, input, !existing.publicProfile);
    }
    const nextPub: UserPublicProfile = {
      uid: currentUid,
      displayName: input.displayName,
      department: input.department,
      campusRole: input.campusRole,
      photoUrl: firebaseUser?.photoURL || '',
      createdAt: profile?.createdAt || now,
      updatedAt: now,
    };
    const nextPriv: UserPrivateInfo = {
      uid: currentUid,
      email: firebaseUser?.email || privateInfo?.email || 'maya.lin@campus.edu',
      phone: input.phone,
      preferredContact: input.preferredContact,
      updatedAt: now,
    };
    setProfile(nextPub);
    setPrivateInfo(nextPriv);
    persistDemo({ profile: nextPub, privateInfo: nextPriv });
  };

  const handleReportSubmit = async (payload: ReportSubmissionPayload) => {
    setReportSubmitting(true);
    setErrorBanner(null);
    setActiveAgent('Intake Agent');

    try {
      const intake = await callIntakeAgent({
        type: payload.type,
        title: payload.title,
        category: payload.category,
        publicDescription: payload.publicDescription,
        locationArea: payload.locationArea,
        occurredAt: payload.occurredAt,
        privateDetails: payload.privateDetails,
        imageUrl: payload.imageUrl,
      });

      appendTraces(intake.traces);

      const now = new Date().toISOString();
      const itemId = makeId(payload.type);
      const finalQuestions =
        payload.verificationQuestions.length > 0
          ? payload.verificationQuestions
          : intake.suggestedQuestions;

      const newItem: PublicItem = {
        id: itemId,
        type: payload.type,
        title: payload.title,
        category: payload.category,
        publicDescription: intake.sanitizedDescription,
        locationArea: payload.locationArea,
        occurredAt: payload.occurredAt,
        ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
        status: 'open',
        aiSummary: intake.aiSummary,
        aiTags: intake.aiTags,
        aiColors: intake.aiColors,
        aiBrand: intake.aiBrand,
        verificationQuestions: finalQuestions.slice(0, 4),
        reporterId: currentUid,
        reporterDisplayName: currentUserName,
        isPublic: true,
        createdAt: now,
        updatedAt: now,
      };

      const secretPayload = {
        itemId,
        reporterId: currentUid,
        privateDetails: payload.privateDetails || 'Custodian verification record',
        expectedAnswers: payload.expectedAnswers,
        ...(payload.serialOrIdentifier ? { serialOrIdentifier: payload.serialOrIdentifier } : {}),
      };

      if (firebaseUser) {
        await createFirestoreItemWithSecret(newItem, secretPayload);
      } else {
        await registerDemoSecret(secretPayload);
      }

      // Run Matching Agent automatically against existing opposite-type items
      setActiveAgent('Matching Agent');
      const matchRes = await callMatchingAgent(newItem, items);
      appendTraces([matchRes.trace]);

      const newMatches: ItemMatch[] = matchRes.matches.map((m) => ({
        id: makeId('match'),
        ...m,
        status: 'suggested',
        createdByUid: currentUid,
        createdAt: now,
        updatedAt: now,
      }));

      if (newMatches.length > 0) {
        newItem.status = 'matched';
        if (firebaseUser) {
          for (const m of newMatches) {
            await saveFirestoreMatch(m);
          }
        }
      }

      let createdNotifs: NotificationItem[] = [];
      if (newMatches.length > 0 && newMatches[0].overallScore >= 65) {
        setActiveAgent('Notification Agent');
        const top = newMatches[0];
        const notifCopy = await callNotificationAgent({
          eventType: 'match_found',
          itemTitle: newItem.title,
          score: top.overallScore,
        });
        appendTraces([notifCopy.trace]);

        const notif: NotificationItem = {
          id: makeId('notif'),
          recipientUid: currentUid,
          senderUid: currentUid,
          agentName: 'Notification Agent',
          category: 'match_found',
          title: notifCopy.title,
          message: notifCopy.message,
          relatedId: top.id,
          read: false,
          createdAt: now,
        };
        if (firebaseUser) {
          await createFirestoreNotification(notif);
        }
        createdNotifs = [notif];
      }

      const nextItems = [newItem, ...items];
      const nextMatches = [...newMatches, ...matches];
      const nextNotifs = [...createdNotifs, ...notifications];

      setItems(nextItems);
      setMatches(nextMatches);
      setNotifications(nextNotifs);
      persistDemo({ items: nextItems, matches: nextMatches, notifications: nextNotifs });
      setActiveView(newMatches.length > 0 ? 'matches' : payload.type);
    } catch (err) {
      throw err;
    } finally {
      setActiveAgent(null);
      setReportSubmitting(false);
    }
  };

  const handleScanMatches = async (targetItem: PublicItem) => {
    setIsMatching(true);
    setActiveAgent('Matching Agent');
    setErrorBanner(null);

    try {
      const matchRes = await callMatchingAgent(targetItem, items);
      appendTraces([matchRes.trace]);

      const now = new Date().toISOString();
      const existingPairKeys = new Set(matches.map((m) => `${m.lostItemId}::${m.foundItemId}`));

      const freshMatches: ItemMatch[] = [];
      const updatedMatches = [...matches];

      for (const candidate of matchRes.matches) {
        const key = `${candidate.lostItemId}::${candidate.foundItemId}`;
        const existingIdx = updatedMatches.findIndex(
          (m) => `${m.lostItemId}::${m.foundItemId}` === key
        );
        if (existingIdx >= 0) {
          updatedMatches[existingIdx] = {
            ...updatedMatches[existingIdx],
            overallScore: candidate.overallScore,
            visualScore: candidate.visualScore,
            descriptionScore: candidate.descriptionScore,
            locationScore: candidate.locationScore,
            timeScore: candidate.timeScore,
            explanation: candidate.explanation,
            factors: candidate.factors,
            updatedAt: now,
          };
        } else if (!existingPairKeys.has(key)) {
          const created: ItemMatch = {
            id: makeId('match'),
            ...candidate,
            status: 'suggested',
            createdByUid: currentUid,
            createdAt: now,
            updatedAt: now,
          };
          freshMatches.push(created);
          if (firebaseUser) {
            await saveFirestoreMatch(created);
          }
        }
      }

      const combined = [...freshMatches, ...updatedMatches];
      setMatches(combined);
      persistDemo({ matches: combined });
      setActiveView('matches');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Matching Agent failed.');
    } finally {
      setActiveAgent(null);
      setIsMatching(false);
    }
  };

  const openVerifyForMatch = (match: ItemMatch) => {
    const found = items.find((i) => i.id === match.foundItemId) || null;
    setVerifyTargetMatch(match);
    setVerifyTargetItem(found);
    setVerifyResult(null);
    setVerifyModalOpen(true);
  };

  const openVerifyForFoundItem = (foundItem: PublicItem) => {
    const existingMatch =
      matches.find((m) => m.foundItemId === foundItem.id && m.status !== 'dismissed') || null;
    setVerifyTargetMatch(existingMatch);
    setVerifyTargetItem(foundItem);
    setVerifyResult(null);
    setVerifyModalOpen(true);
  };

  const handleSubmitVerification = async (submittedAnswers: string[]) => {
    if (!verifyTargetItem) return;
    setVerifySubmitting(true);
    setActiveAgent('Verification Agent');
    setErrorBanner(null);

    try {
      let secretRubric:
        | { privateDetails: string; expectedAnswers: string[]; serialOrIdentifier?: string }
        | undefined;
      if (firebaseUser && (verifyTargetItem.reporterId === currentUid || isAdmin)) {
        const sec = await getFirestoreItemSecret(verifyTargetItem.id);
        if (sec) {
          secretRubric = {
            privateDetails: sec.privateDetails,
            expectedAnswers: sec.expectedAnswers,
            serialOrIdentifier: sec.serialOrIdentifier,
          };
        }
      }

      const verRes = await callVerificationAgent({
        itemId: verifyTargetItem.id,
        itemTitle: verifyTargetItem.title,
        questions: verifyTargetItem.verificationQuestions || [],
        submittedAnswers,
        secretRubric,
      });

      appendTraces([verRes.trace]);

      const now = new Date().toISOString();
      const claimId = makeId('claim');
      const matchId = verifyTargetMatch?.id || makeId('direct-claim');

      const claimStatus: VerificationClaim['status'] = verRes.pendingCustodianReview
        ? 'pending_ai'
        : verRes.decision === 'verified'
          ? 'authorized'
          : verRes.decision === 'uncertain_admin_review'
            ? 'needs_admin_review'
            : 'rejected';

      const newClaim: VerificationClaim = {
        id: claimId,
        matchId,
        itemId: verifyTargetItem.id,
        claimantId: currentUid,
        claimantName: currentUserName,
        itemReporterId: verifyTargetItem.reporterId,
        submittedAnswers,
        verificationScore: verRes.verificationScore,
        aiDecision: verRes.decision,
        aiReasoning: verRes.reasoning,
        status: claimStatus,
        createdAt: now,
        updatedAt: now,
      };

      if (firebaseUser) {
        // On Firestore, initial claimant create adheres to status: pending_ai rule
        await createFirestoreClaim({
          ...newClaim,
          status: 'pending_ai',
          aiDecision: 'pending',
        });
        if (!verRes.pendingCustodianReview && (verifyTargetItem.reporterId === currentUid || isAdmin)) {
          await updateFirestoreClaimVerdict(claimId, {
            verificationScore: verRes.verificationScore,
            aiDecision: verRes.decision,
            aiReasoning: verRes.reasoning,
            status: claimStatus,
          });
        }
      }

      let nextRecoveries = recoveries;
      let nextNotifs = notifications;

      if (claimStatus === 'authorized') {
        setActiveAgent('Recovery Agent');
        const recPlan = await callRecoveryAgent({
          itemTitle: verifyTargetItem.title,
          locationArea: verifyTargetItem.locationArea,
          claimId,
        });
        appendTraces([recPlan.trace]);

        const recovery: RecoveryRecord = {
          id: makeId('rec'),
          claimId,
          matchId,
          itemId: verifyTargetItem.id,
          itemTitle: verifyTargetItem.title,
          claimantId: currentUid,
          finderId: verifyTargetItem.reporterId,
          handoverCode: recPlan.handoverCode,
          pickupLocation: recPlan.pickupLocation,
          pickupWindow: recPlan.pickupWindow,
          stage: 'authorized',
          agentNotes: recPlan.agentNotes,
          createdAt: now,
          updatedAt: now,
        };
        if (firebaseUser) {
          await createFirestoreRecovery(recovery);
        }
        nextRecoveries = [recovery, ...recoveries];

        setActiveAgent('Notification Agent');
        const notifCopy = await callNotificationAgent({
          eventType: 'recovery_authorized',
          itemTitle: verifyTargetItem.title,
          score: verRes.verificationScore,
          handoverCode: recPlan.handoverCode,
        });
        appendTraces([notifCopy.trace]);

        const notif: NotificationItem = {
          id: makeId('notif'),
          recipientUid: currentUid,
          senderUid: currentUid,
          agentName: 'Recovery Agent',
          category: 'recovery_update',
          title: notifCopy.title,
          message: notifCopy.message,
          relatedId: recovery.id,
          read: false,
          createdAt: now,
        };
        if (firebaseUser) await createFirestoreNotification(notif);
        nextNotifs = [notif, ...notifications];
      } else if (claimStatus === 'needs_admin_review') {
        setActiveAgent('Notification Agent');
        const notifCopy = await callNotificationAgent({
          eventType: 'admin_review',
          itemTitle: verifyTargetItem.title,
          score: verRes.verificationScore,
          decision: 'needs_admin_review',
        });
        appendTraces([notifCopy.trace]);

        const notif: NotificationItem = {
          id: makeId('notif'),
          recipientUid: currentUid,
          senderUid: currentUid,
          agentName: 'Verification Agent',
          category: 'admin_review',
          title: notifCopy.title,
          message: notifCopy.message,
          relatedId: claimId,
          read: false,
          createdAt: now,
        };
        if (firebaseUser) await createFirestoreNotification(notif);
        nextNotifs = [notif, ...notifications];
      }

      const nextClaims = [newClaim, ...claims];
      const nextMatches = verifyTargetMatch
        ? matches.map((m) =>
            m.id === verifyTargetMatch.id
              ? {
                  ...m,
                  status:
                    claimStatus === 'authorized'
                      ? ('verified' as const)
                      : claimStatus === 'needs_admin_review'
                        ? ('admin_review' as const)
                        : ('claim_pending' as const),
                  updatedAt: now,
                }
              : m
          )
        : matches;

      setClaims(nextClaims);
      setMatches(nextMatches);
      setRecoveries(nextRecoveries);
      setNotifications(nextNotifs);
      persistDemo({
        claims: nextClaims,
        matches: nextMatches,
        recoveries: nextRecoveries,
        notifications: nextNotifs,
      });

      setVerifyResult({
        verificationScore: verRes.verificationScore,
        decision: verRes.decision,
        reasoning: verRes.reasoning,
        pendingCustodianReview: verRes.pendingCustodianReview,
      });
    } catch (err) {
      throw err;
    } finally {
      setActiveAgent(null);
      setVerifySubmitting(false);
    }
  };

  const handleApproveClaim = async (claim: VerificationClaim, adminNote: string) => {
    setErrorBanner(null);
    setActiveAgent('Recovery Agent');
    try {
      const targetItem = items.find((i) => i.id === claim.itemId);
      const itemTitle = targetItem?.title || claim.itemId;
      const locationArea = targetItem?.locationArea || 'Campus Safety Desk';

      const recPlan = await callRecoveryAgent({
        itemTitle,
        locationArea,
        claimId: claim.id,
      });
      appendTraces([recPlan.trace]);

      const now = new Date().toISOString();
      const reviewer = firebaseUser?.email || 'Admin Reviewer';

      if (firebaseUser) {
        await updateFirestoreClaimVerdict(claim.id, {
          status: 'authorized',
          aiDecision: 'verified',
          adminNote,
          reviewedBy: reviewer,
        });
      }

      const recovery: RecoveryRecord = {
        id: makeId('rec'),
        claimId: claim.id,
        matchId: claim.matchId,
        itemId: claim.itemId,
        itemTitle,
        claimantId: claim.claimantId,
        finderId: claim.itemReporterId,
        handoverCode: recPlan.handoverCode,
        pickupLocation: recPlan.pickupLocation,
        pickupWindow: recPlan.pickupWindow,
        stage: 'authorized',
        agentNotes: recPlan.agentNotes,
        createdAt: now,
        updatedAt: now,
      };
      if (firebaseUser) {
        await createFirestoreRecovery(recovery);
      }

      setActiveAgent('Notification Agent');
      const notifCopy = await callNotificationAgent({
        eventType: 'admin_approved',
        itemTitle,
        handoverCode: recPlan.handoverCode,
      });
      appendTraces([notifCopy.trace]);

      const notif: NotificationItem = {
        id: makeId('notif'),
        recipientUid: claim.claimantId,
        senderUid: currentUid,
        agentName: 'Notification Agent',
        category: 'recovery_update',
        title: notifCopy.title,
        message: notifCopy.message,
        relatedId: recovery.id,
        read: false,
        createdAt: now,
      };
      if (firebaseUser) await createFirestoreNotification(notif);

      const nextClaims = claims.map((c) =>
        c.id === claim.id
          ? {
              ...c,
              status: 'authorized' as const,
              aiDecision: 'verified' as const,
              adminNote,
              reviewedBy: reviewer,
              updatedAt: now,
            }
          : c
      );
      const nextMatches = matches.map((m) =>
        m.id === claim.matchId ? { ...m, status: 'verified' as const, updatedAt: now } : m
      );
      const nextRecoveries = [recovery, ...recoveries];
      const nextNotifs = [notif, ...notifications];

      setClaims(nextClaims);
      setMatches(nextMatches);
      setRecoveries(nextRecoveries);
      setNotifications(nextNotifs);
      persistDemo({
        claims: nextClaims,
        matches: nextMatches,
        recoveries: nextRecoveries,
        notifications: nextNotifs,
      });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Admin approval failed.');
    } finally {
      setActiveAgent(null);
    }
  };

  const handleRejectClaim = async (claim: VerificationClaim, adminNote: string) => {
    setErrorBanner(null);
    const now = new Date().toISOString();
    const reviewer = firebaseUser?.email || 'Admin Reviewer';
    try {
      if (firebaseUser) {
        await updateFirestoreClaimVerdict(claim.id, {
          status: 'rejected',
          aiDecision: 'rejected',
          adminNote,
          reviewedBy: reviewer,
        });
      }
      const nextClaims = claims.map((c) =>
        c.id === claim.id
          ? {
              ...c,
              status: 'rejected' as const,
              aiDecision: 'rejected' as const,
              adminNote,
              reviewedBy: reviewer,
              updatedAt: now,
            }
          : c
      );
      setClaims(nextClaims);
      persistDemo({ claims: nextClaims });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to reject claim.');
    }
  };

  const handleRunCustodianVerify = async (claim: VerificationClaim) => {
    setErrorBanner(null);
    setActiveAgent('Verification Agent');
    try {
      const targetItem = items.find((i) => i.id === claim.itemId);
      let secretRubric;
      if (firebaseUser) {
        const sec = await getFirestoreItemSecret(claim.itemId);
        if (sec) {
          secretRubric = {
            privateDetails: sec.privateDetails,
            expectedAnswers: sec.expectedAnswers,
            serialOrIdentifier: sec.serialOrIdentifier,
          };
        }
      }
      const verRes = await callVerificationAgent({
        itemId: claim.itemId,
        itemTitle: targetItem?.title || claim.itemId,
        questions: targetItem?.verificationQuestions || [],
        submittedAnswers: claim.submittedAnswers,
        secretRubric,
      });
      appendTraces([verRes.trace]);
      const nextStatus: VerificationClaim['status'] =
        verRes.decision === 'verified'
          ? 'authorized'
          : verRes.decision === 'uncertain_admin_review'
            ? 'needs_admin_review'
            : 'rejected';

      if (firebaseUser) {
        await updateFirestoreClaimVerdict(claim.id, {
          verificationScore: verRes.verificationScore,
          aiDecision: verRes.decision,
          aiReasoning: verRes.reasoning,
          status: nextStatus,
        });
      }

      const nextClaims = claims.map((c) =>
        c.id === claim.id
          ? {
              ...c,
              verificationScore: verRes.verificationScore,
              aiDecision: verRes.decision,
              aiReasoning: verRes.reasoning,
              status: nextStatus,
              updatedAt: new Date().toISOString(),
            }
          : c
      );
      setClaims(nextClaims);
      persistDemo({ claims: nextClaims });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Custodian AI verification failed.');
    } finally {
      setActiveAgent(null);
    }
  };

  const handleAdvanceRecoveryStage = async (
    recovery: RecoveryRecord,
    nextStage: RecoveryStage
  ) => {
    setErrorBanner(null);
    const now = new Date().toISOString();
    try {
      if (firebaseUser) {
        await updateFirestoreRecoveryStage(recovery.id, nextStage);
      }
      const nextRecoveries = recoveries.map((r) =>
        r.id === recovery.id ? { ...r, stage: nextStage, updatedAt: now } : r
      );
      let nextItems = items;
      let nextMatches = matches;
      if (nextStage === 'recovered') {
        nextItems = items.map((i) =>
          i.id === recovery.itemId ? { ...i, status: 'recovered' as const, updatedAt: now } : i
        );
        nextMatches = matches.map((m) =>
          m.id === recovery.matchId ? { ...m, status: 'recovered' as const, updatedAt: now } : m
        );
      }
      setRecoveries(nextRecoveries);
      setItems(nextItems);
      setMatches(nextMatches);
      persistDemo({ recoveries: nextRecoveries, items: nextItems, matches: nextMatches });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to update recovery stage.');
    }
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    if (firebaseUser) {
      await markFirestoreNotificationRead(notifId);
    }
    const next = notifications.map((n) => (n.id === notifId ? { ...n, read: true } : n));
    setNotifications(next);
    persistDemo({ notifications: next });
  };

  const handleDismissMatch = (matchId: string) => {
    const next = matches.map((m) =>
      m.id === matchId ? { ...m, status: 'dismissed' as const, updatedAt: new Date().toISOString() } : m
    );
    setMatches(next);
    persistDemo({ matches: next });
  };

  const handleSeedSampleToCloud = async () => {
    if (!firebaseUser) return;
    setErrorBanner(null);
    try {
      const sample = await fetchSampleData();
      const count = await seedSampleItemsToFirestore(firebaseUser, sample.items);
      if (count > 0) {
        await hydrateWorkspace();
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to seed sample items.');
    }
  };

  const handleResetDemoData = async () => {
    clearDemoState();
    await hydrateWorkspace();
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const viewTitles: Record<WorkspaceView, string> = {
    overview: 'Overview',
    lost: 'Lost Items',
    found: 'Found Items',
    matches: 'AI Match Lab',
    recovery: 'Recovery Tracker',
    admin: 'Admin Console',
    account: 'Account & Profile',
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <SidebarNav
        activeView={activeView}
        onSelectView={setActiveView}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={{
          lost: items.filter((i) => i.type === 'lost' && i.status !== 'recovered').length,
          found: items.filter((i) => i.type === 'found' && i.status !== 'recovered').length,
          matches: matches.filter((m) => m.status !== 'dismissed').length,
          recoveries: recoveries.length,
          adminPending: claims.filter((c) => c.status === 'needs_admin_review').length,
        }}
        activeAgent={activeAgent}
        latestTraces={traces}
        userLabel={currentUserName}
        isCloudAuth={isCloudAuth}
        isAdmin={isAdmin}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-14 lg:h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">FINDIT AI</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {viewTitles[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isCloudAuth && (
              <button
                type="button"
                onClick={handleSignInGoogle}
                className="hidden sm:inline-flex px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Sign in with Google
              </button>
            )}

            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="font-mono-tabular absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-blue-700 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setReportDefaultType(activeView === 'found' ? 'found' : 'lost');
                setReportModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Report Item
            </button>
          </div>

          <NotificationsPopover
            open={notifOpen}
            onClose={() => setNotifOpen(false)}
            notifications={notifications}
            onMarkRead={handleMarkNotificationRead}
            onSelectNotification={(n) => {
              if (n.category === 'match_found') setActiveView('matches');
              else if (n.category === 'admin_review') setActiveView('admin');
              else if (n.category === 'recovery_update') setActiveView('recovery');
            }}
          />
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {errorBanner && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-950 flex items-start justify-between gap-3 text-sm"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">Action could not be completed</p>
                  <p className="text-xs text-red-800 mt-0.5">{errorBanner}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Dismiss error banner"
                className="p-1 text-red-700 hover:bg-red-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeView === 'overview' && (
            <OverviewView
              items={items}
              matches={matches}
              claims={claims}
              recoveries={recoveries}
              traces={traces}
              activeAgent={activeAgent}
              onNavigate={setActiveView}
              onOpenReportModal={(type) => {
                setReportDefaultType(type || 'lost');
                setReportModalOpen(true);
              }}
              onOpenVerifyModal={openVerifyForMatch}
            />
          )}

          {activeView === 'lost' && (
            <ItemsDirectoryView
              mode="lost"
              items={items}
              loading={loadingData}
              isMatching={isMatching}
              onOpenReportModal={(type) => {
                setReportDefaultType(type);
                setReportModalOpen(true);
              }}
              onRunMatchingForItem={handleScanMatches}
              onStartClaimForItem={openVerifyForFoundItem}
            />
          )}

          {activeView === 'found' && (
            <ItemsDirectoryView
              mode="found"
              items={items}
              loading={loadingData}
              isMatching={isMatching}
              onOpenReportModal={(type) => {
                setReportDefaultType(type);
                setReportModalOpen(true);
              }}
              onRunMatchingForItem={handleScanMatches}
              onStartClaimForItem={openVerifyForFoundItem}
            />
          )}

          {activeView === 'matches' && (
            <MatchLabView
              items={items}
              matches={matches}
              isMatching={isMatching}
              onScanMatchesForItem={handleScanMatches}
              onOpenVerifyModal={openVerifyForMatch}
              onDismissMatch={handleDismissMatch}
            />
          )}

          {activeView === 'recovery' && (
            <RecoveryTrackerView
              recoveries={recoveries}
              onAdvanceStage={handleAdvanceRecoveryStage}
            />
          )}

          {activeView === 'admin' && (
            <AdminConsoleView
              isAdmin={isAdmin}
              isCloudAuth={isCloudAuth}
              items={items}
              matches={matches}
              claims={claims}
              onApproveClaim={handleApproveClaim}
              onRejectClaim={handleRejectClaim}
              onRunCustodianVerify={handleRunCustodianVerify}
              onSeedSampleToCloud={handleSeedSampleToCloud}
              onResetDemoData={handleResetDemoData}
              onSwitchToDemoAdmin={() => {
                setDemoRole('admin');
                persistDemo({ demoRole: 'admin' });
              }}
            />
          )}

          {activeView === 'account' && (
            <AccountRegistrationView
              isCloudAuth={isCloudAuth}
              isAdmin={isAdmin}
              demoRole={demoRole}
              profile={profile}
              privateInfo={privateInfo}
              myItems={items.filter((i) => i.reporterId === currentUid)}
              myClaims={claims.filter((c) => c.claimantId === currentUid)}
              onSignInGoogle={handleSignInGoogle}
              onSignOut={handleSignOut}
              onSaveProfile={handleSaveProfile}
              onToggleDemoRole={(role) => {
                setDemoRole(role);
                persistDemo({ demoRole: role });
              }}
            />
          )}
        </main>
      </div>

      <ReportItemModal
        open={reportModalOpen}
        defaultType={reportDefaultType}
        submitting={reportSubmitting}
        onClose={() => setReportModalOpen(false)}
        onSubmit={handleReportSubmit}
      />

      <VerifyClaimModal
        open={verifyModalOpen}
        foundItem={verifyTargetItem}
        match={verifyTargetMatch}
        submitting={verifySubmitting}
        result={verifyResult}
        onClose={() => setVerifyModalOpen(false)}
        onSubmitAnswers={handleSubmitVerification}
        onGoToRecovery={() => setActiveView('recovery')}
        onGoToAdmin={() => setActiveView('admin')}
      />
    </div>
  );
}
