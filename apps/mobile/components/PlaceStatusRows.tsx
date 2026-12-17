import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  getPlaceStatus,
  PLACE_STATUS_HINTS,
  PLACE_STATUS_LABELS,
  summarizePlaceStatuses,
  type PlaceCorrection,
  type PlaceInfo,
  type PlaceStatus,
} from '@scrave/shared';
import { Text } from '@/components/ScraveText';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

interface Props {
  places: PlaceInfo[];
  now?: Date;
  /** 고친 장소를 저장하고 다시 찾습니다. 새 장소 목록을 돌려주고, 실패하면 null입니다. */
  onFix?: (index: number, input: PlaceCorrection) => Promise<PlaceInfo[] | null>;
}

/** 장소마다 확인됨·후보·못 찾음을 보여 주고, 이름과 주소를 한 번에 고칠 수 있게 합니다. */
export function PlaceStatusRows({ places, now = new Date(), onFix }: Props) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const [editing, setEditing] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  if (!places.length) return null;
  const counts = summarizePlaceStatuses(places, now);
  const tone: Record<PlaceStatus, string> = {
    confirmed: colors.placeAccent,
    candidate: colors.textSecondary,
    not_found: colors.error,
  };

  function open(index: number) {
    setEditing(index);
    setName(places[index].name);
    setAddress(places[index].address ?? '');
    setError('');
    setNotice('');
  }

  async function submit() {
    if (editing === null || !onFix || !name.trim()) return;
    setBusy(true);
    setError('');
    const next = await onFix(editing, { name: name.trim(), address: address.trim() });
    setBusy(false);
    if (!next) {
      setError('저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      return;
    }
    const fixed = next[editing];
    setNotice(fixed ? `${fixed.name}: ${PLACE_STATUS_HINTS[getPlaceStatus(fixed, new Date())]}` : '고친 내용을 저장했어요.');
    setEditing(null);
  }

  return (
    <View accessibilityLabel="장소 확인 상태" style={styles.wrap}>
      <Text style={[styles.small, { color: colors.textTertiary }]}>
        {`${PLACE_STATUS_LABELS.confirmed} ${counts.confirmed} · ${PLACE_STATUS_LABELS.candidate} ${counts.candidate} · ${PLACE_STATUS_LABELS.not_found} ${counts.not_found}`}
      </Text>
      {places.map((place, index) => {
        const status = getPlaceStatus(place, now);
        return (
          <View key={`${place.name}-${index}`} style={[styles.row, { borderColor: colors.border }]}>
            <View style={styles.line}>
              <View style={styles.copy}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{place.name}</Text>
                {place.address ? <Text style={[styles.small, { color: colors.textTertiary }]} numberOfLines={1}>{place.address}</Text> : null}
                <Text style={[styles.small, { color: colors.textSecondary }]}>{PLACE_STATUS_HINTS[status]}</Text>
              </View>
              <View style={styles.side}>
                <Text style={[styles.badge, { color: tone[status], borderColor: tone[status] }]}>{PLACE_STATUS_LABELS[status]}</Text>
                {onFix && editing !== index ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${place.name} 고치기`} onPress={() => open(index)} style={styles.button}>
                    <Text style={{ color: colors.primary, fontSize: 13 }}>고치기</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
            {onFix && editing === index ? (
              <View style={styles.form}>
                <Text style={[styles.small, { color: colors.textSecondary }]}>장소 이름</Text>
                <TextInput accessibilityLabel="장소 이름" value={name} onChangeText={setName}
                  style={[styles.input, { borderColor: colors.border, color: colors.text }]} />
                <Text style={[styles.small, { color: colors.textSecondary }]}>주소 (선택)</Text>
                <TextInput accessibilityLabel="주소 (선택)" value={address} onChangeText={setAddress}
                  placeholder="시·군·구나 나라·도시를 적으면 더 잘 찾아요" placeholderTextColor={colors.textTertiary}
                  style={[styles.input, { borderColor: colors.border, color: colors.text }]} />
                {error ? <Text accessibilityRole="alert" style={[styles.small, { color: colors.error }]}>{error}</Text> : null}
                <View style={styles.line}>
                  <Pressable accessibilityRole="button" accessibilityLabel="저장하고 다시 찾기" disabled={busy} onPress={submit}
                    style={[styles.button, styles.primary, { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 }]}>
                    <Text style={{ color: colors.background, fontWeight: '600' }}>{busy ? '찾는 중' : '저장하고 다시 찾기'}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="취소" onPress={() => setEditing(null)} style={styles.button}>
                    <Text style={{ color: colors.textSecondary }}>취소</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        );
      })}
      {notice ? <Text accessibilityLiveRegion="polite" style={[styles.small, { color: colors.textSecondary }]}>{notice}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginBottom: 12 },
  row: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  side: { alignItems: 'flex-end', gap: 4 },
  name: { fontSize: 15, fontWeight: '600' },
  small: { fontSize: 12, lineHeight: 18 },
  badge: { fontSize: 12, fontWeight: '600', borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  primary: { flex: 1, alignItems: 'center', borderRadius: 12 },
  form: { gap: 6 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12 },
});
