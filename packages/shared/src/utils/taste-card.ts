const MAX_TAGS = 3;
const MIN_MATCHES = 2;
const MAX_TAG_LENGTH = 16;
const CONTACT_OR_LINK = /[@:/]|(?:\d[\s.-]*){6}|www\./i;

export function commonTags(captures: readonly { id: number; tags: string[] }[]) {
  const tags = new Map<string, { label: string; count: number }>();
  const seen = new Set<number>();
  for (const capture of captures) {
    if (seen.has(capture.id)) continue;
    seen.add(capture.id);
    const counted = new Set<string>();
    for (const raw of capture.tags) {
      if (typeof raw !== 'string') continue;
      const label = raw.normalize('NFKC').trim().replace(/^#+/, '').trim().replace(/\s+/g, ' ');
      const key = label.toLowerCase();
      if (!label || label.length > MAX_TAG_LENGTH || CONTACT_OR_LINK.test(label) || counted.has(key))
        continue;
      counted.add(key);
      const match = tags.get(key);
      if (match) match.count++;
      else tags.set(key, { label, count: 1 });
    }
  }
  return [...tags.values()]
    .filter((tag) => tag.count >= MIN_MATCHES)
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_TAGS);
}

// Portrait screenshots fit side by side. Keep the final row close in size to the first.
export function cardRows<T>(items: readonly T[]): T[][] {
  const rows = items.length <= 3 ? 1 : items.length <= 6 ? 2 : 3;
  const result: T[][] = [];
  let offset = 0;
  for (let remaining = rows; remaining > 0; remaining--) {
    const size = Math.ceil((items.length - offset) / remaining);
    result.push(items.slice(offset, offset + size));
    offset += size;
  }
  return result;
}
