import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import { MAX_FREE_CAPTURES } from '@scrave/shared';
import { normalizeAnalysisResult } from './analyzers/normalize-result';

const HTTP_ERRORS: Record<number, string> = {
  400: '인스타그램이나 스레드 게시물 주소를 넣어 주세요.',
  401: '링크를 저장하려면 다시 로그인해 주세요.',
  403: `무료 플랜 저장 한도(${MAX_FREE_CAPTURES}개)에 도달했습니다.`,
  502: '게시물을 읽거나 분석하지 못했습니다. 주소를 확인하고 다시 시도해 주세요.',
};

export async function analyzeLink(url: string, getToken: () => Promise<string | null>) {
  const serverUrl = Constants.expoConfig?.extra?.serverUrl;
  if (!serverUrl) throw new Error('분석 서버 주소가 설정되지 않았습니다.');
  const token = await getToken();
  if (!token) throw new Error(HTTP_ERRORS[401]);
  const response = await fetch(`${serverUrl}/api/analyze-link`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ url: url.trim() }),
  }).catch(() => { throw new Error('분석 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.'); });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = body?.error;
    throw new Error(typeof message === 'string' && /[가-힣]/.test(message) ? message :
      HTTP_ERRORS[response.status] ?? '링크를 분석하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  }
  const { result, cover } = await response.json();
  if (typeof cover !== 'string' || !cover) throw new Error('저장할 표지 이미지가 없는 게시물입니다.');
  if (!result || typeof result.title !== 'string') throw new Error('분석 결과를 읽지 못했습니다.');
  if (!FileSystem.documentDirectory) throw new Error('기기의 이미지 저장 공간을 열 수 없습니다.');
  const imageUri = `${FileSystem.documentDirectory}link-${randomUUID()}.jpg`;
  try {
    await FileSystem.writeAsStringAsync(imageUri, cover, { encoding: 'base64' });
  } catch {
    await FileSystem.deleteAsync(imageUri, { idempotent: true }).catch(() => undefined);
    throw new Error('표지 이미지를 기기에 저장하지 못했습니다.');
  }
  return { result: normalizeAnalysisResult(result), imageUri };
}
