// Keep receipt totals identical in the form, dashboard, CSV and PDF.
// A blank amount means "unknown". Only an explicit zero means "free".
const units = ['kg', 'tonna', 'qop', 'dona', 'litr', 'm'];
const maxItems = 30;
const fmt = (n) => Number(n).toLocaleString('fr-FR', {maximumFractionDigits: 3}).replace(/[\u202f\u00a0]/g, ' ');
const money = (n) => n == null ? 'Kiritilmagan' : fmt(n) + ' so‘m';
const moneyValue = (n) => {
  if (n == null) return null;
  if (!Number.isInteger(n) || n < 0 || n > 1e9)
    throw Error('Narx va xarajatlarni 0 dan 1 000 000 000 gacha butun so‘mda kiriting.');
  return n;
};

export function validateCosts(v) {
  if (v == null) return null;
  if (!Array.isArray(v.items) || v.items.length > maxItems || typeof v.estimated !== 'boolean')
    throw Error('Materiallar ro‘yxati va narx turini tekshiring.');
  if (typeof v.work !== 'string' || !v.work.trim() || v.work.length > 500)
    throw Error('Bajarilgan ishlarni yozing (500 belgigacha).');
  if (typeof v.note !== 'string' || v.note.length > 800) throw Error('Izoh 800 belgidan oshmasin.');
  const items = v.items.map((i) => {
    if (typeof i?.name !== 'string' || !i.name.trim() || i.name.length > 80)
      throw Error('Har bir material nomini yozing (80 belgigacha).');
    if (!units.includes(i.unit) || !Number.isFinite(i.qty) || i.qty <= 0 || i.qty >= 1e6 ||
        Number(i.qty.toFixed(3)) !== i.qty || (['dona', 'qop'].includes(i.unit) && !Number.isInteger(i.qty)))
      throw Error('Miqdorni 0,001 dan 999 999,999 gacha kiriting. Dona va qop butun son bo‘lishi kerak.');
    return {name: i.name.trim(), qty: i.qty, unit: i.unit, price: moneyValue(i.price)};
  });
  return {price: moneyValue(v.price), extra: moneyValue(v.extra), estimated: v.estimated,
    work: v.work.trim(), note: v.note.trim(), items};
}

