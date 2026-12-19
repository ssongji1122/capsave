import type { CaptureItem as SharedCaptureItem, PaginatedResult } from '@scrave/shared';
import type { CaptureItem as MobileCaptureItem, CaptureCategory } from './database';
import { selectArchiveCaptures } from './archive-view';

export interface SessionLike {
  user: {
    id: string;
  };
}

interface LoadCapturesDeps {
  getServerCaptures: (
    cursor?: string,
  ) => Promise<Pick<PaginatedResult, 'items'> & Partial<Pick<PaginatedResult, 'hasMore' | 'nextCursor'>>>;
  isCurrent?: () => boolean;
  replaceCachedCaptures: (captures: MobileCaptureItem[]) => Promise<void>;
}

interface DeleteCaptureForSessionDeps {
  deleteServerCapture: (id: number) => Promise<void>;
  deleteLocalCapture: (id: number) => Promise<void>;
  alertDeleteFailure: () => void;
}

export function toMobileCapture(item: SharedCaptureItem): MobileCaptureItem {
  return {
    id: item.id,
    category: item.category as CaptureCategory,
    title: item.title,
    summary: item.summary,
    places: item.places,
    extractedText: item.extractedText,
    links: item.links,
    tags: item.tags,
    spaceFeatures: item.spaceFeatures ?? [],
    source: item.source,
    imageUri: item.imageUrl,
    confidence: item.confidence,
    sourceAccountId: item.sourceAccountId,
    createdAt: item.createdAt,
  };
}

export async function loadCapturesForSession(
  session: SessionLike | null,
  deps: LoadCapturesDeps,
): Promise<MobileCaptureItem[]> {
  if (!session) {
    return [];
  }

  const records = new Map<number, MobileCaptureItem>();
  const seen = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await deps.getServerCaptures(cursor);
    if (deps.isCurrent?.() === false) return [];
    for (const item of page.items) {
      if (item.userId !== session.user.id) throw Error('기록의 소유 계정이 달라졌어요.');
      if (!records.has(item.id)) records.set(item.id, toMobileCapture(item));
    }
    if (!page.hasMore) break;
    if (!page.nextCursor || seen.has(page.nextCursor))
      throw Error('이전 기록을 끝까지 불러오지 못했어요.');
    cursor = page.nextCursor;
    seen.add(cursor);
  } while (cursor);
  const mobileItems = [...records.values()];
  await deps.replaceCachedCaptures(mobileItems);
  return mobileItems;
}

export async function deleteCaptureForSession(
  session: SessionLike | null,
  id: number,
  deps: DeleteCaptureForSessionDeps,
): Promise<boolean> {
  if (session) {
    try {
      await deps.deleteServerCapture(id);
    } catch {
      deps.alertDeleteFailure();
      return false;
    }
  }

  await deps.deleteLocalCapture(id);
  return true;
}

export function getSessionVisibleCaptures(
  activeSessionUserId: string | null,
  capturesOwnerId: string | null,
  captures: MobileCaptureItem[],
): MobileCaptureItem[] {
  if (!activeSessionUserId || capturesOwnerId !== activeSessionUserId) {
    return [];
  }

  return captures;
}

export function searchVisibleCaptures(
  query: string,
  visibleCaptures: MobileCaptureItem[],
): MobileCaptureItem[] {
  return selectArchiveCaptures(visibleCaptures, {}, { query, lens: 'all', section: 'all' });
}
