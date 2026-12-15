// LP · MED-AKSON. Preserve v2 data and API names on the same origin.
// Anonymous visitors use only this browser. Supabase Auth and RLS isolate
// remote accounts. Local operator is a simulation scoped to the current owner.
import { validateCosts, totals } from './billing.js';
import { CONFIG } from './config.js';
import { planTrips } from './dispatch.js';

const STORAGE_KEY = 'lp_med_akson_v2_db';
const SESSION_KEY = 'lp_med_akson_v2_session';
const SLOTS = ['09:00–18:00', '09:00–12:00', '12:00–15:00', '15:00–18:00', '14:00–17:00'];

// A locked-down browser can still demonstrate the app. Never replace an
// existing database with an empty one when a read or quota operation fails.
let storage, temporary = false;
function openStorage() {
  if (storage) return;
  try {
    const persistent = globalThis.localStorage;
    if (persistent.getItem(STORAGE_KEY) === null) {
      const probe = STORAGE_KEY + '_check_' + randomHex(8);
      persistent.setItem(probe, '1');
      persistent.removeItem(probe);
    }
    storage = persistent;
  } catch {
    const memory = new Map();
    temporary = true;
    storage = {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k,v) => memory.set(k,v),
      removeItem: (k) => memory.delete(k),
    };
  }
}

const fail = (status, message) => Object.assign(new Error(message), { status });
const check = (cond, message = 'Ma’lumotlarni tekshiring.', status = 400) => {
  if (!cond) throw fail(status, message);
};

// Pure-JS SHA-256 fallback
function sha256Fallback(str) {
  const bytes = typeof str === 'string' ? new TextEncoder().encode(str) : str;
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  const rotr = (n, x) => (x >>> n) | (x << (32 - n));
  const w = new Uint32Array(64);
  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H = [(H[0] + a) >>> 0, (H[1] + b) >>> 0, (H[2] + c) >>> 0, (H[3] + d) >>> 0, (H[4] + e) >>> 0, (H[5] + f) >>> 0, (H[6] + g) >>> 0, (H[7] + h) >>> 0];
  }
  if (typeof str !== 'string') {
    const out = new Uint8Array(32);
    H.forEach((n,i) => new DataView(out.buffer).setUint32(i * 4,n,false));
    return out;
  }
  return H.map((v) => v.toString(16).padStart(8, '0')).join('');
}

async function sha256(str) {
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return sha256Fallback(str);
}

function randomHex(bytes = 16) {
  const arr = new Uint8Array(bytes);
  check(globalThis.crypto?.getRandomValues, 'Brauzerni yangilang. Tasodifiy kalit yaratilmadi.');
  crypto.getRandomValues(arr);
  return hex(arr);
}
const hex = (bytes) => [...bytes].map((n) => n.toString(16).padStart(2, '0')).join('');

// Local demo only. PBKDF2-HMAC-SHA256 also works on non-secure LAN origins
// where getRandomValues is available but SubtleCrypto may be absent.
async function derive(pw, salt, rounds) {
  const encode = (s) => new TextEncoder().encode(s);
  if (globalThis.crypto?.subtle) {
    const key = await crypto.subtle.importKey('raw', encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', salt: encode(salt), iterations: rounds,
    }, key, 256);
    return hex(new Uint8Array(bits));
  }
  let key = encode(pw);
  if (key.length > 64) key = sha256Fallback(key);
  const pad = (mask) => Uint8Array.from({length: 64}, (_, i) => mask ^ (key[i] || 0));
  const inner = new Uint8Array(96), outer = new Uint8Array(96);
  inner.set(pad(0x36));
  outer.set(pad(0x5c));
  const input = new Uint8Array(64 + salt.length + 4);
  input.set(inner.subarray(0, 64));
  input.set(encode(salt), 64);
  input[input.length - 1] = 1;
  outer.set(sha256Fallback(input), 64);
  let u = sha256Fallback(outer);
  const out = u.slice();
  for (let n = 1; n < rounds; n++) {
    if (n % 2048 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    inner.set(u, 64);
    outer.set(sha256Fallback(inner), 64);
    u = sha256Fallback(outer);
    for (let j = 0; j < 32; j++) out[j] ^= u[j];
  }
  return hex(out);
}

async function hashPassword(pw) {
  const salt = randomHex(16);
  const rounds = globalThis.crypto?.subtle ? 600000 : 120000;
  return ['pbkdf2', rounds, salt, await derive(pw, salt, rounds)].join(':');
}

async function verifyPassword(pw, stored) {
  if (typeof pw !== 'string' || pw.length > 72 || typeof stored !== 'string') return false;
  if (/^sha256:[a-f0-9]{24}:[a-f0-9]{64}$/.test(stored)) {
    const [, salt, digest] = stored.split(':');
    return (await sha256(salt + ':' + pw)) === digest;
  }
  if (!/^pbkdf2:(120000|600000):[a-f0-9]{32}:[a-f0-9]{64}$/.test(stored)) return false;
  const [, rounds, salt, digest] = stored.split(':');
  return (await derive(pw, salt, Number(rounds))) === digest;
}

// Tashkent (UTC+5) helpers
const toTashkentIso = (iso) => new Date(new Date(iso).getTime() + 5 * 3600000).toISOString();
const tashkentDay = (iso) => toTashkentIso(iso).slice(0, 10);
const tashkentHm = (iso) => toTashkentIso(iso).slice(11, 16);
const tashkentStamp = (iso) => toTashkentIso(iso).slice(0, 16);
const todayTashkent = (offsetDays = 0) =>
  new Date(Date.now() + 5 * 3600000 + offsetDays * 86400000).toISOString().slice(0, 10);

function publicUser(u) {
  return {
    id: u.id,
    role: u.role,
    guest: Boolean(u.guest),
    temporary: temporary && !u.cloud,
    demo: Boolean(u.guest && u.role === 'operator'),
    cloud: Boolean(u.cloud),
    name: u.name,
    person: u.person,
    address: u.address,
    email: u.guest ? '' : u.email,
    phone: u.phone,
    xy: u.x == null ? null : [Number(u.x), Number(u.y)],
  };
}

