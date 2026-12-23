import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import * as media from 'expo-media-library';
import Constants from 'expo-constants';
import { countUserCaptures, MAX_FREE_CAPTURES } from '@scrave/shared';
import { useCaptures } from './CapturesContext';
import { analyzeImage } from '../services/ai-analyzer';
import { saveAnalyzedCapture } from '../services/analyze-save-flow';
import { deleteImageFromStorage, supabase, uploadImageToStorage } from '../services/supabase';
import { openScreenshotImportStore } from '../services/screenshot-import-store';
import { runScreenshotImport, type ScreenshotImportResult } from '../services/screenshot-import-runner';

import type { PhotoScope } from '../services/screenshot-import';
type Start = 'history' | 'new';
type Command =
  | { scope: PhotoScope; start: Start }
  | { reviewed: string }
  | 'enable'
  | 'pause'
  | 'resume'
  | 'retry'
  | 'refresh';
interface ImportView {
  result: ScreenshotImportResult | null;
  progress: number;
  progressTotal: number;
  limited: boolean;
  changing: boolean;
  error: string;
}
const initial: ImportView = {
  result: null,
  progress: 0,
  progressTotal: 0,
  limited: false,
  changing: false,
  error: '',
};
const Context = createContext<
  | (ImportView & {
      enable: () => Promise<void>;
      configure: (scope: PhotoScope, start: Start) => Promise<boolean>;
      owner: string | null;
      selected: string[];
      pick: (uris: string[]) => void;
      reviewed: (id: string) => Promise<void>;
      act: (command: Command) => Promise<void>;
    })
  | null
>(null);

async function getToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export function ScreenshotImportProvider({
  userId,
  children,
}: {
  userId: string | null;
  children: React.ReactNode;
}) {
  const [selected, pick] = useState<string[]>([]);
  const [view, setView] = useState(initial);
  const captures = useCaptures();
  const latest = useRef(captures);
  latest.current = captures;
  const commandRef = useRef<(command: Command) => Promise<boolean>>(async () => false);

  useEffect(() => {
    setView(initial);
    pick([]);
    const platform = Platform.OS;
    if (!userId || (platform !== 'ios' && platform !== 'android')) return;
    // The opt-in covers only the Gemini analysis path shown in the archive.
    if (Constants.expoConfig?.extra?.aiProvider === 'openai') return;
    const accountId = userId;
    const mobilePlatform = platform;
    let active = AppState.currentState == null || AppState.currentState === 'active';
    let disposed = false;
    let changing = false;
    let generation = 0;
    let storePromise: ReturnType<typeof openScreenshotImportStore> | undefined;
    let inFlight: Promise<void> | undefined;
    function store() {
      storePromise ??= openScreenshotImportStore(accountId).catch((error) => {
        storePromise = undefined;
        throw error;
      });
      return storePromise;
    }

    async function run() {
      if (disposed || !active || changing) return;
      if (inFlight) return inFlight;
      const current = generation;
      const isActive = () => !disposed && active && generation === current;
      inFlight = (async () => {
        const db = await store();
        if (!isActive()) return;
        const { refresh, saveCapture, captures: items } = latest.current;
        const result = await runScreenshotImport({
          media,
          store: db,
          platform: mobilePlatform,
          isActive,
          getToken,
          analyzeImage,
          saveAnalyzedCapture,
          uploadImage: uploadImageToStorage,
          saveOptions: {
            userId: accountId,
            localCaptureCount: items.length,
            maxCaptures: MAX_FREE_CAPTURES,
            countServerCaptures: (id) => countUserCaptures(supabase, id),
            saveCapture: (analysis, path) => {
              if (!isActive()) throw new Error('가져오기를 중단했습니다.');
              return saveCapture(analysis, path, { quiet: true });
            },
            deleteUploadedImage: deleteImageFromStorage,
          },
          onProgress: (progress, limited, progressTotal) => {
            if (isActive()) setView((v) => ({ ...v, progress, progressTotal, limited, error: '' }));
          },
        });
        if (
          !disposed &&
          (result.analyzed > 0 ||
            result.state === 'ready' ||
            result.state === 'daily_limit' ||
            result.state === 'save_limit')
        )
          await refresh();
        if (isActive())
          setView((v) => ({
            ...v,
            result,
            limited: result.limited,
            progress: 0,
            progressTotal: 0,
            error: '',
          }));
      })()
        .catch(() => {
          if (isActive())
            setView((v) => ({
              ...v,
              progress: 0,
              progressTotal: 0,
              error: '사진을 가져오지 못했어요. 다시 시도해 주세요.',
            }));
        })
        .finally(() => {
          inFlight = undefined;
        });
      return inFlight;
    }

    commandRef.current = async (command) => {
      if (changing || disposed) return false;
      changing = true;
      generation++;
      setView((v) => ({ ...v, changing: true, progress: 0, progressTotal: 0, error: '' }));
      try {
        const db = await store();
        if (disposed) return false;
        await inFlight;
        if (disposed) return false;
        if (typeof command === 'object' && 'reviewed' in command) {
          await db.reviewed(command.reviewed);
        } else if (typeof command === 'object') {
          const { scope, start } = command;
          if (scope !== 'selected') {
            const permission = await media.requestPermissionsAsync(false, ['photo']);
            if (disposed) return false;
            if (!permission.granted) {
              setView((v) => ({
                ...v,
                error: '사진 접근을 허용해야 자동으로 가져올 수 있어요. 기존 설정은 그대로예요.',
              }));
              if (!permission.canAskAgain) await Linking.openSettings();
              return false;
            }
          }
          await db.configure(scope, start === 'history' ? 0 : Date.now());
          if (!disposed) pick([]);
        } else if (command === 'enable') {
          const permission = await media.requestPermissionsAsync(false, ['photo']);
          if (disposed) return false;
          await db.setFlag('enabled', true);
          if (!permission.granted && permission.canAskAgain === false) await Linking.openSettings();
        } else if (command === 'pause' || command === 'resume') {
          await db.setFlag('paused', command === 'pause');
        }
        await inFlight;
        if (command === 'retry' && !disposed) await db.retryFailed();
      } catch {
        if (!disposed) setView((v) => ({ ...v, error: '가져오기 설정을 확인하지 못했습니다.' }));
        return false;
      } finally {
        changing = false;
        if (!disposed) setView((v) => ({ ...v, changing: false }));
      }
      await run();
      return !disposed;
    };
    const subscription = AppState.addEventListener('change', (state) => {
      const wasActive = active;
      active = state === 'active';
      if (active === wasActive) return;
      if (!active) {
        generation++;
        return;
      }
      void (async () => {
        await inFlight;
        await run();
      })();
    });
    void run();
    return () => {
      disposed = true;
      commandRef.current = async () => false;
      subscription.remove();
    };
  }, [userId]);

  const act = async (command: Command) => {
    await commandRef.current(command);
  };
  return (
    <Context.Provider
      value={{
        ...view,
        owner: userId,
        act,
        enable: () => act('enable'),
        selected,
        pick,
        configure: (scope, start) => commandRef.current({ scope, start }),
        reviewed: async (id) => {
          if (selected.includes(id)) pick((list) => list.filter((uri) => uri !== id));
          else await act({ reviewed: id });
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useScreenshotImport() {
  const context = useContext(Context);
  if (!context) throw new Error('ScreenshotImportProvider is required.');
  return context;
}
