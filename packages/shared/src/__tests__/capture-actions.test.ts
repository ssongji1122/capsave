import { describe, expect, it } from 'vitest';
import { pickPrimaryAction, type CaptureActionItem } from '../utils/capture-actions';

function action(kind: CaptureActionItem['kind'], href?: string): CaptureActionItem {
  return { id: kind, kind, label: kind, value: kind, href };
}

describe('pickPrimaryAction', () => {
  const candidates = [
    action('search_naver', 'https://example.org/search'),
    action('date', 'https://example.org/calendar'),
    action('phone', 'tel:0212345678'),
    action('link', 'https://example.org'),
  ];

  it('prefers link, phone, date, then Naver search regardless of input order', () => {
    candidates.forEach((expected, index) => {
      expect(pickPrimaryAction(candidates.slice(0, index + 1))).toBe(expected);
    });
  });

  it('skips actions without a destination and excludes unsupported kinds', () => {
    expect(pickPrimaryAction([action('link'), candidates[2]])).toBe(candidates[2]);
    expect(pickPrimaryAction([action('phone', ''), action('search_google', 'https://example.org')])).toBeNull();
  });

  it('returns null for an empty list', () => {
    expect(pickPrimaryAction([])).toBeNull();
  });
});
