import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { CaptureItem } from '@scrave/shared';
import { CaptureDetail } from '@/components/captures/CaptureDetail';

vi.mock('@/components/captures/ArchiveSources', () => ({ ArchiveSources: () => null }));
vi.mock('@/components/captures/PlaceReviews', () => ({ PlaceReviews: () => null }));

function capture(overrides: Partial<CaptureItem> = {}): CaptureItem {
  return {
    id: 7, category: 'place', title: '성수 로스터리 오르빗',
    summary: '성수동 로스터리예요. 전화 02-555-0148로 문의해요.',
    places: [{ name: '오르빗', address: '서울 성동구 연무장길 41-8', date: '2099-12-10' }],
    extractedText: '예약번호: FK942M\n문의 02-555-0148', links: [], tags: ['카페'], source: 'other',
    imageUrl: 'data:image/png;base64,aW1hZ2U=', createdAt: '2026-12-01T00:00:00.000Z', userId: null,
    confidence: 0.9, reclassifiedAt: null, deletedAt: null, sourceAccountId: null, ...overrides,
  };
}

const renderDetail = (item = capture(), onBack = vi.fn()) =>
  render(<CaptureDetail item={item} color="sky" onBack={onBack} onDelete={vi.fn()} />);

describe('CaptureDetail', () => {
  beforeEach(() => { localStorage.clear(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('turns phone, date and address rows into a call link, an .ics download and a map app picker', () => {
    renderDetail();
    expect(screen.getByRole('link', { name: /전화번호 02-555-0148/ }).getAttribute('href')).toBe('tel:025550148');
    const calendar = screen.getByRole('link', { name: /일정 2099-12-10/ });
    expect(calendar.getAttribute('download')).toBe('일정.ics');
    expect(calendar.getAttribute('href')).toMatch(/^data:text\/calendar/);

    fireEvent.click(screen.getByRole('button', { name: /지도 앱 고르기$/ }));
    const group = screen.getByRole('group', { name: '지도 앱 고르기' });
    expect(within(group).getAllByRole('link').map(link => link.textContent)).toEqual(['T map', '네이버 지도', 'Google Maps', '카카오맵']);
  });

  it('places the reservation number between the title and the photo', () => {
    renderDetail();
    const title = screen.getByRole('heading', { name: '성수 로스터리 오르빗' });
    const reservation = screen.getByRole('list', { name: '예약번호' });
    const photo = screen.getByRole('button', { name: /사진 크게 보기/ });
    expect(title.compareDocumentPosition(reservation) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(reservation.compareDocumentPosition(photo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says copied only when the clipboard write succeeds', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    renderDetail();
    fireEvent.click(screen.getByRole('button', { name: '예약번호 FK942M 복사' }));
    await waitFor(() => expect(screen.getAllByRole('status').some(node => node.textContent === '복사했어요.')).toBe(true));
    expect(writeText).toHaveBeenCalledWith('FK942M');
  });

  it('says it failed when the clipboard rejects', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    renderDetail();
    fireEvent.click(screen.getByRole('button', { name: '예약번호 FK942M 복사' }));
    await waitFor(() => expect(screen.getAllByRole('status').some(node => node.textContent?.startsWith('복사하지 못했어요'))).toBe(true));
    expect(screen.queryByText('복사했어요.')).toBeNull();
  });

  it('marks a row as done and keeps it in local storage', () => {
    renderDetail();
    const done = screen.getByRole('button', { name: '예약번호 FK942M 완료 표시' });
    fireEvent.click(done);
    expect(done.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('scrave.capture-meta.v1.7')).toContain('reservation_code:FK942M');
  });

  it('closes the full-size original with Escape and returns focus to the photo', () => {
    const onBack = vi.fn();
    renderDetail(capture(), onBack);
    const photo = screen.getByRole('button', { name: /사진 크게 보기/ });
    fireEvent.click(photo);
    const dialog = screen.getByRole('dialog', { name: '성수 로스터리 오르빗 원본 이미지' });
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: '원본 확대 닫기' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onBack).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(photo);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('switches between the post original and my capture in the full-size view', () => {
    renderDetail(capture({
      gallery: [{ imageUrl: 'data:image/png;base64,cG9zdA==', label: '게시물 원본', captureId: 7 }],
      links: ['https://www.instagram.com/p/ABC123/'],
    }));
    fireEvent.click(screen.getByRole('button', { name: /사진 크게 보기/ }));
    const mine = screen.getByRole('button', { name: '내 캡처' });
    fireEvent.click(mine);
    expect(mine.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByAltText('성수 로스터리 오르빗 원본 전체').getAttribute('src')).toBe('data:image/png;base64,aW1hZ2U=');
  });
});
