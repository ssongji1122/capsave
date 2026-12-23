import { readScreenshotText, type AnalysisResult } from '@scrave/shared';

export function applyReading(original: AnalysisResult, text: string, file: File): AnalysisResult {
  const reading = readScreenshotText(text);
  if (!reading) return original;
  return {
    ...original,
    title: original.title === file.name ? reading.title : original.title,
    category: reading.isPlace ? 'place' : original.category,
    extractedText: [original.extractedText, reading.text].filter(Boolean).join('\n\n'),
  };
}

export function photoMatch(text: string | undefined, query: string, title: string) {
  if (!text || !query) return;
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const lines = text.split('\n');
  for (const term of terms) {
    if (title.toLowerCase().includes(term)) continue;
    const line = lines.find((value) => value.toLowerCase().includes(term));
    if (line) return { line, term };
  }
}
