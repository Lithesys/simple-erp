alter table public.debt_items
  add column default_quantity numeric(14, 3) not null default 0
  check (default_quantity >= 0);

alter table public.debts
  add column transaction_type text not null default 'debt'
  check (transaction_type in ('debt', 'repayment'));

alter table public.debts
  add column legacy_paid_debt_id uuid references public.debts(id) on delete cascade;
create unique index debts_legacy_paid_debt_id_idx
  on public.debts (legacy_paid_debt_id)
  where legacy_paid_debt_id is not null;

-- Keep the old paid rows as the original debt transactions and add an explicit
-- repayment transaction so their balance remains zero in the new ledger.
insert into public.debts (
  customer_id,
  debt_item,
  debt_item_id,
  quantity,
  debt_date,
  transaction_type,
  legacy_paid_debt_id,
  created_by
)
select
  d.customer_id,
  d.debt_item,
  d.debt_item_id,
  d.quantity,
  d.paid_date,
  'repayment',
  d.id,
  d.created_by
from public.debts as d
where d.transaction_type = 'debt'
  and d.paid_date is not null;

create or replace function public.guard_debt_transaction_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_key text;
  v_new_key text;
  v_old_balance numeric := 0;
  v_new_balance numeric := 0;
  v_delta numeric := 0;
  v_exclude_id uuid;
begin
  if tg_op = 'DELETE' and old.transaction_type = 'debt' then
    delete from public.debts where legacy_paid_debt_id = old.id;
  end if;

  if tg_op = 'UPDATE'
    and old.customer_id = new.customer_id
    and old.debt_item = new.debt_item
    and old.quantity = new.quantity
    and old.transaction_type = new.transaction_type then
    -- The catalog's ON DELETE SET NULL cascade changes only this foreign key.
    return new;
  end if;

  if tg_op <> 'INSERT' then
    v_exclude_id := old.id;
    v_old_key := old.customer_id::text || ':' || coalesce(
      old.debt_item_id::text,
      lower(btrim(old.debt_item))
    );
  end if;
  if tg_op <> 'DELETE' then
    v_new_key := new.customer_id::text || ':' || coalesce(
      new.debt_item_id::text,
      lower(btrim(new.debt_item))
    );
  end if;

  if v_old_key is not null and v_new_key is not null and v_old_key <> v_new_key then
    if v_old_key < v_new_key then
      perform pg_advisory_xact_lock(hashtextextended(v_old_key, 0));
      perform pg_advisory_xact_lock(hashtextextended(v_new_key, 0));
    else
      perform pg_advisory_xact_lock(hashtextextended(v_new_key, 0));
      perform pg_advisory_xact_lock(hashtextextended(v_old_key, 0));
    end if;
  elsif v_old_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_old_key, 0));
  elsif v_new_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_new_key, 0));
  end if;

  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and v_old_key <> v_new_key) then
    select coalesce(sum(case when d.transaction_type = 'debt' then d.quantity else -d.quantity end), 0)
      into v_old_balance
    from public.debts as d
    where d.id is distinct from old.id
      and d.customer_id = old.customer_id
      and coalesce(d.debt_item_id::text, lower(btrim(d.debt_item))) =
          coalesce(old.debt_item_id::text, lower(btrim(old.debt_item)));
    if v_old_balance < 0 then
      raise check_violation using message = 'This transaction would make the debt balance negative.';
    end if;
  end if;

  if tg_op <> 'DELETE' then
    select coalesce(sum(case when d.transaction_type = 'debt' then d.quantity else -d.quantity end), 0)
      into v_new_balance
    from public.debts as d
    where d.id is distinct from v_exclude_id
      and d.customer_id = new.customer_id
      and coalesce(d.debt_item_id::text, lower(btrim(d.debt_item))) =
          coalesce(new.debt_item_id::text, lower(btrim(new.debt_item)));
    v_delta := case when new.transaction_type = 'debt' then new.quantity else -new.quantity end;
    if v_new_balance + v_delta < 0 then
      raise check_violation using message = 'Repayment cannot exceed the outstanding debt balance.';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger debts_balance_guard
  before insert or update or delete on public.debts
  for each row execute function public.guard_debt_transaction_balance();

revoke all on function public.guard_debt_transaction_balance() from public, anon, authenticated;

