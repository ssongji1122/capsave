import { Page } from '@playwright/test';
import type { CaptureRow } from './authenticated-flow';

export async function installSupabaseClientMock(page: Page, initialRows: CaptureRow[]) {
  await page.addInitScript((rows) => {
    const userId = 'e2e-user-1';

    function createInsertedRow(body) {
      return {
        id: 700,
        category: body.category ?? 'place',
        title: body.title ?? '저장된 분석 결과',
        summary: body.summary ?? '',
        places: body.places ?? [],
        extracted_text: body.extracted_text ?? '',
        links: body.links ?? [],
        tags: body.tags ?? [],
        source: body.source ?? 'other',
        image_url: body.image_url ?? 'e2e/uploaded.png',
        created_at: '2026-06-05T12:00:00.000Z',
        user_id: userId,
        confidence: body.confidence ?? 0.9,
        reclassified_at: null,
        deleted_at: null,
        source_account_id: null,
      };
    }

    function createQuery(table) {
      const state = { action: 'select', payload: null, single: false };
      const builder = {
        select() { return builder; },
        is() { return builder; },
        order() { return builder; },
        limit() { return builder; },
        lt() { return builder; },
        eq() { return builder; },
        range() { return builder; },
        or() { return builder; },
        single() {
          state.single = true;
          return builder;
        },
        insert(payload) {
          state.action = 'insert';
          state.payload = payload;
          return builder;
        },
        update(payload) {
          state.action = 'update';
          state.payload = payload;
          return builder;
        },
        upsert(payload) {
          state.action = 'upsert';
          state.payload = payload;
          return builder;
        },
        then(resolve) {
          resolve(executeQuery(table, state));
        },
      };
      return builder;
    }

    function executeQuery(table, state) {
      if (table === 'user_preferences') {
        return { data: { preferred_nav_app: 'naver' }, error: null };
      }
      if (table !== 'captures') {
        return { data: state.single ? null : [], error: null, count: 0 };
      }
      if (state.action === 'insert') {
        const inserted = createInsertedRow(state.payload);
        rows.unshift(inserted);
        return { data: inserted, error: null };
      }
      if (state.action === 'update') {
        return { data: rows[0], error: null };
      }
      return { data: rows, error: null, count: rows.length };
    }

    window.__SCRAVE_E2E_SUPABASE_CLIENT__ = {
      auth: {
        getUser: async () => ({
          data: {
            user: { id: userId, email: 'e2e@scrave.local', is_anonymous: false },
          },
          error: null,
        }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
        signOut: async () => ({ error: null }),
      },
      from: createQuery,
      channel: () => ({
        on() { return this; },
        subscribe() { return this; },
      }),
      removeChannel: () => undefined,
      storage: {
        from: () => ({
          getPublicUrl: (path) => ({ data: { publicUrl: path } }),
          upload: async () => ({ error: null }),
          remove: async () => ({ error: null }),
        }),
      },
    };
  }, initialRows);
}
