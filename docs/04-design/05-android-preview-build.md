# بناء Android الأصلي ومعاينة APK

## التقنية
- React Native 0.88.2 وReact Native Community CLI 20.2.
- React Navigation 7 للتنقل الأصلي.
- مشروع Android أصلي محفوظ داخل التطبيق.
- Gradle لتجميع التطبيق، وMetro لتجميع JavaScript والأصول.
- Node.js 24.18.0 وفق `.nvmrc`، وJDK 17، وAndroid SDK 37، وBuild Tools 37.0.0، وNDK 27.1.12297006.

## الإعداد
يُنشأ مشروع Android مرة واحدة من قالب React Native الرسمي المثبت. يشغّل المطور `scripts/native/bootstrap-android-project.sh`، ثم تُحفظ ملفات Android الأصلية في Git بعد مراجعتها.
يضبط السكربت مسارات React Native وCodegen وCLI وHermes في monorepo ومعرف التطبيق `com.hifzroom.app`. تُثبّت npm workspaces اعتماديات الهاتف في `node_modules` بجذر المستودع؛ لذلك يوجّه `hermesCommand` صراحةً إلى `node_modules/hermes-compiler/hermesc/%OS-BIN%/hermesc` ويترك React Native Gradle Plugin يختار ملف النظام المضيف. يتحقق السكربت من تطابق إصدار `hermes-compiler` مع الإصدار الذي يطلبه React Native قبل تشغيل Gradle. تُنشأ مفاتيح Debug خارج المستودع ولا تُرفع أبدًا.

## بوابات البناء
1. تثبيت الاعتماديات من `package-lock.json`.
2. فحوص الأساس والأمان وTypeScript.
3. اختبارات الانحدار.
4. إنشاء حزمة JavaScript والأصول عبر Metro.
5. التحقق من وجود Hermes في مسار npm workspace ومطابقة إصداره مع React Native، ثم بناء Android عبر Gradle.
6. فحص applicationId والأرشيف والتوقيع.
7. حساب SHA-256 وتسجيل commit المصدر وبيئة البناء.
8. رفع APK داخلي قصير الاحتفاظ.

## حدود نسخة المعاينة
APK الداخلي يستخدم Debug signing ولا يُستخدم للنشر أو المتجر. نجاح Gradle والتحقق البنيوي منفصلان عن تثبيت التطبيق واختباره على جهاز فعلي. يجب تسجيل حالة التثبيت واختبار التشغيل بوضوح وعدم افتراضهما.

## معايير اعتماد إصدار
قبل إصدار إنتاج يجب اختبار التنقل وRTL ولوحة المفاتيح ومناطق الأمان وأحجام الشاشات، والتحقق من المصادقة والصلاحيات والخدمات الخلفية، وإجراء اختبارات التكامل والأداء، ثم توقيع الإنتاج بمفتاح مستقل محفوظ خارج Git.
