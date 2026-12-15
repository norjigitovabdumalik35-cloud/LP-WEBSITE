# LP · MED-AKSON v3

## Ishga tushirish

1. Arxivni oching. VS Code’da **LP** papkasini tanlang. Uning ichida `index.html`, `css`, `js` va `assets` turishi kerak.
2. **Live Server** kengaytmasini ishga tushiring. `index.html` ustida o‘ng tugmani bosib, **Open with Live Server** bandini tanlang.
3. Brauzerda arizalar sahifasi ochiladi. Bosh sahifani ko‘rish va mahalliy ariza berish uchun ro‘yxatdan o‘tish shart emas.

Sayt oddiy statik fayllardan iborat. Uni ishga tushirish uchun npm yoki Node.js kerak bo‘lmaydi. HTML faylni ikki marta bosib ochish o‘rniga HTTP serverdan foydalaning. Python o‘rnatilgan bo‘lsa, shu papkada `python -m http.server 5500 --bind 127.0.0.1` buyrug‘i bilan ham ochishingiz mumkin.

## Hakamlar uchun qisqa namoyish

1. **Korxona** rejimida **Yangi ariza** tugmasini bosing. Material, miqdor va birlikni tanlang. Kelishuv jarayonini ko‘rsatish uchun poliuretan borligini tasdiqlang. Tarkib noma’lum bo‘lsa, operator savol yuborib, korxona javobini olishi mumkin.
2. Ertangi kunni va qulay vaqtni belgilang. **Termiz xaritasida belgilash** orqali ko‘cha yoki koordinata izlang. Oflayn sinov uchun `37.226, 67.26` juftligini kiriting. Nuqtani tasdiqlang va manzilda bino yoki mo‘ljalni tekshiring.
3. Aloqa maydonlarini to‘ldiring. Qoralamani saqlang, oynani yoping va qayta oching. Yakuniy bosqichda ma’lumotlarni tekshiring va arizani yuboring.
4. **Operator** rejimiga o‘ting. Yangi arizani ochib vaqt taklif qiling. **Korxona → Xabarlar** orqali taklifni tasdiqlang.
5. **Operator → Reyslar** bo‘limida o‘sha sanani tanlang, sig‘imni tekshirib, reysni hisoblang va saqlang. Qoplarda berilgan yuklar uchun avval umumiy vaznni kiriting. Reyslar tarixi shu bo‘limda saqlanadi.
6. Namoyish uchun sinov arizasidagi **Olib ketildi** amalini tanlang. Haqiqiy vazn, bajarilgan ishlar, narx va qo‘shimcha xarajatlarni kiriting. Zarur bo‘lsa material qo‘shing. **Yakunlash** arizani yopadi. Haqiqiy ishda yuk olib ketilgach tasdiqlang.
7. **Statistika** orqali sana kesimini tekshiring. **Dalolatnomalar**dan A4 PDF yoki CSV yuklang. Chop etish tugmasi PDFni alohida oynada ochadi. Brauzer ruxsati kerak bo‘lsa, PDFni yuklab olib, Ctrl+P bilan chop eting.

“Namuna” belgisi qo‘yilgan uchta dastlabki ariza sinov uchun yaratilgan. Ularni chap menyudagi **Namuna arizalar** orqali yashirish mumkin. Telefonda shu sozlama va boshqa bo‘limlar **Yana** ichida. Namuna yozuvlari yashirilsa, ular hisobot va reys tanloviga ham kirmaydi.

## QR kod va telefon

**QR orqali kirish** oynasida brauzer joriy sayt manzilidan PNG kod yaratadi. Unga parol yoki sessiya ma’lumoti kirmaydi. Kodni saqlashdan oldin manzilni tekshiring.

- `localhost` va `127.0.0.1` manzillari faqat o‘sha kompyuterga tegishli. Hakamlar uchun **LP** papkasini statik HTTPS hostingga joylang. Netlify uchun `netlify.toml` shu papkada. Hostingga **Figma** yoki **tests** papkalarini yuklash kerak emas.
- Bir xil Wi-Fi tarmog‘ida server boshqa qurilmalarga ochiq bo‘lsa, mahalliy IP va portni kiriting. GPS va oflayn kesh uchun HTTPS yoki localhost ishlating.
- QR havolasi asosiy sahifani ochadi. Telefon oynasi mavjud balandlikka moslashadi. Brauzer qo‘llasa, **Yana → To‘liq ekran** tugmasini bosing. Brauzerning o‘z manzil panelini QR ochilishi bilanoq majburan yashirib bo‘lmaydi. Mos qurilmalarda saytni bosh ekranga qo‘shib, mustaqil oyna sifatida ochish ham mumkin.

## Ma’lumotlar qayerda saqlanadi

