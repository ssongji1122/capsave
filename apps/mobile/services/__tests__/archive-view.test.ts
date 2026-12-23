import { selectArchiveCaptures } from '../archive-view';
import { EMPTY_CAPTURE_META } from '../../../../packages/shared/src/utils/capture-intent';
const captures = [
  {
    id: 1,
    category: 'text' as const,
    title: '카페 구도',
    summary: '',
    extractedText: '',
    places: [],
    links: [],
    tags: [],
    source: 'other',
    imageUri: 'file:a',
    createdAt: '2026-10-30',
    confidence: null,
    sourceAccountId: null,
  },
  {
    id: 2,
    category: 'text' as const,
    title: '항공 예약',
    summary: '',
    extractedText: '예약번호: AB12345',
    places: [],
    links: [],
    tags: [],
    source: 'other',
    imageUri: 'file:b',
    createdAt: '2026-10-30',
    confidence: null,
    sourceAccountId: null,
  },
];
it('combines memo search with rediscovery and category filters', () => {
  const meta = { 1: { ...EMPTY_CAPTURE_META, note: '제품 촬영 참고', reasons: ['reference' as const] } };
  expect(
    selectArchiveCaptures(captures, meta, { query: '제품 참고', lens: 'rediscover', section: 'all' }).map(
      (x) => x.id,
    ),
  ).toEqual([1]);
  expect(
    selectArchiveCaptures(captures, meta, { query: '', lens: 'travel-pack', section: 'all' }).map(
      (x) => x.id,
    ),
  ).toEqual([2]);
  expect(
    selectArchiveCaptures(captures, meta, { query: '없는 메모', lens: 'all', section: 'all' }),
  ).toEqual([]);
});

it('인스타그램 계정 이름과 장소 이름 일부를 섞어 찾아도 같은 기록을 연다', () => {
  const reel = {
    ...captures[0],
    source: 'instagram',
    sourceAccountId: '@my_littletrip',
    places: [{ name: '오후 서점' }],
  };
  expect(
    selectArchiveCaptures(
      [reel],
      {},
      { query: 'littletrip 서점 INSTAGRAM', lens: 'all', section: 'all' },
    ),
  ).toEqual([reel]);
});

it('사진 속 공간 특징으로도 찾습니다', () => {
  const withSpace = [{ ...captures[0], id: 9, title: '이름 없는 카페 사진', spaceFeatures: ['통창', '우드톤'] }];
  expect(selectArchiveCaptures(withSpace, {}, { query: '통창', lens: 'all', section: 'all' }).map((c) => c.id)).toEqual([9]);
});
