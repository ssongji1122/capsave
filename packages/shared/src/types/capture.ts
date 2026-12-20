export type CaptureCategory = 'place' | 'text';
export type SourceApp = 'instagram' | 'threads' | 'naver' | 'google' | 'youtube' | 'other';

export interface PlaceInfo {
  name: string;
  address?: string;
  date?: string;
  links?: string[];
  lat?: number;
  lng?: number;
  placeId?: string;
  geocodedAt?: string;  // 지오코딩을 시도한 시각(ISO). 받은 좌표는 30일만 보관
}

export interface AnalysisResult {
  category: CaptureCategory;
  title: string;
  summary: string;
  places: PlaceInfo[];
  extractedText: string;
  links: string[];
  tags: string[];
  source: SourceApp;
  confidence: number;
  sourceAccountId: string | null;
  /** 사진에 보이는 공간 특징(통창·루프탑 등). 검색에 씁니다. */
  spaceFeatures?: string[];
  keyInsights?: string[];
  relatedSearchTerms?: string[];
  sourceIndices?: number[];  // 배치 분석: 이 결과가 어떤 이미지 인덱스들에서 왔는지
}

export interface CaptureItem {
  gallery?: { imageUrl: string; label: string; captureId: number }[];
  id: number;
  category: CaptureCategory;
  title: string;
  summary: string;
  places: PlaceInfo[];
  extractedText: string;
  links: string[];
  tags: string[];
  source: string;
  imageUrl: string;
  createdAt: string;
  userId: string | null;
  confidence: number | null;
  reclassifiedAt: string | null;
  deletedAt: string | null;
  sourceAccountId: string | null;
  spaceFeatures?: string[];
  keyInsights?: string[];
  relatedSearchTerms?: string[];
}

export interface CaptureRow {
  id: number;
  category: string;
  title: string;
  summary: string;
  places: PlaceInfo[];
  extracted_text: string;
  links: string[];
  tags: string[];
  source: string;
  image_url: string;
  created_at: string;
  user_id: string | null;
  confidence: number | null;
  reclassified_at: string | null;
  deleted_at: string | null;
  source_account_id: string | null;
  space_features?: string[] | null;
}

export interface ImageAnalyzer {
  analyze(imageBase64: string): Promise<AnalysisResult>;
}

export interface PaginatedResult {
  items: CaptureItem[];
  nextCursor: string | null;  // 마지막 아이템의 created_at ISO string. null이면 마지막 페이지
  hasMore: boolean;
}
