# Hifzroom — Database Security Blueprint

**الحالة:** جرد معماري ومصفوفة صلاحيات مقترحة؛ لا يمثل تنفيذًا أو تفعيلًا لـ RLS.  
**خط الأساس:** feat/memorization-messaging-quran-hardening — 9dffaf806de27a3e40e17fcc9774ac1f2597e42b.  
**النطاق:** المخطط 001 والترحيلات 002–011، DatabaseService، حراس المصادقة والتفويض، وخدمات الحسابات والفصول والرسائل والحفظ والمواهب والصوت والإدارة.

## 1. الخلاصة التنفيذية

قاعدة البيانات الحالية تُستخدم من خلال NestJS API باستخدام pg. يثبت Supabase Auth الهوية الخارجية، ثم تتحقق طبقة API من حساب المنصة والدور والحالة والملف والموافقة عند الحاجة. الخدمات تطبق أيضًا قيود ملكية وعلاقات داخل الاستعلامات.

لكن عزل PostgreSQL لم يكتمل بعد:

1. لا تحتوي ملفات SQL المفحوصة على تفعيل RLS أو إنشاء سياسات CREATE POLICY أو منح GRANT لأدوار تطبيق محدودة.
2. لا يوجد فصل فعلي بين مستخدم قاعدة البيانات الخاص بوقت التشغيل ومستخدم الترحيلات؛ كلا المسارين يقرآن DATABASE_URL.
3. DatabaseService لا يفرض سياق هوية موحدًا لكل استعلام ومعاملة. بعض الخدمات تضبط app.actor_id يدويًا، بينما تعمل استعلامات أخرى دون سياق موحد.
4. app.actor_id وapp.audio_audit_retention_purge قيم GUC قابلة للضبط من اتصال PostgreSQL نفسه؛ لذلك لا تصلح وحدها كإثبات هوية أو حد صلاحيات.
5. اختبارات التكامل الحالية تتحقق من سلوك خدمات API وقيود SQL، لكنها لا تثبت عزل RLS بدور runtime غير مالك وغير مميز.

**القرار الهندسي:** لا تُنشأ Migration 012 لتفعيل RLS قبل اعتماد أدوار قاعدة البيانات وسياق الهوية الموثوق وجرد CRUD واختبارات السماح والمنع.

## 2. سلسلة المخطط الفعلية

مشغل الترحيلات في apps/api/scripts/migrate.mjs يطبق المخطط الأساسي أولًا، ثم ملفات migrations بترتيب أسماء الملفات. يسجل الإصدار وبصمة SHA-256 في schema_migrations، ويرفض إعادة تطبيق ملف تغيرت بصمته بعد تسجيله.

| الإصدار | الملف | الأثر |
|---|---|---|
| 001 | infra/database/001_initial_schema.sql | مخطط الحسابات والفصول والرسائل والقرآن ورحلة الحفظ والمهام والتدقيق |
| 002 | 002_account_lifecycle_indexes.sql | فهارس مراجعة الحسابات والموافقات |
| 003 | 003_talent_review_requests.sql | طلبات المواهب وسجل أحداثها ودورة الحالات |
| 004 | 004_talent_review_resubmission_assignment.sql | إصلاح إعادة الإرسال وإزالة المراجع السابق |
| 005 | 005_talent_review_assessments.sql | تقييمات المعلم وبوابتا المخارج والتجويد |
| 006 | 006_talent_review_event_classification.sql | تصنيف أحداث إعادة الإرسال |
| 007 | 007_rooms_messaging_indexes.sql | فهارس العضوية والرسائل |
| 008 | 008_quran_catalog_and_journey_seed.sql | بيانات السور والمراحل الـ114 |
| 009 | 009_memorization_attempt_review.sql | دورة محاولة الحفظ واعتماد المعلم |
| 010 | 010_messaging_cursor_idempotency.sql | منع تكرار الرسائل وفهرس cursor |
| 011 | 011_private_recitation_audio.sql | بيانات الصوت الخاص وسجل الوصول والحذف |

الترحيلات 003–006 تتضمن دوالًا ومحفزات لدورة المواهب؛ 009 يضيف تحقق انتقال محاولة الحفظ؛ و011 يضيف سجل الوصول الصوتي وحماية عدم تعديله مع استثناء الحذف الدوري.

## 3. خريطة العلاقات الأساسية

العلاقات التالية مستخرجة من المفاتيح الأجنبية في المخطط والترحيلات. الأسهم تصف تبعية المفتاح الأجنبي ولا تمنح صلاحية قراءة تلقائية.

