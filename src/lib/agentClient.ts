import {
  AgentActivityEntry,
  ItemCategory,
  ItemMatch,
  ItemType,
  NotificationItem,
  PublicItem,
  RecoveryRecord,
  VerificationClaim,
} from '../types/findit';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchServerHealth(): Promise<{ status: string; geminiConfigured: boolean }> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Backend server unavailable');
  return res.json();
}

export async function fetchSampleData(): Promise<{
  items: PublicItem[];
  matches: ItemMatch[];
  claims: VerificationClaim[];
  recoveries: RecoveryRecord[];
  notifications: NotificationItem[];
}> {
  const res = await fetch('/api/sample-data');
  if (!res.ok) throw new Error('Failed to load sample dataset');
  return res.json();
}

export async function registerDemoSecret(payload: {
  itemId: string;
  reporterId: string;
  privateDetails: string;
  expectedAnswers: string[];
  serialOrIdentifier?: string;
}): Promise<void> {
  await postJson('/api/demo/register-secret', payload);
}

export interface VisionAgentResult {
  suggestedTitle: string;
  suggestedCategory: ItemCategory;
  aiSummary: string;
  aiBrand: string;
  aiColors: string[];
  aiTags: string[];
  suggestedQuestions: string[];
  trace: AgentActivityEntry;
}

export async function callVisionAgent(
  imageUrl: string,
  hintType: ItemType
): Promise<VisionAgentResult> {
  return postJson<VisionAgentResult>('/api/agents/vision', { imageUrl, hintType });
}

export interface IntakeAgentResult {
  sanitizedDescription: string;
  redactedCount: number;
  aiSummary: string;
  aiBrand: string;
  aiColors: string[];
  aiTags: string[];
  suggestedQuestions: string[];
  visionAnalyzed: boolean;
  traces: AgentActivityEntry[];
}

export async function callIntakeAgent(payload: {
  type: ItemType;
  title: string;
  category: ItemCategory;
  publicDescription: string;
  locationArea: string;
  occurredAt: string;
  privateDetails: string;
  imageUrl?: string;
}): Promise<IntakeAgentResult> {
  return postJson<IntakeAgentResult>('/api/agents/intake', payload);
}

export interface MatchCandidateResult {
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
  factors: string[];
}

export async function callMatchingAgent(
  targetItem: PublicItem,
  candidates: PublicItem[]
): Promise<{ matches: MatchCandidateResult[]; trace: AgentActivityEntry }> {
  return postJson('/api/agents/match', { targetItem, candidates });
}

export interface VerificationAgentResult {
  verificationScore: number;
  decision: 'pending' | 'verified' | 'uncertain_admin_review' | 'rejected';
  requiresManualReview: boolean;
  reasoning: string;
  perQuestionChecks: { question: string; matched: boolean; note: string }[];
  pendingCustodianReview: boolean;
  trace: AgentActivityEntry;
}

export async function callVerificationAgent(payload: {
  itemId: string;
  itemTitle: string;
  questions: string[];
  submittedAnswers: string[];
  secretRubric?: {
    privateDetails: string;
    expectedAnswers: string[];
    serialOrIdentifier?: string;
  };
}): Promise<VerificationAgentResult> {
  return postJson<VerificationAgentResult>('/api/agents/verify', payload);
}

export async function callNotificationAgent(payload: {
  eventType: string;
  itemTitle: string;
  score?: number;
  decision?: string;
  handoverCode?: string;
}): Promise<{ title: string; message: string; trace: AgentActivityEntry }> {
  return postJson('/api/agents/notify', payload);
}

export async function callRecoveryAgent(payload: {
  itemTitle: string;
  locationArea: string;
  claimId: string;
}): Promise<{
  handoverCode: string;
  pickupLocation: string;
  pickupWindow: string;
  agentNotes: string;
  trace: AgentActivityEntry;
}> {
  return postJson('/api/agents/recovery', payload);
}

export function compressImageFile(file: File, maxDim = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPEG, or WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected image.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas rendering unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
