# دليل Termux لتطوير Hifzroom

## المتطلبات
- Node.js وفق ملف `.nvmrc` وnpm وGit.
- اتصال شبكة لتنزيل الاعتماديات.
- لا يلزم Android SDK أو Gradle على الهاتف للتطوير اليومي وتشغيل Metro والاختبارات.
- بناء APK يتم على GitHub Actions.

## تثبيت الاعتماديات
من جذر المستودع افحص إصدارات Node وnpm وحالة Git، ثم نفّذ:
```bash
npm ci --no-audit --no-fund
```

## تشغيل واجهات React Native
```bash
npm run dev:mobile
```
يبدأ Metro على المنفذ `8082`. عند اختبار تطبيق Debug موصول عبر USB استخدم:
```bash
adb reverse tcp:8082 tcp:8082
```
أما APK المستقل فيضم JavaScript داخله ولا يحتاج Metro.

## تشغيل الخادم
في نافذة Termux ثانية شغّل:
```bash
npm run dev:api
curl http://127.0.0.1:4000/api/v1/health
```

## الفحوص
```bash
npm run check
npm test
npm run build
```
تُستخدم هذه البوابات قبل اعتماد تغييرات الهاتف أو الخادم.

## بناء APK
لا تثبّت Android SDK وNDK وGradle على الهاتف لمجرد بناء المعاينة. ادفع الفرع إلى GitHub، وانتظر نجاح بناء Android الأصلي وفحوص الحزمة والتوقيع والبصمة، ثم نزّل Artifact.

## حماية العمل المحلي
قبل تبديل أي فرع أو سحب تحديثات نفّذ `git status --short`. إذا ظهرت تعديلات، راجعها واحفظها أو انقلها يدويًا إلى stash. لا تنفذ حذفًا أو reset قسريًا.
