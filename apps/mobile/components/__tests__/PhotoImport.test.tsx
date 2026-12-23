import React from 'react';
import { PhotoImport } from '../PhotoImport';
import { launchImageLibraryAsync } from 'expo-image-picker';
const renderer = require('react-test-renderer');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const mockImport = {
  result: { state: 'disabled' },
  selected: [],
  pick: jest.fn(),
  configure: jest.fn().mockResolvedValue(true),
};
jest.mock('@/contexts/ScreenshotImportContext', () => ({ useScreenshotImport: () => mockImport }));
jest.mock('@/contexts/CapturesContext',()=>({useCaptures:()=>({captures:[],saveCapture:jest.fn()})}));
jest.mock('@/services/supabase',()=>({supabase:{}}));
jest.mock('@/components/ScraveText', () => ({ Text: require('react-native').Text }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-media-library', () => ({ getAssetInfoAsync: jest.fn() }));
it('직접 고른 여러 사진만 받으며 시작 시점은 별도로 고른다', async () => {
  let tree: any;
  await renderer.act(async () => {
    tree = renderer.create(<PhotoImport />);
  });
  const press = (label: string) =>
    renderer.act(async () => {
      await tree.root.findAllByProps({ accessibilityLabel: label })[0].props.onPress();
    });
  expect(mockImport.configure).not.toHaveBeenCalled();
  await press('전체 사진');
  expect(mockImport.configure).not.toHaveBeenCalled();
  await press('앞으로 찍는 사진부터');
  expect(mockImport.configure).toHaveBeenCalledWith('photos', 'new');
  (launchImageLibraryAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///one' }, { uri: 'file:///two' }],
  });
  await press('선택한 사진만');
  expect(mockImport.configure).toHaveBeenCalledWith('selected', 'new');
  expect(mockImport.pick).toHaveBeenCalledWith(['file:///one', 'file:///two']);
  await renderer.act(async () => tree.unmount());
});

it('사진 선택을 취소해도 원치 않게 자동 가져오기가 바뀌지 않는다', async () => {
  mockImport.configure.mockClear();
  mockImport.pick.mockClear();
  (launchImageLibraryAsync as jest.Mock).mockResolvedValue({ canceled: true, assets: null });
  let tree: any;
  await renderer.act(async () => {
    tree = renderer.create(<PhotoImport />);
  });
  await renderer.act(async () => {
    await tree.root.findAllByProps({ accessibilityLabel: '선택한 사진만' })[0].props.onPress();
  });
  expect(mockImport.configure).not.toHaveBeenCalled();
  expect(mockImport.pick).not.toHaveBeenCalled();
  await renderer.act(async () => tree.unmount());
});

it('처음에는 권한을 묻지 않고 범위와 시작 시점을 따로 보여 준다', async () => {
  mockImport.configure.mockClear();
  let tree: any;
  await renderer.act(async () => { tree = renderer.create(<PhotoImport />); });
  const find = (label: string) => tree.root.findAllByProps({ accessibilityLabel: label })[0];
  expect(find('스크린샷만').props.accessibilityState.selected).toBe(false);
  expect(find('기존 사진도 포함')).toBeUndefined();
  await renderer.act(async () => find('스크린샷만').props.onPress());
  expect(find('스크린샷만').props.accessibilityState.selected).toBe(true);
  expect(find('전체 사진').props.accessibilityState.selected).toBe(false);
  expect(mockImport.configure).not.toHaveBeenCalled();
  await renderer.act(async () => find('기존 사진도 포함').props.onPress());
  expect(mockImport.configure).toHaveBeenCalledWith('screenshots', 'history');
  await renderer.act(async () => tree.unmount());
});