```mermaid
erDiagram
  users ||--o| student_profiles : has
  users ||--o| teacher_profiles : has
  users ||--o{ guardian_consents : student
  users ||--o{ classrooms : owns
  users ||--o{ teacher_student_relationships : related
  classrooms ||--o{ classroom_memberships : contains
  classrooms ||--o{ tasks : assigns
  classrooms ||--o| conversations : group
  conversations ||--o{ conversation_members : members
  conversations ||--o{ messages : contains
  quran_surahs ||--o| journey_stages : catalog
  journey_stages ||--o{ student_journey_progress : stage
  users ||--o{ student_journey_progress : student
  student_journey_progress ||--o{ memorization_attempts : attempts
  users ||--o{ talent_review_requests : student
  talent_review_requests ||--o{ talent_review_events : events
  talent_review_requests ||--o{ talent_review_assessments : assessments
  users ||--o{ recitation_audio_assets : student
  recitation_audio_assets ||--o{ recitation_audio_access_events : audit
```

الرسم مختصر ولا يعرض كل المفاتيح الثانوية. moderation_reports يستخدم target_type/target_id polymorphic ولا يملك مفتاحًا أجنبيًا موحدًا للهدف.

## 4. جرد الجداول والبيانات

### الهوية والحسابات

| الجدول | الارتباطات الأساسية | التصنيف | مالك البيانات |
|---|---|---|---|
| users | id؛ auth_provider + auth_subject فريدان معًا | Restricted | صاحب الحساب؛ الدور والحالة للمنصة |
| student_profiles | user_id → users.id | Sensitive | الطالب؛ المعلم يقرأ الحد اللازم عند وجود علاقة |
| teacher_profiles | user_id → users.id | Restricted | المعلم؛ التحقق والملاحظات للإدارة المخولة |
| guardian_consents | student_id وverified_by_user_id → users.id | Highly Restricted | سجل موافقة الطالب ومسؤول التحقق |

الهوية الخارجية لا تملك الدور الداخلي. role وstatus وteacher verification بيانات منصة ولا تؤخذ من العميل أو من claim غير متحقق.

### العلاقات والفصول والمحادثات

| الجدول | الارتباطات الأساسية | التصنيف | مالك البيانات |
|---|---|---|---|
| classrooms | owner_teacher_id → users.id | Sensitive | المعلم المالك |
| teacher_student_relationships | student_id وteacher_id؛ classroom_id اختياري | Highly Sensitive | طرفا العلاقة والإدارة المخولة |
| classroom_memberships | classroom_id + user_id فريدان | Sensitive | الفصل وعضوية المستخدم |
| conversations | classroom_id أو student_id + teacher_id | Highly Sensitive | أطراف المحادثة/الفصل |
| conversation_members | conversation_id + user_id فريدان | Highly Sensitive | أعضاء المحادثة |
| messages | conversation_id وsender_id وmedia_asset_id اختياري | Highly Sensitive | أعضاء المحادثة النشطون |
| media_assets | owner_user_id وobject_key فريد | Highly Sensitive | مالك الوسيط؛ جدول تأسيسي منفصل عن صوت 011 |

عضوية المحادثة لا تعني أن أي معلم يستطيع قراءة محادثات طلابه كافة؛ يلزم التحقق من العضوية والعلاقة/الفصل في كل عملية.

### القرآن ورحلة الحفظ

| الجدول | الارتباطات الأساسية | التصنيف | مالك البيانات |
|---|---|---|---|
| quran_surahs | number بين 1 و114 | Public Reference | المنصة ومصدر البيانات |
| journey_stages | stage_number فريد؛ surah_number → quran_surahs | Public Reference | تعريف رحلة المنصة |
| student_journey_progress | student_id + stage_id فريدان | Highly Sensitive | الطالب؛ المعلم المرتبط يرى تقدم طلابه |
| memorization_attempts | progress_id وstudent_id وteacher_id وmedia_asset_id | Highly Sensitive | الطالب؛ المعلم المعيّن يراجع المحاولة |

بيانات quran_surahs بيانات تعريفية للسور وليست نص الآيات أو قاعدة مصحف معتمدة. الترحيل 008 يترك verified_at فارغًا عمدًا؛ إدخال المصدر ليس مصادقة علمية.

### المهام والتدقيق والسلامة

| الجدول | الارتباطات الأساسية | التصنيف | مالك البيانات |
|---|---|---|---|
| tasks | classroom_id وcreated_by_teacher_id | Sensitive | المعلم المنشئ والفصل |
| task_assignments | task_id + student_id فريدان | Highly Sensitive | الطالب والمعلم المنشئ |
| moderation_reports | reporter_id وassigned_to؛ target_type/target_id | Highly Restricted | المبلّغ وفريق السلامة المخول |
| audit_logs | actor_id اختياري وtarget_type/target_id | Highly Restricted | النظام؛ القراءة لفريق أمني محدد |

