-- Migration 017: 가이드 삭제를 전용 함수로 처리합니다
--
-- guides도 captures와 같은 구조입니다(migration 015 참고). SELECT 정책이
-- 삭제된 행을 숨기므로 클라이언트가 deleted_at을 직접 채우면 42501로
-- 거절됩니다. 본인 가이드만 삭제 표시하는 함수를 둡니다.

CREATE OR REPLACE FUNCTION public.soft_delete_guide(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated' USING ERRCODE = '42501';
  END IF;

  UPDATE guides
     SET deleted_at = now()
   WHERE id = p_id
     AND user_id = auth.uid()
     AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'guide not found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.soft_delete_guide(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.soft_delete_guide(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_guide(UUID) TO authenticated;
