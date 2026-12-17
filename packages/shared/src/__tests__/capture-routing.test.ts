import { describe, expect, it } from 'vitest';
import { ARCHIVE_SECTIONS, ARCHIVE_SECTION_GUIDE, classifyArchiveCapture } from '../utils/capture-archive';
import { getEventEndDate, isEventEnded } from '../utils/event-period';

const base = {
  category: 'text' as const,
  title: '',
  summary: '',
  extractedText: '',
  tags: [] as string[],
  links: [] as string[],
  places: [] as { name: string; address?: string; date?: string }[],
};

describe('장소·글에 맞지 않는 캡처가 가는 곳', () => {
  it('보기 이름이 담는 내용을 그대로 말합니다', () => {
    expect(ARCHIVE_SECTIONS.map((s) => s.label)).toEqual(['물건·인테리어', '갈 곳', '궁금한 정보', '여행·예약']);
  });

  it('인테리어 캡처는 물건·인테리어로 갑니다', () => {
    expect(classifyArchiveCapture({ ...base, title: '거실 인테리어', extractedText: '원목 소파와 조명 배치' })).toBe('shopping');
    expect(classifyArchiveCapture({ ...base, title: '오늘의집 수납장' })).toBe('shopping');
  });

  it('식당·전시 예약 확인 화면은 여행·예약으로 갑니다', () => {
    expect(classifyArchiveCapture({ ...base, category: 'place', title: '스시 오마카세', extractedText: '예약이 확정되었습니다 12월 20일 19:00 2명' })).toBe('travel');
    expect(classifyArchiveCapture({ ...base, title: '전시 티켓', extractedText: '예매 완료 입장권 1매' })).toBe('travel');
  });

  it('예약 문의만 있는 가게 소개는 갈 곳에 둡니다', () => {
    expect(classifyArchiveCapture({ ...base, category: 'place', title: '연남 파스타', extractedText: '예약은 DM으로 문의' })).toBe('places');
  });

  it('안내 문구가 세 갈래를 모두 말합니다', () => {
    expect(ARCHIVE_SECTION_GUIDE).toContain('물건·인테리어');
    expect(ARCHIVE_SECTION_GUIDE).toContain('여행·예약');
    expect(ARCHIVE_SECTION_GUIDE).toContain('궁금한 정보');
  });
});

describe('기간이 끝난 팝업·전시', () => {
  const now = new Date('2026-12-17T03:00:00Z'); // 한국 시각 12월 17일 정오

  it('시작과 끝이 있는 기간에서 끝 날짜를 읽습니다', () => {
    const capture = { ...base, title: '성수 팝업스토어', extractedText: '운영 기간 2026.11.20 - 2026.12.10' };
    expect(getEventEndDate(capture, now)).toBe('2026-12-10');
    expect(isEventEnded(capture, now)).toBe(true);
  });

  it('연도가 없는 기간은 저장한 해로 읽습니다', () => {
    const capture = { ...base, title: '사진전', summary: '전시 기간 11.1 ~ 12.31' };
    expect(getEventEndDate(capture, now)).toBe('2026-12-31');
    expect(isEventEnded(capture, now)).toBe(false);
  });

  it('「까지」로 끝나는 날짜를 읽습니다', () => {
    const capture = { ...base, title: '팝업', extractedText: '12월 15일까지 운영' };
    expect(isEventEnded(capture, now)).toBe(true);
  });

  it('끝나는 날 당일은 아직 끝나지 않은 것으로 봅니다', () => {
    const capture = { ...base, title: '팝업', extractedText: '~12.17까지' };
    expect(isEventEnded(capture, now)).toBe(false);
  });

  it('장소에 적힌 날짜도 읽습니다', () => {
    const capture = { ...base, category: 'place' as const, title: '연말 마켓', places: [{ name: '마켓', date: '2026-12-01~2026-12-05' }] };
    expect(isEventEnded(capture, now)).toBe(true);
  });

  it('팝업·전시 같은 행사가 아니면 날짜가 있어도 흐리게 하지 않습니다', () => {
    const capture = { ...base, title: '카페 메뉴', extractedText: '2026.11.20 - 2026.12.10 시즌 메뉴 영수증' };
    expect(getEventEndDate(capture, now)).toBeNull();
  });

  it('날짜가 없으면 끝났다고 보지 않습니다', () => {
    expect(isEventEnded({ ...base, title: '팝업 소식' }, now)).toBe(false);
  });
});
