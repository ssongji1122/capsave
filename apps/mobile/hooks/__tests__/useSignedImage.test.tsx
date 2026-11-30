import React from 'react';
import { getAssetInfoAsync } from 'expo-media-library';
import { useSignedImage } from '../useSignedImage';

jest.mock('expo-media-library', () => ({ getAssetInfoAsync: jest.fn() }));
jest.mock('@/services/supabase', () => ({ supabase: {} }));

const renderer = require('react-test-renderer');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

it('resolves the original photo and clears its cached URI when the asset disappears', async () => {
  const observed: Array<string | null | undefined> = [];
  function Photo() {
    observed.push(useSignedImage('scrave-local-asset://photo/L0/001'));
    return null;
  }
  let tree: ReturnType<typeof renderer.create>;
  (getAssetInfoAsync as jest.Mock).mockResolvedValue({ localUri: 'file:///photo.jpg' });
  await renderer.act(async () => { tree = renderer.create(<Photo />); });
  expect(getAssetInfoAsync).toHaveBeenCalledWith('photo/L0/001');
  expect(observed.at(-1)).toBe('file:///photo.jpg');
  await renderer.act(async () => { tree.unmount(); });
  observed.length = 0;
  (getAssetInfoAsync as jest.Mock).mockRejectedValue(new Error('asset missing'));
  await renderer.act(async () => { tree = renderer.create(<Photo />); });
  expect(observed[0]).toBe('file:///photo.jpg');
  expect(observed.at(-1)).toBeNull();
  await renderer.act(async () => { tree.unmount(); });
});
