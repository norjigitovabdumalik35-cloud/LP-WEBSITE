import {
  $, api, closeModal, coords, dateLabel, esc, fmt, icon, locator, modal, readPoint, refresh, state, toast, today,
} from './ui.js';
import { CONFIG } from './config.js';

export const materials = [
  'Sun’iy charm qirqimlari',
  'Poyabzal tagligi qirqimlari',
  'Sendvich panel qoldiqlari',
  'Porolon qirqimlari',
  'Boshqa poliuretanli qirqimlar',
];
export const periods = ['09:00–18:00', '09:00–12:00', '12:00–15:00', '15:00–18:00', '14:00–17:00'];
const stages = ['Material', 'Manzil', 'Aloqa', 'Tasdiq'];
const names = ['type', 'pu', 'q', 'unit', 'note', 'd', 'slot', 'address', 'name', 'person', 'phone'];
const draftKey = (u) => 'lp:pickup:draft:1:' + (u.cloud ? 'cloud:' + CONFIG.SUPABASE_URL + ':' : '') + u.id;
const storage = (u) => (u.guest ? sessionStorage : localStorage);
const submissions = new Set();

export function hasDraft(u = state.user) {
  try {
    return u?.role === 'company' && !!storage(u).getItem(draftKey(u));
  } catch {
    return false;
  }
}

function loadDraft(u) {
  try {
    const draft = JSON.parse(storage(u).getItem(draftKey(u)));
    if (!draft || !names.every((k) => typeof draft[k] === 'string')) return null;
    const xy = draft.xy;
    if (!Array.isArray(xy) || xy.length !== 2 ||
        !xy.every((v, i) => Number.isFinite(v) && v >= 0 && v <= (i ? 1050 : 2000))) draft.xy = null;
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/u.test(draft.photo || '') || draft.photo.length > 890000)
      draft.photo = null;
    return draft;
  } catch {
    return null;
  }
}

// Resize locally and strip the original image metadata before storage.
async function attachment(file) {
  if (!file?.size || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw Error('10 MB gacha bo‘lgan JPG, PNG yoki WebP suratni tanlang.');
  }
  const img = new Image();
  const src = URL.createObjectURL(file);
  try {
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    const k = Math.min(1200 / Math.max(img.naturalWidth, img.naturalHeight), 1);
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.83, 0.65, 0.48, 0.32]) {
      const jpeg = canvas.toDataURL('image/jpeg', quality);
      if (jpeg.length < 890000 && jpeg.startsWith('data:image/jpeg;base64,')) return jpeg;
    }
  } catch {
    throw Error('Bu suratni ochib bo‘lmadi. Boshqa surat tanlang.');
  } finally {
    URL.revokeObjectURL(src);
  }
  throw Error('Surat juda katta. Kichikroq surat tanlang.');
}

function issues(v) {
  const n = Number(v.q.replace(',', '.'));
  const fields = {};
  if (!/^[0-4]$/.test(v.type)) fields.type = 'Chiqindi turini tanlang.';
  if (!['unknown', 'yes'].includes(v.pu)) fields.pu = 'LP faqat tarkibida poliuretan bor qirqimlarni qabul qiladi.';
  if (!v.q) fields.q = 'Taxminiy miqdorni kiriting.';
  else if (!/^\d{1,10}([.,]\d{1,3})?$/.test(v.q) || n < 0.001 || n > 99999999)
    fields.q = '0,001 dan 99 999 999 gacha miqdor kiriting. Kasr qismi ko‘pi bilan 3 xonali bo‘lsin.';
  else if (v.unit === 'qop' && !Number.isInteger(n)) fields.q = 'Qoplar sonini butun son bilan kiriting.';
  if (!['kg', 'tonna', 'qop'].includes(v.unit)) fields.unit = 'O‘lchov birligini tanlang.';
  if (v.note.length > 500) fields.note = 'Izohni 500 belgigacha qisqartiring.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.d) || v.d < today()) fields.d = 'Bugun yoki keyingi sanani tanlang.';
  if (!periods.includes(v.slot) || Date.parse(v.d + 'T' + v.slot.slice(-5) + ':00+05:00') <= Date.now())
    fields.slot = 'Bu vaqt o‘tib ketdi. Keyingi vaqtni yoki boshqa sanani tanlang.';
  if (v.address.length < 3 || v.address.length > 240) fields.address = 'Olib ketish manzilini to‘liq kiriting.';
  if (v.name.length < 2 || v.name.length > 120) fields.name = 'Korxona yoki sex nomini kiriting.';
  if (v.person.length < 2 || v.person.length > 120) fields.person = 'Mas’ul shaxsning ism va familiyasini kiriting.';
  if (!/^\+?[0-9 ()-]{7,32}$/.test(v.phone) || !/^\d{7,15}$/.test(v.phone.replace(/\D/g, '')))
    fields.phone = 'Telefon raqamini tekshiring. Masalan, +998 90 123 45 67.';
  return fields;
}

