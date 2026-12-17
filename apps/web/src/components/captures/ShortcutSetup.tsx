'use client';

import { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpRight, Copy } from 'lucide-react';
import { makeShortcutKey, type shortcutConnection } from '@/lib/shortcut-connection';
import '@/app/welcome.css';

export function ShortcutSetup({ api }: { api: ReturnType<typeof shortcutConnection> }) {
  const [expires, setExpires] = useState<string | null>();
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, confirm] = useState(false);
  const [copied, copy] = useState(false);
  const [error, report] = useState('');
  const [retry, reload] = useState(0);
  useEffect(() => {
    let live = true;
    api
      .status()
      .then((value) => {
        if (live) setExpires(value);
      })
      .catch(() => {
        if (live) report('연결 상태를 불러오지 못했어요.');
      });
    return () => {
      live = false;
    };
  }, [api, retry]);

  async function change(remove: boolean) {
    setBusy(true);
    report('');
    copy(false);
    try {
      if (remove) {
        await api.disconnect();
        setKey('');
        setExpires(null);
        confirm(false);
      } else {
        const next = await makeShortcutKey();
        const end = await api.connect(next.hash);
        setKey(next.key);
        setExpires(end);
      }
    } catch {
      report('연결 상태를 확인하지 못했어요. 다시 불러와 주세요.');
    } finally {
      setBusy(false);
    }
  }
  const active = expires && Date.parse(expires) > Date.now();
  return (
    <>
      <header className="welcomeHeader">
        <h1>
          Scrave <span>아이폰 단축어</span>
        </h1>
        <a href="/dashboard">내 기록</a>
      </header>
      <main className="welcomeArchive pb-16">
        <section className="welcomeIntro">
          <h2>두 번 톡, 이 화면만 담기</h2>
          <p>
            아이폰 뒷면을 두 번 탭하면 지금 보는 화면을 찍고 기기에서 글을 읽어요. 사진과 글을 내 보관함에
            저장하고 주제별로 모아요.
          </p>
          <p className="mt-2">
            평소에 찍는 스크린샷은 가져오지 않아요. 민감한 화면에서는 뒷면을 탭하지 마세요.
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
                setKey('');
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
            <button className="welcomeStart w-full" disabled={busy} onClick={() => change(false)}>
              저장 전용 키 만들기 <ArrowUpRight size={18} />
            </button>
            <p className="welcomePlan mt-3">
              키는 30일 동안 사진과 글을 추가할 수 있어요. 이미 저장한 기록을 읽거나 지울 수는 없어요. 키를
              넣은 단축어는 공유하지 마세요.
            </p>
          </section>
        )}
        {expires && (
          <>
            <section className="welcomePicker">
              <p role="status" className="mb-3">
                {active
                  ? '저장 전용 키 · ' + new Date(expires).toLocaleDateString('ko-KR') + '까지'
                  : '키가 만료됐어요. 연결을 해제한 뒤 다시 만들어 주세요.'}
              </p>
              {key && active && (
                <>
                  <button
                    className="welcomeStart w-full"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(key);
                        copy(true);
                      } catch {
                        report('복사가 차단됐어요. 키를 펼쳐 직접 복사해 주세요.');
                      }
                    }}
                  >
                    {copied ? '키를 복사했어요' : '연결 키 복사'} <Copy size={17} />
                  </button>
                  <details className="welcomePlan">
                    <summary>키 직접 보기</summary>
                    <code className="block break-all select-all pb-3" style={{ wordBreak: 'break-all' }}>
                      {key}
                    </code>
                  </details>
                  <p className="welcomePlan mb-3">
                    이 화면을 나가면 키를 다시 볼 수 없어요. 먼저 키를 복사해 주세요.
                  </p>
                </>
              )}
              {active && !key && (
                <p className="welcomePlan mb-3">
                  키가 이미 발급됐어요. 설치 전에 키를 잃어버렸다면 연결을 해제하고 새로 만들어 주세요.
                </p>
              )}
              {active && (
                <a href="/Scrave.shortcut" download="Scrave.shortcut" className="welcomeStart">
                  단축어 내려받기 <ArrowDownToLine size={18} />
                </a>
              )}
            </section>
          </>
        )}
        <section className="welcomeGuide mt-6 pt-4">
          <h3 className="text-base mb-3">처음 한 번만 설정해요</h3>
          <p>
            1. 키를 복사한 뒤 단축어를 내려받으세요. 파일 앱의 다운로드에서 Scrave.shortcut을 열고 키를 붙여
            넣어 추가하세요.
          </p>
          <p>
            2. 아이폰 설정 → 손쉬운 사용 → 터치 → 뒷면 탭 → 이중 탭에서 방금 추가한 Scrave 단축어를 고르세요.
          </p>
          <p>
            3. 저장해도 되는 화면에서 두 번 탭하세요. 처음에는 화면 캡처와 전송 권한을 묻는 안내가 뜰 수
            있어요. 저장할 때 인터넷 연결이 필요해요.
          </p>
          <p>키를 다시 발급했다면 단축어 편집 화면의 첫 번째 텍스트를 새 키로 바꾸세요.</p>
          {expires &&
            (confirming ? (
              <div>
                <p>이 키로는 더 저장할 수 없어요. 기존 기록은 그대로 남아요.</p>
                <button disabled={busy} onClick={() => change(true)} className="underline min-h-11 mr-8">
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
      </main>
    </>
  );
}
