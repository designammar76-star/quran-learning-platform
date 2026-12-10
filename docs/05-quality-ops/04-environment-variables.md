# متغيرات البيئة

لا تضع قيماً حقيقية في Git أو ZIP أو لقطات الشاشة. ملفات .env.example تحتوي أسماء المتغيرات فقط، دون أسرار أو بيانات إنتاج.

## الخادم — NestJS

| المتغير | الغرض | الضبط |
|---|---|---|
| NODE_ENV | بيئة التشغيل | development محلياً؛ production عند النشر |
| API_HOST | عنوان الاستماع | 127.0.0.1 افتراضياً؛ عنوان الحاوية عند النشر |
| API_PORT | منفذ API | 4000 افتراضياً |
| API_PREFIX | بادئة المسارات | api/v1 |
| CORS_ORIGINS | مصادر الويب المسموحة | قائمة محددة؛ لا تستخدم * مع credentials |
| SUPABASE_URL | عنوان مشروع Supabase Auth | مطلوب للمصادقة |
| SUPABASE_PUBLISHABLE_KEY | المفتاح العام لمزود الهوية | Publishable فقط، وليس service_role |
| DATABASE_URL | اتصال PostgreSQL | مطلوب لمسارات الحسابات والبيانات؛ TLS في الخدمة المستضافة |
| ACCOUNT_ONBOARDING_ENABLED | تفعيل تسجيل الحسابات ومراجعتها | false افتراضياً؛ لا يصبح true قبل تجهيز مسار المراجعة الإدارية وإجراءات حماية القاصرين |

لا تفعّل ACCOUNT_ONBOARDING_ENABLED قبل إنشاء المدير الأول وتجربة مسارات المراجعة. دليل التشغيل: docs/06-implementation/05-admin-account-review-runbook.md.

## تطبيق Android — React Native Community CLI

هذه القيم عامة ضمن حزمة التطبيق، لذلك يسمح فقط بعنوان Supabase ومفتاح Publishable وعنوان API. لا تضع DATABASE_URL أو مفاتيح التخزين أو service_role أو مفاتيح توقيع Android داخل التطبيق.

| المتغير | الغرض | الضبط |
|---|---|---|
| HIFZROOM_SUPABASE_URL | عنوان Supabase | HTTPS في بناء الإنتاج |
| HIFZROOM_SUPABASE_PUBLISHABLE_KEY | مفتاح Supabase العام | Publishable فقط |
| HIFZROOM_API_URL | أصل API | HTTPS في بناء الإنتاج |
| HIFZROOM_ACCOUNT_ONBOARDING_ENABLED | إظهار مسار إنشاء الحساب | يجب أن يتطابق مع قرار التفعيل في الخادم؛ الافتراضي false |
| HIFZROOM_DESIGN_PREVIEW | شاشات تصميم داخلية ببيانات محلية | false افتراضياً، وممنوع في بناء NODE_ENV=production |

يجب توفير إعدادات Supabase الثلاثية (URL والمفتاح وعنوان API) معاً؛ يرفض سكربت Metro الإعداد الجزئي. يمكن تشغيل فحوص المصدر مع القيم الفارغة، لكن ذلك لا ينتج تطبيقاً قادراً على التسجيل الحقيقي. كما يرفض بناء الإنتاج عند غياب إعدادات الخدمات.

## ملاحظة تشغيلية

تأكيد البريد الإلكتروني يستخدم رابط Android العميق hifzroom://auth/callback. يجب إضافة هذا العنوان ضمن قائمة Redirect URLs المسموح بها في إعدادات Supabase Auth قبل اختبار التسجيل على جهاز حقيقي. لا يمكن اعتبار إنشاء الحساب متاحاً فعلياً قبل إكمال هذا الإعداد وتشغيل API وقاعدة البيانات في بيئة يمكن للهاتف الوصول إليها.


## فحص جاهزية API

- `GET /api/v1/health` يفحص أن عملية NestJS تستجيب فقط (Liveness).
- `GET /api/v1/health/ready` يفحص اتصال PostgreSQL ووجود إعدادات Supabase اللازمة للمصادقة (Readiness).
- بيئة `NODE_ENV=production` ترفض بدء API عند غياب `DATABASE_URL`.
- لا يُعد نجاح Liveness دليلاً على جاهزية قاعدة البيانات أو المصادقة.