const required = '<span class="wz-star" aria-hidden="true">*</span>';
const label = (text) => `<span>${text} ${required}</span>`;

function layout(xy, guest, restored) {
  return `<form id="lp-wizard" class="wz" novalidate>
    <div class="wz-rail">
      <ol aria-label="Ariza bosqichlari">${stages.map((title, i) =>
        `<li><button type="button" data-step="${i}"><b>${i + 1}</b>${title}</button></li>`
      ).join('')}</ol>
      <div class="wz-track"><span></span></div>
    </div>
    <div class="wz-scroll">
      <div class="wz-recovered" ${restored ? '' : 'hidden'}>
        <span>${icon('History', 17)} Qoralama tiklandi</span>
        <button type="button" data-reset>Yangidan boshlash</button>
      </div>
      <div class="wz-reset" hidden>Qoralamadagi ma’lumotlarni o‘chirasizmi?
        <div><button class="btn secondary small" type="button" data-keep>Bekor qilish</button>
        <button class="btn danger small" type="button" data-discard>O‘chirish</button></div>
      </div>
      <section class="wz-page" hidden>
        <header><h3 tabindex="-1">Qanday chiqindi topshirasiz?</h3>
          <p>Olib ketish bepul. ${required} belgili maydonlarni to‘ldiring.</p></header>
        <label>${label('Chiqindi turi')}<select name="type" required>
          <option value="" disabled>Qirqim turini tanlang</option>
          ${materials.map((v, i) => `<option value="${i}">${v}</option>`).join('')}
        </select></label>
        <div class="wz-qty">
          <label>${label('Taxminiy miqdor')}<input name="q" inputmode="decimal" required maxlength="14" placeholder="Masalan, 350"></label>
          <label>${label('Birlik')}<select name="unit" required><option>kg</option><option>tonna</option><option>qop</option></select></label>
        </div>
        <label>${label('Tarkibida poliuretan (PU) bormi?')}<select name="pu" required>
          <option value="unknown">Aniqlashtirish kerak</option>
          <option value="yes">Ha, bor</option><option value="no">Yo‘q</option>
        </select></label>
        <label>Izoh <textarea name="note" rows="2" maxlength="500" placeholder="Masalan, 8 ta qop. 2-darvozadan kiriladi."></textarea></label>
        <div class="wz-upload">
          <label class="wz-file">
            <input type="file" name="image" accept="image/jpeg,image/png,image/webp">
            <span>${icon('ImagePlus', 22)}</span>
            <span><strong>Surat qo‘shish</strong><small>JPG, PNG yoki WebP • 10 MB gacha</small></span>
          </label>
          <div class="wz-photo" hidden>
            <img alt="Yuklangan qirqim surati" width="60" height="54">
            <span>Surat biriktirildi</span>
            <button type="button" aria-label="Suratni o‘chirish" data-clear-image>${icon('Trash2',19)}</button>
          </div>
        </div>
      </section>
      <section class="wz-page" hidden>
        <header><h3 tabindex="-1">Yukni qayerdan olib ketamiz?</h3>
          <p>Qulay vaqtni Toshkent vaqti bo‘yicha tanlang. Operator siz bilan bog‘lanib, vaqtni kelishadi.</p></header>
        <div class="wz-pair">
          <label>${label('Qulay sana')}<input type="date" name="d" required min="${today()}"></label>
          <label>${label('Qulay vaqt')}<select name="slot" required>${periods.map((t) => `<option>${t}</option>`).join('')}</select></label>
        </div>
        <label>${label('Olib ketish manzili')}<input name="address" autocomplete="street-address" required minlength="3" maxlength="240" placeholder="Shahar, ko‘cha, bino yoki mo‘ljal"></label>
        ${locator(xy)}
        <div class="wz-pin" hidden>
          <span><strong></strong><small>Belgi manzilga mosligini tekshiring.</small></span>
          <button type="button" data-remove-pin>Nuqtani o‘chirish</button>
        </div>
      </section>
      <section class="wz-page" hidden>
        <header><h3 tabindex="-1">Kim bilan bog‘lanamiz?</h3>
          <p>Operator yukni olishdan oldin mas’ul shaxs bilan bog‘lanadi.</p></header>
        <label>${label('Korxona nomi')}<input name="name" required autocomplete="organization" minlength="2" maxlength="120" placeholder="Korxona yoki sex nomi"></label>
        <label>${label('Mas’ul shaxs')}<input name="person" required autocomplete="name" minlength="2" maxlength="120" placeholder="Ism va familiya"></label>
        <label>${label('Telefon raqami')}<input name="phone" required type="tel" autocomplete="tel" minlength="7" maxlength="32" placeholder="+998 90 123 45 67"></label>
        <div class="wz-info">${icon('Info',18)}<span>${guest ?
          'Mehmon sifatida ariza berishingiz mumkin. Qoralama shu brauzer varag‘i yopilguncha saqlanadi.' :
          'Bu yerda kiritilgan o‘zgarishlar faqat shu arizaga tegishli. Profilingiz o‘zgarmaydi.'}</span></div>
      </section>
      <section class="wz-page" hidden>
        <header><h3 tabindex="-1">Arizani tekshiring</h3>
          <p>Yuborishdan oldin manzil, telefon raqami va vaqtni tekshiring.</p></header>
        ${state.user.cloud?'':'<p class="muted">Mahalliy rejimda ariza faqat shu brauzerga saqlanadi. Uni «Operator» rejimida ko‘rib chiqishingiz mumkin.</p>'}
        <div class="wz-review"></div>
      </section>
      <div class="wz-error" role="alert" hidden></div>
    </div>
    <footer>
      <div class="wz-tools">
        <button type="button" data-save-draft>${icon('Save',17)} Qoralamani saqlash</button>
        <small role="status" aria-live="polite"></small>
      </div>
      <div class="wz-actions">
        <button class="btn secondary" type="button" data-back>${icon('ArrowLeft',17)} Ortga</button>
        <button class="btn" type="submit"></button>
      </div>
    </footer>
  </form>`;
}

