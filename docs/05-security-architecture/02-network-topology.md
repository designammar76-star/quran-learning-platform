# 2. طوبولوجيا الشبكة والاتصالات

## التصميم المنطقي

```mermaid
flowchart TB
  subgraph Clients["الإنترنت / أجهزة المستخدم"]
    App["تطبيق Hifzroom"]
    Browser["واجهة إدارة عند توفرها"]
  end
  subgraph Edge["حافة API — عند اعتمادها"]
    DNS["DNS + TLS"]
    WAF["WAF / DDoS / Rate Limits"]
  end
  subgraph Services["بيئة استضافة التطبيق"]
    API["NestJS API"]
    Worker["عامل خلفي مستقل"]
  end
  subgraph Supabase["Supabase Project"]
    Auth["Auth HTTPS"]
    Pooler["Postgres Pooler / Direct"]
    DB[("PostgreSQL")]
  end
  subgraph Storage["مخزن كائنات خارجي"]
    R2["Private S3-compatible bucket"]
  end
  App --> Auth
  App --> DNS
  Browser --> DNS
  DNS --> WAF
  WAF --> API
  API --> Auth
  API --> Pooler
  Pooler --> DB
  API --> R2
  Worker --> Pooler
  Worker --> R2
  App -. "رفع/تنزيل مباشر فقط برابط موقّع قصير" .-> R2
```

## تدفقات الاتصال المسموحة

| المصدر | الوجهة | البروتوكول | القاعدة |
|---|---|---|---|
| تطبيق الهاتف | Supabase Auth | HTTPS 443 | endpoints اللازمة فقط |
| تطبيق الهاتف | API | HTTPS 443 | عبر النطاق العام المعتمد |
| تطبيق الهاتف | Object Storage | HTTPS 443 | فقط عبر رابط موقّع صادر بعد التفويض |
| API | Supabase Auth | HTTPS 443 | تحقق من JWT/إدارة جلسة وفق SDK أو JWKS |
| API | PostgreSQL | TLS | Pooler أو اتصال مباشر وفق بيئة النشر |
| API | Object Storage | HTTPS 443 | مفاتيح خدمة على الخادم فقط |
| Worker | PostgreSQL | TLS | دور منفصل محدود |
| Worker | Object Storage | HTTPS 443 | أقل صلاحية لازمة للحذف/التحقق |
| GitHub Actions | PostgreSQL الاختباري | شبكة runner والخدمة | بيانات اصطناعية فقط |
| GitHub Actions | الإنتاج | ممنوع افتراضيًا | لا اتصال ضمن CI/PR |

## ضوابط الشبكة

1. لا يُعرض منفذ PostgreSQL لتطبيق الهاتف أو الإنترنت العام.
2. تُفعّل Database Network Restrictions على Supabase إذا كانت خطة المشروع تدعمها، وتُضاف عناوين الخروج الثابتة الفعلية لخدمات API وعمليات الإدارة فقط.
3. لا تُضاف عناوين GitHub-hosted runners إلى allowlist الإنتاج؛ فهي متغيرة وCI لا يحتاج اتصالًا بالإنتاج.
4. يُستخدم TLS للتحقق من شهادة الخادم في اتصالات PostgreSQL، ولا يُعطّل التحقق في الإنتاج.
5. تُغلق المنافذ غير المطلوبة، ولا تُنشر لوحة إدارة قاعدة البيانات للعامة.
6. تُطبق WAF وDDoS على نطاق API فقط إذا كان DNS/Proxy ومسار الاستضافة يسمحان بذلك. لا تفترض أن ذلك يحمي نطاق `*.supabase.co`.
7. تُحدد حدود الطلبات عند الحافة وفي API؛ حماية الحافة لا تغني عن حدود داخلية حسب الحساب والعملية.
8. تُفصل بيئات development وtest وstaging وproduction في المشاريع والأسرار وقواعد البيانات.
9. تُقيد لوحة الإدارة بالمصادقة القوية والتفويض وسجلات التدقيق؛ لا تعتمد على إخفاء عنوانها.

## اختيار نمط PostgreSQL

- **Direct connection:** عند توفر توافق الشبكة وIPv6 أو خيار IPv4 مناسب في بيئة الاستضافة.
- **Session Pooler:** خيار مرشح عندما تحتاج بيئة API اتصال IPv4 أو سلوك جلسة محددًا.
- **Transaction Pooler:** لا يعتمد قبل فحص prepared statements وأي اعتماد على حالة الجلسة أو إعدادات session-level.

يجب تنفيذ اختبار تكامل على نمط الاتصال المختار مع مكتبة `pg` وإعدادات Pool الفعلية. لا تُخزن هوية الطلب في إعداد جلسة عامة قد تبقى على اتصال معاد استخدامه؛ استخدم معاملات وحدودًا محلية واختبارات منع تسرب السياق.

## ما لم يُحسم

- موفر استضافة API وموقعه وعناوين خروجه.
- هل الخطة الحالية تدعم قيود الشبكة المطلوبة.
- مزود WAF/DNS ونمط proxy.
- مزود التخزين النهائي وموقع البيانات.
- نمط PostgreSQL النهائي بعد اختبار الاتصال.

لا تُنشأ قواعد جدار ناري أو تغييرات DNS أو قيود IP اعتمادًا على هذا الرسم وحده؛ يجب توثيق عناوين ومنافذ الإنتاج الفعلية أولًا.
