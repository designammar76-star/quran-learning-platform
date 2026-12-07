# تقييم مصادر النص القرآني — قبل تنفيذ المصحف

تاريخ التقييم: 2026-12-07  
الحالة: **RESEARCH COMPLETE — SOURCE NOT YET SELECTED OR INTEGRATED**

## القرار الحالي

لا نضيف نصاً قرآنياً إلى التطبيق ولا نضمّن نسخة بيانات قبل اختيار مصدر واحد، ومراجعة شروطه، واعتماد طريقة تحديثه وعرضه. شاشة المعاينة في `/preview/student` تعرض أسماء السور وأرقامها فقط، ولا تحتوي على آيات.

## المرشح الأول: Quran Foundation Content API

المصدر: [Quran Foundation Developer Docs](https://api-docs.quran.foundation/)  
العميل الرسمي: [quran/api-js — GitHub](https://github.com/quran/api-js)  
حزمة Node.js: [@quranjs/api](https://www.npmjs.com/package/@quranjs/api)

### الملاءمة التقنية

- يوفر Content APIs للنص القرآني والسور والآيات والترجمات والتفسير والتلاوات.
- لدى Quran Foundation عميل JavaScript/TypeScript رسمي؛ حزمة `@quranjs/api` بترخيص MIT.
- في بنية هذا المشروع، يستخدم API من الخادم عبر `@quranjs/api/server`، ولا يوضع `client_secret` في تطبيق Android.
- تحفظ بيانات الاعتماد في أسرار الخادم فقط، وتستخدم صلاحيات Content المطلوبة حصراً.

### القيود التي تؤثر في التصميم

- شروط المطورين المنشورة والمحدّثة في 2026-11-20 تمنع تعديل نص القرآن أو إعادة توزيع محتوى API كحزمة بيانات مستقلة.
- لا يجوز تخزين محتوى API الاعتيادي لأكثر من أسبوع.
- إذا كان المورد متاحاً عبر Content Sync، فإن Content Sync هو المسار المسموح لبناء نسخة offline؛ ويجب تنفيذ مزامنة جديدة كل سبعة أيام على الأقل عند توفر الاتصال، وتطبيق التصحيحات.
- يمكن عرض المحتوى داخل تجربة التطبيق، لكن لا يجوز كشفه كبيانات خام أو تقديمه كخدمة بيانات منفصلة.

**الأثر المعماري:** نحتاج وحدة خادم للمصحف، وتخزين أسرار Quran Foundation خارج الهاتف، وسياسة واضحة للتخزين المؤقت. وعند اعتماد القراءة دون اتصال، نحتاج تنفيذ Content Sync ومراقبة آخر مزامنة قبل تفعيلها.

## المرشح الثاني: Tanzil Quran Text

المصدر: [Tanzil — Text License](https://tanzil.ca/docs/text_license)  
موقع المشروع: [tanzil.net](https://tanzil.net/)

### الترخيص والقيود

- صفحة الترخيص تنص على Creative Commons Attribution 3.0.
- يسمح بنسخ النص وتوزيعه حرفياً، لكن لا يسمح بتغيير النص.
- يجب إظهار أن المصدر هو Tanzil Project، ووضع رابط إلى `tanzil.net`، والمحافظة على إشعار حقوق النشر والترخيص في النسخ والملفات التي تحتوي على جزء جوهري منه.

**الأثر المعماري:** يمكن تقييمه كمرشح لنسخة نصية محلية ثابتة، بشرط إبقاء النص كما ورد من المصدر دون تطبيع أو استبدال أو إعادة كتابة، مع إرفاق إشعار الترخيص والرابط وإدارة تحديثات المصدر.

## نقطة يجب تجنبها: API القديم

تحديثات Quran Foundation في 2026-12-01 أعلنت تقاعد واجهات القراءة العامة غير الموثقة التالية:

- `api.quran.com/api/v4`
- `api.qurancdn.com/api/v4`

لا نبدأ تطويراً جديداً عليها. يكون التكامل الجديد عبر `apis.quran.foundation` والوثائق وSDK الرسميين.

## التوصية المبدئية للمشروع

بما أن المنصة لديها API مبني بـNestJS، فالمرشح الأنسب لاختبار تكامل أولي هو Quran Foundation عبر `@quranjs/api/server`؛ لأنه يبقي بيانات الاعتماد في الخادم ويتيح لنا التعامل مع النص من خلال مصدر مُدار. لكن لا نعتمد هذا الخيار قبل:

1. التأكد من شروط Developer Console وصلاحيات Content التي سيحصل عليها التطبيق.
2. حسم هل نحتاج القراءة offline منذ الإصدار الأول أم يمكن أن تبدأ online.
3. تصميم مسار Content Sync ومراقبة التحديثات إذا تقرر دعم offline.
4. تحديد خط المصحف وطريقة الرسم والعرض، ثم فحص تطابق النص وعلامات الضبط مع المصدر.
5. إضافة اختبارات سلامة تمنع إسقاط أو تعديل المحارف والعلامات عند الاستيراد أو العرض.

Tanzil بديل محتمل إذا كانت أولوية المشروع هي تضمين نص حرفي محلي، مع الالتزام الصارم بمنع أي تغيير للنص وإظهار نسب المصدر.

## ما لم يتم تنفيذه

لم نثبت `@quranjs/api` في المشروع، ولم ننشئ حساب Developer Console أو مفاتيح API، ولم نجلب نصاً قرآنياً أو نضيفه إلى قاعدة البيانات أو التطبيق. هذا ملف تقييم قرار، وليس دليلاً على اكتمال وحدة المصحف.

## المراجع الرسمية

- Quran Foundation API updates: https://api-docs.quran.foundation/docs/updates/
- Quran Foundation JavaScript SDK: https://api-docs.quran.foundation/docs/sdk/javascript/
- Quran Foundation Content API quickstart: https://api-docs.quran.foundation/docs/quickstart/
- Quran Foundation Developer Terms: https://api-docs.quran.foundation/legal/developer-terms/
- Tanzil Text License: https://tanzil.ca/docs/text_license
