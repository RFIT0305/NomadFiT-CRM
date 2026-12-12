-- ============================================================
-- NomadFiT CRM v4.0 — схема БД и RLS (Supabase / PostgreSQL)
-- Клубный контур: Admin Web + Client PWA.
-- Личные активы владельца (CoachPro, весы Sonka SK-X60) НЕ хранят данные
-- клиентов клуба целиком — только мосты:
--   * coachpro_status_sync — бинарный статус абонемента (CoachPro → клуб);
--   * body_scans_sync      — краткая карточка замера + начисление NOMAD Coins
--                            (Sonka SK-X60 → клуб; выручка от замеров — отдельной
--                            строкой аналитики, см. view_dfinance).
-- Применение: Supabase → SQL Editor → выполнить целиком.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- Роли пользователей (RBAC) ----------
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('owner','admin','trainer','tech','client')),
  member_id uuid,           -- для role='client'
  full_name text,
  created_at timestamptz not null default now()
);

create or replace function public.has_role(p_role text)
returns boolean language sql stable security definer as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = p_role);
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role in ('owner','admin','trainer','tech'));
$$;

-- ---------- Клиенты ----------
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  name text not null,
  phone text,
  card_no text unique,
  birthday date,
  status text not null default 'active' check (status in ('active','debt','freeze')),
  membership_days int not null default 0,
  freeze_days int not null default 0,
  deposit numeric(12,2) not null default 0,
  nc_balance int not null default 0,
  nc_earned int not null default 0,
  referral_code text unique,
  referred_by uuid references public.members (id),
  goal text,
  coach_pro_linked boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Визиты (для стриков) ----------
create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  visit_date date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists visits_member_date_idx on public.visits (member_id, visit_date);

-- ---------- NOMAD Coins ----------
create table if not exists public.nomad_coins_ledger (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  rule text not null check (rule in ('stories','sonka','streak','referral','early_renew','birthday','spend','manual')),
  amount int not null,                      -- +начисление / -списание
  note text,
  entry_date date not null default current_date,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists nc_ledger_member_idx on public.nomad_coins_ledger (member_id, entry_date);

-- Триггер: баланс клиента всегда согласован с журналом
create or replace function public.nc_apply_balance()
returns trigger language plpgsql as $$
begin
  update public.members
    set nc_balance = nc_balance + new.amount,
        nc_earned  = nc_earned + greatest(new.amount, 0)
  where id = new.member_id;
  return new;
end $$;

drop trigger if exists trg_nc_balance on public.nomad_coins_ledger;
create trigger trg_nc_balance after insert on public.nomad_coins_ledger
  for each row execute function public.nc_apply_balance();

-- ---------- Бар: предзаказы ----------
create table if not exists public.bar_orders (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members (id) on delete set null,
  code text not null,
  items jsonb not null default '[]'::jsonb,  -- [{name, qty, price}]
  status text not null default 'queued' check (status in ('queued','cooking','done','cancelled')),
  pay_method text not null default 'card' check (pay_method in ('cash','card','nc')),
  created_at timestamptz not null default now()
);

-- ---------- Склад: контур А (товарный) и Б (хозяйственный) ----------
create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  contour text not null check (contour in ('A','B')),
  name text not null,
  category text,
  qty numeric(12,3) not null default 0,
  unit text not null default 'шт',
  min_qty numeric(12,3) not null default 0,
  price numeric(12,2) not null default 0,
  updated_at timestamptz not null default now()
);

-- Техкарты списания (продукт → ингредиенты контура А)
create table if not exists public.product_recipes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  yield int not null default 1,
  price numeric(12,2) not null default 0,
  items jsonb not null default '[]'::jsonb     -- [{invId, qty}]
);

-- ---------- Поломки / хоззадачи ----------
create table if not exists public.maintenance_tickets (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  place text,
  priority text not null default 'mid' check (priority in ('low','mid','high')),
  status text not null default 'open' check (status in ('open','in_progress','done')),
  purchases jsonb not null default '[]'::jsonb, -- [{name, qty, approxPrice, bought}]
  cost numeric(12,2) not null default 0,
  linked_expense uuid,
  created_by text,
  created_at date not null default current_date
);

