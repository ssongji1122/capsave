import { handle } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
Deno.serve((request) =>
  handle(request, (path, init) => {
    const headers = new Headers(init.headers);
    headers.set('apikey', serviceKey);
    headers.set('authorization', 'Bearer ' + serviceKey);
    return fetch(url + path, { ...init, headers, redirect: 'error' });
  })
);
