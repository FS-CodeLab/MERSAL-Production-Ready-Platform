-- Read-only regression checks. Run after applying the phone-normalization migration.
do $test$
declare
  v record;
begin
  for v in
    select * from (values
      ('0599123456', '+970599123456'),
      ('+970599123456', '+970599123456'),
      ('970599123456', '+970599123456'),
      ('00970599123456', '+970599123456'),
      ('+972599123456', '+970599123456'),
      ('', null::text)
    ) as cases(input, expected)
  loop
    if public.mersal_normalize_phone(v.input) is distinct from v.expected then
      raise exception 'Phone normalization failed for input %, expected %, got %',
        v.input, v.expected, public.mersal_normalize_phone(v.input);
    end if;
  end loop;
end;
$test$;