لا يظهر في النطاق المفحوص Controller/Service مكتمل للمهام أو بلاغات الإشراف. وجود الجداول لا يعني أن الميزة متاحة أو أن الوصول إليها منفذ.

### اكتشاف المواهب

| الجدول | الارتباطات الأساسية | التصنيف | مالك البيانات |
|---|---|---|---|
| talent_review_requests | student_id وassigned_teacher_id؛ حالة وإصدار | Highly Sensitive | الطالب؛ المعلم المكلف؛ الإدارة للإسناد |
| talent_review_events | request_id؛ actor_id وfrom/to teacher IDs | Highly Restricted | سجل سير العمل append-only |
| talent_review_assessments | request_id + request_version فريدان؛ teacher_id | Highly Sensitive | الطالب والمعلم المراجع؛ الإدارة لغرض رقابي محدد |

التقييم اليدوي يتضمن درجات الدقة والوضوح والأداء والآداب وبوابتي المخارج والتجويد. الترحيل يفرض اجتياز البوابتين للقبول الفني؛ لا تكفي درجة 60% وحدها لتجاوز أي بوابة.

### التسجيلات الصوتية الخاصة

| الجدول | الارتباطات الأساسية | التصنيف | مالك البيانات |
|---|---|---|---|
| recitation_audio_assets | student_id وassigned_teacher_id وprogress_id وmemorization_attempt_id وtalent_review_request_id | Highly Sensitive Child Media | الطالب؛ المعلم المرتبط/المكلف حسب الغرض |
| recitation_audio_access_events | asset_id → recitation_audio_assets؛ actor_user_id اختياري | Highly Restricted | النظام وسجل التدقيق |

ملفات الصوت ليست في PostgreSQL؛ البيانات هنا وصفية ومفاتيح كائنات. يجب أن تبقى الملفات في حاوية خاصة، ولا يصدر رابط تشغيل مؤقت إلا بعد التفويض لكل كائن.

## 5. مصفوفة الصلاحيات المستهدفة

هذه مصفوفة تصميم على مستوى المنصة وليست وصفًا لصلاحيات PostgreSQL الحالية. العمليات تتم عبر API بعد التحقق من الهوية والسياق والعلاقة؛ ولا تمنح اتصال الهاتف صلاحيات SQL مباشرة.

**الرموز:** O = سجل المستخدم نفسه؛ L = سجل مرتبط بعلاقة نشطة؛ A = مراجعة إدارية محددة؛ Q = قائمة عمل مسندة؛ C = إنشاء محدود؛ T = انتقال حالة مسموح؛ S = عملية خدمة/عامل؛ R = مرجع قراءة؛ — = ممنوع افتراضيًا.

| الجدول | طالب | معلم | مسؤول | Worker/Service |
|---|---|---|---|---|
| users | O، حقول آمنة | O، حقول آمنة | A، حساب/حالة فقط | S، ربط الهوية |
| student_profiles | O، حقول محددة | L، الحد اللازم | A، حقول ضرورية | S |
| teacher_profiles | — | O، حقول ذاتية | A، التحقق والملاحظات | S |
| guardian_consents | لا وصول للسجل؛ حالة الأهلية عبر API | — | A، مراجعة وتوثيق | S |
| classrooms | L، عرض/طلب انضمام | O، إنشاء وإدارة المالك | A، بيانات تشغيلية عند الحاجة | — |
| teacher_student_relationships | L، علاقته فقط | L، علاقاته فقط | A، إدارة الارتباطات | S |
| classroom_memberships | O، طلب/عرض عضويته | L، إدارة أعضاء فصوله | A، دعم محدد | S |
| conversations | L، محادثاته فقط | L، محادثاته فقط | —، لا قراءة شاملة | — |
| conversation_members | O/L، عضويته | O/L، عضويته | — | S، مزامنة العضوية |
| messages | L، رسائل محادثاته | L، رسائل محادثاته | —، لا قراءة شاملة | S، احتفاظ محدود |
| media_assets | O، عند وجود مسار موثق | L، عند إسناد واضح | — | S |
| quran_surahs | R | R | R | — |
| journey_stages | R | R | R | S، نشر مراحل معتمدة |
| student_journey_progress | O | L، تقدم طلابه | A، حالة محدودة | S |
| memorization_attempts | O، محاولاته | Q، محاولات طلابه المسندة | — افتراضيًا | S، فني محدود |
| tasks | L، المهام المسندة | O، مهام فصوله | A، بيانات تشغيلية عند الحاجة | S |
| task_assignments | O | L، مهام فصوله | A، بيانات تشغيلية عند الحاجة | S |
| moderation_reports | O، بلاغه فقط | O، بلاغه فقط | A، فريق السلامة المخول | S |
| audit_logs | — | — | A، فريق أمني محدود | C، append-only |
| talent_review_requests | O | Q، الطلب المسند | A، الإسناد | S |
| talent_review_events | حالة مختصرة عبر API | L، أحداث الطلب المسند | A، سجل الإسناد | C، append-only |
| talent_review_assessments | O، تقييم طلبه | Q، تقييم الإصدار المسند | A، رقابة مبررة | C، append-only |
| recitation_audio_assets | O، بياناته وروابطه المؤقتة | L، التسجيل المسند فقط | —، لا وصول للصوت افتراضيًا | S، تحقق/حذف/احتفاظ |
| recitation_audio_access_events | — | — | A، سجل أمني محدود | C/S، append-only واحتفاظ |

