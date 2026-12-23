// Types
export type {
  CaptureCategory,
  SourceApp,
  PlaceInfo,
  AnalysisResult,
  CaptureItem,
  CaptureRow,
  ImageAnalyzer,
  PaginatedResult,
} from './types/capture';
export type {
  ReviewSourceStatus,
  CuratedNaverPost,
  CuratedVideo,
  DroppedVideo,
  PlaceReviewVideo,
  PlaceReviewResult,
} from './types/place-reviews';
export type {
  GuideReferenceKind,
  GuidePlaceCategory,
  GuideStatus,
  GuideVisibility,
  GuideReferencePreview,
  GuideReference,
  GuideCoordinates,
  GuidePlace,
  PublicGuide,
  SavedGuideRow,
  SavedGuideRecord,
  SavedGuideSummary,
  SaveGuideInput,
  UpdateGuideInput,
} from './types/guide';

// Design tokens
export { Colors } from './tokens/colors';
export type { ColorScheme, ThemeColors } from './tokens/colors';

// Utilities
export { captionPlacesSufficient } from './utils/caption-places';
export { isUrlSafe, sanitizeUrl, MOBILE_DEEP_LINK_SCHEMES } from './utils/url-validator';
export { getMapLinks, getReviewLinks, getMobileMapLinks } from './utils/map-linker';
export { buildCaptureShareText, MAX_SHARED_PLACES, type ShareableCapture, type ShareablePlace } from './utils/capture-share';
export type {
  MapProvider,
  MapLink,
  MapLinkOptions,
  ReviewProvider,
  ReviewLink,
  MobileMapLink,
} from './utils/map-linker';
export { safeJsonParse } from './utils/json';
export { extractBearerToken } from './utils/auth';
export { getDayBoundaries } from './utils/date';
export { countDistinctUsers } from './utils/analytics';
export { isPublicRoute, shouldRedirectToDashboard, shouldRedirectToLogin } from './utils/route-guards';
export {
  parseGuestCaptures,
  serializeGuestCaptures,
  addGuestCapture,
  getNextGuestId,
  guestCaptureToItem,
} from './utils/guest-captures';
export type { GuestCapture } from './utils/guest-captures';
export { base64ToBlob, buildMigrationPayload } from './utils/guest-migration';
export type { MigrationPayload } from './utils/guest-migration';
export { LOCAL_ASSET_PREFIX, toLocalAssetRef, parseLocalAssetRef, isLocalAssetRef, extractStoragePath, getSignedImageUrl, DEFAULT_SIGNED_URL_EXPIRY } from './utils/storage';

// AI
export { AI_MODEL, AI_FALLBACK_MODEL, AI_MODEL_ENDPOINT, AI_FALLBACK_MODEL_ENDPOINT, AI_THINKING_CONFIG, AI_GUIDE_MODEL, AI_GUIDE_MODEL_ENDPOINT, AI_GUIDE_THINKING_CONFIG, AI_GUIDE_TIMEOUT_MS, AI_CLAUDE_VISION_MODEL, AI_CLAUDE_GUIDE_MODEL, AI_DATA_USE_NOTICE } from './ai/config';
export { SYSTEM_PROMPT, BATCH_ANALYSIS_INSTRUCTION, SPACE_FEATURES_PROMPT } from './ai/prompts';
export { PENDING_ANALYSIS_TITLE, PENDING_ANALYSIS_TAG, isPendingAnalysisResult } from './ai/pending-analysis';
export {
  parseAnalysisResult,
  parseBatchAnalysisResult,
  calibrateConfidence,
} from './ai/parse-result';
export type { ConfidenceSignals } from './ai/parse-result';
export {
  GUIDE_PROMPT_VERSION,
  GUIDE_CAPTURE_NOTE_MAX_LENGTH,
  buildGuidePrompt,
} from './ai/guide-prompt';
export type { GuidePromptPlace, GuidePromptInput } from './ai/guide-prompt';

