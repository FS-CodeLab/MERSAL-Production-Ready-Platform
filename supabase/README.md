# نشر خدمات Supabase – مِرسال

## قاعدة البيانات
نفّذ migrations بالترتيب من SQL Editor:
1. migrations/001_init.sql
2. migrations/002_professional_onboarding_wallet.sql
3. migrations/003_private_professional_storage.sql
4. migrations/004_gaza_delivery_pricing.sql
5. migrations/005_admin_rpc_permissions.sql
6. migrations/006_business_catalog.sql

## Phone + Password Authentication (بدون OTP)
- فعّل Phone provider في Authentication > Providers.
- عطّل Phone/SMS confirmations حتى لا يُرسل رمز OTP، ويجب أن يعيد signUp جلسة دخول فوراً.
- لا حاجة لمزود SMS حالياً.
- استخدم رقم الهاتف بصيغة E.164 مثل +970594344675.
- راجع `AUTH-NO-OTP.md` و`config.toml`. لا تطبق إعدادات CLI على مشروع مستضاف قبل مراجعة `supabase config diff` والتأكد من project ref.

## Edge Function
~~~sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
supabase secrets set SUPABASE_ANON_KEY="YOUR_ANON_KEY"
supabase secrets set SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
supabase functions deploy mersal-api
~~~

لا تضع SUPABASE_SERVICE_ROLE_KEY في أي ملف Frontend أو GitHub public. لا تضع أسرار مزود الدفع في الواجهة.

## أول مدير
بعد إنشاء حساب الإدارة والتحقق من UUID من لوحة Supabase، امنحه الصلاحية من SQL Editor:
~~~sql
insert into public.user_roles(user_id, role)
values ('AUTH_USER_UUID', 'admin')
on conflict do nothing;
~~~
استبدل AUTH_USER_UUID بمعرّف حساب الإدارة الحقيقي.

## تنبيهات تشغيل
- لا تنفذ شحنات حقيقية قبل اختبار اعتماد الشحن ومنع تكرار المراجع.
- طلب السحب يحجز المبلغ في محفظة المستخدم. عند الرفض تعيده دالة المراجعة إلى نفس المحفظة؛ وعند الدفع يجب إدخال مرجع حقيقي من مزود الخدمة.
- التحويل الداخلي ذري داخل قاعدة البيانات ويشترط تطابق العملة ورقم جوال فريد.
- مستندات التسجيل تحفظ في bucket خاص باسم professional-documents.
- ربط مزود الدفع الفعلي يحتاج بيانات اعتماد رسمية وWebhooks موقعة ومصالحة مستقلة.
- لم تُشغّل migrations على مشروع Supabase خاص بالمستخدم، لأن بيانات المشروع لم تُقدّم بعد.
