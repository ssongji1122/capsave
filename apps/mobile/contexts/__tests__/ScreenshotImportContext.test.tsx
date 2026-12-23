import React from 'react';
import { AppState, Platform } from 'react-native';
import { ScreenshotImportProvider, useScreenshotImport } from '../ScreenshotImportContext';
import { openScreenshotImportStore } from '../../services/screenshot-import-store';
import { runScreenshotImport } from '../../services/screenshot-import-runner';
import * as media from 'expo-media-library';

jest.mock('../CapturesContext', () => ({useCaptures: () => ({captures: [], refresh: mockRefresh, saveCapture: mockSaveCapture})}));
jest.mock('../../services/ai-analyzer', () => ({analyzeImage: jest.fn()}));
jest.mock('../../services/supabase', () => ({supabase: {}, uploadImageToStorage: jest.fn()}));
jest.mock('../../services/screenshot-import-runner', () => ({runScreenshotImport: jest.fn()}));
jest.mock('../../services/screenshot-import-store', () => ({openScreenshotImportStore: jest.fn()}));
jest.mock('@scrave/shared', () => ({MAX_FREE_CAPTURES: 100, countUserCaptures: jest.fn()}), {virtual: true});
jest.mock('expo-media-library', () => ({requestPermissionsAsync: jest.fn()}));

const mockRefresh = jest.fn();
const mockSaveCapture = jest.fn();
const renderer = require('react-test-renderer');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

it('requests permission only on enable, refreshes after importing, and reruns on foreground', async () => {
  const store = {setFlag: jest.fn(), readMeta: jest.fn().mockResolvedValue({enabled: false})};
  (openScreenshotImportStore as jest.Mock).mockResolvedValue(store);
  const counts = {imported: 0, analyzed: 0, pending: 0, failed: 0, limited: false};
  (runScreenshotImport as jest.Mock).mockResolvedValueOnce({...counts, state: 'disabled'})
    .mockResolvedValue({...counts, state: 'ready', analyzed: 1});
  (media.requestPermissionsAsync as jest.Mock).mockResolvedValue({granted: true});
  jest.replaceProperty(Platform, 'OS', 'ios');
  const previousState = AppState.currentState;
  AppState.currentState = 'active';
  const listener = jest.spyOn(AppState, 'addEventListener').mockReturnValue({remove: jest.fn()});
  let value!: ReturnType<typeof useScreenshotImport>;
  function Consumer() { value = useScreenshotImport(); return null; }
  let tree: any;
  await renderer.act(async () => {
    tree = renderer.create(<ScreenshotImportProvider userId="u"><Consumer/></ScreenshotImportProvider>);
  });
  expect(runScreenshotImport).toHaveBeenCalledTimes(1);
  expect(media.requestPermissionsAsync).not.toHaveBeenCalled();
  await renderer.act(async () => value.enable());
  expect(media.requestPermissionsAsync).toHaveBeenCalledWith(false, ['photo']);
  expect(store.setFlag).toHaveBeenCalledWith('enabled', true);
  expect(mockRefresh).toHaveBeenCalled();
  const change = listener.mock.calls.find(([kind]) => kind === 'change')![1];
  await renderer.act(async () => {change('background'); change('active');});
  expect(runScreenshotImport).toHaveBeenCalledTimes(3);
  await renderer.act(async () => tree.unmount());
  AppState.currentState = previousState;
  jest.restoreAllMocks();
});

it('백그라운드 가져오기의 저장은 알림창을 띄우지 않는 조용한 저장으로 부릅니다', async () => {
  (openScreenshotImportStore as jest.Mock).mockResolvedValue({setFlag: jest.fn(), readMeta: jest.fn()});
  (runScreenshotImport as jest.Mock).mockReset().mockResolvedValue({imported: 0, analyzed: 0, pending: 0, failed: 0, limited: false, state: 'ready'});
  const previousState = AppState.currentState;
  AppState.currentState = 'active';
  const listener = jest.spyOn(AppState, 'addEventListener').mockReturnValue({remove: jest.fn()});
  let tree: any;
  await renderer.act(async () => { tree = renderer.create(<ScreenshotImportProvider userId="u"><></></ScreenshotImportProvider>); });
  const deps = (runScreenshotImport as jest.Mock).mock.calls[0][0];
  await deps.saveOptions.saveCapture({title: 't'}, 'scrave-local-asset://a');
  expect(mockSaveCapture).toHaveBeenCalledWith({title: 't'}, 'scrave-local-asset://a', {quiet: true});
  await renderer.act(async () => tree.unmount());
  listener.mockRestore();
  AppState.currentState = previousState;
});

it('직접 선택은 전체 접근을 요청하지 않으며 권한 거절 시 자동 수집을 시작하지 않습니다',async()=>{
  const store = {configure:jest.fn(),readMeta:jest.fn().mockResolvedValue({enabled:false})};
  (openScreenshotImportStore as jest.Mock).mockResolvedValue(store);
  (runScreenshotImport as jest.Mock).mockReset().mockResolvedValue({state:'disabled',analyzed:0});
  (media.requestPermissionsAsync as jest.Mock).mockReset().mockResolvedValue({granted:false,canAskAgain:true});
  jest.replaceProperty(Platform,'OS','ios');
  const previous = AppState.currentState;
  jest.spyOn(AppState,'addEventListener').mockReturnValue({remove:jest.fn()});
  AppState.currentState='active';
  let value!: ReturnType<typeof useScreenshotImport>;
  function Consumer(){ value=useScreenshotImport(); return null; }
  let tree:any;
  try {
    await renderer.act(async()=>{tree=renderer.create(<ScreenshotImportProvider userId="u"><Consumer/></ScreenshotImportProvider>)});
    await renderer.act(async()=>value.configure('selected','new'));
    expect(media.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(store.configure).toHaveBeenCalledWith('selected',expect.any(Number));
    await renderer.act(async()=>value.configure('photos','history'));
    expect(store.configure).toHaveBeenCalledTimes(1);
    expect(value.error).toContain('사진 접근');
    (media.requestPermissionsAsync as jest.Mock).mockResolvedValue({granted:true});
    await renderer.act(async()=>value.configure('photos','history'));
    expect(store.configure).toHaveBeenCalledWith('photos',0);
  }finally{
    await renderer.act(async()=>tree.unmount());
    AppState.currentState=previous;
    jest.restoreAllMocks();
  }
});