// Validation helpers
function str(value, label, min, max) {
  if (
    typeof value !== 'string' ||
    value.trim().length < min ||
    value.trim().length > max ||
    /[\x00-\x1f\x7f]/.test(value)
  ) {
    throw fail(400, label + ' maydonini tekshiring.');
  }
  return value.trim();
}
function cleanText(value, limit, required = false) {
  if (!required && value == null) return '';
  check(typeof value === 'string' && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(value), 'Matnda ruxsat etilmagan belgi bor.');
  const text = value.trim();
  check(text.length <= limit, `Matn ${limit} belgidan oshmasin.`);
  check(!required || text.length > 0, 'Majburiy maydonni to‘ldiring.');
  return text;
}
function validEmail(value) {
  const result = str(value, 'Email', 5, 254).toLowerCase();
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result), 'Email manzili noto‘g‘ri.');
  return result;
}
function validPassword(v) {
  check(typeof v === 'string' && v.trim().length >= 10 && new TextEncoder().encode(v).length <= 72 && !v.includes('\0'),
    'Parol kamida 10 belgidan iborat va 72 baytdan oshmagan bo‘lsin.');
  return v;
}
function validContact(b) {
  const name = str(b.name, 'Korxona nomi', 2, 120);
  const person = str(b.person, 'Mas’ul shaxs', 2, 120);
  const address = str(b.address, 'Manzil', 3, 240);
  const phone = str(b.phone, 'Telefon', 7, 32);
  check(/^\+?[0-9 ()-]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g, '')), 'Telefon raqamini tekshiring.');
  const xy = validPoint(b.xy);
  return { name, person, phone, address, x: xy[0], y: xy[1] };
}
function validPoint(xy) {
  if (xy == null) return [null, null];
  check(Array.isArray(xy) && xy.length === 2 && xy.every((n, i) => Number.isFinite(n) && n >= 0 && n <= (i ? 1050 : 2000)),
    'Xaritada manzilni qayta belgilang.');
  return [Number(xy[0]), Number(xy[1])];
}
function validNumber(value, max = 99999999, integer = false, min = 0.001) {
  if (typeof value === 'string') {
    check(/^\d{1,10}([.,]\d{1,3})?$/.test(value), 'Miqdorni raqam bilan kiriting.');
    value = Number(value.replace(',', '.'));
  }
  check(
    typeof value === 'number' &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max &&
      (integer ? Number.isInteger(value) : Math.abs(value - Math.round(value * 1000) / 1000) < 1e-8),
    integer
      ? `${min} dan ${max} gacha butun son kiriting.`
      : 'Miqdorni tekshiring. Verguldan keyin 3 tagacha raqam kiriting.',
  );
  return value;
}
function validDay(d) {
  const parsed = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(d + 'T00:00:00Z') : NaN;
  check(Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === d && d >= todayTashkent(),
    'Bugungi yoki keyingi sanani tanlang.');
  return d;
}
function validWindow({ d, slot }) {
  validDay(d);
  check(SLOTS.includes(slot), 'Qulay vaqtni tanlang.');
  check(Date.parse(d + 'T' + slot.slice(-5) + ':00+05:00') > Date.now(), 'Kelajakdagi vaqtni tanlang.');
  return { d, slot };
}
function validProposal({ d, from, to }) {
  validDay(d);
  const ok = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  check(ok(from) && ok(to) && from < to, 'Boshlanish va tugash vaqtlarini tekshiring.');
  const start = d + 'T' + from + ':00+05:00';
  check(Date.parse(start) > Date.now(), 'Kelajakdagi vaqtni tanlang.');
  return [new Date(start).toISOString(), new Date(d + 'T' + to + ':00+05:00').toISOString()];
}
function validImage(value) {
  if (value == null || value === '') return null;
  check(typeof value === 'string' && value.length <= 1398130 && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value),
    '1 MB gacha bo‘lgan PNG yoki JPG rasm tanlang.');
  return value;
}

// ============================================================================
// Storage Adapter: Supabase REST (if configured) OR LocalStorage (default)
// ============================================================================
export const useSupabase = () => Boolean(CONFIG.SUPABASE_URL?.trim() && CONFIG.SUPABASE_ANON_KEY?.trim());

function loadLocal() {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const db = JSON.parse(raw);
      const lists = ['pickups','users','pickup_messages','receipts','trips','trip_stops','telegram_links'];
      if (!db?.seq || !lists.every((key) => Array.isArray(db[key]))) throw Error();
      for (const key of ['pickups', 'users', 'pickup_messages', 'trips']) {
        if (!Number.isSafeInteger(db.seq[key]) || db[key].some((item) => !(item.id <= db.seq[key]))) throw Error();
      }
      // Identify the original v2 examples by their full seed signatures.
      // Never auto-sign in to the first arbitrary real company or operator.
      const guest = db.users.find((u) => u.id === 1 && u.email === 'korxona@lp-med-akson.uz');
      if (guest && !guest.guest) {
        guest.guest = true;
        if (guest.name === 'Surxon Charm-Poyabzal' && guest.person === 'Azizbek Karimov' &&
            guest.updated_at === guest.created_at) {
          Object.assign(guest, { name: 'Mehmon', person:'', phone:'', address:'', x:null, y:null });
        }
        for (const p of db.pickups) {
          if (p.user_id !== guest.id || p.company_name !== 'Surxon Charm-Poyabzal') continue;
          if ((p.id === 1 && p.material === 0 && p.quantity === 450) ||
              (p.id === 2 && p.material === 1 && p.quantity === 320) ||
              (p.id === 3 && p.material === 3 && p.quantity === 280)) p.demo = true;
        }
      }
      const operator = db.users.find((u) => u.id === 2 && u.email === 'operator@lp-med-akson.uz');
      if (operator) operator.guest = true;
      return db;
    }
  } catch {
    throw fail(500, 'Brauzerdagi bazani o‘qib bo‘lmadi. Eski ma’lumotlar ustiga yozilmadi. Xotira ruxsatini tekshiring.');
  }
  return {
    seq: { users: 0, pickups: 0, pickup_messages: 0, trips: 0 },
    users: [],
    pickups: [],
    pickup_messages: [],
    receipts: [],
    trips: [],
    trip_stops: [],
    telegram_links: [],
  };
}
function saveLocal(db) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    throw fail(507, 'Brauzer xotirasi to‘ldi. Kichikroq rasm tanlang yoki eski ma’lumotlarni tozalang.');
  }
}

