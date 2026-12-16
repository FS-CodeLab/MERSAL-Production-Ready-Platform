# مِرسال — دليل الإعداد والنشر

هذا المشروع واجهات Static HTML/CSS/JavaScript مع Supabase Auth + PostgreSQL + Edge Function. لا يحتاج عملية build أو `npm install` للنشر على Vercel أو GitHub Pages.

## حالة الإصدار
هذا الفرع يضيف صفحة اختيار البوابات وإعداد Vercel ودليل النشر. لا تعتبر المنصة جاهزة لاستقبال أموال أو طلبات فعلية قبل إكمال جميع بوابات الإطلاق أدناه واختبارها على مشروع Supabase منفصل (Staging).

## 1. إنشاء مشروع Supabase
1. أنشئ مشروع Supabase جديداً.
2. احتفظ بـ Project URL و anon/public key فقط لاستخدامهما في المتصفح.
3. لا تضع `service_role` أو مفاتيح مزودي الدفع في أي ملف Frontend أو مستودع Git.

## 2. إعداد الواجهات
افتح `shared/config.js` واستبدل القيم التجريبية:
- `SUPABASE_URL`: رابط مشروع Supabase.
- `SUPABASE_ANON_KEY`: مفتاح anon/public.
- `API_URL`: `https://PROJECT_REF.supabase.co/functions/v1/mersal-api`.

القيم الموجودة حالياً placeholders وليست اتصالاً فعلياً.

## 3. قاعدة البيانات
راجع توافق المخطط على Staging أولاً، ثم نفّذ بالترتيب:
1. `supabase/migrations/001_init.sql`
2. `supabase/migrations/002_operational_functions.sql`
3. `supabase/migrations/003_storage_and_financial_hardening.sql`
4. `supabase/migrations/004_admin_control_center.sql`
5. `supabase/migrations/005_discount_coupons.sql`

لا تعِد تشغيل ترحيلات على قاعدة بيانات إنتاج تحتوي بيانات قبل أخذ نسخة احتياطية ومراجعة أثر كل تغيير. هذه الترحيلات لا تنشئ مناطق أو أسعاراً افتراضية.

## 4. إعداد ونشر Edge Function
باستخدام Supabase CLI:
```bash
supabase login
supabase link --project-ref PROJECT_REF
supabase secrets set SUPABASE_URL="https://PROJECT_REF.supabase.co"
supabase secrets set SUPABASE_ANON_KEY="YOUR_ANON_PUBLIC_KEY"
supabase secrets set SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
supabase functions deploy mersal-api
```
أدخل قيمة service role مباشرة في إعدادات Supabase CLI/Secrets فقط، ولا ترسلها في المحادثات أو تضعها في ملفات المشروع.

## 5. تجهيز بيانات التشغيل
- أنشئ حساب الإدارة الأول من Supabase Auth ثم امنحه دور admin من بيئة SQL موثوقة.
- اختبر تسجيل الدخول والأدوار citizen/captain/business/employee/admin.
- أضف مناطق الخدمة وأسعار كل مسار من لوحة الإدارة.
- أضف طرق الدفع اليدوي بعد التحقق من ملكية الحسابات.
- فعّل تخزين الإيصالات الخاص واختبر صلاحيات الرفع والقراءة.
- التسجيل المجاني لا يعني منح دور الكابتن أو المنشأة تلقائياً؛ يجب اعتماد الدور من الإدارة.

## 6. النشر على Vercel
1. اربط مستودع GitHub مع Vercel.
2. اختر Framework Preset: Other.
3. اترك Build Command و Output Directory فارغين (Static).
4. انشر الفرع بعد ضبط `shared/config.js`.
5. اختبر الروابط: `/`, `/citizen/`, `/captain/`, `/business/`, `/admin/`.

يمكن نشره على GitHub Pages أيضاً؛ استخدم المجلدات ذاتها كمسارات مستقلة.

## 7. بوابات إطلاق إلزامية قبل الإنتاج
- إضافة واختبار تدفق التسجيل والتحقق من البريد واستعادة كلمة المرور لكل نوع حساب.
- تدقيق صلاحيات RLS واختبارات عزل بيانات المستخدمين.
- اختبار جميع حالات الطلب وتغيير الحالة والإسناد.
- اختبار دفتر الأستاذ المالي ومطابقة أرصدة المحافظ والحركات.
- اختبار رفع الإيصالات ورفض الملفات غير المسموحة.
- اختبار كوبونات الخصم والتأكد من عدم تخفيض مستحقات الكابتن والمنشأة.
- اختبار الإيداع اليدوي والسحب والرفض والإرجاع مع مرجع تدقيق.
- ربط مزود الدفع فقط بعد تزويد الشركة بواجهات رسمية ومفاتيح معتمدة وWebhooks موقعة وآلية تسوية.
- إعداد نسخ احتياطية ومراقبة أخطاء وسجلات تشغيل وخطة استرجاع.

## سياسة الاشتراكات المعتمدة
المواطن والكابتن والمطعم والمنشأة: تسجيل مجاني ومفتوح، بلا رسوم أو باقات أو تجديد أو انتهاء. عمولات الشركة وأجور التوصيل مستقلة عن الاشتراكات.

## حدود التكامل المالي الحالي
الشحن اليدوي يمر بمراجعة الإدارة. تسجيل طلب السحب على أنه مدفوع لا ينفذ تحويلاً خارجياً تلقائياً. لا يوجد تكامل مباشر مفعل مع PalPay أو Jawwal Pay أو حوال باي في هذا الإصدار.
