-- Restrict checkout RPC to a guarded entry point that rejects null and non-array payloads.
create or replace function public.create_citizen_order_api(
  p_business_id uuid,p_to_zone uuid,p_delivery_address text,p_notes text,p_items jsonb,p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'السلة فارغة أو بصيغة غير صالحة';
  end if;
  if jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>30 then
    raise exception 'السلة فارغة أو تحتوي عددًا غير مسموح من المنتجات';
  end if;
  return public.create_citizen_order_secure(p_business_id,p_to_zone,p_delivery_address,p_notes,p_items,p_idempotency_key);
end; $$;
revoke all on function public.create_citizen_order_secure(uuid,uuid,text,text,jsonb,text) from public,anon,authenticated;
revoke all on function public.create_citizen_order_api(uuid,uuid,text,text,jsonb,text) from public,anon;
grant execute on function public.create_citizen_order_api(uuid,uuid,text,text,jsonb,text) to authenticated;
