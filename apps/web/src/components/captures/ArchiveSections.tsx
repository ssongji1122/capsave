'use client';

import { ARCHIVE_SECTIONS, ARCHIVE_SECTION_GUIDE, type ArchiveSection } from '@scrave/shared';
import { CategoryShape } from './CategoryShape';

type Section = ArchiveSection | 'all';
interface Props {
  value: Section;
  counts: Record<Section, number>;
  onChange: (value: Section) => void;
}
const sections = [{ id: 'all' as const, label: '전체' }, ...ARCHIVE_SECTIONS];

export function ArchiveSections({ value, counts, onChange }: Props) {
  return (
    <>
    <nav aria-label="캡처 종류" className="mx-3 flex gap-2 overflow-x-auto whitespace-nowrap p-1 [scrollbar-width:none]">
      {sections.map(section => (
        <button key={section.id} type="button" aria-pressed={value === section.id}
          onClick={() => onChange(section.id)}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm text-text-secondary aria-pressed:border-text-primary aria-pressed:bg-text-primary aria-pressed:font-semibold aria-pressed:text-surface">
          {section.id !== 'all' && <CategoryShape section={section.id} />}
          {section.label} {counts[section.id]}
        </button>
      ))}
    </nav>
    <p className="mx-4 mt-1 text-xs leading-5 text-text-tertiary">{ARCHIVE_SECTION_GUIDE}</p>
    </>
  );
}
