# Hifzroom — مرجع معمارية الأمن والشبكة والبيانات

**الإصدار:** 1.0  
**الحالة:** تصميم موثق وتنفيذ RLS أولي في فرع مستقل؛ لم يُطبق على Supabase الإنتاجي، ولا يُعد جاهزًا للإطلاق قبل اجتياز بوابات الهوية والاختبار.  
**النطاق:** تطبيق الطالب والمعلم، NestJS API، Supabase Auth، PostgreSQL، تخزين الوسائط، CI/CD والتشغيل.

## الغرض

هذه الحزمة تكمل وثائق المنتج والمعمارية الحالية، وتحدد حدود الثقة، ومسارات الاتصال، وتدفقات البيانات، وتصنيفها، ونموذج التفويض، ومتطلبات التشغيل والتعافي. لا تستبدل:
- `docs/01-architecture/01-system-overview.md`
- `docs/01-architecture/02-domain-model.md`
- `docs/01-architecture/03-permission-matrix.md`
- `docs/01-architecture/06-security-baseline.md`
- `docs/01-architecture/07-data-lifecycle.md`
- سياسات القاصرين والتسجيلات في `docs/02-policies/`

## فهرس الوثائق

1. [نظرة النظام وحدود الثقة](./01-system-and-trust-boundaries.md)
2. [طوبولوجيا الشبكة والاتصالات](./02-network-topology.md)
3. [تدفقات البيانات](./03-data-flow.md)
4. [تصنيف البيانات وجرد المجالات](./04-data-classification-and-inventory.md)
5. [الهوية والتفويض وأمن PostgreSQL](./05-identity-authorization-and-rls.md)
6. [تخزين الوسائط والصوت](./06-object-storage-security.md)
7. [التشغيل والمراقبة والنسخ الاحتياطي](./07-operations-observability-and-recovery.md)
8. [نموذج التهديدات والاختبارات الأمنية](./08-threat-model-and-security-tests.md)
9. [خطة التنفيذ وبوابات القبول](./09-implementation-roadmap.md)
10. [قرارات المعمارية والقرارات المفتوحة](./10-architecture-decisions.md)
11. [مخطط أمن قاعدة البيانات ومصفوفة الصلاحيات](./11-database-security-blueprint.md)
12. [تنفيذ RLS ودليل التشغيل الآمن](./12-rls-implementation-and-runbook.md)

## حقائق حالية وحدود الادعاء

ما ثبت من مراجعة فرع الأساس `feat/memorization-messaging-quran-hardening` عند الالتزام `9dffaf806de27a3e40e17fcc9774ac1f2597e42b`، ومراجعة فرع التنفيذ المستقل `feat/postgres-rls-foundation`:
- المشروع يستخدم Supabase Auth وPostgreSQL، وتصل خدمات API إلى PostgreSQL عبر طبقة Node/pg.
- الفرع الأصلي يحتوي ترحيلات حتى `011`؛ أضيف ترحيل `012_row_level_security_foundation.sql` في فرع التنفيذ فقط.
- الترحيل 012 يعرّف RLS وFORCE RLS على 24 جدولًا، مع دور runtime ودور worker ومنح أعمدة محددة لجدول users.
- أضيف اختبار `tests/postgres-rls.integration.test.mjs` لعزل الصفوف ومنع قراءة أعمدة الهوية والوصول غير المصرح.
- نجح GitHub Actions run 356 على SHA `41923a50135f1dd69ed43edf568d23531bd61481` بنتيجة 227/227 اختبارًا، ثم نجح run 364 على SHA `7e727d0668104c5f4929b660084c10f117535072` بعد توسيع تحقق النسخ والاستعادة. شمل run 364 اختبار PostgreSQL backup/restore مع الاحتفاظ بملكية الكائنات وACLs، وفحوص RLS والصلاحيات، واختبار API production smoke بحسابات مقيدة وتجميع JavaScript الأصلي. تم تجاوز خطوات APK صراحةً؛ ولا تثبت هذه النتائج نشرًا أو تطبيقًا على Supabase الإنتاجي.
- إعدادات الصوت في CI إعدادات اختبار، ولا تثبت تهيئة مزود تخزين إنتاجي.
- لم يُطبق الترحيل 012 على Supabase الإنتاجي، ولم تُهيأ كلمات مرور أدوار الإنتاج.
- لم يُثبت في هذه المراجعة وجود نشر إنتاجي لـ API أو شبكة خاصة أو WAF فعّال أو نسخ احتياطية قابلة للاستعادة.

أي بند بصيغة "يجب" أو "مطلوب" في هذه الحزمة هو متطلب تصميمي إلى أن يثبت التنفيذ باختبار أو إعداد موثق.

## مبادئ غير قابلة للتفاوض

- Zero Trust ورفض الوصول افتراضيًا.
- أقل صلاحية ممكنة وفصل الواجبات.
- لا أسرار في تطبيق الهاتف أو Git.
- API هو نقطة التفويض المركزية لتدفقات التطبيق الحالية.
- لا اتصال عام مباشر من تطبيق الهاتف إلى PostgreSQL.
- RLS دفاع إضافي يجب اختباره بدور غير مميز، ولا تعوّض التحقق من التفويض في API.
- ملفات الأطفال الصوتية خاصة، ولا تُتاح إلا بعد تفويض لكل طلب.
- لا تفعيل لميزة صوت إنتاجية قبل اكتمال التخزين والفحص والاحتفاظ والحذف.
- لا تُعد الوثائق أو نجاح CI دليلًا على أن البنية الإنتاجية قد أُنشئت.

## المراجع المعيارية

- [NIST SP 800-207 — Zero Trust Architecture](https://csrc.nist.gov/pubs/sp/800/207/final)
- [NIST Cybersecurity Framework 2.0](https://www.nist.gov/cyberframework)
- [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/)
- [OWASP API Security Top 10](https://owasp.org/API-Security/)
- [PostgreSQL Row Security Policies](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)
- [Supabase Database Security](https://supabase.com/docs/guides/database/secure-data)
- [Supabase Database Network Restrictions](https://supabase.com/docs/guides/platform/network-restrictions)
- [Supabase Connection Pooler](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [Cloudflare R2 Presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

تُراجع الروابط والإصدارات عند بدء التنفيذ؛ لا تعني الإشارة إلى معيار أن Hifzroom حاصل على شهادة امتثال له.
