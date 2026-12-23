import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './ScraveText';
import type { Duplicate } from '@scrave/shared';
import type { CaptureItem } from '@/services/database';

export type SavedMatch = Duplicate<CaptureItem>;

export function DuplicateNotice({
  match,
  open,
  busy,
}: {
  match: SavedMatch;
  open: (id: number) => void;
  busy: boolean;
}) {
  return (
    <View style={{ paddingVertical: 10, gap: 4 }}>
      <Text accessibilityRole="alert" style={{ color: '#973e24' }}>
        {match.kind === 'photo' ? '같은 사진이 있어요.' : '같은 링크가 있어요.'}
      </Text>
      <Text numberOfLines={2}>{match.item.title}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="기존 기록 열기"
        disabled={busy}
        onPress={() => open(match.item.id)}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <Text style={{ textDecorationLine: 'underline' }}>기존 기록 열기</Text>
      </Pressable>
    </View>
  );
}
