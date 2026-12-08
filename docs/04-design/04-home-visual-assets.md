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
الرسوم الكبيرة تحفظ تحت `apps/mobile/assets/illustrations/` مع ملف manifest يوضح الأبعاد والحجم والبصمة الرقمية.

### رحلة الحفظ للطالب
<badge>مستورد إلى فرع التكامل</badge>

المسار التنفيذي:
`apps/mobile/assets/illustrations/student/home/student-journey-landscape.jpg`

المصدر الأصلي المحفوظ:
`apps/mobile/assets/illustrations/source-originals/student-journey-landscape.png`

- نسخة التطبيق: JPEG، ‏1440×810، ‏399,888 bytes.
- المصدر الأصلي: PNG، ‏1672×941، ‏2,224,825 bytes.
- SHA-256 لنسخة التطبيق: `4d9acbf0e26ff5373468ea1c4a21a14e128e1fa7c98600d1d1ae520f31289a74`.
- SHA-256 للمصدر: `95cf91454b7546bb84d26c1e0e8a338689f1c9d6ca9040a7487968a5eee7dd20`.

الصورة خلفية بصرية لبطاقة رحلة الحفظ. تُرسم نقاط المراحل والحالة الحالية والنصوص والأزرار فوقها بعناصر واجهة مستقلة حتى تبقى تفاعلية وقابلة للتحديث. لا تحتوي الصورة على نصوص قرآنية أو عبارات واجهة مدمجة.

### سجل الاستيراد
- GitHub Actions workflow: `Import Hifzroom student illustration assets`.
- Run ID الناجح: `48163344330`.
- تحقق الأرشيف من المسارات المطلوبة والملفات الإلزامية وبصمات SHA-256.
- حفظ الأصول في الفرع `feature/hifzroom-home-screens-integration` وحذف ZIP المؤقت من `incoming/`.

## الأيقونات
تستخدم أيقونات Lucide عبر `AppIcon`، ولا ترفع PNG لكل أيقونة منفردة إلا عند الحاجة إلى رسم مخصص أو هوية تصويرية لا توفرها مكتبة الأيقونات.

## قواعد جودة الأصول
- احتفظ بالنسخة المصدرية الأصلية داخل `source-originals/`.
- استخدم نسخة تطبيق مضغوطة بالأبعاد المناسبة.
- لا تقص الشعار ولا تضغطه إلى نسبة مختلفة.
- لا تضع نصوص الواجهة داخل ملفات الرسوم.
- لا تستخدم صورًا زخرفية بدلاً من بيانات فعلية أو حالات تفاعلية.
