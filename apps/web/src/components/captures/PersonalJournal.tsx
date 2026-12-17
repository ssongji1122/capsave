'use client';
import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight, Bookmark, ChevronDown, List, AlignLeft, Search, Plus } from 'lucide-react';
import { sampleImage, groupTones, type Tone } from '@/lib/journal-palette';
import { toRow, domain, number, searchJournal, type JournalItem, type Row } from '@/lib/journal-entry';
import { isEventEnded, type CaptureItem } from '@scrave/shared';
import { JournalCompose } from './JournalCompose';
import './journal.css';

const tabs = { home: '기록', topics: '주제', mood: '무드', palette: '팔레트' };
export type { JournalItem } from '@/lib/journal-entry';
const kinds = ['전체', '사진', '글', '링크'] as const;
const papers = ['#c2cdb9', '#c0ceba', '#e1c28f', '#c9c5d6', '#adc6d4'];
type Props = {
  items: JournalItem[];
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
    [plain, photosOnly] = useState(false);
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
    name === 'palette' || name === 'mood',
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
  const back = () => {
    report('');
    if (detail) show(undefined);
    else if (writing) composeNew(false);
    else visit(name === 'topic' ? 'topics' : 'home');
  };
  const tab = name === 'topic' ? 'topics' : ['quotes', 'links'].includes(name) ? 'home' : name;
  const dark = !active && !writing && ['topics', 'quotes', 'mood'].includes(name);
  const current = active || writing;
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
  }, [!!current]);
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
    const info = r.url ? domain(r) : r.source,
      match = q && [r.text, r.url, r.topic, r.source].find((x) => x?.toLowerCase().includes(q.toLowerCase())),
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
            <span>·</span>
            {r.topic}
            {ended && <span>· 기간 끝남</span>}
            {r.url && <ArrowUpRight size={13} />}
          </small>
          <strong>{hit(r.title, q)}</strong>
          {match ? (
            <span className="preview">{hit(match, q)}</span>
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
      <article key={r.id} className="photo">
        <button className="shot" aria-label={r.title} onClick={() => view(r)}>
          <img data-kind="photo" src={r.photo} alt={r.title} />
          <span>{r.title}</span>
          <small>{r.source}</small>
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
          empty(starred ? '책갈피를 누른 기록이 여기에 모여요.' : '처음 남기고 싶은 글이 있나요?')}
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
        {section('Index', grouped.length + '개 주제')}

        <div className="bookcase">
          {grouped.map((g, i) => {
            const group = rows.filter((x) => x.topic === g),
              hero = group.find((x) => x.photo);
            return (
              <button
                className="volume"
                aria-label={g + ' ' + group.length + '개'}
                key={g}
                style={{ background: tint(g) }}
                onClick={() => visit('topic', g)}
              >
                <span>
                  <strong>{g}</strong>
                  <small>{group.length}</small>
                </span>
                <b>{number(i + 1)}</b>
                {hero ? (
                  <img data-kind="photo" alt={hero.title} src={hero.photo} />
                ) : (
                  <span className="sampleText">{group[0].title}</span>
                )}
              </button>
            );
          })}
        </div>
        {!grouped.length && empty('주제별로 글과 링크를 모아 볼 수 있어요.')}
      </>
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
          empty('마음에 남은 한 문장을 적어 보세요.')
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
    const words = plain ? [] : quotes.filter((r) => !only || r.topic === only);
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
        {section('Mood', wall.length + '개 기록')}
        <div className="bar">
          {filter()}
          <button className="end" aria-pressed={plain} onClick={() => photosOnly(!plain)}>
            {plain ? '같이 보기' : '사진만'}
          </button>
          <button className={!styled ? 'sel' : ''} onClick={() => matchTone(false)}>
            원본
          </button>
          <button className={styled ? 'sel' : ''} onClick={() => matchTone(true)}>
            톤 맞춤
          </button>
        </div>
        {wall.length ? <div className="wall">{wall}</div> : empty('사진이나 문장을 모아 보세요.')}
      </>
    );
  }
  function palette() {
    const groups = groupTones(pictures.map((p) => ({ id: p.id, tone: colors[p.id] || null })));
    const matches = pictures.filter((p) => colors[p.id] && (!shade || colors[p.id].label === shade));
    return (
      <>
        {section('Palette', pictures.length + '장')}
        {!pictures.length ? (
          empty('사진을 저장하면 색이 모여요.')
        ) : (
          <>
            <div className="swatches">
              {groups.map((g) => (
                <button
                  key={g.label}
                  aria-label={g.label + ' 계열'}
                  aria-pressed={g.label === shade}
                  onClick={() => tone(shade === g.label ? '' : g.label)}
                  style={{ flex: Math.sqrt(g.ids.length) }}
                >
                  {g.colors.map((hex, i) => (
                    <span key={i} style={{ background: hex }} />
                  ))}
                </button>
              ))}
            </div>
            <div className="chips">
              {groups.map((g) => (
                <button
                  key={g.label}
                  aria-pressed={g.label === shade}
                  onClick={() => tone(shade === g.label ? '' : g.label)}
                >
                  <i style={{ background: g.colors[0] }} />
                  {g.label} {g.ids.length}
                </button>
              ))}
            </div>
            <small>
              {groups.length
                ? '사진마다 원본에서 한 가지 색을 모았어요.'
                : '색을 읽을 수 있는 사진을 찾고 있어요.'}
            </small>
            <div className="samples">
              {matches.map((p) => (
                <button key={p.id} onClick={() => view(p)}>
                  <img alt={p.title} src={p.photo} />
                  <span style={{ borderBottom: '12px solid ' + colors[p.id].hex }}>
                    {colors[p.id].label}
                    <span>{colors[p.id].hex.toUpperCase()}</span>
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
          placeholder="제목, 메모, 장소, 출처 검색"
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
            다른 단어로 찾아보세요.<button onClick={() => visit('search')}>검색 초기화</button>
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
        <div hidden={!!active}>
          <JournalCompose
            key={draftNumber}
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
        </div>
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
          onDetail={writing ? undefined : () => onOpen(active.id)}
          onResume={writing ? back : undefined}
          onSaved={(item, message) => {
            composeNew(false);
            show(item ? String(item.id) : undefined);
            report(message);
          }}
        />
      ) : writing ? null : (
        <>
          {(
            {
              home: journal,
              trash: bin,
              topics: index,
              topic: group,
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
