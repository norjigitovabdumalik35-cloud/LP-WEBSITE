# LP uchun Supabase ulanishi

**Standart rejim.** Live Server uchun Supabase kerak emas. Mehmon va mahalliy hisoblar shu sayt ochilgan brauzer xotirasida ishlaydi. Sinov operatori faqat joriy korxona arizalarini ko‘radi. Mahalliy rejimni umumiy kompyuterda maxfiy ma’lumotlar uchun ishlatmang.

**Bulutli rejim.** Mehmon arizalari brauzerda qoladi. Bulutga avtomatik ko‘chmaydi. Ro‘yxatdan o‘tgach foydalanuvchi Supabase Auth orqali ishlaydi. Tasdiqlangan korxona o‘z arizalarini, serverda vakolat berilgan operator barcha korxonalar arizalarini ko‘radi. Bu rejimda menyu orqali operatorga o‘tish yopiq.

## Birinchi sozlash

1. LP uchun alohida Supabase loyihasida Email orqali kirishni va zarur bo‘lsa tasdiqlash xatini yoqing. Auth sozlamalaridagi Site URL qiymatini haqiqiy HTTPS manzilingizga moslang.
2. Avval sinov bazasida `database/supabase.sql` faylini to‘liq SQL Editor orqali bajaring. Sxema mavjud v2 yozuvlarini saqlaydi. `public` sxemasidagi shu nomdagi boshqa jadvallar bilan qo‘shib ishlatmang. Eski bazada avval zaxira nusxa oling va qo‘shimcha ruxsatlar, triggerlar hamda RLS siyosatlarini tekshiring.
3. Data API orqali `public` sxemasi ochiqligini tekshiring. SQL skripti foydalanuvchi uchun qator darajasidagi o‘qish ruxsatlarini va `lp_profile`, `lp_commit` funksiyalarini yaratadi. Ariza holati, xabar va dalolatnoma bitta tranzaksiyada saqlanadi.
4. `js/config.js` faylida `SUPABASE_URL` va `SUPABASE_ANON_KEY` maydonlariga loyiha URL manzili va ochiq publishable yoki anon kalitini kiriting. Brauzerga service role, secret, JWT imzolash kaliti yoki baza parolini kiritmang. Statik fayllarni yangilagach sahifani qayta yuklang.
5. Sayt orqali korxona hisobini yarating. Tasdiqlash xati yoqilgan bo‘lsa, emaildagi havolani oching va odatiy kirish oynasi orqali hisobga kiring. Yangi profil faqat korxona vakolati bilan yaratiladi.
6. Operator uchun alohida xizmat akkauntini saytda ro‘yxatdan o‘tkazing va bir marta kiring. Kimga operator vakolati berilishini administrator tekshiradi. Quyidagi namunada joy tutuvchi o‘rniga tasdiqlangan xizmat akkauntining Auth Users bo‘limidagi UUID qiymatini qo‘ying. Operator hisobida avval ariza yaratilmaganini tekshiring. O‘zgarishdan keyin hisobga qayta kiring.

```sql
update public.users u set role='operator'
where u.auth_uid='<OPERATOR_AUTH_UUID>'::uuid
  and not exists (select 1 from public.pickups p where p.user_id=u.id)
returning id, email, role;
```

## v2 dan ko‘chirish

Brauzerdagi eski `lp_med_akson_v2_db` saqlanadi. Brauzer, domen, protokol yoki port o‘zgarsa, boshqa xotira ochiladi. Mahalliy hisob eski paroli bilan birinchi muvaffaqiyatli kirishida PBKDF2 formatiga o‘tadi. Mehmon mahalliy hisobni yaratganda uning yuborgan arizalari shu yangi hisobga o‘tadi. Uchta namuna mehmon rejimida qoladi.

Eski Supabase jadvalidagi parol xeshlari Supabase Auth paroli sifatida ishlatilmaydi. Administrator haqiqiy egani tekshirgach, Supabase Auth orqali aynan o‘sha email uchun akkaunt ochadi yoki taklif yuboradi. Email tasdiqlangach eski `public.users.id` va Auth UUID qiymatlari quyidagicha bog‘lanadi. Namunadagi ikkita joy tutuvchini almashtiring. Bir qator qaytishi kerak. Eski operator vakolatlarini alohida tekshiring.

```sql
update public.users u set auth_uid=a.id
from auth.users a
where u.id=<ESKI_ID>
  and a.id='<AUTH_UUID>'::uuid
  and a.email_confirmed_at is not null
  and u.auth_uid is null
  and u.email=lower(a.email)
returning u.id, u.email, u.role;
```

## Ishga tushirishdan oldin

- Alohida ikkita korxona va bitta operator hisobida sinang. Korxona boshqa korxonaning yozuvini ko‘rmasligini, operator kelishilgan arizani yakunlay olishini va dalolatnoma saqlanishini tekshiring.
- Mehmon rejimida yuborilgan arizalar masofadagi operatorga yetib bormaydi. Masofadan ishlash uchun avval bulutli hisobga kiring.
- Internet uzilganda mahalliy ma’lumotlar saqlanadi. Bulutli so‘rovda javob olinmasa, qayta yuborishdan oldin arizalar ro‘yxatini yangilang. Chiqishda tarmoq uzilgan bo‘lsa, brauzerdagi sessiya o‘chiriladi, serverdagi sessiya muddati tugaguncha faol qolishi mumkin.
- Telegram eslatma vaqti bazaga yoziladi. Bot va bildirishnomalarni yuboruvchi xizmat alohida serverda sozlanadi.
- SQL skripti va masofaviy ruxsatlarni o‘z Supabase loyihangizda sinovdan o‘tkazing. Paket ustida Supabase API javoblari mahalliy sinovda taqlid qilindi. Haqiqiy bulut bazasi yoki maxfiy kalitlar ishlatilmadi.

Rasmiy qo‘llanmalar

- [Supabase Auth](https://supabase.com/docs/guides/auth/managing-user-data)
- [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)

