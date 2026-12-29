# 12. تنفيذ RLS ودليل التشغيل الآمن

**الحالة:** تنفيذ PostgreSQL موجود على فروع تطوير منفصلة وطلبات السحب مفتوحة؛ لم يُدمج ولم يُطبق على Supabase الإنتاجي.  
**النطاق:** migrations 012–019، أدوار runtime/migrator/worker، سياق الهوية داخل المعاملة، اختبارات عزل PostgreSQL، ومسار استعادة قاعدة البيانات في CI.

## 1. الحالة الحالية

يتوزع التنفيذ على الفروع التالية:

- الأساس: `feat/postgres-rls-foundation` — migration 012 وما يتصل به.
- إصلاح انتقالات مراجعة المواهب: `feat/rls-talent-review-policy-fix` — migrations 017–019، ضمن PR #22 المفتوح.
- تحقق النسخ والاستعادة: `feat/database-backup-restore-verification` — PR #23 المفتوح، مبني على PR #22.

تسلسل الترحيلات الأمنية:

| Migration | المسؤولية |
|---|---|
| 012 | الأدوار والمنح وRLS وFORCE RLS وسياسات الجداول ومساعدات التفويض |
| 013 | إنشاء حساب onboarding محدود وإدخال تقدم المرحلة الابتدائية |
| 014 | قفل حساب الطالب المرتبط ضمن عملية المعلم الموثق |
| 015 | إدارة عضوية المحادثة الخاصة عبر helper محدود |
| 016 | قفل الطالب المرتبط وتصحيح انتقالات طلبات المواهب |
| 017 | سياسة انتقال حالة طلب المواهب بعد trigger إعادة الإسناد |
| 018 | دالة انتقال محدودة لتقييم المعلم |
| 019 | فرض مسار SECURITY DEFINER كطريق انتقال المعلم الوحيد |

تطبق migration 012 خاصيتي ENABLE ROW LEVEL SECURITY وFORCE ROW LEVEL SECURITY على 24 جدول تطبيق. وتغطي اختبارات PostgreSQL عزل المستخدمين، صلاحيات الدورين المقيدين، المحادثات، الحفظ، المواهب، والتسجيلات الصوتية.

**أدلة CI المتاحة:**

- GitHub Actions run 356 على SHA `41923a50135f1dd69ed43edf568d23531bd61481`: نجح 227/227 اختبارًا، وفحوص الجودة والبناء وAPI production smoke وnative JavaScript bundling.
- GitHub Actions run 364 على SHA `7e727d0668104c5f4929b660084c10f117535072` في فرع `feat/database-backup-restore-verification`: نجح بالكامل. نجح تحقق backup/restore في قاعدة معزولة، بما في ذلك ملكية الكائنات وACLs، وفحوص migration 019 وRLS/FORCE RLS للجداول الـ24 وصلاحيات الدوال الحساسة؛ كما نجح API production smoke باستخدام login roles مقيدة وتجميع native JavaScript.
- تم تجاوز جميع خطوات APK في run 364 وفق سياسة التأجيل. PR #22 ما زال مفتوحًا، وPR #23 مفتوح بحالة Draft ويستهدف فرع PR #22؛ نجاح CI لا يعني دمج أي منهما.
- لم يُنفذ أي migration على Supabase الإنتاجي، ولم تُضبط أسرار اتصال الإنتاج أو إعدادات الشبكة.

## 2. تدفق هوية API

1. يستقبل SupabaseAuthGuard رمز Bearer من الطلب.
2. يتحقق من الهوية عبر Supabase Auth endpoint ويرفض الرمز غير الصحيح أو المنتهي.
3. يمرر UUID الموثق في AuthContext.subject.
4. تمرر الخدمة subject إلى DatabaseService.query أو DatabaseService.transaction.
5. تبدأ DatabaseService معاملة PostgreSQL وتضع `request.jwt.claims` محليًا للمعاملة فقط.
6. تنفذ `SET LOCAL ROLE hifzroom_runtime`.
7. تستخرج دوال RLS هوية الحساب الداخلية عبر `private.current_actor_id()`، التي تربط subject بسجل users.