function getSession() {
  try { return JSON.parse(storage.getItem(SESSION_KEY) || 'null'); }
  catch { return null; }
}
function setSession(userId, details = {}) {
  const session = { userId, csrf: randomHex(), createdAt: Date.now(), ...details };
  try { storage.setItem(SESSION_KEY, JSON.stringify(session)); }
  catch { throw fail(507, 'Sessiyani saqlash uchun brauzer xotirasida joy yetarli emas.'); }
  return session;
}
function clearSession() {
  storage.removeItem(SESSION_KEY);
}

function ensureSeeded() {
  const db = loadLocal();
  const empty = !db.users.length && !db.pickups.length;
  const now = new Date().toISOString();
  const yesterday = todayTashkent(-1);
  const tomorrow = todayTashkent(1);
  const year = yesterday.slice(0, 4);
  let changed = false;
  for (const role of ['company', 'operator']) {
    if (db.users.some((u) => u.guest && u.role === role)) continue;
    changed = true;
    db.users.push({
      id: ++db.seq.users, role, guest:true, email: '', password_hash:null,
      ...(role === 'company' ? { name:'Mehmon', person:'', address:'', phone:'', x:null, y:null } :
        { name:'MED-AKSON', person:'LP operatori (sinov)', phone:'', address:'Termiz shahri, LP bazasi',
          x:CONFIG.DEPOT_X, y:CONFIG.DEPOT_Y }),
      created_at:now, updated_at:now,
    });
  }
  if (!empty) {
    if (changed) saveLocal(db);
    return db;
  }
  const company = {
    id: db.users.find((u) => u.role === 'company').id,
    name:'Surxon Charm-Poyabzal', person:'A. Karimov (namuna)', phone:'+998 00 000 00 00',
    address:'Termiz shahri, Sanoat zonasi, 14-bino',
  };
  const operator = db.users.find((u) => u.role === 'operator');

  // 1) Yakunlangan ariza (Statistika va PDF/CSV dalolatnoma darhol ishlashi uchun)
  const doneStart = new Date(`${yesterday}T10:00:00+05:00`).toISOString();
  const doneEnd = new Date(`${yesterday}T12:00:00+05:00`).toISOString();
  const p1Id = ++db.seq.pickups;
  db.pickups.push({
    id: p1Id, demo:true,
    costs:{price:1200, extra:15000, items:[{name:'Yig‘ish qopi', unit:'dona', qty:6, price:2500}],
      work:'Qirqimlar tortildi va yuklandi.', note:'Masalan keltirilgan narxlar.', estimated:true},
    operator_info:operatorInfo(operator),
    user_id: company.id,
    company_name: company.name,
    contact_name: company.person,
    phone: company.phone,
    address: company.address,
    x: 937.2,
    y: 611.2,
    material: 0,
    pu: true,
    quantity: 450,
    unit: 'kg',
    sack_kg: null,
    requested_day: yesterday,
    slot: '09:00–12:00',
    note: '2-darvozadan yuklanadi.',
    photo: null,
    status: 'done',
    scheduled_at: doneStart,
    scheduled_until: doneEnd,
    actual_kg: 420,
    completed_at: doneEnd,
    completed_by: operator.id,
    company_unread: false,
    operator_unread: false,
    created_at: doneStart,
    updated_at: doneEnd,
  });
  db.receipts.push({ pickup_id: p1Id, number: `LP-${p1Id}/${year}`, issued_at: doneEnd });
  db.pickup_messages.push(
    { id: ++db.seq.pickup_messages, pickup_id: p1Id, sender_id: company.id, is_operator: false, action: 'create', body: `Ariza yuborildi. Qulay vaqt — ${yesterday}, 09:00–12:00.`, created_at: doneStart },
    { id: ++db.seq.pickup_messages, pickup_id: p1Id, sender_id: operator.id, is_operator: true, action: 'complete', body: 'Yuk olib ketildi. Haqiqiy vazn 420 kg. Xizmat bepul.', created_at: doneEnd },
  );

  // 2) Vaqti kelishilgan faol ariza (Xarita va Reyslar bo‘limi darhol ishlashi uchun)
  const agStart = new Date(`${tomorrow}T10:00:00+05:00`).toISOString();
  const agEnd = new Date(`${tomorrow}T12:00:00+05:00`).toISOString();
  const p2Id = ++db.seq.pickups;
  db.pickups.push({
    id: p2Id, demo:true,
    user_id: company.id,
    company_name: company.name,
    contact_name: company.person,
    phone: company.phone,
    address: 'Termiz shahri, Islom Karimov ko‘chasi, 42',
    x: 1175.9,
    y: 545.6,
    material: 1,
    pu: true,
    quantity: 320,
    unit: 'kg',
    sack_kg: null,
    requested_day: tomorrow,
    slot: '09:00–12:00',
    note: 'Poyabzal tagligi PU qirqimlari, tayyor qoplangan.',
    photo: null,
    status: 'agreed',
    scheduled_at: agStart,
    scheduled_until: agEnd,
    actual_kg: null,
    completed_at: null,
    completed_by: null,
    company_unread: false,
    operator_unread: false,
    created_at: now,
    updated_at: now,
  });
  db.pickup_messages.push(
    { id: ++db.seq.pickup_messages, pickup_id: p2Id, sender_id: company.id, is_operator: false, action: 'create', body: `Ariza yuborildi. Qulay vaqt — ${tomorrow}, 09:00–12:00.`, created_at: now },
    { id: ++db.seq.pickup_messages, pickup_id: p2Id, sender_id: operator.id, is_operator: true, action: 'propose', body: `${tomorrow}, 10:00–12:00 oralig‘ida bepul olib ketamiz. Vaqt sizga qulaymi?`, created_at: now },
    { id: ++db.seq.pickup_messages, pickup_id: p2Id, sender_id: company.id, is_operator: false, action: 'agree', body: 'Vaqtni tasdiqladik.', created_at: now },
  );

  // 3) Ko‘rib chiqilayotgan yangi ariza
  const p3Id = ++db.seq.pickups;
  db.pickups.push({
    id: p3Id, demo:true,
    user_id: company.id,
    company_name: company.name,
    contact_name: company.person,
    phone: company.phone,
    address: company.address,
    x: 790.9,
    y: 354.7,
    material: 3,
    pu: true,
    quantity: 280,
    unit: 'kg',
    sack_kg: null,
    requested_day: tomorrow,
    slot: '14:00–17:00',
    note: 'Porolon qirqimlari alohida qoplarda.',
    photo: null,
    status: 'waiting',
    scheduled_at: null,
    scheduled_until: null,
    actual_kg: null,
    completed_at: null,
    completed_by: null,
    company_unread: false,
    operator_unread: true,
    created_at: now,
    updated_at: now,
  });
  db.pickup_messages.push({
    id: ++db.seq.pickup_messages,
    pickup_id: p3Id,
    sender_id: company.id,
    is_operator: false,
    action: 'create',
    body: `Ariza yuborildi. Qulay vaqt — ${tomorrow}, 14:00–17:00.`,
    created_at: now,
  });

  saveLocal(db);
  return db;
}

