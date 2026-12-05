-- Migration 015: 캡처 삭제를 전용 함수로 처리합니다
--
-- 문제: captures의 SELECT 정책은 삭제된 행(deleted_at IS NOT NULL)을 숨깁니다.
-- PostgreSQL은 UPDATE 결과 행에도 SELECT 정책을 적용하므로, 클라이언트가
-- deleted_at을 직접 채우면 "new row violates row-level security policy"(42501)로
-- 거절되어 삭제가 항상 실패했습니다.
--
-- 해결: 본인 행만 삭제 표시하는 SECURITY DEFINER 함수를 둡니다. SELECT 정책은
-- 그대로 두어 삭제된 행은 계속 보이지 않습니다.

CREATE OR REPLACE FUNCTION public.soft_delete_capture(p_id BIGINT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_image_url TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  UPDATE captures
     SET deleted_at = now()
   WHERE id = p_id
     AND user_id = auth.uid()
     AND deleted_at IS NULL
  RETURNING image_url INTO v_image_url;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'capture not found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_image_url;
END;
$$;

REVOKE ALL ON FUNCTION public.soft_delete_capture(BIGINT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.soft_delete_capture(BIGINT) FROM anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_capture(BIGINT) TO authenticated;