### قواعد تفسير المصفوفة

- المسؤول لا يملك تلقائيًا صلاحية قراءة الرسائل الخاصة أو ملفات الأطفال الصوتية.
- المعلم يصل فقط إلى الطالب المرتبط به أو الفصل الذي يملكه، وبالنطاق اللازم لوظيفته.
- الطالب لا يغير دوره أو حالة حسابه أو اعتماد مرحلة الحفظ.
- موافقة ولي الأمر ليست شرطًا منتجيًا لطلب المواهب أو إرسال تسجيل التلاوة وفق القرار الحالي؛ هذا لا يلغي حماية خصوصية الطفل والاحتفاظ الآمن.
- لا يوجد دور ولي أمر مستقل في نموذج المنتج الحالي.
- لا تمنح anon أو authenticated أو تطبيق الهاتف اتصال PostgreSQL مباشرًا لمجرد تسجيل الدخول في Supabase Auth.

## 6. ربط الصلاحيات بمسارات API الحالية

| المسار/المتحكم | سياسة المسار الحالية | شرط الوصول الحساس |
|---|---|---|
| onboarding | Supabase identity فقط | ربط الحساب بـ auth subject الموثق حصريًا |
| me | Supabase identity فقط | حساب المنصة المرتبط بالهوية |
| admin | admin | مراجعة الحسابات والتحقق |
| classrooms | teacher أو student | الملكية والعضوية والعلاقة داخل الخدمة |
| messaging | teacher أو student | عضوية المحادثة والعلاقة/الفصل |
| journey | student | ملكية تقدم الطالب |
| teacher/memorization-attempts | teacher | المعلم المسند والعلاقة النشطة |
| talent-reviews | student capability | الطلب يخص الطالب؛ دون اشتراط موافقة ولي الأمر لهذه العملية |
| teacher/talent-reviews | teacher | الطلب مسند للمعلم المعتمد |
| admin/talent-reviews | admin | قائمة الإسناد وإعادة التعيين وسجل الأحداث |
| recitations/audio | audio capability | طالب نشط أو معلم موثق ثم تحقق ملكية/إسناد لكل كائن |

حارس Supabase يتحقق من الهوية عبر Auth endpoint، ثم يقرأ PlatformAccessGuard الدور والحالة والملف والموافقة عند الحاجة. لكنه لا يضع معرف المنصة في سياق موحد يمر تلقائيًا إلى كل استعلام؛ الخدمات تحل الهوية مرة أخرى من subject.

## 7. فجوات أمنية مثبتة من الكود