const operatorInfo = (op) => ({name:op.name, person:op.person, phone:op.phone});
const owns = (u, p) => p.user_id === (u.ownerId || u.id);

function formatPickupRow(p, messages, receipt, includePhoto) {
  const revision = String(p.updated_at || p.created_at || '');
  return {
    id: p.id,
    revision,
    demo: Boolean(p.demo),
    costs: p.costs || null,
    operator: p.operator_info || null,
    createdAt: p.created_at ? tashkentStamp(p.created_at) : null,
    finishedAt: p.completed_at ? tashkentStamp(p.completed_at) : null,
    company: p.user_id,
    type: Number(p.material),
    unit: p.unit,
    pu: Boolean(p.pu),
    q: Number(p.quantity),
    weight: p.sack_kg == null ? null : Number(p.sack_kg),
    d: String(p.requested_day).slice(0, 10),
    slot: p.slot,
    status: p.status,
    note: p.note || '',
    hasPhoto: Boolean(p.photo),
    ...(includePhoto ? { photo: p.photo || null } : {}),
    cNew: Boolean(p.company_unread),
    oNew: Boolean(p.operator_unread),
    actual: p.actual_kg == null ? null : Number(p.actual_kg),
    receiptNumber: receipt?.number || null,
    finished: p.completed_at ? tashkentDay(p.completed_at) : null,
    profile: {
      id: p.user_id,
      name: p.company_name,
      person: p.contact_name,
      phone: p.phone,
      address: p.address,
      xy: p.x == null ? null : [Number(p.x), Number(p.y)],
    },
    proposal: p.scheduled_at
      ? {
          d: tashkentDay(p.scheduled_at),
          from: tashkentHm(p.scheduled_at),
          to: tashkentHm(p.scheduled_until),
        }
      : null,
    log: messages
      .slice()
      .sort((a, b) => a.id - b.id)
      .map((m) => ({
        op: Boolean(m.is_operator),
        text: m.body,
        action: m.action,
        at: tashkentStamp(m.created_at),
      })),
  };
}

// Do not retrieve every base64 photo when refreshing a list or planning a trip.
const summaryFields = 'id,user_id,company_name,contact_name,phone,address,x,y,material,pu,quantity,unit,' +
  'sack_kg,requested_day,slot,note,status,scheduled_at,scheduled_until,actual_kg,completed_at,completed_by,' +
  'company_unread,operator_unread,created_at,updated_at,costs,operator_info';
const shownForTrip = (user,p) =>
  owns(user,p) && (!p.demo || storage.getItem('lp_hide_samples') !== '1');

async function listPickupsFor(user, singleId = null) {
  let pickups, msgs, recs;
  if (user.cloud) {
    const filter = singleId !== null ? '&id=eq.' + singleId : '&select=' + summaryFields;
    const childFilter = singleId !== null ? '&pickup_id=eq.' + singleId : '';
    [pickups, msgs, recs] = await Promise.all([
      sbList('pickups?order=id.desc' + filter),
      sbList('pickup_messages?order=id.asc' + childFilter),
      sbList('receipts?order=pickup_id.desc' + childFilter),
    ]);
  } else {
    const db = loadLocal();
    pickups = db.pickups.filter((p) => owns(user,p) && (singleId === null || p.id === singleId))
      .sort((a, b) => b.id - a.id);
    msgs = db.pickup_messages;
    recs = db.receipts;
  }
  if (singleId !== null && !pickups.length) throw fail(404, 'Ariza topilmadi.');
  const byId = new Map();
  for (const m of msgs) {
    if (!byId.has(m.pickup_id)) byId.set(m.pickup_id, []);
    byId.get(m.pickup_id).push(m);
  }
  const recMap = new Map(recs.map((r) => [r.pickup_id, r]));
  return pickups.map((p) => formatPickupRow(p, byId.get(p.id) || [], recMap.get(p.id), singleId !== null));
}

async function getRawPickup(user, id) {
  if (user.cloud) return (await sbFetch('pickups?id=eq.' + id + '&limit=1'))[0] || null;
  return loadLocal().pickups.find((p) => p.id === id && owns(user,p)) || null;
}