function review(v) {
  const group = (i, title, data) => `<article>
    <div><h4>${title}</h4><button type="button" data-edit="${i}" aria-label="${title} bo‘limini tahrirlash">${icon('Pencil',16)} Tahrirlash</button></div>
    <dl>${data.filter(([, value]) => value).map(([key, value]) =>
       `<dt>${key}</dt><dd>${esc(value)}</dd>`).join('')}</dl>
    ${i === 0 && v.photo ? `<img alt="Qirqim surati" src="${v.photo}">` : ''}
  </article>`;
  return group(0, 'Chiqindi', [
    ['Turi', materials[v.type]],
    ['Miqdori', fmt(Number(v.q.replace(',', '.'))) + ' ' + v.unit],
    ['Poliuretan', v.pu === 'yes' ? 'Bor' : 'Aniqlashtirish kerak'],
    ['Izoh', v.note],
  ]) + group(1, 'Olib ketish', [
    ['Manzil', v.address],
    ['Koordinatalar', v.xy && coords(v.xy)],
    ['Sana va vaqt', dateLabel(v.d) + ', ' + v.slot],
  ]) + group(2, 'Aloqa', [
    ['Korxona', v.name], ['Mas’ul shaxs', v.person], ['Telefon', v.phone],
  ]);
}

