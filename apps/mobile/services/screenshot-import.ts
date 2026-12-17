export const DAILY_AUTO_ANALYZE_LIMIT = 30;
export const FIRST_RUN_LOOKBACK_DAYS = 14;
export const MAX_ANALYZE_ATTEMPTS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ImportAsset {
  id: string;
  creationTime: number;
}

export interface ImportItem extends ImportAsset {
  status: 'pending' | 'done' | 'failed';
  attempts: number;
}

export type PhotoScope = 'photos' | 'screenshots' | 'selected';
export interface ImportMeta {
  scope?: PhotoScope;
  page?: string;
  highWater?: number;
  enabled: boolean;
  paused: boolean;
  cursor: number | null;
  dailyKey: string;
  dailyCount: number;
}

export function initialCursor(now: number): number {
  return now - FIRST_RUN_LOOKBACK_DAYS * DAY_MS;
}

export function selectNewAssets<T extends ImportAsset>(assets: T[], cursor: number, knownIds: ReadonlySet<string>): T[] {
  const seen = new Set(knownIds);
  return assets.filter(asset => {
    if (asset.creationTime <= cursor || seen.has(asset.id)) return false;
    seen.add(asset.id);
    return true;
  }).sort((a, b) => a.creationTime - b.creationTime);
}

export function nextCursor(cursor: number, enqueued: ImportAsset[]): number {
  return enqueued.reduce((latest, asset) => Math.max(latest, asset.creationTime), cursor);
}

export function remainingToday(state: Pick<ImportMeta, 'dailyKey' | 'dailyCount'>, todayKey: string): number {
  const used = state.dailyKey === todayKey ? state.dailyCount : 0;
  return Math.max(0, DAILY_AUTO_ANALYZE_LIMIT - used);
}

export function pickBatch(queue: ImportItem[], remaining: number): ImportItem[] {
  return queue.filter(item => item.status === 'pending')
    .sort((a, b) => a.creationTime - b.creationTime)
    .slice(0, Math.max(0, remaining));
}

export function applyResult(item: ImportItem, outcome: 'success' | 'failure'): ImportItem {
  if (outcome === 'success') return {...item, status: 'done'};
  const attempts = item.attempts + 1;
  return {...item, attempts, status: attempts >= MAX_ANALYZE_ATTEMPTS ? 'failed' : 'pending'};
}

export function isAndroidScreenshot(asset: {filename: string}): boolean {
  return /^screenshot/i.test(asset.filename);
}
