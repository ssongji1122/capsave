import React, { useEffect, useState } from 'react';
import { FlatList, Image, Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { getAssetInfoAsync } from 'expo-media-library';
import { useScreenshotImport } from '@/contexts/ScreenshotImportContext';
import type { PhotoScope } from '@/services/screenshot-import';
import { Text } from '@/components/ScraveText';
import { PhotoNote } from './PhotoNote';
import { AI_DATA_USE_NOTICE, FREE_PLAN_FULL_LINE, PHOTO_ACCESS_LINE, PHOTO_PRIVACY_LINE } from '@scrave/shared';

const choices = { screenshots: '스크린샷만', photos: '전체 사진', selected: '선택한 사진만' };
const PICK_LIMIT = 10;
const scopeHints = {
  screenshots: '휴대폰에서 캡처한 화면을 모아요.',
  photos: '직접 찍거나 내려받은 사진도 모아요.',
  selected: '앨범에서 직접 골라요. 자동으로 가져오지 않아요.',
};

// The print is a drawing. It never needs access to the photo library.
function PhotoPrint() {
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.print}>
      <View style={styles.backPrint} />
      <View style={styles.frontPrint}>
        <View style={styles.sky}>
          <View style={styles.sun} />
          <View style={styles.hill} />
          <View style={styles.shore} />
        </View>
      </View>
    </View>
  );
}

