import { describe, expect, it, vi } from 'vitest';
import type { CaptureActionItem } from '@scrave/shared';
import { buildIcs, icsDataUrl, mapAppLinks, safeHttpUrl, toDetailRows, writeClipboard } from '@/lib/capture-detail';

const NOW = new Date('2026-12-11T00:00:00.000Z');

describe('buildIcs', () => {
  it('makes an all-day event for a plain date', () => {
    const ics = buildIcs('항공권, 후쿠오카', '2026-12-09', NOW)!;
    expect(ics.split('\r\n')).toEqual(expect.arrayContaining([
      'BEGIN:VCALENDAR', 'DTSTART;VALUE=DATE:20261209', 'DTEND;VALUE=DATE:20261210',
      'SUMMARY:항공권\\, 후쿠오카', 'DTSTAMP:20261211T000000Z', 'END:VCALENDAR',
    ]));
    expect(ics.endsWith('\r\n')).toBe(true);
  });

  it('converts a Korean local time to UTC', () => {
    const ics = buildIcs('출발', '2026-12-09 08:25', NOW)!;
    expect(ics).toContain('DTSTART:20261208T232500Z');
    expect(ics).toContain('DTEND:20261209T002500Z');
  });

  it('rejects values that are not real dates', () => {
    expect(buildIcs('x', '2026-02-31', NOW)).toBeNull();
    expect(buildIcs('x', '내일', NOW)).toBeNull();
    expect(icsDataUrl('x', '내일', NOW)).toBeNull();
  });

  it('returns a calendar data url', () => {
    expect(icsDataUrl('x', '2026-12-09', NOW)).toMatch(/^data:text\/calendar;charset=utf-8,BEGIN%3AVCALENDAR/);
  });
});

describe('mapAppLinks', () => {
  it('lists T map, Naver, Google, Kakao in order by default', () => {
    expect(mapAppLinks('오르빗', '서울 성동구', undefined).map(link => link.provider)).toEqual(['tmap', 'naver', 'google', 'kakao']);
  });

  it('puts the preferred app first and keeps the rest in order', () => {
    const links = mapAppLinks('오르빗', '서울 성동구', 'kakao');
    expect(links.map(link => link.provider)).toEqual(['kakao', 'tmap', 'naver', 'google']);
    expect(links[0].webUrl).toBe('https://map.kakao.com/?q=' + encodeURIComponent('오르빗 서울 성동구'));
  });
});

describe('writeClipboard', () => {
  it('reports success only after the write resolves', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await expect(writeClipboard('값', { writeText })).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('값');
  });

  it('reports failure when the write is rejected', async () => {
    await expect(writeClipboard('값', { writeText: vi.fn().mockRejectedValue(new Error('denied')) })).resolves.toBe(false);
  });

  it('reports failure when the clipboard is missing', async () => {
    await expect(writeClipboard('값', undefined)).resolves.toBe(false);
  });
});

describe('toDetailRows', () => {
  const action = (kind: CaptureActionItem['kind'], value: string, extra: Partial<CaptureActionItem> = {}): CaptureActionItem =>
    ({ id: `${kind}:${value}`, kind, label: kind, value, ...extra });

  it('maps each action kind to its primary behavior', () => {
    const rows = toDetailRows([
      action('phone', '02-555-0148', { href: 'tel:025550148' }),
      action('date', '2026-12-10'),
      action('address', '서울 성동구 연무장길 41-8', { label: '주소 · 오르빗' }),
      action('link', 'https://example.com/p/1', { label: '원문 링크 열기', href: 'https://example.com/p/1' }),
      action('reservation_code', 'FK942M', { label: '예약·확인번호 · FK942M' }),
    ], '오르빗', NOW);
    expect(rows.map(row => row.action)).toEqual(['phone', 'calendar', 'map', 'link', 'none']);
    expect(rows[0].href).toBe('tel:025550148');
    expect(rows[1].href).toMatch(/^data:text\/calendar/);
    expect(rows[4].key).toBe('예약번호');
  });

  it('does not link unsafe urls', () => {
    const [row] = toDetailRows([action('link', 'javascript:alert(1)', { href: 'javascript:alert(1)' })], 't', NOW);
    expect(row.action).toBe('none');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('example.com/a')).toBe('https://example.com/a');
  });
});