لا تقبل الخدمات student_id أو teacher_id من العميل باعتبارهما هوية منفذة. تبقى معرفات الموارد مدخلات، وتتحقق السياسات من ملكيتها وعلاقاتها بهوية المعاملة.

أزيل اعتماد خدمات الحفظ والمواهب على `app.actor_id` لإثبات هوية الفاعل. ويختبر RLS أن ضبط GUC القديم يدويًا لا يغير نتيجة `private.current_actor_id()`.

## 3. الحد الأمني المتبقي

يجب فهم هذا الحد قبل أي إطلاق إنتاجي:

- API يتحقق من Supabase identity قبل تمرير subject.
- API نفسه يضع `request.jwt.claims` في اتصال PostgreSQL.
- دور `hifzroom_runtime` يستطيع تنفيذ `set_config` على GUC؛ لذلك يمكن لعملية API مخترقة أو SQL injection يعمل بصلاحية هذا الدور وضع subject آخر.
- PostgreSQL لا يتحقق في هذا التصميم من توقيع JWT الأصلي بصورة مستقلة؛ التحقق يحدث في SupabaseAuthGuard قبل دخول قاعدة البيانات.
- لذلك RLS دفاع إضافي ضد أخطاء الاستعلامات وتجاوزات منطق التطبيق المعتادة، وليس حدًا مستقلًا يصمد أمام اختراق كامل لعملية API أو تنفيذ SQL تعسفي بصلاحية runtime.

**بوابة إنتاج إلزامية:** لا تعتبر عزل RLS مكتملًا ضد نموذج التهديد الكامل حتى يُعتمد سياق هوية موثوق لا يستطيع runtime انتحاله، مثل بوابة موثوقة تتحقق من JWT قبل تمرير claims إلى PostgreSQL، أو خدمة تحقق مستقلة لا تثق في subject المرسل من API وحده. لا تنقل مفتاح توقيع إلى API runtime ثم تدعي أن المشكلة حُلّت؛ امتلاك API للمفتاح يعيد حد الثقة نفسه.

## 4. أدوار PostgreSQL

| الدور | LOGIN | الاستخدام |
|---|---:|---|
| hifzroom_api_login | نعم بعد تهيئة سر خارجية | اتصال API، ويمكنه SET ROLE إلى hifzroom_runtime فقط |
| hifzroom_runtime | لا | سياسات صفوف وعمليات API المسموحة |
| hifzroom_worker_login | نعم بعد تهيئة سر خارجية | اتصال عامل الاحتفاظ، ويمكنه SET ROLE إلى hifzroom_worker فقط |
| hifzroom_worker | لا | عمليات metadata والصوت والاحتفاظ المحددة |
| مستخدم المهاجر | حسب إعداد البيئة | إنشاء الأدوار والوظائف والسياسات والترحيلات؛ اتصال مميز منفصل |

ينشئ الترحيل login roles بحالة NOLOGIN. يجب تفعيل LOGIN وتعيين كلمات المرور خارج Git، باستخدام أداة آمنة مثل `psql \\password`. لا تكتب كلمات المرور في migrations أو `.env.example` أو المستودع.

يجب ألا يكون api_login أو worker_login:
- SUPERUSER
- BYPASSRLS
- CREATEROLE
- CREATEDB
- INHERIT

ويجب ألا يكون runtime أو worker مالكًا لجداول التطبيق. يحتاج مستخدم الترحيل صلاحية SUPERUSER أو BYPASSRLS مع CREATEROLE بحسب فحوص migration.

## 5. متغيرات الاتصال

| المتغير | المستهلك | الدور المتوقع |
|---|---|---|
| DATABASE_URL | API runtime | hifzroom_api_login |
| DATABASE_MIGRATION_URL | scripts/migrate.mjs وعمليات الإدارة | مستخدم ترحيل منفصل |
| WORKER_DATABASE_URL | Pool عامل الصوت | hifzroom_worker_login |
| DATABASE_BOOTSTRAP_URL | إنشاء أول مسؤول عند الحاجة | اتصال مميز مختلف عن API runtime |

