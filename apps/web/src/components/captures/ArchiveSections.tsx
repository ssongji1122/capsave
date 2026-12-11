'use client';

import { ARCHIVE_SECTIONS, type ArchiveSection } from '@scrave/shared';
import { CategoryShape } from './CategoryShape';

type Section = ArchiveSection | 'all';
interface Props {
  value: Section;
  counts: Record<Section, number>;
  onChange: (value: Section) => void;
}
const sections = [{ id: 'all' as const, label: '전체' }, ...ARCHIVE_SECTIONS];

export function ArchiveSections({ value, counts, onChange }: Props) {
  return <div role="tablist" aria-label="캡처 종류" className="vault-links">
    {sections.map((section, index) => <button key={section.id} type="button" role="tab"
      aria-selected={value === section.id} tabIndex={value === section.id ? 0 : -1}
      onClick={() => onChange(section.id)} onKeyDown={event => {
        const last = sections.length - 1;
        const next = { ArrowLeft: (index + last) % sections.length, ArrowRight: (index + 1) % sections.length,
          Home: 0, End: last }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        onChange(sections[next].id);
        event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
      }}>
      {section.id !== 'all' && <CategoryShape section={section.id} />}
      {section.label} {counts[section.id]}
    </button>)}
  </div>;
}
