import {
  applyResult, initialCursor, isAndroidScreenshot, nextCursor, pickBatch, remainingToday,
  selectNewAssets, type ImportItem,
} from '../screenshot-import';

const item = (id: string, creationTime: number): ImportItem => ({id, creationTime, status: 'pending', attempts: 0});
const one = item('one', 1);
const two = item('two', 2);
const three = item('three', 3);

it('starts 14 days back and selects unseen assets strictly after the cursor in creation order', () => {
  expect(initialCursor(Date.UTC(2026, 11, 1))).toBe(Date.UTC(2026, 10, 17));
  expect(selectNewAssets([three, one, two, three], 1, new Set())).toEqual([two, three]);
  expect(selectNewAssets([one, two, three], 1, new Set(['three']))).toEqual([two]);
  expect(nextCursor(1, [three, two])).toBe(3);
  expect(nextCursor(4, [])).toBe(4);
});
it('resets the successful-save allowance on a new day and picks only the oldest pending entries', () => {
  const state = {dailyKey: '2026-12-01', dailyCount: 29};
  expect(remainingToday(state, state.dailyKey)).toBe(1);
  expect(remainingToday(state, '2026-12-02')).toBe(30);
  expect(pickBatch([three, {...one, status: 'failed'}, two], 1)).toEqual([two]);
  expect(pickBatch([one], 0)).toEqual([]);
});
it('retries failures until the third attempt and keeps successes done', () => {
  const first = applyResult(one, 'failure');
  expect(first).toMatchObject({attempts: 1, status: 'pending'});
  expect(applyResult({...first, attempts: 2}, 'failure')).toMatchObject({attempts: 3, status: 'failed'});
  expect(applyResult(first, 'success').status).toBe('done');
});
it('matches only the Android screenshot filename prefix, ignoring case', () => {
  expect(isAndroidScreenshot({filename: 'ScreenShot_01.png'})).toBe(true);
  expect(isAndroidScreenshot({filename: 'IMG_Screenshot.png'})).toBe(false);
});
