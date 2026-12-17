import { findNearbySaved, sharePlaceList } from '../place-list-tools';

const fresh = new Date().toISOString();
const captures = [
  { id: 1, title: '성수', summary: '성수 카페', places: [{ name: '오브젝트 성수', address: '서울 성동구', lat: 37.5446, lng: 127.0557, geocodedAt: fresh }, { name: '후보' }] },
  { id: 2, title: '해운대', summary: '바다', places: [{ name: '해운대 카페', lat: 35.1587, lng: 129.1604, geocodedAt: fresh }] },
];

it('확인된 장소로 링크 공개 목록을 저장하고 공유 주소를 돌려줍니다', async () => {
  const save = jest.fn(async () => ({ id: 'g1', slug: 'my-list-aaaaaaaaaa', visibility: 'unlisted' as const, shareUrl: 'https://scrave.test/g/my-list-aaaaaaaaaa' }));
  const url = await sharePlaceList(captures, { save, randomBytes: (n) => new Uint8Array(n), now: new Date() });
  expect(url).toBe('https://scrave.test/g/my-list-aaaaaaaaaa');
  const [guide, visibility] = save.mock.calls[0] as unknown as [{ places: unknown[]; slug: string }, string];
  expect(visibility).toBe('unlisted');
  expect(guide.places).toHaveLength(2);
  expect(guide.slug).toBe('my-list-' + 'a'.repeat(24));
});

it('위치 권한을 받으면 가까운 확인 장소를 거리순으로 돌려줍니다', async () => {
  const result = await findNearbySaved(captures, 3, {
    requestPermission: async () => true,
    currentPosition: async () => ({ lat: 37.545, lng: 127.056 }),
  });
  expect(result.status).toBe('ok');
  if (result.status === 'ok') expect(result.places.map((p) => p.place.name)).toEqual(['오브젝트 성수']);
});

it('위치 권한을 거절하면 위치를 묻지 않습니다', async () => {
  const currentPosition = jest.fn();
  const result = await findNearbySaved(captures, 3, { requestPermission: async () => false, currentPosition });
  expect(result.status).toBe('denied');
  expect(currentPosition).not.toHaveBeenCalled();
});
