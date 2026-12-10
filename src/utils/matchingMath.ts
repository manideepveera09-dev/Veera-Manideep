import { FIELD_LIMITS, ITEM_CATEGORIES, ItemCategory, ItemType } from '../types/findit';

export interface ZoneCoord {
  name: string;
  aliases: string[];
  x: number; // meters
  y: number; // meters
  pickupDesk: string;
}

export const CAMPUS_ZONES: ZoneCoord[] = [
  {
    name: 'Main Science Library',
    aliases: ['science library', 'main library', 'library', 'oak study', '2f reading room', 'library 2f'],
    x: 120,
    y: 200,
    pickupDesk: 'Main Library Security & Circulation Desk (1F Lobby)',
  },
  {
    name: 'Engineering Quad & Lecture Hall',
    aliases: ['engineering', 'lecture hall', 'auditorium', 'hall b', 'stem building', 'cs building'],
    x: 240,
    y: 260,
    pickupDesk: 'Engineering Hall Front Concierge Desk',
  },
  {
    name: 'North Commons Courtyard & Cafe',
    aliases: ['courtyard', 'north commons', 'cafe', 'coffee shop', 'student union', 'commons', 'roastery'],
    x: 180,
    y: 140,
    pickupDesk: 'Student Union Information Kiosk',
  },
  {
    name: 'Recreation & Athletics Center',
    aliases: ['gym', 'recreation', 'athletics', 'locker', 'fitness', 'pool'],
    x: 420,
    y: 180,
    pickupDesk: 'Athletics Center Member Services Desk',
  },
  {
    name: 'Central Transit Hub',
    aliases: ['transit', 'station', 'bus', 'rail', 'metro', 'shuttle', 'commuter'],
    x: 520,
    y: 340,
    pickupDesk: 'Central Transit Hub Lost Property Booth',
  },
];

export function resolveZone(locationText: string): ZoneCoord | null {
  const normalized = locationText.trim().toLowerCase();
  if (!normalized) return null;
  for (const zone of CAMPUS_ZONES) {
    if (zone.name.toLowerCase() === normalized) return zone;
    if (zone.aliases.some((alias) => normalized.includes(alias))) return zone;
  }
  return null;
}

export function suggestNeutralPickupDesk(locationText: string): string {
  const zone = resolveZone(locationText);
  return zone ? zone.pickupDesk : 'Campus Safety & Central Lost Property Office (Building A)';
}

export function computeLocationProximityScore(
  locA: string,
  locB: string
): { score: number; distanceLabel: string; explanation: string } {
  const cleanA = locA.trim().toLowerCase();
  const cleanB = locB.trim().toLowerCase();

  if (!cleanA || !cleanB) {
    return {
      score: 45,
      distanceLabel: 'Unknown',
      explanation: 'Location details incomplete on one or both reports.',
    };
  }

  if (cleanA === cleanB) {
    return {
      score: 100,
      distanceLabel: 'Same location (0 m)',
      explanation: `Reported at the same location ("${locA}").`,
    };
  }

  const zoneA = resolveZone(locA);
  const zoneB = resolveZone(locB);

  if (zoneA && zoneB) {
    if (zoneA.name === zoneB.name) {
      return {
        score: 92,
        distanceLabel: 'Same zone (< 40 m)',
        explanation: `Both reports fall inside ${zoneA.name}.`,
      };
    }
    const dist = Math.round(Math.hypot(zoneA.x - zoneB.x, zoneA.y - zoneB.y));
    const isTransitOrHub =
      zoneA.name.includes('Transit') ||
      zoneB.name.includes('Transit') ||
      zoneA.name.includes('Library') ||
      zoneB.name.includes('Library');
    // Items frequently travel across walkable corridors or transit lines before turn-in
    const baseScore = Math.round(92 - (dist / 600) * 44);
    const mobilityBoost = isTransitOrHub ? 8 : 0;
    const score = Math.min(88, Math.max(48, baseScore + mobilityBoost));
    return {
      score,
      distanceLabel: `~${dist} m apart`,
      explanation: `${zoneA.name} and ${zoneB.name} are ~${dist} m apart along a connected pedestrian/transit corridor.`,
    };
  }

  // Fallback token overlap if custom location strings — keep reasonable baseline since found items often move
  const tokensA = new Set(cleanA.split(/[^a-z0-9]+/).filter((t) => t.length > 2));
  const tokensB = new Set(cleanB.split(/[^a-z0-9]+/).filter((t) => t.length > 2));
  let overlap = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) overlap++;
  }
  const union = new Set([...tokensA, ...tokensB]).size || 1;
  const ratio = overlap / union;
  const score = Math.min(86, Math.max(42, Math.round(44 + ratio * 42)));
  return {
    score,
    distanceLabel: ratio > 0.3 ? 'Nearby area' : 'Cross-location',
    explanation:
      ratio > 0.3
        ? `Locations share area keywords (${locA} vs ${locB}).`
        : `Found in a different area (${locB}) than lost (${locA}) — item likely moved or turned in elsewhere.`,
  };
}

