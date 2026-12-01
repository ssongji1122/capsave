import { describe, expect, it } from 'vitest';
import { cleanBodyText } from '../utils/body-text';

describe('cleanBodyText', () => {
  it('removes status bar, app name and bare count lines from a real Instagram capture', () => {
    const raw = '4:38\nInstagram\nohneis652\nStep 1:\nDefine the\nexperience\n2023\n21.6\nWalk into the house\nSWIP\n2,854\n31\n1,864';
    expect(cleanBodyText(raw)).toBe('ohneis652\nStep 1:\nDefine the\nexperience\nWalk into the house\nSWIP');
  });

  it('removes carrier and battery status lines', () => {
    expect(cleanBodyText('SKT 4:15\n오후 10:46 5G 77\n성수 카페 10곳\n1.2만')).toBe('성수 카페 10곳');
  });

  it('keeps sentences that contain numbers and times', () => {
    const body = '영업시간 11:00 - 21:00\n가격 12,000원\n3월 15일 오픈';
    expect(cleanBodyText(body)).toBe(body);
  });

  it('collapses extra blank lines and handles empty input', () => {
    expect(cleanBodyText('첫 줄\n\n\n\n둘째 줄')).toBe('첫 줄\n\n둘째 줄');
    expect(cleanBodyText(null)).toBe('');
  });

  it('stays fast on long digit runs that follow a time', () => {
    const hostile = '4:38 ' + '1'.repeat(5000) + 'x';
    const start = Date.now();
    expect(cleanBodyText(hostile)).toBe(hostile);
    expect(cleanBodyText('4:38 ' + '1 '.repeat(30) + 'x')).toBe('4:38 ' + '1 '.repeat(30).trim() + ' x');
    const shortHostile = '4:38 ' + '1'.repeat(30) + 'x';
    expect(shortHostile.length).toBeLessThanOrEqual(40);
    expect(cleanBodyText(shortHostile)).toBe(shortHostile);
    expect(Date.now() - start).toBeLessThan(100);
  });
});
