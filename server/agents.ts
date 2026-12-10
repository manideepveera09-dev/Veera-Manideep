import fs from 'fs';
import path from 'path';
import { Router, Request, Response } from 'express';
import { ThinkingLevel, Type } from '@google/genai';
import {
  AgentActivityEntry,
  ITEM_CATEGORIES,
  ItemCategory,
  ItemSecret,
  PublicItem,
} from '../src/types/findit';
import {
  computeLexicalDescriptionSimilarity,
  computeLocationProximityScore,
  computeTemporalProximityScore,
  computeWeightedMatchScore,
  generateHandoverCode,
  sanitizePublicText,
  suggestNeutralPickupDesk,
} from '../src/utils/matchingMath';
import {
  GEMINI_MODEL,
  getGeminiClient,
  loadItemImagePart,
  withGeminiRetry,
} from './geminiClient';
import {
  SAMPLE_CLAIMS,
  SAMPLE_ITEMS,
  SAMPLE_ITEM_SECRETS,
  SAMPLE_MATCHES,
  SAMPLE_NOTIFICATIONS,
  SAMPLE_RECOVERIES,
} from './sampleData';

const SECRETS_FILE = path.resolve(process.cwd(), '.findit-demo-secrets.json');

function loadDemoSecretVault(): Record<string, ItemSecret> {
  const vault: Record<string, ItemSecret> = { ...SAMPLE_ITEM_SECRETS };
  try {
    if (fs.existsSync(SECRETS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        Object.assign(vault, parsed);
      }
    }
  } catch {
    // Ignore malformed local demo secrets file
  }
  return vault;
}

function persistDemoSecretVault(vault: Record<string, ItemSecret>) {
  try {
    fs.writeFileSync(SECRETS_FILE, JSON.stringify(vault, null, 2), 'utf-8');
  } catch {
    // Ignore disk write failure in read-only environments
  }
}

const demoSecretVault = loadDemoSecretVault();

function getErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    const inner = parsed?.error;
    if (inner && typeof inner.message === 'string') {
      if (inner.code === 429 || inner.status === 'RESOURCE_EXHAUSTED') {
        return 'Gemini API quota exceeded (429). Select a billing-enabled API key in Settings > Secrets or try again after quota resets.';
      }
      if (inner.code === 403 || inner.status === 'PERMISSION_DENIED') {
        return 'Gemini API key permission denied (403). Verify your API key in Settings > Secrets.';
      }
      return inner.message.split('\n')[0];
    }
  } catch {
    // Not JSON; fall through
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return 'Gemini API quota exceeded (429). Select a billing-enabled API key in Settings > Secrets or try again after quota resets.';
  }
  return raw;
}

function sendAgentError(res: Response, agent: string, err: unknown) {
  const raw = err instanceof Error ? err.message : String(err);
  const message = getErrorMessage(err);
  const status = raw.includes('GEMINI_API_KEY')
    ? 503
    : raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')
      ? 429
      : 502;
  res.status(status).json({ error: message, agent });
}

export const agentsRouter = Router();

agentsRouter.get('/health', (_req: Request, res: Response) => {
  const key = process.env.GEMINI_API_KEY?.trim();
  res.json({
    status: 'ok',
    geminiConfigured: Boolean(key && key !== 'MY_GEMINI_API_KEY'),
  });
});

agentsRouter.get('/sample-data', (_req: Request, res: Response) => {
  res.json({
    items: SAMPLE_ITEMS,
    matches: SAMPLE_MATCHES,
    claims: SAMPLE_CLAIMS,
    recoveries: SAMPLE_RECOVERIES,
    notifications: SAMPLE_NOTIFICATIONS,
  });
});

agentsRouter.post('/demo/register-secret', (req: Request, res: Response) => {
  const { itemId, reporterId, privateDetails, expectedAnswers, serialOrIdentifier } = req.body ?? {};
  if (
    typeof itemId !== 'string' ||
    !itemId.trim() ||
    typeof reporterId !== 'string' ||
    !Array.isArray(expectedAnswers) ||
    expectedAnswers.length === 0
  ) {
    res.status(400).json({ error: 'Invalid secret payload.' });
    return;
  }
  const now = new Date().toISOString();
  demoSecretVault[itemId] = {
    itemId,
    reporterId,
    privateDetails: typeof privateDetails === 'string' ? privateDetails.slice(0, 1200) : '',
    expectedAnswers: expectedAnswers.slice(0, 5).map((a: unknown) => String(a).slice(0, 300)),
    serialOrIdentifier:
      typeof serialOrIdentifier === 'string' ? serialOrIdentifier.slice(0, 80) : undefined,
    createdAt: now,
    updatedAt: now,
  };
  persistDemoSecretVault(demoSecretVault);
  res.json({ stored: true, itemId });
});

