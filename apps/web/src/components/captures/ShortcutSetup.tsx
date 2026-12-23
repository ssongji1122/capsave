'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  beginShortcutPairing,
  consumeShortcutPairing,
  type shortcutConnection,
} from '@/lib/shortcut-connection';
import '@/app/welcome.css';

type Props = {
  api: ReturnType<typeof shortcutConnection>;
  template?: string;
};

export function ShortcutSetup({ api, template }: Props) {
  const [expires, setExpires] = useState<string | null>();
  const [paired, setPaired] = useState(false);
  const [added, setAdded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, confirm] = useState(false);
  const [error, report] = useState('');
  const [retry, reload] = useState(0);
  useEffect(() => {
    let live = true;
    let saving = false;
    let request = 0;
    async function check() {
      if (saving) return;
      const current = ++request;
      try {
        const value = await api.status();
        if (!live || current !== request) return;
        const fragment = window.location.hash;
        if (fragment === '#start' || fragment.startsWith('#scrave=')) {
          history.replaceState(history.state, '', location.pathname + location.search);
          setAdded(true);
          if (fragment !== '#start') {
            const hash = consumeShortcutPairing(api.accountId, fragment);
            if (!value && !hash) report('연결을 시작한 브라우저에서 다시 눌러 주세요.');
            if (!value && hash) {
              saving = true;
              const end = await api.connect(hash);
              if (live) {
                setPaired(true);
                setExpires(end);
                report('');
              }
              saving = false;
              return;
            }
          }
        }
        setExpires(value);
      } catch {
        if (live && current === request) report('연결 상태를 확인하지 못했어요.');
      }
    }
    function visible() {
      if (document.visibilityState === 'visible') void check();
    }
    void check();
    window.addEventListener('hashchange', check);
    window.addEventListener('pageshow', visible);
    document.addEventListener('visibilitychange', visible);
    return () => {
      live = false;
      window.removeEventListener('hashchange', check);
      window.removeEventListener('pageshow', visible);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [api, retry]);

  function pair() {
    report('');
    try {
      window.location.assign(beginShortcutPairing(api.accountId));
    } catch {
      report('기본 브라우저에서 이 페이지를 다시 열어 주세요.');
    }
  }

  async function disconnect() {
    setBusy(true);
    report('');
    try {
      await api.disconnect();
      setPaired(false);
      setExpires(null);
      setAdded(true);
      confirm(false);
    } catch {
      report('연결 해제를 확인하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  const active = expires && Date.parse(expires) > Date.now();
  const install = template && (
    <a
      href={template}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => setAdded(true)}
      className={added ? 'inline-flex min-h-11 items-center underline' : 'welcomeStart w-full'}
    >
      단축어 추가하기 <ArrowUpRight size={17} aria-hidden />
    </a>
  );
  return (
    <>
      <header className="welcomeHeader">
        <h1>
          Scrave <span>아이폰 단축어</span>
        </h1>
        <a href="/dashboard">내 기록</a>
      </header>
      <div className="welcomeArchive pb-16">
        <section className="welcomeIntro">
          <h2>두 번 톡, 이 화면만 담기</h2>
          <p>
            아이폰 뒷면을 두 번 탭하면 지금 보는 화면과 그 안의 글을 저장해요. 평소에 찍는 스크린샷은 가져오지
            않아요.
          </p>
        </section>
        {error && (
          <p className="mt-4" role="alert">
            {error}{' '}
            <button
              className="underline min-h-11"
              onClick={() => {
                report('');
                setExpires(undefined);
                confirm(false);
                reload(retry + 1);
              }}
            >
              다시 불러오기
            </button>
          </p>
        )}
        {expires === undefined && !error && (
          <p className="mt-5" role="status">
            연결 상태를 확인하고 있어요.
          </p>
        )}
        {expires === null && (
          <section className="welcomePicker">
            {template && !added ? (
              <>
                {install}
                <p className="welcomePlan mt-3">‘Scrave Tap’을 추가한 뒤 이 화면으로 돌아오세요.</p>
                <button className="underline min-h-11" onClick={() => setAdded(true)}>
                  이미 추가했어요
                </button>
              </>
            ) : (
              <>
                <button className="welcomeStart w-full" onClick={pair}>
                  내 계정에 연결하기 <ArrowUpRight size={17} aria-hidden />
                </button>
                <p className="welcomePlan mt-3">
                  {template
                    ? '단축어에서 열기를 허용하면 지금 로그인한 계정에 연결돼요.'
                    : '단축어 앱에 ‘Scrave Tap’이 있으면 바로 연결할 수 있어요. 보이지 않으면 같은 Apple 계정의 iCloud 동기화를 확인해 주세요.'}
                </p>
                {install}
              </>
            )}
          </section>
        )}
        {expires && (
          <section className="welcomePicker">
            <p role="status">
              {active
                ? paired
                  ? 'Scrave Tap을 연결했어요.'
                  : '이 계정에 단축어가 연결돼 있어요.'
                : '연결 기간이 끝났어요. 연결을 해제한 뒤 다시 연결해 주세요.'}
            </p>
            {active && !paired && (
              <p className="welcomePlan mt-3">
                이전에 설치한 단축어를 계속 쓸 수 있어요. 새 단축어로 바꾸려면 먼저 연결을 해제하세요.
              </p>
            )}
          </section>
        )}
        <section className="welcomeGuide mt-6 pt-4">
          {active && (
            <>
              <h3 className="text-base mb-3">뒷면 탭 설정</h3>
              <p>설정 → 손쉬운 사용 → 터치 → 뒷면 탭 → 이중 탭에서 ‘Scrave Tap’을 고르세요.</p>
              <p>처음에는 캡처와 전송 권한을 물을 수 있어요. 민감한 화면에서는 탭하지 마세요.</p>
            </>
          )}
          <details>
            <summary>연결 기간과 개인정보</summary>
            <p>
              Scrave Tap은 iOS 27부터 쓸 수 있어요. 30일 동안 기록을 추가할 수 있고, 기존 기록은 읽거나 지울
              수 없어요. 연결 정보는 같은 Apple 계정의 기기에 동기화될 수 있어요.
            </p>
            {active && <p>사용 기한 · {new Date(expires).toLocaleDateString('ko-KR')}까지</p>}
          </details>
          {expires &&
            (confirming ? (
              <div>
                <p>단축어로 더 이상 저장할 수 없어요. 기존 기록은 그대로 남아요.</p>
                <button disabled={busy} onClick={disconnect} className="underline min-h-11 mr-8">
                  해제하기
                </button>
                <button disabled={busy} onClick={() => confirm(false)} className="min-h-11">
                  취소
                </button>
              </div>
            ) : (
              <button onClick={() => confirm(true)} className="underline min-h-11">
                연결 해제
              </button>
            ))}
        </section>
      </div>
    </>
  );
}
