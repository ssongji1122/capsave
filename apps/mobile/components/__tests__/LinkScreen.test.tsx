import React from 'react';
import { TextInput, TouchableOpacity } from 'react-native';
import LinkScreen from '../../app/capture/link';
import { analyzeLink } from '@/services/link-analyzer';
import { uploadImageToStorage } from '@/services/supabase';

const renderer = require('react-test-renderer');
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const mockCaptures: any[] = [];
const mockReplace = jest.fn();
const mockSave = jest.fn();
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ replace: mockReplace }) }));
jest.mock('@/contexts/CapturesContext', () => ({ useCaptures: () => ({ captures: mockCaptures, saveCapture: mockSave }) }));
jest.mock('@/services/link-analyzer', () => ({ analyzeLink: jest.fn() }));
jest.mock('@/services/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'reader' }, access_token: 'session' } } }) } },
  uploadImageToStorage: jest.fn(), deleteImageFromStorage: jest.fn(),
}));
jest.mock('@scrave/shared', () => ({ ...jest.requireActual('@scrave/shared'), MAX_FREE_CAPTURES: 100, countUserCaptures: async () => 0 }));
jest.mock('expo-file-system/legacy', () => ({ deleteAsync: jest.fn().mockResolvedValue(undefined) }));

it('uploads the document cover, saves one card and opens the returned card ID', async () => {
  const imageUri = 'file:///docs/link.jpg';
  const result = { title: '서울 산책', source: 'instagram' };
  (analyzeLink as jest.Mock).mockResolvedValue({ imageUri, result });
  (uploadImageToStorage as jest.Mock).mockResolvedValue('reader/cover.jpg');
  mockSave.mockResolvedValue(51);
  let screen!: ReturnType<typeof renderer.create>;
  await renderer.act(async () => { screen = renderer.create(<LinkScreen />); });
  const button = () => screen.root.findByType(TouchableOpacity).props;
  expect(button().disabled).toBe(true);
  await renderer.act(async () => screen.root.findByType(TextInput).props.onChangeText('https://instagram.com/p/Seoul/'));
  await renderer.act(async () => { await Promise.all([button().onPress(), button().onPress()]); });
  expect(analyzeLink).toHaveBeenCalledTimes(1);
  expect(uploadImageToStorage).toHaveBeenCalledWith(imageUri, 'reader');
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(result, 'reader/cover.jpg', { quiet: true });
  expect(mockReplace).toHaveBeenCalledWith('/capture/51');
  await renderer.act(async () => screen.unmount());
});

it('같은 게시물 주소는 분석 요청 전에 기존 기록으로 이동할 수 있다', async () => {
  jest.clearAllMocks();
  mockCaptures.push({ id: 5, title: '서울 산책', summary: '', links: ['https://instagram.com/p/Seoul/'] });
  let screen: any;
  await renderer.act(async () => { screen = renderer.create(<LinkScreen />); });
  await renderer.act(async () => screen.root.findByType(TextInput).props.onChangeText('https://www.instagram.com/p/Seoul/?igsh=abc'));
  await renderer.act(async () => screen.root.findByType(TouchableOpacity).props.onPress());
  expect(analyzeLink).not.toHaveBeenCalled();
  await renderer.act(async () => screen.root.findAllByProps({accessibilityLabel:'기존 기록 열기'})[0].props.onPress());
  expect(mockReplace).toHaveBeenCalledWith('/capture/5');
  await renderer.act(async () => screen.unmount());
  mockCaptures.length = 0;
});
