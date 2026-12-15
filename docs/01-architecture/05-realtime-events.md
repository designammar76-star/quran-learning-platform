# WebSocket والأحداث الفورية

## المبدأ

اتصال WebSocket لا يمنح حق الوصول تلقائياً. بعد المصادقة، يجب التحقق من صلاحية الانضمام إلى كل قناة/غرفة على الخادم.

## قنوات مقترحة

- `classroom:{classroomId}` — للأعضاء المعتمدين فقط.
- `conversation:{conversationId}` — للأعضاء المعتمدين فقط.
- `user:{userId}` — للإشعارات الخاصة بالمستخدم نفسه بعد التحقق.

## أحداث أولية

| الحدث | الاتجاه | البيانات المسموحة |
|---|---|---|
| `message.created` | خادم إلى أعضاء المحادثة | messageId, conversationId, senderId, createdAt, body preview |
| `message.read` | خادم إلى صاحب الرسالة | messageId, readerId, readAt |
| `classroom.member.changed` | خادم إلى المعلم/الأعضاء المعنيين | classroomId, memberId, state |
| `memorization.review.updated` | خادم إلى الطالب والمعلم | attemptId, status, reviewedAt |
| `presence.changed` | خادم إلى أعضاء مخولين | userId, state, timestamp |

## شروط أمنية

- لا تقبل `conversationId` من العميل دون فحص العضوية.
- لا ترسل وجود الطالب (presence) إلى أشخاص خارج السياق التعليمي.
- لا تبث روابط صوتية دائمة داخل الأحداث.
- افصل قنوات الرسائل الخاصة عن القنوات الجماعية.
- ضع حدوداً لحجم الرسالة وعدد الاتصالات ومحاولات الإرسال.
- لا تعتمد على إخفاء قناة في الواجهة كوسيلة حماية.
