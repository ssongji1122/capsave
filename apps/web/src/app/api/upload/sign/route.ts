import { NextRequest, NextResponse } from 'next/server';
import { withPhotoDigest, countUserCaptures, MAX_FREE_CAPTURES } from '@scrave/shared';
import { createClient } from '@/lib/supabase/server';
import { getAuthUserAndTouch } from '@/lib/api-auth';
import { getJsonRecord, parseJsonBody } from '@/lib/http-json';
import { validateSelectedImageMeta } from '@/lib/upload-validation';
import { toUploadErrorMessage } from '@/lib/upload-error-message';

/**
 * 호스팅 플랫폼의 요청 한도(4.5 MB)를 넘는 원본을 저장소로 바로 올릴 수 있게
 * 로그인한 사용자의 폴더에 한 번만 쓸 수 있는 업로드 권한을 발급합니다.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUserAndTouch(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsedBody = await parseJsonBody(request);
    if (!parsedBody.valid) {
      return NextResponse.json({ error: parsedBody.error }, { status: 400 });
    }
    const body = getJsonRecord(parsedBody.body);
    const validation = validateSelectedImageMeta(body.contentType, body.size);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const contentType = body.contentType as string;

    const supabase = await createClient();
    const count = await countUserCaptures(supabase, user.id);
    if (count >= MAX_FREE_CAPTURES) {
      return NextResponse.json(
        { error: `무료 플랜 저장 한도(${MAX_FREE_CAPTURES}개)에 도달했습니다` },
        { status: 403 }
      );
    }

    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    const extension = contentType.split('/')[1];
    const path = withPhotoDigest(`${user.id}/${timestamp}_${random}.${extension}`, body.digest);

    const { data, error } = await supabase.storage.from('captures').createSignedUploadUrl(path);
    if (error || !data) {
      throw error ?? new Error('');
    }

    return NextResponse.json({ path: data.path, token: data.token });
  } catch (error) {
    console.error('Upload sign error:', error);
    return NextResponse.json({ error: toUploadErrorMessage(error) }, { status: 500 });
  }
}
