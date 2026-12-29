# 12. تنفيذ RLS ودليل التشغيل الآمن

**الحالة:** تنفيذ أولي على فرع منفصل؛ غير مدموج وغير مطبق على Supabase الإنتاجي.  
**نطاق التنفيذ:** ترحيل PostgreSQL رقم 012، أدوار runtime/migrator/worker، سياق هوية داخل المعاملة، واختبارات عزل بدور محدود.

## 1. الحالة الحالية

يوجد تنفيذ أولي في الفرع:

- الفرع: feat/postgres-rls-foundation
- الترحيل: infra/database/migrations/012_row_level_security_foundation.sql
- الاختبار: tests/postgres-rls.integration.test.mjs
- طبقة الاتصال: apps/api/src/database/database.service.ts وdatabase.module.ts

يطبق الترحيل RLS وFORCE RLS على 24 جدولًا، ويضيف سياسات allow/deny ومساعدات تحقق داخل schema خاصة، ويفصل صلاحيات اتصال API عن عامل الصوت. هذا يصف الكود الموجود في الفرع فقط، ولا يثبت تشغيله على مشروع Supabase الحقيقي.

**لم يحدث حتى الآن:**
- لم يُنفذ الترحيل على قاعدة Supabase الإنتاجية.
- لم تُنشأ كلمات مرور أدوار الإنتاج ولم تُخزن أي أسرار.
- لم يُغير DATABASE_URL أو إعدادات شبكة Supabase.
- لم يُدمج فرع التنفيذ أو طلبات السحب المفتوحة.
- لم يثبت نجاح CI بعد التعديلات الأخيرة؛ تشغيلات GitHub Actions الأخيرة فشلت قبل تخصيص runner ولم تتضمن خطوات أو سجلات تنفيذ. هذا ليس نتيجة اختبار SQL أو TypeScript.

## 2. تدفق هوية API

التدفق الحالي داخل التطبيق:

1. يستقبل SupabaseAuthGuard رمز Bearer من الطلب.
2. يتحقق من الهوية عبر Supabase Auth endpoint، ويرفض الرمز غير الصحيح أو المنتهي.
3. يضع UUID الذي أعاده مزود الهوية في AuthContext.subject.
4. تمرر الخدمة subject إلى DatabaseService.query أو DatabaseService.transaction.
5. تبدأ DatabaseService معاملة PostgreSQL وتضع claim محليًا للمعاملة فقط.
6. تنفذ SET LOCAL ROLE hifzroom_runtime.
7. تستخرج دوال RLS هوية الحساب الداخلية عبر private.current_actor_id()، التي تربط claim بسجل users.

النقطة الأساسية: لا تستقبل دوال الخدمات student_id أو teacher_id من العميل باعتبارها هوية منفذة. القيم التي يمررها العميل تبقى معرفات موارد، وتتحقق السياسات من ملكيتها وعلاقتها بهوية المعاملة.

لا يستخدم التنفيذ الجديد app.actor_id لإثبات هوية الفاعل. أزيلت تعيينات GUC القديمة من خدمات الحفظ والمواهب، كما يختبر مسار RLS أن ضبط app.actor_id يدويًا لا يغير نتيجة private.current_actor_id().

## 3. الحد الأمني المتبقي

يجب فهم هذا الحد بدقة قبل أي إطلاق إنتاجي:

- API يتحقق من Supabase identity قبل تمرير subject.
- لكن API نفسه يضع request.jwt.claims في اتصال PostgreSQL.
- دور hifzroom_runtime يستطيع تنفيذ set_config على GUC، ولذلك يمكن لعملية API مخترقة أو SQL injection يعمل بصلاحية هذا الدور أن يضع subject آخر.
- لا تتحقق PostgreSQL في هذا التصميم من توقيع JWT الأصلي بصورة مستقلة؛ التحقق يحدث في SupabaseAuthGuard قبل دخول قاعدة البيانات.
- لذلك RLS هنا دفاع إضافي ضد أخطاء الاستعلامات وتجاوزات منطق التطبيق المعتادة، وليس حدًا مستقلًا يصمد أمام اختراق كامل لعملية API أو تنفيذ SQL تعسفي بصلاحية runtime.

**بوابة إنتاج إلزامية:** لا تعتبر عزل RLS مكتملًا ضد نموذج التهديد الكامل حتى يُعتمد سياق هوية موثوق لا يستطيع دور runtime انتحاله، مثل تمرير JWT إلى بوابة موثوقة تتحقق من توقيعه قبل وضع claims في PostgreSQL، أو خدمة توقيع/تحقق مستقلة لا تثق في subject المرسل من API وحده. لا تنقل مفتاح توقيع إلى API runtime ثم تدعي أن المشكلة حُلّت؛ امتلاك API للمفتاح يعيد نفس حد الثقة.

## 4. أدوار PostgreSQL