// ============================================================================
// Main Router
// ============================================================================
// The authenticated REST API always uses the signed-in user's token.
// Never store remote access tokens in the v2 contacts database.
const endpoint = () => CONFIG.SUPABASE_URL.trim().replace(/\/+$/, '');
async function remote(path, { method = 'GET', body, token, prefer } = {}) {
  check(globalThis.navigator?.onLine !== false, 'Internet uzildi. Bulutli hisob uchun tarmoqqa ulaning.', 503);
  const base = endpoint();
  check(/^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(base) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base),
    'Supabase manzilini tekshiring. HTTPS zarur.');
  const key = CONFIG.SUPABASE_ANON_KEY.trim();
  check(!key.startsWith('sb_secret_'), 'Faqat ochiq Supabase kalitini kiriting.');
  const headers = { apikey:key, 'Content-Type':'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (prefer) headers.Prefer = prefer;
  const timer = new AbortController();
  const guard = setTimeout(() => timer.abort(), method === 'GET' ? 8000 : 18000);
  try {
    const res = await fetch(base + '/' + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal:timer.signal, cache:'no-store', redirect:'error',
    });
    const raw = await res.text();
    const data = raw ? JSON.parse(raw) : null;
    if (res.ok) return data;
    if (path.startsWith('auth/')) {
      if (res.status === 429) throw fail(429, 'Juda ko‘p so‘rov yuborildi. Keyinroq qayta urinib ko‘ring.');
      if (path.includes('grant_type=password')) throw fail(400, 'Email yoki parol noto‘g‘ri yoki email hali tasdiqlanmagan.');
      if (path.includes('refresh_token')) throw fail(401, 'Sessiya tugadi. Qayta kiring.');
      throw fail(res.status, 'Hisobni tasdiqlab bo‘lmadi. Email, parol va Supabase Auth sozlamalarini tekshiring.');
    }
    const errorText = data?.code === 'P0001' ? data.message :
      res.status === 401 ? 'Sessiya tugadi. Qayta kiring.' :
      res.status === 409 ? 'Yozuv allaqachon mavjud. Sahifani yangilang.' :
      'Bulutli bazaga murojaat amalga oshmadi. SQL sxema va ruxsatlarni tekshiring.';
    throw fail(res.status, errorText);
  } catch (e) {
    if (e.status) throw e;
    throw fail(503,'Supabase bilan aloqa uzildi. Qayta yuborishdan oldin ma’lumotlarni yangilang.');
  } finally { clearTimeout(guard); }
}
function credentials(data) {
  check(data?.access_token && data?.refresh_token, 'Emailga yuborilgan havolani tasdiqlang. Keyin hisobga kiring.');
  return { cloud:true, base:endpoint(), token:data.access_token, refresh:data.refresh_token,
    expires:Date.now() + Number(data.expires_in || 3600) * 1000 };
}
async function sbFetch(path, options={}) {
  const active = getSession();
  check(active?.cloud && active.base === endpoint() && active.token, 'Hisobga qayta kiring.', 401);
  return remote('rest/v1/' + path, { ...options, token:active.token });
}
const commit = (kind, payload) =>
  sbFetch('rpc/lp_commit', { method:'POST', body:{kind, payload} });
async function sbList(path) {
  const result = [];
  while (true) {
    const rows = await sbFetch(path + '&limit=100&offset=' + result.length);
    result.push(...rows);
    if (rows.length < 100) return result;
  }
}
async function startRemote(body, signup) {
  const email = validEmail(body.email);
  const password = signup ? validPassword(body.password) : body.password;
  const session = credentials(await remote(signup ? 'auth/v1/signup' : 'auth/v1/token?grant_type=password', {
    method:'POST', body:{ email,password, ...(signup ? {data:{lp:validContact(body)}} : {}) },
  }));
  const profile = await remote('rest/v1/rpc/lp_profile', {method:'POST', body:{}, token:session.token});
  const sess = setSession(profile.id, session);
  return {user:publicUser({...profile,cloud:true}), csrf:sess.csrf};
}

