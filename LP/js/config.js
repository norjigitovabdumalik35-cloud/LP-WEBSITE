// LP · MED-AKSON — Brauzer sozlamalari (Node.js talab qilinmaydi)
//
// 1) Standart holat (bo‘sh): sayt darhol Live Server va Netlify’da to‘liq ishlaydi
//    (ma’lumotlar brauzerda saqlanadi).
// 2) Supabase ulash (ixtiyoriy):
//    - Avval database/README.md va database/supabase.sql bilan tanishing.
//    - SUPABASE_ANON_KEY uchun faqat publishable yoki eski anon kalitini ishlating.
//    - Service role, secret, JWT imzolash kaliti yoki DB parolini bu yerga yozmang.
//    - Mehmon arizalari serverga yuborilmaydi. Ro‘yxatdan o‘tganlar Supabase Auth orqali kiradi.
export const CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  // Namuna uchun logistika bazasi. Haqiqiy joyingizga moslang (x: 0..2000, y: 0..1050).
  DEPOT_X: 808.1,
  DEPOT_Y: 455.4,
};
