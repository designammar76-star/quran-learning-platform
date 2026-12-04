# عقد API — مسودة الإصدار الأول

Base path: `/api/v1`

## الصحة والتهيئة

- `GET /health` — فحص تشغيل API فقط، لا يكشف أسراراً أو تفاصيل البنية.

## الهوية

- `POST /auth/register` — إنشاء حساب وفق مسار موافقة صالح.
- `POST /auth/session` — بدء الجلسة بعد تحقق مزود الهوية.
- `POST /auth/refresh` — تدوير رمز التحديث.
- `POST /auth/logout` — إبطال الجلسة الحالية.

لم تُنفذ هذه المسارات بعد. لا تضف دخولاً حقيقياً قبل اعتماد مزود الهوية وتدفق الموافقة.

## الغرف

- `POST /classrooms`
- `GET /classrooms`
- `GET /classrooms/:classroomId`
- `POST /classrooms/:classroomId/join-requests`
- `POST /classrooms/:classroomId/members/:userId/approve`
- `DELETE /classrooms/:classroomId/members/:userId`

## المحادثات

- `GET /conversations/:conversationId/messages`
- `POST /conversations/:conversationId/messages`
- `POST /conversations/:conversationId/audio-uploads`
- `GET /media/:mediaId/access-url`

يجب التحقق من عضوية المحادثة وصلاحية الوسائط لكل طلب.

## المصحف ورحلة الحفظ

- `GET /quran/surahs`
- `GET /quran/surahs/:surahNumber/verses`
- `GET /journey/stages`
- `GET /journey/me/progress`
- `POST /journey/stages/:stageId/attempts`
- `POST /memorization-attempts/:attemptId/teacher-review`

## المهام والبلاغات

- `POST /tasks`
- `GET /tasks`
- `POST /tasks/:taskId/submissions`
- `POST /reports`
- `GET /admin/reports` — مشرف مخول فقط.

## معايير عامة

- JSON UTF-8.
- الأخطاء بهيكل ثابت: `code`, `message`, `requestId`, و`details` آمنة عند الحاجة.
- Pagination باستخدام cursor للقوائم الكبيرة.
- Idempotency للطلبات الحساسة أو القابلة للتكرار.
- Rate limits حسب المسار والدور والحساب.
- لا تضمّن محتوى الرسائل أو التسجيلات في سجلات الأخطاء.
