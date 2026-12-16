-- MERSAL 004: Gaza delivery zones and directional price matrix configuration.
alter table public.delivery_prices
 add column if not exists included_km numeric(8,2) not null default 5 check(included_km>=0),
 add column if not exists extra_km_rate numeric(10,2) not null default 1.50 check(extra_km_rate>=0),
 add column if not exists minimum_fee numeric(10,2) not null default 7 check(minimum_fee>=0),
 add column if not exists active boolean not null default false;

insert into public.delivery_zones(name,active) values
 ('الرمال',true),
 ('الشجاعية',true),
 ('الزيتون',true),
 ('التفاح',true),
 ('الدرج',true),
 ('الصبرة',true),
 ('النصر',true),
 ('الشيخ رضوان',true),
 ('تل الهوى',true),
 ('الشيخ عجلين',true),
 ('النفق',true),
 ('الشاطئ',true),
 ('المغراقة',true),
 ('الزهراء',true),
 ('جحر الديك',true)
on conflict(name) do update set active=excluded.active;

