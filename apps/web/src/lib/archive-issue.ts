export function issueRange(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  return {
    label: `${year} · ${month + 1}월호`,
    start: new Date(year, month, 1).toISOString(),
    end: new Date(year, month + 1, 1).toISOString(),
  };
}

export function countInIssue(captures: readonly { createdAt: string }[], range: ReturnType<typeof issueRange>) {
  const start = Date.parse(range.start);
  const end = Date.parse(range.end);
  return captures.filter(({ createdAt }) => {
    const saved = Date.parse(createdAt);
    return saved >= start && saved < end;
  }).length;
}

/** The input is the visible card list, already sorted by most recent save. */
export function groupBySavedMonth<T extends { createdAt: string }>(captures: readonly T[]) {
  const groups = new Map<string, { key: string; label: string; items: T[] }>();
  for (const capture of captures) {
    const date = new Date(capture.createdAt);
    const month = date.getMonth() + 1;
    const key = Number.isNaN(month) ? 'undated' : `${date.getFullYear()}-${month}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, label: Number.isNaN(month) ? '날짜 미상' : `${month}월`, items: [] };
      groups.set(key, group);
    }
    group.items.push(capture);
  }
  return Array.from(groups.values());
}
