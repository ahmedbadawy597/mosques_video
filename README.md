# المنصة الرقمية للتصوير الجوى والرفع المساحى للمساجد

تطبيق React + TypeScript (RTL) لوزارة الأوقاف المصرية لعرض وتشغيل فيديوهات التصوير الجوي المرتبطة بطبقة مساجد ArcGIS عبر **mosques_backend**.

## التشغيل

```bash
npm install
npm run dev
```

يفتح على `http://localhost:5174`.

المنصة تتطلب تسجيل دخول عبر `mosques_backend` (`POST /v1/auth/login`). في التطوير يُوجَّه `/v1` بالبروكسي إلى `http://localhost:3000`.

الأدوار (RBAC):
- **minister** — الرئيسية والتقارير فقط (قراءة)
- **assistant** — التشغيل: إدارة المساجد والفيديوهات
- **admin** — كل الصلاحيات + إدارة المستخدمين + سجلات التدقيق

حسابات البذرة الافتراضية (من الـ backend، تُنشأ إن لم تكن موجودة):
- Admin: `admin` / `ChangeMe123!`
- Assistant: `AssistantAwkaf` / `Assistant@123`
- Minister (الوزير): `OsamaElazhary` / `P@$$w0rd`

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