| الدور | LOGIN | الاستخدام |
|---|---:|---|
| hifzroom_api_login | نعم بعد تهيئة سر خارجية | اتصال تطبيق API، ويمكنه SET ROLE إلى hifzroom_runtime فقط |
| hifzroom_runtime | لا | سياسات صفوف وعمليات API المسموحة |
| hifzroom_worker_login | نعم بعد تهيئة سر خارجية | اتصال عامل الاحتفاظ، ويمكنه SET ROLE إلى hifzroom_worker فقط |
| hifzroom_worker | لا | عمليات metadata وسجل الصوت المرتبطة بالاحتفاظ |
| مستخدم المهاجر | حسب إعداد البيئة | إنشاء الأدوار والوظائف والسياسات والترحيلات؛ اتصال مميز منفصل |

الأدوار hifzroom_api_login وhifzroom_worker_login تُنشأ في الترحيل بحالة NOLOGIN. يجب تفعيل LOGIN وتعيين كلمات مرورها خارج Git، باستخدام أداة آمنة مثل أمر psql التفاعلي \password. لا تكتب كلمات المرور في migration أو .env.example أو المستودع.

يجب ألا يكون api_login أو worker_login:
- SUPERUSER
- BYPASSRLS
- CREATEROLE
- CREATEDB
- INHERIT

ويجب ألا يكون runtime أو worker مالكًا لجداول التطبيق. الترحيل يتحقق من أن مستخدم تنفيذ الترحيل يملك SUPERUSER أو BYPASSRLS؛ هذا مطلوب لأن دوال SECURITY DEFINER تحتاج قراءة البيانات رغم FORCE ROW LEVEL SECURITY. كما يحتاج مستخدم الترحيل صلاحية إنشاء الأدوار عند عدم وجودها.

## 5. متغيرات الاتصال

| المتغير | المستهلك | الدور المتوقع |
|---|---|---|
| DATABASE_URL | API runtime | hifzroom_api_login |
| DATABASE_MIGRATION_URL | scripts/migrate.mjs وعمليات الإدارة المميزة | مستخدم ترحيل منفصل يملك الصلاحية المطلوبة |
| WORKER_DATABASE_URL | Pool عامل الصوت | hifzroom_worker_login |
| DATABASE_BOOTSTRAP_URL | اختياري لأمر إنشاء أول مسؤول | اتصال مميز مختلف عن API runtime |

في الإنتاج يرفض المهاجر استخدام نفس اسم مستخدم DATABASE_URL وDATABASE_MIGRATION_URL. ويتحقق DatabaseModule عند بدء API من اسم دور runtime، وخصائصه، وعضويته في الدور المقصود. وإذا فُعّلت AUDIO_UPLOADS_ENABLED في الإنتاج، يصبح WORKER_DATABASE_URL مطلوبًا كي لا تعمل الرفوعات دون اتصال عامل الاحتفاظ.

يستخدم أمر إنشاء أول مسؤول DATABASE_BOOTSTRAP_URL عند توفيره، أو DATABASE_MIGRATION_URL في الإنتاج. في التطوير والاختبارات يمكنه استخدام DATABASE_URL. لا تستخدم اتصال API المحدود لتنفيذ bootstrap.

## 6. سياسة المنح

- لا تمنح anon أو authenticated صلاحيات مباشرة على جداول التطبيق التي يديرها API.
- تمنح hifzroom_runtime عمليات محددة على الجداول التي تستهلكها الخدمات.
- جدول users يمنح runtime أعمدة الملف المطلوبة فقط، ولا يمنحه SELECT على auth_subject أو email_normalized.
- تعيين/مراجعة حالة الحساب وملف المعلم وأعمدة التقدم محصور في أعمدة تحديث محددة.
- جداول moderation_reports وmedia_assets تبقى دون صلاحيات runtime إلى أن تعتمد ميزاتها وسياساتها.
- دور worker لا يستطيع قراءة users أو messages أو بيانات الفصول. يمكنه قراءة/إضافة سجلات الوصول الصوتية لكنه لا يملك DELETE عليها؛ تُقاس السجلات الأقدم من حد الاحتفاظ ولا تُحذف حتى تعتمد آلية منفصلة وصريحة.
- كل الجداول الـ24 في migration عليها ENABLE ROW LEVEL SECURITY وFORCE ROW LEVEL SECURITY؛ الجدول الذي لا يملك policy مناسبة يبقى default-deny.

### احتفاظ سجلات الصوت

سجلات `recitation_audio_access_events` append-only في التنفيذ الحالي. لا يملك runtime أو worker صلاحية UPDATE/DELETE، كما يرفض trigger أي محاولة تعديل أو حذف حتى إذا ضُبط GUC القديم `app.audio_audit_retention_purge`. يحسب العامل عدد السجلات التي تجاوزت `AUDIO_AUDIT_RETENTION_DAYS` ويعيدها كمؤشر `pendingAuditEvents`، لكنه لا يحذفها.

