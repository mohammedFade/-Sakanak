# سكنك | SAKANAK

منصة MVP عربية RTL للبحث والحجز والتعامل مع أماكن الإقامة المفروشة في الخرطوم وأم درمان وبحري.

## التشغيل المحلي

```bash
npm install
cp .env.example .env.local
npm run dev
```

أضف عنوان مشروع Supabase ومفتاحه العام إلى `.env.local`:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-anon-key
```

لا تستخدم Service Role Key في الواجهة أو في متغيرات `VITE_*`.

## إعداد Supabase

1. أنشئ مشروعاً جديداً.
2. نفّذ [ملف الهجرة الأولية](supabase/migrations/202612160001_initial_schema.sql) من SQL Editor.
3. نفّذ [seed المناطق](supabase/seed.sql) في بيئة التطوير فقط.
4. فعّل Authentication بالبريد وكلمة المرور.
5. الهجرة تنشئ حاوية التخزين `property-images` وسياسات الصور.

## حسابات التجربة

ينشئ [seed.sql](supabase/seed.sql) 30 عقاراً تجريبياً معتمداً مع صور خفيفة وحسابات للاختبار. كلمة المرور موحدة لجميع الحسابات:

```text
Demo1234!
```

| الدور | اسم المستخدم |
|---|---|
| مالك | `owner1@sakanak.test` |
| مالك | `owner2@sakanak.test` |
| مستأجر | `tenant@sakanak.test` |
| مسؤول إدارة | `admin@sakanak.test` |

لا تنفذ بيانات التجربة في بيئة الإنتاج.

## إنشاء أول مسؤول Admin بأمان

لا يتم إنشاء المسؤولين من واجهة التسجيل. بعد إنشاء حساب المستخدم من الواجهة، نفّذ في SQL Editor بصلاحيات مسؤولة Supabase فقط:

```sql
insert into public.admin_users(user_id)
values ('USER_UUID');

update public.profiles
set role = 'admin'
where id = 'USER_UUID';
```

ثم أعد تسجيل الدخول بحساب المسؤول.

## الاختبارات والفحص

لا توجد اعتمادات وظائف خارجية مضافة إلى الواجهة. استخدم فحص البناء:

```bash
npm run build
```

اختبر RPC الحجز وقبول الحجز من جلسات Supabase متزامنة، وتحقق من عدم قابلية قبول الفترات المتداخلة. اختبر RLS لكل دور واعتبار العمولة مكتسبة فقط بعد تأكيد الطرفين.

## الاختبارات الآلية

```bash
npm run test
npm run test:unit
npm run test:integration
npm run test:security
npm run test:coverage
npm run build
```

## النشر

- نفّذ البناء عبر `npm run build`.
- انشر مجلد `dist` على Vercel أو Netlify.
- أضف متغيرات Supabase العامة في إعدادات النشر.
- فعّل HTTPS لتشغيل PWA وService Worker.

## الخصائص الخارجية

- Supabase Auth وPostgreSQL وStorage مطلوبان.
- Google Fonts اختياري؛ الواجهة تستخدم خطاً بديلاً عند عدم توفره.
- الدفع والاتصال يتمان خارج المنصة في هذا MVP.
