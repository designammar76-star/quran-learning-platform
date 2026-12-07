# خارطة التنفيذ المرحلية

## المرحلة 0 — تثبيت الأساس
- مراجعة القرارات المفتوحة والبلدان المستهدفة.
- تثبيت نموذج الموافقة وحماية الطفل وسياسة المعلمين.
- اعتماد مصدر النص القرآني والترخيص والخط.
- تشغيل حزمة الأساس على الهاتف وتوثيق بيئة Termux.

## المرحلة 1 — الهوية والصلاحيات
- Supabase Auth للهوية والجلسات، مع إبقاء أدوار المنصة في PostgreSQL الخاص بها.
- عميل الهاتف والجلسات المشفرة واستعادة كلمة المرور عبر PKCE — IMPLEMENTED؛ CI VERIFIED؛ اختبار الجهاز ومزود Auth الحقيقي قيد الانتظار.
- اتصال PostgreSQL عبر node-postgres وواجهة GET /api/v1/me — IMPLEMENTED؛ CI VERIFIED؛ ربط حساب حقيقي وقاعدة تشغيلية ما زالا قيد الاختبار.
- آلية migrations بإصدارات وبصمات ثابتة وقفل PostgreSQL — IMPLEMENTED؛ CI VERIFIED على PostgreSQL 17 مؤقتة.
- POST /api/v1/onboarding لإنشاء سجل داخلي pending مرتبط بالهوية الموثقة — IMPLEMENTED خلف مفتاح تعطيل افتراضي؛ CI VERIFIED على PR #6.
- حارس Platform Access مركزي يرفض المسارات الوظيفية بلا سياسة صريحة — IMPLEMENTED؛ CI VERIFIED على PR #7.
- التحقق من تفعيل الحساب والملف والموافقة الموثقة أو اعتماد المعلم عند كل طلب وظيفي — IMPLEMENTED في الحارس المركزي؛ CI VERIFIED.
- موافقة ولي الأمر والتحقق منها — PLANNED؛ لم تُحسم الآلية القانونية/البلدان.
- تقديم واعتماد المعلم ومراجعة المستندات — PLANNED؛ الحارس يفرض حالة approved فقط ولا ينفذ المراجعة.
- تفويض الغرف على مستوى الملكية والعضوية وعلاقة المعلم بالطالب — IMPLEMENTED؛ CI VERIFIED على commit 85f0537؛ 65 اختباراً ناجحاً.
- تفويض المحادثات والرسائل النصية على مستوى العضوية والعلاقة التعليمية — IMPLEMENTED؛ CI VERIFIED على commit 73feb487؛ 66 اختباراً ناجحاً.
- مهام القراءة والمراجعة وإسنادها وتسليماتها النصية ومراجعة المعلم — IMPLEMENTED؛ CI VERIFIED على PR #10؛ 67 اختباراً ناجحاً.
- عميل API موحد للهاتف مربوط بجلسة Supabase، وتجربة الغرف والمهام للطالب والمعلم — IMPLEMENTED؛ CI VERIFIED على PR #11؛ 69 اختباراً ناجحاً. لا يمثل ذلك اختبار Supabase حي أو جهاز Android فعلي.
- توحيد نظام التصميم في شاشات الطالب والمعلم للغرف والمهام، مع تحميل IBM Plex Sans Arabic وتوحيد مساحات اللمس — IMPLEMENTED + CI VERIFIED (73/73 tests) في PR #12؛ اختبار Android البصري وربط نمط العمر بملف الطالب الموثق ما زالا مطلوبين.
- قراءة محاولات الحفظ ضمن علاقة الطالب/المعلم — IMPLEMENTED؛ CI VERIFIED على PR #10؛ القراءة فقط.
- رفع الصوت والوصول إلى الوسائط والاحتفاظ بها — PLANNED؛ لا تُفتح قبل حسم سياسة التسجيل والتخزين والفحص والتنزيل والاحتفاظ.
- إنشاء ومراجعة محاولات التلاوة، rubric التقييم، اعتماد المرحلة وفتح التالية — PLANNED؛ تتطلب سياسة التسجيل ومعيار تقييم تربوي واعتماد انتقالات الرحلة.
- إدارة الحسابات وحالات الإيقاف والبلاغات.

## المرحلة 2 — التعليم الأساسي
- ملفات الطالب والمعلم.
- إنشاء الغرف والعضويات والجدولة.
- المصحف الموثوق والتنقل بين السور والآيات.

## المرحلة 3 — التواصل
- رسائل جماعية وخاصة وفق العلاقة التعليمية.
- WebSocket مع إعادة الاتصال ومنع التكرار.
- رفع الصوت إلى تخزين خاص وروابط مؤقتة.
- حدود معدل الإرسال ومكافحة الإساءة.

## المرحلة 4 — الحفظ والتقييم
- مراحل الحفظ القابلة للتهيئة.
- المهام ومحاولات الاختبار وسجل المراجعة.
- اعتماد المعلم وفتح المرحلة التالية.
- تقارير تقدم قابلة للتفسير.

## المرحلة 5 — الإطلاق التجريبي
- اختبارات أمن وخصوصية وحماية أطفال.
- اختبارات ضغط واستعادة نسخ احتياطية.
- مراقبة الأخطاء والقياس دون جمع زائد.
- إطلاق محدود بعد اجتياز بوابات السلامة والقانون.

## Android preview
- GitHub-hosted internal APK — IMPLEMENTED؛ CI VERIFICATION PENDING عبر PR #13. Expo Prebuild + Gradle release variant + debug signing; no Expo token required. قبول الجهاز والرحلات الحقيقية مفصولان في قائمة قبول Android.
- EAS cloud build — BLOCKED: no apps/mobile/eas.json, no expo.extra.eas.projectId in app.json, and repository secret EXPO_TOKEN has not been configured/verified. A workflow file alone is not an EAS project link.
- Current application ID org.example.quranlearning is temporary and internal-only.
- A built and signature-checked APK is not equivalent to an installed or runtime-tested app. Live Supabase/API testing requires Staging configuration.

لا تنتقل مرحلة لمجرد اكتمال الواجهات؛ يلزم اجتياز معايير القبول والاختبارات ذات الصلة.
