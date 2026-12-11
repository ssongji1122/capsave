'use client';

import { useEffect, useRef, useState } from 'react';
import { ARCHIVE_SECTIONS, classifyArchiveCapture, type CaptureItem } from '@scrave/shared';
import type { CaptureUserMeta } from '@/lib/capture-intent';
import { posterImageUrl, type PosterColor } from '@/lib/vault-poster';
import { getCaptureSearchEvidence } from '@/lib/archive-search';
import { SearchEvidence } from './SearchEvidence';

export function VaultPoster({ item, number, color, meta, query, sources, onView }: {
  item: CaptureItem; number: number; color: PosterColor; meta?: CaptureUserMeta;
  query: string; sources: CaptureItem[]; onView: () => void;
}) {
  const src = posterImageUrl(item);
  const [failed, setFailed] = useState<string>();
  const section = ARCHIVE_SECTIONS.find(entry => entry.id === classifyArchiveCapture(item))?.label;
  const date = new Date(item.createdAt);
  const copyBox = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const summary = item.summary?.trim() || item.extractedText?.trim() || '';
  const split = summary.match(/^([\s\S]+?(?:[.!?](?=\s)|(?=\n)))\s+([\s\S]+)$/);
  const note = meta?.note.trim() || item.keyInsights?.[0] || item.places[0]?.address || item.tags.join(' · ');
  const first = note ? summary : split?.[1] ?? summary;
  const second = note || split?.[2];
  const evidence = getCaptureSearchEvidence(item, query, sources);
  useEffect(() => {
    const box = copyBox.current;
    const text = copy.current;
    if (!box || !text) return;
    let mounted = true;
    const measure = () => {
      if (!mounted) return;
      delete text.dataset.clamped;
      if (box.clientHeight > 0 && text.scrollHeight > box.clientHeight) text.dataset.clamped = 'true';
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(box);
    document.fonts?.ready.then(measure);
    return () => { mounted = false; observer?.disconnect(); };
  }, [first, second, query]);

  return <article id={`vault-poster-${item.id}`} className="vault-poster" data-color={color} data-capture-id={item.id}>
    <span className="poster-wordmark" aria-hidden="true">my craves</span>
    <div className="poster-media">{src && src !== failed
      ? <img src={src} alt={item.title + ' 원본'} loading={number === 1 ? 'eager' : 'lazy'} onError={() => setFailed(src)} />
      : <span className="poster-plate" aria-hidden="true">{item.title}</span>}</div>
    <div className="poster-title"><h2>{item.title}</h2>
      <button className="poster-open" onClick={onView} aria-label={item.title + ' 상세 보기'} />
      <span>{String(number).padStart(2, '0')}</span></div>
    <div className="poster-copy-area" ref={copyBox}><div className="poster-copy" ref={copy}>
      {first && <p>{first}</p>}{second && <p>{second}</p>}
    </div></div>
    {evidence.length > 0 && <div className="poster-evidence"><SearchEvidence evidence={evidence} /></div>}
    <footer className="poster-footer"><span>{section}{item.sourceAccountId && ' · ' + item.sourceAccountId}</span>
      {Number.isFinite(date.getTime()) && <time dateTime={item.createdAt}>{date.toLocaleDateString('sv-SE').replaceAll('-', '.')}</time>}</footer>
  </article>;
}
