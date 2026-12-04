# دليل Termux

## فحص البيئة

```bash
node -v
npm -v
uname -m
```

الإصدار المرجعي هو Node.js 24.18.0 كما يحدده `.nvmrc`. الحد الأدنى الذي تفرضه الاعتماديات المقفلة حالياً هو Node 22.22.3 أو Node 24.15.0 أو Node 26+. تجنب Node 23 وNode 25. يجب أن تستخدم بيئة CI الإصدار المرجعي نفسه، بينما يُقبل أي إصدار يحقق شرط `engines` المحدد في `package.json`.

## فك الحزمة

```bash
termux-setup-storage
mkdir -p ~/projects
cd ~/projects
unzip /storage/emulated/0/Download/Quran-Learning-Platform-v0.1.2-engineering-baseline.zip
cd Quran-Learning-Platform
```

## التثبيت

```bash
npm ci --no-audit --no-fund
npm run check
npm test
cp apps/api/.env.example apps/api/.env
```

راجع `apps/api/.env` قبل التشغيل. لا تضع أسراراً حقيقية في ملف ZIP أو المستودع.

## تشغيل التطبيق على الهاتف نفسه

بما أن Termux وExpo Go يعملان على الهاتف نفسه، لا تعتمد على مسح QR المعروض على الشاشة ذاتها. نفّذ:

```bash
npm --workspace apps/mobile run start -- --localhost
```

ثم افتح Expo Go واختر إدخال الرابط يدوياً واكتب:

```text
exp://127.0.0.1:8081
```

إذا لم يظهر هذا الخيار أو لم يتصل Expo Go، أرسل لي ناتج Termux ورسالة Expo Go قبل تغيير إعدادات الشبكة.

## المعاينة على جهاز آخر

إذا كنت ستفتح التطبيق على هاتف/حاسوب آخر، استخدم وضع LAN واجعل الجهازين على الشبكة نفسها. عند تعذر الاتصال جرّب Tunnel، مع العلم أنه يحتاج اتصال إنترنت وقد يكون أبطأ. لا تعرض خادم التطوير على شبكة عامة.

## تشغيل API

افتح جلسة Termux ثانية:

```bash
cd ~/projects/Quran-Learning-Platform
npm run dev:api
```

اختبر نقطة الصحة:

```bash
curl http://127.0.0.1:4000/api/v1/health
```

يستمع الخادم افتراضياً إلى `127.0.0.1` حتى لا يفتح المنفذ على الشبكة المحلية دون قصد. عند الحاجة إلى الوصول من جهاز آخر فقط، يمكن ضبط `API_HOST=0.0.0.0` بعد فهم أثر ذلك وضبط الشبكة والجدار الناري.

## قاعدة البيانات

لا يتصل API بقاعدة البيانات في هذه الحزمة التأسيسية. ملف SQL يعرّف الهيكل الأولي فقط. عند بدء تكامل البيانات:

1. وفر PostgreSQL في استضافة تطوير مناسبة أو بيئة تدعم تشغيله.
2. أنشئ قاعدة ومستخدماً محدود الصلاحيات.
3. اضبط `DATABASE_URL` في `apps/api/.env`.
4. طبّق `infra/database/001_initial_schema.sql`.
5. أضف طبقة اتصال ومigrations وفحوص اتصال واختبارات تكامل قبل استخدام البيانات.

لا تفترض أن Docker متاح داخل Termux. ملف Compose المرفق مخصص لبيئات التطوير التي تدعم Docker، ويمكن للهاتف تشغيل التطبيق وAPI مع قاعدة بيانات خارجية موثوقة.
