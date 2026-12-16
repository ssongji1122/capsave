import React from 'react';
import { Alert } from 'react-native';
import AnalyzeScreen from '../../app/capture/analyze';
import { Text } from '@/components/ScraveText';
const renderer = require('react-test-renderer');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const mockSave = jest.fn(),
  mockReviewed = jest.fn(),
  mockBack = jest.fn(),
  mockUpload = jest.fn(),
  mockRemove = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack }),
  useLocalSearchParams: () => ({ imageUri: 'file:///test', importId: 'album-1' }),
}));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Icon' }));
jest.mock('@/components/ScraveText', () => ({ Text: require('react-native').Text }));
jest.mock('@/contexts/ScreenshotImportContext', () => ({
  useScreenshotImport: () => ({ reviewed: mockReviewed }),
}));
jest.mock('@/contexts/CapturesContext', () => ({
  useCaptures: () => ({ captures: [], saveCapture: mockSave, refresh: async () => {} }),
}));
jest.mock('@/services/map-linker', () => ({}));
jest.mock('@/services/ai-analyzer', () => ({
  analyzeImage: async () => ({
    title: 'window',
    category: 'text',
    summary: 'note',
    source: 'other',
    links: [],
    tags: [],
    places: [],
    extractedText: '',
  }),
}));
jest.mock('@/services/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) } },
  uploadImageToStorage: (...args: unknown[]) => mockUpload(...args),
  deleteImageFromStorage: (...args: unknown[]) => mockRemove(...args),
}));
jest.mock('@scrave/shared', () => ({ countUserCaptures: async () => 0, MAX_FREE_CAPTURES: 100 }));
it('분석 후 저장을 다시 누르면 정리한 임시 경로를 재사용하지 않는다', async () => {
  const alerts = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockSave.mockRejectedValueOnce(Error('network')).mockResolvedValueOnce(5);
  mockUpload.mockResolvedValueOnce('me/one.jpg').mockResolvedValueOnce('me/two.jpg');
  let tree: any;
  try {
    await renderer.act(async () => {
      tree = renderer.create(<AnalyzeScreen />);
    });
    const press = () =>
      renderer.act(async () => {
        let button = tree.root
          .findAllByType(Text)
          .find((node: any) => node.props.children === '저장하기');
        while (button && !button.props.onPress) button = button.parent;
        await button.props.onPress();
      });
    await press();
    expect(mockRemove).toHaveBeenCalledWith('me/one.jpg');
    expect(mockReviewed).not.toHaveBeenCalled();
    await press();
    expect(mockSave.mock.calls[1][1]).toBe('me/two.jpg');
    expect(mockReviewed).toHaveBeenCalledWith('album-1');
    expect(mockBack).toHaveBeenCalledTimes(1);
  } finally {
    await renderer.act(async () => tree?.unmount());
    alerts.mockRestore();
  }
});
