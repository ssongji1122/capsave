'use client';

import { useEffect, useState } from 'react';
import { ArrowDownToLine, Copy } from 'lucide-react';
import { makeShortcutKey, type shortcutConnection } from '@/lib/shortcut-connection';
import '@/app/welcome.css';

const FILE_NAME = 'Scrave.shortcut';
const FILE_URL = '/' + FILE_NAME;

function downloadShortcut() {
  const link = document.createElement('a');
  link.href = FILE_URL;
  link.download = FILE_NAME;
  document.body.append(link);
  link.click();
  link.remove();
}

// Start the write during the tap on Safari. Only release a key after its hash is registered.
async function copyRegisteredKey(registered: Promise<{ key: string }>) {
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      const content = registered.then(({ key }) => new Blob([key], { type: 'text/plain' }));
      // A browser can reject the clipboard operation before consuming its data.
      void content.catch(() => {});
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': content })]);
    } else {
      await navigator.clipboard.writeText((await registered).key);
    }
    return true;
  } catch {
    return false;
  }
}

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

  async function install() {
    if (busy || expires !== null) return;
    setBusy(true);
    report('');
    try {
      const connected = makeShortcutKey().then(async ({ key, hash }) => ({
        key,
        end: await api.connect(hash),
      }));
      const [{ key: next, end }, written] = await Promise.all([connected, copyRegisteredKey(connected)]);
      setKey(next);
      setExpires(end);
      copy(written);
      if (written) downloadShortcut();
    } catch {
      report('연결을 확인하지 못했어요.');
    } finally {
      setBusy(false);
    }
  }

  async function copyAgain() {
    try {
      await navigator.clipboard.writeText(key);
      if (!copied) downloadShortcut();
      copy(true);
    } catch {
      copy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    report('');
    try {
      await api.disconnect();
      setKey('');
      setExpires(null);
      copy(false);
      confirm(false);
    } catch {
      report('연결 해제를 확인하지 못했어요.');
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
      <div className="welcomeArchive pb-16">
        <section className="welcomeIntro">
          <h2>두 번 톡, 이 화면만 담기</h2>
          <p>
            아이폰 뒷면을 두 번 탭하면 보고 있는 화면과 그 안의 글을 저장해요. 평소에 찍는 스크린샷은 가져오지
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
                setKey('');
                copy(false);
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
        {expires === null && !error && (
          <section className="welcomePicker">
            <button className="welcomeStart w-full" disabled={busy} onClick={install}>
              {busy ? '설치 준비 중…' : '단축어 설치하기'} <ArrowDownToLine size={18} />
            </button>
            <p className="welcomePlan mt-3">
              누르면 연결 키가 복사되고 파일을 받아요. 파일을 열고 키를 붙여넣으면 돼요.
            </p>
          </section>
        )}
        {expires && (
          <section className="welcomePicker">
            {!active ? (
              <p role="status">키가 만료됐어요. 연결을 해제한 뒤 다시 설치해 주세요.</p>
            ) : (
              <>
                {key ? (
                  copied ? (
                    <div role="status">
                      <p className="text-base">연결 키를 복사했어요.</p>
                      <p className="mt-2">
                        다운로드한 Scrave.shortcut을 열고, 키를 묻는 칸에 붙여넣은 뒤 ‘단축어 추가’를
                        누르세요.
                      </p>
                    </div>
                  ) : (
                    <>
                      <p role="status">자동 복사가 안 됐어요. 아래 버튼을 눌러 주세요.</p>
                      <button className="welcomeStart w-full mt-3" onClick={copyAgain}>
                        복사하고 단축어 받기 <Copy size={17} />
                      </button>
                    </>
                  )
                ) : (
                  <p role="status">
                    이미 키를 발급했어요. 키를 잃어버렸다면 연결을 해제한 뒤 다시 설치해 주세요.
                  </p>
                )}
                <div className="welcomePlan mt-3">
                  {key && copied && (
                    <button className="min-h-11 underline mr-6" onClick={copyAgain}>
                      키 다시 복사
                    </button>
                  )}
                  <a className="inline-flex! underline" href={FILE_URL} download={FILE_NAME}>
                    단축어 다시 받기
                  </a>
                  {key && !copied && (
                    <details>
                      <summary>직접 복사하려면 여세요</summary>
                      <p>아래 키를 길게 눌러 복사하고 ‘단축어 다시 받기’를 누르세요.</p>
                      <code className="block select-all py-3" style={{ wordBreak: 'break-all' }}>
                        {key}
                      </code>
                    </details>
                  )}
                </div>
              </>
            )}
          </section>
        )}
        <section className="welcomeGuide mt-6 pt-4">
          {active ? (
            <>
              <h3 className="text-base mb-3">설치 후, 뒷면 탭 설정</h3>
              <p>설정 → 손쉬운 사용 → 터치 → 뒷면 탭 → 이중 탭에서 Scrave 단축어를 고르세요.</p>
              <p>처음에는 캡처와 전송 권한을 물을 수 있어요. 민감한 화면에서는 탭하지 마세요.</p>
            </>
          ) : null}
          <details>
            <summary>연결 키와 개인정보</summary>
            <p>
              키는 30일 동안 기록을 추가할 수 있어요. 기존 기록을 읽거나 지울 수 없어요. 키와 설치한 단축어를
              다른 사람에게 공유하지 마세요.
            </p>
            {active && <p>사용 기한 · {new Date(expires).toLocaleDateString('ko-KR')}까지</p>}
          </details>
          {expires &&
            (confirming ? (
              <div>
                <p>이 키로는 더 저장할 수 없어요. 기존 기록은 그대로 남아요.</p>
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