function success(row, openDetail) {
  modal(state.user.cloud?'Ariza yuborildi':'Ariza saqlandi', `<div class="wz-success" role="status">
    <span>${icon('CircleCheck',38)}</span>
    <h3>LP-${esc(row.id)} raqamli ariza ${state.user.cloud?"qabul qilindi":"saqlandi"}</h3>
    <p>${materials[row.type]} · ${fmt(row.q)} ${esc(row.unit)}</p>
    ${state.user.cloud?'':'<p>Mahalliy rejimda ariza shu brauzerda qoladi. Vaqtni taklif qilish uchun «Operator» rejimiga o‘ting.</p>'}
    <p>Operator taklif qilgan vaqtni «Xabarlar» bo‘limida tasdiqlashingiz mumkin.</p>
    <div class="wz-actions">
      <button type="button" class="btn secondary" data-finish>Yopish</button>
      ${openDetail ? `<button type="button" class="btn" data-show-detail>Arizani ko‘rish ${icon('ArrowRight',17)}</button>` : ''}
    </div></div>`);
  $('[data-finish]').onclick = closeModal;
  if (openDetail) $('[data-show-detail]').onclick = () => openDetail(row.id);
  $('[data-finish]').focus();
}

export function createPickup(onSaved, openDetail) {
  const u = state.user;
  if (!u || u.role !== 'company' || $('#lp-wizard')) return;
  if (submissions.has(draftKey(u))) return toast('Ariza yuborilmoqda. Natijani kuting.');
  const draft = loadDraft(u);
  const initial = draft || {
    type: '', q: '', pu: 'unknown', unit: 'kg', note: '', d: today(1), slot: periods[0],
    address: u.address, xy: u.xy, name: u.guest && u.name === 'Mehmon' ? '' : u.name,
    person: u.person, phone: u.phone,
  };
  modal('Yangi ariza', layout(initial.xy, u.guest, !!draft));
  const dialog = $('#dialog');
  const form = $('#lp-wizard');
  const get = (s) => form.querySelector(s);
  const field = (name) => form.elements.namedItem(name);
  const steps = [...form.querySelectorAll('[data-step]')];
  const pages = [...form.querySelectorAll('.wz-page')];
  const scroll = get('.wz-scroll');
  const submit = get('[type=submit]');
  const save = get('[data-save-draft]');
  const error = get('.wz-error');
  const info = get('.wz-tools small');
  const abort = new AbortController();
  const signal = abort.signal;
  let photo = draft?.photo || null;
  let step = 0, timer, dirty = false, loadingPhoto = false, sending = false, sent = false;
  let reviewed = null;
  for (const name of names) field(name).value = initial[name] || '';
  const live = () => form.isConnected && dialog.open && state.user?.id === u.id && state.user.cloud === u.cloud;
  const read = (raw = false) => ({
    ...Object.fromEntries(names.map((key) => [key, raw ? field(key).value : field(key).value.trim()])),
    xy: readPoint(form),
    photo,
  });

  function showError(msg) {
    error.hidden = !msg;
    error.textContent = msg || '';
    if (msg) error.scrollIntoView({ block: 'nearest' });
  }

  function storeDraft(force = false) {
    clearTimeout(timer);
    if (sent || (!dirty && !force)) return;
    const wasSaved = hasDraft(u);
    try {
      storage(u).setItem(draftKey(u), JSON.stringify({ ...read(true), step }));
      dirty = false;
      info.textContent = 'Saqlandi';
      info.classList.remove('wz-bad');
      if (!wasSaved || force) document.dispatchEvent(new CustomEvent('draftchange'));
      return true;
    } catch {
      info.classList.add('wz-bad');
      info.textContent = 'Saqlanmadi';
      return false;
    }
  }
  function queueSave() {
    dirty = true;
    clearTimeout(timer);
    info.textContent = '';
    timer = setTimeout(storeDraft, 450);
  }
  function dropDraft() {
    clearTimeout(timer);
    try {
      storage(u).removeItem(draftKey(u));
      dirty = false;
      document.dispatchEvent(new CustomEvent('draftchange'));
      return true;
    } catch {
      return false;
    }
  }
  function showPhoto() {
    const box = get('.wz-photo');
    get('.wz-file').hidden = !!photo;
    box.hidden = !photo;
    if (photo) box.querySelector('img').src = photo;
    else box.querySelector('img').removeAttribute('src');
  }
  function showPin() {
    const point = readPoint(form);
    const box = get('.wz-pin');
    box.hidden = !point || get('.locator').open;
    if (point) box.querySelector('strong').textContent = coords(point);
  }
  function clearIssues() {
    form.querySelectorAll('[aria-invalid=true]').forEach((el) => {
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    });
    form.querySelectorAll('.wz-note').forEach((el) => el.remove());
    showError('');
  }
  function stageOf(name) {
    return pages.indexOf(field(name).closest('.wz-page'));
  }
  function goTo(i, focus = true) {
    step = i;
    clearIssues();
    get('.wz-reset').hidden = true;
    steps.forEach((item, n) => {
      item.disabled = n >= step;
      item.setAttribute('aria-current', n === step ? 'step' : 'false');
      item.classList.toggle('wz-done', n < step);
      item.firstElementChild.innerHTML = n < step ? icon('Check', 15) : String(n + 1);
      pages[n].hidden = n !== step;
    });
    get('.wz-track span').style.transform = `scaleX(${(step + 1) / steps.length})`;
    get('[data-back]').hidden = step === 0;
    submit.innerHTML = step === 3
      ? `Arizani yuborish ${icon('Send',17)}`
      : `${step === 2 ? 'Tekshirish' : 'Davom etish'} ${icon('ArrowRight',17)}`;
    if (step === 3) {
      reviewed = read();
      get('.wz-review').innerHTML = review(reviewed);
    }
    scroll.scrollTop = 0;
    if (focus) pages[i].querySelector('h3').focus({ preventScroll: true });
  }
  function validate() {
    const invalid = Object.entries(issues(read())).filter(([key]) => stageOf(key) <= step);
    if (!invalid.length) return true;
    const first = field(invalid[0][0]);
    goTo(stageOf(first.name), false);
    for (const [key, message] of invalid) {
      if (stageOf(key) !== step) continue;
      const control = field(key);
      const hint = document.createElement('span');
      hint.id = 'wz-error-' + key;
      hint.className = 'wz-note';
      hint.textContent = message;
      control.setAttribute('aria-invalid', 'true');
      control.setAttribute('aria-describedby', hint.id);
      control.after(hint);
    }
    first.focus({ preventScroll: true });
    first.closest('label').scrollIntoView({ block: 'nearest' });
    return false;
  }

  function onEdit(e) {
    if (e.target.form !== form || ![...names, 'point'].includes(e.target.name)) return;
    if (e.target.name === 'point') showPin();
    clearIssues();
    if (step === 3) {
      reviewed = read();
      get('.wz-review').innerHTML = review(reviewed);
    }
    queueSave();
  }
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);
  get('[data-remove-pin]').onclick = () => {
    get('[data-clearpin]').click();
    get('.locator summary').focus();
  };
  get('.locator').addEventListener('toggle', (e) => {
    showPin();
    if (e.target.open) e.target.scrollIntoView({ block: 'start' });
  });
  field('image').onchange = async (event) => {
    const file = event.target.files[0];
    if (!file || loadingPhoto) return;
    loadingPhoto = true;
    submit.disabled = save.disabled = event.target.disabled = true;
    get('.wz-file strong').textContent = 'Surat tayyorlanmoqda…';
    showError('');
    try {
      const jpeg = await attachment(file);
      if (!live()) return;
      photo = jpeg;
      showPhoto();
      queueSave();
    } catch (err) {
      if (live()) showError(err.message);
    } finally {
      event.target.value = '';
      loadingPhoto = false;
      submit.disabled = save.disabled = event.target.disabled = false;
      get('.wz-file strong').textContent = 'Surat qo‘shish';
    }
  };
  get('[data-clear-image]').onclick = () => {
    photo = null;
    showPhoto();
    queueSave();
    field('image').focus();
  };
  get('[data-reset]').onclick = () => {
    get('.wz-reset').hidden = false;
    get('[data-keep]').focus();
  };
  get('[data-keep]').onclick = () => {
    get('.wz-reset').hidden = true;
    get('[data-reset]').focus();
  };
  get('[data-discard]').onclick = () => {
    if (sending || loadingPhoto) return;
    if (!dropDraft()) return showError('Qoralamani o‘chirib bo‘lmadi.');
    abort.abort();
    form.remove();
    createPickup(onSaved, openDetail);
  };
  save.onclick = () => {
    if (sending || loadingPhoto) return;
    if (!storeDraft(true)) return showError('Qoralama saqlanmadi. Brauzer xotirasini tekshiring yoki suratni olib tashlang.');
    closeModal();
    toast(u.guest ? 'Qoralama shu brauzer varag‘i yopilguncha saqlandi.' : 'Qoralama shu qurilmada saqlandi.');
  };
  get('[data-back]').onclick = () => {
    if (!sending && step > 0) goTo(step - 1);
  };
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-step], [data-edit]');
    if (b && !sending) goTo(Number(b.dataset.step ?? b.dataset.edit));
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (sending || sent || loadingPhoto || !validate()) return;
    if (step < 3) {
      goTo(step + 1);
      queueSave();
      return;
    }
    const v = read();
    if (JSON.stringify(v) !== JSON.stringify(reviewed)) {
      goTo(3);
      showError('Ma’lumotlar o‘zgardi. Yana bir bor tekshiring.');
      return;
    }
    sending = true;
    storeDraft(true);
    showError('');
    submit.disabled = true;
    submit.classList.add('loading');
    form.inert = true;
    form.setAttribute('aria-busy', 'true');
    submissions.add(draftKey(u));
    let row;
    try {
      ({ row } = await api('/pickups', {
        method: 'POST',
        body: { ...v, type: Number(v.type), q: Number(v.q.replace(',', '.')), pu: v.pu === 'yes' },
      }));
      sent = true;
    } catch (err) {
      if (live()) showError(err.message || 'Arizani saqlashda xatolik yuz berdi.');
      else toast(err.message, 'error');
      return;
    } finally {
      submissions.delete(draftKey(u));
      sending = false;
      form.inert = false;
      form.removeAttribute('aria-busy');
      submit.disabled = false;
      submit.classList.remove('loading');
    }
    // An unsuccessful refresh must not invite a second submission.
    abort.abort();
    const cleared = dropDraft();
    if (live()) success(row, openDetail);
    else toast('Ariza yuborildi.');
    if (!cleared) toast('Ariza yuborildi, lekin qoralama o‘chmadi. Uni qayta yubormang.', 'error');
    if (state.user?.id !== u.id || state.user.cloud !== u.cloud) return;
    onSaved?.(row);
    try {
      await refresh();
    } catch {
      toast('Ariza saqlandi. Ro‘yxatni yangilash uchun sahifani qayta oching.', 'error');
    }
  };
  // Flush the last keystroke even if the user closes the modal or reloads immediately.
  window.addEventListener('pagehide', () => storeDraft(), { signal });
  dialog.addEventListener('close', () => {
    if (dialog.open && form.isConnected) return;
    abort.abort();
    if (storeDraft() === false) toast('Qoralama saqlanmadi. Brauzer xotirasini tekshiring.', 'error');
  }, { signal });
  // iOS can open its keyboard without changing the CSS viewport height.
  const viewport = window.visualViewport;
  if (viewport) {
    const fit = () => {
      const compact = window.matchMedia('(max-width: 650px), (max-height: 530px)').matches;
      const keyboard = compact && viewport.scale === 1 && viewport.height + 100 < window.innerHeight;
      dialog.style.setProperty('--wz-height', keyboard ? viewport.height + 'px' : '100dvh');
      dialog.style.setProperty('--wz-top', keyboard ? viewport.offsetTop + 'px' : '0px');
      if (keyboard && scroll.contains(document.activeElement))
        document.activeElement.scrollIntoView({ block: 'nearest' });
    };
    viewport.addEventListener('resize', fit, { signal });
    viewport.addEventListener('scroll', fit, { signal });
    fit();
  }
  showPhoto();
  showPin();
  let start = Number.isInteger(draft?.step) && draft.step >= 0 && draft.step < stages.length ? draft.step : 0;
  for (const key of Object.keys(issues(read()))) start = Math.min(start, stageOf(key));
  goTo(start);
}
