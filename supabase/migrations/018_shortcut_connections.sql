-- One revocable, write-only connection per signed-in account.
create table public.shortcut_connections (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  key_hash text not null unique check (key_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null default (now() + interval '30 days')
);
alter table public.shortcut_connections enable row level security;
revoke all on public.shortcut_connections from public, anon, authenticated;
grant select (user_id, expires_at), insert (key_hash), delete on public.shortcut_connections to authenticated;
-- Row locking during save also requires UPDATE on at least one column.
revoke all on public.shortcut_connections from service_role;
grant select, update (expires_at) on public.shortcut_connections to service_role;

create policy "Manage own screenshot connection" on public.shortcut_connections
for all to authenticated
using (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false')
with check (user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'is_anonymous') = 'false');

-- Recheck revocation after upload. Serialize concurrent shortcut saves for this account.
create function public.save_shortcut_capture(p_hash text, p_path text, p_title text, p_text text, p_category text)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid;
  file_digest text;
  -- Mirrors migration 013 and MAX_FREE_CAPTURES.
  max_captures constant int := 100;
begin
  select user_id into owner_id from public.shortcut_connections
    where key_hash=p_hash and expires_at > clock_timestamp() for update;
  if owner_id is null or p_path is null or p_path !~ ('^' || owner_id::text || '/[a-f0-9-]{36}_[a-f0-9]{64}\.(png|jpg)$') then
    return 'invalid';
  end if;
  file_digest := substring(p_path from '_([a-f0-9]{64})\.');
  if exists (select 1 from public.captures where user_id=owner_id and deleted_at is null
    and image_url ~ ('_' || file_digest || '\.(png|jpg|jpeg)$')) then
    return 'duplicate';
  end if;
  if (select count(*) from public.captures where user_id=owner_id and deleted_at is null) >= max_captures then
    return 'full';
  end if;
  insert into public.captures(user_id,category,title,summary,image_url,extracted_text,source,tags,places,links)
    values (owner_id,p_category,p_title,'',p_path,p_text,'other','[]','[]','[]');
  return 'saved';
end;
$$;
revoke all on function public.save_shortcut_capture(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.save_shortcut_capture(text,text,text,text,text) to service_role;