في الإنتاج يرفض المهاجر استخدام نفس اسم مستخدم DATABASE_URL وDATABASE_MIGRATION_URL. ويتحقق DatabaseModule عند بدء API من اسم دور الاتصال وخصائصه وعضويته. وإذا فُعّلت AUDIO_UPLOADS_ENABLED في الإنتاج، يصبح WORKER_DATABASE_URL مطلوبًا.

في CI تُستخدم أدوار اختبار مؤقتة وكلمات مرور غير إنتاجية؛ لا تُنسخ هذه القيم إلى إعدادات الإنتاج.

## 6. سياسة المنح والاحتفاظ الصوتي

- لا تمنح anon أو authenticated صلاحيات مباشرة على جداول التطبيق التي يديرها API.
- تمنح hifzroom_runtime عمليات محددة على الجداول التي تستهلكها الخدمات.
- لا يملك runtime قراءة `auth_subject` أو `email_normalized` من users.
- جداول `moderation_reports` و`media_assets` تبقى دون صلاحيات runtime إلى أن تعتمد ميزاتها وسياساتها.
- لا يستطيع worker قراءة users أو messages أو بيانات الفصول.
- كل جداول التطبيق الـ24 عليها ENABLE ROW LEVEL SECURITY وFORCE ROW LEVEL SECURITY؛ الجدول الذي لا يملك policy مناسبة يبقى default-deny.

### احتفاظ سجلات الصوت

سجلات `recitation_audio_access_events` محمية من UPDATE/DELETE المباشر بواسطة الصلاحيات والسياسات والمحفز. لا يملك runtime أو worker صلاحية DELETE المباشرة على سجل الأحداث.

توجد دالة ضيقة `private.purge_recitation_audio_access_events` بصلاحية SECURITY DEFINER، ولا تمنح EXECUTE إلا إلى `hifzroom_worker`. تتحقق الدالة من هوية دور worker، وتتحقق من مدة الاحتفاظ وحجم الدفعة، ثم تحذف السجلات المنتهية فقط. وتضبط GUC الداخلي أثناء تنفيذ الدالة؛ لا يُعد ضبط GUC من اتصال عادي تصريحًا بالحذف.

يستدعي `AudioStorageService.purgeExpired()` هذه الدالة ضمن `workerTransaction`، إلى جانب حذف كائنات الصوت المنتهية وتحديث metadata. يعمل AudioRetentionWorker حاليًا ضمن عملية API نفسها، لكنه يستخدم Pool واتصال قاعدة بيانات منفصلين بدور worker. فصل العملية التشغيلية نفسها يبقى قرارًا مرتبطًا بنموذج التهديد.

## 7. اختبارات القبول ونتائج CI

الاختبار `tests/postgres-rls.integration.test.mjs` يعمل على PostgreSQL مستقل في CI مع `RUN_DATABASE_INTEGRATION_TESTS=true`. ويغطي:

- تشغيل RLS وFORCE RLS على جميع الجداول الـ24.
- عزل طالب عن بيانات طالب آخر.
- منع تحديث الطالب لحالة حسابه أو إنشاء حساب لهوية أخرى.
- منع runtime من قراءة auth_subject وemail_normalized والحقول الخاصة.
- إثبات أن app.actor_id لا يغير هوية المعاملة.
- منع worker من قراءة users وmessages.
- منع anon من قراءة جداول التطبيق.
- استخدام اتصالات فعلية مؤقتة بدوري hifzroom_api_login وhifzroom_worker_login، لا الاكتفاء بـ SET ROLE على اتصال superuser.
- التحقق من أن كل login يستطيع افتراض دوره المقيد فقط.
- اختبار اتصال Pool عبر حدود commit وrollback لمنع تسرب claims بين الطلبات.
- اختبار حذف سجل التدقيق المنتهي عبر دالة worker المحددة، مع منع DELETE المباشر.