// 1. Vision Agent
agentsRouter.post('/agents/vision', async (req: Request, res: Response) => {
  const started = Date.now();
  try {
    const { imageUrl, hintType } = req.body ?? {};
    const imagePart = loadItemImagePart(imageUrl);
    if (!imagePart) {
      res.status(400).json({ error: 'Valid image data is required for Vision Agent analysis.', agent: 'Vision Agent' });
      return;
    }

    const ai = getGeminiClient();
    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: {
          parts: [
            imagePart,
            {
              text: `Analyze this ${hintType === 'found' ? 'found' : 'lost'} item photograph for a Lost & Found registry. Identify the object, brand/model cues if visible, dominant colors, distinctive wear or stickers, and suggest 2-3 private ownership verification questions that only the true owner could answer (never reveal serial numbers directly).`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedTitle: { type: Type.STRING },
              suggestedCategory: { type: Type.STRING },
              aiSummary: { type: Type.STRING },
              aiBrand: { type: Type.STRING },
              aiColors: { type: Type.ARRAY, items: { type: Type.STRING } },
              aiTags: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggestedQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'suggestedTitle',
              'suggestedCategory',
              'aiSummary',
              'aiBrand',
              'aiColors',
              'aiTags',
              'suggestedQuestions',
            ],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const validCategory: ItemCategory = ITEM_CATEGORIES.includes(parsed.suggestedCategory)
      ? parsed.suggestedCategory
      : 'Other';

    const latencyMs = Date.now() - started;
    res.json({
      suggestedTitle: String(parsed.suggestedTitle || 'Reported Item').slice(0, 120),
      suggestedCategory: validCategory,
      aiSummary: String(parsed.aiSummary || '').slice(0, 600),
      aiBrand: String(parsed.aiBrand || 'Unbranded').slice(0, 60),
      aiColors: Array.isArray(parsed.aiColors) ? parsed.aiColors.slice(0, 6).map(String) : [],
      aiTags: Array.isArray(parsed.aiTags) ? parsed.aiTags.slice(0, 10).map(String) : [],
      suggestedQuestions: Array.isArray(parsed.suggestedQuestions)
        ? parsed.suggestedQuestions.slice(0, 3).map(String)
        : [],
      trace: {
        id: `trace-vision-${Date.now()}`,
        agent: 'Vision Agent',
        state: 'completed',
        summary: `Extracted ${parsed.aiTags?.length || 0} visual attributes (${parsed.aiBrand || 'object analyzed'}).`,
        timestamp: new Date().toISOString(),
        latencyMs,
      } satisfies AgentActivityEntry,
    });
  } catch (err) {
    sendAgentError(res, 'Vision Agent', err);
  }
});

// 2. Intake Agent (+ Vision Agent if image present)
agentsRouter.post('/agents/intake', async (req: Request, res: Response) => {
  const started = Date.now();
  try {
    const {
      type,
      title,
      category,
      publicDescription,
      locationArea,
      occurredAt,
      privateDetails,
      imageUrl,
    } = req.body ?? {};

    if (!title || !publicDescription) {
      res.status(400).json({ error: 'Title and description are required.', agent: 'Intake Agent' });
      return;
    }

    const { sanitized, redactedCount } = sanitizePublicText(String(publicDescription));
    const imagePart = loadItemImagePart(imageUrl);
    const ai = getGeminiClient();

    const parts: Array<
      | { inlineData: { mimeType: string; data: string } }
      | { text: string }
    > = [];
    if (imagePart) parts.push(imagePart);
    parts.push({
      text: `You are the Intake Agent and Vision Agent for FINDIT AI Lost & Found.
Process this ${type === 'found' ? 'FOUND' : 'LOST'} report:
Title: ${String(title)}
Category: ${String(category || 'Other')}
Public Description: ${sanitized}
Location: ${String(locationArea || 'Unknown')}
Occurred At: ${String(occurredAt || '')}
Private Distinguishing Notes (do NOT repeat verbatim in aiSummary): ${String(privateDetails || 'None provided')}

Tasks:
1. Produce a concise, privacy-safe 1-2 sentence aiSummary for public matching (never leak emails, phone numbers, or secret answers).
2. Extract up to 8 concise descriptive aiTags and up to 4 aiColors, plus aiBrand (or "Unbranded").
3. Generate 2-3 specific private verification questions that help verify ownership without giving away the answer.`,
    });

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              aiSummary: { type: Type.STRING },
              aiBrand: { type: Type.STRING },
              aiColors: { type: Type.ARRAY, items: { type: Type.STRING } },
              aiTags: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggestedQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['aiSummary', 'aiBrand', 'aiColors', 'aiTags', 'suggestedQuestions'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const latencyMs = Date.now() - started;
    const traces: AgentActivityEntry[] = [];
    if (imagePart) {
      traces.push({
        id: `trace-vision-${Date.now()}`,
        agent: 'Vision Agent',
        state: 'completed',
        summary: `Analyzed uploaded photo (${parsed.aiColors?.slice(0, 2).join(', ') || 'features'} detected).`,
        timestamp: new Date().toISOString(),
        latencyMs: Math.round(latencyMs * 0.55),
      });
    }
    traces.push({
      id: `trace-intake-${Date.now() + 1}`,
      agent: 'Intake Agent',
      state: 'completed',
      summary:
        redactedCount > 0
          ? `Sanitized report (${redactedCount} PII token redacted) and structured ${parsed.aiTags?.length || 0} search tags.`
          : `Validated report and extracted ${parsed.aiTags?.length || 0} matching attributes.`,
      timestamp: new Date().toISOString(),
      latencyMs,
    });

    res.json({
      sanitizedDescription: sanitized,
      redactedCount,
      aiSummary: String(parsed.aiSummary || sanitized).slice(0, 600),
      aiBrand: String(parsed.aiBrand || 'Unbranded').slice(0, 60),
      aiColors: Array.isArray(parsed.aiColors) ? parsed.aiColors.slice(0, 6).map(String) : [],
      aiTags: Array.isArray(parsed.aiTags) ? parsed.aiTags.slice(0, 10).map(String) : [],
      suggestedQuestions: Array.isArray(parsed.suggestedQuestions)
        ? parsed.suggestedQuestions.slice(0, 3).map(String)
        : [],
      visionAnalyzed: Boolean(imagePart),
      traces,
    });
  } catch (err) {
    sendAgentError(res, 'Intake Agent', err);
  }
});

// 3. Matching Agent
agentsRouter.post('/agents/match', async (req: Request, res: Response) => {
  const started = Date.now();
  try {
    const { targetItem, candidates } = req.body as {
      targetItem?: PublicItem;
      candidates?: PublicItem[];
    };

    if (!targetItem || !Array.isArray(candidates)) {
      res.status(400).json({ error: 'targetItem and candidates array are required.', agent: 'Matching Agent' });
      return;
    }

    const oppositeType = targetItem.type === 'lost' ? 'found' : 'lost';
    const eligible = candidates
      .filter((c) => c.type === oppositeType && c.status !== 'recovered' && c.status !== 'closed')
      .map((c) => {
        const lost = targetItem.type === 'lost' ? targetItem : c;
        const found = targetItem.type === 'found' ? targetItem : c;
        const loc = computeLocationProximityScore(lost.locationArea, found.locationArea);
        const time = computeTemporalProximityScore(lost.occurredAt, found.occurredAt);
        const lexical = computeLexicalDescriptionSimilarity(
          `${lost.title} ${lost.publicDescription}`,
          `${found.title} ${found.publicDescription}`,
          lost.aiTags,
          found.aiTags
        );
        const categoryBonus = lost.category === found.category ? 18 : 0;
        return {
          candidate: c,
          loc,
          time,
          lexical,
          preRank: lexical * 0.55 + time.score * 0.25 + loc.score * 0.20 + categoryBonus,
        };
      })
      .sort((a, b) => b.preRank - a.preRank)
      .slice(0, 5);

    if (eligible.length === 0) {
      res.json({
        matches: [],
        trace: {
          id: `trace-match-${Date.now()}`,
          agent: 'Matching Agent',
          state: 'completed',
          summary: `Scanned 0 active ${oppositeType} candidates.`,
          timestamp: new Date().toISOString(),
          latencyMs: Date.now() - started,
        } satisfies AgentActivityEntry,
      });
      return;
    }

    const ai = getGeminiClient();
    const targetImg = loadItemImagePart(targetItem.imageUrl);
    const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
    if (targetImg) {
      parts.push({ text: `TARGET ${targetItem.type.toUpperCase()} ITEM PHOTO:` });
      parts.push(targetImg);
    }

    const candidateSummaries = eligible.map((entry, idx) => {
      const c = entry.candidate;
      const cImg = loadItemImagePart(c.imageUrl);
      if (cImg) {
        parts.push({ text: `CANDIDATE #${idx + 1} (${c.id}) PHOTO:` });
        parts.push(cImg);
      }
      return {
        candidateId: c.id,
        title: c.title,
        category: c.category,
        description: c.publicDescription,
        aiSummary: c.aiSummary || '',
        aiTags: c.aiTags || [],
        aiBrand: c.aiBrand || '',
        aiColors: c.aiColors || [],
        location: c.locationArea,
        locationPreScore: entry.loc.score,
        locationDetail: entry.loc.explanation,
        timePreScore: entry.time.score,
        timeDetail: entry.time.explanation,
      };
    });

    parts.push({
      text: `You are the Matching Agent for FINDIT AI.
Compare the TARGET ${targetItem.type.toUpperCase()} ITEM against each candidate ${oppositeType.toUpperCase()} item.
IMPORTANT DOMAIN RULE: Lost items are very frequently moved, carried on shuttles, or turned in at a DIFFERENT location than where they were lost. Never penalize visualScore or descriptionScore because locations differ.
TARGET:
${JSON.stringify({
  id: targetItem.id,
  title: targetItem.title,
  category: targetItem.category,
  description: targetItem.publicDescription,
  aiSummary: targetItem.aiSummary || '',
  aiTags: targetItem.aiTags || [],
  aiBrand: targetItem.aiBrand || '',
  aiColors: targetItem.aiColors || [],
  location: targetItem.locationArea,
  occurredAt: targetItem.occurredAt,
})}

CANDIDATES:
${JSON.stringify(candidateSummaries)}

For EVERY candidateId, return:
- visualScore (0-100): similarity of visible object, color, decals, brand, and accessories (compare images if provided; if an image is missing, base on visual cues described).
- descriptionScore (0-100): semantic similarity of item type, model, markings, and context.
- explanation (concise 1-2 sentence explanation referencing visual, description, location, and timestamp evidence).
- visualFactor (short 1-line summary of visual match).
- descriptionFactor (short 1-line summary of text/semantic match).`,
    });

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                candidateId: { type: Type.STRING },
                visualScore: { type: Type.NUMBER },
                descriptionScore: { type: Type.NUMBER },
                explanation: { type: Type.STRING },
                visualFactor: { type: Type.STRING },
                descriptionFactor: { type: Type.STRING },
              },
              required: [
                'candidateId',
                'visualScore',
                'descriptionScore',
                'explanation',
                'visualFactor',
                'descriptionFactor',
              ],
            },
          },
        },
      })
    );

    const evaluations = JSON.parse((response.text ?? '[]').trim()) as Array<{
      candidateId: string;
      visualScore: number;
      descriptionScore: number;
      explanation: string;
      visualFactor: string;
      descriptionFactor: string;
    }>;

    const evalMap = new Map(evaluations.map((e) => [e.candidateId, e]));
    const results = eligible
      .map((entry) => {
        const c = entry.candidate;
        const aiEval = evalMap.get(c.id);
        if (!aiEval) return null;

        const hasImages = Boolean(targetItem.imageUrl && c.imageUrl);
        const visualScore = Math.max(0, Math.min(100, Math.round(aiEval.visualScore)));
        const descriptionScore = Math.max(0, Math.min(100, Math.round(aiEval.descriptionScore)));
        const locationScore = entry.loc.score;
        const timeScore = entry.time.score;
        const overallScore = computeWeightedMatchScore({
          visualScore,
          descriptionScore,
          locationScore,
          timeScore,
          hasImages,
        });

        const lostItem = targetItem.type === 'lost' ? targetItem : c;
        const foundItem = targetItem.type === 'found' ? targetItem : c;

        return {
          lostItemId: lostItem.id,
          foundItemId: foundItem.id,
          lostReporterId: lostItem.reporterId,
          foundReporterId: foundItem.reporterId,
          overallScore,
          visualScore,
          descriptionScore,
          locationScore,
          timeScore,
          explanation: String(aiEval.explanation).slice(0, 1000),
          factors: [
            `Visual (${visualScore}%): ${aiEval.visualFactor}`,
            `Description (${descriptionScore}%): ${aiEval.descriptionFactor}`,
            `Location (${locationScore}%): ${entry.loc.explanation}`,
            `Timestamp (${timeScore}%): ${entry.time.explanation}`,
          ],
        };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null && m.overallScore >= 40)
      .sort((a, b) => b.overallScore - a.overallScore);

    const latencyMs = Date.now() - started;
    res.json({
      matches: results,
      trace: {
        id: `trace-match-${Date.now()}`,
        agent: 'Matching Agent',
        state: 'completed',
        summary: `Evaluated ${eligible.length} candidate(s); surfaced ${results.length} match(es) >= 40% confidence.`,
        timestamp: new Date().toISOString(),
        latencyMs,
      } satisfies AgentActivityEntry,
    });
  } catch (err) {
    sendAgentError(res, 'Matching Agent', err);
  }
});