// Supabase
export { createSupabaseClient } from './supabase/client';
export {
  MAX_FREE_CAPTURES,
  MAX_GUIDES_PER_USER,
  getAllCaptures,
  getCapturesByCategory,
  searchCaptures,
  saveCapture,
  deleteCapture,
  getCaptureById,
  updateCapturePlaces,
  reclassifyCapture,
  touchUserSeen,
  countUserCaptures,
  extractGuideSourceCaptureIds,
  toShareableGuideBody,
  saveGuide,
  listMyGuides,
  getMyGuideById,
  updateGuide,
  softDeleteGuide,
  getSharedGuideBySlug,
} from './supabase/queries';
export { mapRowToCapture, mapCaptureToRow } from './supabase/mappers';

export { ARCHIVE_SECTIONS, ARCHIVE_SECTION_GUIDE, classifyArchiveCapture, buildArchiveLinks, buildSourceQuery, safeArchiveUrl } from './utils/capture-archive';
export type { ArchiveSection, ArchiveCapture, ArchiveLink } from './utils/capture-archive';

export { buildCaptureReviewTopic, type CaptureReviewTopic } from './utils/review-context';

export { GEOCODE_CACHE_DAYS, needsGeocoding, hasFreshCoordinates, applyGeocodeResult, expireGeocodedPlaces } from "./utils/place-geocoding";
export type { PlaceGeocodeResult } from "./utils/place-geocoding";
export { findRouteCandidates, DEFAULT_MAX_EXTRA_MINUTES } from "./utils/route-candidates";
export type { LatLng, RouteCandidate, RouteCandidateCapture, RouteCandidateInput } from "./utils/route-candidates";

export { ARCHIVE_APPEARANCE, ARCHIVE_SHAPE_PATHS } from './utils/archive-appearance';

export { CAPTURE_SORT_OPTIONS, sortCaptures, relatedCaptures, nextCaptureDate } from './utils/capture-discovery';
export type { CaptureSort } from './utils/capture-discovery';

export { canonicalInstagramPost, groupCapturePosts, captureImages, savedImagePath } from './utils/capture-gallery';

export {
  extractCaptureActions,
  pickPrimaryAction,
  isTravelPackCandidate,
  buildGoogleCalendarUrl,
  buildPlaceMapUrl,
} from './utils/capture-actions';
export { getSourceAccount } from './utils/source-account';
export type { SourceAccount } from './utils/source-account';
export type {
  CaptureActionKind,
  CaptureActionItem,
  ActionableCaptureInput,
} from './utils/capture-actions';

export * from './utils/capture-intent';
export { cleanBodyText } from './utils/body-text';
export { commonTags, cardRows, averageColor, arrangePhotos, describeTaste } from './utils/taste-card';
export { findDuplicate, withPhotoDigest, digestHex } from './utils/capture-duplicate';
export type { Duplicate } from './utils/capture-duplicate';

// 출시 전 고객 반응(2026-12-17) 반영
export { getPlaceStatus, summarizePlaceStatuses, correctPlace, PLACE_STATUS_LABELS, PLACE_STATUS_HINTS, type PlaceStatus, type PlaceCorrection } from './utils/place-status';
export { getEventEndDate, isEventEnded, type EventPeriodCapture } from './utils/event-period';
export { APP_NAME, APP_NAME_KO, GUEST_DAILY_ANALYSES, LAUNCH_TAGLINE, ARCHIVE_PROMISE, FIRST_SAVE_PROMPT, TASTE_LINE, ACCOUNT_PLAN_LINE, INPUT_METHODS_LINE, PHOTO_PRIVACY_LINE, PHOTO_ACCESS_LINE, FREE_PLAN_LINE, FREE_PLAN_FULL_LINE, WEB_GUEST_PHOTO_LINE, WEB_ACCOUNT_PHOTO_LINE, MOBILE_INPUT_METHODS_LINE } from './utils/launch-copy';
export { buildPlaceListGuide, buildPlaceListSlug, collectConfirmedPlaces, distanceMeters, formatDistance, nearbySavedPlaces, PLACE_LIST_MIN, PLACE_LIST_MAX, NEARBY_DEFAULT_RADIUS_KM, type ConfirmedPlace, type PlaceListCapture } from './utils/place-list';
export { readScreenshotText } from './utils/screenshot-reading';
export { normalizeSpaceFeatures, SPACE_FEATURES_MAX } from './utils/space-features';