**Mahalliy rejim** bir brauzerdagi namoyish uchun. Sinov operatori shu hisob arizalarini ko‘radi. Bir qurilmadan boshqasiga ariza va xabarlar o‘tmaydi. Shaxsiy kompyuterdan foydalaning. Sayt ma’lumotlarini o‘chirish mahalliy yozuvlarni ham o‘chiradi.

- v2 dagi `lp_med_akson_v2_db` va sessiya kalitlari saqlangan. Eski yozuvlar ko‘rinishi uchun domen, protokol va port o‘shanday bo‘lishi kerak. `localhost` va `127.0.0.1` turli saqlash joylaridir. Yangilashdan oldin avvalgi brauzer ma’lumotlari va bazaning zaxira nusxasini oling.
- Mehmon qoralamasi brauzer varag‘i yopilguncha saqlanadi. Yuborilgan arizalar mahalliy bazaga yoziladi. Yangi mahalliy hisob ochilsa, mehmonning shaxsiy arizalari unga o‘tadi. Boshqa mavjud hisobga kirish mehmon tarixini birlashtirmaydi.
- Brauzer saqlashga ruxsat bermasa vaqtinchalik rejim haqida xabar chiqadi. Bu holda sahifani qayta ochish ma’lumotlarni yo‘qotadi. Xotira to‘lsa kichikroq surat tanlang.
- Umumiy baza uchun [Supabase sozlamalari](database/README.md) bo‘yicha sinov muhitidan boshlang. Bunda mehmon ma’lumotlari mahalliy qoladi. Masofaviy operatorga yuborish uchun bulutli hisobga kiring. Vakolatni administrator beradi. Maxfiy kalitni frontendga qo‘ymang.
- **Telegram** eslatma vaqti saqlanadi. Xabarlarni jo‘natish uchun alohida bot va server kerak.

## Xarita, reys va hisob-kitob

- Onlayn qatlam OpenStreetMap ma’lumotlaridan foydalanadi. Qidirilgan manzil va tanlangan nuqta Photon xizmatiga yuboriladi. Natija bino darajasida aniqlanmasligi mumkin. Avtomatik manzilni tekshirish va tahrirlash mumkin.
- Internet uzilsa, arxivga kiritilgan OpenFreeMap geografik xaritasi, sakkizta taxminiy mo‘ljal hamda koordinata orqali qidiruv ishlaydi. Hudud kenglik bo‘yicha 37.195–37.264, uzunlik bo‘yicha 67.190–67.355 bilan chegaralangan. Tashqaridagi joy manzilini qo‘lda yozing. Xarita nuqtasisiz ariza reysga qo‘shilmaydi.
- `js/config.js` ichidagi `DEPOT_X` va `DEPOT_Y` namunaviy baza joyidir. Ularni haqiqiy koordinataga moslang. Hisoblash formulasi `assets/maps/metadata.json` ichida. Yo‘l grafigi, tanlangan vaqt va sig‘im asosida taxminiy masofa hamda vaqt hisoblanadi. Tirbandlik bo‘yicha jonli ma’lumot yo‘q.
- Katta oqimda maxsus xarita va geokodlash provayderini sozlang. Ixtiyoriy `MAP_TILES` qiymati `{z}/{x}/{y}` belgilarini o‘z ichiga olgan HTTPS shablon, `MAP_PHOTON` esa Photon API bazaviy manzilidir. Bo‘sh satr mos tashqi xizmatni o‘chiradi.
- Birinchi to‘liq yuklashdan so‘ng xizmat ishchisi HTTPS yoki localhost orqali ilova fayllarini keshlaydi. Supabase javoblari va tashqi xarita tasvirlari bu keshga kirmaydi. Yangi relizda `sw.js` versiyasini va yangi fayllar ro‘yxatini yangilang.
- Hisobotda ariza holatlari yaratilgan sana bo‘yicha, vazn va moliya yuk olib ketilgan sana bo‘yicha saralanadi. Narxlar so‘mda, har bir qator yaxlitlanadi. Bo‘sh narx noma’lum qiymatdir. Nol aniq kiritilganida 0 so‘m ko‘rsatiladi. To‘liq taxminiy va tasdiqlangan summalar alohida hisoblanadi. Tejam kalkulyatoridagi tarifni o‘zingizga moslang.
- PDFdagi imzo joylari qo‘lda tasdiqlash uchun ajratilgan. Elektron raqamli imzo qo‘yilmaydi.

## Manbalar va litsenziyalar

Inter shriftlarining litsenziyasi `assets/fonts/OFL.txt`da, Lucide ikonkalari va QR algoritmi litsenziyalari `assets` papkasida. Geografik ma’lumotlar [OpenStreetMap](https://www.openstreetmap.org/copyright), [OpenFreeMap](https://openfreemap.org/) va [OpenMapTiles](https://openmaptiles.org/) orqali olingan. Qidiruv uchun [Photon](https://photon.komoot.io/) ishlatiladi.
