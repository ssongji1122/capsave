import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AI_CLAUDE_GUIDE_MODEL, AI_CLAUDE_VISION_MODEL, AI_GUIDE_MODEL_ENDPOINT, AI_MODEL_ENDPOINT } from '@scrave/shared';
import { extractGeminiText, postGemini, postGuideGemini } from '@/lib/gemini';

const CLAUDE_URL = 'https://api.anthropic.com/v1/messages';
const photoBody = {
  systemInstruction: { parts: [{ text: '규칙' }] },
  contents: [{ parts: [{ text: '분석' }, { inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } }] }],
  generationConfig: { temperature: 0.1, maxOutputTokens: 200 },
};
const guideBody = { contents: [{ parts: [{ text: '초안' }] }], generationConfig: { responseMimeType: 'application/json' } };
const claudeAnswer = (text: string, stop_reason = 'end_turn') =>
  Response.json({ stop_reason, content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }] });
const mockFetch = () => vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const urls = (mock: ReturnType<typeof mockFetch>) => mock.mock.calls.map(([url]) => url);
const sent = (mock: ReturnType<typeof mockFetch>) => JSON.parse(String(mock.mock.calls[0]![1].body));

beforeEach(() => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'claude-key');
  vi.stubEnv('AI_VISION_PROVIDER', 'claude');
  vi.stubEnv('AI_GUIDE_PROVIDER', 'claude');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('Claude 전환', () => {
  it('사진 요청을 Claude 형식으로 보내고 답을 Gemini 모양으로 돌려줍니다', async () => {
    const fetchImpl = mockFetch().mockResolvedValueOnce(claudeAnswer('{"a":1}'));
    const response = await postGemini('g', photoBody, fetchImpl);

    expect(extractGeminiText((await response.json()).candidates)).toBe('{"a":1}');
    expect(urls(fetchImpl)).toEqual([CLAUDE_URL]);
    expect(sent(fetchImpl)).toEqual({
      model: AI_CLAUDE_VISION_MODEL,
      max_tokens: 200,
      system: '규칙',
      messages: [{ role: 'user', content: [
        { type: 'text', text: '분석' },
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } },
      ] }],
      output_config: { effort: 'low' },
      thinking: { type: 'disabled' },
    });
  });

  it('가이드는 Sonnet으로 보내고 생각 설정을 넣지 않습니다', async () => {
    const fetchImpl = mockFetch().mockResolvedValueOnce(claudeAnswer('{}'));
    await postGuideGemini('g', guideBody, fetchImpl);
    expect(urls(fetchImpl)).toEqual([CLAUDE_URL]);
    expect(sent(fetchImpl)).toMatchObject({ model: AI_CLAUDE_GUIDE_MODEL, system: expect.stringContaining('JSON') });
    expect(sent(fetchImpl)).not.toHaveProperty('thinking');
  });

  it.each([
    ['크레딧 부족', async () => new Response('', { status: 400 })],
    ['한도 초과', async () => new Response('', { status: 429 })],
    ['잘린 답', async () => claudeAnswer('{"a":', 'max_tokens')],
    ['거절', async () => claudeAnswer('', 'refusal')],
    ['시간 초과', async () => { throw new DOMException('timed out', 'TimeoutError'); }],
  ])('%s이면 Gemini Flash-Lite로 한 번만 넘깁니다', async (_name, first) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const send of [postGemini, postGuideGemini]) {
      const fetchImpl = mockFetch().mockImplementationOnce(first).mockResolvedValueOnce(new Response('{}'));
      expect((await send('g', send === postGemini ? photoBody : guideBody, fetchImpl)).ok).toBe(true);
      expect(urls(fetchImpl)).toEqual([CLAUDE_URL, `${AI_MODEL_ENDPOINT}?key=g`]);
    }
    expect(JSON.stringify(warn.mock.calls)).not.toContain('claude-key');
  });

  it.each([
    ['설정이 없으면', 'AI_VISION_PROVIDER', 'AI_GUIDE_PROVIDER'],
    ['키가 없으면', 'ANTHROPIC_API_KEY', 'ANTHROPIC_API_KEY'],
  ])('%s Claude로 보내지 않습니다', async (_name, first, second) => {
    vi.stubEnv(first, '');
    vi.stubEnv(second, '');
    const photo = mockFetch().mockResolvedValue(new Response('{}'));
    const guide = mockFetch().mockResolvedValue(new Response('{}'));
    await postGemini('g', photoBody, photo);
    await postGuideGemini('g', guideBody, guide);
    expect(urls(photo)).toEqual([`${AI_MODEL_ENDPOINT}?key=g`]);
    expect(urls(guide)).toEqual([`${AI_GUIDE_MODEL_ENDPOINT}?key=g`]);
  });
});
