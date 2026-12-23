import React from 'react';
import { CategoryScreen } from '@/components/CategoryScreen';

export default function TextsScreen() {
  return (
    <CategoryScreen
      category="text"
      title="텍스트"
      icon="document-text"
      emptyIcon="document-text-outline"
      emptyTitle="저장된 텍스트가 없습니다"
      emptySubtitle={'저장한 글과 링크를 모아 두고\n기억나는 단어로 다시 찾아보세요.'}
    />
  );
}
