import { isPendingAnalysisResult, toLocalAssetRef } from '@scrave/shared';
import type { AssetsOptions } from 'expo-media-library';
import type { analyzeImage } from './ai-analyzer';
import { CaptureSaveLimitError, type saveAnalyzedCapture } from './analyze-save-flow';
import {
  applyResult,
  initialCursor,
  isAndroidScreenshot,
  nextCursor,
  pickBatch,
  remainingToday,
  selectNewAssets,
  type ImportAsset,
  type ImportItem,
  type PhotoScope,
} from './screenshot-import';
import type { ScreenshotImportStore } from './screenshot-import-store';

const PAGE_SIZE = 200;
type Platform = 'ios' | 'android';
type SaveOptions = Parameters<typeof saveAnalyzedCapture>[0];
interface LibraryAsset extends ImportAsset {
  filename: string;
  mediaSubtypes?: string[];
}
interface Media {
  getPermissionsAsync(
    writeOnly: boolean,
    granular: ['photo'],
  ): Promise<{ granted: boolean; accessPrivileges?: string }>;
  getAlbumAsync(name: string): Promise<{ id: string } | null>;
  getAssetsAsync(
    options: AssetsOptions,
  ): Promise<{ assets: LibraryAsset[]; hasNextPage: boolean; endCursor: string }>;
  getAssetInfoAsync(id: string): Promise<{ localUri?: string; uri?: string }>;
}
interface ImportDeps {
  store: ScreenshotImportStore;
  media: Media;
  platform: Platform;
  analyzeImage: typeof analyzeImage;
  getToken: () => Promise<string | null>;
  uploadImage: (uri: string, userId: string) => Promise<string | null>;
  saveAnalyzedCapture: typeof saveAnalyzedCapture;
  saveOptions: Pick<
    SaveOptions,
    | 'userId'
    | 'localCaptureCount'
    | 'maxCaptures'
    | 'countServerCaptures'
    | 'saveCapture'
    | 'deleteUploadedImage'
  >;
  now?: () => number;
  isActive?: () => boolean;
  onProgress?: (remaining: number, limited: boolean, total: number) => void;
}
type State = 'disabled' | 'paused' | 'needs_permission' | 'ready' | 'save_limit' | 'daily_limit';
export interface ScreenshotImportResult {
  state: State;
  scope?: PhotoScope;
  reviewIds?: string[];
  more?: boolean;
  imported: number;
  analyzed: number;
  pending: number;
  failed: number;
  limited: boolean;
}