| الأولوية | الملاحظة | السبب | الخطر | المطلوب |
|---|---|---|---|---|
| Critical | لا توجد سياسات RLS/GRANT في ملفات SQL المفحوصة | الترحيلات تنشئ الجداول والفهارس والمحفزات فقط | الاعتماد على API وحدها؛ أي اتصال DB آخر قد يتجاوز تفويضها | أدوار منفصلة وgrants محدودة وسياسات واختبارات deny |
| Critical | هوية actor تعتمد على GUC خام | app.actor_id يضبط يدويًا في خدمات الحفظ والمواهب | SQL بدور التطبيق يستطيع تغيير القيمة وانتحال actor عند تجاوز منطق الخدمة | سياق موثق/موقّع أو جلسة DB بهوية مستقلة؛ لا تثق في GUC وحده |
| Critical | تجاوز حماية سجل الصوت يعتمد على GUC خام | محفز 011 يسمح بالحذف إذا app.audio_audit_retention_purge=true | دور التطبيق يستطيع ضبط القيمة ومحاولة حذف السجل مباشرة | إجراء حذف محدود الصلاحية أو worker role مستقل |
| High | DATABASE_URL مشترك لمساري runtime والترحيل | DatabaseModule وmigrate.mjs يقرآن المتغير نفسه | احتمال تشغيل API بصلاحيات DDL أوسع من اللازم | فصل DATABASE_URL عن DATABASE_MIGRATION_URL |
| High | سياق الهوية غير موحد في DatabaseService | query وtransaction لا يفرضان actor context؛ بعض الخدمات تضبطه يدويًا | اختلاف تنفيذ السياسة أو نسيان السياق | غلاف موحد لمعاملات actor/system/worker |
| High | العامل الدوري للصوت يستخدم DatabaseService نفسه | AudioRetentionWorker يستدعي AudioStorageService في عملية API | لا يوجد فصل صلاحيات قاعدة بيانات للعامل | دور/اتصال worker أو إجراء ضيق منفصل |
| High | بعض تطابقات الملكية تعتمد على منطق الخدمة | علاقات المهمة والمحاولة وملف الصوت تتطلب تطابق عدة معرفات | خطأ خدمة أو اتصال DB آخر قد يكتب روابط غير متطابقة | قيود مركبة واختبارات سلبية |
| Medium | جداول غير مكتملة الاستخدام | media_assets وmoderation_reports وtasks لا تقابلها خدمات API مكتملة في النطاق المفحوص | منح صلاحيات مستقبلية قبل تصميم الميزة | إبقاؤها بلا وصول runtime حتى اعتمادها |
| Medium | إسناد actor في سجلات الأحداث غير مكتمل مرجعيًا | actor_id في بعض الجداول اختياري بلا FK | صعوبة التحقق من هوية الفاعل أو تسجيل مرجع غير صالح | تعريف actor بشري/system وربط موثوق |
| Medium | اختلاف حدود الصوت | SQL يسمح 25 MiB و1800 ثانية؛ CI يضبط 15 MiB و600 ثانية | اختلاف حدود المنتج والتحقق والتخزين | توحيد الحدود في API وDB والتخزين والاختبارات |

### تفاصيل تدقيقية

- set_config لــ app.actor_id مضبوط transaction-local في خدمات الحفظ والمواهب؛ هذا يقلل بقاء القيمة على اتصال Pool بعد المعاملة، لكنه لا يمنع تزويرها من اتصال يملك بيانات اعتماد DB نفسها.
- المحفز 009 يقارن actor_value بالمعلم المسند ويتحقق من نشاط العلاقة وتوثيق المعلم. هذا تحقق إضافي، وليس إثباتًا مستقلًا لمصدر actor_value.
- المحفز 003/006 يستخدم app.actor_id لتسجيل صاحب الحدث؛ صحة السجل تعتمد على مصدر الهوية الذي وضع القيمة.
- المحفز 011 يسمح بحذف سجل الوصول إذا كانت app.audio_audit_retention_purge مساوية true؛ الشرط لا يصادق على هوية العامل.
- AudioStorageService يحدث حالة الملف بعد رفض الرفع عبر DatabaseService.query خارج المعاملة السابقة؛ يجب أن يغطيه غلاف الاستعلامات الموحد.
- CI يستخدم PostgreSQL محليًا وS3Mock؛ هذا مناسب لاختبارات التكامل لكنه لا يثبت RLS في Supabase.
- اختبار platform-authorization.integration.test.mjs يختبر PlatformAccessGuard وحالة الحساب والموافقة والتحقق، ولا يختبر عزل صفوف PostgreSQL.

## 8. أدوار قاعدة البيانات المقترحة

الأسماء التالية تصميمية ولم تُنشأ في Supabase:

| الدور | المهمة | القيود |
|---|---|---|
| hifzroom_owner | ملكية المخطط والجداول ودوال السياسات | لا يستخدم في runtime |
| hifzroom_migrator | تطبيق DDL والترحيلات | اعتماد منفصل ومحمي |
| hifzroom_api | استعلامات API | NOSUPERUSER وNOBYPASSRLS، لا يملك الجداول، grants محددة |
| hifzroom_worker | الاحتفاظ والمهام الدورية | تنفيذ إجراء محدد فقط |
| hifzroom_audit_reader | مراجعة سجلات الأمن | قراءة Views/جداول تدقيق محددة |
| hifzroom_support_readonly | تشخيص محدود | Views منزوعة الحقول الحساسة |

تحقق من إمكانات Supabase وConnection Pooler قبل إصدار SQL لإنشاء الأدوار.

### فصل بيانات الاتصال

- DATABASE_URL: اتصال API بدور hifzroom_api.
- DATABASE_MIGRATION_URL: اتصال الترحيلات بدور migrator.
- WORKER_DATABASE_URL: اتصال مستقل للعامل إذا فُصل عن API.
- هذا الفصل غير مكتمل حاليًا؛ migrate.mjs يستخدم DATABASE_URL.
- لا يوضع اتصال PostgreSQL أو سر DB في تطبيق الهاتف أو سجلات CI.
- لا تستخدم اعتماد مالك المشروع أو postgres كاعتماد API.

