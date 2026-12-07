# عقد API — مسودة الإصدار الأول

Base path: \`/api/v1\`

## الصحة والتهيئة

- \`GET /health\` — فحص تشغيل API فقط، لا يكشف أسراراً أو تفاصيل البنية.

## الهوية وتهيئة الحساب الداخلي

- \`POST /onboarding\` — إنشاء سجل منصة أولي لهوية Supabase موثقة.
  - يتطلب Bearer access token صالحاً؛ يقرأ الخادم subject من نتيجة تحقق Supabase فقط.
  - الطلب: \`{ "role": "student", "displayName": "...", "ageBand": "10-13" }\` للطالب، أو \`{ "role": "teacher", "displayName": "..." }\` للمعلم.
  - الأدوار المقبولة في هذا المسار هي student وteacher فقط؛ لا يقبل admin أو userId أو authSubject أو حالة الحساب من العميل.
  - ينشأ السجل بحالة \`pending\`. ملف المعلم يبدأ \`draft\`، وملف الطالب لا ينشئ موافقة ولي أمر.
  - إعادة الطلب للهوية والدور نفسيهما آمنة وتعيد السجل القائم مع \`created: false\`. طلب دور مختلف للهوية نفسها يعيد \`409 ACCOUNT_ROLE_CONFLICT\`.
  - المسار معطّل افتراضياً. لا يعمل إلا عند ضبط \`ACCOUNT_ONBOARDING_ENABLED=true\` بعد اجتياز بوابات البلد والسياسة والحماية.
- \`GET /me\` — قراءة الحساب الداخلي وحالة الجاهزية؛ لا يمنح وحده صلاحيات ميزات الطالب أو المعلم.

لا يمثل اختيار role في الطلب اعتماداً أو إذناً تعليمياً. تبقى موافقة ولي الأمر واعتماد المعلم وتفعيل الحساب إجراءات خادمية مستقلة.

## الغرف

- \`POST /classrooms\`
- \`GET /classrooms\`
- \`GET /classrooms/:classroomId\`
- \`POST /classrooms/:classroomId/join-requests\`
- \`POST /classrooms/:classroomId/members/:userId/approve\`
- \`DELETE /classrooms/:classroomId/members/:userId\`

## المحادثات

- \`GET /conversations/:conversationId/messages\`
- \`POST /conversations/:conversationId/messages\`
- \`POST /conversations/:conversationId/audio-uploads\`
- \`GET /media/:mediaId/access-url\`

يجب التحقق من عضوية المحادثة وصلاحية الوسائط لكل طلب.

## المصحف ورحلة الحفظ

- \`GET /quran/surahs\`
- \`GET /quran/surahs/:surahNumber/verses\`
- \`GET /journey/stages\`
- \`GET /journey/me/progress\`
- \`POST /journey/stages/:stageId/attempts\`
- \`POST /memorization-attempts/:attemptId/teacher-review\`

## المهام والبلاغات

- \`POST /tasks\`
- \`GET /tasks\`
- \`POST /tasks/:taskId/submissions\`
- \`POST /reports\`
- \`GET /admin/reports\` — مشرف مخول فقط.

## معايير عامة

- JSON UTF-8.
- الأخطاء بهيكل ثابت: \`code\`, \`message\`, \`requestId\`, و\`details\` آمنة عند الحاجة.
- Pagination باستخدام cursor للقوائم الكبيرة.
- Idempotency للطلبات الحساسة أو القابلة للتكرار.
- Rate limits حسب المسار والدور والحساب.
- لا تضمّن محتوى الرسائل أو التسجيلات في سجلات الأخطاء.
