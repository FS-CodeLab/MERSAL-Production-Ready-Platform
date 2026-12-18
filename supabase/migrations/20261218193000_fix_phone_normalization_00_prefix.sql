-- Align database phone normalization with the client for international 00 prefixes.
-- Safe schema-only change: no wallet, ledger, payment, or user rows are modified.

create or replace function public.mersal_normalize_phone(p_phone text)
returns text
language sql
immutable
parallel safe
set search_path to public
as $function$
  with cleaned as (
    select regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g') as raw_digits
  ), normalized as (
    select case
      when left(raw_digits, 2) = '00' then substr(raw_digits, 3)
      else raw_digits
    end as digits
    from cleaned
  )
  select case
    when digits = '' then null
    when left(digits, 3) in ('970', '972') then '+970' || substr(digits, 4)
    when left(digits, 1) = '0' then '+970' || substr(digits, 2)
    else '+' || digits
  end
  from normalized;
$function$;