-- ---------- Тренеры: договоры и инициативы ----------
create table if not exists public.trainer_contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  trainer_name text not null,
  type text not null check (type in ('rent','percent')),
  rate numeric(12,2) not null default 0,
  blocks_total int not null default 0,
  blocks_used int not null default 0,
  income_forecast numeric(12,2) not null default 0,
  paid_until date
);

create table if not exists public.trainer_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  trainer_name text not null,
  title text not null,
  text text,
  status text not null default 'new' check (status in ('new','review','done')),
  votes int not null default 0,
  created_at date not null default current_date
);

-- ---------- Финансы: расходы, Z-отчёты, аудит ----------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('Аренда','Зарплата','Хозяйство','Инвентарь','Маркетинг','Коммунальные')),
  title text not null,
  amount numeric(12,2) not null,
  expense_date date not null default current_date,
  method text not null default 'Наличные' check (method in ('Наличные','Карта','Перевод')),
  linked_ticket uuid references public.maintenance_tickets (id),
  created_by text
);

create table if not exists public.z_reports (
  id uuid primary key default gen_random_uuid(),
  report_date date not null default current_date,
  cash numeric(12,2) not null default 0,
  card numeric(12,2) not null default 0,
  nc_spent int not null default 0,
  total numeric(12,2) not null default 0,
  admin_name text
);

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  op text not null,                 -- см. SENSITIVE_OPS в src/lib/rbac.js
  actor text,
  target text,
  details text,
  created_at timestamptz not null default now()
);

-- ---------- Мосты с личными активами владельца ----------
-- Sonka SK-X60: краткая карточка замера (никаких мед.данных — только метрики состава)
create table if not exists public.body_scans_sync (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members (id) on delete cascade,
  device text not null default 'sonka_sk60',
  scan_date date not null default current_date,
  weight numeric(6,2), fat numeric(5,2), muscle numeric(6,2), water numeric(5,2),
  score int,
  revenue numeric(12,2) not null default 0,  -- выручка от замеров — отдельной строкой аналитики
  source_ref text,                           -- id замера в сканере (идемпотентность импорта)
  synced boolean not null default true,
  created_at timestamptz not null default now(),
  unique (device, source_ref)
);

-- CoachPro: бинарный статус абонемента (и ничего больше)
create table if not exists public.coachpro_status_sync (
  member_id uuid primary key references public.members (id) on delete cascade,
  coachpro_share_code text,                  -- CP-XXXX — ссылка на личную карточку в CoachPro
  active boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ---------- Аналитика руководителя (выручка Sonka отдельной строкой) ----------
create or replace view public.view_dfinance as
select
  (select coalesce(sum(amount),0) from public.expenses)                                   as expenses_total,
  (select coalesce(sum(revenue),0) from public.body_scans_sync)                           as scans_revenue,
  (select coalesce(sum(total),0) from public.z_reports)                                   as z_revenue,
  (select count(*) from public.members where status = 'active')                           as active_members;

-- ============================================================
-- RLS
-- ============================================================
alter table public.user_roles              enable row level security;
alter table public.members                 enable row level security;
alter table public.visits                  enable row level security;
alter table public.nomad_coins_ledger      enable row level security;
alter table public.bar_orders              enable row level security;
alter table public.inventory_items         enable row level security;
alter table public.product_recipes         enable row level security;
alter table public.maintenance_tickets     enable row level security;
alter table public.trainer_contracts       enable row level security;
alter table public.trainer_ideas           enable row level security;
alter table public.expenses                enable row level security;
alter table public.z_reports               enable row level security;
alter table public.audit_log               enable row level security;
alter table public.body_scans_sync         enable row level security;
alter table public.coachpro_status_sync    enable row level security;

-- Владелец — полный доступ ко всему
do $$
declare t text;
begin
  foreach t in array array['user_roles','members','visits','nomad_coins_ledger','bar_orders',
    'inventory_items','product_recipes','maintenance_tickets','trainer_contracts','trainer_ideas',
    'expenses','z_reports','audit_log','body_scans_sync','coachpro_status_sync']
  loop
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('create policy owner_all on public.%I for all to authenticated
      using (public.has_role(''owner'')) with check (public.has_role(''owner''))', t);
  end loop;
end $$;

-- Ресепшен: операционные таблицы (клиенты, визиты, монеты, бар, склад, заявки, Z, локеры)
drop policy if exists admin_ops on public.members;
create policy admin_ops on public.members for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));
drop policy if exists admin_ops on public.visits;
create policy admin_ops on public.visits for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));
drop policy if exists admin_ops on public.nomad_coins_ledger;
create policy admin_ops on public.nomad_coins_ledger for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));
drop policy if exists admin_ops on public.bar_orders;
create policy admin_ops on public.bar_orders for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));
drop policy if exists admin_ops on public.inventory_items;
create policy admin_ops on public.inventory_items for all to authenticated
  using (public.has_role('admin') or public.has_role('tech')) with check (public.has_role('admin') or public.has_role('tech'));
