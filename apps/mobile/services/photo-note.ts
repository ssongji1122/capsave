import type { AnalysisResult } from './ai-analyzer';

const TITLE_LENGTH = 56;
export function photoNoteResult(title: string, memo: string): AnalysisResult {
  const summary = memo.trim();
  const tags = Array.from(
    new Set(Array.from(summary.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu), (m) => m[1])),
  );
  return {
    title: title.trim() || summary.split('\n')[0].slice(0, TITLE_LENGTH) || '내 사진',
    summary,
    tags,
    category: 'text',
    source: 'other',
    places: [],
    links: [],
    confidence: 1,
    extractedText: '',
    sourceAccountId: null,
  };
}
