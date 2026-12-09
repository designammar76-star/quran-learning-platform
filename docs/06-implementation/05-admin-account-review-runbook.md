# تشغيل مراجعة الحسابات وحماية القاصرين

## النطاق

هذا الدليل يشرح آلية المراجعة الإدارية الأولية لحسابات الطالب والمعلم. اختيار الدور في التطبيق لا يمنح أي صلاحية تشغيلية. يظل حساب الطالب أو المعلم محجوباً إلى أن يسجل مدير مخوّل قرار المراجعة في قاعدة البيانات.

هذه آلية تشغيل يدوية انتقالية وليست بديلاً عن مراجعة قانونية لبلد الطفل وبلد مشغل الخدمة. لا يُعد إنشاء سجل موافقة داخل المنصة دليلاً على صحة الموافقة ما لم يتحقق المشغل فعلياً من مصدرها وفق السياسة المعتمدة.

## 1. إنشاء أول مدير للمنصة

1. أنشئ مستخدماً في Supabase Auth باستخدام حساب المشغل المؤسسي، وتأكد من تأكيد بريده الإلكتروني.
2. انسخ UUID لمستخدم Supabase من لوحة المشروع. لا تستخدم كلمة مرور أو مفتاح service_role في الأمر.
3. تأكد أن قاعدة المنصة فارغة من حسابات admin.
4. نفّذ الأمر من بيئة تشغيل موثوقة ومتصلة بقاعدة PostgreSQL المقصودة، مع تمرير المتغيرات في جلسة آمنة:

~~~bash
export DATABASE_URL='postgresql://...'
export BOOTSTRAP_ADMIN_SUPABASE_SUBJECT='<SUPABASE_AUTH_USER_UUID>'
export BOOTSTRAP_ADMIN_DISPLAY_NAME='Platform Administrator'
export BOOTSTRAP_ADMIN_CONFIRM="CREATE_FIRST_ADMIN:$BOOTSTRAP_ADMIN_SUPABASE_SUBJECT"

npm run admin:bootstrap-first

unset BOOTSTRAP_ADMIN_SUPABASE_SUBJECT BOOTSTRAP_ADMIN_DISPLAY_NAME BOOTSTRAP_ADMIN_CONFIRM
unset DATABASE_URL
~~~

الأمر يرفض التنفيذ ما لم تتطابق عبارة التأكيد مع UUID، ويرفض إضافة مدير ثانٍ أو ربط هوية مرتبطة مسبقاً بحساب آخر. يسجل العملية في audit_logs. لا ينشئ الأمر هوية Supabase أو كلمة مرور أو رمز دخول.

## 2. مراجعة قائمة الحسابات المعلقة

بعد تسجيل دخول المدير بهوية Supabase المؤكدة، استخدم رمز الوصول الخاص بجلسة المدير مع:

~~~http
GET /api/v1/admin/account-reviews?limit=50
Authorization: Bearer <ADMIN_ACCESS_TOKEN>
~~~

يعرض المسار معرف الحساب والاسم الظاهر والحالة والفئة العمرية للطالب أو حالة التحقق للمعلم. لا يعرض البريد الإلكتروني أو رقم الهاتف أو وثائق الهوية.

## 3. توثيق موافقة ولي الأمر للطالب

يجب على المشغل التحقق من الموافقة عبر إجراء صالح للبلد المعني، ثم إنشاء/حفظ سجل الإثبات في نظام آمن منفصل. أرسل إلى API مرجعاً معتمداً غير كاشف للهوية، ولا ترسل الوثيقة أو اسم ولي الأمر أو بيانات الاتصال:

~~~http
POST /api/v1/admin/students/<STUDENT_ACCOUNT_UUID>/guardian-consent
Authorization: Bearer <ADMIN_ACCESS_TOKEN>
Content-Type: application/json
~~~

