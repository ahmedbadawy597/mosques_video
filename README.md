# المنصة الرقمية للتصوير الجوى والرفع المساحى للمساجد

تطبيق React + TypeScript (RTL) لوزارة الأوقاف المصرية لعرض وتشغيل فيديوهات التصوير الجوي المرتبطة بطبقة مساجد ArcGIS عبر **mosques_backend**.

## التشغيل

```bash
npm install
npm run dev
```

يفتح على `http://localhost:5174`.

المنصة العامة (الرئيسية والتقارير) بلا تسجيل دخول. **إدارة المساجد** تتطلب حساب مساعد عبر `mosques_backend` (`POST /v1/auth/login`). في التطوير يُوجَّه `/v1` بالبروكسي إلى `http://localhost:3000`.

حساب البذرة الافتراضي: `AssistantAwkaf` / `Assistant@123`.

## النشر (إنتاج)

التطبيق يستدعي الـ API على المسار النسبي `/v1`. يجب أن يعيد nginx توجيه `/v1/` إلى حاوية `mosques-backend` على الشبكة المشتركة.

```bash
docker compose build
docker compose up -d
```

تأكد أن `mosques_backend` يعمل باسم المضيف `mosques-backend` على شبكة `ecm_ecm-net`.

## الأوامر

| الأمر | الوظيفة |
|-------|---------|
| `npm run dev` | تطوير محلي |
| `npm run build` | بناء إنتاج |
| `npm run preview` | معاينة البناء |
| `npm run typecheck` | فحص TypeScript |
| `npm run lint` | oxlint |
| `npm run test` | Vitest |

## البنية

```
src/
  app/           # App, router, providers
  components/    # layout, media, ui, common
  features/      # videos + reports (domain modules)
  pages/         # route pages
  lib/api/       # client → mosques_backend /v1
public/
  logo.jpg
```

## تدفق البيانات

- الرئيسية والتقارير: `GET /v1/mosques/search?hasVideo=true`
- الإدارة: بحث الفهرس، رفع MinIO (`POST /v1/videos/upload`)، ربط حقل `video` على الطبقة (`PATCH /v1/mosques/:id/video`)، إنشاء مسجد (`POST /v1/mosques`)