// One serialized read/modify/write transaction per tab. Web Locks also prevent
// old localStorage snapshots from overwriting writes in a second tab.
let queue = Promise.resolve();
export function request(url, options = {}) {
  openStorage();
  const run = () => route(url, options);
  const next = queue.then(() => !temporary && globalThis.navigator?.locks?.request ?
    navigator.locks.request(STORAGE_KEY, run) : run());
  queue = next.catch(() => {});
  return next;
}
async function route(url, options) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ?? {};
  let sess = getSession();
  if (sess?.cloud && (!useSupabase() || sess.base !== endpoint())) {
    clearSession();
    sess = null;
  }
  if (method === 'POST' && url === '/auth/logout') {
    clearSession();
    if (sess?.cloud) {
      // A disconnected browser must still drop its copy of the session.
      try { await remote('auth/v1/logout?scope=local', {method:'POST', token:sess.token}); }
      catch { return {ok:true, localOnly:true}; }
    }
    return {ok:true};
  }
  if (useSupabase() && method === 'POST' && ['/auth/login','/auth/register'].includes(url)) {
    return startRemote(body, url === '/auth/register');
  }
  let user;
  if (sess?.cloud && url !== '/auth/guest') {
    try {
      if (sess.expires < Date.now() + 60000) {
        const data = await remote('auth/v1/token?grant_type=refresh_token', {
          method:'POST', body:{refresh_token:sess.refresh},
        });
        sess = setSession(sess.userId,credentials(data));
      }
      const [account] = await sbFetch('users?select=id,role,name,person,phone,email,address,x,y&limit=1');
      check(account && account.id === sess.userId, 'Sessiya tugadi. Qayta kiring.', 401);
      user = {...account,cloud:true};
    } catch (e) {
      if (e.status === 401) clearSession();
      if (url !== '/auth/session' || e.status !== 401) throw e;
    }
  }
  if (!user) {
    const db = ensureSeeded();
    const guest = db.users.find((u) => u.guest && u.role === 'company');
    user = !sess?.cloud && db.users.find((u) => u.id === sess?.userId);
    if (!user || url === '/auth/guest') {
      user = guest;
      sess = setSession(user.id);
    }
    if (user.role === 'operator') {
      const company = db.users.find((u) => u.role === 'company' && u.id === sess.ownerId);
      user = {...user,ownerId:company?.id || guest.id};
    }
    if (method === 'POST' && url === '/auth/switch-role') {
      check(['company','operator'].includes(body.role), 'Rejimni tanlang.');
      const ownerId = user.ownerId || user.id;
      user = body.role === 'operator' ? db.users.find((u) => u.role === 'operator' && u.guest) :
        db.users.find((u) => u.role === 'company' && u.id === ownerId);
      check(user, 'Hisob topilmadi.', 404);
      sess = setSession(user.id, {ownerId});
      return {user:publicUser(user), csrf:sess.csrf};
    }
    if (method === 'POST' && url === '/auth/register') {
      check(!temporary,'Mahalliy hisob yaratish uchun brauzerda sayt ma’lumotlarini saqlashga ruxsat bering.');
      const contact = validContact(body);
      const mail = validEmail(body.email);
      const pw = validPassword(body.password);
      check(!db.users.some((u) => u.email === mail), 'Bu email ro‘yxatdan o‘tgan. Hisobingizga kiring.', 409);
      const now = new Date().toISOString();
      const created = {id:++db.seq.users, role:'company', ...contact, email:mail,
        password_hash:await hashPassword(pw), created_at:now, updated_at:now};
      db.users.push(created);
      // Keep the current guest's submissions on registration. Examples stay with the guest.
      if (user.id === guest.id) {
        const ids = new Set();
        for (const p of db.pickups) {
          if (!p.demo && p.user_id === guest.id) {
            p.user_id = created.id;
            ids.add(p.id);
          }
        }
        for (const m of db.pickup_messages) {
          if (ids.has(m.pickup_id) && m.sender_id === guest.id) m.sender_id = created.id;
        }
      }
      saveLocal(db);
      sess = setSession(created.id);
      return {user:publicUser(created),csrf:sess.csrf};
    }
    if (method === 'POST' && url === '/auth/login') {
      const mail = validEmail(body.email);
      const found = db.users.find((u) => !u.guest && u.email === mail);
      if (!found || !(await verifyPassword(body.password,found.password_hash))) {
        throw fail(401,'Email yoki parol noto‘g‘ri.');
      }
      if (found.password_hash.startsWith('sha256:')) {
        found.password_hash = await hashPassword(body.password);
        saveLocal(db);
      }
      sess = setSession(found.id);
      return {user:publicUser(found),csrf:sess.csrf};
    }
  }
  if ((method === 'GET' && url === '/auth/session') || (method === 'POST' && url === '/auth/guest')) {
    return {user:publicUser(user),csrf:sess.csrf};
  }
  if (method === 'POST' && url === '/auth/switch-role') {
    throw fail(403, 'Bulutli rejimda vakolatni administrator belgilaydi.');
  }
  const isOp = user.role === 'operator';
  const requireRole = (needsOperator) => check(isOp === needsOperator, 'Bu amal uchun ruxsat yo‘q.', 403);

  if (method === 'PATCH' && url === '/auth/profile') {
    check(!(user.guest && isOp),'Sinov operatorining profilini tahrirlab bo‘lmaydi.',403);
    const contact = validContact(body);
    if (user.cloud) {
      await commit('profile', contact);
    } else {
      const db = loadLocal();
      Object.assign(db.users.find((u) => u.id === user.id), contact, {updated_at:new Date().toISOString()});
      saveLocal(db);
    }
    return { user: publicUser({...user,...contact}) };
  }

  if (method === 'PATCH' && url === '/auth/password') {
    check(!user.guest,'Parol uchun hisob yarating.',403);
    check(body.current !== body.password,'Yangi parol amaldagi paroldan farq qilishi kerak.');
    const password = validPassword(body.password);
    if (user.cloud) {
      const fresh = await remote('auth/v1/token?grant_type=password',
        {method:'POST',body:{email:user.email,password:body.current}});
      check(fresh.access_token,'Amaldagi parol noto‘g‘ri.');
      await remote('auth/v1/user',{method:'PUT',token:fresh.access_token,body:{password}});
      sess = setSession(user.id, credentials(fresh));
    } else {
      check(await verifyPassword(body.current,user.password_hash),'Amaldagi parol noto‘g‘ri.');
      const db = loadLocal();
      Object.assign(db.users.find((u) => u.id === user.id), {
        password_hash:await hashPassword(password),updated_at:new Date().toISOString(),
      });
      saveLocal(db);
      sess = setSession(user.id);
    }
    return { user: publicUser(user), csrf: sess.csrf };
  }

  // --- TELEGRAM SETTINGS ---
  if (url === '/telegram' || url === '/telegram/link') {
    requireRole(false);
    if (method === 'GET' && url === '/telegram') {
      let lead = 30;
      if (user.cloud) {
        const rows = await sbFetch(`telegram_links?select=lead&user_id=eq.${user.id}&limit=1`);
        if (rows[0]) lead = rows[0].lead;
      } else {
        const row = loadLocal().telegram_links.find((t) => t.user_id === user.id);
        if (row) lead = row.lead;
      }
      return { enabled: false, linked: false, lead };
    }
    if (method === 'PATCH' && url === '/telegram') {
      const lead = body.lead;
      check([15, 30, 60].includes(lead), '15, 30 yoki 60 daqiqani tanlang.');
      if (user.cloud) {
        await commit('telegram', {lead});
      } else {
        const db = loadLocal();
        const existing = db.telegram_links.find((t) => t.user_id === user.id);
        if (existing) existing.lead = lead;
        else db.telegram_links.push({ user_id: user.id, lead });
        saveLocal(db);
      }
      return { enabled: false, linked: false, lead };
    }
    if (method === 'POST' && url === '/telegram/link') {
      throw fail(503, 'Telegram bot faqat alohida serverda ishlaydi.');
    }
    if (method === 'DELETE' && url === '/telegram') {
      return { enabled: false, linked: false, lead: 30 };
    }
  }

  // --- PICKUPS ---
  if (method === 'GET' && url === '/pickups') {
    return { rows: await listPickupsFor(user) };
  }

  const singleMatch = /^\/pickups\/(\d+)$/.exec(url);
  if (method === 'GET' && singleMatch) {
    const id = validNumber(singleMatch[1], 2147483647, true, 1);
    const [row] = await listPickupsFor(user, id);
    return { row };
  }

  if (method === 'POST' && url === '/pickups') {
    requireRole(false);
    const { unit, pu } = body;
    const { d, slot } = validWindow(body);
    check(['kg', 'tonna', 'qop'].includes(unit), 'Miqdor birligini tanlang.');
    check(typeof pu === 'boolean', 'Poliuretan tarkibini belgilang.');
    const q = validNumber(body.q, 99999999, unit === 'qop', unit === 'qop' ? 1 : 0.001);
    const type = validNumber(body.type, 4, true, 0);
    const address = str(body.address, 'Manzil', 3, 240);
    const contact = validContact({
      name:body.name ?? user.name, person:body.person ?? user.person, phone:body.phone ?? user.phone,
      address, xy:body.xy,
    });
    const [x, y] = validPoint(body.xy === undefined && address === user.address ? (user.x == null ? null : [user.x, user.y]) : body.xy);
    const note = cleanText(body.note, 500);
    const photo = validImage(body.photo);
    const now = new Date().toISOString();
    const initialMsg = `Ariza yuborildi. Qulay vaqt — ${d}, ${slot}.${pu ? '' : ' Tarkibni aniqlash kerak.'}`;
    let id;

    if (user.cloud) {
      id = await commit('create', { ...contact, address, x, y, material:type, pu,
        quantity:q, unit, requested_day:d, slot, note, photo, text:initialMsg });
      // A confirmed RPC transaction is already durable. The wizard refreshes
      // its list separately so a subsequent read failure cannot cause resubmission.
      return {row:{id,type,q,unit}};
    } else {
      const db = loadLocal();
      id = ++db.seq.pickups;
      db.pickups.push({
        id,
        user_id: user.id,
        company_name: contact.name,
        contact_name: contact.person,
        phone: contact.phone,
        address,
        x,
        y,
        material: type,
        pu,
        quantity: q,
        unit,
        sack_kg: null,
        requested_day: d,
        slot,
        note,
        photo,
        status: 'waiting',
        scheduled_at: null,
        scheduled_until: null,
        actual_kg: null,
        completed_at: null,
        completed_by: null,
        company_unread: false,
        operator_unread: true,
        created_at: now,
        updated_at: now,
      });
      db.pickup_messages.push({
        id: ++db.seq.pickup_messages,
        pickup_id: id,
        sender_id: user.id,
        is_operator: false,
        action: 'create',
        body: initialMsg,
        created_at: now,
      });
      saveLocal(db);
    }
    const [row] = await listPickupsFor(user, id);
    return { row };
  }

  const actionMatch = /^\/pickups\/(\d+)\/action$/.exec(url);
  if (method === 'POST' && actionMatch) {
    const id = validNumber(actionMatch[1], 2147483647, true, 1);
    const current = await getRawPickup(user, id);
    check(current, 'Ariza topilmadi.', 404);
    const conflict = 'Ariza holati o‘zgargan. Ma’lumotlarni yangilang.';
    const currentRev = String(current.updated_at || current.created_at || '');
    if (body.revision !== undefined) check(body.revision === currentRev, conflict, 409);

    if (body.action === 'read') {
      const patch = isOp ? { operator_unread: false } : { company_unread: false };
      if (user.cloud) {
        await commit('action', {id, revision:currentRev, action:'read'});
      } else {
        const db = loadLocal();
        Object.assign(db.pickups.find((p) => p.id === id), patch);
        saveLocal(db);
      }
      const [row] = await listPickupsFor(user, id);
      return { row };
    }

    check(!['done', 'cancelled'].includes(current.status), 'Yopilgan arizani o‘zgartirib bo‘lmaydi.', 409);
    const allowed = (...states) => check(states.includes(current.status), conflict, 409);
    const patch = {};
    let text;
    const now = new Date(Math.max(Date.now(), Date.parse(currentRev) + 1)).toISOString();

    switch (body.action) {
      case 'propose': {
        requireRole(true);
        allowed('waiting', 'proposed', 'agreed');
        check(current.pu, 'Avval poliuretan borligini aniqlashtiring.', 409);
        const [start, end] = validProposal(body);
        Object.assign(patch, { status: 'proposed', scheduled_at: start, scheduled_until: end });
        text = `${body.d}, ${body.from}–${body.to} oralig‘ida bepul olib ketamiz. Vaqt sizga qulaymi? ${cleanText(body.text, 800)}`.trim();
        break;
      }
      case 'agree': {
        requireRole(false);
        allowed('proposed');
        check(new Date(current.scheduled_until).getTime() > Date.now(), 'Taklif muddati o‘tgan. Boshqa vaqt so‘rang.', 409);
        patch.status = 'agreed';
        text = 'Vaqtni tasdiqladik.';
        break;
      }
      case 'reschedule': {
        requireRole(false);
        allowed('proposed', 'agreed');
        const { d, slot } = validWindow(body);
        Object.assign(patch, { status: 'waiting', requested_day: d, slot, scheduled_at: null, scheduled_until: null });
        text = `Boshqa vaqtni so‘raymiz — ${d}, ${slot}.`;
        break;
      }
      case 'clarify':
        requireRole(true);
        allowed('waiting');
        patch.status = 'clarify';
        text = cleanText(body.text, 800, true);
        break;
      case 'reply':
        requireRole(false);
        allowed('clarify');
        patch.status = 'waiting';
        if (body.verified === true) patch.pu = true;
        text = cleanText(body.text, 800, true);
        if (patch.pu && !current.pu) text += ' Poliuretan tarkibi tasdiqlandi.';
        break;
      case 'message':
        text = cleanText(body.text, 800, true);
        break;
      case 'cancel':
        Object.assign(patch, { status: 'cancelled', scheduled_at: null, scheduled_until: null });
        text = (isOp ? 'Ariza rad etildi. ' : 'Ariza bekor qilindi. ') + cleanText(body.text, 800, true);
        break;
      case 'pin': {
        check(Object.hasOwn(body, 'xy'), 'Xaritada nuqtani belgilang.');
        const [px, py] = validPoint(body.xy);
        patch.x = px;
        patch.y = py;
        text = px === null ? 'Xarita belgisi olib tashlandi.' : 'Olib ketish joyi xaritada yangilandi.';
        break;
      }
      case 'weigh':
        requireRole(true);
        check(current.unit === 'qop', 'Vazn faqat qoplar uchun kiritiladi.');
        patch.sack_kg = validNumber(body.weight);
        text = `Qoplarning taxminiy umumiy vazni ${patch.sack_kg} kg.`;
        break;
      case 'complete':
        requireRole(true);
        allowed('agreed');
        patch.status = 'done';
        patch.actual_kg = validNumber(body.actual);
        patch.completed_by = user.id;
        patch.completed_at = now;
        patch.costs = validateCosts(body.costs);
        totals({costs:patch.costs, actual:patch.actual_kg});
        patch.operator_info = operatorInfo(user);
        text = `Yuk olib ketildi. Haqiqiy vazn ${patch.actual_kg} kg. Xizmat bepul.`;
        break;
      default:
        throw fail(400, 'Amalni tekshiring.');
    }

    patch.company_unread = isOp;
    patch.operator_unread = !isOp;
    patch.updated_at = now;

    if (user.cloud) {
      await commit('action',{id, revision:currentRev, action:body.action, patch, text});
      try { return {row:(await listPickupsFor(user,id))[0]}; }
      catch { return {row:null, committed:true}; }
    } else {
      const db = loadLocal();
      const target = db.pickups.find((p) => p.id === id);
      Object.assign(target, patch);
      if (patch.status === 'done') {
        const yr = tashkentDay(now).slice(0, 4);
        db.receipts.push({ pickup_id: id, number: `LP-${id}/${yr}`, issued_at: now });
      }
      db.pickup_messages.push({
        id: ++db.seq.pickup_messages,
        pickup_id: id,
        sender_id: user.id,
        is_operator: isOp,
        action: body.action,
        body: text,
        created_at: now,
      });
      saveLocal(db);
    }
    const [row] = await listPickupsFor(user, id);
    return { row };
  }

  // --- TRIPS ---
  async function computeDispatch({ d, capacity }) {
    validDay(d);
    const limit = validNumber(capacity, 100000, true, 1);
    const dayStart = Date.parse(d + 'T00:00:00+05:00');
    const dayEnd = dayStart + 86400000;
    let pickups;
    if (user.cloud) {
      pickups = await sbList('pickups?status=eq.agreed&order=id.asc&select=' + summaryFields);
    } else {
      pickups = loadLocal().pickups.filter((p) => shownForTrip(user,p) && p.status === 'agreed').sort((a, b) => a.id - b.id);
    }
    const rows = pickups
      .filter((p) => {
        if (!p.scheduled_at) return false;
        const ts = Date.parse(p.scheduled_at);
        return ts >= dayStart && ts < dayEnd;
      })
      .map((p) => ({
        id: p.id,
        point: p.x != null ? [Number(p.x), Number(p.y)] : null,
        from: tashkentHm(p.scheduled_at),
        to: tashkentHm(p.scheduled_until),
        kg: p.unit === 'qop' ? (p.sack_kg == null ? null : Number(p.sack_kg)) : Number(p.quantity) * (p.unit === 'tonna' ? 1000 : 1),
        _raw: p,
      }));
    const earliest = d === todayTashkent() ? Math.ceil(((Date.now() + 18000000) % 86400000) / 60000) : 0;
    const plan = await planTrips(rows, limit, earliest);
    return { rows, plan, limit };
  }

  if (method === 'POST' && url === '/trips/plan') {
    requireRole(true);
    const { plan } = await computeDispatch(body);
    return plan;
  }

  if (method === 'POST' && url === '/trips') {
    requireRole(true);
    const index = validNumber(body.index, 2147483647, true, 0);
    const { rows, plan, limit } = await computeDispatch(body);
    const trip = plan.trips[index];
    const stale = 'Reys o‘zgargan. Qayta hisoblang.';
    check(trip, stale, 409);
    const ids = trip.steps.map((s) => s.id);
    if (body.ids !== undefined) check(JSON.stringify(ids) === JSON.stringify(body.ids), stale, 409);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const stops = trip.steps.map((s) => {
      const r = byId.get(s.id);
      return { id: r.id, point: r.point, from: r.from, to: r.to, kg: r.kg, eta: s.arrive, _raw: r._raw };
    });
    const fingerprint = await sha256(JSON.stringify([body.d, limit, plan.depot, stops.map(({ _raw, ...s }) => s)]));

    if (user.cloud) {
      return commit('trip', {day:body.d, capacity:limit, kg:trip.kg, km:trip.km,
        departure:trip.start, arrival:trip.end, fingerprint,
        stops:stops.map(({id,eta,_raw}) => ({id,eta,revision:_raw.updated_at}))});
    }

    const db = loadLocal();
    const existing = db.trips.find((t) => t.fingerprint === fingerprint);
    if (existing) return { id: existing.id, existed: true };
    const id = ++db.seq.trips;
    db.trips.push({
      id,
      operator_id: user.id,
      day: body.d,
      capacity: limit,
      kg: trip.kg,
      km: trip.km,
      departure: trip.start,
      arrival: trip.end,
      fingerprint,
      created_at: new Date().toISOString(),
    });
    stops.forEach((s, i) => {
      db.trip_stops.push({
        trip_id: id,
        pickup_id: s.id,
        position: i + 1,
        eta: s.eta,
        x: s._raw.x,
        y: s._raw.y,
        kg: s.kg,
        starts_at: s._raw.scheduled_at,
        ends_at: s._raw.scheduled_until,
      });
    });
    saveLocal(db);
    return { id, existed: false };
  }

  if (method === 'GET' && url === '/trips') {
    requireRole(true);
    let trips, stops, pickups;
    if (user.cloud) {
      [trips, stops, pickups] = await Promise.all([
        sbList('trips?order=id.desc'),
        sbList('trip_stops?order=trip_id.asc,position.asc'),
        sbList('pickups?order=id.asc&select=' + summaryFields),
      ]);
    } else {
      const db = loadLocal();
      pickups = db.pickups.filter((p) => shownForTrip(user,p));
      const visible = new Set(pickups.map((p) => p.id));
      stops = db.trip_stops;
      trips = db.trips.filter((t) => {
        const points = stops.filter((s) => s.trip_id === t.id);
        return points.length && points.every((s) => visible.has(s.pickup_id));
      }).sort((a,b) => b.id - a.id);
    }
    const pMap = new Map(pickups.map((p) => [p.id, p]));
    const fmtEta = (eta) => String(Math.floor((eta % 1440) / 60)).padStart(2, '0') + ':' + String(eta % 60).padStart(2, '0');
    return {
      trips: trips.map((t) => {
        const tStops = stops.filter((s) => s.trip_id === t.id).sort((a, b) => a.position - b.position);
        let changed = false;
        const rows = tStops.map((s) => {
          const p = pMap.get(s.pickup_id);
          if (
            !p ||
            !['done', 'agreed'].includes(p.status) ||
            Number(p.x) !== Number(s.x) ||
            Number(p.y) !== Number(s.y) ||
            p.scheduled_at !== s.starts_at ||
            p.scheduled_until !== s.ends_at ||
            (p.unit === 'qop' && Number(p.sack_kg) !== Number(s.kg))
          ) {
            changed = true;
          }
          return {
            id: s.pickup_id,
            name: p?.company_name || '—',
            address: p?.address || '—',
            time: fmtEta(s.eta),
            status: p?.status || 'cancelled',
            kg: Number(s.kg),
          };
        });
        return {
          id: t.id,
          d: String(t.day).slice(0, 10),
          kg: Number(t.kg),
          km: Number(t.km),
          capacity: Number(t.capacity),
          start: Number(t.departure),
          end: Number(t.arrival),
          changed,
          rows,
        };
      }),
    };
  }

  throw fail(404, 'Sahifa topilmadi.');
}
