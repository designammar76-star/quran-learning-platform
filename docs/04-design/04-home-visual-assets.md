# أصول Hifzroom البصرية — مسارات الاستخدام والاستيراد

## الشعارات
| السطح | التكوين | ملف التطبيق |
|---|---|---|
| فاتح | أفقي | `apps/mobile/assets/brand/light/hifzroom-logo-horizontal.png` |
| فاتح | شاقولي | `apps/mobile/assets/brand/light/hifzroom-logo-vertical.png` |
| داكن | أفقي | `apps/mobile/assets/brand/dark/hifzroom-logo-horizontal.png` |
| داكن | شاقولي | `apps/mobile/assets/brand/dark/hifzroom-logo-vertical.png` |

يستخدم `BrandLogo` في الشاشات. استخدم `surface="dark"` فوق الرأس الأخضر، و`surface="light"` فوق الخلفيات البيضاء. لا تختَر النسخة وفق إعداد النظام وحده؛ اخترها وفق لون السطح خلف الشعار.

## الرسوم التوضيحية
الرسوم الكبيرة لا توضع داخل JSX كأشكال هندسية بديلة. تحفظ تحت `apps/mobile/assets/illustrations/` مع ملف manifest يوضح الأبعاد والحجم والبصمة الرقمية.

### رحلة الحفظ للطالب
المسار المعتمد:
`apps/mobile/assets/illustrations/student/home/student-journey-landscape.jpg`

الصورة مخصصة كخلفية بصرية لبطاقة رحلة الحفظ. تُرسم نقاط المراحل والحالة الحالية والنصوص والأزرار فوقها بعناصر واجهة مستقلة حتى تبقى تفاعلية وقابلة للتحديث.

## الأيقونات
تستخدم أيقونات Lucide عبر `AppIcon`، ولا ترفع PNG لكل أيقونة منفردة إلا عند الحاجة إلى رسم مخصص أو هوية تصويرية لا توفرها مكتبة الأيقونات.

## استيراد ملف الرسوم
1. ارفع `hifzroom-student-illustrations-import.zip` إلى `incoming/` في فرع `feature/hifzroom-home-screens-integration`.
2. يجب أن تبدأ كل المسارات داخل ZIP بـ `apps/mobile/assets/illustrations/`.
3. يقوم GitHub Actions بفحص المسارات والملفات المطلوبة، ثم يستخرجها إلى `apps/mobile/assets/illustrations/` ويحذف ZIP المؤقت.
4. لا تدمج الطلب قبل نجاح الاستيراد ونجاح typecheck، ثم افحص معاينة Android.

## قواعد جودة الأصول
- احتفظ بالنسخة المصدرية الأصلية داخل `source-originals/`.
- استخدم نسخة تطبيق مضغوطة بالأبعاد المناسبة.
- لا تقص الشعار ولا تضغطه إلى نسبة مختلفة.
- لا تضع نصوص الواجهة داخل ملفات الرسوم.
- لا تستخدم صورًا زخرفية بدلاً من بيانات فعلية أو حالات تفاعلية.
