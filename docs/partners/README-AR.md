# حزمة تكامل شركاء مِرسال — ILS فقط

> مواصفات Sandbox فقط. لا توجد عمليات مالية حقيقية مفعّلة.

## النطاق
- العملة الوحيدة ILS، والمبالغ أعداد صحيحة بالأغورات: 100 أغورة = 1 شيكل.
- Base URL المقترح: `/functions/v1/mersal-partner-api/v1`.
- لا يوجد مزود دفع معتمد بعد؛ لذلك الإيداع والتحويل والسحب معطّلة.
- لا يُمنح الرصيد بناءً على صورة إثبات فقط؛ يلزم تأكيد مزود موثوق أو مراجعة مالية موثقة.

## مفاتيح الإيقاف الافتراضية
`MERSAL_PARTNER_API_MODE=sandbox`
`MERSAL_PARTNER_API_LIVE_ENABLED=false`
`MERSAL_PARTNER_DEPOSITS_ENABLED=false`
`MERSAL_PARTNER_TRANSFERS_ENABLED=false`
`MERSAL_PARTNER_WITHDRAWALS_ENABLED=false`

الواجهة الإدارية لا تملك زر تفعيل حي. التفعيل يتطلب موافقة مستقلة، مزوداً معتمداً، اختبارات تسوية وأمن ومحاسبة ومراجعة امتثال.

## المصادقة
HMAC-SHA256 مع `X-Mersal-Client-Id`, `X-Mersal-Timestamp`, `X-Mersal-Nonce`, `X-Mersal-Signature`.
Canonical string: `METHOD\nPATH\nTIMESTAMP\nNONCE\nSHA256_HEX(raw_body)`.
تُخزن الأسرار في secret manager أو مخزن آمن، مع تدوير مفاتيح، nonce لمرة واحدة، نافذة زمنية قصيرة، TLS، scopes، rate limits، وسجل تدقيق. لا تستخدم publishable key كسرّ شريك، ولا تكشف service_role أو كلمة مرور PostgreSQL.

## المسارات
| Method | Path | Scope | الحالة |
|---|---|---|---|
| GET | /health | عام | فحص غير مالي |
| POST | /recipients/verify | recipients:verify | تحقق فقط |
| GET | /wallets/{wallet_id}/balance | wallets:read | قراءة مصرح بها |
| GET | /wallets/{wallet_id}/statement | wallets:read | قراءة مصرح بها |
| POST | /deposits | deposits:create | 423 معطل |
| GET | /deposits/{id} | deposits:read | استعلام |
| POST | /transfers | transfers:create | 423 معطل |
| POST | /withdrawals | withdrawals:create | 423 معطل |
| GET | /withdrawals/{id} | withdrawals:read | استعلام |

كل عملية مالية منشئة للقيمة ترفض بـ HTTP 423 `FINANCIAL_OPERATIONS_DISABLED` قبل RPC أو أي كتابة مالية.

## ضوابط التنفيذ عند الاعتماد
1. تحقق هوية الشريك ونطاقه وحدوده.
2. فرض `Idempotency-Key` بتخزين ذري ومنع التكرار.
3. التحقق من المستفيد والحالة والحدود والرصيد.
4. تنفيذ ذري عبر RPC داخلي معزول.
5. قيد مزدوج متوازن ومرجع مزود وسجل تدقيق.
6. Webhook موقّع بعد commit مع retries وdead-letter queue.
7. تسوية يومية مع كشف المزود ودفتر الأستاذ.

## مثال مبلغ
`{"amount_minor":1250,"currency":"ILS"}` يساوي 12.50 شيكل. يمنع floating point أو أي عملة أخرى.

هذه الملفات تصف العقد البرمجي وتجهز الاختبارات فقط؛ لا تنشئ Edge Function أو جداول أو مفاتيح شركاء ولا تغيّر الإنتاج تلقائياً.