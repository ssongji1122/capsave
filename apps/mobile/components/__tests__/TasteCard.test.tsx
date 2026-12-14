import React from 'react';
import { TouchableOpacity, Alert, Platform, TextInput } from 'react-native';
import { TasteCard } from '../TasteCard';
import { Image } from 'expo-image';
import { captureRef } from 'react-native-view-shot';
import { shareAsync } from 'expo-sharing';
import { requestPermissionsAsync, saveToLibraryAsync } from 'expo-media-library';
import type { CaptureItem } from '../../services/database';

// 캐시가 없으면 첫 렌더링에 React Native 모듈 변환 시간도 포함됩니다.
const COLD_RENDER_TIMEOUT_MS = 30_000;
jest.setTimeout(COLD_RENDER_TIMEOUT_MS);

const renderer = require('react-test-renderer');
const { act } = renderer;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
jest.mock('../../hooks/useSignedImage', () => ({ useSignedImage: (uri: string) => uri || null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('expo-image', () => ({
  Image: Object.assign((props: any) => require('react').createElement('TestImage', props), {
    loadAsync: jest.fn(async () => ({ width: 64, height: 48, release: jest.fn() })),
    generateBlurhashAsync: jest.fn(async () => '00TSUA'),
  }),
}));
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(async () => '/card.png'),
  releaseCapture: jest.fn(),
}));
jest.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: jest.fn() }));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: false })),
  saveToLibraryAsync: jest.fn(),
}));

const items = [1, 2, 3].map(
  (id) => ({ id, title: '사진 ' + id, imageUri: 'file:///' + id, tags: ['나무'] }) as CaptureItem,
);
it('previews in tap order, blocks partial images, exports a single PNG and retains selection', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let tree: any;
  await act(async () => {
    tree = renderer.create(<TasteCard captures={items} />);
  });
  const button = (name: string) =>
    tree.root.findAllByType(TouchableOpacity).find((node: any) => node.props.accessibilityLabel === name)
      .props;
  const press = async (name: string) =>
    act(async () => {
      await button(name).onPress();
    });
  await press('사진 3');
  expect(button('미리보기').disabled).toBe(true);
  await press('사진 1');
  await press('미리보기');
  const images = tree.root.findAllByType('TestImage');
  expect(images.map((image: any) => image.props.source.uri)).toEqual(['file:///3', 'file:///1']);
  await act(async () => images[0].props.onDisplay());
  expect(button('이미지 공유').disabled).toBe(true);
  await act(async () => images[1].props.onDisplay());
  expect(button('이미지 공유').disabled).toBe(false);
  const switchTags = tree.root
    .findAllByType(TouchableOpacity)
    .find((node: any) => node.props.accessibilityRole === 'switch');
  expect(JSON.stringify(tree.toJSON())).toContain('나무');
  await act(async () => {
    switchTags.props.onPress();
  });
  expect(JSON.stringify(tree.toJSON())).not.toContain('나무');
  expect(JSON.stringify(tree.toJSON())).toContain('밝은 색');
  await press('문구 편집');
  const fields = tree.root.findAllByType(TextInput);
  await act(async () => {
    fields[0].props.onChangeText('나의 수집');
    fields[1].props.onChangeText('두 장의 기록');
  });
  await press('편집 완료');
  expect(JSON.stringify(tree.toJSON())).toContain('나의 수집');
  expect(JSON.stringify(tree.toJSON())).toContain('두 장의 기록');
  await press('이미지 공유');
  expect(captureRef).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ format: 'png' }));
  expect(shareAsync).toHaveBeenCalledWith(
    'file:///card.png',
    expect.objectContaining({ mimeType: 'image/png' }),
  );
  await press('사진에 저장');
  expect(saveToLibraryAsync).toHaveBeenCalledWith('file:///card.png');
  const os = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
  const version = Object.getOwnPropertyDescriptor(Platform, 'Version')!;
  try {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    Object.defineProperty(Platform, 'Version', { configurable: true, value: 31 });
    await press('사진에 저장');
    expect(requestPermissionsAsync).toHaveBeenCalledWith(true);
    expect(saveToLibraryAsync).toHaveBeenCalledTimes(1);
  } finally {
    Object.defineProperty(Platform, 'OS', os);
    Object.defineProperty(Platform, 'Version', version);
  }
  await press('다시 고르기');
  expect(button('사진 3').accessibilityState.checked).toBe(true);
  await act(async () => tree.unmount());
  alert.mockRestore();
});

it('does not export a card with a missing original or invent a shared tag', async () => {
  let tree: any;
  const incomplete = [{ ...items[0], imageUri: '', tags: [] }, items[1]];
  await act(async () => {
    tree = renderer.create(<TasteCard captures={incomplete} />);
  });
  const button = (name: string) =>
    tree.root.findAllByType(TouchableOpacity).find((node: any) => node.props.accessibilityLabel === name)
      .props;
  for (const name of ['사진 1', '사진 2', '미리보기']) {
    await act(async () => {
      button(name).onPress();
    });
  }
  await act(async () => tree.root.findByType('TestImage').props.onDisplay());
  expect(button('이미지 공유').disabled).toBe(true);
  expect(button('사진에 저장').disabled).toBe(true);
  expect(JSON.stringify(tree.toJSON())).toContain('겹치는 태그가 없습니다');
  await act(async () => tree.unmount());
});

it('does not block sharing or invent a palette when reading colors fails', async () => {
  let tree: any;
  jest.mocked(Image.generateBlurhashAsync).mockRejectedValueOnce(new Error('image unavailable'));
  await act(async () => {
    tree = renderer.create(<TasteCard captures={items} />);
  });
  const button = (name: string) =>
    tree.root.findAllByType(TouchableOpacity).find((node: any) => node.props.accessibilityLabel === name)
      .props;
  for (const name of ['사진 1', '사진 2', '미리보기']) {
    await act(async () => {
      button(name).onPress();
    });
  }
  await act(async () => {
    for (const image of tree.root.findAllByType('TestImage')) {
      image.props.onLoad({ source: { width: 1200, height: 800 } });
      image.props.onDisplay();
    }
  });
  expect(button('이미지 공유').disabled).toBe(false);
  expect(JSON.stringify(tree.toJSON())).toContain('색상표를 생략했습니다');
  expect(JSON.stringify(tree.toJSON())).not.toContain('밝은 색');
  await act(async () => tree.unmount());
});
