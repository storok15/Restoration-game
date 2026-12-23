-- Player gallery: shared restorations and votes. Paste into the Supabase SQL editor and run once
-- (running it again is safe). See supabase/README.md for the whole setup.
--
-- Players are Supabase anonymous users. The app never touches the tables: row level security is on
-- with no policies, and everything goes through the gallery_* functions at the bottom.

create schema if not exists gallery;
grant usage on schema gallery to authenticated;

create table if not exists gallery.settings (
  one boolean primary key default true check (one),
  -- New posts wait for a moderator before other players see them.
  review_first boolean not null default true,
  -- An approved post is taken down for another look after this many reports.
  hide_after_reports int not null default 3,
  posts_per_day int not null default 5
);
insert into gallery.settings default values on conflict do nothing;

create table if not exists gallery.players (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  moderator boolean not null default false,
  banned boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists gallery.posts (
  id uuid primary key,
  player uuid not null references gallery.players on delete cascade,
  level int not null check (level between 1 and 100),
  stars int not null check (stars between 1 and 3),
  has_before boolean not null,
  status text not null check (status in ('pending', 'approved', 'removed')),
  votes int not null default 0,
  reports int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists posts_top on gallery.posts (status, votes desc, created_at desc, id);
create index if not exists posts_new on gallery.posts (status, created_at desc, id);
create index if not exists posts_player on gallery.posts (player, created_at desc);

create table if not exists gallery.votes (
  post uuid references gallery.posts on delete cascade,
  player uuid references gallery.players on delete cascade,
  primary key (post, player)
);
create index if not exists votes_player on gallery.votes (player);

create table if not exists gallery.reports (
  post uuid references gallery.posts on delete cascade,
  player uuid references gallery.players on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post, player)
);
create index if not exists reports_player on gallery.reports (player);

create table if not exists gallery.blocks (
  player uuid references gallery.players on delete cascade,
  blocked uuid references gallery.players on delete cascade,
  primary key (player, blocked)
);
create index if not exists blocks_blocked on gallery.blocks (blocked);

-- Counts posts even after they are deleted, so deleting does not get round the daily limit.
create table if not exists gallery.post_log (
  player uuid references gallery.players on delete cascade,
  at timestamptz not null default now()
);
create index if not exists post_log_player on gallery.post_log (player, at);

alter table gallery.settings enable row level security;
alter table gallery.players enable row level security;
alter table gallery.posts enable row level security;
alter table gallery.votes enable row level security;
alter table gallery.reports enable row level security;
alter table gallery.blocks enable row level security;
alter table gallery.post_log enable row level security;
revoke all on all tables in schema gallery from anon, authenticated;

-- ---------- Pictures ----------
-- Private bucket. Files are named <player id>/<post id>-after.jpg and -before.jpg.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gallery', 'gallery', false, 400000, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 400000, allowed_mime_types = array['image/jpeg'];

create or replace function gallery.photo_post(p_file text) returns uuid
language sql immutable set search_path = '' as $$
  select substring(p_file from '^[0-9a-f-]{36}/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-(?:before|after)\.jpg$')::uuid
$$;

-- Your own pictures, pictures of approved posts, and everything for moderators.
create or replace function gallery.can_see_photo(p_file text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(p_file, '/', 1) = (select auth.uid())::text
    or exists (select 1 from gallery.posts p where p.id = gallery.photo_post(p_file)
               and p.player::text = split_part(p_file, '/', 1) and p.status = 'approved')
    or exists (select 1 from gallery.players m where m.id = (select auth.uid()) and m.moderator)
$$;

-- Pictures can be added or deleted only while no post uses them, so nobody can swap the picture
-- of a post that was already approved.
create or replace function gallery.can_change_photo(p_file text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(p_file, '/', 1) = (select auth.uid())::text
    and gallery.photo_post(p_file) is not null
    and not exists (select 1 from gallery.posts p where p.id = gallery.photo_post(p_file))
    and not exists (select 1 from gallery.players b where b.id = (select auth.uid()) and b.banned)
$$;

create or replace function gallery.photo_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from storage.objects o
  where o.bucket_id = 'gallery' and o.name like (select auth.uid())::text || '/%'
$$;

revoke execute on all functions in schema gallery from public, anon;
grant execute on function gallery.photo_post(text), gallery.can_see_photo(text), gallery.can_change_photo(text), gallery.photo_count() to authenticated;

drop policy if exists "gallery see" on storage.objects;
create policy "gallery see" on storage.objects for select to authenticated
  using (bucket_id = 'gallery' and gallery.can_see_photo(name));
drop policy if exists "gallery add" on storage.objects;
create policy "gallery add" on storage.objects for insert to authenticated
  with check (bucket_id = 'gallery' and gallery.can_change_photo(name) and gallery.photo_count() < 200);
drop policy if exists "gallery delete" on storage.objects;
create policy "gallery delete" on storage.objects for delete to authenticated
  using (bucket_id = 'gallery' and gallery.can_change_photo(name));

-- ---------- Helpers ----------

-- The caller's player row, made on first use with a random made-up name (never typed by the player).
create or replace function gallery.me() returns gallery.players
language plpgsql security definer set search_path = '' as $$
declare
  p gallery.players;
  a text[] := array['Rusty','Shiny','Turbo','Chrome','Speedy','Dusty','Golden','Lucky','Mighty','Polished','Electric','Cosmic','Sparky','Copper','Vintage','Super'];
  b text[] := array['Wrench','Bolt','Piston','Hammer','Gear','Wheel','Spanner','Rivet','Engine','Tractor','Robot','Bumper','Toolbox','Sprocket','Axle','Garage'];
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into p from gallery.players where id = auth.uid();
  if not found then
    insert into gallery.players (id, name) values (auth.uid(),
      a[1 + floor(random() * array_length(a, 1))::int] || ' ' || b[1 + floor(random() * array_length(b, 1))::int] || ' ' || (10 + floor(random() * 990))::int)
    on conflict (id) do nothing;
    select * into p from gallery.players where id = auth.uid();
  end if;
  return p;
end $$;

create or replace function gallery.require_moderator() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (gallery.me()).moderator then raise exception 'moderators only'; end if;
end $$;

revoke execute on function gallery.me(), gallery.require_moderator() from public, anon, authenticated;

-- ---------- What the game calls ----------

create or replace function public.gallery_hello() returns json
language sql security definer set search_path = '' as $$
  select json_build_object('name', m.name, 'moderator', m.moderator) from gallery.me() m
$$;

-- p_view: 'top', 'new', 'mine', or 'review' (moderators: posts waiting for a look).
create or replace function public.gallery_list(p_view text, p_offset int default 0, p_limit int default 20)
returns table (id uuid, folder uuid, level int, name text, stars int, has_before boolean, status text, votes int, reports int, voted boolean, mine boolean)
language plpgsql security definer set search_path = '' as $$
declare me gallery.players := gallery.me();
begin
  if p_view not in ('top', 'new', 'mine', 'review') then raise exception 'unknown view'; end if;
  if p_view = 'review' then perform gallery.require_moderator(); end if;
  return query
    select p.id, p.player, p.level, a.name, p.stars, p.has_before, p.status, p.votes, p.reports,
      exists (select 1 from gallery.votes v where v.post = p.id and v.player = me.id),
      p.player = me.id
    from gallery.posts p join gallery.players a on a.id = p.player
    where case p_view
      when 'mine' then p.player = me.id
      when 'review' then p.status = 'pending' and not a.banned
      else p.status = 'approved' and not a.banned
        and not exists (select 1 from gallery.blocks b where b.player = me.id and b.blocked = p.player)
        and not exists (select 1 from gallery.reports r where r.player = me.id and r.post = p.id)
      end
    order by case when p_view = 'top' then p.votes end desc nulls last,
      case when p_view = 'review' then p.created_at end asc nulls last,
      p.created_at desc, p.id
    limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
end $$;

-- Call after uploading the pictures. Returns 'pending' or 'approved'.
create or replace function public.gallery_submit(p_id uuid, p_level int, p_stars int, p_has_before boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me gallery.players := gallery.me();
  s gallery.settings;
  st text;
begin
  if me.banned then raise exception 'banned'; end if;
  select * into s from gallery.settings;
  -- One submit at a time per player, so the daily limit holds.
  perform 1 from gallery.players where players.id = me.id for update;
  if (select count(*) from gallery.post_log l where l.player = me.id and l.at > now() - interval '1 day') >= s.posts_per_day then
    raise exception 'daily limit';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'gallery' and o.name = me.id || '/' || p_id || '-after.jpg')
    or (p_has_before and not exists (select 1 from storage.objects o where o.bucket_id = 'gallery' and o.name = me.id || '/' || p_id || '-before.jpg')) then
    raise exception 'pictures missing';
  end if;
  st := case when s.review_first and not me.moderator then 'pending' else 'approved' end;
  insert into gallery.posts (id, player, level, stars, has_before, status) values (p_id, me.id, p_level, p_stars, p_has_before, st);
  insert into gallery.post_log (player) values (me.id);
  return st;
end $$;

-- Vote for a post, or take the vote back. Returns the new count.
create or replace function public.gallery_vote(p_post uuid, p_on boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare me gallery.players := gallery.me(); n int; changed int;
begin
  if me.banned then raise exception 'banned'; end if;
  perform 1 from gallery.posts p where p.id = p_post and p.status = 'approved' and p.player <> me.id for update;
  if not found then raise exception 'cannot vote on this post'; end if;
  if p_on then insert into gallery.votes (post, player) values (p_post, me.id) on conflict do nothing;
  else delete from gallery.votes v where v.post = p_post and v.player = me.id; end if;
  get diagnostics changed = row_count;
  update gallery.posts p set votes = p.votes + case when p_on then changed else -changed end where p.id = p_post returning p.votes into n;
  return n;
end $$;

-- Report a post. The reporter stops seeing it; after enough reports it goes back to review.
create or replace function public.gallery_report(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me gallery.players := gallery.me(); lim int;
begin
  select hide_after_reports into lim from gallery.settings;
  perform 1 from gallery.posts p where p.id = p_post and p.status = 'approved' and p.player <> me.id for update;
  if not found then return; end if;
  insert into gallery.reports (post, player) values (p_post, me.id) on conflict do nothing;
  if not found then return; end if;
  update gallery.posts p set reports = p.reports + 1,
    status = case when p.reports + 1 >= lim then 'pending' else p.status end
  where p.id = p_post;
end $$;

-- Stop seeing anything from the player who made this post.
create or replace function public.gallery_block(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me gallery.players := gallery.me();
begin
  insert into gallery.blocks (player, blocked)
  select me.id, p.player from gallery.posts p where p.id = p_post and p.player <> me.id
  on conflict do nothing;
end $$;

-- Delete your own post. The game then deletes the pictures.
create or replace function public.gallery_delete(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me gallery.players := gallery.me();
begin
  delete from gallery.posts p where p.id = p_post and p.player = me.id;
end $$;

-- Moderators: 'approve', 'remove', or 'ban' (removes the post and hides everything by that player).
create or replace function public.gallery_moderate(p_post uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform gallery.require_moderator();
  if p_action not in ('approve', 'remove', 'ban') then raise exception 'unknown action'; end if;
  update gallery.posts p set reports = 0, status = case when p_action = 'approve' then 'approved' else 'removed' end where p.id = p_post;
  if p_action = 'ban' then
    update gallery.players a set banned = true from gallery.posts p where p.id = p_post and a.id = p.player and not a.moderator;
  end if;
end $$;

revoke execute on function public.gallery_hello(), public.gallery_list(text, int, int), public.gallery_submit(uuid, int, int, boolean),
  public.gallery_vote(uuid, boolean), public.gallery_report(uuid), public.gallery_block(uuid), public.gallery_delete(uuid),
  public.gallery_moderate(uuid, text) from public, anon;
grant execute on function public.gallery_hello(), public.gallery_list(text, int, int), public.gallery_submit(uuid, int, int, boolean),
  public.gallery_vote(uuid, boolean), public.gallery_report(uuid), public.gallery_block(uuid), public.gallery_delete(uuid),
  public.gallery_moderate(uuid, text) to authenticated;
