import { findDuplicate } from '@scrave/shared';
import { DuplicateNotice, type SavedMatch } from '@/components/DuplicateNotice';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, TouchableOpacity } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import { countUserCaptures, MAX_FREE_CAPTURES } from '@scrave/shared';
import { Text } from '@/components/ScraveText';
import { useColorScheme } from '@/components/useColorScheme';
import { Colors } from '@/constants/Colors';
import { useCaptures } from '@/contexts/CapturesContext';
import { analyzeLink } from '@/services/link-analyzer';
import { CaptureSaveLimitError, saveAnalyzedCapture } from '@/services/analyze-save-flow';
import { deleteImageFromStorage, supabase, uploadImageToStorage } from '@/services/supabase';

export default function LinkScreen() {
  const colors = Colors[useColorScheme() ?? 'light'];
  const router = useRouter();
  const [match, warn] = useState<SavedMatch>();
  const { captures, saveCapture } = useCaptures();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function submit() {
    if (inFlight.current || !url.trim()) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    let imageUri: string | undefined;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('링크를 저장하려면 로그인해 주세요.');
      const found = findDuplicate(captures, { links: [url.trim()], summary: '' });
      if (found && found.item.id !== match?.item.id) {
        warn(found);
        return;
      }
      const post = await analyzeLink(url, async () => session.access_token);
      imageUri = post.imageUri;
      if (!mounted.current) return;
      const saved = await saveAnalyzedCapture({
        result: post.result, imageUri, userId: session.user.id, localCaptureCount: captures.length,
        maxCaptures: MAX_FREE_CAPTURES, existingStoragePath: null, uploadStatus: 'idle',
        countServerCaptures: id => countUserCaptures(supabase, id),
        uploadImage: () => uploadImageToStorage(post.imageUri, session.user.id),
        saveCapture: (analysis, path) => saveCapture(analysis, path, { quiet: true }),
        deleteUploadedImage: deleteImageFromStorage,
      });
      if (saved.captureId === undefined) throw new Error('카드를 저장하지 못했습니다.');
      if (mounted.current) router.replace(`/capture/${saved.captureId}`);
    } catch (cause) {
      if (mounted.current) setError(cause instanceof CaptureSaveLimitError
        ? `무료 플랜 저장 한도(${MAX_FREE_CAPTURES}개)에 도달했습니다.`
        : cause instanceof Error && /[가-힣]/.test(cause.message) ? cause.message : '카드를 저장하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      // The saved card uses its uploaded copy, as in the screenshot save flow.
      if (imageUri) await FileSystem.deleteAsync(imageUri, { idempotent: true }).catch(() => undefined);
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const disabled = busy || !url.trim();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ backgroundColor: colors.background }} contentContainerStyle={styles.form}>
      <Stack.Screen options={{ title: '링크로 저장', headerBackTitle: '뒤로' }} />
      <Text style={{ color: colors.text }}>인스타그램 또는 스레드 게시물 주소</Text>
      <TextInput accessibilityLabel="게시물 주소" placeholder="게시물 주소 붙여넣기" placeholderTextColor={colors.textTertiary}
        keyboardType="url" autoCapitalize="none" autoCorrect={false} editable={!busy} value={url}
        onChangeText={value => { warn(undefined); setUrl(value); setError(''); }} onSubmitEditing={match ? undefined : submit}
        style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceElevated, borderColor: colors.border }]} />
      {match && <DuplicateNotice match={match} busy={busy} open={id => router.replace(`/capture/${id}`)} />}
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled, busy }} disabled={disabled} onPress={submit}
        style={[styles.button, { backgroundColor: disabled ? colors.surfaceElevated : colors.primary }]}>
        {busy && <ActivityIndicator color={colors.primary} />}
        <Text style={{ color: disabled ? colors.textSecondary : colors.surface, fontWeight: '600' }}>
          {busy ? '분석하고 저장하는 중' : match ? '따로 저장' : '분석하기'}
        </Text>
      </TouchableOpacity>
      {!!error && <Text accessibilityRole="alert" style={{ color: colors.text }}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  form: { padding: 24, gap: 12 },
  input: { minHeight: 48, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, fontFamily: 'SUIT-Regular', fontSize: 16 },
  button: { minHeight: 48, padding: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
