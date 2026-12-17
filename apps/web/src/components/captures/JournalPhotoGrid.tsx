import { useEffect, useState } from 'react';
import type { PickedPhoto } from '@/lib/journal-photos';

function Thumbnail({ file }: { file: File }) {
  const [url, set] = useState('');
  useEffect(() => {
    const src = URL.createObjectURL(file);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return url ? <img alt="" src={url} /> : null;
}

export function JournalPhotoGrid({
  photos,
  change,
}: {
  photos: PickedPhoto[];
  change: (photos: PickedPhoto[]) => void;
}) {
  const skipped = photos.filter((p) => !p.selected && !p.saved).length;
  return (
    <section className="pickReview">
      <p aria-live="polite">
        {photos.filter((p) => p.selected).length}장 선택 · {skipped}장 제외
      </p>
      <small>한 장씩 저장하고, 메모는 모두에 붙여요.</small>
      <div className="pickGrid">
        {photos.map((p, i) => (
          <label key={i}>
            <span>
              {p.digest && <Thumbnail file={p.file} />}
              <input
                type="checkbox"
                aria-label={p.file.name}
                checked={p.selected}
                disabled={!p.digest || p.saved}
                onChange={() =>
                  change(
                    photos.map((row, index) => (index === i ? { ...row, selected: !row.selected } : row)),
                  )
                }
              />
            </span>
            <small>{p.saved ? '저장 완료' : p.failed ? '저장 실패' : p.reason}</small>
          </label>
        ))}
      </div>
    </section>
  );
}
