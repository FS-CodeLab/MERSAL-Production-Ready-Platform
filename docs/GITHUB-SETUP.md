# تشغيل مِرسال من GitHub

## المتطلبات
- Node.js 22 أو أحدث من إصدار 22.
- npm.
- صلاحية الوصول إلى مشروع Supabase المعتمد.

## تشغيل محلي
```bash
git clone https://github.com/FS-CodeLab/MERSAL-Production-Ready-Platform.git
cd MERSAL-Production-Ready-Platform
npm install
npm run dev
```

افتح `http://localhost:3000`.

## فحص البناء
```bash
npm run build
```

يعمل GitHub Actions تلقائياً عند كل Push إلى `main` وعند فتح Pull Request باتجاه `main`. نتيجة الفحص تظهر في تبويب Actions.

## إعداد Supabase
- المشروع الحالي: `gfuszjaetqnvytfcwkmu`.
- عنوان المشروع ومفتاح Publishable/Anon يمكن استخدامهما في الواجهة فقط.
- لا ترفع أبداً `service_role` أو كلمات المرور أو مفاتيح Jawwal Pay / PalPay أو مفاتيح VAPID إلى GitHub.
- أسرار Edge Functions تُحفظ في Supabase Secrets/Vault وتُستخدم على الخادم فقط.
- راجع `supabase/README.md` و`docs/MERSAL-2027-operations.md` قبل أي نشر أو ترحيل.

## النشر
المستودع هو مصدر الشيفرة. ربطه بمشروع Vercel الحالي يجعل كل Push إلى الفرع المرتبط قابلاً للنشر تلقائياً. لا تنشئ مشروع Vercel أو Supabase جديداً لهذا الغرض. بعد النشر اختبر البوابات الأربع بحسابات فعلية.

## حدود الجاهزية
نجاح بناء GitHub لا يعني أن بوابات الدفع أو SMS أو Web Push مفعّلة، ولا يثبت اجتياز اختبارات الطلبات والتسويات. يجب إكمال اختبارات القبول الحقيقية وتوثيق اعتماد مزودي الدفع قبل التشغيل التجاري.
