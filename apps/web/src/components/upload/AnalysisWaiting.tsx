import { ArchiveIllustration } from '@/components/captures/ArchiveIllustration';
import styles from '@/components/captures/EditorialArchive.module.css';

export function AnalysisWaiting({ step, onCancel }: { step: string; onCancel: () => void }) {
  return (
    <div className="py-8 text-center">
      <div role="status">
        <div className={styles.readingArt}><ArchiveIllustration kind="add" size={76} /></div>
        <p className="font-semibold text-text-primary">캡처를 읽고 있어요</p>
        <p className="mt-1 text-sm text-text-secondary">{step}</p>
      </div>
      <button type="button" onClick={onCancel} className="mt-6 min-h-11 rounded-xl bg-surface-elevated px-6 font-medium text-text-secondary">취소</button>
    </div>
  );
}
