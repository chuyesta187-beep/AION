-- AION: historial persistente de conversaciones y mensajes.
create table if not exists public.aion_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Nuevo chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.aion_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.aion_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists aion_conversations_user_updated_idx
  on public.aion_conversations(user_id, updated_at desc);
create index if not exists aion_messages_conversation_created_idx
  on public.aion_messages(conversation_id, created_at);

alter table public.aion_conversations enable row level security;
alter table public.aion_messages enable row level security;

drop policy if exists "Users can manage their own AION conversations" on public.aion_conversations;
create policy "Users can manage their own AION conversations"
  on public.aion_conversations for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can manage their own AION messages" on public.aion_messages;
create policy "Users can manage their own AION messages"
  on public.aion_messages for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.aion_conversations c
      where c.id = conversation_id and c.user_id = auth.uid()
    )
  );

grant select, insert, update, delete on public.aion_conversations to authenticated;
grant select, insert, update, delete on public.aion_messages to authenticated;
