import React from 'react';
import { TasteCard } from '@/components/TasteCard';
import { useCaptures } from '@/contexts/CapturesContext';

export default function TasteCardScreen() {
  const { captures, isLoading } = useCaptures();
  return <TasteCard captures={captures} loading={isLoading} />;
}
