-- LP · MED-AKSON — Supabase SQL Editor uchun tayyor sxema.
-- Ushbu faylni to‘g‘ridan-to‘g‘ri Supabase -> SQL Editor -> New Query oynasiga qo‘yib "Run" bosing.

begin;
set local search_path = public, pg_catalog;

CREATE TABLE IF NOT EXISTS users (
  id              serial PRIMARY KEY,
  role            text NOT NULL DEFAULT 'company' CHECK (role IN ('company','operator')),
  name            varchar(120) NOT NULL CHECK (btrim(name) <> ''),
  person          varchar(120) NOT NULL CHECK (btrim(person) <> ''),
  phone           varchar(32) NOT NULL,
  email           varchar(254) NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  address         varchar(240) NOT NULL,
  x               double precision CHECK (x BETWEEN 0 AND 2000),
  y               double precision CHECK (y BETWEEN 0 AND 1050),
  password_hash   text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK ((x IS NULL) = (y IS NULL))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash      text PRIMARY KEY,
  user_id         integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf            text NOT NULL,
  expires_at      timestamptz NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS sessions_owner_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS rate_limits (
  key_hash        text PRIMARY KEY,
  hits            integer NOT NULL CHECK (hits >= 0),
  resets_at       timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS limits_expiry_idx ON rate_limits(resets_at);

CREATE TABLE IF NOT EXISTS pickups (
  id               serial PRIMARY KEY,
  user_id          integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  company_name     varchar(120) NOT NULL,
  contact_name     varchar(120) NOT NULL,
  phone            varchar(32) NOT NULL,
  address          varchar(240) NOT NULL,
  x                double precision CHECK (x BETWEEN 0 AND 2000),
  y                double precision CHECK (y BETWEEN 0 AND 1050),
  material         smallint NOT NULL CHECK (material BETWEEN 0 AND 4),
  pu               boolean NOT NULL,
  quantity         numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit             text NOT NULL CHECK (unit IN ('kg','tonna','qop')),
  sack_kg          numeric(12,3) CHECK (sack_kg > 0),
  requested_day    date NOT NULL,
  slot             varchar(11) NOT NULL,
  note             varchar(500) NOT NULL DEFAULT '',
  photo            text CHECK (octet_length(photo) <= 1398130),
  status           text NOT NULL DEFAULT 'waiting'
                   CHECK (status IN ('waiting','clarify','proposed','agreed','done','cancelled')),
  scheduled_at     timestamptz,
  scheduled_until  timestamptz,
  actual_kg        numeric(12,3) CHECK (actual_kg > 0),
  completed_at     timestamptz,
  completed_by     integer REFERENCES users(id) ON DELETE RESTRICT,
  company_unread   boolean NOT NULL DEFAULT false,
  operator_unread  boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK ((x IS NULL) = (y IS NULL)),
  CHECK (unit <> 'qop' OR quantity = trunc(quantity)),
  CHECK (unit = 'qop' OR sack_kg IS NULL),
  CHECK ((scheduled_at IS NULL) = (scheduled_until IS NULL)),
  CHECK (scheduled_until > scheduled_at),
  CHECK ((scheduled_at IS NOT NULL) = (status IN ('proposed','agreed','done'))),
  CHECK (pu OR scheduled_at IS NULL),
  CHECK ((status = 'done') = (actual_kg IS NOT NULL)),
  CHECK ((status = 'done') = (completed_at IS NOT NULL)),
  CHECK ((status = 'done') = (completed_by IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS pickups_owner_idx ON pickups(user_id, id DESC);
CREATE INDEX IF NOT EXISTS pickups_dispatch_idx ON pickups(status, scheduled_at);
CREATE INDEX IF NOT EXISTS pickups_complete_idx ON pickups(completed_at DESC)
  WHERE status = 'done';

CREATE TABLE IF NOT EXISTS pickup_messages (
  id          serial PRIMARY KEY,
  pickup_id   integer NOT NULL REFERENCES pickups(id) ON DELETE CASCADE,
  sender_id   integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  is_operator boolean NOT NULL,
  action      varchar(24) NOT NULL,
  body        varchar(1200) NOT NULL CHECK (btrim(body) <> ''),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_pickup_idx ON pickup_messages(pickup_id, id);
CREATE INDEX IF NOT EXISTS messages_sender_idx ON pickup_messages(sender_id);

CREATE TABLE IF NOT EXISTS receipts (
  pickup_id   integer PRIMARY KEY REFERENCES pickups(id) ON DELETE RESTRICT,
  number      varchar(40) NOT NULL UNIQUE,
  issued_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trips (
  id          serial PRIMARY KEY,
  operator_id integer NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  day         date NOT NULL,
  capacity    integer NOT NULL CHECK (capacity > 0),
  kg          numeric(12,3) NOT NULL CHECK (kg > 0 AND kg <= capacity),
  km          numeric(12,3) NOT NULL CHECK (km >= 0),
  departure   integer NOT NULL CHECK (departure >= 0),
  arrival     integer NOT NULL CHECK (arrival >= departure),
  fingerprint varchar(64) NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trips_day_idx ON trips(day DESC, id DESC);
CREATE INDEX IF NOT EXISTS trips_operator_idx ON trips(operator_id);

CREATE TABLE IF NOT EXISTS trip_stops (
  trip_id       integer NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  pickup_id     integer NOT NULL REFERENCES pickups(id) ON DELETE RESTRICT,
  position      integer NOT NULL CHECK (position > 0),
  eta           integer NOT NULL CHECK (eta BETWEEN 0 AND 1439),
  x             double precision NOT NULL,
  y             double precision NOT NULL,
  kg            numeric(12,3) NOT NULL CHECK (kg > 0),
  starts_at     timestamptz NOT NULL,
  ends_at       timestamptz NOT NULL,
  PRIMARY KEY (trip_id, position),
  UNIQUE (trip_id, pickup_id)
);
CREATE INDEX IF NOT EXISTS trip_stops_pickup_idx ON trip_stops(pickup_id);

CREATE TABLE IF NOT EXISTS telegram_links (
  user_id      integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  chat_id      bigint UNIQUE CHECK (chat_id > 0),
  lead         smallint NOT NULL DEFAULT 30 CHECK (lead IN (15,30,60)),
  code_hash    varchar(64) UNIQUE,
  expires_at   timestamptz,
  pending_chat bigint CHECK (pending_chat > 0),
  CHECK ((code_hash IS NULL) = (expires_at IS NULL)),
  CHECK (chat_id IS NULL OR (code_hash IS NULL AND pending_chat IS NULL))
);

CREATE TABLE IF NOT EXISTS telegram_notices (
  pickup_id    integer NOT NULL REFERENCES pickups(id) ON DELETE CASCADE,
  scheduled_at timestamptz NOT NULL,
  state        text NOT NULL DEFAULT 'sending' CHECK (state IN ('sending','sent','failed','retry')),
  attempts     integer NOT NULL DEFAULT 1,
  next_try     timestamptz,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pickup_id, scheduled_at)
);


-- v3. Existing public.* rows and integer IDs stay in place. Users created in
-- v2 need a verified Auth account linked by a trusted administrator. No raw
-- password hashes, sessions, Telegram codes or unrestricted writes on the API.
alter table public.users alter column password_hash drop not null;
alter table public.users add column if not exists auth_uid uuid references auth.users(id) on delete set null;
create unique index if not exists lp_auth_user_idx on public.users(auth_uid);
alter table public.pickups add column if not exists costs jsonb;
alter table public.pickups add column if not exists operator_info jsonb;

revoke all on public.users, public.sessions, public.rate_limits, public.pickups,
  public.pickup_messages, public.receipts, public.trips, public.trip_stops,
  public.telegram_links, public.telegram_notices from public, anon, authenticated;
grant select (id, role, name, person, email, address, phone, x, y) on public.users to authenticated;
grant select (user_id, lead) on public.telegram_links to authenticated;
grant select on public.pickups, public.pickup_messages, public.receipts,
  public.trips, public.trip_stops to authenticated;
alter table public.users enable row level security;
alter table public.sessions enable row level security;
alter table public.rate_limits enable row level security;
alter table public.pickups enable row level security;
alter table public.pickup_messages enable row level security;
alter table public.receipts enable row level security;
alter table public.telegram_links enable row level security;
alter table public.telegram_notices enable row level security;
alter table public.trips enable row level security;
alter table public.trip_stops enable row level security;

-- Subqueries see only the caller's RLS-filtered account and pickups.
drop policy if exists lp_self on public.users;
create policy lp_self on public.users for select to authenticated using (auth_uid = (select auth.uid()));
drop policy if exists lp_preferences on public.telegram_links;
create policy lp_preferences on public.telegram_links for select to authenticated
  using (user_id in (select id from public.users));
drop policy if exists lp_pickups on public.pickups;
create policy lp_pickups on public.pickups for select to authenticated using (
  exists (select 1 from public.users u where u.role = 'operator' or u.id = pickups.user_id)
);
drop policy if exists lp_messages on public.pickup_messages;
create policy lp_messages on public.pickup_messages for select to authenticated
  using (pickup_id in (select id from public.pickups));
drop policy if exists lp_receipts on public.receipts;
create policy lp_receipts on public.receipts for select to authenticated
  using (pickup_id in (select id from public.pickups));
drop policy if exists lp_trips on public.trips;
create policy lp_trips on public.trips for select to authenticated
  using (exists (select 1 from public.users where role='operator'));
drop policy if exists lp_stops on public.trip_stops;
create policy lp_stops on public.trip_stops for select to authenticated
  using (exists (select 1 from public.users where role='operator'));

-- Shared validation. Role, ID, email, timestamp and receipt number never
-- come from user_metadata or a request payload.
create or replace function public.lp_check_contact(d jsonb) returns void
language plpgsql set search_path = pg_catalog as $$
begin
  if not coalesce(
    length(btrim(d->>'name')) between 2 and 120 and
    length(btrim(d->>'person')) between 2 and 120 and
    length(btrim(d->>'address')) between 3 and 240 and
    (d->>'phone') ~ '^\+?[0-9 ()-]{7,32}$' and
    length(regexp_replace(d->>'phone', '[^0-9]','','g')) between 7 and 15,
    false) then raise exception 'Aloqa ma’lumotlarini tekshiring.'; end if;
end; $$;
revoke all on function public.lp_check_contact(jsonb) from public, anon, authenticated;

create or replace function public.lp_profile() returns jsonb
language plpgsql security definer set search_path = pg_catalog as $$
declare
  u public.users%rowtype; d jsonb; mail text;
begin
  if auth.uid() is null then raise exception 'Avval hisobga kiring.'; end if;
  select * into u from public.users where auth_uid = auth.uid();
  if not found then
    select lower(email), raw_user_meta_data->'lp' into mail,d
    from auth.users where id = auth.uid() and email_confirmed_at is not null;
    if mail is null then raise exception 'Emailni tasdiqlang.'; end if;
    if exists (select 1 from public.users where email=mail) then
      raise exception 'Avvalgi hisobni ulash uchun administratorga murojaat qiling.';
    end if;
    perform public.lp_check_contact(d);
    insert into public.users(auth_uid,role,email,name,person,address,phone,x,y)
      values (auth.uid(),'company',mail,d->>'name',d->>'person',d->>'address',d->>'phone',
        (d->>'x')::float8,(d->>'y')::float8) returning * into u;
  end if;
  return jsonb_build_object('id',u.id,'role',u.role,'name',u.name,'person',u.person,'phone',u.phone,
     'address',u.address,'email',u.email,'x',u.x,'y',u.y);
end; $$;
revoke all on function public.lp_profile() from public, anon;
grant execute on function public.lp_profile() to authenticated;

create or replace function public.lp_window(d date, slot text) returns void
language plpgsql set search_path = pg_catalog as $$
begin
  if d is null or not isfinite(d) or slot is null or
     slot not in ('09:00–18:00','09:00–12:00','12:00–15:00','15:00–18:00','14:00–17:00')
    then raise exception 'Vaqt yoki sanani tekshiring.'; end if;
  if (d + right(slot,5)::time) <= (now() at time zone 'Asia/Tashkent') then
    raise exception 'Kelajakdagi vaqtni tanlang.';
  end if;
end; $$;
revoke all on function public.lp_window(date,text) from public, anon, authenticated;

create or replace function public.lp_check_costs(c jsonb, actual numeric) returns void
language plpgsql set search_path = pg_catalog as $$
declare
  i jsonb; q numeric; n numeric; total numeric := 0;
begin
  if c is null or c = 'null'::jsonb then return; end if;
  if not coalesce(jsonb_typeof(c->'estimated')='boolean' and jsonb_typeof(c->'items')='array'
      and jsonb_typeof(c->'work')='string' and length(btrim(c->>'work')) between 1 and 500
      and jsonb_typeof(c->'note')='string' and length(c->>'note') <= 800,false)
    then raise exception 'Ish va materiallarni tekshiring.'; end if;
  if jsonb_array_length(c->'items')>30 then raise exception 'Materiallar soni 30 dan oshmasin.'; end if;
  for i in select value from jsonb_array_elements(
    (c->'items') || jsonb_build_array(jsonb_build_object('price',c->'price'),
    jsonb_build_object('price',c->'extra'))) loop
    if i->>'price' is not null then
      n := (i->>'price')::numeric;
      if jsonb_typeof(i->'price') <> 'number' or n < 0 or n > 1000000000 or n <> trunc(n)
        then raise exception 'Narx yoki xarajatni tekshiring.'; end if;
    end if;
  end loop;
  total := round(actual * coalesce((c->>'price')::numeric,0)) + coalesce((c->>'extra')::numeric,0);
  for i in select value from jsonb_array_elements(c->'items') loop
    q := (i->>'qty')::numeric;
    if not coalesce(jsonb_typeof(i->'name')='string' and length(btrim(i->>'name')) between 1 and 80 and
       (i->>'unit') in ('kg','tonna','qop','dona','litr','m') and
       jsonb_typeof(i->'qty')='number' and q > 0 and q < 1000000 and round(q,3)=q and
       ((i->>'unit') not in ('qop','dona') or trunc(q)=q),false)
      then raise exception 'Material va miqdorni tekshiring.'; end if;
    total := total + round(q * coalesce((i->>'price')::numeric,0));
  end loop;
  if total > 9007199254740991 then raise exception 'Hisob summasi juda katta.'; end if;
end; $$;
revoke all on function public.lp_check_costs(jsonb,numeric) from public, anon, authenticated;

-- Each operation is one database transaction. Recheck the authenticated
-- actor, ownership, allowed transition and revision while holding the row lock.
create or replace function public.lp_commit(kind text,payload jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog as $$
declare
  u public.users%rowtype;
  p public.pickups%rowtype;
  op boolean;
  clock_at timestamptz := clock_timestamp();
  act text := payload->>'action';
  d jsonb := payload->'patch';
  t_id integer;
  counter integer := 0;
  s jsonb;
  stop_kg numeric;
  total_kg numeric := 0;
begin
  select * into u from public.users where auth_uid=auth.uid();
  if not found then raise exception 'Hisob topilmadi.'; end if;
  op := u.role='operator';
  if kind='profile' then
    perform public.lp_check_contact(payload);
    update public.users set name=payload->>'name',person=payload->>'person',phone=payload->>'phone',
      address=payload->>'address',x=(payload->>'x')::float8,y=(payload->>'y')::float8,updated_at=clock_at
      where id=u.id;
    return 'true'::jsonb;
  elsif kind='telegram' and not op then
    insert into public.telegram_links(user_id,lead) values (u.id,(payload->>'lead')::smallint)
      on conflict(user_id) do update set lead=excluded.lead;
    return 'true'::jsonb;
  elsif kind='create' and not op then
    perform public.lp_check_contact(payload);
    perform public.lp_window((payload->>'requested_day')::date,payload->>'slot');
    if payload->>'photo' is not null and payload->>'photo' !~ '^data:image/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$'
      then raise exception 'Surat formatini tekshiring.'; end if;
    if not coalesce((payload->>'quantity')::numeric between 0.001 and 99999999,false)
      then raise exception 'Miqdorni tekshiring.'; end if;
    insert into public.pickups(user_id,company_name,contact_name,phone,address,x,y,material,pu,quantity,
      unit,requested_day,slot,note,photo)
      values (u.id,payload->>'name',payload->>'person',payload->>'phone',payload->>'address',
        (payload->>'x')::float8,(payload->>'y')::float8,(payload->>'material')::smallint,
        (payload->>'pu')::boolean,(payload->>'quantity')::numeric,payload->>'unit',
        (payload->>'requested_day')::date,payload->>'slot',coalesce(payload->>'note',''),payload->>'photo')
      returning * into p;
    act := 'create';
  elsif kind='action' then
    select * into p from public.pickups where id=(payload->>'id')::int and (op or user_id=u.id) for update;
    if not found then raise exception 'Ariza topilmadi.'; end if;
    if p.updated_at is distinct from (payload->>'revision')::timestamptz
      then raise exception 'Holat o‘zgardi. Arizani yangilang.'; end if;
    if act='read' then
      if op then update public.pickups set operator_unread=false where id=p.id;
      else update public.pickups set company_unread=false where id=p.id; end if;
      return to_jsonb(p.id);
    end if;
    if p.status in ('done','cancelled') then raise exception 'Bu ariza yopilgan.'; end if;
    if act='propose' and op and p.pu and p.status in ('agreed','proposed','waiting') then
      p.status := 'proposed';
      p.scheduled_at := (d->>'scheduled_at')::timestamptz;
      p.scheduled_until := (d->>'scheduled_until')::timestamptz;
      if p.scheduled_at<=clock_at or not isfinite(p.scheduled_at) or not isfinite(p.scheduled_until) or
         (p.scheduled_at at time zone 'Asia/Tashkent')::date <> (p.scheduled_until at time zone 'Asia/Tashkent')::date
        then raise exception 'Kelajakdagi vaqtni tanlang.'; end if;
    elsif act='agree' and not op and p.status='proposed' and p.scheduled_until>clock_at then
      p.status := 'agreed';
    elsif act='reschedule' and not op and p.status in ('proposed','agreed') then
      p.status := 'waiting';
      p.requested_day := (d->>'requested_day')::date;
      p.slot := d->>'slot';
      perform public.lp_window(p.requested_day,p.slot);
      p.scheduled_at := null; p.scheduled_until := null;
    elsif act='clarify' and op and p.status='waiting' then
      p.status := 'clarify';
    elsif act='reply' and not op and p.status='clarify' then
      p.status := 'waiting'; p.pu := p.pu or coalesce((d->>'pu')::boolean,false);
    elsif act='cancel' then
      p.status := 'cancelled'; p.scheduled_at := null; p.scheduled_until := null;
    elsif act='pin' then
      p.x := (d->>'x')::float8; p.y := (d->>'y')::float8;
    elsif act='weigh' and op and p.unit='qop' then
      p.sack_kg := (d->>'sack_kg')::numeric;
      if p.sack_kg is null then raise exception 'Qoplar vaznini kiriting.'; end if;
    elsif act='complete' and op and p.status='agreed' then
      p.status := 'done'; p.actual_kg := (d->>'actual_kg')::numeric;
      if not coalesce(p.actual_kg between 0.001 and 99999999,false)
        then raise exception 'Haqiqiy vaznni tekshiring.'; end if;
      p.completed_at := clock_at; p.completed_by := u.id;
      p.costs := nullif(d->'costs','null'::jsonb);
      perform public.lp_check_costs(p.costs,p.actual_kg);
      p.operator_info := jsonb_build_object('name',u.name,'person',u.person,'phone',u.phone);
    elsif act='message' then null;
    else raise exception 'Bu amal yoki holatga ruxsat yo‘q.';
    end if;
    update public.pickups set status=p.status,scheduled_at=p.scheduled_at,scheduled_until=p.scheduled_until,
      requested_day=p.requested_day,slot=p.slot,pu=p.pu,x=p.x,y=p.y,sack_kg=p.sack_kg,actual_kg=p.actual_kg,
      completed_at=p.completed_at,completed_by=p.completed_by,costs=p.costs,operator_info=p.operator_info,
      company_unread=op,operator_unread=not op,updated_at=clock_at where id=p.id;
    if p.status='done' then
      insert into public.receipts(pickup_id,number,issued_at)
        values (p.id,'LP-' || p.id || '/' || to_char(clock_at at time zone 'Asia/Tashkent','YYYY'),clock_at);
    end if;
  elsif kind='trip' and op then
    if not coalesce((payload->>'fingerprint') ~ '^[a-f0-9]{64}$' and jsonb_typeof(payload->'stops')='array'
      and (payload->>'day')::date >= (clock_at at time zone 'Asia/Tashkent')::date,false)
      then raise exception 'Reys ma’lumotlarini tekshiring.'; end if;
    insert into public.trips(operator_id,day,capacity,kg,km,departure,arrival,fingerprint)
      values(u.id,(payload->>'day')::date,(payload->>'capacity')::int,(payload->>'kg')::numeric,
        (payload->>'km')::numeric,(payload->>'departure')::int,(payload->>'arrival')::int,payload->>'fingerprint')
      on conflict (fingerprint) do nothing returning id into t_id;
    if t_id is null then
      select id into t_id from public.trips where fingerprint=payload->>'fingerprint';
      return jsonb_build_object('id',t_id,'existed',true);
    end if;
    for s in select value from jsonb_array_elements(payload->'stops') loop
      select * into p from public.pickups where id=(s->>'id')::int and status='agreed' and
        updated_at=(s->>'revision')::timestamptz and (scheduled_at at time zone 'Asia/Tashkent')::date=(payload->>'day')::date
        for share;
      if not found then raise exception 'Reys o‘zgardi. Qayta hisoblang.'; end if;
      counter := counter + 1;
      stop_kg := case p.unit when 'tonna' then p.quantity*1000 when 'qop' then p.sack_kg else p.quantity end;
      total_kg := total_kg + stop_kg;
      insert into public.trip_stops(trip_id,pickup_id,position,eta,x,y,kg,starts_at,ends_at)
        values(t_id,p.id,counter,(s->>'eta')::int,p.x,p.y,stop_kg,p.scheduled_at,p.scheduled_until);
    end loop;
    if counter=0 or total_kg <> (payload->>'kg')::numeric then raise exception 'Yuk vaznini tekshiring.'; end if;
    return jsonb_build_object('id',t_id,'existed',false);
  else raise exception 'Bu amal uchun ruxsat yo‘q.';
  end if;
  insert into public.pickup_messages(pickup_id,sender_id,is_operator,action,body,created_at)
    values(p.id,u.id,op,act,payload->>'text',clock_at);
  return to_jsonb(p.id);
end; $$;
revoke all on function public.lp_commit(text,jsonb) from public, anon;
grant execute on function public.lp_commit(text,jsonb) to authenticated;
commit;