function localDay(time: number): string {
  const date = new Date(time);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

async function discover(
  { media, platform, isActive }: ImportDeps,
  cursor: number,
  scope?: PhotoScope,
  pageId?: string,
) {
  const allPhotos = scope === 'photos';
  const album = !allPhotos && platform === 'android' ? await media.getAlbumAsync('Screenshots') : null;
  const options: AssetsOptions = {
    mediaType: 'photo',
    createdAfter: cursor,
    sortBy: [['creationTime', true]],
    first: PAGE_SIZE,
    ...(allPhotos
      ? {}
      : platform === 'ios'
        ? { mediaSubtypes: ['screenshot'] }
        : album && { album: album.id }),
  };
  const assets: ImportAsset[] = [];
  const pages = new Set<string>();
  let after = pageId;
  if (pageId) pages.add(pageId);
  let nextPage: string | undefined;
  while (isActive?.() !== false) {
    const page = await media.getAssetsAsync({ ...options, after });
    for (const asset of page.assets) {
      const screenshot =
        platform === 'ios'
          ? asset.mediaSubtypes?.includes('screenshot')
          : Boolean(album) || isAndroidScreenshot(asset);
      if (allPhotos || screenshot) assets.push({ id: asset.id, creationTime: asset.creationTime });
    }
    if (!page.hasNextPage) break;
    if (!page.endCursor || pages.has(page.endCursor))
      throw new Error('사진 목록을 끝까지 읽지 못했습니다.');
    if (scope) {
      nextPage = page.endCursor;
      break;
    }
    pages.add(page.endCursor);
    after = page.endCursor;
  }
  return { assets: selectNewAssets(assets, cursor, new Set()), nextPage };
}

async function execute(deps: ImportDeps): Promise<ScreenshotImportResult> {
  const { store, media, saveOptions, now = Date.now, isActive = () => true } = deps;
  const meta = await store.readMeta();
  let imported = 0;
  let analyzed = 0;
  let limited = false;
  let more = false;
  const finish = async (state: State) => {
    const open = await store.openItems();
    const pending = open.filter((item) => item.status === 'pending').length;
    const reviewIds = meta.scope && state === 'ready' ? open.map((item) => item.id) : [];
    return {
      state,
      scope: meta.scope,
      reviewIds,
      more,
      imported,
      analyzed,
      limited,
      pending,
      failed: open.length - pending,
    };
  };
  if (!meta.enabled || meta.scope === 'selected') return finish('disabled');
  if (meta.paused || !isActive()) return finish('paused');
  const permission = await media.getPermissionsAsync(false, ['photo']);
  if (!permission.granted) return finish('needs_permission');
  limited = permission.accessPrivileges === 'limited';

  const cursor = meta.cursor ?? initialCursor(now());
  const { assets, nextPage } = await discover(deps, cursor, meta.scope, meta.page);
  if (!isActive()) return finish('paused');
  // Keep the initial date filter stable while traversing the photo library's pages.
  const highWater = nextCursor(Math.max(cursor, meta.highWater ?? 0), assets);
  more = Boolean(nextPage);
  imported = await store.enqueue(assets, more ? cursor : highWater, nextPage, more ? highWater : 0);

  // New imports are local previews. Only legacy opt-ins retain automatic analysis.
  if (meta.scope) return finish('ready');
  const queue = await store.openItems();
  const allowance = remainingToday(meta, localDay(now()));
  const batch = pickBatch(queue, allowance);
  // Check before sending the first image. The existing save flow checks again before saving.
  let captureCount = saveOptions.localCaptureCount;
  if (batch.length && captureCount < saveOptions.maxCaptures) {
    captureCount = Math.max(captureCount, await saveOptions.countServerCaptures(saveOptions.userId));
  }
  for (const [index, item] of batch.entries()) {
    if (!isActive()) return finish('paused');
    if (captureCount + analyzed >= saveOptions.maxCaptures) return finish('save_limit');
    deps.onProgress?.(batch.length - index, limited, batch.length);
    let updated: ImportItem;
    try {
      const info = await media.getAssetInfoAsync(item.id);
      const uri = info.localUri ?? (deps.platform === 'android' ? info.uri : undefined);
      if (!uri) throw new Error('스크린샷 파일을 열 수 없습니다.');
      if (!isActive()) return finish('paused');
      const result = await deps.analyzeImage(uri, deps.getToken);
      if (!isActive()) return finish('paused');
      // AI 한도에 걸린 결과는 빈 카드로 저장하지 않습니다. 사진첩 참조만 남는 카드는 다시 분석할 수 없기 때문입니다.
      // 이 항목은 시도 횟수를 쓰지 않은 채 대기로 두고, 같은 묶음의 나머지도 다음 실행으로 미룹니다.
      if (isPendingAnalysisResult(result)) return finish('ready');
      const saved = await deps.saveAnalyzedCapture({
        ...saveOptions,
        result,
        imageUri: null,
        existingStoragePath: toLocalAssetRef(item.id),
        uploadStatus: 'idle',
        uploadImage: () => deps.uploadImage(uri, saveOptions.userId),
      });
      updated = applyResult(item, saved.saved ? 'success' : 'failure');
    } catch (error) {
      if (error instanceof CaptureSaveLimitError) return finish('save_limit');
      if (!isActive()) return finish('paused');
      updated = applyResult(item, 'failure');
    }
    // A local write failure must never be mistaken for another failed analysis.
    await store.record(updated, localDay(now()));
    if (updated.status === 'done') analyzed++;
  }
  const dailyLimit = remainingToday(await store.readMeta(), localDay(now())) === 0;
  return finish(dailyLimit ? 'daily_limit' : 'ready');
}

let running: { store: ScreenshotImportStore; promise: Promise<ScreenshotImportResult> } | undefined;

export async function runScreenshotImport(deps: ImportDeps): Promise<ScreenshotImportResult> {
  while (running) {
    if (running.store === deps.store) return running.promise;
    // A new account waits for any in-flight save to settle before starting its own scan.
    await running.promise.catch(() => undefined);
  }
  const promise = execute(deps).finally(() => {
    running = undefined;
  });
  running = { store: deps.store, promise };
  return promise;
}