هذا متعمد إلى حين اعتماد مدة الاحتفاظ القانونية وآلية حذف منفصلة ذات صلاحية ضيقة، ومراجعة أثرها على التدقيق والتحقيقات والنسخ الاحتياطية. لا تعِد منح DELETE للعامل أو استخدام GUC خام لإعادة فتح الحذف.

## 7. اختبارات القبول

الاختبار tests/postgres-rls.integration.test.mjs يُشغل ضمن بيئة CI التي توفر PostgreSQL مستقلًا مع RUN_DATABASE_INTEGRATION_TESTS=true. يغطي:

- تشغيل RLS وFORCE RLS على جميع الجداول الـ24.
- عزل طالب عن بيانات طالب آخر.
- منع تحديث الطالب لحالة حسابه.
- منع الطالب من إنشاء حساب لsubject مختلف.
- منع runtime من قراءة auth_subject وemail_normalized.
- إثبات أن app.actor_id لا يغير هوية المعاملة.
- منع worker من قراءة users وmessages.
- منع anon من قراءة جداول التطبيق.

تُنفذ اختبارات المنع داخل SAVEPOINT حتى لا يؤدي خطأ PostgreSQL المتوقع إلى إجهاض بقية المعاملة.

الاختبار يستخدم SET LOCAL ROLE داخل قاعدة CI، وهو يثبت سلوك السياسات تحت الدور الفعلي، لكنه لا يثبت بعد نجاح اتصال مستقل بكلمات مرور hifzroom_api_login وhifzroom_worker_login. يجب إضافة/تشغيل اختبار نشر staging لهذين الاتصالين بعد تهيئة الأسرار.

## 8. إجراءات نشر staging

لا تنتقل إلى Supabase الإنتاج قبل إتمام هذه الخطوات على مشروع staging منفصل:

1. خذ backup وتأكد من إمكانية استعادته.
2. افحص الجداول والأدوار والمنح والسياسات الموجودة، ولا تفترض أن حالة staging تطابق ملفات migrations.
3. تحقق من مستخدم الترحيل: SUPERUSER أو BYPASSRLS، وصلاحية إنشاء الأدوار.
4. جهز كلمات مرور api_login وworker_login خارج المستودع.
5. جهز DATABASE_URL وDATABASE_MIGRATION_URL وWORKER_DATABASE_URL كلًا بالدور المقصود.
6. شغّل db:migrate باتصال DATABASE_MIGRATION_URL فقط.
7. تحقق من وجود 24 جدولًا عليها RLS وFORCE RLS ومن عدم امتلاك runtime/worker خاصية BYPASSRLS أو SUPERUSER.
8. اختبر student A وstudent B ومعلمًا مرتبطًا وغير مرتبط ومسؤولًا وعامل الصوت.
9. اختبر API عبر الخدمات الحقيقية، لا استعلامات الاختبار وحدها.
10. اختبر رفع/تشغيل/حذف الصوت ودورة الاحتفاظ في bucket خاص.
11. سجل نتائج الاختبارات ونسخة الترحيل ومستخدم التنفيذ ونتيجة rollback التجريبي.

لا تجعل CI يستخدم أي عنوان اتصال أو سر إنتاجي.

## 9. التراجع والاستجابة

- كل migration تُعامل كملف غير قابل للتعديل بعد تطبيقه على بيئة دائمة؛ التعديلات اللاحقة تكون migration جديدة.
- إذا فشل تطبيق migration داخل معاملته، يتولى migrator rollback للمعاملة النشطة.
- إذا نجح التطبيق ثم فشلت خدمة، أوقف نشر API أولًا ولا تمنح runtime صلاحيات أوسع كحل سريع.
- ارجع إلى snapshot/backup مع خطة استعادة متفق عليها أو أنشئ migration تصحيحية أمامية بعد مراجعة أثرها.
- لا تستخدم DROP POLICY أو تعطيل RLS أو منح BYPASSRLS إلى runtime لإخفاء الفشل.
- لا تعد تشغيل Workflow فاشل بلا runner logs قبل معرفة سبب عدم تخصيص runner.

## 10. الأعمال المتبقية قبل الإنتاج

1. حل بوابة الهوية المستقلة أو قبول حد الثقة الحالي بقرار أمني موثق من مالك النظام.
2. إثبات تشغيل migration 012 على PostgreSQL CI حديث بعد آخر تعديل، ثم على staging.
3. إثبات اتصالات login roles المستقلة بكلمات مرور خارجية.
4. مراجعة كل استعلام وخدمة تحت الدور المحدود، وإضافة اختبارات CRUD وBOLA لكل جدول.
5. اعتماد مدد الاحتفاظ الصوتي والتدقيق، ومراجعة صلاحيات worker المرتبطة بالحذف.
6. فصل worker في عملية تشغيل مستقلة إذا كان نموذج التهديد يتطلب ألا يملك API نفسه بيانات اعتماده.
7. عدم تطبيق أي ترحيل على Supabase الإنتاجي قبل اجتياز جميع البوابات وموافقة الإطلاق.