drop policy if exists admin_ops on public.product_recipes;
create policy admin_ops on public.product_recipes for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));
drop policy if exists admin_ops on public.z_reports;
create policy admin_ops on public.z_reports for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

-- Техперсонал: заявки и склад контура Б (в inventory — через admin_ops выше)
drop policy if exists tech_tickets on public.maintenance_tickets;
create policy tech_tickets on public.maintenance_tickets for all to authenticated
  using (public.has_role('tech') or public.has_role('admin') or public.has_role('trainer'))
  with check (public.has_role('tech') or public.has_role('admin') or public.has_role('trainer'));

-- Тренер: свои договоры и инициативы (чужие не видит), заявки — через tech_tickets
drop policy if exists trainer_own_contracts on public.trainer_contracts;
create policy trainer_own_contracts on public.trainer_contracts for select to authenticated
  using (public.has_role('trainer') and user_id = auth.uid());
drop policy if exists trainer_own_contracts_w on public.trainer_contracts;
create policy trainer_own_contracts_w on public.trainer_contracts for update to authenticated
  using (public.has_role('trainer') and user_id = auth.uid())
  with check (public.has_role('trainer') and user_id = auth.uid());
drop policy if exists trainer_ideas_own on public.trainer_ideas;
create policy trainer_ideas_own on public.trainer_ideas for all to authenticated
  using (user_id = auth.uid() or public.has_role('owner') or public.has_role('admin'))
  with check (user_id = auth.uid() or public.has_role('owner') or public.has_role('admin'));

-- Клиент (PWA): только своё — карта, визиты, монеты, замеры, статус CoachPro
drop policy if exists client_self_members on public.members;
create policy client_self_members on public.members for select to authenticated
  using (user_id = auth.uid());
drop policy if exists client_self_visits on public.visits;
create policy client_self_visits on public.visits for select to authenticated
  using (exists (select 1 from public.members m where m.id = member_id and m.user_id = auth.uid()));
drop policy if exists client_self_nc on public.nomad_coins_ledger;
create policy client_self_nc on public.nomad_coins_ledger for select to authenticated
  using (exists (select 1 from public.members m where m.id = member_id and m.user_id = auth.uid()));
drop policy if exists client_self_scans on public.body_scans_sync;
create policy client_self_scans on public.body_scans_sync for select to authenticated
  using (exists (select 1 from public.members m where m.id = member_id and m.user_id = auth.uid()));
drop policy if exists client_self_cp on public.coachpro_status_sync;
create policy client_self_cp on public.coachpro_status_sync for select to authenticated
  using (exists (select 1 from public.members m where m.id = member_id and m.user_id = auth.uid()));

-- Аудит: читает только владелец (политика owner_all выше); пишется через security definer
drop policy if exists audit_owner_read on public.audit_log;
create policy audit_owner_read on public.audit_log for select to authenticated
  using (public.has_role('owner'));

-- Импорт замеров с Sonka SK-X60 — только через сервис-ключ (API-мост), не через anon:
-- body_scans_sync вставляется service role из защищённого интеграционного контура
-- (Cloudflare Worker с IP-allowlist / HMAC), клиентских политик вставки НЕТ намеренно.
-- Выручка от замеров видна владельцу в view_dfinance отдельной строкой (scans_revenue).
