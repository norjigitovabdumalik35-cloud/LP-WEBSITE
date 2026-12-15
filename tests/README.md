# LP v3 sinov hisoboti

2026-yil 15-dekabr. Avtomatik tekshiruvlar Windows muhitida, alohida Chrome profillari, Node.js 26 va Playwright 1.57.0 bilan bajarildi. Brauzerga ilovaning haqiqiy fayllari test ichidagi HTTP javoblari orqali uzatildi. Tashqi foydalanuvchi ma’lumotlari testlarga qo‘shilmadi.

| Bo‘lim | Tekshirilgan natija |
| --- | --- |
| QR | PNG rastridan modul qiymatlari alohida o‘qildi. Format, xatolarni tuzatish kodi va havola tekshirildi. Havola yangi brauzerda mehmon oynasini ochdi. |
| Hisoblar | Mehmon, ro‘yxatdan o‘tish, chiqish, xato va to‘g‘ri parol bilan kirish, profil hamda eslatma vaqtini saqlash sinovdan o‘tdi. |
| Moslashuv | 320–1920 px oralig‘ida 13 kenglik va 10 holat bo‘yicha 130 tekshiruv o‘tdi. Chrome’ning 390 × 844 sensorli ekran rejimida ham butun jarayon bajarildi. |
| Yangi ariza | Majburiy maydonlar, surat, qoralama, qayta ochish, manzil, koordinata, tekshirish va yuborish sinovdan o‘tdi. |
| Xarita | Oflayn SVG, marker, siljitish, masshtab, mahalliy mo‘ljal va koordinata tekshirildi. Onlayn tasvirlar, GPS hamda manzil qidiruvi nazorat qilinadigan sinov javoblari bilan sinaldi. |
| Operator | Yozishma, o‘qilganlik, filtr, vaqt taklifi, tasdiq, reys, saqlash, tarix va yakunlash o‘tdi. |
| Hisob-kitob | 125,25 kg × 2 000 so‘m, 2 dona × 3 500 so‘m va 1 000 so‘m xarajat jami 258 500 so‘m bo‘ldi. Natija dalolatnoma, CSV va filtrlangan statistikada mos keldi. |
| PDF | A4 o‘lchami, matn qatlami, o‘zbekcha belgilar, jami summa, bo‘sh narx, 0 so‘m, namuna va taxminiy belgilar tekshirildi. 30 material hamda uzun izohli hujjat 4 sahifaga bo‘lindi. Brauzerning PDF ko‘rish oynasi ochildi. |
| Oflayn | Haqiqiy service worker va CacheStorage orqali 29 resurs saqlandi. Tarmoq uzilganda QR bilan qayta kirish, xarita, reys hisobi va PDF ishladi. |
| v2 bilan moslik | v2 da yaratilgan mahalliy hisob va shaxsiy ariza yangi versiyaga o‘tganda saqlandi. |
| Xato holatlari | 19 ta noto‘g‘ri amal rad etildi. Arizani bekor qilish, aniqlashtirish, qop vazni va parolni yangilash tekshirildi. |
| Supabase | Sinov javoblari orqali mehmonning alohida ishlashi, ro‘yxatdan o‘tish, sessiya yangilanishi, rol cheklovi, arizani saqlash, qayta o‘qish va chiqish tekshirildi. |
| Figma | Plagin sintaksisi, mahalliy modelda sakkizta ekran, matn, vektor va komponentlar tuzilishi tekshirildi. |

## Qayta tekshirish

Ilovani ochish uchun quyidagi dasturlar kerak bo‘lmaydi. Avtomatik sinovlarni takrorlash uchun Node.js 22.12 yoki undan yangi versiya, o‘rnatilgan Google Chrome va Playwright kerak. Buyruqlarni `LP` bilan `tests` yonma-yon turgan asosiy papkada bajaring.

```sh
npm install --no-save playwright@1.57.0
node tests/qa.cjs
node tests/qa.cjs --mobile
node tests/qa.cjs --store
node tests/qa.cjs --cloud-mock
node tests/geo-check.cjs
node tests/layout.cjs
node tests/sw-test.cjs
node tests/pdf.mjs
```

Eski versiyadan o‘tish sinovi uchun asl v2 arxividan `LP-MED-AKSON-v2` papkasini `tests` ichiga vaqtincha joylang va `node tests/qa.cjs --legacy` buyrug‘ini bajaring. V2 manbalari bu paketga ikkinchi marta qo‘shilmagan.

## Namoyishdan oldin

- Haqiqiy HTTPS manzilini QRga yozing va zalda ishlatiladigan telefon kamerasi bilan oching. Jismoniy telefonda brauzer paneli, klaviatura, GPS ruxsati va mobil internetni tekshiring.
- OpenStreetMap hamda Photon tashqi xizmatlarining o‘sha tarmoqda ishlashini tekshiring. Sinov muhiti ularga jonli ulanmagan.
- Umumiy bazadan foydalanishdan oldin SQLni ajratilgan Supabase loyihasida bajarib, ikkita korxona va operator bilan ruxsatlarni tekshiring. Ushbu paket jonli serverga joylanmagan.
- Jismoniy printerda A4 nusxani va Figma Desktop’da plagin importini tekshiring. Haqiqiy telefon, printer, Figma hisobi va VS Code Live Server kengaytmasi mazkur avtomatik sinovlarga kirmagan. Qurilmadagi animatsiya tezligi o‘lchanmagan.
