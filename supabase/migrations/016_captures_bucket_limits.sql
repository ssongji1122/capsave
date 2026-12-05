-- Migration 016: captures 버킷에 파일 크기와 종류 제한을 겁니다
--
-- 4 MB를 넘는 원본은 브라우저가 저장소로 바로 올립니다. 서버가 본문을 보지
-- 않으므로 크기와 종류를 저장소에서 강제합니다. 값은 앱의 선택 한도(25 MB)와
-- 허용 종류(jpeg, png, webp)와 같습니다.

UPDATE storage.buckets
   SET file_size_limit = 26214400,
       allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
 WHERE id = 'captures';
