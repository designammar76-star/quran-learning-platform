# عقد API — مسودة الإصدار الأول

Base path: `/api/v1`

> هذا الملف يجمع المسارات الفعلية المقيدة حالياً والمسارات المخطط لها. وجود مسار في العقد لا يعني أن Controller أو Service الخاص به قد نُفّذ.

## الصحة والتهيئة

- `GET /health` — فحص تشغيل API فقط، لا يكشف أسراراً أو تفاصيل البنية. مسار عام معلّم صراحةً بـ `@Public()`.

## الهوية وتهيئة الحساب الداخلي

- `POST /onboarding` — **منفذ ومتحقق منه في CI** لإنشاء سجل منصة أولي لهوية Supabase موثقة.
  - يتطلب Bearer access token صالحاً؛ يقرأ الخادم subject من نتيجة تحقق Supabase فقط.
  - الطلب للطالب: `{ "role": "student", "displayName": "...", "ageBand": "10-13" }`، أو للمعلم: `{ "role": "teacher", "displayName": "..." }`.
  - الأدوار المقبولة هي student وteacher فقط؛ لا يقبل admin أو userId أو authSubject أو حالة الحساب من العميل.
  - ينشأ السجل بحالة `pending`. ملف المعلم يبدأ `draft`، وملف الطالب لا ينشئ موافقة ولي أمر.
  - إعادة الطلب للهوية والدور نفسيهما آمنة وتعيد السجل القائم مع `created: false`. طلب دور مختلف للهوية نفسها يعيد `409 ACCOUNT_ROLE_CONFLICT`.
  - المسار معطّل افتراضياً. لا يعمل إلا عند ضبط `ACCOUNT_ONBOARDING_ENABLED=true` بعد اجتياز بوابات البلد والسياسة والحماية.
  - يستخدم `@AllowSupabaseIdentity()` لتجاوز فحص جاهزية حساب المنصة فقط؛ ولا يتجاوز مصادقة Supabase.
- `GET /me` — **منفذ ومتحقق منه في CI** لقراءة الحساب الداخلي وحالة الجاهزية. لا يمنح وحده صلاحيات ميزات الطالب أو المعلم، ويستخدم `@AllowSupabaseIdentity()`.

المسارات التالية مقترحة في سيناريو التسجيل، لكنها **غير منفذة حالياً**. لا تنشئ جلسة أو حساب Supabase حقيقيًا عبر هذه المسارات قبل اكتمال تدفق التسجيل وربط المزود:
- `POST /auth/register`
- `POST /auth/session`
- `POST /auth/refresh`
- `POST /auth/logout`

## فرض المصادقة والتفويض

- كل المسارات غير العامة تتطلب هوية Supabase موثقة.
- كل مسار غير عام يجب أن يعلن سياسة Platform Access صريحة. المسار الذي لا يعلنها يُرفض بـ `403 PLATFORM_ACCESS_POLICY_MISSING`.
- استخدم `@RequirePlatformRoles('student')` أو `@RequirePlatformRoles('teacher')` أو `@RequirePlatformRoles('admin')` للمسارات الوظيفية.
- يتطلب المسار الوظيفي حساباً داخلياً نشطاً؛ الطالب يحتاج ملفاً وموافقة ولي أمر موثقة غير مسحوبة، والمعلم يحتاج ملفاً واعتماداً موثقاً، والإدارة تحتاج حساب admin نشطاً.
- سحب الموافقة أو تعليق الحساب أو إلغاء اعتماد المعلم يمنع الطلب التالي؛ لا توجد cache لصلاحيات الحساب في هذه الطبقة.
- يجب على كل ميزة إضافة تفويض object-level للعلاقات والعضويات والملكية داخل خدمات المجال. الحارس العام لا يثبت علاقة معلم بطالب ولا عضوية غرفة.

## الغرف والعضويات — مخطط فقط، غير منفذ

- `POST /classrooms` — إنشاء غرفة بواسطة معلم معتمد.
- `GET /classrooms` — قائمة الغرف التي يحق للمستخدم رؤيتها.
- `GET /classrooms/:classroomId` — تفاصيل غرفة بعد فحص العضوية أو الملكية.
- `POST /classrooms/:classroomId/join-requests` — طلب انضمام.
- `POST /classrooms/:classroomId/members/:userId/approve` — موافقة مالك الغرفة على العضوية.
- `DELETE /classrooms/:classroomId/members/:userId` — إزالة العضوية وفق سياسة الصلاحيات.

يجب فحص ملكية المعلم للغرفة وعلاقة الطالب وموافقة الانضمام داخل خدمة الغرف، وليس عبر role guard وحده.

## المحادثات والوسائط — مخطط فقط، غير منفذ

- `GET /conversations/:conversationId/messages`
- `POST /conversations/:conversationId/messages`
- `POST /conversations/:conversationId/audio-uploads`
- `GET /media/:mediaId/access-url`

يجب التحقق من عضوية المحادثة وصلاحية الوسائط لكل طلب. الرسائل الخاصة محصورة بعلاقة معلم/طالب معتمدة، ولا توجد رسائل خاصة بين الطلاب. التخزين يجب أن يكون خاصاً مع فحص نوع الملف وحجمه ومدته وروابط وصول قصيرة الصلاحية.

## المصحف ورحلة الحفظ — مخطط فقط، غير منفذ

- `GET /quran/surahs`
- `GET /quran/surahs/:surahNumber/verses`
- `GET /journey/stages`
- `GET /journey/me/progress`
- `POST /journey/stages/:stageId/attempts`
- `POST /memorization-attempts/:attemptId/teacher-review`

مصدر النص القرآني وترخيصه واعتماده ما زالت قرارات مفتوحة. لا يجوز للعميل تعيين مرحلة مكتملة أو اعتماد محاولة؛ انتقالات الحفظ واعتماد المعلم يقررهما الخادم.

## المهام والبلاغات — مخطط فقط، غير منفذ

- `POST /tasks`
- `GET /tasks`
- `POST /tasks/:taskId/submissions`
- `POST /reports`
- `GET /admin/reports` — مشرف سلامة مخول فقط.

## معايير عامة

- JSON UTF-8.
- الأخطاء بهيكل ثابت: `code`, `message`, `requestId`، و`details` آمنة عند الحاجة.
- Pagination باستخدام cursor للقوائم الكبيرة.
- Idempotency للطلبات الحساسة أو القابلة للتكرار.
- Rate limits حسب المسار والدور والحساب.
- لا تضمّن محتوى الرسائل أو التسجيلات في سجلات الأخطاء.
- لا تعتبر أي مسار مخطط منفذاً قبل وجود Controller/Service واختبارات صلاحيات وتكامل تخصه.

لا يمثل اختيار role في طلب onboarding اعتماداً أو إذناً تعليمياً. تبقى موافقة ولي الأمر واعتماد المعلم وتفعيل الحساب إجراءات خادمية مستقلة.
