import { normalizeSpaceFeatures } from '../utils/space-features';
import { PENDING_ANALYSIS_TAG } from './pending-analysis';
import { AnalysisResult, CaptureCategory, PlaceInfo, SourceApp } from '../types/capture';
import { sanitizeUrl } from '../utils/url-validator';

import { TIMESTAMP_ONLY_ADDRESS } from '../utils/capture-archive';

const VALID_SOURCES: SourceApp[] = ['instagram', 'threads', 'naver', 'google', 'youtube', 'other'];

export interface ConfidenceSignals {
  category: CaptureCategory;
  title: string;
  summary: string;
  extractedText: string;
  places: PlaceInfo[];
}

/**
 * Calibrate raw Gemini confidence against structural quality signals (TODOS F1):
 * - If category is 'place' but no places were extracted, cap confidence below 0.5 (0.35) so it enters UncertainQueue.
 * - If category is 'place' and none of the places have an address, apply a 0.15 penalty.
 * - If both summary and extractedText are empty on a text capture, apply a 0.25 penalty.
 */
export function calibrateConfidence(
  rawConfidence: number,
  signals: ConfidenceSignals,
): number {
  const clamped = Math.max(0, Math.min(1, rawConfidence));

  if (signals.category === 'place') {
    if (signals.places.length === 0) {
      return Math.min(clamped, 0.35);
    }
    const hasAnyAddress = signals.places.some(
      (p) => typeof p.address === 'string' && p.address.trim().length > 0,
    );
    if (!hasAnyAddress) {
      return Number(Math.max(0, clamped - 0.15).toFixed(2));
    }
    return clamped;
  }

  const hasText =
    signals.extractedText.trim().length > 0 || signals.summary.trim().length > 0;
  if (!hasText && signals.title === '제목 없음') {
    return Math.min(clamped, 0.4);
  }

  return clamped;
}

function validateSource(raw: unknown): SourceApp {
  if (typeof raw === 'string' && VALID_SOURCES.includes(raw as SourceApp)) {
    return raw as SourceApp;
  }
  return 'other';
}

function sanitizeLinks(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((link): link is string => typeof link === 'string')
    .map((link) => sanitizeUrl(link))
    .filter((link): link is string => link !== null);
}

function parseSingleResult(result: Record<string, unknown>): AnalysisResult {
  if (!result.category || !result.title) {
    throw new Error('필수 필드가 누락되었습니다.');
  }

  // Parse places array (support both new format and legacy placeName)
  let places: PlaceInfo[] = [];
  if (Array.isArray(result.places)) {
    places = result.places.map((p: { name?: string; address?: string; date?: string; links?: string[] }) => {
      const links = sanitizeLinks(p.links);
      const temporalAddress = typeof p.address === 'string' && TIMESTAMP_ONLY_ADDRESS.test(p.address.trim());
      return {
        name: p.name || '',
        ...(p.address && !temporalAddress && { address: p.address }),
        ...((p.date || temporalAddress) && { date: p.date || p.address }),
        ...(links.length > 0 && { links }),
      };
    }).filter((p: PlaceInfo) => p.name);
  } else if (result.placeName) {
    places = [{ name: (result as Record<string, string>).placeName, ...((result as Record<string, string>).address && { address: (result as Record<string, string>).address }) }];
  }

  // Clamp confidence to 0.0–1.0 (guard against model drift)
  const rawConfidence = typeof result.confidence === 'number' ? result.confidence : 1.0;
  const confidence = calibrateConfidence(rawConfidence, {
    category: result.category === 'place' ? 'place' : 'text',
    title: (result.title as string) || '제목 없음',
    summary: (result.summary as string) || '',
    extractedText: (result.extractedText as string) || '',
    places,
  });

  return {
    category: result.category === 'place' ? 'place' : 'text',
    title: (result.title as string) || '제목 없음',
    summary: (result.summary as string) || '',
    places,
    extractedText: (result.extractedText as string) || '',
    links: sanitizeLinks(result.links),
    // 분석 대기 태그는 서버가 한도 때 붙이는 예약어라, 모델이 낸 실제 결과에서는 지웁니다.
    tags: Array.isArray(result.tags) ? result.tags.filter((tag: unknown) => tag !== PENDING_ANALYSIS_TAG) : [],
    source: validateSource(result.source),
    confidence,
    sourceAccountId: typeof result.sourceAccountId === 'string' ? result.sourceAccountId : null,
    spaceFeatures: normalizeSpaceFeatures(result.spaceFeatures),
    ...(Array.isArray(result.keyInsights) && { keyInsights: result.keyInsights as string[] }),
    ...(Array.isArray(result.relatedSearchTerms) && { relatedSearchTerms: result.relatedSearchTerms as string[] }),
    ...(Array.isArray(result.sourceIndices) && {
      sourceIndices: (result.sourceIndices as unknown[])
        .filter((v): v is number => typeof v === 'number' && Number.isInteger(v))
    }),
  };
}

/** Build closing sequence by scanning open brackets/braces in order */
function buildClosingSequence(s: string): string {
  const stack: string[] = [];
  let inString = false;
  let escape = false;
  for (const ch of s) {
    if (escape) { escape = false; continue; }
    if (ch === '\\' && inString) { escape = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') stack.pop();
  }
  return stack.reverse().join('');
}

/** Try to repair truncated JSON by progressively trimming and closing brackets */
function tryParseJSON(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    let repaired = raw;
    for (let attempt = 0; attempt < 15; attempt++) {
      // Close any unterminated string
      const quotes = (repaired.match(/(?<!\\)"/g) || []).length;
      if (quotes % 2 !== 0) repaired += '"';
      // Remove trailing incomplete key-value or object
      repaired = repaired.replace(/,\s*"[^"]*"\s*:\s*"[^"]*"?\s*$/, '');
      repaired = repaired.replace(/,\s*\{[^}]*$/, '');
      repaired = repaired.replace(/,\s*$/, '');
      // Close open brackets/braces in correct nesting order
      const candidate = repaired + buildClosingSequence(repaired);
      try {
        return JSON.parse(candidate);
      } catch {
        // Trim one more trailing token and retry
        repaired = repaired.replace(/[,\s]*"?[^,\[\]{}]*$/, '');
        if (!repaired.trim()) break;
      }
    }
    return JSON.parse(raw);
  }
}

export function parseAnalysisResult(content: string): AnalysisResult {
  const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  const result = tryParseJSON(cleaned) as Record<string, unknown>;
  return parseSingleResult(result);
}

/** Parse batch analysis response — may return single merged result or multiple separate results */
export function parseBatchAnalysisResult(content: string): AnalysisResult[] {
  const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  const parsed = tryParseJSON(cleaned);

  if (Array.isArray(parsed)) {
    return parsed.map((item: Record<string, unknown>) => parseSingleResult(item));
  }
  // Single merged object
  return [parseSingleResult(parsed as Record<string, unknown>)];
}
