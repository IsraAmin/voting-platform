create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.candidates (
  id bigint generated always as identity primary key,
  name text not null check (length(btrim(name)) between 1 and 100),
  gender text not null default 'male' check (gender in ('male','female')),
  photo_url text,
  department text,
  created_at timestamptz not null default now()
);
create table public.settings (
  id boolean primary key default true check (id),
  title text not null default 'التصويت',
  starts_at timestamptz,
  deadline timestamptz,
  bg_color text default '#ffd400',
  shade_color text default '#ffb300',
  button_color text default '#111005'
);
insert into public.settings default values;
create table public.votes (
  device_id uuid primary key,
  candidate_id bigint not null references public.candidates(id) on delete restrict,
  first_voted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index votes_candidate_idx on public.votes(candidate_id);

alter table public.admins enable row level security;
alter table public.candidates enable row level security;
alter table public.settings enable row level security;
alter table public.votes enable row level security;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create policy "read candidates" on public.candidates for select using (true);
create policy "admin insert candidates" on public.candidates for insert to authenticated with check (public.is_admin());
create policy "admin update candidates" on public.candidates for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin delete candidates" on public.candidates for delete to authenticated using (public.is_admin());
create policy "read settings" on public.settings for select using (true);
create policy "admin update settings" on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin select votes" on public.votes for select to authenticated using (public.is_admin());
create policy "admin delete votes" on public.votes for delete to authenticated using (public.is_admin());

create function public.cast_vote(p_device uuid, p_candidate bigint) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_starts timestamptz;
  v_deadline timestamptz;
  v_first timestamptz;
begin
  select starts_at, deadline into v_starts, v_deadline from public.settings;
  if v_starts is not null and now() < v_starts then
    raise exception 'voting_not_started';
  end if;
  if v_deadline is null or now() >= v_deadline then
    raise exception 'voting_closed';
  end if;
  insert into public.votes as v (device_id, candidate_id)
  values (p_device, p_candidate)
  on conflict (device_id) do update
    set candidate_id = excluded.candidate_id, updated_at = now()
    where now() < v.first_voted_at + interval '1 hour'
  returning first_voted_at into v_first;
  if v_first is null then
    raise exception 'vote_locked';
  end if;
  return v_first;
end;
$$;

create function public.my_vote(p_device uuid)
returns table (candidate_id bigint, first_voted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.candidate_id, v.first_voted_at from public.votes v where v.device_id = p_device;
$$;

create function public.get_results()
returns table (candidate_id bigint, name text, total bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, count(v.device_id)
  from public.candidates c
  left join public.votes v on v.candidate_id = c.id
  where public.is_admin()
     or exists (select 1 from public.settings s where s.deadline <= now())
  group by c.id, c.name
  order by count(v.device_id) desc, c.id;
$$;
