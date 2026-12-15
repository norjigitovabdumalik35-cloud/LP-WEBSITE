# LP · MED-AKSON — Ekologistika Platformasi

[https://img.shields.io/badge/versiya-v3.0.1-08775b]
[https://img.shields.io/badge/Frontend-HTML5_%7C_CSS3_%7C_Vanilla_JS-F7DF1E]
[https://img.shields.io/badge/PWA-Offline_Ready-5A0FC8]
[https://img.shields.io/badge/Database-LocalStorage_%7C_Supabase-3ECF8E]

> **Korxonalardagi polimer va polietilen chiqindilarini 24 soat ichida yig‘ib olish, marshrutlarni rejalashtirish va qayta ishlashga yo‘naltirish uchun raqamli platforma.**

---

## 1. Muammo va Yechim

**Muammo:** Korxonalarda ko‘p miqdorda polietilen va polimer chiqindilari hosil bo‘ladi. Ular ko‘pincha saralanmasdan tashlanadi va atrof-muhitni ifloslantiradi. Chiqindini olib ketish va hujjatlashtirish tizimi esa tartibsiz.

**Yechim:** **LP · MED-AKSON** korxona va chiqindini yig‘uvchi operatorni bitta platformada birlashtiradi:
1. Korxona vakili veb-ilovaga kirib, elektron ariza qoldiradi.
2. Operator arizani qabul qilib, korxona bilan vaqtni kelishadi.
3. **24 soat ichida** chiqindini olib ketish tashkil etiladi.
4. Yig‘ilgan chiqindilar qayta ishlash jarayoniga yuboriladi.

> **Ilmiy aniqlik:** Polietilen va poliuretan chiqindilari mexanik yoki kimyoviy usulda ikkilamchi xomashyoga aylantiriladi. Organik o‘g‘it esa alohida ajratilgan organik chiqindilarni biologik qayta ishlash (kompostlash) orqali olinadi — polietilenning o‘zidan to‘g‘ridan-to‘g‘ri o‘g‘it olinmaydi.

---

## 2. Qanday ishlaydi?

```mermaid
flowchart LR
    A[Korxona ariza beradi] --> B[Operator vaqtni taklif qiladi]
    B --> C[Korxona tasdiqlaydi]
    C --> D[Dijkstra orqali reys tuziladi]
    D --> E[24 soatda olib ketiladi]
    E --> F[PDF dalolatnoma va qayta ishlash]
```

---

## 3. Asosiy imkoniyatlar

### Hozir ishlayotgan funksiyalar
- **Ikki xil rol (`Korxona` va `Operator`):** Ariza berish, savol-javob, vaqt kelishish va statuslarni boshqarish.
- **4 bosqichli ariza ustasi:** Material turi (joriy kodda poliuretanli qirqimlar), miqdor (`kg`, `tonna`, `qop`), rasm yuklash va qoralamani saqlash.
- **Onlayn va Oflayn xarita:** Onlayn — OpenStreetMap va Photon; oflayn — Termiz xaritasi (`termez.svg`) va koordinata (`37.226, 67.26`) bo‘yicha qidiruv.
- **Aqlli reys rejalash (Dijkstra):** Termiz yo‘l grafi (`roads.json`), yuk mashinasi sig‘imi va vaqt oynalari asosida optimal marshrut tuzish.
- **Oflayn PDF dalolatnoma va CSV:** Brauzerning o‘zida A4 formatdagi PDF dalolatnoma va CSV hisobot yaratish.
- **Statistika va Tejam kalkulyatori:** Davr bo‘yicha hisobotlar va tashishdagi taxminiy tejamni hisoblash.
- **QR kod va PWA:** Telefondan tezkor kirish uchun QR kod yaratish va internetsiz ishlash (`sw.js`).

### Qisman tayyor / Rejalashtirilgan
- **Supabase bulutli baza:** SQL sxema (`LP/database/supabase.sql`) va RLS himoyasi tayyor, `config.js` orqali ixtiyoriy ulanadi.
- **Telegram eslatmalar:** Bazada jadvallar bor, bot serveri alohida ulanadi.
- **Keyingi bosqich:** Material katalogiga polietilen (LDPE/HDPE) turlarini qo‘shish va 24 soatlik avtomatik SLA taymeri.

---

## 4. Texnologiyalar va Tuzilishi

- **Frontend:** HTML5, CSS3, Vanilla JS (ES Modules) — *npm yoki framework talab qilmaydi*.
- **Xarita va Algoritm:** OpenStreetMap, Photon API, Dijkstra (`dispatch.js`).
- **Ma’lumotlar bazasi:** `localStorage` (mahalliy rejim) / Supabase PostgreSQL (bulutli rejim).
- **Dizayn va Testlar:** Figma plagini (`Figma/`) va Playwright QA testlari (`tests/`).

```text
LP-MED-AKSON-v3/
├── LP/          # Asosiy veb-ilova (index.html, css/, js/, assets/, database/)
├── Figma/       # 8 ta ekran maketini yaratuvchi Figma plagini
├── tests/       # Playwright avtomatik testlari
└── START.md     # Tezkor qo‘llanma
```

---

## 5. Ishga tushirish

1. Loyihani oching va VS Code’da **`LP`** papkasini tanlang.
2. `index.html` ustida o‘ng tugmani bosib **Open with Live Server** ni bosing (yoki terminalda `python -m http.server 5500` ni ishga tushiring).
3. Hakamlar uchun tezkor sinov: **Yangi ariza** yarating → **Operator** rejimiga o‘tib vaqt taklif qiling → **Reyslar** bo‘limida marshrut tuzing → **Dalolatnomalar**dan PDF yuklab oling.

---

## 6. Loyiha haqida ma’lumot

- **Loyiha:** `LP · MED-AKSON` (Termiz)
- **Mualliflar va aloqa:** *Arxivda mualliflarning shaxsiy aloqa ma’lumotlari ko‘rsatilmagan.*