create or replace function public.update_debt_item(
  p_item_id uuid,
  p_name text,
  p_default_quantity numeric
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if not public.user_has_permission('debts.update') then
    raise insufficient_privilege using message = 'Missing permission: debts.update';
  end if;
  if length(v_name) not between 1 and 160 then
    raise check_violation using message = 'Debt type name must be between 1 and 160 characters.';
  end if;
  if p_default_quantity is null or p_default_quantity < 0 then
    raise check_violation using message = 'Default quantity must be zero or greater.';
  end if;

  update public.debt_items
  set name = v_name,
      default_quantity = p_default_quantity
  where id = p_item_id;
  if not found then
    raise no_data_found using message = 'Debt type not found.';
  end if;

  update public.debts
  set debt_item = v_name
  where debt_item_id = p_item_id;
end;
$$;

revoke all on function public.update_debt_item(uuid, text, numeric) from public, anon;
grant execute on function public.update_debt_item(uuid, text, numeric) to authenticated;

drop function public.search_debts(text, text, uuid, text, date, date, integer, integer, text, text);

create function public.search_debts(
  p_query text default '',
  p_status text default 'all',
  p_customer_id uuid default null,
  p_item text default null,
  p_from date default null,
  p_to date default null,
  p_limit integer default 20,
  p_offset integer default 0,
  p_sort text default 'debt_date',
  p_direction text default 'desc'
)
returns table (
  id uuid,
  customer_id uuid,
  customer_name text,
  debt_item_id uuid,
  debt_item text,
  quantity numeric,
  debt_date date,
  paid_date date,
  total_debt numeric,
  total_paid numeric,
  total_rows bigint,
  total_quantity numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with ledger as materialized (
    select
      d.id,
      d.customer_id,
      c.name as customer_name,
      d.debt_item_id,
      coalesce(i.name, d.debt_item) as debt_item,
      d.quantity,
      d.debt_date,
      d.transaction_type
    from public.debts as d
    join public.customers as c on c.id = d.customer_id
    left join public.debt_items as i on i.id = d.debt_item_id
  ),
  balances as materialized (
    select
      (array_agg(l.id order by l.id))[1] as id,
      l.customer_id,
      l.customer_name,
      l.debt_item_id,
      l.debt_item,
      coalesce(sum(l.quantity) filter (where l.transaction_type = 'debt'), 0) as total_debt,
      coalesce(sum(l.quantity) filter (where l.transaction_type = 'repayment'), 0) as total_paid,
      sum(case when l.transaction_type = 'debt' then l.quantity else -l.quantity end) as quantity,
      max(l.debt_date) filter (where l.transaction_type = 'debt') as debt_date,
      max(l.debt_date) filter (where l.transaction_type = 'repayment') as last_repayment_date
    from ledger as l
    group by l.customer_id, l.customer_name, l.debt_item_id, l.debt_item
  ),
  matches as materialized (
    select
      b.id,
      b.customer_id,
      b.customer_name,
      b.debt_item_id,
      b.debt_item,
      greatest(b.quantity, 0) as quantity,
      b.debt_date,
      b.last_repayment_date as paid_date,
      b.total_debt,
      b.total_paid
    from balances as b
    where
      (coalesce(p_query, '') = '' or public.search_matches(p_query, b.customer_name || ' ' || b.debt_item))
      and (p_status not in ('paid', 'unpaid') or (b.quantity <= 0) = (p_status = 'paid'))
      and (p_customer_id is null or b.customer_id = p_customer_id)
      and (p_item is null or b.debt_item = p_item)
      and exists (
        select 1 from ledger as l
        where l.customer_id = b.customer_id
          and coalesce(l.debt_item_id::text, lower(btrim(l.debt_item))) =
              coalesce(b.debt_item_id::text, lower(btrim(b.debt_item)))
          and (p_from is null or l.debt_date >= p_from)
          and (p_to is null or l.debt_date <= p_to)
      )
  )
  select
    m.id,
    m.customer_id,
    m.customer_name,
    m.debt_item_id,
    m.debt_item,
    m.quantity,
    m.debt_date,
    m.paid_date,
    m.total_debt,
    m.total_paid,
    count(*) over () as total_rows,
    coalesce(sum(m.quantity) over (), 0) as total_quantity
  from matches as m
  order by
    case when p_sort = 'customer_name' and p_direction = 'asc' then m.customer_name end asc nulls last,
    case when p_sort = 'customer_name' and p_direction = 'desc' then m.customer_name end desc nulls last,
    case when p_sort = 'debt_item' and p_direction = 'asc' then m.debt_item end asc nulls last,
    case when p_sort = 'debt_item' and p_direction = 'desc' then m.debt_item end desc nulls last,
    case when p_sort = 'quantity' and p_direction = 'asc' then m.quantity end asc nulls last,
    case when p_sort = 'quantity' and p_direction = 'desc' then m.quantity end desc nulls last,
    case when p_sort = 'debt_date' and p_direction = 'asc' then m.debt_date end asc nulls last,
    case when p_sort = 'debt_date' and p_direction = 'desc' then m.debt_date end desc nulls last,
    case when p_sort = 'paid_date' and p_direction = 'asc' then m.paid_date end asc nulls last,
    case when p_sort = 'paid_date' and p_direction = 'desc' then m.paid_date end desc nulls last,
    m.debt_date desc nulls last,
    m.id desc
  limit greatest(1, least(coalesce(p_limit, 20), 100))
  offset greatest(0, coalesce(p_offset, 0));
$$;

revoke all on function public.search_debts(text, text, uuid, text, date, date, integer, integer, text, text)
  from public, anon;
grant execute on function public.search_debts(text, text, uuid, text, date, date, integer, integer, text, text)
  to authenticated;
