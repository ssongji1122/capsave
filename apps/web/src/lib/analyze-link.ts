import sharp from 'sharp';
import { canonicalInstagramPost, captionPlacesSufficient, parseAnalysisResult } from '@scrave/shared';
import { callGemini, extractGeminiText, type GeminiInputPart } from './gemini';
import { trustedInstagramImage, readBoundedResponse } from './instagram-original';
import { canonicalThreadsPost } from './threads-original';
import { MAX_UPLOAD_SIZE } from './constants';

const ANALYSIS_WIDTH = 1024;
const COVER_WIDTH = 720;
const MAX_ANALYSIS_IMAGES = 10;
const DOWNLOAD_TIMEOUT_MS = 10_000;
// 「33곳 총정리」처럼 장소가 많은 게시물은 장소마다 주소·설명이 붙어 4,096 토큰을 넘깁니다.
const LINK_MAX_OUTPUT_TOKENS = 16_384;

interface SocialPost {
  url: string;
  caption: string;
  author: string;
  images: { url: string }[];
}

async function analyze(parts: GeminiInputPart[]) {
  const response = await callGemini(parts, LINK_MAX_OUTPUT_TOKENS);
  if (!response.ok) throw new Error('게시물을 분석하지 못했습니다.');
  const text = extractGeminiText((await response.json()).candidates);
  if (!text) throw new Error('분석 결과가 비어 있습니다.');
  return parseAnalysisResult(text);
}

async function downloadImage(url: string) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  return readBoundedResponse(response, MAX_UPLOAD_SIZE);
}

export async function analyzeSocialPost(post: SocialPost, source: 'instagram' | 'threads') {
  const caption = { text: [
    'Analyze this social media post caption and extract structured information.',
    `Author: ${post.author}`, `URL: ${post.url}`, `Caption: ${post.caption}`,
  ].join('\n') };
  let result = await analyze([caption]);
  const needsImages = !post.caption || !captionPlacesSufficient(post.caption, result.places);
  // Threads serves its images on the same Meta CDNs (fbcdn.net and cdninstagram.com).
  const images = post.images.filter(image => trustedInstagramImage(image.url))
    .slice(0, needsImages ? MAX_ANALYSIS_IMAGES : 1);
  const parts: GeminiInputPart[] = [caption];
  let cover: string | null = null;
  for (const image of images) {
    try {
      const bytes = await downloadImage(image.url);
      const photo = sharp(bytes).rotate();
      if (!cover) {
        cover = (await photo.clone().resize({ width: COVER_WIDTH, withoutEnlargement: true })
          .jpeg().toBuffer()).toString('base64');
      }
      if (needsImages) {
        const jpeg = await photo.resize({ width: ANALYSIS_WIDTH, withoutEnlargement: true }).jpeg().toBuffer();
        parts.push({ inlineData: { mimeType: 'image/jpeg', data: jpeg.toString('base64') } });
      }
    } catch {
      // An expired media link should not discard an accessible caption or the remaining photos.
    }
  }
  const usedImages = parts.length > 1;
  if (!post.caption && !usedImages) return null;
  if (usedImages) {
    parts[0] = { text: caption.text + '\nRead the attached post images as well. Include places mentioned on the slides.' };
    result = await analyze(parts);
  }
  result.source = source;
  result.sourceAccountId = result.sourceAccountId?.trim() || (post.author ? `@${post.author.replace(/^@/, '')}` : null);
  const canonicalPost = source === 'instagram' ? canonicalInstagramPost : canonicalThreadsPost;
  result.links = [...new Set([post.url, ...result.links.filter(link => canonicalPost(link) !== post.url)])];
  return { result, cover, usedImages };
}
