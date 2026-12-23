import { digestHex } from '@scrave/shared';
import { createClient } from '@/lib/supabase/browser';

const CHALLENGE_BYTES = 32;
const PAIRING_WINDOW_MS = 5 * 60 * 1000;
const PENDING = 'scrave.tap.pending';
const TABLE = 'shortcut_connections';
const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const RESPONSE = /^#scrave=([0-9a-f]{64})\.([0-9a-fA-F]{64})$/;

// Shortcuts opens the default browser in a new tab. Only a challenge crosses tabs.
export function beginShortcutPairing(accountId: string) {
  const nonce = digestHex(crypto.getRandomValues(new Uint8Array(CHALLENGE_BYTES)).buffer);
  localStorage.setItem(PENDING, JSON.stringify({ nonce, accountId, started: Date.now() }));
  return 'shortcuts://run-shortcut?name=Scrave%20Tap&input=text&text=' + nonce;
}

export function consumeShortcutPairing(accountId: string, fragment: string) {
  const match = RESPONSE.exec(fragment);
  if (!match || match[2].toLowerCase() === EMPTY_SHA256) return null;
  try {
    const pending = JSON.parse(localStorage.getItem(PENDING) || 'null');
    if (pending?.accountId !== accountId || pending.nonce !== match[1]) return null;
    localStorage.removeItem(PENDING);
    const age = Date.now() - pending.started;
    return age >= 0 && age < PAIRING_WINDOW_MS ? match[2].toLowerCase() : null;
  } catch {
    return null;
  }
}

export function shortcutConnection(accountId: string) {
  const client = createClient();
  return {
    accountId,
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
      const {
        data: { user },
        error: authError,
      } = await client.auth.getUser();
      if (authError || user?.id !== accountId) throw Error('account');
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
