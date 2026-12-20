'use client';
import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  List,
  AlignLeft,
  Search,
  Plus,
  Grid2X2,
  Grid3X3,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { photoMatch } from '@/lib/journal-ocr';
import { sampleImage, groupTones, type Tone } from '@/lib/journal-palette';
import { toRow, domain, number, searchJournal, type JournalItem, type Row } from '@/lib/journal-entry';
import {
  APP_NAME_KO,
  ARCHIVE_SECTIONS,
  ARCHIVE_SECTION_GUIDE,
  FIRST_SAVE_PROMPT,
  ACCOUNT_PLAN_LINE,
  TASTE_LINE,
  FREE_PLAN_LINE,
  getPlaceStatus,
  PLACE_STATUS_LABELS,
  isEventEnded,
  type CaptureItem,
} from '@scrave/shared';
import { JournalCompose } from './JournalCompose';
import { PlaceListTools } from './PlaceListTools';
import './journal.css';

const sections = (['places', 'questions', 'shopping', 'travel'] as const).map((key) =>
  ARCHIVE_SECTIONS.find((section) => section.id === key)!,
);

const tabs = { home: '기록', topics: '주제', mood: '무드', palette: '팔레트' };
export type { JournalItem } from '@/lib/journal-entry';
const kinds = ['전체', '사진', '글', '링크'] as const;
const papers = ['#c2cdb9', '#c0ceba', '#e1c28f', '#c9c5d6', '#adc6d4'];
type Props = {
  items: JournalItem[];
  remaining?: number;
  blockedReason?: string;
  onOpen: (id: string) => void;
  onAdd: () => void;
  onExit?: () => void;
  extra?: ReactNode;
  more?: ReactNode;
  account?: string;
  save?: React.ComponentProps<typeof JournalCompose>['save'];
  edit?: React.ComponentProps<typeof JournalCompose>['edit'];
  remove?: (id: number) => Promise<boolean>;
};
function useColors(key: string, images: Row[], enabled: boolean) {
  const [tones, set] = useState<Record<string, Tone>>({});
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const pending = images.slice();
    const next: Record<string, Tone> = {};
    async function read() {
      while (live && pending.length) {
        const r = pending.shift()!;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = r.photo!;
        try {
          await img.decode();
          if (!live) return;
          const t = sampleImage(img);
          if (t) next[r.id] = t;
        } catch {
          /* Keep the original available without assigning a guessed color. */
        }
      }
    }
    void Promise.all(Array.from({ length: 3 }, read)).then(() => {
      if (live) set(next);
    });
    return () => {
      live = false;
    };
  }, [key, enabled]);
  return tones;
}
export function PersonalJournal({
  items,
  remaining,
  blockedReason,
  onAdd: externalAdd,
  onOpen,
  onExit,
  more,
  extra,
  account,
  save,
  edit,
  remove,
}: Props) {
  const trashKey = 'scrave.journal.trash.' + account;
  const [trash, move] = useState<string[]>([]);
  useEffect(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(trashKey) || '[]');
      move(Array.isArray(ids) ? ids : []);
    } catch {
      move([]);
    }
  }, [trashKey]);
  const removed = items.filter((r) => trash.includes(r.id));
  const rows = useMemo(() => items.filter((r) => !trash.includes(r.id)).map(toRow), [items, trash]);
  function changeTrash(next: string[]) {
    try {
      localStorage.setItem(trashKey, JSON.stringify(next));
      move(next);
      visit('home');
    } catch {
      report('이 기기에서 휴지통을 열지 못했어요. 저장 공간을 확인해 주세요.');
    }
  }
  async function erase(r: JournalItem) {
    if (!remove || !window.confirm('계정에서 이 기록과 저장한 사진을 삭제할까요? 삭제하면 복구할 수 없어요.'))
      return;
    if (await remove(Number(r.id))) changeTrash(trash.filter((x) => x !== r.id));
    else report('삭제하지 못했어요. 다시 시도해 주세요.');
  }
  function bin() {
    return (
      <>
        {section('Trash', removed.length + '개')}
        <p>이 브라우저에서 숨긴 기록이에요. 다른 기기와 기존 보기에서는 그대로 보여요.</p>
        {removed.map((r) => (
          <div key={r.id} className="detailLine">
            <strong>{r.title}</strong>
            <button onClick={() => changeTrash(trash.filter((v) => v !== r.id))}>복구</button>
            <button onClick={() => erase(r)}>계정에서 삭제</button>
          </div>
        ))}
      </>
    );
  }
  const pictures = rows.filter((r) => r.photo);
  const [name, set] = useState('home'),
    [id, identify] = useState(''),
    [only, select] = useState('');
  const [compact, setCompact] = useState(false),
    [starred, favorites] = useState(false);
  const [keyword, query] = useState(''),
    [kind, filterKind] = useState<(typeof kinds)[number]>('전체');
  const [shade, tone] = useState(''),
    [styled, matchTone] = useState(true),
    [plain, photosOnly] = useState(true);
  const [wide, setWide] = useState(false);
  const [offset, rotate] = useState(0);
  const sheet = React.useRef<HTMLDialogElement>(null);
  const [detail, show] = useState<string>(),
    [writing, composeNew] = useState(false),
    [notice, report] = useState('');
  const key = 'scrave.readLater.' + (account || 'guest');
  const [stars, remember] = useState<string[]>([]);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      remember(Array.isArray(stored) ? stored : []);
    } catch {
      remember([]);
    }
  }, [key]);
  const saved = (r: Row) => stars.includes(r.id);
  function mark(r: Row) {
    const next = saved(r) ? stars.filter((v) => v !== r.id) : [...stars, r.id];
    try {
      localStorage.setItem(key, JSON.stringify(next));
      remember(next);
    } catch {
      report('이 브라우저에 책갈피를 저장할 수 없어요.');
    }
  }
  const colors = useColors(
    pictures.map((x) => x.id + x.photo).join('|'),
    pictures,
    name === 'palette' || name === 'mood' || name === 'home',
  );
  const grouped = [...new Set(rows.map((r) => r.topic))];
  const linkRows = rows.filter((r) => r.url),
    quotes = rows.filter((r) => r.quote);
  const tint = (topic: string) => papers[grouped.indexOf(topic) % papers.length] || papers[0];
  function visit(next: string, subject = '') {
    set(next);
    identify(subject);
    select('');
    tone('');
    rotate(0);
    favorites(false);
    show(undefined);
    composeNew(false);
    report('');
    if (next === 'search') {
      query('');
      filterKind('전체');
    }
  }
  const [draftNumber, nextDraft] = useState(0);
  function onAdd() {
    if (save) {
      if (writing && detail) nextDraft((n) => n + 1);
      composeNew(true);
      show(undefined);
      report('');
    } else externalAdd();
  }
  function view(r: Row) {
    if (r.capture) show(r.id);
    else onOpen(r.id);
  }
  const active = rows.find((r) => r.id === detail);
  const activeSection = sections.find((s) => s.id === active?.section);
  useEffect(() => {
    const dialog = sheet.current;
    if (!dialog) return;
    if (writing && !active) {
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute('open', '');
    } else dialog.close?.();
  }, [writing, active]);
  const back = () => {
    report('');
    if (detail) show(undefined);
    else if (writing) composeNew(false);
    else visit(['topic', 'section'].includes(name) ? 'topics' : 'home');
  };
  const tab = ['topic', 'section'].includes(name)
    ? 'topics'
    : ['quotes', 'links'].includes(name)
      ? 'home'
      : name;
  const dark = !active && ['topics', 'quotes'].includes(name);
  const current = !!active;
  const goBack = current || !Object.hasOwn(tabs, name);
  const scroll = React.useRef(0);
  useEffect(() => {
    if (current) {
      scroll.current = window.scrollY;
      if (scroll.current) window.scrollTo({ top: 0, behavior: 'instant' });
      return () => {
        if (scroll.current !== window.scrollY) window.scrollTo({ top: scroll.current, behavior: 'instant' });
      };
    }
  }, [current]);
  const section = (title: string, side: string) => (
    <div className="title">
      <h1>{title}</h1>
      <span>{side}</span>
    </div>
  );
  const flag = (r: Row) => (
    <button
      className={'flag ' + (saved(r) ? 'hot' : '')}
      aria-label={saved(r) ? '다시 보기 해제' : '다시 보기 추가'}
      aria-pressed={saved(r)}
      onClick={() => mark(r)}
    >
      <Bookmark size={16} fill={saved(r) ? 'currentColor' : 'none'} />
    </button>
  );
  function hit(s: string, q: string) {
    const at = q ? s.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (at < 0) return s;
    return (
      <>
        {at > 40 ? '…' + s.slice(at - 26, at) : s.slice(0, at)}
        <mark>{s.slice(at, at + q.length)}</mark>
        {s.slice(at + q.length)}
      </>
    );
  }
  function entry(r: Row, brief = false, q = '') {
    const photoHit = photoMatch(r.capture?.extractedText, q, r.title);
    const info = r.url ? domain(r) : r.source,
      match = q && [r.text, r.url, r.topic, r.source].find((x) => x?.toLowerCase().includes(q.toLowerCase())),
      space = q && r.capture?.spaceFeatures?.find((x) => x.toLowerCase().includes(q.toLowerCase())),
      ended = !!r.capture && isEventEnded(r.capture, new Date());
    return (
      <article
        key={r.id}
        data-ended={ended || undefined}
        style={ended ? { opacity: 0.5 } : undefined}
        className={'entry ' + (r.photo ? 'thumb ' : '') + (brief ? 'brief' : '')}
      >
        <button className="read" aria-label={r.title} onClick={() => view(r)}>
          {r.photo && <img alt={r.title} data-kind="photo" src={r.photo} />}
          <small>
            <i style={{ background: tint(r.topic) }} />
            {hit(info, q)}
            {name === 'section' &&
              id === 'places' &&
              r.capture &&
              Array.from(new Set(r.capture.places.map((p) => getPlaceStatus(p, new Date())))).map(
                (status) => <span key={status}>{PLACE_STATUS_LABELS[status]}</span>,
              )}
            <span>·</span>
            {r.topic}
            {ended && <span>· 기간 끝남</span>}
            {r.url && <ArrowUpRight size={13} />}
          </small>
          <strong>{hit(r.title, q)}</strong>
          {photoHit ? (
            <span className="preview">{hit(photoHit.line, photoHit.term)}</span>
          ) : match ? (
            <span className="preview">{hit(match, q)}</span>
          ) : space ? (
            <span className="preview">사진 속 공간 · {hit(space, q)}</span>
          ) : !brief && r.text && r.title !== r.text ? (
            <span className="preview">{r.text}</span>
          ) : null}
        </button>
        {flag(r)}
      </article>
    );
  }
  function quote(r: Row, lead = false, i = 0) {
    return (
      <article
        key={r.id}
        style={{ '--paper': tint(r.topic) } as React.CSSProperties}
        className={lead ? 'feature' : 'slip paper' + (i % 6)}
      >
        <button className="quote" onClick={() => view(r)}>
          <b>“</b>
          <span className="words">{r.text}</span>
          <small>
            {lead ? '내 문장' : r.topic}
            <span>{lead ? <ArrowUpRight size={16} /> : r.day.slice(5).replace('-', '.')}</span>
          </small>
        </button>
      </article>
    );
  }
  const empty = (label: string) => (
    <div className="empty">
      <p>{label}</p>
      <button onClick={() => onAdd()}>
        기록 추가하기 <Plus size={16} />
      </button>
    </div>
  );
  function shot(r: Row) {
    return (
      <article
        key={r.id}
        className="photo"
        data-ended={(r.capture && isEventEnded(r.capture, new Date())) || undefined}
      >
        <button className="shot" aria-label={r.title} onClick={() => view(r)}>
          <img data-kind="photo" src={r.photo} alt={r.title} />
          <span>{r.title}</span>
          <small>
            {r.topic}
            {r.capture && isEventEnded(r.capture, new Date()) && ' · 기간 끝남'}
          </small>
        </button>
      </article>
    );
  }
  function compose(rr: Row[], simple = false) {
    const result = [];
    for (let i = 0; i < rr.length; i++) {
      const r = rr[i],
        n = rr[i + 1];
      if (simple) {
        result.push(entry(r, true));
        continue;
      }
      const tile = (x: Row) => (x.photo ? shot(x) : quote(x, true));
      const canPair = (x: Row | undefined) => x?.photo || (x?.quote && x.text.length <= 46);
      if (canPair(r) && canPair(n) && (r.photo || n.photo)) {
        result.push(
          <div className="pair" key={r.id}>
            {tile(r)}
            {tile(n)}
          </div>,
        );
        i++;
      } else if (r.photo && n && !n.photo && !n.quote && !n.url) {
        result.push(
          <div className="memoPair" key={r.id}>
            {shot(r)}
            {entry(n)}
          </div>,
        );
        i++;
      } else if (r.photo || r.quote) {
        result.push(tile(r));
      } else result.push(entry(r, !!r.url));
    }
    return result;
  }
  function journal() {
    const rr = starred ? rows.filter(saved) : rows;
    const days = [...new Set(rr.map((x) => x.day))];
    const mo = (d: string) => new Date(d + 'T12:00:00').toLocaleString('en-US', { month: 'long' });
    const now = days[0] || new Date().toLocaleDateString('sv-SE');
    return (
      <>
        {section(mo(now), now.slice(0, 4))}
        {pictures.some((p) => colors[p.id]) && (
          <button className="paletteShortcut" aria-label="내 팔레트" onClick={() => visit('palette')}>
            내 팔레트
            <span>
              {pictures.map((p) => colors[p.id] && <i key={p.id} style={{ background: colors[p.id].hex }} />)}
            </span>
            <ArrowUpRight size={15} />
          </button>
        )}
        <div className="bar">
          <button className={!starred ? 'sel' : ''} onClick={() => favorites(false)}>
            <span>전체</span> {rows.length}
          </button>
          <button onClick={() => visit('quotes')}>
            <span>문장</span> {quotes.length}
          </button>
          <button onClick={() => visit('links')}>
            <span>링크</span> {linkRows.length}
          </button>
          <button
            className={'end ' + (starred ? 'hot' : '')}
            aria-label="다시 보기"
            aria-pressed={starred}
            onClick={() => favorites(!starred)}
          >
            <Bookmark size={16} fill={starred ? 'currentColor' : 'none'} />
          </button>
          <button
            className="density"
            aria-label={compact ? '자세히 보기' : '간단히 보기'}
            onClick={() => setCompact(!compact)}
          >
            {compact ? <AlignLeft size={19} /> : <List size={19} />}
          </button>
        </div>
        {!rr.length &&
          (starred ? (
            empty('책갈피를 누른 기록이 여기에 모여요.')
          ) : (
            <section className="firstRecord">
              <small>{APP_NAME_KO}</small>
              <h2>{FIRST_SAVE_PROMPT}</h2>
              <p>
                {account
                  ? '사진에서 캡처를 고르거나 링크와 메모를 남겨 보세요. 저장한 기록은 주제별로 모이고, 기억나는 말로 찾을 수 있어요.'
                  : '스크린샷을 올리거나 붙여 넣어 보세요.'}
              </p>
              <button onClick={onAdd}>
                첫 기록 남기기 <ArrowUpRight size={16} />
              </button>
              <small>{account ? ACCOUNT_PLAN_LINE : FREE_PLAN_LINE}</small>
            </section>
          ))}
        {days.map((d, i) => (
          <React.Fragment key={d}>
            {i > 0 && days[i - 1].slice(0, 7) !== d.slice(0, 7) && section(mo(d), d.slice(0, 4))}
            <section className="day" data-day={d}>
              <aside className={i === 0 ? 'today' : ''}>
                <b>{d.slice(-2)}</b>
                <small>{new Date(d + 'T12:00:00').toLocaleString('ko-KR', { weekday: 'short' })}</small>
              </aside>
              <div className="bookBlock">
                {compose(
                  rr.filter((x) => x.day === d),
                  compact,
                )}
              </div>
            </section>
          </React.Fragment>
        ))}
      </>
    );
  }
  function index() {
    return (
      <>
        {section('Index', '전체 ' + rows.length)}
        <div className="bookcase">
          {sections.map(({ id: key, label }, i) => {
            const group = rows.filter((r) => r.section === key);
            const cover = group.find((r) => r.photo);
            return (
              <button
                className="volume"
                key={key}
                data-section={key}
                aria-label={label + ' ' + group.length + '개'}
                onClick={() => visit('section', key)}
              >
                <span>
                  <strong>
                    {label} <sup>{group.length}</sup>
                  </strong>
                  <ArrowUpRight size={15} />
                </span>
                <b>{number(i + 1)}</b>
                {cover ? (
                  <img alt="" src={cover.photo} />
                ) : (
                  <span className="sampleText">{group[0]?.title}</span>
                )}
              </button>
            );
          })}
        </div>
        <details className="topicList">
          <summary>
            주제별로 더 보기 <ChevronDown size={16} />
          </summary>
          {grouped.map((g) => {
            const count = rows.filter((x) => x.topic === g).length;
            return (
              <button key={g} aria-label={g + ' ' + count + '개'} onClick={() => visit('topic', g)}>
                {g}
                <small>{count}</small>
              </button>
            );
          })}
          <p>{ARCHIVE_SECTION_GUIDE}</p>
        </details>
      </>
    );
  }
  function archiveSection() {
    const selected = sections.find((s) => s.id === id)!;
    const records = rows.filter((r) => r.section === id);
    const saved = records.flatMap((r) =>
      r.capture && r.capture.userId === account && r.capture.id > 0 ? [r.capture] : [],
    );
    return (
      <section className="archiveGroup">
        <h2>
          {selected.label} <small>{records.length}개</small>
        </h2>
        {id === 'places' && account && saved.length > 0 && (
          <>
            <PlaceListTools captures={saved} />
            <a className="mapLink" href="/map">
              지도에서 보기 <ArrowUpRight size={16} />
            </a>
          </>
        )}
        {records.length ? records.map((r) => entry(r)) : empty('이곳에 모인 기록이 아직 없어요.')}
      </section>
    );
  }
  function filter() {
    return (
      <div className="filter">
        <select aria-label="주제 선택" value={only} onChange={(e) => select(e.target.value)}>
          <option value="">전체 주제</option>
          {grouped.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <ChevronDown size={15} />
      </div>
    );
  }
  function sentences() {
    const rr = quotes.filter((r) => !only || r.topic === only);
    return (
      <>
        {section('Lines', rr.length + '개 문장')}
        <div className="bar">
          {filter()}
          <small className="end">저장한 순서</small>
        </div>
        {rr.length ? (
          <div className="journalGrid">{rr.map((r, i) => quote(r, false, i))}</div>
        ) : (
          empty('글을 저장할 때 ‘문장 모음에 넣기’를 고르면 여기에 모여요.')
        )}
      </>
    );
  }
  function links() {
    const rr = linkRows.filter((x) => (!only || x.topic === only) && (!starred || saved(x)));
    return (
      <>
        {section('Links', rr.length + '개 링크')}
        <div className="bar">
          {filter()}
          <button
            className={'end ' + (starred ? 'sel' : '')}
            aria-pressed={starred}
            onClick={() => favorites(!starred)}
          >
            <Bookmark size={14} fill={starred ? 'currentColor' : 'none'} /> 다시 보기
          </button>
        </div>
        {rr.length ? (
          <div className="links">
            {rr.map((r, i) => (
              <article className="entry" key={r.id}>
                <b>{number(i + 1)}</b>
                <button className="read" aria-label={r.title} onClick={() => view(r)}>
                  <small>
                    <i style={{ background: tint(r.topic) }} />
                    {domain(r)}
                    <ArrowUpRight size={13} />
                  </small>
                  <strong>{r.title}</strong>
                  <small>
                    {r.topic}　·　{r.day.slice(5).replace('-', '.')}
                  </small>
                </button>
                {flag(r)}
              </article>
            ))}
          </div>
        ) : (
          empty('이 조건에 맞는 링크가 없어요.')
        )}
      </>
    );
  }
  function group() {
    const rr = rows.filter((r) => r.topic === id);
    return (
      <>
        <div className="topic" style={{ background: tint(id) }}>
          <small>{'Notes'}</small>
          <h2>{id}</h2>
          <small>
            사진 {rr.filter((r) => r.photo).length}　 글{' '}
            {rr.filter((r) => !r.url && !r.quote && !r.photo).length}　 문장{' '}
            {rr.filter((r) => r.quote).length}　 링크 {rr.filter((r) => r.url).length}
          </small>
        </div>
        <div className="bookBlock topicFeed">{compose(rr)}</div>
      </>
    );
  }

  function mood() {
    const pics = pictures
      .filter((x) => !only || x.topic === only)
      .sort(
        (a, b) =>
          a.topic.localeCompare(b.topic) || (colors[a.id]?.hex || '').localeCompare(colors[b.id]?.hex || ''),
      );
    const words = plain && pics.length ? [] : quotes.filter((r) => !only || r.topic === only);
    const wall: ReactNode[] = [];
    for (const p of pics) {
      wall.push(
        <button key={p.id} className="panel" onClick={() => view(p)}>
          <img
            alt={p.title}
            src={p.photo}
            style={styled ? { filter: 'saturate(.92) contrast(.98)' } : undefined}
          />
        </button>,
      );
      const i = words.findIndex((w) => w.topic === p.topic);
      if (i >= 0) wall.push(quote(words.splice(i, 1)[0], true));
    }
    wall.push(...words.map((w) => quote(w, true)));
    return (
      <>
        {section('Mood', '사진 ' + pics.length + '장')}
        <div className="bar moodTools">
          <button aria-pressed={styled} onClick={() => matchTone(!styled)}>
            <SlidersHorizontal size={17} />
            {styled ? '톤 맞춤' : '원본 색'}
          </button>
          {quotes.length > 0 && (
            <button aria-pressed={!plain} onClick={() => photosOnly(!plain)}>
              {plain ? '문장 함께' : '사진만'}
            </button>
          )}
          <button
            className="end"
            aria-label={wide ? '세 칸으로 보기' : '두 칸으로 보기'}
            onClick={() => setWide(!wide)}
          >
            {wide ? <Grid3X3 size={18} /> : <Grid2X2 size={18} />}
          </button>
        </div>
        {wall.length ? (
          <div className={wide || !plain || !pics.length ? 'wall' : 'wall three'}>{wall}</div>
        ) : (
          empty('사진과 마음에 남은 문장을 함께 볼 수 있어요.')
        )}
        {pictures.length > 0 && filter()}
      </>
    );
  }
  function palette() {
    const groups = groupTones(pictures.map((p) => ({ id: p.id, tone: colors[p.id] || null })));
    const selected = groups.find((g) => g.label === shade);
    const matches = selected ? pictures.filter((p) => colors[p.id]?.label === shade) : pictures;
    const start = offset % (matches.length || 1);
    function choose(label: string) {
      tone(label === shade ? '' : label);
      rotate(0);
    }
    return (
      <>
        {section('Palette', '사진 ' + pictures.length + '장')}
        {!pictures.length ? (
          empty('사진을 저장하면 사진 속 색이 모여 내 팔레트가 돼요.')
        ) : (
          <>
            {groups.length > 0 && (
              <div className="swatches" role="group" aria-label="색으로 찾기">
                {groups.map((g) => (
                  <button
                    key={g.label}
                    aria-label={g.label + ' 계열'}
                    title={g.label}
                    aria-pressed={selected === g}
                    onClick={() => choose(g.label)}
                    style={{ flexGrow: g.ids.length }}
                  >
                    {g.colors.map((hex, i) => (
                      <span key={i} style={{ background: hex }} />
                    ))}
                  </button>
                ))}
              </div>
            )}
            <div className="albumBar">
              <span aria-live="polite">{selected ? selected.label + ' 계열' : TASTE_LINE}</span>
              {selected && (
                <button className="clear" onClick={() => choose('')}>
                  전체 보기
                </button>
              )}
              {matches.length > 1 && (
                <>
                  <button
                    aria-label="이전 사진"
                    onClick={() => rotate((start + matches.length - 1) % matches.length)}
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <button aria-label="다음 사진" onClick={() => rotate((start + 1) % matches.length)}>
                    <ArrowRight size={18} />
                  </button>
                </>
              )}
            </div>
            <div className="samples">
              {[...matches.slice(start), ...matches.slice(0, start)].map((p) => (
                <button key={p.id} aria-label={p.title} onClick={() => view(p)}>
                  <img alt="" src={p.photo} />
                  <span>
                    {colors[p.id] && <i style={{ background: colors[p.id].hex }} />}
                    {p.title}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </>
    );
  }
  function search() {
    const s = keyword.trim();
    const rr = rows.filter(
      (r) =>
        (kind === '전체' ||
          (kind === '사진' ? r.photo : kind === '링크' ? r.url : (!r.photo && !r.url) || r.quote)) &&
        ((r.capture && searchJournal(r.capture, s)) ||
          s
            .toLowerCase()
            .split(/\s+/)
            .every((q) =>
              [r.title, r.text, r.topic, r.url, r.source, r.keywords].join(' ').toLowerCase().includes(q),
            )),
    );
    return (
      <>
        {section('Search', rr.length + '개')}
        <input
          autoFocus
          type="search"
          aria-label="검색어"
          placeholder="기억나는 단어나 앱 이름으로 찾기"
          value={keyword}
          onChange={(e) => query(e.target.value)}
        />
        <div className="kinds" role="radiogroup" aria-label="검색 범위">
          {kinds.map((k) => (
            <button key={k} role="radio" aria-checked={kind === k} onClick={() => filterKind(k)}>
              {k}
            </button>
          ))}
        </div>
        <div className="resultsRule" />
        {rr.length ? (
          rr.map((r) => entry(r, true, s))
        ) : (
          <div className="empty">
            다른 단어로 찾거나 주제로 둘러보세요.
            <button onClick={() => visit('search')}>검색 초기화</button>
            <button onClick={() => visit('topics')}>주제 보기</button>
          </div>
        )}
      </>
    );
  }
  return (
    <div className={'scraveBook' + (dark ? ' night' : '')}>
      <header>
        {goBack && (
          <button onClick={back} aria-label="뒤로">
            <ArrowLeft size={20} />
          </button>
        )}
        <button className="logo" onClick={() => visit('home')}>
          scrave
        </button>
        <button className="mode" onClick={onExit} aria-label="기존 보기">
          기존 보기
          <ChevronDown size={13} />
        </button>
        <button aria-label="검색" onClick={() => visit('search')}>
          <Search size={19} />
        </button>
        <button aria-label="추가" onClick={onAdd}>
          <Plus size={21} />
        </button>
      </header>
      <nav>
        {Object.entries(tabs).map(([k, t]) => (
          <button key={k} aria-current={!current && tab === k ? 'page' : undefined} onClick={() => visit(k)}>
            {t}
          </button>
        ))}
      </nav>
      {notice && <p role="status">{notice}</p>}
      {writing && (
        <dialog
          ref={sheet}
          className="saveSheet"
          aria-label="기록 추가"
          onCancel={(e) => {
            e.preventDefault();
            back();
          }}
        >
          <button className="sheetClose" aria-label="닫기" onClick={back}>
            <X size={19} />
          </button>
          <JournalCompose
            key={draftNumber}
            blockedReason={blockedReason}
            remaining={remaining}
            existing={rows.flatMap((r) =>
              r.capture && r.capture.userId === account && r.capture.id > 0 ? [r.capture] : [],
            )}
            save={save}
            edit={edit}
            topics={grouped}
            onInspect={(id) => {
              show(String(id));
              if (window.scrollY) window.scrollTo({ top: 0 });
            }}
            onSaved={(item, message) => {
              if (!item) visit('home');
              composeNew(false);
              show(item ? String(item.id) : undefined);
              report(message);
            }}
          />
        </dialog>
      )}
      {active ? (
        <JournalCompose
          trash={
            !writing && account && active.capture && active.capture.id > 0
              ? () => changeTrash([...trash, active.id])
              : undefined
          }
          key={active.id}
          save={save}
          edit={writing ? undefined : edit}
          remove={writing ? undefined : remove}
          item={active?.capture}
          photo={active?.photo}
          topics={grouped}
          sectionLink={
            !writing && activeSection
              ? { label: activeSection.label, open: () => visit('section', activeSection.id) }
              : undefined
          }
          onDetail={writing ? undefined : () => onOpen(active.id)}
          onResume={writing ? back : undefined}
          onSaved={(item, message) => {
            composeNew(false);
            show(item ? String(item.id) : undefined);
            report(message);
          }}
        />
      ) : (
        <>
          {(
            {
              home: journal,
              trash: bin,
              topics: index,
              topic: group,
              section: archiveSection,
              links,
              quotes: sentences,
              mood,
              palette,
              search,
            }[name] || journal
          )()}
          {more}
          {name === 'home' && (
            <>
              {extra}
              {account && process.env.NEXT_PUBLIC_VERCEL_ENV === 'preview' && (
                <a className="bookBatch" href="/settings/shortcut">아이폰 뒷면 탭으로 저장하기</a>
              )}
              {!!removed.length && (
                <button className="bookBatch" onClick={() => visit('trash')}>
                  이 기기 휴지통 · {removed.length}
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
