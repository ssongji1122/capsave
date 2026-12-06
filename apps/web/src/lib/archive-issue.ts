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
