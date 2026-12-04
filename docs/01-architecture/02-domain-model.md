# نموذج المجال والبيانات

## الكيانات الأساسية

- `users`: الهوية العامة، الدور، حالة الحساب، معرف UUID.
- `student_profiles`: بيانات الطالب الضرورية، والفئة العمرية وإعدادات العرض.
- `teacher_profiles`: بيانات مهنية وحالة التحقق والاعتماد.
- `guardian_consents`: سجلات الموافقة والتحقق وإصدار السياسة.
- `teacher_student_relationships`: العلاقة التعليمية النشطة التي تسمح بقنوات خاصة وفق الضوابط.
- `classrooms`: الغرفة ونوعها ومالكها وحالتها.
- `classroom_memberships`: علاقة المستخدم بالغرفة وحالة العضوية.
- `conversations`: قناة جماعية أو خاصة مرتبطة بسياق تعليمي.
- `conversation_members`: أعضاء المحادثة المسموح لهم.
- `conversation_members`: العضوية الصريحة في كل محادثة.
- `messages`: النص والبيانات الوصفية ومعرف أصل صوتي اختياري.
- `media_assets`: بيانات الملف المخزن في Object Storage وحالة الفحص والاحتفاظ.
- `quran_surahs`: بيانات السور المرجعية.
- `journey_stages`: جدول ترتيب مراحل الحفظ المستقل.
- `student_journey_progress`: حالة الطالب لكل مرحلة.
- `memorization_attempts`: محاولات الاختبار ونتائجها وقرار المعلم.
- `tasks` و`task_assignments`: التكليفات والواجبات.
- `moderation_reports`: البلاغات ومتابعة معالجتها.
- `audit_logs`: سجل الإجراءات الحساسة.

## العلاقات الجوهرية

```mermaid
erDiagram
  USERS ||--o{ CLASSROOMS : owns
  USERS ||--o{ CLASSROOM_MEMBERSHIPS : joins
  CLASSROOMS ||--o{ CLASSROOM_MEMBERSHIPS : contains
  CLASSROOMS ||--o{ CONVERSATIONS : has
  CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : includes
  USERS ||--o{ CONVERSATION_MEMBERS : participates
  CONVERSATIONS ||--o{ MESSAGES : contains
  USERS ||--o{ MESSAGES : sends
  USERS ||--o{ STUDENT_JOURNEY_PROGRESS : tracks
  JOURNEY_STAGES ||--o{ STUDENT_JOURNEY_PROGRESS : defines
  STUDENT_JOURNEY_PROGRESS ||--o{ MEMORIZATION_ATTEMPTS : attempts
```

## قواعد البيانات

- UUID داخلي غير قابل للتغيير لكل مستخدم.
- لا تستخدم البريد الإلكتروني كـ primary key.
- النص القرآني المرجعي يُدار في جداول/حزمة بيانات موثوقة منفصلة عن نصوص المستخدمين.
- ملفات الوسائط خارج PostgreSQL؛ نخزن object key ومدة التسجيل وحجمه ونوعه وحالة الفحص فقط.
- حذف الحساب قد يتطلب إخفاء الهوية أو الاحتفاظ المحدود بسجلات واجبة قانوناً؛ تحدد السياسة هذا بعد مراجعة قانونية.
- كل علاقة طالب/معلم يجب أن تكون قابلة للتحقق: ارتباط مباشر أو عضوية غرفة/مسار تعليمي نشط.