تستخدم اختبارات المنع SAVEPOINT حتى لا يؤدي الخطأ المتوقع إلى إجهاض بقية المعاملة. تعيد الاختبارات login roles إلى NOLOGIN بعد الانتهاء؛ لذلك يعيد workflow تفعيل اتصالات CI المقيدة قبل production smoke test.

نجح run 356 بنتيجة 227/227 اختبارًا. ويظل ذلك دليلًا على PostgreSQL/CI، وليس دليلًا على تشغيل RLS في Supabase الإنتاجي أو على استقلال تحقق JWT عن عملية API.

## 8. إجراءات نشر staging

لا تنتقل إلى Supabase الإنتاج قبل إتمام الخطوات التالية على مشروع staging منفصل:

1. خذ backup وتأكد من إمكانية استعادته فعليًا.
2. افحص الجداول والأدوار والمنح والسياسات الموجودة؛ لا تفترض أن staging يطابق ملفات migrations.
3. تحقق من صلاحيات مستخدم الترحيل.
4. جهز كلمات مرور api_login وworker_login خارج المستودع.
5. جهز DATABASE_URL وDATABASE_MIGRATION_URL وWORKER_DATABASE_URL بالدور المقصود.
6. شغّل db:migrate باتصال DATABASE_MIGRATION_URL فقط.
7. تحقق من RLS وFORCE RLS على كل جداول التطبيق ومن خصائص أدوار runtime/worker.
8. اختبر طالبين ومعلمًا مرتبطًا وآخر غير مرتبط ومسؤولًا وعامل الصوت.
9. اختبر API عبر الخدمات الحقيقية، لا استعلامات الاختبار وحدها.
10. اختبر رفع/تشغيل/حذف الصوت ودورة الاحتفاظ في bucket خاص.
11. اختبر backup/restore لقاعدة البيانات ونسخ الوسائط وفق آلية المزود.
12. سجل نتائج الاختبارات ونسخة الترحيل ومستخدم التنفيذ ونتيجة rollback التجريبي.

لا تجعل CI يستخدم أي عنوان اتصال أو سر إنتاجي.

## 9. التراجع والاستجابة

- كل migration ملف غير قابل للتعديل بعد تطبيقه على بيئة دائمة؛ التعديلات اللاحقة تكون migration جديدة.
- إذا فشل تطبيق migration داخل معاملته، يتولى migrator rollback للمعاملة النشطة.
- إذا نجح التطبيق ثم فشلت خدمة، أوقف نشر API أولًا ولا تمنح runtime صلاحيات أوسع كحل سريع.
- ارجع إلى snapshot/backup مع خطة استعادة متفق عليها أو أنشئ migration تصحيحية أمامية بعد مراجعة أثرها.
- لا تستخدم DROP POLICY أو تعطيل RLS أو منح BYPASSRLS إلى runtime لإخفاء الفشل.
- لا تعد تشغيل Workflow فاشل بلا تشخيص؛ افحص job logs وحدد الخطوة والسبب أولًا.

## 10. الأعمال المتبقية قبل الإنتاج

1. حسم بوابة الهوية المستقلة أو قبول حد الثقة الحالي بقرار أمني موثق من مالك النظام.
2. تطبيق migrations على staging بعد backup ومراجعة schema الحالية.
3. تهيئة أسرار login roles الإنتاجية خارج Git والتحقق من الاتصالات الفعلية.
4. استكمال مصفوفة CRUD/BOLA لكل مسار وجدول مستخدم، مع بقاء الجداول غير المستخدمة default-deny.
5. اعتماد مدد الاحتفاظ الصوتي والتدقيق قانونيًا وتشغيليًا.
6. اعتماد نسخ Object Storage واستعادتها واختبارها بجانب نسخ PostgreSQL.
7. تحديد RPO/RTO ومراقبة النسخ والاستعادة والتنبيه عند الفشل.
8. حسم ما إذا كان worker يحتاج عملية تشغيل مستقلة عن API.
9. عدم تطبيق أي migration على Supabase الإنتاجي قبل اجتياز البوابات وموافقة الإطلاق.