// Round each product to whole UZS using integer thousandths before addition.
function product(qty, price) {
  if (price == null || !Number.isFinite(qty) || qty <= 0) return null;
  const sum = (BigInt(Math.round(qty * 1000)) * BigInt(price) + 500n) / 1000n;
  if (sum > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('Hisob summasi juda katta. Miqdor va narxni tekshiring.');
  return Number(sum);
}

export function totals(r) {
  const c = r.costs;
  const lines = [{qty: Number(r.actual), unit: 'kg', price: c?.price ?? null}, ...(c?.items ?? [])]
    .map((item) => ({...item, amount: product(item.qty, item.price)}));
  const extra = c?.extra ?? null;
  const subtotal = lines.some((l) => l.amount == null) ? null : lines.reduce((n, l) => n + l.amount, 0);
  const total = subtotal == null || extra == null ? null : subtotal + extra;
  if (subtotal != null && !Number.isSafeInteger(subtotal + (extra ?? 0)))
    throw Error('Hisob summasi juda katta. Materiallar miqdori va narxni tekshiring.');
  return {lines, subtotal, extra, total, estimated: c?.estimated === true};
}

// Render plain strings for PDF; receipt preview escapes these at the markup boundary.
export function costSummary(r, type) {
  const t = totals(r);
  return {
    items: t.lines.map((i, idx) => [idx === 0 ? type : i.name, fmt(i.qty) + ' ' + i.unit,
      i.price == null ? '—' : fmt(i.price), i.amount == null ? '—' : fmt(i.amount)]),
    kind: t.estimated ? 'Taxminiy narxlar' : t.total == null ? 'Hisob to‘liq emas' : 'Qayd etilgan narxlar',
    summary: [
      ['Materiallar qiymati', money(t.subtotal)],
      ['Qo‘shimcha xarajatlar', money(t.extra)],
      [t.estimated ? 'Taxminiy jami' : 'Yakuniy hisob', t.total == null ? 'Hisoblash uchun ma’lumot yetarli emas' : money(t.total)],
    ],
    info: [
      ...(t.total == null ? ['Ko‘rsatilmagan qiymatlar nol deb hisoblanmadi.'] : []),
      ...(t.estimated ? ['Narxlar taxminiy. Yakuniy summa tasdiqlanmagan.'] : []),
    ].join(' '),
  };
}

const priceField = (label, name) => `<label>${label}
  <input type="text" name="${name}" inputmode="numeric" maxlength="10" placeholder="Noma’lum"></label>`;
export function costFields() {
  return `<section class="lp-costs">
    <label>Bajarilgan ishlar<textarea name="work" rows="2" required maxlength="500">Poliuretanli qirqimlar qabul qilindi va olib ketildi.</textarea></label>
    <h3>Materiallar hisobi</h3>
    <p class="pk-dim">Olib ketish bepul. Noma’lum summani bo‘sh qoldiring. Xarajat bo‘lmasa, 0 kiriting.</p>
    <div class="pk-pair">
      ${priceField('Qirqim narxi (so‘m/kg)', 'price')}
      ${priceField('Qo‘shimcha xarajat (so‘m)', 'extra')}
    </div>
    <div class="lp-lines"></div>
    <button type="button" class="btn secondary small" data-add-item>+ Ishlatilgan material qo‘shish</button>
    <label class="pk-check"><input type="checkbox" name="estimated"><span>Narxlar taxminiy</span></label>
    <output class="pk-confirm" aria-live="polite"></output>
    <label>Operator izohi (ixtiyoriy)<textarea name="costNote" rows="2" maxlength="800"></textarea></label>
  </section>`;
}

export function readCosts(form) {
  const field = (name, parent = form) => parent.querySelector('[name="' + name + '"]').value.trim();
  const price = (value) => value === '' ? null : /^\d+$/.test(value) ? Number(value) : NaN;
  const items = Array.from(form.querySelectorAll('.lp-item'), (el) => {
    const value = field('itemQty', el);
    return {name: field('itemName', el), unit: field('itemUnit', el), price: price(field('itemPrice', el)),
      qty: /^\d+([.,]\d{1,3})?$/.test(value) ? Number(value.replace(',', '.')) : NaN};
  });
  const costs = validateCosts({items, price: price(field('price')), extra: price(field('extra')),
    estimated: form.elements.estimated.checked, work: field('work'), note: field('costNote')});
  totals({costs, actual: Number(field('actual').replace(',', '.'))});
  return costs;
}

export function bindCosts(form) {
  const lines = form.querySelector('.lp-lines');
  const add = form.querySelector('[data-add-item]');
  const out = form.querySelector('.lp-costs output');
  function update() {
    try {
      const costs = readCosts(form);
      const actual = Number(form.elements.actual.value.replace(',', '.'));
      const {total, estimated} = totals({costs, actual});
      out.textContent = total == null ? 'Jami summani hisoblash uchun vazn, narx va xarajatni kiriting.'
        : (estimated ? 'Taxminiy jami ' : 'Yakuniy hisob ') + money(total);
    } catch (e) {
      out.textContent = e.message;
    }
  }
  add.onclick = () => {
    if (lines.children.length >= maxItems) return;
    const item = document.createElement('div');
    item.className = 'lp-item';
    item.innerHTML = `<label>Material nomi<input name="itemName" required maxlength="80"></label>
      <div class="pk-pair">
        <label>Miqdor<input name="itemQty" inputmode="decimal" maxlength="10" required></label>
        <label>Birlik<select name="itemUnit">${units.map(u => '<option>' + u + '</option>').join('')}</select></label>
      </div>
      ${priceField('Birlik narxi (so‘m)', 'itemPrice')}
      <button type="button" class="btn small ghost pk-reject">Materialni olib tashlash</button>`;
    item.querySelector('button').onclick = () => {
      item.remove();
      add.disabled = false;
      add.focus();
      update();
    };
    lines.append(item);
    add.disabled = lines.children.length >= maxItems;
    item.querySelector('input').focus();
    update();
  };
  form.addEventListener('input', update);
  update();
}
