import { CaptureSaveLimitError, saveAnalyzedCapture } from '../analyze-save-flow';
import { runScreenshotImport } from '../screenshot-import-runner';
import { openScreenshotImportStore } from '../screenshot-import-store';
import { getDatabase } from '../database';

jest.mock('../database', () => ({ getDatabase: jest.fn() }));
// Exercise the queue SQL and transaction boundaries on a real in-memory SQLite database.
const {DatabaseSync} = require('node:sqlite');
let sqlite: InstanceType<typeof DatabaseSync>;
beforeEach(() => {
  sqlite = new DatabaseSync(':memory:');
  const database = {
    execAsync: async (sql: string) => sqlite.exec(sql),
    runAsync: async (sql: string, ...args: unknown[]) => sqlite.prepare(sql).run(...args),
    getAllAsync: async (sql: string, ...args: unknown[]) => sqlite.prepare(sql).all(...args),
    withExclusiveTransactionAsync: async (task: (db: unknown) => Promise<void>) => {
      sqlite.exec('BEGIN');
      try { await task(database); sqlite.exec('COMMIT'); }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  (getDatabase as jest.Mock).mockResolvedValue(database);
});
afterEach(() => sqlite.close());

const now = new Date(2026, 11, 1, 12).getTime();
const asset = (id: string, offset = 1, filename = 'Screenshot.png') => ({
  id, creationTime: now - offset, filename, mediaSubtypes: ['screenshot'],
});
async function setup() {
  const store = await openScreenshotImportStore('user-a');
  const media = {
    getPermissionsAsync: jest.fn().mockResolvedValue({granted: true, accessPrivileges: 'all'}),
    getAlbumAsync: jest.fn().mockResolvedValue(null),
    getAssetsAsync: jest.fn().mockResolvedValue({assets: [asset('a')], hasNextPage: false}),
    getAssetInfoAsync: jest.fn().mockResolvedValue({localUri: 'file:///screenshot.png'}),
  };
  const deps = {
    store, media, onProgress: jest.fn(), platform: 'ios' as 'ios' | 'android', now: () => now,
    analyzeImage: jest.fn().mockResolvedValue({}), getToken: jest.fn(),
    saveAnalyzedCapture: jest.fn().mockResolvedValue({saved: true}), uploadImage: jest.fn(),
    saveOptions: {userId: 'user-a', localCaptureCount: 0, maxCaptures: 100,
      countServerCaptures: jest.fn().mockResolvedValue(0), saveCapture: jest.fn(), deleteUploadedImage: jest.fn()},
  };
  return deps;
}
it('requires opt-in, an active import and photo permission before discovery', async () => {
  const deps = await setup();
  expect((await runScreenshotImport(deps)).state).toBe('disabled');
  await deps.store.setFlag('enabled', true);
  await deps.store.setFlag('paused', true);
  expect((await runScreenshotImport(deps)).state).toBe('paused');
  expect(deps.media.getPermissionsAsync).not.toHaveBeenCalled();
  await deps.store.setFlag('paused', false);
  deps.media.getPermissionsAsync.mockResolvedValue({granted: false});
  expect((await runScreenshotImport(deps)).state).toBe('needs_permission');
  expect(deps.media.getAssetsAsync).not.toHaveBeenCalled();
});
it('paginates with a fixed cursor, deduplicates and counts a simultaneous run once', async () => {
  const deps = await setup();
  await deps.store.setFlag('enabled', true);
  deps.media.getAssetsAsync
    .mockResolvedValueOnce({assets: [asset('a', 2)], hasNextPage: true, endCursor: 'page1'})
    .mockResolvedValueOnce({assets: [asset('a', 2), asset('b', 2)], hasNextPage: false});
  const [result] = await Promise.all([runScreenshotImport(deps), runScreenshotImport(deps)]);
  expect(result).toMatchObject({imported: 2, analyzed: 2, pending: 0, failed: 0});
  expect(deps.media.getAssetsAsync.mock.calls[1][0]).toMatchObject({
    after: 'page1', createdAfter: deps.media.getAssetsAsync.mock.calls[0][0].createdAfter,
    first: 200, mediaType: 'photo', mediaSubtypes: ['screenshot'], sortBy: [['creationTime', true]],
  });
  expect(deps.onProgress.mock.calls).toEqual([[2, false, 2], [1, false, 2]]);
  expect(deps.analyzeImage).toHaveBeenCalledTimes(2);
  expect(deps.analyzeImage).toHaveBeenCalledWith('file:///screenshot.png', deps.getToken);
  expect((await deps.store.readMeta()).dailyCount).toBe(2);
  const other = await openScreenshotImportStore('user-b');
  expect(await other.readMeta()).toMatchObject({enabled: false, cursor: null, dailyCount: 0});
  expect(await other.openItems()).toEqual([]);
});
it('uses the Android album when available and otherwise filters filenames', async () => {
  const deps = await setup();
  deps.platform = 'android';
  await deps.store.setFlag('enabled', true);
  deps.media.getAssetsAsync.mockResolvedValue({assets: [asset('cam', 5, 'IMG.png'), asset('ss', 4)], hasNextPage: false});
  expect((await runScreenshotImport(deps)).imported).toBe(1);
  expect(deps.media.getAlbumAsync).toHaveBeenCalledWith('Screenshots');
  deps.media.getAlbumAsync.mockResolvedValue({id: 'album'});
  deps.media.getAssetsAsync.mockResolvedValue({assets: [asset('renamed', 1, 'custom.png')], hasNextPage: false});
  expect((await runScreenshotImport(deps)).imported).toBe(1);
  expect(deps.media.getAssetsAsync).toHaveBeenLastCalledWith(expect.objectContaining({album: 'album'}));
});
it('stops at the save limit without consuming retries, then supports retrying a failed save', async () => {
  const deps = await setup();
  await deps.store.setFlag('enabled', true);
  deps.saveAnalyzedCapture.mockRejectedValueOnce(new CaptureSaveLimitError(100));
  expect(await runScreenshotImport(deps)).toMatchObject({state: 'save_limit', analyzed: 0, pending: 1});
  expect((await deps.store.openItems())[0].attempts).toBe(0);
  deps.saveAnalyzedCapture.mockResolvedValue({saved: false});
  for (let attempt = 1; attempt <= 3; attempt++) await runScreenshotImport(deps);
  expect((await deps.store.readMeta()).dailyCount).toBe(0);
  expect((await deps.store.openItems())[0]).toMatchObject({status: 'failed', attempts: 3});
  await deps.store.retryFailed();
  expect((await deps.store.openItems())[0]).toMatchObject({status: 'pending', attempts: 0});
});
it('persists the daily limit and drains the backlog the next day', async () => {
  const deps = await setup();
  await deps.store.setFlag('enabled', true);
  deps.media.getAssetsAsync.mockResolvedValue({assets: Array.from({length: 31}, (_, i) => asset(String(i), i + 1)), hasNextPage: false});
  expect(await runScreenshotImport(deps)).toMatchObject({imported: 31, analyzed: 30, pending: 1});
  expect(await runScreenshotImport(deps)).toMatchObject({imported: 0, analyzed: 0, pending: 1});
  deps.now = () => new Date(2026, 11, 2, 0, 1).getTime();
  expect(await runScreenshotImport(deps)).toMatchObject({analyzed: 1, pending: 0});
  expect((await deps.store.readMeta()).dailyCount).toBe(1);
});

it('finishes the last available save and stops before analyzing another image', async () => {
  const deps = await setup();
  await deps.store.setFlag('enabled', true);
  deps.saveOptions.countServerCaptures.mockResolvedValue(99);
  deps.media.getAssetsAsync.mockResolvedValue({assets: [asset('a'), asset('b')], hasNextPage: false});

  deps.saveAnalyzedCapture.mockImplementation(saveAnalyzedCapture);
  const result = await runScreenshotImport(deps);
  expect(result).toMatchObject({state: 'save_limit', analyzed: 1, pending: 1});
  expect(deps.analyzeImage).toHaveBeenCalledTimes(1);
  expect(deps.saveOptions.saveCapture).toHaveBeenCalledWith({}, 'scrave-local-asset://a');
  expect(deps.uploadImage).not.toHaveBeenCalled();
});
it('keeps the cursor unchanged after a page error and resumes without losing tied timestamps', async () => {
  const deps = await setup();
  await deps.store.setFlag('enabled', true);
  const first = {assets: [asset('a')], hasNextPage: true, endCursor: 'next'};
  deps.media.getAssetsAsync.mockResolvedValueOnce(first).mockRejectedValueOnce(new Error('page failed'));
  await expect(runScreenshotImport(deps)).rejects.toThrow('page failed');
  expect((await deps.store.readMeta()).cursor).toBeNull();
  expect(await deps.store.openItems()).toEqual([]);
  deps.media.getAssetsAsync.mockResolvedValueOnce(first)
    .mockResolvedValueOnce({assets: [asset('b')], hasNextPage: false});
  expect(await runScreenshotImport(deps)).toMatchObject({imported: 2, analyzed: 2});
});

it('does not upload or remove an object when saving the analysis fails', async () => {
  const deps = await setup();
  await deps.store.setFlag('enabled', true);
  deps.saveAnalyzedCapture.mockImplementation(saveAnalyzedCapture);
  deps.saveOptions.saveCapture.mockRejectedValue(new Error('save failed'));
  expect(await runScreenshotImport(deps)).toMatchObject({analyzed: 0, pending: 1});
  expect(deps.saveOptions.saveCapture).toHaveBeenCalledWith({}, 'scrave-local-asset://a');
  expect(deps.uploadImage).not.toHaveBeenCalled();
  expect(deps.saveOptions.deleteUploadedImage).not.toHaveBeenCalled();
});
it('AI 한도로 받은 분석 대기 결과는 저장하지 않고, 시도 횟수도 쓰지 않은 채 다음 실행으로 넘깁니다', async () => {
  const deps = await setup();
  await deps.store.setFlag('enabled', true);
  deps.media.getAssetsAsync.mockResolvedValue({assets: [asset('a', 2), asset('b', 1)], hasNextPage: false});
  deps.analyzeImage.mockResolvedValue({title: '분석 대기 캡처', tags: ['분석대기'], confidence: 0});
  const result = await runScreenshotImport(deps);
  expect(deps.saveAnalyzedCapture).not.toHaveBeenCalled();
  expect(deps.analyzeImage).toHaveBeenCalledTimes(1);
  expect(result).toMatchObject({state: 'ready', analyzed: 0, pending: 2, failed: 0});
  expect((await deps.store.readMeta()).dailyCount).toBe(0);
  expect((await deps.store.openItems()).every(item => item.attempts === 0)).toBe(true);
});
it('전체 사진은 기기에서만 모으며 범위를 좁히면 이전 대기 사진을 분석하지 않는다', async () => {
  const deps = await setup();
  const photos = [asset('camera', 5, 'IMG.jpg'), asset('screen', 3)];
  photos[0].mediaSubtypes = [];
  deps.media.getAssetsAsync.mockResolvedValue({assets: photos, hasNextPage:false});
  await deps.store.configure('photos',0);
  expect(await runScreenshotImport(deps)).toMatchObject({pending:2, analyzed:0, scope:'photos'});
  expect(deps.media.getAssetsAsync.mock.calls[0][0].mediaSubtypes).toBeUndefined();
  expect(deps.media.getAssetInfoAsync).not.toHaveBeenCalled();
  expect(deps.analyzeImage).not.toHaveBeenCalled();
  await deps.store.configure('screenshots',0);
  expect(await runScreenshotImport(deps)).toMatchObject({pending:1,scope:'screenshots'});
  expect((await deps.store.openItems()).map(x=>x.id)).toEqual(['screen']);
  await deps.store.reviewed('screen');
  await deps.store.configure('photos',0);
  expect(await runScreenshotImport(deps)).toMatchObject({pending:1});
  expect((await deps.store.openItems())[0].id).toBe('camera');
  await deps.store.configure('selected',now);
  deps.media.getPermissionsAsync.mockClear();
  expect(await runScreenshotImport(deps)).toMatchObject({state:'disabled',pending:0,scope:'selected'});
  expect(deps.media.getPermissionsAsync).not.toHaveBeenCalled();
  expect(deps.analyzeImage).not.toHaveBeenCalled();
});
it('기준일 이전 사진을 제외하고 안드로이드의 제한 접근과 중복을 처리한다',async()=>{
  const deps=await setup();
  deps.platform='android';
  deps.media.getPermissionsAsync.mockResolvedValue({granted:true,accessPrivileges:'limited'});
  await deps.store.configure('photos',now-3);
  deps.media.getAssetsAsync.mockResolvedValue({assets:[asset('old',5),asset('new',1)],hasNextPage:false});
  expect(await runScreenshotImport(deps)).toMatchObject({limited:true,pending:1,imported:1});
  expect(await runScreenshotImport(deps)).toMatchObject({pending:1,imported:0});
  expect(deps.media.getAlbumAsync).not.toHaveBeenCalled();
  expect(deps.analyzeImage).not.toHaveBeenCalled();
});
it('전체 사진을 불러올 때 한 번에 한 묶음만 읽고 그 다음부터 이어간다',async()=>{
 const deps=await setup();
 await deps.store.configure('photos',0);
 const first=Array.from({length:200},(_,i)=>asset('x'+i,400-i));
 deps.media.getAssetsAsync.mockResolvedValueOnce({assets:first,hasNextPage:true,endCursor:'200'})
 .mockResolvedValueOnce({assets:[asset('next')],hasNextPage:false});
 expect(await runScreenshotImport(deps)).toMatchObject({pending:200,more:true});
 expect(deps.media.getAssetsAsync).toHaveBeenCalledTimes(1);
 expect(await runScreenshotImport(deps)).toMatchObject({pending:201,more:false});
 expect(deps.media.getAssetsAsync.mock.calls[1][0].after).toBe('200');
 expect(deps.analyzeImage).not.toHaveBeenCalled();
});
