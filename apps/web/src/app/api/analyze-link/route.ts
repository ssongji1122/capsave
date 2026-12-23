import { NextRequest, NextResponse } from 'next/server';
import { canonicalInstagramPost, countUserCaptures, MAX_FREE_CAPTURES } from '@scrave/shared';
import { getAuthUserAndTouch, getRequestSupabaseClient } from '@/lib/api-auth';
import { getJsonRecord, parseJsonBody } from '@/lib/http-json';
import { inspectInstagramOriginal } from '@/lib/instagram-original';
import { canonicalThreadsPost, inspectThreadsOriginal } from '@/lib/threads-original';
import { publicPost } from '@/lib/public-post';
import { publicPostPreview } from '@/lib/public-post-preview';
import { analyzeSocialPost } from '@/lib/analyze-link';

const INVALID_LINK = '인스타그램이나 스레드 게시물 주소를 넣어 주세요.';
const UNREADABLE = '게시물을 읽지 못했습니다. 비공개 게시물이거나 주소가 바뀌었을 수 있습니다.';

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthUserAndTouch(request);
    if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    const body = await parseJsonBody(request);
    const params=body.valid?getJsonRecord(body.body):{};
    const url=params.url;
    const metadataOnly=params.metadataOnly===true || process.env.VERCEL_ENV==='preview';
    const preview=metadataOnly && typeof url==='string' && publicPost(url);
    const instagram = typeof url === 'string' && canonicalInstagramPost(url);
    const threads = typeof url === 'string' && canonicalThreadsPost(url);
    const canonical = instagram || threads || (preview && preview.url);
    if (!canonical) return NextResponse.json({ error: INVALID_LINK }, { status: 400 });

    const client = await getRequestSupabaseClient(request);
    if (await countUserCaptures(client, user.id) >= MAX_FREE_CAPTURES) {
      return NextResponse.json({ error: `무료 플랜 저장 한도(${MAX_FREE_CAPTURES}개)에 도달했습니다` }, { status: 403 });
    }

    if(metadataOnly){
      if(!preview)return NextResponse.json({error:INVALID_LINK},{status:400});
      const result=await publicPostPreview(preview,params.skipCover===true).catch(()=>null);
      return result?NextResponse.json(result):NextResponse.json({error:UNREADABLE},{status:502});
    }

    const post = await (instagram ? inspectInstagramOriginal(instagram) : inspectThreadsOriginal(canonical))
      .catch(() => null);
    if (!post || (!post.caption && !post.images.length)) {
      return NextResponse.json({ error: UNREADABLE }, { status: 502 });
    }
    try {
      const analysis = await analyzeSocialPost(post, instagram ? 'instagram' : 'threads');
      return analysis ? NextResponse.json(analysis) : NextResponse.json({ error: UNREADABLE }, { status: 502 });
    } catch {
      return NextResponse.json({ error: '게시물을 분석하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 502 });
    }
  } catch {
    return NextResponse.json({ error: '링크 분석을 시작하지 못했습니다.' }, { status: 500 });
  }
}
