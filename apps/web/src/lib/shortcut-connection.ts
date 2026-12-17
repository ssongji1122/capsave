import { digestHex } from '@scrave/shared';
import { createClient } from '@/lib/supabase/browser';

const KEY_BYTES = 32;
const TABLE = 'shortcut_connections';

export async function makeShortcutKey() {
  const key = 'sc1_' + digestHex(crypto.getRandomValues(new Uint8Array(KEY_BYTES)).buffer);
  const hash = digestHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return { key, hash };
}

export function shortcutConnection(accountId: string) {
  const client = createClient();
  return {
    async status() {
      const { data, error } = await client
        .from(TABLE)
        .select('expires_at')
        .eq('user_id', accountId)
        .maybeSingle();
      if (error) throw error;
      return (data?.expires_at as string | undefined) ?? null;
    },
    async connect(hash: string) {
      const { data, error } = await client
        .from(TABLE)
        .insert({ key_hash: hash })
        .select('user_id,expires_at')
        .single();
      if (error || data?.user_id !== accountId || !data.expires_at) throw Error('connect');
      return String(data.expires_at);
    },
    async disconnect() {
      const { error } = await client.from(TABLE).delete().eq('user_id', accountId);
      if (error) throw error;
    },
  };
}
