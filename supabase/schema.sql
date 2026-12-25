-- Riffle spending limits. Paste into the Supabase SQL editor and run once.
-- Only the server (secret key) can touch any of this.

create table if not exists public.clip_ledger (
  id         uuid primary key default gen_random_uuid(),
  visitor    text not null,
  job        text unique,
  cost_usd   numeric(10, 4) not null check (cost_usd >= 0),
  state      text not null default 'held' check (state in ('held', 'spent', 'returned')),
  day        date not null default ((now() at time zone 'Asia/Kolkata')::date),
  created_at timestamptz not null default now()
);

create index if not exists clip_ledger_day_visitor on public.clip_ledger (day, visitor);

alter table public.clip_ledger enable row level security;
revoke all on public.clip_ledger from anon, authenticated;

-- Reserve budget before calling OpenRouter. The lock means two requests at the same
-- moment cannot both take the last of the day's money.
create or replace function public.hold_clip(
  p_visitor text, p_cost numeric, p_per_visitor int, p_daily_usd numeric
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  spent numeric;
  used  int;
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('riffle-day'));
  select coalesce(sum(cost_usd), 0) into spent
    from public.clip_ledger where day = today and state <> 'returned';
  if spent + p_cost > p_daily_usd then
    return jsonb_build_object('ok', false, 'why', 'day');
  end if;
  select count(*) into used
    from public.clip_ledger where day = today and visitor = p_visitor and state <> 'returned';
  if used >= p_per_visitor then
    return jsonb_build_object('ok', false, 'why', 'visitor');
  end if;
  insert into public.clip_ledger (visitor, cost_usd) values (p_visitor, p_cost) returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;

create or replace function public.attach_clip(p_id uuid, p_job text) returns void
language sql security definer set search_path = '' as $$
  update public.clip_ledger set job = p_job where id = p_id and state = 'held';
$$;

create or replace function public.release_clip(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.clip_ledger set state = 'returned' where id = p_id and state = 'held' and job is null;
$$;

-- Swap the estimate for the real price, or hand the budget back if the clip failed.
create or replace function public.settle_clip(p_job text, p_cost numeric, p_ok boolean) returns void
language sql security definer set search_path = '' as $$
  update public.clip_ledger
     set state = case when p_ok or coalesce(p_cost, 0) > 0 then 'spent' else 'returned' end,
         cost_usd = coalesce(p_cost, cost_usd)
   where job = p_job and state = 'held';
$$;

create or replace function public.clips_left(
  p_visitor text, p_per_visitor int, p_daily_usd numeric
) returns int language sql stable security definer set search_path = '' as $$
  select case
    when coalesce(sum(cost_usd), 0) >= p_daily_usd then 0
    else greatest(0, p_per_visitor - (count(*) filter (where visitor = p_visitor))::int)
  end
  from public.clip_ledger
  where day = (now() at time zone 'Asia/Kolkata')::date and state <> 'returned';
$$;

revoke execute on function
  public.hold_clip(text, numeric, int, numeric), public.attach_clip(uuid, text),
  public.release_clip(uuid), public.settle_clip(text, numeric, boolean),
  public.clips_left(text, int, numeric)
from public, anon, authenticated;
grant execute on function
  public.hold_clip(text, numeric, int, numeric), public.attach_clip(uuid, text),
  public.release_clip(uuid), public.settle_clip(text, numeric, boolean),
  public.clips_left(text, int, numeric)
to service_role;
