'use client';

import { useEffect, useState } from 'react';
import { AI_DATA_USE_NOTICE } from '@scrave/shared';
import { SPACE_BACKFILL_BATCH, type SpaceBackfillResult } from '@/lib/capture-space-backfill';

interface SpaceCounts {
  remaining: number;
  deviceOnly: number;
}

const FAILED_MESSAGE = '분석하지 못했어요. 잠시 뒤 다시 시도해 주세요.';

function resultMessage({ processed, failed, stopped }: SpaceBackfillResult): string {
  const parts: string[] = [];
  if (processed > 0) parts.push(`${processed}장을 분석했어요.`);
  if (failed > 0) parts.push(`${failed}장은 읽지 못했어요.`);
  // 하루 한도는 UTC 자정, 한국 시각 오전 9시에 새로 시작합니다.
  if (stopped === 'daily-limit') parts.push('오늘 분석할 수 있는 100장을 모두 썼어요. 오전 9시가 지나면 이어서 할 수 있어요.');
  if (stopped === 'unavailable') parts.push('지금은 분석이 어려워요. 잠시 뒤 다시 시도해 주세요.');
  return parts.join(' ');
}

/** 예전에 저장한 사진에서도 통창·우드톤 같은 공간 특징을 찾을 수 있게, 누를 때마다 한 묶음씩 다시 분석합니다. */
export function SpaceBackfill() {
  const [counts, setCounts] = useState<SpaceCounts | null>(null);
  const [running, setRunning] = useState(false);
  const [limited, setLimited] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/capture-space')
      .then(async (res) => {
        if (res.ok && active) setCounts(await res.json());
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (!counts) return null;

  async function analyze() {
    setRunning(true);
    setMessage('');
    try {
      const res = await fetch('/api/capture-space', { method: 'POST' });
      if (!res.ok) throw new Error(FAILED_MESSAGE);
      const data = (await res.json()) as SpaceBackfillResult & SpaceCounts;
      setCounts({ remaining: data.remaining, deviceOnly: data.deviceOnly });
      setLimited(data.stopped === 'daily-limit');
      setMessage(resultMessage(data));
    } catch {
      setMessage(FAILED_MESSAGE);
    } finally {
      setRunning(false);
    }
  }

  const batch = Math.min(counts.remaining, SPACE_BACKFILL_BATCH);
  return (
    <section className="mt-10">
      <h2 className="text-lg font-bold text-text-primary">사진 속 공간으로 찾기</h2>
      <p className="text-sm text-text-secondary mt-1">
        예전에 저장한 사진도 통창, 루프탑, 우드톤 같은 공간의 모습으로 찾을 수 있게 다시 분석해요.
      </p>
      <p className="text-sm text-text-primary mt-4">
        {counts.remaining > 0 ? `아직 분석하지 않은 사진이 ${counts.remaining}장 있어요.` : '분석할 사진이 없어요.'}
      </p>
      {counts.deviceOnly > 0 && (
        <p className="text-sm text-text-secondary mt-1">
          자동으로 가져온 사진 {counts.deviceOnly}장은 원본이 휴대폰에만 있어 여기서 분석할 수 없어요.
        </p>
      )}
      {counts.remaining > 0 && (
        <>
          <button
            type="button"
            onClick={analyze}
            disabled={running || limited}
            className="mt-4 min-h-11 px-5 rounded-xl bg-primary text-white text-sm font-semibold transition-colors hover:bg-primary-dark disabled:opacity-50"
          >
            {running ? '분석하는 중이에요' : `사진 ${batch}장 분석하기`}
          </button>
          <p className="text-xs text-text-tertiary mt-2">
            누르면 사진을 Google Gemini로 보내요. {AI_DATA_USE_NOTICE} 하루 100장까지 분석할 수 있어요.
          </p>
        </>
      )}
      <p role="status" className="text-sm text-text-primary mt-3">{message}</p>
    </section>
  );
}