// 4. Verification Agent
agentsRouter.post('/agents/verify', async (req: Request, res: Response) => {
  const started = Date.now();
  try {
    const { itemId, itemTitle, questions, submittedAnswers, secretRubric } = req.body ?? {};

    if (!itemId || !Array.isArray(submittedAnswers) || submittedAnswers.length === 0) {
      res.status(400).json({
        error: 'Item ID and claimant answers are required for ownership verification.',
        agent: 'Verification Agent',
      });
      return;
    }

    const vaultSecret = demoSecretVault[String(itemId)];
    const rubric =
      secretRubric && Array.isArray(secretRubric.expectedAnswers)
        ? secretRubric
        : vaultSecret
          ? {
              privateDetails: vaultSecret.privateDetails,
              expectedAnswers: vaultSecret.expectedAnswers,
              serialOrIdentifier: vaultSecret.serialOrIdentifier,
            }
          : null;

    if (!rubric) {
      // No secret rubric accessible to caller (e.g. Firestore item owned by another user)
      res.json({
        verificationScore: 0,
        decision: 'pending',
        requiresManualReview: false,
        reasoning:
          'Claim submitted securely. Private verification rubric is locked to the item custodian; awaiting custodian or Admin verification review.',
        perQuestionChecks: [],
        pendingCustodianReview: true,
        trace: {
          id: `trace-verify-${Date.now()}`,
          agent: 'Verification Agent',
          state: 'completed',
          summary: `Encrypted claim queued for custodian verification on ${itemTitle || itemId}.`,
          timestamp: new Date().toISOString(),
          latencyMs: Date.now() - started,
        } satisfies AgentActivityEntry,
      });
      return;
    }

    const ai = getGeminiClient();
    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `You are the Verification Agent for FINDIT AI.
Evaluate whether the claimant's private answers prove ownership of "${String(itemTitle || itemId)}".
SECURITY POLICY:
- AI visual similarity is NEVER proof of ownership. Only private identifying knowledge counts.
- NEVER reveal or quote the exact expected answers in your reasoning if the claimant got them wrong or partially wrong!
- Score 0 to 100 fairly based on semantic accuracy (minor phrasing differences are okay, contradictions or guessing are penalized).

Questions asked:
${JSON.stringify(questions || [])}

Claimant submitted answers:
${JSON.stringify(submittedAnswers)}

Private expected verification criteria (CONFIDENTIAL - do NOT leak verbatim to claimant):
${JSON.stringify(rubric)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verificationScore: { type: Type.NUMBER },
              reasoning: { type: Type.STRING },
              perQuestionChecks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    matched: { type: Type.BOOLEAN },
                    note: { type: Type.STRING },
                  },
                  required: ['question', 'matched', 'note'],
                },
              },
            },
            required: ['verificationScore', 'reasoning', 'perQuestionChecks'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const score = Math.max(0, Math.min(100, Math.round(Number(parsed.verificationScore) || 0)));

    let decision: 'verified' | 'uncertain_admin_review' | 'rejected' = 'rejected';
    if (score >= 78) {
      decision = 'verified';
    } else if (score >= 45) {
      decision = 'uncertain_admin_review';
    }

    const latencyMs = Date.now() - started;
    res.json({
      verificationScore: score,
      decision,
      requiresManualReview: decision === 'uncertain_admin_review',
      reasoning: String(parsed.reasoning || '').slice(0, 1000),
      perQuestionChecks: Array.isArray(parsed.perQuestionChecks) ? parsed.perQuestionChecks : [],
      pendingCustodianReview: false,
      trace: {
        id: `trace-verify-${Date.now()}`,
        agent: 'Verification Agent',
        state: 'completed',
        summary: `Scored private verification at ${score}% -> ${decision.replace(/_/g, ' ')}.`,
        timestamp: new Date().toISOString(),
        latencyMs,
      } satisfies AgentActivityEntry,
    });
  } catch (err) {
    sendAgentError(res, 'Verification Agent', err);
  }
});

// 5. Notification Agent
agentsRouter.post('/agents/notify', async (req: Request, res: Response) => {
  const started = Date.now();
  try {
    const { eventType, itemTitle, score, decision, handoverCode } = req.body ?? {};
    const ai = getGeminiClient();

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `You are the Notification Agent for FINDIT AI.
Draft a clear, concise, privacy-safe notification (NEVER include personal email, phone, or secret verification answers).
Event: ${String(eventType || 'update')}
Item: ${String(itemTitle || 'Reported Item')}
Score: ${score ?? 'N/A'}
Decision: ${decision ?? 'N/A'}
Handover Code: ${handoverCode ?? 'N/A'}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              message: { type: Type.STRING },
            },
            required: ['title', 'message'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const latencyMs = Date.now() - started;
    res.json({
      title: String(parsed.title || `Update: ${itemTitle}`).slice(0, 120),
      message: String(parsed.message || 'Status updated in FINDIT AI.').slice(0, 500),
      trace: {
        id: `trace-notify-${Date.now()}`,
        agent: 'Notification Agent',
        state: 'completed',
        summary: `Dispatched privacy-safe alert: "${String(parsed.title || '').slice(0, 50)}".`,
        timestamp: new Date().toISOString(),
        latencyMs,
      } satisfies AgentActivityEntry,
    });
  } catch (err) {
    sendAgentError(res, 'Notification Agent', err);
  }
});

