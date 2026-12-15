# LP MED-AKSON interfeysini Figma’da tahrirlash

Bu papkada Figma Design uchun mahalliy plagin bor. U joriy sahifaga to‘rtta ko‘rinishning kompyuter va telefon variantlarini joylaydi. Mehmon oynasi bo‘sh arizalar ro‘yxatini, “Yangi ariza” oynasi birinchi bosqichni ko‘rsatadi. Statistika va operator oynalarida dasturdagi **namuna arizalar** ishlatilgan.

## Ishga tushirish

1. ZIP arxivini oching. `manifest.json` va `code.js` bir papkada qolsin.
2. Kompyuterdagi Figma dasturida yangi Design faylini oching.
3. **Plugins → Development → Import plugin from manifest…** orqali shu papkadagi `manifest.json` faylini tanlang.
4. **Plugins → Development → LP MED-AKSON • Interfeyslar** bandini ishga tushiring. Sakkizta ekran avtomatik belgilanadi.

Agar Figma plagin identifikatorini so‘rasa, **Plugins → Development → New plugin…** orqali bo‘sh plagin yarating. Figma bergan `id` qiymatini saqlab, o‘sha plagin papkasidagi `code.js` faylini ushbu nusxaga almashtiring. Manifestda `main` qiymati `code.js` bo‘lsin.

## Qatlamlar bilan ishlash

Matn, ikonka, maydon, tugma va fonlar alohida qatlamlarda. Takrorlanuvchi tugmalar komponent orqali bog‘langan. Logotip hamda yuk mashinasi tasviri arxivdagi asl PNG fayllaridan olingan. Plagin tashqi manzillarga so‘rov yubormaydi.

Maketlar saytning tanlangan holatlarini aks ettiradi. Figma’da matn o‘lchami, soya, gradient va standart forma belgilarida brauzerga nisbatan kichik farqlar bo‘lishi mumkin. Tugmalar, ma’lumotlarni saqlash, xarita va PDF eksportini ishlatish uchun asosiy loyiha papkasidagi `index.html` faylini Live Server orqali oching.

Har safar ishga tushirilganda yangi ekranlar qo‘shiladi. Oldingi ekranlarni saqlamoqchi bo‘lsangiz, yangi sahifa ochishingiz mumkin.

