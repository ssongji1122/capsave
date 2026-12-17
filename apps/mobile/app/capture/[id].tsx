import {
  buildCaptureReviewTopic,
  buildCaptureShareText,
  isLocalAssetRef,
  extractCaptureActions,
  pickPrimaryAction,
  getSourceAccount,
  cleanBodyText,
  type CaptureActionItem,
} from '@scrave/shared';
import React, { useState, useCallback, useMemo } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Alert, ActionSheetIOS, Platform, Clipboard, StatusBar, Modal, Share } from 'react-native';
import { Text } from '@/components/ScraveText';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { CaptureWorkflow } from '@/components/CaptureWorkflow';
import { useCaptureMeta } from '@/contexts/CaptureMetaContext';
import { EMPTY_CAPTURE_META } from '../../../../packages/shared/src/utils/capture-intent';
import { useCaptures } from '@/contexts/CapturesContext';
import { getMapLinks, openMap, openUrl, sortByPreferredProvider } from '@/services/map-linker';
import { PlaceQuickSearch } from '@/components/PlaceQuickSearch';
import { PlaceStatusRows } from '@/components/PlaceStatusRows';
import { ArchiveSources } from '@/components/ArchiveSources';
import { PlaceReviews } from '@/components/PlaceReviews';
import { runCaptureDetailDeleteFlow } from '@/services/capture-delete-flow';
import { useSignedImage, MISSING_LOCAL_PHOTO } from '@/hooks/useSignedImage';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';

const ACTION_ICONS = {
  link: 'link-outline',
  phone: 'call-outline',
  date: 'calendar-outline',
  search_naver: 'search-outline',
  search_google: 'search-outline',
  reservation_code: 'ticket-outline',
  address: 'location-outline',
} as const;

// 본문이 이 줄 수나 글자 수를 넘으면 처음에는 앞부분만 보여 주고 「전체 보기」를 둡니다.
const BODY_PREVIEW_LINES = 8;
const BODY_PREVIEW_CHARS = 400;

const PRIMARY_LABELS: Partial<Record<CaptureActionItem['kind'], string>> = {
  link: '원문 열기',
  phone: '전화 걸기',
  date: '일정 추가',
  address: '지도에서 보기',
  search_naver: '네이버에서 검색',
};

