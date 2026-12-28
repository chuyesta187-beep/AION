-- AION Hosting: servidores, archivos y registros persistentes.
create table if not exists public.aion_hosting_servers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null,
  server_type text not null check (server_type in ('bot', 'web')),
  technology text not null,
  status text not null default 'Detenido' check (status in ('Detenido', 'En línea', 'Iniciando', 'Error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.aion_hosting_files (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.aion_hosting_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  path text not null,
  name text not null,
  size bigint not null default 0,
  kind text not null default 'FILE',
  is_directory boolean not null default false,
  storage_path text,
  updated_at timestamptz not null default now(),
  unique(server_id, path)
);

create table if not exists public.aion_hosting_logs (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.aion_hosting_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  message text not null,
  log_type text not null default 'activity',
  created_at timestamptz not null default now()
);

create index if not exists aion_hosting_files_server_path_idx
  on public.aion_hosting_files(server_id, path);
create index if not exists aion_hosting_logs_server_created_idx
  on public.aion_hosting_logs(server_id, created_at desc);

alter table public.aion_hosting_servers enable row level security;
alter table public.aion_hosting_files enable row level security;
alter table public.aion_hosting_logs enable row level security;

drop policy if exists "Users manage their own hosting servers" on public.aion_hosting_servers;
create policy "Users manage their own hosting servers"
  on public.aion_hosting_servers for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage their own hosting files" on public.aion_hosting_files;
create policy "Users manage their own hosting files"
  on public.aion_hosting_files for all
  to authenticated
  using (auth.uid() = user_id and exists (
    select 1 from public.aion_hosting_servers s
    where s.id = server_id and s.user_id = auth.uid()
  ))
  with check (auth.uid() = user_id and exists (
    select 1 from public.aion_hosting_servers s
    where s.id = server_id and s.user_id = auth.uid()
  ));

drop policy if exists "Users manage their own hosting logs" on public.aion_hosting_logs;
create policy "Users manage their own hosting logs"
  on public.aion_hosting_logs for all
  to authenticated
  using (auth.uid() = user_id and exists (
    select 1 from public.aion_hosting_servers s
    where s.id = server_id and s.user_id = auth.uid()
  ))
  with check (auth.uid() = user_id and exists (
    select 1 from public.aion_hosting_servers s
    where s.id = server_id and s.user_id = auth.uid()
  ));

grant select, insert, update, delete on public.aion_hosting_servers to authenticated;
grant select, insert, update, delete on public.aion_hosting_files to authenticated;
grant select, insert, update, delete on public.aion_hosting_logs to authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('aion-hosting-files', 'aion-hosting-files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "Users access their own AION hosting objects" on storage.objects;
create policy "Users access their own AION hosting objects"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'aion-hosting-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'aion-hosting-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
