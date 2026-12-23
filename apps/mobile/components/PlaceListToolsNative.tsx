import React, { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { getRandomBytes } from 'expo-crypto';
import * as Location from 'expo-location';
import {
  collectConfirmedPlaces,
  formatDistance,
  NEARBY_DEFAULT_RADIUS_KM,
  PLACE_LIST_MAX,
  PLACE_LIST_MIN,
  summarizePlaceStatuses,
  type ConfirmedPlace,
  type PlaceInfo,
} from '@scrave/shared';
import { Text } from '@/components/ScraveText';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { supabase } from '@/services/supabase';
import { saveMobileGuide } from '@/services/guides';
import { findNearbySaved, sharePlaceList } from '@/services/place-list-tools';

const RADIUS_OPTIONS_KM = [1, NEARBY_DEFAULT_RADIUS_KM, 10] as const;

function serverUrl(): string {
  return (Constants.expoConfig?.extra?.serverUrl as string | undefined) || process.env.EXPO_PUBLIC_API_URL || 'https://scrave.vercel.app';
}

const locationDeps = {
  requestPermission: async () => (await Location.requestForegroundPermissionsAsync()).status === 'granted',
  currentPosition: async () => {
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: coords.latitude, lng: coords.longitude };
  },
};

interface Props {
  captures: { id: number; title: string; summary: string; places: PlaceInfo[] }[];
  onOpenPlace?: (place: PlaceInfo) => void;
}

/** 저장한 장소를 같은 목록으로 공유하고, 지금 위치에서 가까운 저장 장소를 찾습니다. */
export function PlaceListToolsNative({ captures, onOpenPlace }: Props) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const now = new Date();
  const saved = captures.filter((c) => c.id > 0);
  const confirmed = collectConfirmedPlaces(saved, now);
  const counts = summarizePlaceStatuses(saved.flatMap((c) => c.places), now);
  const unconfirmed = counts.candidate + counts.not_found;
  const [busy, setBusy] = useState<'share' | 'near' | null>(null);
  const [message, setMessage] = useState('');
  const [radiusKm, setRadiusKm] = useState<number>(NEARBY_DEFAULT_RADIUS_KM);
  const [near, setNear] = useState<(ConfirmedPlace & { distanceM: number })[] | null>(null);

  async function share() {
    setBusy('share');
    setMessage('');
    try {
      const url = await sharePlaceList(saved, {
        now: new Date(),
        randomBytes: (n) => getRandomBytes(n),
        save: (guide, visibility) =>
          saveMobileGuide(guide, visibility, {
            serverUrl: serverUrl(),
            getToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
          }),
      });
      await Share.share({ message: url, url });
      setMessage(`링크를 만들었어요: ${url}`);
    } catch {
      setMessage('목록을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      setBusy(null);
    }
  }

  async function locate(km = radiusKm) {
    setBusy('near');
    setMessage('');
    const result = await findNearbySaved(saved, km, locationDeps);
    setBusy(null);
    if (result.status === 'denied') setMessage('위치 권한이 없어요. 설정에서 「앱을 사용하는 동안」 위치를 허용해 주세요.');
    else if (result.status === 'failed') setMessage('지금 위치를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    else setNear(result.places);
  }

  return (
    <View style={[styles.wrap, { borderColor: colors.border }]}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`확인된 장소 ${Math.min(confirmed.length, PLACE_LIST_MAX)}곳 공유`}
          disabled={!!busy || confirmed.length < PLACE_LIST_MIN}
          onPress={share}
          style={[styles.button, { borderColor: colors.border, opacity: busy || confirmed.length < PLACE_LIST_MIN ? 0.5 : 1 }]}
        >
          <Text style={{ color: colors.text, fontWeight: '600' }}>{`확인된 장소 ${Math.min(confirmed.length, PLACE_LIST_MAX)}곳 공유`}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="근처 저장 장소 보기"
          disabled={!!busy}
          onPress={() => locate()}
          style={[styles.button, { borderColor: colors.border, opacity: busy ? 0.5 : 1 }]}
        >
          <Text style={{ color: colors.text, fontWeight: '600' }}>{busy === 'near' ? '위치 확인 중' : '근처 저장 장소'}</Text>
        </Pressable>
      </View>
      <Text style={[styles.small, { color: colors.textTertiary }]}>
        공유 목록은 링크를 받은 사람만 볼 수 있어요. 확인된 장소만 담기고 사진은 담기지 않아요. 위치는 이 기기에서만 써요.
      </Text>
      {message ? <Text accessibilityLiveRegion="polite" style={[styles.small, { color: colors.textSecondary }]} selectable>{message}</Text> : null}
      {near ? (
        <View style={styles.list}>
          <View style={styles.row}>
            {RADIUS_OPTIONS_KM.map((km) => (
              <Pressable key={km} accessibilityRole="button" accessibilityState={{ selected: radiusKm === km }}
                onPress={() => { setRadiusKm(km); locate(km); }}
                style={[styles.chip, { borderColor: radiusKm === km ? colors.text : colors.border }]}>
                <Text style={{ color: colors.text, fontSize: 12 }}>{`${km}km`}</Text>
              </Pressable>
            ))}
          </View>
          {near.length === 0 ? (
            <Text style={[styles.small, { color: colors.textSecondary }]}>{`${radiusKm}km 안에 확인된 저장 장소가 없어요.`}</Text>
          ) : (
            near.map(({ place, distanceM }) => (
              <Pressable key={`${place.name}-${place.address ?? ''}`} accessibilityRole="button" onPress={() => onOpenPlace?.(place)} style={styles.item}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.text, fontWeight: '600' }} numberOfLines={1}>{place.name}</Text>
                  {place.address ? <Text style={[styles.small, { color: colors.textTertiary }]} numberOfLines={1}>{place.address}</Text> : null}
                </View>
                <Text style={{ color: colors.textSecondary }}>{formatDistance(distanceM)}</Text>
              </Pressable>
            ))
          )}
          {unconfirmed > 0 ? (
            <Text style={[styles.small, { color: colors.textTertiary }]}>{`위치를 확인하지 못한 장소 ${unconfirmed}곳은 빠졌어요. 장소 상세에서 고치면 포함돼요.`}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 16, marginBottom: 12, padding: 12, borderWidth: 1, borderRadius: 16, gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderRadius: 12 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderRadius: 999 },
  small: { fontSize: 12, lineHeight: 18 },
  list: { gap: 6 },
  item: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
