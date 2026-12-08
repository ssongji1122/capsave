import React, { useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { requestPermissionsAsync, saveToLibraryAsync } from 'expo-media-library';
import { arrangePhotos, averageColor, commonTags, describeTaste } from '@scrave/shared';
import { Text } from './ScraveText';
import { Colors } from '../constants/Colors';
import { useSignedImage } from '../hooks/useSignedImage';
import type { CaptureItem } from '../services/database';
import { MAX_GUIDE_CAPTURES, MIN_GUIDE_CAPTURES, toggleGuideCaptureSelection } from '../services/guides';

const colors = Colors.light;
const mat = '#FAF7F2';
const rule = '#E8E2D8';
const margin = 16;
const maxWidth = 520;
const ANDROID_13 = 33;
const SAMPLE_EDGE = 64;
const ANALYSIS_TIMEOUT_MS = 6000;
const TITLE_LIMIT = 36;
const SENTENCE_LIMIT = 120;

type PhotoState = { status?: 'ready' | 'failed'; ratio?: number; color?: string | null };
type UpdatePhoto = (id: number, patch: PhotoState) => void;

async function readPhotoColor(uri: string) {
  const image = await Image.loadAsync({ uri }, { maxWidth: SAMPLE_EDGE, maxHeight: SAMPLE_EDGE });
  try {
    return averageColor(await Image.generateBlurhashAsync(image, [2, 2]));
  } finally {
    image.release();
  }
}

function Photo({ item, report }: { item: CaptureItem; report?: UpdatePhoto }) {
  const uri = useSignedImage(item.imageUri);
  const [failed, setFailed] = useState<string>();
  const missing = uri === null || (!!uri && failed === uri);
  React.useEffect(() => {
    if (!report) return;
    if (missing) {
      report(item.id, { status: 'failed' });
      return;
    }
    if (!uri) return;
    let active = true;
    const finish = (color: string | null) => {
      if (!active) return;
      active = false;
      clearTimeout(timer);
      report(item.id, { color });
    };
    const timer = setTimeout(() => finish(null), ANALYSIS_TIMEOUT_MS);
    readPhotoColor(uri).then(finish, () => finish(null));
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [missing, report, uri, item.id]);
  if (missing) return <Text style={styles.note}>원본을 열 수 없습니다</Text>;
  if (!uri) return <Text style={styles.note}>불러오는 중</Text>;
  return (
    <Image
      source={{ uri }}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      accessibilityLabel={item.title}
      onLoad={({ source }) => {
        if (source.width > 0 && source.height > 0)
          report?.(item.id, { ratio: source.width / source.height });
      }}
      onDisplay={() => report?.(item.id, { status: 'ready' })}
      onError={() => setFailed(uri)}
    />
  );
}

function Action({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={[styles.action, secondary && styles.secondary, disabled && styles.disabled]}
    >
      <Text
        style={{
          color: secondary ? colors.primary : colors.background,
          fontSize: 15,
          fontWeight: '600',
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function Preview({ items, back }: { items: CaptureItem[]; back: () => void }) {
  const card = useRef<View>(null);
  const [states, setStates] = useState<Record<number, PhotoState>>({});
  const [busy, setBusy] = useState(false);
  const [showTags, setShowTags] = useState(true);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState<string>();
  const [sentence, setSentence] = useState<string>();
  const { width } = useWindowDimensions();
  const size = Math.min(width - margin * 2, maxWidth);
  const tags = commonTags(items);
  const report = React.useCallback<UpdatePhoto>((id, patch) => {
    setStates((prev) => {
      const old = prev[id];
      if (old && Object.entries(patch).every(([k, v]) => old[k as keyof PhotoState] === v)) return prev;
      return { ...prev, [id]: { ...old, ...patch } };
    });
  }, []);
  const ready = items.every(
    ({ id }) => states[id]?.status === 'ready' && states[id]?.color !== undefined,
  );
  const failed = items.some(({ id }) => states[id]?.status === 'failed');
  const layout = React.useMemo(
    () =>
      arrangePhotos(
        items.map(({ id }) => states[id]?.ratio ?? 1),
        size - 2 * margin,
      ),
    [items, states, size],
  );
  const palette = items.map(({ id }) => states[id]?.color ?? null);
  const auto = describeTaste(
    showTags ? tags : [],
    palette,
    items.map((item) => item.tags),
  );
  const headline = title ?? auto.title;
  const caption = sentence ?? auto.sentence;

  async function exportCard(mode: 'share' | 'save') {
    if (!ready || busy) return;
    setBusy(true);
    let path: string | undefined;
    try {
      if (mode === 'save' && Platform.OS === 'android' && Platform.Version < ANDROID_13) {
        const permission = await requestPermissionsAsync(true);
        if (!permission.granted) {
          Alert.alert('사진을 저장하려면 설정에서 사진 추가를 허용해 주세요.');
          return;
        }
      }
      if (mode === 'share' && !(await isAvailableAsync())) {
        Alert.alert('공유를 사용할 수 없습니다', '사진에 저장한 뒤 보내 주세요.');
        return;
      }
      path = await captureRef(card, { format: 'png', result: 'tmpfile' });
      // iOS returns an absolute path. Expo expects a file URL, releaseCapture needs the original.
      const uri = path.startsWith('/') ? 'file://' + path : path;
      if (mode === 'share') {
        await shareAsync(uri, {
          mimeType: 'image/png',
          UTI: 'public.png',
          dialogTitle: '취향 카드 공유',
        });
      } else {
        await saveToLibraryAsync(uri);
        Alert.alert('사진에 저장했습니다');
      }
    } catch {
      Alert.alert(
        mode === 'save' ? '사진에 저장하지 못했습니다' : '공유하지 못했습니다',
        mode === 'save' ? '사진 추가 권한과 저장 공간을 확인해 주세요.' : '잠시 후 다시 시도해 주세요.',
      );
    } finally {
      if (path && mode === 'save') releaseCapture(path);
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.preview}>
        <View ref={card} collapsable={false} style={[styles.card, { width: size }]}>
          <View style={styles.line}>
            <Text style={styles.brand}>scrave</Text>
            <Text style={styles.note}>{items.length}장</Text>
          </View>
          {!!headline.trim() && <Text style={styles.title}>{headline.trim()}</Text>}
          <View style={{ height: layout.height }}>
            {items.map((item, index) => (
              <View key={item.id} style={[styles.photo, layout.tiles[index]]}>
                <Photo item={item} report={report} />
              </View>
            ))}
          </View>
          {ready && palette.every(Boolean) && (
            <View accessibilityLabel="사진 순서대로 뽑은 평균색" style={styles.palette}>
              {palette.map((color, i) => (
                <View key={items[i].id} style={{ flex: 1, backgroundColor: color! }} />
              ))}
            </View>
          )}
          {ready && !!caption.trim() && <Text style={styles.sentence}>{caption.trim()}</Text>}
          {showTags && tags.length > 0 && (
            <View style={styles.tags}>
              {tags.map((tag) => (
                <Text key={tag.label} style={styles.tag}>
                  #{tag.label} · {tag.count}장
                </Text>
              ))}
            </View>
          )}
        </View>
        <View style={{ width: size, gap: 10 }}>
          {failed ? (
            <Text accessibilityRole="alert" style={styles.note}>
              원본을 열 수 없는 캡처가 있습니다. 다시 골라 주세요.
            </Text>
          ) : (
            !ready && <Text style={styles.note}>사진의 비율과 색을 살펴보고 있습니다.</Text>
          )}
          {ready && (
            <View style={{ gap: 8 }}>
              <Action
                label={editing ? '편집 완료' : '문구 편집'}
                secondary
                disabled={busy}
                onPress={() => setEditing(!editing)}
              />
              {editing && (
                <>
                  <Text style={styles.note}>비워 둔 문구는 카드에 표시되지 않습니다.</Text>
                  <TextInput
                    accessibilityLabel="카드 제목"
                    placeholder="제목"
                    value={headline}
                    maxLength={TITLE_LIMIT}
                    style={styles.field}
                    onChangeText={setTitle}
                  />
                  <TextInput
                    accessibilityLabel="카드 설명"
                    placeholder="한 줄 설명"
                    value={caption}
                    maxLength={SENTENCE_LIMIT}
                    style={styles.field}
                    multiline
                    onChangeText={setSentence}
                  />
                  <Action
                    label="자동 문구로 되돌리기"
                    secondary
                    onPress={() => {
                      setTitle(undefined);
                      setSentence(undefined);
                    }}
                  />
                </>
              )}
              {palette.some((c) => !c) && (
                <Text style={styles.note}>일부 사진의 색을 읽지 못해 색상표를 생략했습니다.</Text>
              )}
            </View>
          )}
          {tags.length ? (
            <TouchableOpacity
              accessibilityRole="switch"
              accessibilityState={{ checked: showTags }}
              disabled={busy}
              onPress={() => setShowTags(!showTags)}
              style={styles.line}
            >
              <Text style={styles.note}>두 장 이상에 겹치는 태그</Text>
              <Text style={styles.brand}>{showTags ? '숨기기' : '표시하기'}</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.note}>두 장 이상에 겹치는 태그가 없습니다.</Text>
          )}
          <Text style={styles.note}>
            캡처 속 글자도 그대로 보입니다. 공유 전에 개인정보를 확인해 주세요.
          </Text>
          <Action label="이미지 공유" disabled={!ready || busy} onPress={() => exportCard('share')} />
          <Action
            label="사진에 저장"
            secondary
            disabled={!ready || busy}
            onPress={() => exportCard('save')}
          />
          <Action label="다시 고르기" secondary disabled={busy} onPress={back} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function TasteCard({ captures, loading }: { captures: CaptureItem[]; loading?: boolean }) {
  const [ids, setIds] = useState<number[]>([]);
  const [preview, setPreview] = useState(false);
  const { bottom } = useSafeAreaInsets();
  const byId = new Map(captures.map((item) => [item.id, item]));
  const selected = ids.flatMap((id) => byId.get(id) ?? []);
  const canPreview = selected.length >= MIN_GUIDE_CAPTURES && selected.length === ids.length;

  function toggle(id: number) {
    const next = toggleGuideCaptureSelection(
      selected.map((item) => item.id),
      id,
    );
    if (next.limitReached) Alert.alert('최대 ' + MAX_GUIDE_CAPTURES + '장까지 고를 수 있습니다');
    else setIds(next.selectedIds);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingBottom: Math.max(bottom, 12) }}>
      {preview && canPreview ? (
        <Preview
          key={JSON.stringify(selected.map((c) => [c.id, c.imageUri]))}
          items={selected}
          back={() => setPreview(false)}
        />
      ) : (
        <>
          <View style={styles.intro}>
            <Text style={styles.heading}>어떤 캡처를 담을까요?</Text>
            <Text style={styles.note}>
              {MIN_GUIDE_CAPTURES}~{MAX_GUIDE_CAPTURES}장을 고르면 사진을 순서대로 놓고 색과 공통 태그를
              찾아드립니다.
            </Text>
          </View>
          <FlatList
            data={captures}
            numColumns={2}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ paddingHorizontal: 10 }}
            ListEmptyComponent={
              <Text style={styles.note}>
                {loading ? '보관함을 불러오고 있습니다.' : '보관함에 캡처를 먼저 추가해 주세요.'}
              </Text>
            }
            renderItem={({ item }) => {
              const index = ids.indexOf(item.id);
              return (
                <TouchableOpacity
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: index >= 0 }}
                  accessibilityLabel={item.title}
                  style={styles.tile}
                  onPress={() => toggle(item.id)}
                >
                  <View style={[styles.thumb, index >= 0 && styles.picked]}>
                    <Photo item={item} />
                    {index >= 0 && (
                      <View style={styles.badge}>
                        <Text style={{ color: colors.background }}>{index + 1}</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.caption} numberOfLines={2}>
                    {item.title}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
          <View style={styles.footer}>
            <Text style={styles.note}>{selected.length}장 선택</Text>
            <Action label="미리보기" disabled={!canPreview} onPress={() => setPreview(true)} />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { padding: margin, gap: 6 },
  heading: { fontSize: 22, fontWeight: '600', color: colors.text },
  note: { fontSize: 14, lineHeight: 21, color: colors.textSecondary },
  tile: { width: '50%', padding: 6, gap: 6 },
  thumb: {
    height: 190,
    borderWidth: 2,
    borderColor: rule,
    backgroundColor: mat,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
  },
  picked: { borderColor: colors.primary },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: colors.primary,
    minWidth: 28,
    minHeight: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: { fontSize: 14, color: colors.text, fontWeight: '500' },
  footer: { paddingHorizontal: margin, paddingTop: 10, gap: 6, borderTopWidth: 1, borderColor: rule },
  action: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: colors.primary,
    padding: 10,
  },
  disabled: { opacity: 0.45 },
  secondary: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  preview: { alignItems: 'center', gap: 16, paddingVertical: 12, backgroundColor: mat },
  card: { padding: margin, backgroundColor: colors.background },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    minHeight: 44,
  },
  brand: { fontSize: 15, color: colors.primary, fontWeight: '600' },
  title: { fontSize: 28, fontWeight: '600', color: colors.text, marginBottom: 14 },
  palette: { flexDirection: 'row', height: 10, marginTop: 10, gap: 2 },
  sentence: { fontSize: 15, lineHeight: 23, color: colors.text, marginTop: 14 },
  field: {
    fontFamily: 'SUIT-Regular',
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.background,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: rule,
    minHeight: 48,
  },
  photo: { position: 'absolute', backgroundColor: mat, alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  tag: { fontSize: 14, color: colors.primary, fontWeight: '500', flexShrink: 1 },
});