export default function CaptureDetailScreen() {
  const colorScheme = useColorScheme() ?? 'dark';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { captures, deleteCapture, fixPlace } = useCaptures();
  const { metaMap, ready: metaReady, error: metaError, updateMeta } = useCaptureMeta();
  const item = captures.find((c) => c.id === Number(id));

  const [showOriginal, setShowOriginal] = useState(false);
  const [showFullText, setShowFullText] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedActionId, setCopiedActionId] = useState<string | null>(null);

  const isPlace = item?.category === 'place';
  const resolvedImageUri = useSignedImage(item?.imageUri);
  const missingPhoto = resolvedImageUri === null && isLocalAssetRef(item?.imageUri);
  const accentColor = isPlace ? colors.placeAccent : colors.textAccent;
  const surfaceColor = isPlace ? colors.placeSurface : colors.textSurface;
  const borderColor = isPlace ? colors.placeBorder : colors.textBorder;
  const { preferredNavApp } = useUserPreferences();

  const handleMapPicker = useCallback((place: NonNullable<typeof item>['places'][0]) => {
    if (!item) return;
    const links = sortByPreferredProvider(getMapLinks(place.name, place.address), preferredNavApp);
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: place.name,
          message: place.address ?? undefined,
          options: [...links.map((l) => l.label), '취소'],
          cancelButtonIndex: links.length,
        },
        (idx) => {
          if (idx < links.length) {
            openMap(links[idx].provider, place.name, place.address ?? null);
          }
        }
      );
    } else {
      Alert.alert(
        place.name,
        place.address ?? undefined,
        [
          ...links.map((l) => ({
            text: l.label,
            onPress: () => openMap(l.provider, place.name, place.address ?? null),
          })),
          { text: '취소', style: 'cancel' as const },
        ]
      );
    }
  }, [item, preferredNavApp]);

  const bodyText = useMemo(() => cleanBodyText(item?.extractedText), [item?.extractedText]);
  const bodyIsLong = bodyText.split('\n').length > BODY_PREVIEW_LINES || bodyText.length > BODY_PREVIEW_CHARS;

  const handleCopyText = useCallback(() => {
    if (!bodyText) return;
    Clipboard.setString(bodyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [bodyText]);

  const handleShare = useCallback(async () => {
    if (!item) return;
    const message = buildCaptureShareText({
      title: item.title,
      summary: item.summary ?? '',
      places: item.places.map((place) => ({ name: place.name, address: place.address ?? null })),
      links: item.links ?? [],
    });
    try {
      await Share.share({ message, title: item.title });
    } catch {
      Alert.alert('공유 실패', '공유 창을 열지 못했습니다.');
    }
  }, [item]);

  const handleCopyActionValue = useCallback((action: CaptureActionItem) => {
    Clipboard.setString(action.value);
    setCopiedActionId(action.id);
    setTimeout(() => setCopiedActionId(null), 1800);
  }, []);

  const handleDelete = () => {
    Alert.alert('삭제', '이 캡처를 삭제하시겠습니까?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          if (!item) return;
          await runCaptureDetailDeleteFlow({
            captureId: item.id,
            deleteCapture,
            navigateBack: () => router.back(),
          });
        },
      },
    ]);
  };

  const handleSearch = (query: string, engine: 'naver' | 'google' | 'youtube') => {
    const urls = {
      naver: `https://search.naver.com/search.naver?query=${encodeURIComponent(query)}`,
      google: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
      youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
    };
    openUrl(urls[engine]);
  };

  if (!item) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.navBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </TouchableOpacity>
        </View>
        <View style={styles.notFound}>
          <Text style={[styles.notFoundText, { color: colors.textSecondary }]}>
            캡처를 찾을 수 없습니다
          </Text>
        </View>
      </View>
    );
  }

  const actions = extractCaptureActions(item);
  const account = getSourceAccount(item.source, item.sourceAccountId);
  const primary = pickPrimaryAction(actions);
  const otherActions = actions.filter(action => action !== primary);
  const linkCount = actions.filter(action => action.kind === 'link').length;
  const placeCount = item.places.length;

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle="dark-content" />

      {/* Nav Bar */}
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.navTitle, { color: colors.text }]} numberOfLines={1}>
          {isPlace ? '장소 상세' : '텍스트 상세'}
        </Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="공유" onPress={handleShare} style={styles.navIconBtn}>
          <Ionicons name="share-outline" size={20} color={colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleDelete} style={styles.deleteBtn}>
          <Ionicons name="trash-outline" size={20} color={colors.textTertiary} />
        </TouchableOpacity>
      </View>

      <Modal visible={showOriginal} transparent onRequestClose={()=>setShowOriginal(false)}>
        <View style={{flex:1,backgroundColor:colors.background,padding:24,paddingTop:60}}>
          <TouchableOpacity accessibilityRole="button" onPress={()=>setShowOriginal(false)} style={{minHeight:44}}><Text style={{color:colors.text}}>원본 닫기</Text></TouchableOpacity>
          {resolvedImageUri ? <Image source={{uri:resolvedImageUri}} style={{flex:1}} contentFit="contain" /> : null}
        </View>
      </Modal>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Image */}
        {resolvedImageUri ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="원본 이미지 크게 보기" style={styles.imageContainer} onPress={()=>setShowOriginal(true)}>
            <Image
              source={{ uri: resolvedImageUri }}
              style={styles.image}
              contentFit="contain"
              transition={200}
              cachePolicy="memory-disk"
            />
          </TouchableOpacity>
        ) : missingPhoto ? <Text style={{color: colors.textSecondary}}>{MISSING_LOCAL_PHOTO}</Text> : null}

        <View style={styles.body}>
          {/* Category badge + date */}
          <View style={styles.metaRow}>
            <View style={[styles.categoryBadge, { backgroundColor: surfaceColor }]}>
              <Ionicons
                name={isPlace ? 'location' : 'document-text'}
                size={14}
                color={accentColor}
              />
              <Text style={[styles.categoryText, { color: accentColor }]}>
                {isPlace ? `장소 ${item.places.length}개` : '텍스트'}
              </Text>
            </View>
            {item.confidence != null && (
              <Text style={[styles.confidence, { color: colors.textTertiary }]}>
                AI {Math.round(item.confidence * 100)}%
              </Text>
            )}
            <Text style={[styles.dateText, { color: colors.textTertiary }]}>
              {formatDate(item.createdAt)}
            </Text>
          </View>

          {account && (
            <TouchableOpacity
              accessibilityRole={account.profileUrl ? 'link' : 'text'}
              accessibilityLabel={`${account.appLabel ?? '출처'} 계정 ${account.handle}${account.profileUrl ? ' 프로필 열기' : ''}`}
              disabled={!account.profileUrl}
              onPress={() => account.profileUrl && openUrl(account.profileUrl)}
              style={styles.accountRow}
            >
              <Ionicons name="person-circle-outline" size={18} color={colors.textSecondary} />
              <Text style={[styles.accountText, { color: colors.textSecondary }]} numberOfLines={1}>
                {account.appLabel ? `${account.appLabel} · ` : ''}
                <Text style={{ color: colors.text }}>{account.handle}</Text>
              </Text>
              {account.profileUrl && <Ionicons name="open-outline" size={14} color={colors.textTertiary} />}
            </TouchableOpacity>
          )}

          {/* Title */}
          <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>

          {/* Summary */}
          {item.summary ? (
            <Text style={[styles.summary, { color: colors.textSecondary }]}>{item.summary}</Text>
          ) : null}

          {(actions.length > 0 || placeCount > 0) && (
            <View style={[styles.section, { borderTopColor: colors.border }]}>
              <Text style={[styles.sectionLabel, { color: colors.primary }]}>바로 할 수 있는 일</Text>
              {(placeCount > 0 || linkCount > 0) && (
                <View style={styles.actionChips}>
                  {placeCount > 0 && (
                    <Text style={[styles.actionChip, { color: colors.placeAccent, borderColor: colors.placeBorder }]}>
                      장소 {placeCount}곳
                    </Text>
                  )}
                  {linkCount > 0 && (
                    <Text style={[styles.actionChip, { color: colors.textSecondary, borderColor: colors.border }]}>
                      링크 {linkCount}개
                    </Text>
                  )}
                </View>
              )}
              {primary?.href && (
                <TouchableOpacity accessibilityRole="button" style={[styles.primaryAction, { backgroundColor: colors.primary }]}
                  onPress={() => openUrl(primary.href!)}>
                  <Ionicons name={ACTION_ICONS[primary.kind]} size={18} color={colors.background} />
                  <Text style={{ color: colors.background }}>{PRIMARY_LABELS[primary.kind] ?? primary.label}</Text>
                </TouchableOpacity>
              )}
              {otherActions.length > 0 && (
                <View style={[styles.actionsList, { borderColor: colors.border }]}>
                  {otherActions.map((action, index) => (
                    <View key={action.id} style={[styles.actionRow, index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                      <Ionicons name={ACTION_ICONS[action.kind]} size={16} color={colors.textSecondary} />
                      <Text numberOfLines={1} style={[styles.actionLabelText, { color: colors.text }]}>{action.label}</Text>
                      {action.href && (
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${action.label} 열기`}
                          style={styles.rowButton} onPress={() => openUrl(action.href!)}>
                          <Ionicons name="open-outline" size={18} color={colors.primary} />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${action.label} 복사`}
                        style={styles.rowButton} onPress={() => handleCopyActionValue(action)}>
                        <Text style={{ color: colors.textSecondary }}>{copiedActionId === action.id ? '복사됨' : '복사'}</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          <ArchiveSources capture={item} />
          {metaError ? <Text style={{color:colors.error}}>{metaError}</Text> : null}
          <CaptureWorkflow key={item.id} capture={item} meta={metaMap[item.id] ?? EMPTY_CAPTURE_META} ready={metaReady} onUpdate={change=>updateMeta(item.id,change)} />
          {/* Places */}
          {isPlace && item.places.length > 0 && (
            <View style={[styles.section, { borderTopColor: colors.border }]}>
              <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>장소</Text>
              <PlaceStatusRows places={item.places} onFix={(index, input) => fixPlace(item.id, index, input)} />
              {item.places.map((place, idx) => (
                <View key={idx} style={idx < item.places.length - 1 ? styles.placeBlockGap : undefined}>
                  {/* 장소 행 — 탭하면 ActionSheet (네이버맵/구글맵) */}
                  <TouchableOpacity
                    style={[styles.placeRow, { backgroundColor: surfaceColor }]}
                    onPress={() => handleMapPicker(place)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.placeIndex, { backgroundColor: accentColor }]}>
                      <Text style={styles.placeIndexText}>{idx + 1}</Text>
                    </View>
                    <View style={styles.placeTextGroup}>
                      <Text style={[styles.placeName, { color: colors.text }]}>{place.name}</Text>
                      {place.address || place.date ? (
                        <Text style={[styles.placeAddress, { color: colors.textSecondary }]}>
                          {[place.address, place.date].filter(Boolean).join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                  </TouchableOpacity>

                  {/* 장소별 설명 */}
                  {place.description ? (
                    <Text style={[styles.placeDescription, { color: colors.textTertiary }]}>
                      {place.description}
                    </Text>
                  ) : null}

                  {/* 퀵서치 아이콘 바 */}
                  <PlaceQuickSearch
                    placeName={place.name}
                    address={place.address}
                    reviewQuery={buildCaptureReviewTopic(item, idx).query}
                  />

                  {/* 협찬·AI 음성·얼굴 위주를 거른 후기와 영상 */}
                  <PlaceReviews placeName={place.name} topic={buildCaptureReviewTopic(item, idx)} />

                  {/* 장소별 연관링크 */}
                  {place.links && place.links.length > 0 && (
                    <View style={styles.placeLinks}>
                      {place.links.map((link, li) => (
                        <TouchableOpacity
                          key={li}
                          style={[styles.placeLinkBtn, { backgroundColor: surfaceColor, borderColor }]}
                          onPress={() => openUrl(link)}
                          activeOpacity={0.7}
                        >
                          <Ionicons name="link" size={12} color={accentColor} />
                          <Text style={[styles.placeLinkText, { color: accentColor }]} numberOfLines={1}>
                            {link}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}

          {/* Body text: readable and copyable */}
          {bodyText ? (
            <View style={[styles.section, { borderTopColor: colors.border }]}>
              <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>본문</Text>
              <View style={[styles.fullTextBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text
                  selectable
                  style={[styles.fullText, { color: colors.text }]}
                  numberOfLines={bodyIsLong && !showFullText ? BODY_PREVIEW_LINES : undefined}
                >
                  {bodyText}
                </Text>
              </View>
              <View style={styles.bodyActions}>
                {bodyIsLong ? (
                  <TouchableOpacity
                    style={styles.bodyActionBtn}
                    onPress={() => setShowFullText((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={showFullText ? '본문 접기' : '본문 전체 보기'}
                  >
                    <Text style={[styles.bodyActionText, { color: accentColor }]}>
                      {showFullText ? '접기' : '전체 보기'}
                    </Text>
                    <Ionicons name={showFullText ? 'chevron-up' : 'chevron-down'} size={14} color={accentColor} />
                  </TouchableOpacity>
                ) : <View />}
                <TouchableOpacity
                  style={[styles.copyBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
                  onPress={handleCopyText}
                  accessibilityRole="button"
                  accessibilityLabel="본문 전체 복사"
                >
                  <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={16} color={colors.textSecondary} />
                  <Text style={[styles.copyBtnText, { color: colors.textSecondary }]}>
                    {copied ? '복사했습니다' : '전체 복사'}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={[styles.bodyHint, { color: colors.textTertiary }]}>길게 누르면 일부만 골라 복사할 수 있습니다.</Text>
            </View>
          ) : null}

          {/* Related Search */}
          {!isPlace && item.title && (
            <View style={[styles.section, { borderTopColor: colors.border }]}>
              <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>관련 내용보기</Text>
              <View style={styles.searchRow}>
                {(
                  [
                    { engine: 'naver' as const, icon: 'search' as const, color: colors.placeAccent, label: '네이버' },
                    { engine: 'google' as const, icon: 'search-outline' as const, color: colors.textAccent, label: 'Google' },
                    { engine: 'youtube' as const, icon: 'play' as const, color: colors.error, label: 'YouTube' },
                  ] as const
                ).map(({ engine, icon, color, label }) => (
                  <TouchableOpacity
                    key={engine}
                    style={[styles.searchBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    onPress={() => handleSearch(item.title, engine)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name={icon} size={15} color={color} />
                    <Text style={[styles.searchLabel, { color: colors.textSecondary }]}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Links */}
          {item.links.length > 0 && (
            <View style={[styles.section, { borderTopColor: colors.border }]}>
              <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>관련 링크</Text>
              {item.links.map((link, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[styles.linkBtn, { backgroundColor: surfaceColor, borderColor }]}
                  onPress={() => openUrl(link)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="link" size={14} color={accentColor} />
                  <Text style={[styles.linkText, { color: accentColor }]} numberOfLines={1}>
                    {link}
                  </Text>
                  <Ionicons name="open-outline" size={14} color={colors.textTertiary} />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Tags */}
          {item.tags.length > 0 && (
            <View style={[styles.section, { borderTopColor: colors.border }]}>
              <Text style={[styles.sectionLabel, { color: colors.textTertiary }]}>태그</Text>
              <View style={styles.tagsRow}>
                {item.tags.map((tag, idx) => (
                  <View key={idx} style={[styles.tag, { backgroundColor: colors.surfaceElevated }]}>
                    <Text style={[styles.tagText, { color: colors.textSecondary }]}>#{tag}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>

        <View style={{ height: 60 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingTop: 56,
    paddingBottom: 8,
  },
  backBtn: {
    padding: 8,
    width: 40,
  },
  navTitle: {
    fontSize: 17,
    fontFamily: 'SUIT-SemiBold',
    flex: 1,
    textAlign: 'center',
  },
  deleteBtn: {
    padding: 8,
    width: 40,
    alignItems: 'flex-end',
  },
  navIconBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  imageContainer: {
    marginHorizontal: 16,
    borderRadius: 20,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: 260,
  },
  body: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    marginTop: -4,
  },
  accountText: {
    flexShrink: 1,
    fontSize: 13,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
    gap: 4,
  },
  categoryText: {
    fontSize: 12,
    fontFamily: 'SUIT-SemiBold',
  },
  confidence: {
    fontSize: 11,
    fontFamily: 'monospace' as never,
  },
  dateText: {
    fontSize: 12,
    marginLeft: 'auto',
  },
  title: {
    fontSize: 18,
    fontFamily: 'SUIT-SemiBold',
    lineHeight: 26,
  },
  summary: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
  },
  section: {
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: 'SUIT-SemiBold',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  actionChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  actionChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, fontSize: 12 },
  primaryAction: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    minHeight: 44, borderRadius: 8, padding: 8, marginBottom: 8,
  },
  actionsList: { borderWidth: 1, borderRadius: 8 },
  actionRow: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 8, gap: 4 },
  actionLabelText: { flex: 1, fontSize: 13 },
  rowButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
  },
  placeRowGap: {
    marginBottom: 8,
  },
  placeIndex: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  placeIndexText: {
    fontSize: 11,
    fontFamily: 'SUIT-SemiBold',
    color: '#050508',
  },
  placeTextGroup: {
    flex: 1,
    gap: 2,
  },
  placeName: {
    fontSize: 15,
    fontFamily: 'SUIT-SemiBold',
  },
  placeAddress: {
    fontSize: 13,
  },
  placeBlockGap: {
    marginBottom: 14,
  },
  placeDescription: {
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  placeLinks: {
    paddingTop: 6,
    gap: 4,
  },
  placeLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  placeLinkText: {
    fontSize: 11,
    flex: 1,
  },
  fullTextBox: {
    marginTop: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  fullText: {
    fontSize: 15,
    lineHeight: 23,
  },
  bodyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  bodyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingRight: 12,
    gap: 4,
  },
  bodyActionText: {
    fontSize: 14,
    fontFamily: 'SUIT-Medium',
  },
  bodyHint: {
    fontSize: 12,
    marginTop: 4,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  copyBtnText: {
    fontSize: 14,
    fontFamily: 'SUIT-Medium',
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
  },
  searchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  searchLabel: {
    fontSize: 12,
    fontFamily: 'SUIT-SemiBold',
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    gap: 8,
  },
  linkText: {
    fontSize: 13,
    flex: 1,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tag: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  tagText: {
    fontSize: 13,
    fontFamily: 'SUIT-Medium',
  },
  notFound: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notFoundText: {
    fontSize: 16,
  },
});
