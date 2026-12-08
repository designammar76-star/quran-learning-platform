# مصدر الحقيقة لمعاينة Hifzroom عبر Expo

## المشكلة التي عالجتها هذه الوثيقة
ظهرت للمستخدم شاشة الطالب القديمة الموجودة على `main` بدل تصميم Hifzroom المعتمد. محتوى لقطة الشاشة القديمة موجود حرفيًا في `apps/mobile/app/(student)/index.tsx` على `main` (التحية القديمة، عبارة «خطوة صغيرة كل يوم»، وبطاقتا «حلقتي» و«مهامي القادمة»). لذلك كان سبب المشكلة تشغيل مصدر قديم، لا فشل رسم الواجهة الجديدة.

## قاعدة مصدر الحقيقة
خلال مرحلة المعاينة، مصدر الواجهات المعتمد هو الفرع:
`feature/hifzroom-home-screens-integration`

ولا يُعتمد على أي Expo Metro server قديم أو تشغيل مباشر من مجلد آخر.

## أول انتقال من main إلى فرع المعاينة
إذا كانت نسخة Termux الحالية على `main`، نفّذ من جذر المستودع بعد التأكد أن `git status --short` لا يعرض تعديلات محلية:

```bash
git fetch --prune origin "+refs/heads/feature/hifzroom-home-screens-integration:refs/remotes/origin/feature/hifzroom-home-screens-integration"

if git show-ref --verify --quiet refs/heads/feature/hifzroom-home-screens-integration; then
  git switch feature/hifzroom-home-screens-integration
else
  git switch --track -c feature/hifzroom-home-screens-integration origin/feature/hifzroom-home-screens-integration
fi

git pull --ff-only origin feature/hifzroom-home-screens-integration
```

إذا كان `git status --short` يعرض ملفات، لا تبدّل الفرع ولا تحذفها؛ افحصها واحفظها أو انقلها إلى stash بعد مراجعتها.

## طريقة التشغيل الوحيدة المدعومة
بعد الانتقال إلى فرع المعاينة، ومن جذر مستودع `Quran-Learning-Platform`:

```bash
npm run dev:mobile
```

هذا الأمر يشغّل `scripts/dev/preview-hifzroom.sh`، ويتحقق قبل تشغيل Metro من:
1. وجود Node وnpm وGit.
2. أن `origin` يشير إلى المستودع الصحيح.
3. عدم وجود تعديلات محلية غير محفوظة.
4. جلب الفرع المعتمد والتبديل إليه دون فقد تعديلات.
5. تطابق HEAD المحلي تمامًا مع `origin/feature/hifzroom-home-screens-integration`.
6. أن نقطة دخول Expo هي `expo-router/entry`.
7. وجود شاشة البداية والطالب والمعلم ورسم رحلة الحفظ.
8. وجود علامات معاينة المصدر وإعدادات إخفاء رؤوس Tabs القديمة.
9. عدم وجود نصوص شاشة الطالب القديمة.

إذا لم تتحقق أي نقطة، يتوقف البرنامج برسالة محددة ولا يبدأ Metro بمصدر غير موثوق.

## إثبات النسخة على الهاتف
- يشغّل Metro على المنفذ `8082` مع تنظيف كاشه.
- يحقن معرف Commit الحالي في `EXPO_PUBLIC_HIFZROOM_PREVIEW_ID`.
- تظهر علامة `UI PREVIEW · <commit>` على بوابة البداية وواجهتي الطالب والمعلم.
- يجب إغلاق المشروع السابق في Expo Go ومسح رمز QR الجديد الصادر من جلسة Metro هذه.
- إذا كانت العلامة مفقودة أو لا تطابق Commit الذي طبعه Termux، فالمعاينة ليست من المصدر المعتمد.

## ما لا يجب فعله
- لا تشغّل `npx expo start` من جذر المستودع.
- لا تشغّل Expo مباشرة من `apps/mobile` لتجربة Hifzroom المعتمدة؛ استخدم الأمر الجذري أعلاه.
- لا تعاود استخدام جلسة Metro قديمة أو QR محفوظ.
- لا تحذف ملفات محلية أو تستخدم `git reset --hard` كحل تلقائي.
- لا تُنشئ APK/AAB في هذه المرحلة؛ بناء APK مؤجل حتى اكتمال الواجهات والوظائف الخلفية.

## ضوابط منع التكرار
- اختبار Regression يتحقق من نقطة الدخول والبوابة والفرعين والشعار والرسمة ورؤوس Tabs.
- اختبار Regression يتحقق من وجود Launcher موحد ورفض المصدر القديم.
- GitHub Actions ينفذ فحص shell syntax، وفحوص الأساس والأمان وTypeScript والاختبارات وبناء API والعقود وتجميع Expo JS.
- طلب PR #17 يبقى Draft حتى يؤكد المستخدم أن شاشة الهاتف تطابق النماذج المرجعية.
