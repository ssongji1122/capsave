import React from 'react';
import { TextInput } from 'react-native';
import { PhotoNote } from '../PhotoNote';
import { uploadImageToStorage, deleteImageFromStorage } from '@/services/supabase';
const renderer = require('react-test-renderer');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const mockCaptures: any[] = [];
const mockDigest = 'ab'.repeat(32);
jest.mock('@/services/photo-upload', () => ({
  preparePhoto: async () => ({ digest: mockDigest, data: new ArrayBuffer(0) }),
}));
const mockSave = jest.fn(),
  mockUser = jest.fn(),
  mockAnalyze = jest.fn();
jest.mock('@/services/ai-analyzer', () => ({ analyzeImage: mockAnalyze }));
jest.mock('@/contexts/CapturesContext', () => ({
  useCaptures: () => ({ captures: mockCaptures, saveCapture: mockSave }),
}));
jest.mock('@/components/ScraveText', () => ({ Text: require('react-native').Text }));
jest.mock('@/services/supabase', () => ({
  supabase: { auth: { getSession: () => mockUser() } },
  uploadImageToStorage: jest.fn(),
  deleteImageFromStorage: jest.fn(),
}));
jest.mock('@scrave/shared', () => ({ ...jest.requireActual('@scrave/shared'), countUserCaptures: async () => 0, MAX_FREE_CAPTURES: 100 }));
const done = jest.fn();
let tree: any;
beforeEach(async () => {
  jest.clearAllMocks();
  mockCaptures.length = 0;
  mockUser.mockResolvedValue({ data: { session: { user: { id: 'one' } } } });
  (uploadImageToStorage as jest.Mock).mockResolvedValue('one/photo.jpg');
  await renderer.act(async () => {
    tree = renderer.create(
      <PhotoNote uri="file:///선택.jpg" owner="one" onExisting={jest.fn()} onSaved={done} onCancel={jest.fn()} />,
    );
  });
});
afterEach(async () => renderer.act(async () => tree.unmount()));
const save = () =>
  renderer.act(async () => {
    await tree.root.findAllByProps({ accessibilityLabel: '계정에 저장' })[0].props.onPress();
  });
it('선택한 사진에 글을 붙여 분석 없이 명시적으로 저장한다', async () => {
  expect(uploadImageToStorage).not.toHaveBeenCalled();
  const [title, memo] = tree.root.findAllByType(TextInput);
  await renderer.act(async () => {
    title.props.onChangeText('  창가  ');
    memo.props.onChangeText('오후 조명 #거실');
  });
  await save();
  expect(mockAnalyze).not.toHaveBeenCalled();
  expect(uploadImageToStorage).toHaveBeenCalledWith('file:///선택.jpg', 'one', expect.objectContaining({digest: mockDigest}));
  expect(mockSave).toHaveBeenCalledWith(
    expect.objectContaining({ title: '창가', summary: '오후 조명 #거실', tags: ['거실'] }),
    'one/photo.jpg',
  );
  expect(done).toHaveBeenCalledTimes(1);
});
it('저장 실패 시 대기 목록을 유지하고 다음 저장에서는 파일을 다시 올린다', async () => {
  mockSave.mockRejectedValueOnce(Error('offline'));
  await save();
  expect(done).not.toHaveBeenCalled();
  expect(deleteImageFromStorage).toHaveBeenCalledWith('one/photo.jpg');
  await save();
  expect(uploadImageToStorage).toHaveBeenCalledTimes(2);
  expect(done).toHaveBeenCalledTimes(1);
});
it('선택한 뒤 다른 계정으로 바뀌면 사진을 업로드하지 않는다', async () => {
  mockUser.mockResolvedValue({ data: { session: { user: { id: 'other' } } } });
  await save();
  expect(uploadImageToStorage).not.toHaveBeenCalled();
  expect(mockSave).not.toHaveBeenCalled();
});

it('이미 보관한 사진은 한 번 더 확인할 때까지 올리지 않는다', async () => {
  mockCaptures.push({ id: 2, imageUri: 'one/100_a_' + mockDigest + '.jpg', title: '창가', summary: '', links: [] });
  await save();
  expect(uploadImageToStorage).not.toHaveBeenCalled();
  expect(mockSave).not.toHaveBeenCalled();
  await renderer.act(async () => tree.root.findAllByProps({accessibilityLabel:'따로 저장'})[0].props.onPress());
  expect(mockSave).toHaveBeenCalledTimes(1);
});
