'use client';

import { useState } from 'react';
import { AlertTriangle, ChevronDown } from 'lucide-react';
import { CaptureItem, CaptureCategory, PlaceInfo } from '@scrave/shared';
import { CaptureCard } from './CaptureCard';

interface UncertainQueueProps {
  captures: CaptureItem[];
  coverId?: number;
  searchQuery?: string;
  onDelete: (id: number) => void;
  onReclassify: (
    id: number,
    category: CaptureCategory,
    places: PlaceInfo[] | null
  ) => Promise<CaptureItem | null | void>;
}

export function UncertainQueue({ captures, onDelete, onReclassify, searchQuery, coverId }: UncertainQueueProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [reclassifying, setReclassifying] = useState<number | null>(null);

  const handleReclassify = async (id: number, category: CaptureCategory) => {
    setReclassifying(id);
    try {
      const capture = captures.find((c) => c.id === id);
      await onReclassify(id, category, capture?.places ?? null);
    } catch {
      // The state owner handles user-facing error feedback.
    } finally {
      setReclassifying(null);
    }
  };

  return (
    <div className="mx-4 mb-4">
      <button
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 w-full px-4 py-3 rounded-2xl bg-warning/10 border border-warning/20 text-left transition-colors hover:bg-warning/15"
      >
        <AlertTriangle size={14} className="text-warning" aria-hidden="true" />
        <span className="text-sm font-semibold text-warning">
          확인 필요
        </span>
        <span className="text-xs text-warning/70 font-medium ml-1">
          {captures.length}개
        </span>
        <ChevronDown
          size={14}
          className={`ml-auto text-warning/50 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div className="mt-3 space-y-3">
          {captures.map((item) => (
            <div key={item.id} className="relative">
              <CaptureCard cover={item.id === coverId} searchQuery={searchQuery} item={item} onDelete={onDelete} />
              {/* Reclassify actions */}
              <div className="flex flex-wrap gap-2 px-4 pb-4">
                <span className="text-xs text-text-tertiary self-center mr-1">분류 변경:</span>
                <button
                  onClick={() => handleReclassify(item.id, 'place')}
                  disabled={reclassifying === item.id}
                  className="min-h-11 min-w-11 px-3 py-1.5 rounded-lg text-xs font-medium border border-place-border text-place-accent hover:bg-place-surface transition-colors disabled:opacity-50"
                >
                  장소
                </button>
                <button
                  onClick={() => handleReclassify(item.id, 'text')}
                  disabled={reclassifying === item.id}
                  className="min-h-11 min-w-11 px-3 py-1.5 rounded-lg text-xs font-medium border border-text-border text-text-accent hover:bg-text-surface transition-colors disabled:opacity-50"
                >
                  텍스트
                </button>
              </div>
              {/* Confidence indicator */}
              {item.confidence !== null && (
                <div className="absolute top-3 right-14 px-2 py-0.5 rounded-full bg-warning/15 text-archive-meta font-mono text-warning">
                  {Math.round(item.confidence * 100)}%
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
