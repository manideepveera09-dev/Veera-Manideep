import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

let cachedAi: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to run AI agents.'
    );
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export interface InlineImagePart {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function loadItemImagePart(imageUrl?: string): InlineImagePart | null {
  if (!imageUrl || typeof imageUrl !== 'string') return null;

  if (imageUrl.startsWith('data:')) {
    const match = imageUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return null;
    return {
      inlineData: {
        mimeType: match[1],
        data: match[2],
      },
    };
  }

  if (imageUrl.startsWith('/src/assets/images/')) {
    const assetsDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
    const resolved = path.resolve(process.cwd(), imageUrl.slice(1));
    if (!resolved.startsWith(assetsDir + path.sep)) {
      return null;
    }
    if (!fs.existsSync(resolved)) return null;
    const ext = path.extname(resolved).toLowerCase();
    const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) return null;
    const bytes = fs.readFileSync(resolved);
    return {
      inlineData: {
        mimeType,
        data: bytes.toString('base64'),
      },
    };
  }

  return null;
}

export async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      const isDailyQuota = msg.includes('GenerateRequestsPerDay') || msg.includes('quota exceeded');
      const isTransient =
        !isDailyQuota && (msg.includes('503') || msg.includes('UNAVAILABLE'));
      if (!isTransient || attempt === maxRetries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}