## 9. سياق الهوية داخل PostgreSQL

1. Supabase Auth يثبت subject؛ قاعدة المنصة تحل users.id وrole وstatus من الربط الفريد auth_provider/auth_subject.
2. لا تقبل user_id أو role من body أو query أو headers كهوية فاعلة.
3. كل عملية actor-scoped تعمل داخل transaction واحدة وعلى اتصال واحد.
4. يجب أن يربط السياق actor_id وauth_subject وrequest_id ووقت الانتهاء ونطاق العملية.
5. لا يثق RLS أو محفز حساس في GUC خام دون تحقق تشفيري أو مصدر جلسة مستقل.
6. لا يستطيع دور API قراءة مادة تحقق تسمح له بتزوير هوية مستخدم آخر.
7. للعامل هوية خدمة ونطاق مستقلان؛ لا يرث هوية مستخدم بشري.
8. اختبر commit وrollback وإعادة استخدام اتصال Pool وفشل استعلام بعد وضع السياق.

### خيارات الهوية وحدود التنفيذ

اعتمد فرع التنفيذ نموذجًا مرحليًا للاتصال المباشر بـ PostgreSQL:

1. يتحقق SupabaseAuthGuard من Bearer token عبر Supabase Auth.
2. يمرر UUID الموثق إلى DatabaseService.
3. يضع DatabaseService claim داخل المعاملة فقط، ثم ينفذ SET LOCAL ROLE hifzroom_runtime.
4. تستخرج سياسات RLS المستخدم الداخلي من private.current_actor_id().

هذا النموذج أفضل من app.actor_id خام لأن الخدمات لم تعد تقرر هوية الفاعل عبر معرف داخلي من الطلب، كما أن دور runtime لا يملك صلاحيات superuser أو bypassrls. لكنه ليس تحققًا مستقلًا من توقيع JWT داخل PostgreSQL؛ يستطيع runtime نفسه ضبط request.jwt.claims إذا اختُرقت عملية API أو نُفذ SQL تعسفي بصلاحيتها.

لذلك:
- لا تصف التنفيذ بأنه يمنع انتحال الهوية بعد اختراق API أو SQL injection.
- لا تعتبر RLS وحدها حد الثقة النهائي.
- بوابة الإنتاج تبقى مفتوحة إلى أن يعتمد مسار تحقق مستقل، مثل بوابة موثوقة تتحقق من JWT الأصلي قبل تمرير claims، أو signer/verifier منفصل لا يقبل subject غير مثبت.
- لا تنقل مفتاح توقيع إلى API runtime ثم تعتبر ذلك فصلًا للثقة.
- اختبارات spoofing الحالية تثبت أن app.actor_id القديم لا يغير الهوية المحسوبة، ولا تثبت أن runtime لا يستطيع تغيير request.jwt.claims.

لا يُعتمد إطلاق الإنتاج قبل اختبار spoofing وreplay وexpiry وkey rotation وتزامن Pool، وإثبات حد الهوية المستقل أو قبول المخاطر بقرار موثق من مالك النظام.

## 10. قواعد السياسات لكل جدول

- شغّل RLS على كل جدول مستخدم/طفل/محادثة/تقدم/تسجيل/تدقيق يحتاج عزلًا.
- السياسة الافتراضية deny؛ SELECT لا يمنح INSERT أو UPDATE أو DELETE.
- استخدم WITH CHECK للتحقق من ملكية الصف الجديد بعد INSERT/UPDATE.
- امنع العميل من تغيير owner_id وstudent_id وteacher_id وstatus وverified_at وassigned_teacher_id خارج انتقالات الخدمة.
- اجعل جداول التقييم والأحداث وسجل الصوت append-only، باستثناء إجراء احتفاظ محدود.
- لا تنشئ سياسة admin عامة على كل الجداول؛ افصل إدارة الحساب عن قراءة محتوى الطفل.
- لا تعتمد سياسة المعلم على role فقط؛ أثبت علاقة نشطة أو إسنادًا قائمًا.
- لا تسمح بالوصول إلى conversations/messages إلا بعضوية صالحة ومشاركة فعلية.
- لا تعرض ملفات التخزين بسياسات عامة؛ API يفوض كل URL قبل توقيعه.
- الجداول غير المستخدمة تبقى بلا grants للـ runtime حتى اعتماد ميزتها واختباراتها.

## 11. اختبارات القبول قبل Migration RLS

تُشغل الاختبارات على قاعدة مستقلة مع أدوار مماثلة للإنتاج، لا باستخدام مالك الجداول أو superuser.

