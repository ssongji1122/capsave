import React, { useRef, useState } from 'react';
import {
  Alert,
  FlatList,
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
import { cardRows, commonTags } from '@scrave/shared';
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
type ImageState = 'ready' | 'failed';

function Photo({ item, report }: { item: CaptureItem; report?: (status: ImageState) => void }) {
  const uri = useSignedImage(item.imageUri);
  const [failed, setFailed] = useState<string>();
  const missing = uri === null || (!!uri && failed === uri);
  React.useEffect(() => {
    if (missing) report?.('failed');
  }, [missing, report]);
  if (missing) return <Text style={styles.note}>원본을 열 수 없습니다</Text>;
  if (!uri) return <Text style={styles.note}>불러오는 중</Text>;
  return (
    <Image
      source={{ uri }}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      accessibilityLabel={item.title}
      onDisplay={() => report?.('ready')}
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
  const [states, setStates] = useState<Record<number, ImageState>>({});
  const [busy, setBusy] = useState(false);
  const [showTags, setShowTags] = useState(true);
  const { width } = useWindowDimensions();
  const size = Math.min(width - margin * 2, maxWidth);
  const tags = commonTags(items);
  const rows = cardRows(items);
  const ready = items.every((item) => states[item.id] === 'ready');
  const failed = items.some((item) => states[item.id] === 'failed');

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
    <ScrollView contentContainerStyle={styles.preview}>
      <View ref={card} collapsable={false} style={[styles.card, { width: size }]}>
        <View style={styles.line}>
          <Text style={styles.brand}>scrave</Text>
          <Text style={styles.note}>{items.length}장</Text>
        </View>
        <Text style={styles.title}>my craves</Text>
        <View style={{ gap: 6, height: size * (rows.length === 3 ? 1.24 : 1) }}>
          {rows.map((row) => (
            <View key={row[0].id} style={styles.row}>
              {row.map((item) => (
                <View key={item.id} style={styles.photo}>
                  <Photo
                    item={item}
                    report={(status) =>
                      setStates((prev) =>
                        prev[item.id] === status ? prev : { ...prev, [item.id]: status },
                      )
                    }
                  />
                </View>
              ))}
            </View>
          ))}
        </View>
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
          !ready && <Text style={styles.note}>사진을 불러오고 있습니다.</Text>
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
          <Text style={styles.note}>두 장 이상에 겹치는 태그가 없어 사진만 담았습니다.</Text>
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
              {MIN_GUIDE_CAPTURES}~{MAX_GUIDE_CAPTURES}장을 고르면 선택한 순서대로 배치하고 공통 태그를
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
  card: { padding: 16, backgroundColor: colors.background },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    minHeight: 44,
  },
  brand: { fontSize: 15, color: colors.primary, fontWeight: '600' },
  title: { fontSize: 28, fontWeight: '600', color: colors.text, marginBottom: 14 },
  row: { flex: 1, flexDirection: 'row', gap: 6 },
  photo: { flex: 1, backgroundColor: mat, alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  tag: { fontSize: 14, color: colors.primary, fontWeight: '500', flexShrink: 1 },
});