~~~json
{
  "policyVersion": "parent-consent-v1",
  "consentMethod": "manual_review",
  "evidenceReference": "consent-case-000123"
}
~~~

لا يفعّل المسار إلا حساباً ذا دور طالب وملف طالب مكتمل. يسجل مرجع الإثبات وإصدار السياسة وطريقة التحقق وهوية المدير وتاريخ التحقق. الطلب المكرر لا ينشئ موافقة مؤكدة ثانية.

## 4. اعتماد المعلم أو رفضه

يجب أن تتم مراجعة الهوية والمؤهلات والخبرة والالتزام بسياسة حماية الطفل خارج التطبيق، مع تسجيل مرجع ملف المراجعة:

~~~http
POST /api/v1/admin/teachers/<TEACHER_ACCOUNT_UUID>/review
Authorization: Bearer <ADMIN_ACCESS_TOKEN>
Content-Type: application/json
~~~

اعتماد المعلم:

~~~json
{
  "decision": "approved",
  "evidenceReference": "teacher-review-000045",
  "privateNotes": "تم التحقق من المستندات وفق الإجراء المعتمد."
}
~~~

رفض المعلم:

~~~json
{
  "decision": "rejected",
  "evidenceReference": "teacher-review-000046",
  "privateNotes": "لم تكتمل متطلبات التحقق."
}
~~~

الاعتماد يضبط verification_status=approved وverified_at ويحوّل حالة الحساب إلى active. الرفض يضبط الحالة إلى rejected ويوقف الحساب (suspended). يمكن للمدير إعادة مراجعة الحساب الموقوف لاحقاً عند توفر إثبات جديد؛ لا يسمح المسار بتحويل حساب مغلق إلى حساب نشط.

## 5. بوابة تفعيل التسجيل

يبقى ACCOUNT_ONBOARDING_ENABLED=false في الخادم افتراضياً. لا تغيّره إلى true إلا بعد:

- نشر API وقاعدة PostgreSQL في بيئة يمكن للجهاز الوصول إليها عبر HTTPS.
- إعداد SUPABASE_URL وSUPABASE_PUBLISHABLE_KEY وDATABASE_URL في الخادم.
- إعداد Android Redirect URL في Supabase Auth: hifzroom://auth/callback.
- إنشاء المدير الأول وتجربة مسارات المراجعة على بيئة اختبارية.
- اعتماد نص الموافقة والفئات العمرية والاحتفاظ بالأدلة حسب البلدان المستهدفة.
- إعداد متغيرات تطبيق Android العامة HIFZROOM_SUPABASE_URL وHIFZROOM_SUPABASE_PUBLISHABLE_KEY وHIFZROOM_API_URL، ثم ضبط HIFZROOM_ACCOUNT_ONBOARDING_ENABLED=true في بناء مرتبط بالخادم المفعّل.

مفتاح Supabase العام فقط مسموح داخل التطبيق. يُحظر وضع service_role أو DATABASE_URL أو مفاتيح التخزين أو مفاتيح توقيع Android في حزمة الهاتف أو ملفات Git.

## 6. حدود التنفيذ الحالي

- لا يوجد حساب ولي أمر مستقل؛ الموافقة تُوثّق مؤقتاً بواسطة مشغل مخوّل بعد تحقق خارجي، وفق القرار D-005.
- لا توجد واجهة إدارة رسومية بعد؛ مسارات API الإدارية قابلة للاستخدام من عميل إداري موثوق.
- مرجع الإثبات لا يخزن الوثيقة ذاتها. يجب أن يملك المشغل نظاماً منفصلاً آمناً لحفظ الأدلة وسياسة وصول واحتفاظ وحذف.
- لا توجد خدمة رفع ملفات هوية أو صوت مرتبطة بهذا المسار.
- تشغيل اختبارات التكامل على PostgreSQL لا يعني أن Supabase أو API تم نشرهما أو اختبار التسجيل على جهاز حقيقي.