| المجموعة | السماح | المنع |
|---|---|---|
| الطالب | قراءة ملفه وتقدمه وطلب موهبته وتسجيلاته | قراءة طالب آخر أو تعديل دوره/موافقته/تقدمه المعتمد |
| المعلم | قراءة طلابه ومحاولاتهم وطلبات المواهب المسندة | قراءة طالب غير مرتبط أو إعادة تقييم طلب غير مسند |
| الفصل | المالك والأعضاء النشطون حسب العملية | عضو مرفوض/محذوف أو معلم غير مالك |
| الرسائل | أعضاء المحادثة النشطون فقط | الوصول بمجرد معرفة conversation_id |
| الحفظ | الطالب يبدأ مرحلته؛ المعلم المسند يراجعها | الطالب يضع completed أو يغير approved_by_teacher_id |
| المواهب | الطالب يقرأ طلبه؛ المعلم المكلف يقيّم الإصدار الحالي؛ الإدارة تسند | معلم غير مكلف أو إصدار قديم |
| الصوت | المالك والمعلم المسند ضمن الغرض | تبديل asset/student/teacher أو إعادة استخدام رابط منتهي |
| التدقيق | كتابة محدودة؛ سجلات الصوت append-only | UPDATE/DELETE من runtime أو worker، حتى مع GUC قديم؛ الحذف ينتظر آلية احتفاظ منفصلة معتمدة |
| العمال | إجراء احتفاظ محدد | قراءة الرسائل/الملفات أو حذف خارج نافذة الاحتفاظ |
| Pool | لا تتغير هوية A إلى B بعد commit/rollback | تسرّب سياق بين معاملتين |

### اختبارات الهجوم ونتائج التنفيذ الحالية

| الاختبار | النتيجة الحالية |
|---|---|
| ضبط `app.actor_id` على UUID مختلف | أضيف إلى اختبار PostgreSQL؛ يجب أن تبقى `private.current_actor_id()` مرتبطة بـ `request.jwt.claims` |
| ضبط `app.audio_audit_retention_purge=true` ومحاولة حذف سجل | يُرفض من runtime وworker؛ لا توجد صلاحية DELETE للعامل، والـ trigger يرفض التعديل والحذف |
| سياق JWT منتهي أو replay من طلب مختلف | غير منفذ؛ لأن PostgreSQL لا يتحقق مستقلًا من توقيع JWT في النموذج الحالي. هذه بوابة إنتاج مفتوحة |
| طالب A وB بالتزامن | أضيف اختبار معاملات متزامنة في فرع التنفيذ |
| إعادة استخدام اتصال Pool بعد COMMIT وROLLBACK | أضيف اختبار على الاتصال الفيزيائي نفسه للتحقق من عدم تسرب claims محلية |
| اتصال مباشر باسم `hifzroom_api_login` | لم يُختبر بعد؛ الدور يُنشأ NOLOGIN ويحتاج تهيئة LOGIN وكلمة مرور خارج Git. اختبار CI يبدّل إلى `hifzroom_runtime` |
| خصائص دور runtime وworker | اختبار CI يتحقق من عدم امتلاك الدور الفعلي SUPERUSER أو BYPASSRLS |
| حدود عامل الصوت | يمنع قراءة users/messages؛ ويستطيع إدارة metadata الصوتية، لكنه لا يحذف أحداث التدقيق append-only |
| CRUD لكل جدول | لم تكتمل مصفوفة CRUD لكل جدول؛ التغطية الحالية اختبار تأسيسي وليست شهادة تغطية شاملة |

لا تعتبر الاختبارات التي لم تُشغّل على CI ناجحة. تشغيلات Actions الأخيرة لم تخصص runner ولم تتضمن خطوات أو سجلات تنفيذ، لذلك تبقى نتائج اختبارات PostgreSQL الفعلية غير مثبتة حتى الآن.

## 12. فجوات قيود البيانات

| المجال | الوضع الحالي | التحسين المطلوب |
|---|---|---|
| علاقة الطالب بالمعلم | لا يوجد قيد فريد يحدد عدد العلاقات النشطة لكل زوج | قرر السماح بأكثر من علاقة نشطة أو منعها ثم أضف القيد |
| تقدم الطالب والمحاولة | trigger يتحقق من الطالب والمرحلة والمعلم عند إنشاء المحاولة | اختبارات DB سلبية لكل mismatch |
| إسناد الصوت | الخدمة تتحقق من الملكية والإسناد وتربط الصوت بالمحاولة لاحقًا | قيود مركبة تمنع ربط asset بطالب/معلم/طلب مختلف |
| المهام والتكليف | توجد مفاتيح أساسية لكن لا يكتمل إثبات انتماء الطالب للفصل في المخطط | لا تفعّل endpoints قبل قواعد العضوية |
| سجلات الأحداث | سجلات الصوت append-only؛ لم تعتمد آلية حذف أحداث التدقيق بعد | اعتماد retention procedure منفصل وصلاحية ضيقة بعد موافقة سياسة الاحتفاظ |
| الوسائط | media_assets وrecitation_audio_assets نموذجان متوازيان | لا تدمجهما قبل حصر المستهلكين؛ امنع مسار الصوت العام |
| حدود الصوت | SQL يسمح 25 MiB و1800 ثانية؛ CI يضبط 15 MiB و600 ثانية | اعتماد حد واحد في API وDB والتخزين والاختبارات |

