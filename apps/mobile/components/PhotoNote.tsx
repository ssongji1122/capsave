import React, { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { preparePhoto } from '@/services/photo-upload';
import { DuplicateNotice, type SavedMatch } from './DuplicateNotice';
import { findDuplicate, countUserCaptures, MAX_FREE_CAPTURES } from '@scrave/shared';
import { Text } from '@/components/ScraveText';
import { useCaptures } from '@/contexts/CapturesContext';
import { deleteImageFromStorage, supabase, uploadImageToStorage } from '@/services/supabase';
import { saveAnalyzedCapture, CaptureSaveLimitError } from '@/services/analyze-save-flow';
import { photoNoteResult } from '@/services/photo-note';

type Props = { uri: string; owner: string; onExisting: (id: number) => void; onSaved: () => Promise<void>; onCancel: () => void };
export function PhotoNote({ uri, owner, onExisting, onSaved, onCancel }: Props) {
  const { captures, saveCapture } = useCaptures();
  const [title, setTitle] = useState(''),
    [memo, setMemo] = useState('');
  const [error, report] = useState(''),
    [busy, wait] = useState(false);
  const [match, warn] = useState<SavedMatch>();
  const locked = useRef(false);
  async function ensureOwner() {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id !== owner) throw Error('SESSION_CHANGED');
  }
  async function save() {
    if (locked.current) return;
    locked.current = true;
    wait(true);
    report('');
    let stored = false;
    try {
      await ensureOwner();
      const prepared = await preparePhoto(uri);
      const draft = photoNoteResult(title, memo);
      const found = findDuplicate(captures, draft, prepared.digest);
      if (found && found.item.id !== match?.item.id) {
        warn(found);
        return;
      }
      const result = await saveAnalyzedCapture({
        userId: owner,
        imageUri: uri,
        result: draft,
        localCaptureCount: captures.length,
        maxCaptures: MAX_FREE_CAPTURES,
        existingStoragePath: null,
        uploadStatus: 'idle',
        countServerCaptures: (id) => countUserCaptures(supabase, id),
        uploadImage: async () => {
          await ensureOwner();
          return uploadImageToStorage(uri, owner, prepared);
        },
        saveCapture: async (data, path) => {
          await ensureOwner();
          return saveCapture(data, path);
        },
        deleteUploadedImage: deleteImageFromStorage,
      });
      if (!result.saved) throw Error('UPLOAD_FAILED');
      stored = true;
      await onSaved();
    } catch (e) {
      report(
        stored
          ? '이미 저장했어요. 목록을 다시 열어 주세요.'
          : e instanceof CaptureSaveLimitError
            ? '저장 한도에 도달했어요.'
            : e instanceof Error && e.message === 'SESSION_CHANGED'
              ? '계정을 다시 확인해 주세요.'
              : '저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요.',
      );
    } finally {
      locked.current = stored;
      wait(false);
    }
  }
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.row}>
        <Text style={styles.heading}>사진과 메모</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={styles.cancel}>
          <Text>뒤로</Text>
        </Pressable>
      </View>
      <Image source={{ uri }} style={styles.image} resizeMode="contain" />
      <Text>제목</Text>
      <TextInput
        style={styles.field}
        editable={!busy}
        accessibilityLabel="제목"
        value={title}
        onChangeText={value => { warn(undefined); setTitle(value); }}
        placeholder="비우면 메모의 첫 줄을 써요"
        placeholderTextColor="#635f55"
      />
      <Text>메모</Text>
      <TextInput
        style={[styles.field, styles.memo]}
        editable={!busy}
        multiline
        accessibilityLabel="메모"
        value={memo}
        onChangeText={value => { warn(undefined); setMemo(value); }}
        placeholder="예를 들어 창가에 둘 조명 #거실"
        placeholderTextColor="#635f55"
      />
      <Text style={styles.hint}>이 사진과 메모를 내 계정에 저장해요. 외부 분석에는 보내지 않아요.</Text>
      {match && <DuplicateNotice match={match} busy={busy} open={onExisting} />}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={match ? '따로 저장' : '계정에 저장'}
        onPress={save}
        disabled={busy || locked.current}
        style={styles.submit}
      >
        <Text style={styles.submitText}>{busy ? '저장 중…' : match ? '따로 저장' : '계정에 저장'}</Text>
      </Pressable>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  content: { padding: 22, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 20, color: '#211f1a' },
  cancel: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  image: { height: 230, width: '100%' },
  field: {
    minHeight: 48,
    borderColor: '#aaa595',
    borderWidth: 1,
    padding: 12,
    fontSize: 16,
    color: '#211f1a',
    fontFamily: 'SUIT-Regular',
  },
  memo: { minHeight: 92, textAlignVertical: 'top' },
  hint: { lineHeight: 20, fontSize: 13, color: '#635f55' },
  error: { color: '#973e24' },
  submit: { backgroundColor: '#292a23', alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  submitText: { color: '#f7f6f1' },
});
