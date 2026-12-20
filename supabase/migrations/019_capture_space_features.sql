-- Migration 019: 사진 속 공간 특징(통창·루프탑·우드톤 등)을 저장하고 검색에 넣습니다.
-- 2026-12-17 대표 결정: 「사진 속 공간 검색」을 모습 단어로 찾기로 넣고, 기존 캡처도 다시 분석해 채웁니다.
-- 앱 코드가 space_features를 쓰기 전에 이 마이그레이션을 먼저 적용해야 합니다.

ALTER TABLE captures
  ADD COLUMN IF NOT EXISTS space_features JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION search_user_captures(
  search_query TEXT,
  search_limit INT DEFAULT 20,
  search_offset INT DEFAULT 0
)
RETURNS SETOF captures
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  SELECT *
  FROM captures
  WHERE deleted_at IS NULL
    AND (
      title ILIKE '%' || search_query || '%'
      OR summary ILIKE '%' || search_query || '%'
      OR extracted_text ILIKE '%' || search_query || '%'
      OR places::text ILIKE '%' || search_query || '%'
      OR tags::text ILIKE '%' || search_query || '%'
      OR space_features::text ILIKE '%' || search_query || '%'
    )
  ORDER BY created_at DESC
  LIMIT search_limit
  OFFSET search_offset;
$$;

GRANT EXECUTE ON FUNCTION search_user_captures(TEXT, INT, INT) TO authenticated;

-- 공간 특징을 확인한 시각입니다. 다시 분석할 캡처를 고르고, 이미 본 캡처에 유료 호출을 반복하지 않게 합니다.
ALTER TABLE captures
  ADD COLUMN IF NOT EXISTS space_features_checked_at TIMESTAMPTZ;

-- 다시 분석에 실패한 횟수입니다. 3번 실패한 사진은 건너뛰어 나머지 사진을 막지 않게 합니다.
ALTER TABLE captures
  ADD COLUMN IF NOT EXISTS space_features_attempts SMALLINT NOT NULL DEFAULT 0;