## 13. خارطة التنفيذ

| المرحلة | المهمة | المكونات المتأثرة | بوابة الخروج |
|---|---|---|---|
| A | توحيد سياق الهوية وحسم آلية التحقق | auth-context، guards، DatabaseService | spoofing وpool isolation |
| B | فصل runtime عن migrator والعامل | database.module.ts، migrate.mjs وإعدادات التشغيل | إثبات roles/grants لكل اتصال |
| C | حسم قيود الملكية والعلاقات | ترحيل جديد بعد مراجعة منفصلة | قيود سلبية وترقية/تراجع آمن |
| D | تطبيق RLS على مجموعات صغيرة | الهوية ثم المحادثة والحفظ ثم الصوت والتدقيق | allow/deny بدور runtime غير مالك |
| E | تغطية كل مسار API والاستثناءات | الخدمات وonboarding وworkers | لا مسار بلا سياق أو استثناء موثق |
| F | المراقبة والتراجع | runbooks وCI وSupabase | أدلة استعادة ومراقبة قبل التفعيل |

لا تجمع إنشاء الأدوار وتغيير GRANT وتفعيل RLS على كل الجداول في ترحيل واحد. نفذ توسعًا تدريجيًا واختبارات مستقلة مع خطة تراجع.

## 14. حدود التنفيذ الحالي

- أضيف ترحيل 012 إلى الفرع المستقل `feat/postgres-rls-foundation`؛ لم يُدمج ولم يُطبق على Supabase الإنتاجي.
- الترحيل يفعّل RLS وFORCE RLS على 24 جدولًا، وينشئ سياسات أولية ودوال مساعدة وأدوار runtime/worker.
- رُبطت خدمات API بسياق المعاملة، وفُصلت اتصالات API والمهاجر والعامل عبر متغيرات بيئة مستقلة.
- قُيدت صلاحية SELECT على users بحيث لا يقرأ runtime auth_subject أو email_normalized.
- أضيف اختبار تكامل لعزل الصفوف والصلاحيات، لكن لم يثبت نجاح CI على أحدث SHA بسبب فشل تخصيص runner قبل تنفيذ أي خطوة.
- لم تُهيأ كلمات مرور أدوار الإنتاج، ولم تُغيّر أسرار Supabase أو شبكة المشروع.
- سياق request.jwt.claims الحالي يمرره API بعد التحقق من Supabase Auth، لكنه لا يخضع لتحقق توقيع مستقل داخل PostgreSQL؛ لذلك التنفيذ ليس إثباتًا ضد اختراق API أو SQL injection.
- Worker يستخدم دور DB منفصلًا لكنه يعمل حاليًا ضمن عملية NestJS نفسها؛ فصل العملية لم يثبت بعد.
- لا تثبت الوثيقة اتصالًا حيًا بقاعدة Supabase أو نجاح نشر إنتاجي.

## 15. شروط تفعيل الإنتاج

لا يُطبق RLS على Supabase الإنتاجي إلا بعد:
- مراجعة live schema والأدوار والمنح والسياسات الحالية وأخذ backup قابل للاستعادة.
- اعتماد سياق هوية مستقل عن قدرة runtime على ضبط claims، أو قبول حد الثقة الحالي بقرار أمني موثق.
- إعداد مستخدم ترحيل مميز منفصل عن DATABASE_URL.
- إعداد hifzroom_api_login وhifzroom_worker_login بكلمات مرور خارجية، والتحقق من خصائصهما وعضويتهما.
- اجتياز migration 012 على CI PostgreSQL حديث، ثم على staging، بعد جميع التعديلات الحالية.
- اختبارات allow/deny وBOLA وcolumn privileges وworker boundaries وpool isolation وrollback.
- اختبار تدفقات الصوت وعمليات الحذف والاحتفاظ بعد اعتماد سياسة المدد.
- مراجعة SQL وخطة تراجع أمامية وعدم اتصال CI بالإنتاج.
- موافقة صريحة على الإطلاق من مالك المشروع.

أي فشل أو غياب سجلات تنفيذ CI يبقي بوابة الإنتاج مغلقة؛ لا يُعاد تشغيل Workflow بلا تحديد سبب الفشل.

