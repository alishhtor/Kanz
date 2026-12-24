# دليل التشغيل والنشر المجاني 100% ($0) — تطبيق كنز (Kanz)

يعمل تطبيق **كنز** مباشرةً بوضع **الخزنة المحلية المشفّرة** دون أي إعدادات. وعندما ترغب بتفعيل **تسجيل الدخول بحساب Google**، و**النسخ الاحتياطي التلقائي المشفّر على Google Drive**، و**الروابط الحية المشفّرة عبر الإنترنت** بتكلفة **$0**، اتبع هذه الخطوات البسيطة (تستغرق حوالي 5 دقائق فقط):

---

## 1. إنشاء قاعدة بيانات Supabase مجانية ($0)
1. أنشئ حساباً مجانياً على [supabase.com](https://supabase.com) وأنشئ مشروعاً جديداً (اختر الخطة Free).
2. افتح **SQL Editor** داخل المشروع، انسخ محتوى الملف `supabase/schema.sql` بالكامل واضغط **Run**.
3. من **Project Settings → API** انسخ:
   - `Project URL` → ضعه في `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public key` → ضعه في `NEXT_PUBLIC_SUPABASE_ANON_KEY`

---

## 2. تفعيل تسجيل الدخول بجوجل + Google Drive Backup ($0)
1. افتح [Google Cloud Console](https://console.cloud.google.com) وأنشئ مشروعاً جديداً باسم `Kanz`.
2. من **APIs & Services → Library** ابحث عن **Google Drive API** واضغط **Enable**.
3. من **APIs & Services → OAuth consent screen**:
   - اختر **External** وأدخل اسم التطبيق (`Kanz - كنز`).
   - أضف الصلاحية (Scope): `https://www.googleapis.com/auth/drive.appdata` (للمجلد المخفي الخاص بالتطبيق فقط).
4. من **APIs & Services → Credentials → Create Credentials → OAuth Client ID (Web Application)**:
   - أضف في **Authorized redirect URIs** رابط استدعاء Supabase الخاص بك:
     `https://YOUR_PROJECT_ID.supabase.co/auth/v1/callback`
   - انسخ **Client ID** و**Client Secret**.
5. ارجع إلى لوحة **Supabase → Authentication → Providers → Google**:
   - فعّل Google وألصق **Client ID** و**Client Secret** ثم احفظ.
   - في **Authentication → URL Configuration** أضف رابط تطبيقك على Vercel ضمن **Redirect URLs** (مثل: `https://kanz.vercel.app/settings`).

---

## 3. النشر المجاني على Vercel ($0)
1. ارفع المشروع إلى مستودعك على **GitHub** (مجاني).
2. ادخل إلى [vercel.com](https://vercel.com) وسجّل الدخول بحساب GitHub.
3. اضغط **Add New → Project** واختر مستودع `Kanz`.
4. في قسم **Environment Variables** أضف:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_APP_URL` (رابطك على Vercel مثل `https://kanz-app.vercel.app`)
5. اضغط **Deploy** — خلال دقيقة واحدة سيصبح تطبيقك مباشراً على رابط HTTPS مجاني وقابلاً للتثبيت كـ **PWA** على أندرويد وآيفون!

---

## 4. منع توقف Supabase المجاني عند الخمول ($0)
يحتوي المشروع جاهزاً على قالب GitHub Actions في الملف `supabase/keep-alive.workflow.yml` يعمل كل 4 أيام تلقائياً:
1. من واجهة مستودعك في GitHub أنشئ ملفاً جديداً بالمسار `.github/workflows/keep-alive.yml` والصق فيه محتوى `supabase/keep-alive.workflow.yml`.
2. اذهب إلى **Settings → Secrets and variables → Actions → New repository secret** وأضف:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. بهذه الخطوة سيبقى مشروعك وروابط عملائك الحية نشطة 24/7 بتكلفة صفرية!