// 6. Recovery Agent
agentsRouter.post('/agents/recovery', async (req: Request, res: Response) => {
  const started = Date.now();
  try {
    const { itemTitle, locationArea, claimId } = req.body ?? {};
    if (!itemTitle || !claimId) {
      res.status(400).json({ error: 'itemTitle and claimId are required.', agent: 'Recovery Agent' });
      return;
    }

    const handoverCode = generateHandoverCode(String(claimId));
    const pickupLocation = suggestNeutralPickupDesk(String(locationArea || ''));
    const ai = getGeminiClient();

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `You are the Recovery Agent for FINDIT AI.
Coordinate a safe, staffed handover for verified item "${String(itemTitle)}" near "${String(locationArea || 'Campus')}" at pickup desk "${pickupLocation}" using handover code "${handoverCode}".
Provide a suggested daytime pickupWindow (short string, e.g., "Tomorrow · 10:00–16:00") and concise agentNotes (1-2 sentences reminding both parties to present photo ID and confirm the handover code at the staffed desk).`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pickupWindow: { type: Type.STRING },
              agentNotes: { type: Type.STRING },
            },
            required: ['pickupWindow', 'agentNotes'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const latencyMs = Date.now() - started;

    res.json({
      handoverCode,
      pickupLocation,
      pickupWindow: String(parsed.pickupWindow || 'Next business day · 09:00–17:00').slice(0, 100),
      agentNotes: String(
        parsed.agentNotes ||
          'Bring government or campus ID and share handover code with the staffed desk attendant.'
      ).slice(0, 600),
      trace: {
        id: `trace-recovery-${Date.now()}`,
        agent: 'Recovery Agent',
        state: 'completed',
        summary: `Authorized handover ${handoverCode} at ${pickupLocation}.`,
        timestamp: new Date().toISOString(),
        latencyMs,
      } satisfies AgentActivityEntry,
    });
  } catch (err) {
    sendAgentError(res, 'Recovery Agent', err);
  }
});