function Action({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.action}
    >
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

function Preview({
  id,
  manual,
  done,
  analyze,
  keep,
}: {
  id: string;
  manual: boolean;
  done: () => void;
  analyze: (uri: string) => void;
  keep: (uri: string) => void;
}) {
  const [uri, setUri] = useState<string | null | undefined>(manual ? id : undefined);
  useEffect(() => {
    if (manual) return;
    let live = true;
    getAssetInfoAsync(id, { shouldDownloadFromNetwork: false })
      .then((info) => {
        if (live) setUri(info.localUri || (info.uri.startsWith('ph:') ? null : info.uri));
      })
      .catch(() => {
        if (live) setUri(null);
      });
    return () => {
      live = false;
    };
  }, [id, manual]);
  const [error, setError] = useState(false);
  async function open(next: (uri: string) => void) {
    try {
      if (uri) return next(uri);
      const info = await getAssetInfoAsync(id);
      if (!info.localUri) throw Error();
      next(info.localUri);
    } catch {
      setError(true);
    }
  }
  return (
    <View style={styles.line}>
      {uri ? (
        <Image source={{ uri }} resizeMode="contain" style={styles.photo} />
      ) : (
        <Text style={styles.hint}>{uri === null ? '미리보기 없음' : '읽는 중'}</Text>
      )}
      <Action
        label={uri === null ? '불러와 분석' : '분석하기'}
        onPress={() => open(analyze)}
        disabled={uri === undefined}
      />
      <Action label="분석 없이 저장" disabled={uri === undefined} onPress={() => open(keep)} />
      <Action label="목록에서 빼기" onPress={done} />
      {error && <Text style={styles.hint}>원본을 열지 못했어요. 사진 접근 범위를 확인해 주세요.</Text>}
    </View>
  );
}

export function PhotoImport() {
  const { owner, result, act, configure, reviewed, selected, pick, limited, progress, error, changing } =
    useScreenshotImport();
  const [choice, choose] = useState<PhotoScope>();
  const [settings, show] = useState(false);
  const [review, open] = useState(false);
  const [note, setNote] = useState<{ id: string; uri: string }>();
  const [pickerError, report] = useState('');
  const router = useRouter();
  if (!result && !error && !progress) return null;
  const manual = result?.scope === 'selected';
  const ids = manual ? selected : (result?.reviewIds ?? []);
  const paused = result?.state === 'paused';
  const disabled = result?.state === 'disabled';
  const label = result?.scope ? choices[result.scope] : '스크린샷만';
  const needsAccess = result?.state === 'needs_permission';
  async function select() {
    report('');
    try {
      const picked = await launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: PICK_LIMIT,
        quality: 1,
      });
      if (picked.canceled) return;
      if (!manual && !(await configure('selected', 'new'))) return;
      choose(undefined);
      show(false);
      pick([...new Set([...selected, ...picked.assets.map((a) => a.uri)])]);
      open(true);
    } catch {
      report('사진을 열지 못했어요. 다시 선택해 주세요.');
    }
  }
  async function change(scope: PhotoScope, start: 'new' | 'history') {
    if (!(await configure(scope, start))) return;
    choose(undefined);
    show(false);
  }
  return (
    <View style={styles.panel}>
      {(!disabled || manual) && (
        <View style={styles.line}>
          <Text style={styles.heading}>{label + (paused ? ' · 일시정지' : '')}</Text>
          <Action label={settings ? '닫기' : '범위 변경'} onPress={() => {
            choose(undefined);
            show(!settings);
          }} />
        </View>
      )}
      {(settings || (!manual && disabled)) && (
        <View style={styles.intro}>
          <View style={styles.masthead}>
            <View style={styles.copy}>
              <Text accessibilityRole="header" style={styles.title}>사진 가져오기</Text>
              <Text style={styles.hint}>어떤 사진을 모아 볼까요?</Text>
            </View>
            <PhotoPrint />
          </View>
          {(Object.keys(choices) as PhotoScope[]).map((scope) => {
            const active = scope === choice;
            return (
              <Pressable
                key={scope}
                accessibilityRole="button"
                accessibilityLabel={choices[scope]}
                accessibilityHint={scopeHints[scope]}
                accessibilityState={{ selected: active, disabled: !!changing }}
                disabled={changing}
                onPress={() => scope === 'selected' ? select() : choose(scope)}
                style={({ pressed }) => [styles.option, pressed && styles.pressed]}
              >
                <View style={styles.copy}>
                  <Text style={[styles.name, active && styles.accent]}>{choices[scope]}</Text>
                  <Text style={styles.hint}>{scopeHints[scope]}</Text>
                </View>
                {scope === 'selected' ? (
                  <Text style={styles.arrow}>↗</Text>
                ) : (
                  <View style={[styles.radio, active && styles.checked]}>
                    {active && <View style={styles.dot} />}
                  </View>
                )}
              </Pressable>
            );
          })}
          {choice ? (
            <View style={styles.period}>
              <Text style={styles.name}>{choices[choice]} · 언제부터 가져올까요?</Text>
              <Text style={styles.hint}>
                앱을 열 때 허용한 사진을 이 기기에 모아요. 범위를 바꾸면 대기 목록만 다시 만들어요.
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="앞으로 찍는 사진부터"
                disabled={changing} onPress={() => change(choice, 'new')} style={styles.primary}>
                <Text style={styles.primaryText}>앞으로 찍는 사진부터</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="기존 사진도 포함"
                disabled={changing} onPress={() => change(choice, 'history')} style={styles.secondary}>
                <Text style={styles.name}>기존 사진도 포함</Text>
              </Pressable>
            </View>
          ) : (
            <View>
              <Text style={styles.privacy}>저장이나 분석을 누르기 전까지 사진은 이 기기에만 있어요.</Text>
              <Text style={styles.privacy}>{PHOTO_PRIVACY_LINE}</Text>
              <Text style={styles.privacy}>{PHOTO_ACCESS_LINE}</Text>
            </View>
          )}
        </View>
      )}
      {manual && !settings && <Text style={styles.hint}>{PHOTO_PRIVACY_LINE}</Text>}
      {manual && !settings && <Action label="사진 고르기" onPress={select} />}
      {manual && !settings && (
        <Text style={styles.hint}>
          선택 목록은 앱을 닫기 전까지만 유지돼요. 사진에 메모만 붙여 저장할 수도 있어요.
        </Text>
      )}
      {limited && <Text style={styles.hint}>휴대폰에서 접근을 허용한 사진만 보여요.</Text>}
      {needsAccess && <Action label="사진 접근 설정" onPress={() => Linking.openSettings()} />}
      {!disabled && result && (
        <View style={styles.line}>
          <Action
            label={paused ? '다시 시작' : '일시정지'}
            disabled={changing}
            onPress={() => act(paused ? 'resume' : 'pause')}
          />
          {!paused && (
            <Action
              label={result.more ? '다음 사진 가져오기' : '새로고침'}
              disabled={changing}
              onPress={() => act('refresh')}
            />
          )}
        </View>
      )}
      {!result?.scope && !disabled && (
        <Text style={styles.hint}>
          기존 자동 분석을 사용 중이에요. 새 스크린샷은 Google Gemini로 전송돼요. {AI_DATA_USE_NOTICE} 범위를 바꾸면 직접 고른
          사진만 분석해요.
        </Text>
      )}
      {progress > 0 && <Text style={styles.hint}>분석 중 · {progress}장 남음</Text>}
      {result?.state === 'save_limit' && <Text style={styles.hint}>{FREE_PLAN_FULL_LINE}</Text>}
      {result?.state === 'daily_limit' && <Text style={styles.hint}>오늘의 분석 한도에 도달했어요.</Text>}
      {!!result?.failed && (
        <Action label={'분석 실패 ' + result.failed + '장 다시 시도'} onPress={() => act('retry')} />
      )}
      {!!ids.length && (
        <Action label={'가져온 사진 ' + ids.length + '장 보기'} onPress={() => open(true)} />
      )}
      {!!(error || pickerError) && (
        <Text accessibilityRole="alert" style={styles.hint}>
          {error || pickerError}
        </Text>
      )}
      <Modal
        visible={review}
        animationType="slide"
        onRequestClose={() => (note ? setNote(undefined) : open(false))}
      >
        <SafeAreaView style={styles.sheet}>
          {note && owner && ids.includes(note.id) ? (
            <PhotoNote
              key={note.id}
              uri={note.uri}
              owner={owner}
              onExisting={id => {
                setNote(undefined);
                open(false);
                router.push(`/capture/${id}`);
              }}
              onCancel={() => setNote(undefined)}
              onSaved={async () => {
                await reviewed(note.id);
                setNote(undefined);
                if (ids.length === 1) open(false);
              }}
            />
          ) : (
            <>
              <View style={styles.panel}>
                <View style={styles.line}>
                  <Text style={styles.heading}>가져온 사진 {ids.length}장</Text>
                  <Action label="닫기" onPress={() => open(false)} />
                </View>
                <Text style={styles.hint}>
                  분석을 누르면 Google Gemini로 보내요. {AI_DATA_USE_NOTICE} 분석 없이 저장하면 사진과 메모만 내 계정에 올려요.
                </Text>
              </View>
              <FlatList
                data={review ? ids : []}
                keyExtractor={(id) => id}
                contentContainerStyle={styles.list}
                renderItem={({ item }) => (
                  <Preview
                    id={item}
                    manual={manual}
                    done={() => reviewed(item)}
                    keep={(uri) => setNote({ id: item, uri })}
                    analyze={(uri) => {
                      open(false);
                      router.push({
                        pathname: '/capture/analyze',
                        params: { imageUri: uri, importId: item },
                      });
                    }}
                  />
                )}
              />
            </>
          )}
        </SafeAreaView>
      </Modal>
    </View>
  );
}
const styles = StyleSheet.create({
  intro: { paddingBottom: 4, backgroundColor: '#f7f6f1', paddingHorizontal: 18 },
  masthead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 21 },
  title: { fontSize: 23, letterSpacing: -0.8, color: '#211f1a' },
  copy: { flex: 1, gap: 4 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, minHeight: 56,
    borderTopWidth: 1, borderColor: '#cfcbbf' },
  pressed: { backgroundColor: '#f2e9db' },
  name: { fontSize: 15, fontWeight: '500', letterSpacing: -0.35, color: '#211f1a' },
  accent: { color: '#973e24' },
  arrow: { fontSize: 21, color: '#973e24' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: '#635f55',
    alignItems: 'center', justifyContent: 'center' },
  checked: { borderColor: '#973e24' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#973e24' },
  privacy: { paddingVertical: 14, fontSize: 12, lineHeight: 19, color: '#635f55',
    borderTopWidth: 1, borderColor: '#cfcbbf' },
  period: { borderTopWidth: 1, borderColor: '#cfcbbf', paddingTop: 17, gap: 7 },
  primary: { minHeight: 48, marginTop: 7, alignItems: 'center', justifyContent: 'center',
    padding: 10, backgroundColor: '#292a23', borderRadius: 3 },
  primaryText: { fontSize: 15, color: '#f7f6f1' },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: 8 },
  print: { width: 78, height: 76 },
  backPrint: { position: 'absolute', left: 5, top: 4, width: 51, height: 64, borderWidth: 4,
    borderColor: '#FFFFFF', backgroundColor: '#ac4326', transform: [{ rotate: '-13deg' }] },
  frontPrint: { position: 'absolute', top: 7, right: 5, backgroundColor: '#FFFFFF',
    padding: 4, paddingBottom: 11, transform: [{ rotate: '9deg' }] },
  sky: { overflow: 'hidden', width: 46, height: 49, backgroundColor: '#f2e9db' },
  sun: { width: 15, height: 15, borderRadius: 8, left: 21, top: 7, backgroundColor: '#ac4326' },
  hill: { position: 'absolute', width: 72, height: 50, top: 23, left: 7, borderRadius: 36, backgroundColor: '#aaa595' },
  shore: { position: 'absolute', width: 99, height: 64, top: 31, left: -52, borderRadius: 50, backgroundColor: '#4a443a' },
  panel: {
    marginHorizontal: 20,
    paddingVertical: 10,
    borderColor: '#cfcbbf',
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  heading: { fontSize: 15, color: '#211f1a' },
  hint: { fontSize: 13, color: '#635f55', lineHeight: 20 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 4,
  },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 3 },
  text: { color: '#973e24', fontSize: 14 },
  sheet: { flex: 1, backgroundColor: '#f7f6f1' },
  list: { padding: 20 },
  photo: { width: 84, height: 104 },
});
