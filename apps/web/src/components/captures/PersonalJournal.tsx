'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight, ChevronRight, Grid2X2, List, Plus, Search, X } from 'lucide-react';
import { byDay, groupTones, paletteSummary, sampleImage, type Tone } from '../../lib/journal-palette';
import styles from './PersonalJournal.module.css';

const subjects = { places: '장소', questions: '읽을거리', shopping: '쇼핑', travel: '여행' };
const tabs = ['기록', '주제', '팔레트'] as const;
type Tab = (typeof tabs)[number] | '검색';
export type JournalItem = {
  id: string;
  section: keyof typeof subjects;
  title: string;
  note: string;
  createdAt: string;
  src?: string;
  keywords?: string;
  photo?: boolean;
};
type Props = {
  items: JournalItem[];
  onOpen: (id: string) => void;
  onAdd: () => void;
  onExit?: () => void;
  extra?: ReactNode;
  more?: ReactNode;
};
const month = new Intl.DateTimeFormat('en-US', { month: 'long' });
const weekday = new Intl.DateTimeFormat('ko-KR', { weekday: 'long' });
const pad = (value: number) => String(value).padStart(2, '0');
const sections = Object.keys(subjects) as (keyof typeof subjects)[];

function useTones(items: JournalItem[]) {
  const [tones, setTones] = useState(new Map<string, Tone | null>());
  const sources = useMemo(
    () => Array.from(new Set(items.flatMap((item) => (item.src ? [item.src] : [])))),
    [items],
  );
  useEffect(() => {
    let active = true;
    const queue = sources.filter((src) => !tones.has(src));
    if (!queue.length && sources.length === tones.size) return;
    const next = new Map<string, Tone | null>(
      sources.filter((src) => tones.has(src)).map((src) => [src, tones.get(src) ?? null]),
    );
    async function read() {
      for (const src of queue) {
        if (!active) return;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = src;
        try {
          await img.decode();
          next.set(src, sampleImage(img));
        } catch {
          next.set(src, null);
        }
      }
      if (active) setTones(next);
    }
    void read();
    return () => {
      active = false;
    };
  }, [sources, tones]);
  return {
    pending: sources.some((src) => !tones.has(src)),
    groups: groupTones(
      items.map((item) => ({ id: item.id, tone: item.src ? (tones.get(item.src) ?? null) : null })),
    ),
  };
}

function Thumb({ item }: { item: JournalItem }) {
  const [failed, setFailed] = useState(false);
  if (!item.src || failed) return <span className={styles.textTile}>{item.title}</span>;
  // Preview photos can fill a cell. Screenshots always retain their full frame.
  return (
    <img
      alt=""
      data-kind={item.photo ? 'photo' : 'capture'}
      src={item.src}
      onError={() => setFailed(true)}
    />
  );
}

