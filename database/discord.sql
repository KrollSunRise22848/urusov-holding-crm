create table public.discord_deliveries(id text primary key,message_id text not null,created_at timestamptz not null default now());
alter table public.discord_deliveries enable row level security;
revoke all on public.discord_deliveries from anon,authenticated;
grant all on public.discord_deliveries to service_role;
create table public.discord_messages(id text primary key,channel_id text not null,guild_id text not null,author_id text not null,content text not null,created_at timestamptz not null);
alter table public.discord_messages enable row level security;
revoke all on public.discord_messages from anon,authenticated;
grant all on public.discord_messages to service_role;
