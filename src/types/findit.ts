export type ItemType = 'lost' | 'found';

export type ItemCategory =
  | 'Electronics'
  | 'Wallets & IDs'
  | 'Keys & Access'
  | 'Bags & Sleeves'
  | 'Bottles & Gear'
  | 'Optics & Audio'
  | 'Other';

export const ITEM_CATEGORIES: ItemCategory[] = [
  'Electronics',
  'Wallets & IDs',
  'Keys & Access',
  'Bags & Sleeves',
  'Bottles & Gear',
  'Optics & Audio',
  'Other',
];

export type ItemStatus = 'open' | 'matched' | 'verifying' | 'recovered' | 'closed';

export type MatchStatus =
  | 'suggested'
  | 'claim_pending'
  | 'verified'
  | 'admin_review'
  | 'dismissed'
  | 'recovered';

export type ClaimDecision = 'pending' | 'verified' | 'uncertain_admin_review' | 'rejected';

export type ClaimStatus =
  | 'pending_ai'
  | 'needs_admin_review'
  | 'authorized'
  | 'rejected'
  | 'recovered';

export type RecoveryStage =
  | 'authorized'
  | 'pickup_scheduled'
  | 'handover_confirmed'
  | 'recovered';

export type NotificationCategory =
  | 'match_found'
  | 'verification_update'
  | 'admin_review'
  | 'recovery_update';

export type CampusRole = 'student' | 'faculty' | 'staff' | 'visitor';
export type PreferredContact = 'email' | 'sms' | 'in_app';

export type AgentName =
  | 'Intake Agent'
  | 'Vision Agent'
  | 'Matching Agent'
  | 'Verification Agent'
  | 'Notification Agent'
  | 'Recovery Agent';

export type AgentRunState = 'idle' | 'running' | 'completed' | 'error';

export interface AgentActivityEntry {
  id: string;
  agent: AgentName;
  state: AgentRunState;
  summary: string;
  timestamp: string;
  latencyMs?: number;
}

export interface UserPublicProfile {
  uid: string;
  displayName: string;
  department?: string;
  campusRole: CampusRole;
  photoUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  preferredContact: PreferredContact;
  updatedAt: string;
}

export interface PublicItem {
  id: string;
  type: ItemType;
  title: string;
  category: ItemCategory;
  publicDescription: string;
  locationArea: string;
  occurredAt: string;
  imageUrl?: string;
  status: ItemStatus;
  aiSummary?: string;
  aiTags?: string[];
  aiColors?: string[];
  aiBrand?: string;
  verificationQuestions?: string[];
  reporterId: string;
  reporterDisplayName: string;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ItemSecret {
  itemId: string;
  reporterId: string;
  privateDetails: string;
  expectedAnswers: string[];
  serialOrIdentifier?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ItemMatch {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostReporterId: string;
  foundReporterId: string;
  overallScore: number;
  visualScore: number;
  descriptionScore: number;
  locationScore: number;
  timeScore: number;
  explanation: string;
  factors?: string[];
  status: MatchStatus;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationClaim {
  id: string;
  matchId: string;
  itemId: string;
  claimantId: string;
  claimantName: string;
  itemReporterId: string;
  submittedAnswers: string[];
  verificationScore: number;
  aiDecision: ClaimDecision;
  aiReasoning?: string;
  status: ClaimStatus;
  adminNote?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecoveryRecord {
  id: string;
  claimId: string;
  matchId: string;
  itemId: string;
  itemTitle: string;
  claimantId: string;
  finderId: string;
  handoverCode: string;
  pickupLocation: string;
  pickupWindow: string;
  stage: RecoveryStage;
  agentNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  senderUid: string;
  agentName: string;
  category: NotificationCategory;
  title: string;
  message: string;
  relatedId?: string;
  read: boolean;
  createdAt: string;
}

export const FIELD_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  TITLE_MIN: 3,
  TITLE_MAX: 120,
  DESC_MIN: 10,
  DESC_MAX: 1200,
  LOCATION_MIN: 2,
  LOCATION_MAX: 120,
  SUMMARY_MAX: 600,
  DISPLAY_NAME_MAX: 80,
} as const;