export function PersonalJournal({ items, onOpen, onAdd, onExit, extra, more }: Props) {
  const [tab, setTab] = useState<Tab>('기록');
  const [subject, setSubject] = useState<JournalItem['section']>();
  const [tone, setTone] = useState<string>();
  const [query, setQuery] = useState('');
  const [list, setList] = useState(false);
  const { pending, groups } = useTones(items);
  const current = groups.find((g) => g.label === tone);
  const total = groups.reduce((sum, g) => sum + g.ids.length, 0);
  const index = tab === '주제' && !subject;
  const title =
    tab === '주제' ? (subject ? subjects[subject] : 'Index') : tab === '검색' ? 'Search' : 'Palette';
  const words = query.toLowerCase().trim().split(/\s+/);
  const matchingIds = new Set((current ? [current] : groups).flatMap((g) => g.ids));
  const filtered = items.filter((item) => {
    if (tab === '검색')
      return words.every((word) =>
        [item.title, item.note, item.keywords, subjects[item.section]]
          .join(' ')
          .toLowerCase()
          .includes(word),
      );
    if (tab === '주제') return item.section === subject;
    if (tab === '팔레트') return matchingIds.has(item.id);
    return true;
  });
  const days = byDay(filtered);
  const first = days[0]?.date ?? new Date();
  const select = (next: Tab, label?: string) => {
    setTab(next);
    setSubject(undefined);
    setTone(label);
    setQuery('');
    if (window.scrollY) window.scrollTo(0, 0);
  };
  const strip = (
    <span className={styles.strip}>
      {groups.map((group) => (
        <button
          key={group.label}
          type="button"
          style={{ flex: group.ids.length }}
          aria-label={group.label + ' 계열 사진 ' + group.ids.length + '장 보기'}
          aria-pressed={tone === group.label}
          onClick={() => select('팔레트', tone === group.label ? undefined : group.label)}
        >
          {group.colors.map((c, j) => (
            <i key={j} style={{ backgroundColor: c }} />
          ))}
        </button>
      ))}
    </span>
  );
  const tile = (item: JournalItem) => (
    <button
      type="button"
      className={styles.tile}
      key={item.id}
      onClick={() => onOpen(item.id)}
      aria-label={item.title}
    >
      <span className={styles.frame}>
        <Thumb item={item} />
      </span>
      <span className={styles.caption}>
        <b>{item.title}</b>
        <small>{subjects[item.section]}</small>
      </span>
    </button>
  );
  const layout = (
    <button
      type="button"
      onClick={() => setList(!list)}
      aria-label={list ? '사진으로 보기' : '목록으로 보기'}
    >
      {list ? <Grid2X2 /> : <List />}
    </button>
  );
  return (
    <section className={styles.journal} data-dark={index} aria-label="내 보관함">
      <div className={styles.inner}>
        <header className={styles.top}>
          <button className={styles.wordmark} onClick={() => select('기록')}>
            scrave
          </button>
          <div>
            {extra}
            {onExit && (
              <button className={styles.exit} onClick={onExit}>
                기존 보기
              </button>
            )}
            <button aria-label="검색" onClick={() => select('검색')}>
              <Search />
            </button>
            <button aria-label="추가" onClick={onAdd}>
              <Plus />
            </button>
          </div>
        </header>
        <nav className={styles.nav} aria-label="보관함 둘러보기">
          {tabs.map((t) => (
            <button key={t} onClick={() => select(t)} aria-pressed={tab === t}>
              {t}
            </button>
          ))}
        </nav>
        {tab === '기록' ? (
          <>
            <div className={styles.title}>
              <h1>{month.format(first)}</h1>
              <span>{first.getFullYear()}</span>
            </div>
            <div className={styles.summary}>
              <button onClick={() => select('팔레트')}>
                <span>
                  내 팔레트{' '}
                  <small>
                    {pending ? '색을 모으고 있어요' : total ? total + '장' : '사진을 저장하면 색이 모여요'}
                  </small>
                </span>
              </button>
              {total > 0 && strip}
              <button aria-label="전체 팔레트" onClick={() => select('팔레트')}>
                <ArrowUpRight />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={styles.title}>
              <h1 className={subject ? styles.korean : undefined}>{title}</h1>
              {subject ? (
                <button onClick={() => setSubject(undefined)}>
                  <ArrowLeft /> 주제
                </button>
              ) : (
                <span>{tab === '팔레트' ? total + '장' : '전체 ' + items.length + '개'}</span>
              )}
            </div>
            {tab === '검색' && (
              <div className={styles.input}>
                <Search />
                <input
                  type="search"
                  aria-label="자료 검색"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="제목, 메모, 주제로 찾기"
                  autoFocus
                />
              </div>
            )}
            {index && (
              <div className={styles.index}>
                {sections.map((id, i) => {
                  const group = items.filter((x) => x.section === id);
                  const cover = group.find((x) => x.src);
                  return (
                    <button
                      key={id}
                      onClick={() => setSubject(id)}
                      aria-label={subjects[id] + ' ' + group.length + '개'}
                    >
                      <span className={styles.block}>
                        <span>
                          {subjects[id]} <sup>{group.length}</sup>
                        </span>
                        <ArrowUpRight />
                        <i>{pad(i + 1)}</i>
                      </span>
                      <span className={styles.band}>
                        {cover ? (
                          <Thumb item={cover} />
                        ) : (
                          <span>{group.length ? '저장한 글 보기' : '아직 비어 있어요'}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {tab === '팔레트' &&
              (total ? (
                <div className={styles.palette}>
                  {strip}
                  <p>{paletteSummary(items, current ?? groups[0])}</p>
                  <div className={styles.swatches}>
                    {groups.map((g) => (
                      <button
                        key={g.label}
                        aria-pressed={tone === g.label}
                        onClick={() => setTone(current === g ? undefined : g.label)}
                      >
                        <i style={{ background: g.colors[0] }} />
                        {g.label} <small>{g.ids.length}</small>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className={styles.empty}>
                  {pending
                    ? '사진에서 색을 모으고 있어요.'
                    : items.some((x) => x.src)
                      ? '사진에서 색을 읽지 못했어요. 원본은 기록에서 볼 수 있어요.'
                      : '사진을 저장하면 이곳에 색이 모여요.'}
                </p>
              ))}
          </>
        )}
        {!index && filtered.length > 0 && (
          <>
            <div className={styles.tools}>
              {current ? (
                <button onClick={() => setTone(undefined)}>
                  {current.label} · {filtered.length}장 <X />
                </button>
              ) : (
                <span>
                  {tab === '기록' ? '저장한 자료' : tab === '검색' ? '검색 결과' : '모아보기'}{' '}
                  {filtered.length}개
                </span>
              )}
              {layout}
            </div>
            {days.map(({ date, entries }, i) => {
              const previous = days[i - 1]?.date;
              const changed = previous
                ? previous.getMonth() !== date.getMonth() || previous.getFullYear() !== date.getFullYear()
                : tab !== '기록';
              return (
                <div key={date.toDateString()}>
                  {changed && (
                    <h2 className={styles.month}>
                      {month.format(date)} <small>{date.getFullYear()}</small>
                    </h2>
                  )}
                  <div className={styles.day}>
                    <div className={styles.date}>
                      <b>{pad(date.getDate())}</b>
                      <small>{weekday.format(date)}</small>
                    </div>
                    <div className={styles.photos} data-list={list} data-even={i % 2 === 1}>
                      {entries.map(tile)}
                    </div>
                  </div>
                </div>
              );
            })}
          </>
        )}
        {!index && !filtered.length && tab !== '팔레트' && (
          <div className={styles.empty}>
            {tab === '검색' ? (
              '검색어와 일치하는 자료가 없어요.'
            ) : (
              <button onClick={onAdd}>
                사진을 추가해 보세요 <ChevronRight />
              </button>
            )}
          </div>
        )}
        {more && (
          <div className={styles.pageInfo}>
            <small>불러온 자료 {items.length}개를 기준으로 보여드려요.</small>
            {more}
          </div>
        )}
      </div>
    </section>
  );
}
