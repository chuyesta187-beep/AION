-- Espacio privado de archivos AION: 250 MiB por usuario, independiente del historial.
insert into storage.buckets (id, name, public, file_size_limit)
values ('aion-user-files', 'aion-user-files', false, 262144000)
on conflict (id) do update set public = false, file_size_limit = 262144000;

create table if not exists public.aion_user_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 262144000),
  created_at timestamptz not null default now()
);
create index if not exists aion_user_files_user_created_idx
  on public.aion_user_files(user_id, created_at desc);
alter table public.aion_user_files enable row level security;
drop policy if exists "Users manage their own AION file records" on public.aion_user_files;
create policy "Users manage their own AION file records"
  on public.aion_user_files for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, delete on public.aion_user_files to authenticated;

create or replace function public.aion_enforce_user_file_quota()
returns trigger language plpgsql security invoker set search_path = public
as $$
declare used_bytes bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  select coalesce(sum(size_bytes), 0) into used_bytes
  from public.aion_user_files where user_id = new.user_id;
  if used_bytes + new.size_bytes > 262144000 then
    raise exception 'AION_STORAGE_LIMIT';
  end if;
  return new;
end;
$$;
drop trigger if exists aion_user_files_quota on public.aion_user_files;
create trigger aion_user_files_quota before insert on public.aion_user_files
for each row execute function public.aion_enforce_user_file_quota();

drop policy if exists "Users access their own AION file objects" on storage.objects;
create policy "Users access their own AION file objects"
on storage.objects for all to authenticated
using (bucket_id = 'aion-user-files' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'aion-user-files' and (storage.foldername(name))[1] = auth.uid()::text);
