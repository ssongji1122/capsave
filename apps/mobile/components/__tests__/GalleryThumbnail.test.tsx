import React from 'react';
import { Image } from 'expo-image';
import { CaptureCard } from '../CaptureCard';

const renderer = require('react-test-renderer');
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-image', () => ({ Image: 'PreviewImage' }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('@/services/map-linker', () => ({}));
jest.mock('@/hooks/useSignedImage', () => ({ useSignedImage: (uri: string) => uri }));
jest.mock('@/contexts/UserPreferencesContext', () => ({ useUserPreferences: () => ({}) }));
it('보관함에는 칸을 채운 사진을 보여주고 누르면 원래 기록이 열린다', async () => {
  const item = {
    id: 12,
    title: '창가',
    category: 'text',
    imageUri: 'one/image.png',
    summary: '',
    createdAt: '2026-12-16',
    source: 'other',
    places: [],
    links: [],
    tags: [],
    extractedText: '',
    confidence: null,
    sourceAccountId: null,
  } as const;
  let tree: any;
  await renderer.act(async () => {
    tree = renderer.create(<CaptureCard compact item={{ ...item, places: [], links: [], tags: [] }} />);
  });
  expect(tree.root.findByType(Image).props.contentFit).toBe('cover');
  tree.root.findAllByProps({ accessibilityRole: 'button' })[0].props.onPress();
  expect(mockPush).toHaveBeenCalledWith('/capture/12');
  await renderer.act(async () => tree.unmount());
});