export function computeTemporalProximityScore(
  lostIso: string,
  foundIso: string
): { score: number; deltaHours: number; explanation: string } {
  const lostMs = Date.parse(lostIso);
  const foundMs = Date.parse(foundIso);

  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
    return {
      score: 40,
      deltaHours: 0,
      explanation: 'Timestamp could not be parsed cleanly for temporal alignment.',
    };
  }

  const diffHours = (foundMs - lostMs) / (1000 * 60 * 60);
  const absHours = Math.abs(diffHours);

  // Found BEFORE lost by > 4 hours is chronologically implausible unless clock skew
  if (diffHours < -4) {
    const penalty = Math.max(8, Math.round(40 - Math.min(32, Math.abs(diffHours) * 0.6)));
    return {
      score: penalty,
      deltaHours: Math.round(diffHours * 10) / 10,
      explanation: `Found timestamp precedes lost timestamp by ${Math.round(absHours)}h, reducing plausibility.`,
    };
  }

  // Optimal window: found within 0 to 72 hours after lost
  let score = 100;
  if (absHours <= 2) {
    score = 98;
  } else if (absHours <= 12) {
    score = 92;
  } else if (absHours <= 24) {
    score = 84;
  } else if (absHours <= 72) {
    score = 70;
  } else if (absHours <= 168) {
    score = 52;
  } else {
    score = Math.max(18, Math.round(50 - (absHours - 168) / 24));
  }

  const roundedHours = Math.round(absHours * 10) / 10;
  const direction = diffHours >= 0 ? 'after' : 'around';
  return {
    score,
    deltaHours: Math.round(diffHours * 10) / 10,
    explanation: `Found ${roundedHours}h ${direction} the reported lost time.`,
  };
}

export function computeLexicalDescriptionSimilarity(
  textA: string,
  textB: string,
  tagsA: string[] = [],
  tagsB: string[] = []
): number {
  const stopWords = new Set([
    'the', 'and', 'with', 'near', 'from', 'that', 'this', 'inside', 'left', 'found', 'lost', 'item', 'was', 'for',
  ]);
  const tokenize = (str: string, tags: string[]) => {
    const raw = `${str} ${tags.join(' ')}`.toLowerCase().split(/[^a-z0-9]+/);
    return new Set(raw.filter((w) => w.length > 2 && !stopWords.has(w)));
  };

  const setA = tokenize(textA, tagsA);
  const setB = tokenize(textB, tagsB);
  if (setA.size === 0 || setB.size === 0) return 25;

  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const dice = (2 * intersection) / (setA.size + setB.size);
  return Math.min(98, Math.max(12, Math.round(dice * 115)));
}

export function computeWeightedMatchScore(params: {
  visualScore: number;
  descriptionScore: number;
  locationScore: number;
  timeScore: number;
  hasImages: boolean;
}): number {
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const v = clamp(params.visualScore);
  const d = clamp(params.descriptionScore);
  const l = clamp(params.locationScore);
  const t = clamp(params.timeScore);

  if (params.hasImages) {
    return clamp(v * 0.40 + d * 0.35 + l * 0.13 + t * 0.12);
  }
  return clamp(d * 0.58 + l * 0.22 + t * 0.20);
}

export function sanitizePublicText(input: string): { sanitized: string; redactedCount: number } {
  let redactedCount = 0;
  let text = input;

  // Redact email addresses
  text = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, () => {
    redactedCount++;
    return '[redacted-email]';
  });

  // Redact phone numbers (various formats)
  text = text.replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g, () => {
    redactedCount++;
    return '[redacted-phone]';
  });

  // Redact long numeric IDs / card-like sequences (8+ digits)
  text = text.replace(/\b\d{8,16}\b/g, () => {
    redactedCount++;
    return '[redacted-id]';
  });

  return { sanitized: text.trim(), redactedCount };
}

export interface ReportDraftInput {
  type: ItemType;
  title: string;
  category: ItemCategory;
  publicDescription: string;
  locationArea: string;
  occurredAt: string;
  privateDetails: string;
  verificationQuestions: string[];
  expectedAnswers: string[];
}

export function validateReportInput(input: ReportDraftInput): string[] {
  const errors: string[] = [];
  if (input.type !== 'lost' && input.type !== 'found') {
    errors.push('Report type must be Lost or Found.');
  }
  const title = input.title.trim();
  if (title.length < FIELD_LIMITS.TITLE_MIN || title.length > FIELD_LIMITS.TITLE_MAX) {
    errors.push(`Title must be between ${FIELD_LIMITS.TITLE_MIN} and ${FIELD_LIMITS.TITLE_MAX} characters.`);
  }
  if (!ITEM_CATEGORIES.includes(input.category)) {
    errors.push('Select a valid item category.');
  }
  const desc = input.publicDescription.trim();
  if (desc.length < FIELD_LIMITS.DESC_MIN || desc.length > FIELD_LIMITS.DESC_MAX) {
    errors.push(`Description must be between ${FIELD_LIMITS.DESC_MIN} and ${FIELD_LIMITS.DESC_MAX} characters.`);
  }
  const loc = input.locationArea.trim();
  if (loc.length < FIELD_LIMITS.LOCATION_MIN || loc.length > FIELD_LIMITS.LOCATION_MAX) {
    errors.push(`Location must be between ${FIELD_LIMITS.LOCATION_MIN} and ${FIELD_LIMITS.LOCATION_MAX} characters.`);
  }
  if (!input.occurredAt || Number.isNaN(Date.parse(input.occurredAt))) {
    errors.push('Provide a valid date and time.');
  }
  if (input.verificationQuestions.filter((q) => q.trim().length > 0).length === 0) {
    errors.push('Provide at least 1 private ownership verification question.');
  }
  if (input.expectedAnswers.filter((a) => a.trim().length > 0).length === 0) {
    errors.push('Provide at least 1 expected private verification answer.');
  }
  return errors;
}

export function generateHandoverCode(seed?: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'FND-';
  const source = seed || `${Date.now()}-${Math.random()}`;
  let hash = 0;
  for (let i = 0; i < source.length; i++) {
    hash = (hash * 31 + source.charCodeAt(i)) >>> 0;
  }
  for (let i = 0; i < 4; i++) {
    code += chars[(hash + i * 7) % chars.length];
    hash = (hash * 1664525 + 1013904223) >>> 0;
  }
  return code;
}
