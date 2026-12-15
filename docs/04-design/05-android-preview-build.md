# بناء Android الأصلي ومعاينة APK

## التقنية
- React Native 0.88.2 وReact Native Community CLI 20.2.
- React Navigation 7 للتنقل الأصلي.
- مشروع Android أصلي محفوظ داخل التطبيق.
- Gradle لتجميع التطبيق، وMetro لتجميع JavaScript والأصول.
- Node.js 24.18.0 وفق `.nvmrc`، وJDK 17، وAndroid SDK 37، وBuild Tools 37.0.0، وNDK 28.2.13676358.

## الإعداد
يُنشأ مشروع Android مرة واحدة من قالب React Native الرسمي المثبت. يشغّل المطور `scripts/native/bootstrap-android-project.sh`، ثم تُحفظ ملفات Android الأصلية في Git بعد مراجعتها.
يضبط السكربت مسارات React Native وCodegen وCLI وHermes في monorepo ومعرف التطبيق `com.hifzroom.app`. تُثبّت npm workspaces اعتماديات الهاتف في `node_modules` بجذر المستودع؛ لذلك يوجّه `hermesCommand` صراحةً إلى `node_modules/hermes-compiler/hermesc/%OS-BIN%/hermesc` ويترك React Native Gradle Plugin يختار ملف النظام المضيف. يتحقق السكربت من تطابق إصدار `hermes-compiler` مع الإصدار الذي يطلبه React Native قبل تشغيل Gradle. تُنشأ مفاتيح Debug خارج المستودع ولا تُرفع أبدًا.

## مسارات حزمة JavaScript
في React Native 0.88.2، يكتب React Native Gradle Plugin حزمة نسخة debug في:

```text
apps/mobile/android/app/build/generated/assets/react/debug/index.android.bundle
```

اسم مهمة Gradle هو `createBundleDebugJsAndAssets`، لكنه ليس اسم مجلد الإخراج. لذلك لا يجوز اشتقاق مسار الملف من اسم المهمة. بعد بناء APK، يجب التحقق أيضاً من وجود الإدخال التالي داخل ملف APK نفسه:

```text
assets/index.android.bundle
```

يتحقق `scripts/mobile/build-android-apk.mjs` من الأمرين: ملف الإخراج الوسيط بعد Gradle، ووجود أصل JavaScript داخل أرشيف APK بواسطة `aapt list`. لا يكفي نجاح `assembleDebug` وحده لإثبات أن APK يحتوي الحزمة.

## بوابات البناء
1. تثبيت الاعتماديات من `package-lock.json`.
2. فحوص الأساس والأمان وTypeScript.
3. اختبارات الانحدار.
4. إنشاء حزمة JavaScript والأصول عبر Metro.
5. التحقق من وجود Hermes في مسار npm workspace ومطابقة إصداره مع React Native، ثم بناء Android عبر Gradle.
6. التحقق من ملف JavaScript الناتج ومن تضمينه كـ `assets/index.android.bundle` داخل APK.
7. فحص `applicationId` وتوقيع Debug.
8. حساب SHA-256 وتسجيل commit المصدر وبيئة البناء، ثم رفع APK داخلي قصير الاحتفاظ.

## التحذيرات
تحذيرات `Deprecated Gradle features` أو تحذيرات `javac` الخاصة بتبعيات مثل `react-native-keychain` لا تعني وحدها فشل بناء APK. يجب اعتبار البناء ناجحاً عندما ينتهي Gradle برمز خروج صفر، ثم تنجح فحوص وجود ملف الحزمة الوسيط ووجوده داخل APK وفحص `applicationId` والتوقيع. تُعالج تحذيرات التبعيات ضمن تحديثات توافق مستقلة، ولا تُخلط مع سبب فشل تحقق المسار.

## حدود نسخة المعاينة
APK الداخلي يستخدم Debug signing ولا يُستخدم للنشر أو المتجر. إعداد Release لا يعود إلى مفتاح Debug؛ يتطلب مفاتيح الإنتاج الأربعة عبر بيئة البناء الآمنة، ويقرأ رقم الإصدار واسمه من HIFZROOM_VERSION_CODE وHIFZROOM_VERSION_NAME. نجاح Gradle والتحقق البنيوي منفصلان عن تثبيت التطبيق واختباره على جهاز فعلي. يجب تسجيل حالة التثبيت واختبار التشغيل بوضوح وعدم افتراضهما.

## معايير اعتماد إصدار
قبل إصدار إنتاج يجب اختبار التنقل وRTL ولوحة المفاتيح ومناطق الأمان وأحجام الشاشات، والتحقق من المصادقة والصلاحيات والخدمات الخلفية، وإجراء اختبارات التكامل والأداء، ثم توقيع الإنتاج بمفتاح مستقل محفوظ خارج Git.
