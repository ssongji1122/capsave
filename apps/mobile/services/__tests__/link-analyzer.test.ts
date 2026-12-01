import * as FileSystem from 'expo-file-system/legacy';
import { analyzeLink } from '../link-analyzer';

jest.mock('expo-constants', () => ({ expoConfig: { extra: { serverUrl: 'https://example.org' } } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'unique' }));
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/', writeAsStringAsync: jest.fn(), deleteAsync: jest.fn(),
}));
const url = 'https://threads.com/@writer/post/A';
const getToken = async () => 'session';
const originalFetch = global.fetch;
beforeEach(() => { global.fetch = jest.fn(); jest.clearAllMocks(); });
afterAll(() => { global.fetch = originalFetch; });

it('submits the link with session auth and writes the cover before saving', async () => {
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({
    result: { title: '글', category: 'text', source: 'threads' }, cover: 'YQ==', usedImages: false,
  }) });
  const { imageUri, result } = await analyzeLink(url, getToken);
  expect(fetch).toHaveBeenCalledWith('https://example.org/api/analyze-link', expect.objectContaining({
    method: 'POST', headers: expect.objectContaining({ Authorization: 'Bearer session' }), body: JSON.stringify({ url }),
  }));
  expect(imageUri).toMatch(/^file:\/\/\/docs\/.+\.jpg$/);
  expect(FileSystem.writeAsStringAsync).toHaveBeenCalledWith(imageUri, 'YQ==', { encoding: 'base64' });
  expect(result.title).toBe('글');
});
it('reports an unsavable post when the cover is absent', async () => {
  (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ result: {}, cover: null }) });
  await expect(analyzeLink(url, getToken)).rejects.toThrow(/이미지/);
  expect(FileSystem.writeAsStringAsync).not.toHaveBeenCalled();
});
