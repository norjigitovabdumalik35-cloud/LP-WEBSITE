import {
  state,
  api,
  refresh,
  go,
  esc,
  icon,
  toast,
  modal,
  closeModal,
  locator,
  readPoint,
  fmt,
  today,
  dateLabel,
} from './ui.js';

import { createPickup, hasDraft, materials, periods } from './wizard.js';
import { totals, costFields, readCosts, bindCosts, costSummary } from './billing.js';
import { coords } from './geo.js';
const symbols = ['SwatchBook', 'Footprints', 'Layers3', 'Armchair', 'Box'];
const statuses = {
  waiting: ['Ko‘rib chiqilmoqda', 'Clock3'],
  proposed: ['Vaqt taklif qilindi', 'CalendarClock'],
  agreed: ['Vaqt kelishildi', 'CalendarCheck'],
  clarify: ['Savol bor', 'MessageCircle'],
  done: ['Olib ketildi', 'CircleCheck'],
  cancelled: ['Bekor qilindi', 'CircleX'],
};
const op = () => state.user.role === 'operator';
const active = (r) => !['done', 'cancelled'].includes(r.status);
const expired = (r) =>
  r.status === 'proposed' &&
  r.proposal &&
  Date.parse(r.proposal.d + 'T' + r.proposal.to + ':00+05:00') <= Date.now();
const unread = (r) => (op() ? r.oNew : r.cNew);
const amount = (r) => `${fmt(r.q)} ${esc(r.unit)}`;
const completed = () =>
  state.rows
    .filter((r) => r.status === 'done' && r.finished && r.actual > 0)
    .sort((a, b) => b.finished.localeCompare(a.finished) || b.id - a.id);
const sum = (rows) => rows.reduce((acc, r) => acc + Math.round(Number(r.actual) * 1000), 0) / 1000;
const normalize = (s) =>
  s
    .toLowerCase()
    .replace(/['‘’ʼʻ]/g, '')
    .trim();
const post = (path, body) => api(path, { method: 'POST', body });
const badge = (r) => {
  const [text, name] = statuses[r.status];
  return `<span class="pk-status ${r.status}">${icon(name, 15)}${text}</span>`;
};
const when = (r) =>
  r.proposal
    ? `${dateLabel(r.proposal.d)}, ${esc(r.proposal.from)}–${esc(r.proposal.to)}`
    : `${dateLabel(r.d)}, ${esc(r.slot)}`;
const square = (r) => `<span class="pk-sq pk-sq-${r.type}">${icon(symbols[r.type], 22)}</span>`;
const button = (action, label, name, cls = '', id = '') =>
  `<button type="button" class="btn ${cls}" data-pk="${action}" data-id="${id}">${name ? icon(name, 18) : ''}${label}</button>`;
const warn = (text) => `<div class="pk-help">${icon('Info', 17)}<span>${text}</span></div>`;
const errMsg = (err) => err?.message || 'Amalni bajarib bo‘lmadi. Qayta urinib ko‘ring.';
const stamp = (t) => (t ? `${dateLabel(t.slice(0, 10))} · ${esc(t.slice(11, 16))}` : '');
const formId = () => document.getElementById('modalBody');
const pagerSize = 12;
let view = {};
let currentDocs = [];

// Keep filters through a background update, clear them when account or page changes.
export function renderPickups(page) {
  const key = state.user.id + '/' + state.user.role + '/' + page;
  if (view.key !== key) {
    view = { key, page, filter: 'all', query: '', index: 0, range: 'all', rate: '350000' };
  }
  const area = document.getElementById('content');
  const focus = area.querySelector('#pk-search:focus');
  const caret = focus?.selectionStart;
  currentDocs = [];
  area.innerHTML = '<div class="pk"></div>';
  const wrapper = area.firstElementChild;
  wrapper.addEventListener('click', (e) => {
    const target = e.target.closest('button[data-pk]');
    if (!target) return;
    const { pk, id } = target.dataset;
    switch (pk) {
      case 'new':
        createPickup(()=>Object.assign(view,{filter:'all',index:0,query:''}),detail);
        break;
      case 'hideDemo': {
        const control = document.querySelector('#demoToggle input');
        control.checked=false;
        control.dispatchEvent(new Event('change',{bubbles:true}));
      }
        break;
      case 'detail':
        detail(id);
        break;
      case 'reload':
        run(target, async () => {
          await refresh();
          toast('Arizalar yangilandi.');
        });
        break;
      case 'map':
      case 'trips':
      case 'profile':
      case 'list':
      case 'docs':
        go(pk);
        break;
      case 'filter':
        view.filter = id;
        view.index = 0;
        wrapper
          .querySelectorAll('[data-pk=filter]')
          .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.id === id)));
        drawList(wrapper);
        break;
      case 'clear':
        view.query = '';
        view.filter = 'all';
        view.index = 0;
        renderPickups(page);
        break;
      case 'page':
        view.index = Number(id);
        drawList(wrapper);
        wrapper.querySelector('.pk-header').scrollIntoView({ block: 'start' });
        break;
      case 'range':
        view.range = id;
        renderPickups(page);
        break;
      case 'pdf':
        downloadPdf(id, target);
        break;
      case 'csv':
        exportCsv();
        break;
      case 'receipt':
        showReceipt(state.rows.find((r) => Number(r.id) === Number(id)));
        break;
    }
  });
  if (page === 'stats') return drawReport(wrapper);
  wrapper.innerHTML = `${page === 'list' ? hero() : ''}<section class="pk-box records">${toolbar(page)}<div id="pk-list"></div></section>`;
  const field = wrapper.querySelector('#pk-search');
  field.addEventListener('input', () => {
    view.query = field.value;
    view.index = 0;
    drawList(wrapper);
  });
  if (focus) {
    field.focus({ preventScroll: true });
    if (caret != null) field.setSelectionRange(caret, caret);
  }
  drawList(wrapper);
}

const sample = r => r.demo ? '<span class="demoTag">Namuna</span>' : '';
function draftText(){
  const target=document.querySelector('[data-draft]');
  if(target)target.hidden=!hasDraft();
}
document.addEventListener('draftchange',draftText);
function hero() {
  const waiting = state.rows.filter((r) => r.status === 'waiting');
  const next = waiting.at(-1);
  const text = op()
    ? next
      ? `${waiting.length} ta ariza javob kutmoqda. Tarkibni tekshiring va korxona bilan vaqtni kelishing.`
      : 'Yuklarni manzil va vaqt bo‘yicha birlashtiring. Mashina sig‘imiga mos reys tuzing.'
    : 'Poliuretanli qirqimlarni topshirish uchun ariza bering. Olib ketish vaqtini siz bilan kelishamiz.';
  const first = op()
    ? next
      ? button('detail', 'Arizani ko‘rish', 'ClipboardList', '', next.id)
      : button('trips', 'Reys tuzish', 'Route')
    : button('new', 'Yangi ariza', 'Plus');
  return `<section class="pk-hero">
    <div class="pk-hero-content">
      <h1>${op() ? 'Yuklarni olib ketish' : 'Chiqindini <em>bepul</em> olib ketamiz'}</h1>
      <p>${text}</p>
      <div class="pk-actions">${first}${button('map', 'Xaritada ko‘rish', 'MapPin', 'secondary')}</div>
      ${op()?'':`<button class="draftHint" data-draft data-pk="new" ${hasDraft()?'':'hidden'}>${icon('Pencil',14)} Qoralamani davom ettirish</button>`}
    </div>
    <div class="pk-illustration"><img src="assets/images/truck.png" alt="LP chiqindi tashish mashinasi" fetchpriority="high" width="1761" height="694"></div>
  </section>${metrics(state.rows, false)}`;
}

function metrics(rows,report){
  const count=s=>rows.filter(r=>r.status===s).length;
  const done=rows.filter(r=>r.status==='done');
  const stats=[
    ['ClipboardList','Jami arizalar',rows.length,'total'],
    ...(report?[['Clock3','Yangi',count('waiting'),'new']]:[]),
    ['Activity',report?'Jarayonda':'Faol arizalar',rows.filter(r=>active(r)&&(!report||r.status!=='waiting')).length,'active'],
    ['CircleCheck','Yakunlangan',done.length,'done'],
    ...(report?[['CircleX','Bekor qilingan',count('cancelled'),'cancelled']]:[['Scale','Olib ketilgan',fmt(sum(done))+' <small>kg</small>','kg']])
  ];
  const examples=rows.filter(r=>r.demo).length;
  return `<section class="metrics ${report?'five':''}" aria-label="Ko‘rsatkichlar">${stats.map(([mark,label,value,tone])=>
    `<article class="metric ${tone}"><span>${icon(mark,22)}</span><div><div>${label}</div><b>${value}</b></div></article>`).join('')}</section>
    ${examples?`<div class="sampleNote">${icon('Info',14)} Ko‘rsatkichlarga ${examples} ta namuna ariza kiritilgan. <button data-pk="hideDemo">Yashirish</button></div>`:''}`;
}

function choice(action, values, selected, label) {
  return `<div class="pk-rail" role="group" aria-label="${label}">${values
    .map(
      ([k, text]) =>
        `<button type="button" data-pk="${action}" data-id="${k}" aria-pressed="${k === selected}">${text}</button>`,
    )
    .join('')}</div>`;
}

function toolbar(page) {
  const docs = page === 'docs',
    messages = page === 'messages';
  const title = docs ? 'Dalolatnomalar' : messages ? 'Xabarlar' : op() ? 'Barcha arizalar' : 'Arizalarim';
  const count = docs ? completed().length : state.rows.length;
  const desc = docs
    ? 'Har bir yakunlangan ariza uchun haqiqiy vazn qayd etiladi.'
    : messages
      ? 'Yozishmalar tegishli arizada saqlanadi.'
      : '';
  const rail = docs
    ? ''
    : choice(
        'filter',
        messages
          ? [
              ['all', 'Barchasi'],
              ['new', 'O‘qilmagan'],
              ['read','O‘qilgan'],
            ]
          : [
              ['all', 'Barchasi'],
              ['active', 'Faol'],
              ['closed', 'Yopilgan'],
            ],
        view.filter,
        'Saralash',
      );
  const tools = docs
    ? button('csv', 'CSV yuklash', 'FileSpreadsheet', 'secondary small')
    : `<button type="button" class="pk-refresh" aria-label="Arizalarni yangilash" title="Yangilash" data-pk="reload">${icon('RefreshCw', 17)}</button>`;
  return `<div class="pk-header">
    <div><div class="pk-title"><h2>${title}</h2><span class="pk-count">${count}</span></div>${desc ? `<small>${desc}</small>` : ''}</div>
    <div class="pk-tools">${rail}
      <label class="pk-search">${icon('Search', 17)}<input id="pk-search" type="search" placeholder="Qidirish…" aria-label="${title} bo‘yicha izlash" value="${esc(view.query)}"></label>
      ${tools}
    </div>
  </div>`;
}

function drawList(wrapper) {
  const docs = view.page === 'docs',
    messages = view.page === 'messages';
  const records = docs ? completed() : [...state.rows];
  if (messages) records.sort((a, b) => (b.log.at(-1)?.at || '').localeCompare(a.log.at(-1)?.at || ''));
  const query = normalize(view.query);
  const filtered = records.filter((r) => {
    if (view.filter === 'read' && unread(r)) return false;
    if (view.filter === 'new' && !unread(r)) return false;
    if (view.filter === 'active' && !active(r)) return false;
    if (view.filter === 'closed' && active(r)) return false;
    if (!query) return true;
    const extra = messages ? r.log.map((m) => m.text).join(' ') : '';
    return normalize(
      [
        materials[r.type],
        `LP-${r.id}`,
        r.profile.name,
        r.profile.address,
        amount(r),
        r.actual,
        statuses[r.status][0],
        when(r),
        r.finished && dateLabel(r.finished),
        extra,
      ].join(' '),
    ).includes(query);
  });
  if (docs) {
    currentDocs = filtered;
    wrapper.querySelector('[data-pk=csv]').disabled = !filtered.length;
  }
  const host = wrapper.querySelector('#pk-list');
  if (!filtered.length) {
    let content;
    if (records.length)
      content = empty(
        'SearchX',
        'Natija topilmadi',
        'Qidiruv yoki saralash shartlarini o‘zgartiring.',
        button('clear', 'Barchasini ko‘rish', '', 'secondary'),
      );
    else if (docs)
      content = empty(
        'FileCheck2',
        'Hozircha dalolatnoma yo‘q',
        'Yuk olib ketilib, vazni tasdiqlangach, PDF hujjatni shu yerdan olasiz.',
        button('list', 'Arizalarga o‘tish', 'ArrowRight', 'secondary'),
      );
    else if (messages)
      content = empty(
        'MessageSquareText',
        'Hozircha xabar yo‘q',
        'Ariza yuborilgach, barcha savol va javoblar shu yerda ko‘rinadi.',
        button('list', 'Arizalarga o‘tish', 'ArrowRight', 'secondary'),
      );
    else if (op())
      content = empty(
        'ClipboardList',
        'Hozircha ariza kelmadi',
        'Korxonalar yuborgan arizalar shu ro‘yxatda paydo bo‘ladi.',
      );
    else
      content = empty(
        'ClipboardList',
        'Birinchi arizangizni yuboring',
        'Qirqimlar miqdorini taxminan ko‘rsating. Aniq vazn yukni topshirganingizda qayd etiladi.',
        button('new', 'Ariza yaratish', 'Plus', 'secondary'),
      );
    host.innerHTML = content;
    return;
  }
  view.index = Math.min(view.index, Math.floor((filtered.length - 1) / pagerSize));
  const start = view.index * pagerSize;
  const shown = filtered.slice(start, start + pagerSize);
  const header =
    messages || docs
      ? ''
      : '<div class="pk-record pk-th"><span>Chiqindi turi</span><span>Miqdor</span><span>Olib ketish vaqti</span><span>Holat</span></div>';
  const pages =
    filtered.length <= pagerSize
      ? ''
      : `<div class="pk-pages pk-bar">
    <small>Jami ${filtered.length} ta · ${start + 1}–${start + shown.length}</small><div class="pk-actions">
    <button type="button" data-pk="page" data-id="${view.index - 1}" aria-label="Oldingi sahifa" ${!start ? 'disabled' : ''}>${icon('ChevronLeft', 17)}</button>
    <button type="button" data-pk="page" data-id="${view.index + 1}" aria-label="Keyingi sahifa" ${start + shown.length >= filtered.length ? 'disabled' : ''}>${icon('ChevronRight', 17)}</button>
    </div></div>`;
  host.innerHTML = header + shown.map(docs ? docRow : messages ? messageRow : pickupRow).join('') + pages;
}

const empty = (name, title, note, controls = '') =>
  `<div class="pk-empty"><span class="pk-sq">${icon(name, 25)}</span><h3>${title}</h3><p>${note}</p>${controls}</div>`;
const dot = (r) => (unread(r) ? '<span class="pk-unread" role="img" aria-label="Yangi xabar"></span>' : '');

function pickupRow(r) {
  const date = r.status === 'done' ? r.finished : r.proposal?.d || r.d;
  const interval =
    r.status === 'done'
      ? 'Haqiqiy sana'
      : r.proposal
        ? `${esc(r.proposal.from)}–${esc(r.proposal.to)}`
        : `${esc(r.slot)}`;
  return `<button type="button" class="pk-record" data-pk="detail" data-id="${r.id}">
    <span class="pk-who">${square(r)}<span><strong>${dot(r)}${materials[r.type]}</strong><small>LP-${r.id} ${sample(r)}${op() ? " · "+esc(r.profile.name) : ""}</small></span></span>
    <strong class="pk-quantity">${r.status === 'done' ? fmt(r.actual) + ' kg' : amount(r)}</strong>
    <span class="pk-schedule">${dateLabel(date)}<small>${interval}</small></span>
    ${badge(r)}<span class="pk-edge">${icon('ChevronRight', 17)}</span>
  </button>`;
}

function messageRow(r) {
  const m = r.log.at(-1);
  return `<button type="button" class="pk-message ${unread(r)?'unread':''}" data-pk="detail" data-id="${r.id}">${square(r)}
    <span><span class="pk-inline"><strong>${dot(r)}${op() ? esc(r.profile.name) : 'LP operatori'} · LP-${r.id} ${sample(r)}</strong><small>${unread(r)?'Yangi':'O‘qilgan'} · ${stamp(m?.at)}</small></span>
    <span class="pk-preview">${m?.op === op() ? 'Siz · ' : ''}${esc(m?.text || materials[r.type])}</span></span>
    ${icon('ChevronRight', 18)}</button>`;
}

async function run(btn, action, errorNode) {
  if (btn.disabled) return;
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  try {
    if (errorNode) errorNode.textContent = '';
    await action();
  } catch (e) {
    if (errorNode?.isConnected) {
      errorNode.textContent = errMsg(e);
      errorNode.scrollIntoView({ block: 'nearest' });
    } else toast(errMsg(e), 'error');
  } finally {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
  }
}

function editor(title, body, submit, save, back, danger = false) {
  modal(
    title,
    `<form class="pk-modal pk-stack" id="pk-editor">
    ${body}
    <div class="pk-error" role="alert"></div>
    <div class="pk-actions pk-submit">
      ${button('back', back ? 'Ortga' : 'Yopish', back ? 'ArrowLeft' : '', 'secondary')}
      <button type="submit" class="btn${danger ? ' danger' : ''}">${submit}</button>
    </div>
  </form>`,
  );
  const form = formId().querySelector('#pk-editor');
  form.querySelector('[data-pk=back]').onclick = back || (() => closeModal());
  // Keep native constraints while explaining missing values in Uzbek.
  form.addEventListener(
    'invalid',
    (event) => {
      const el = event.target;
      if (!el.validity.valueMissing) return;
      const message =
        {
          type: 'Chiqindi turini tanlang.',
          q: 'Taxminiy miqdorni kiriting.',
          delivered: 'Yukni olgan bo‘lsangiz, tasdiqlash belgisini qo‘ying.',
          d: 'Sanani tanlang.',
          from: 'Boshlanish vaqtini tanlang.',
          to: 'Tugash vaqtini tanlang.',
          actual: 'Haqiqiy vaznni kiriting.',
          address: 'Olib ketish manzilini kiriting.',
        }[el.name] || 'Bu katakni to‘ldiring.';
      el.setCustomValidity(message);
    },
    true,
  );
  form.addEventListener('input', (e) => e.target.setCustomValidity?.(''));
  form.addEventListener('change', (e) => e.target.setCustomValidity?.(''));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    for (const key of Object.keys(data)) if (typeof data[key] === 'string') data[key] = data[key].trim();
    run(form.querySelector('[type=submit]'), () => save(data, form), form.querySelector('.pk-error'));
  });
}

const inputQty = (label, name, value = '') =>
  `<label>${label}<input required inputmode="decimal" maxlength="12" name="${name}" value="${esc(value)}" placeholder="Masalan, 350"></label>`;
function decimal(value) {
  const num = Number(value.replace(',', '.'));
  if (!/^\d+([.,]\d{1,3})?$/.test(value) || num <= 0) {
    throw Error('Musbat son kiriting. Kasr qismida ko‘pi bilan 3 ta raqam bo‘lishi mumkin.');
  }
  return num;
}
const dateInput = (d, label = 'Qulay sana') =>
  `<label>${label}<input name="d" type="date" required min="${today()}" value="${d}"></label>`;
const timeFields = (slot = periods[0]) => `<div class="pk-pair">${dateInput(today(1))}
  <label>Qulay vaqt<select name="slot">${periods.map((x) => `<option ${x === slot ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>`;
const noteInput = (label, defaultText = '', required = true) =>
  `<label>${label}<textarea name="text" rows="3" maxlength="800" ${required ? 'required' : ''}>${esc(defaultText)}</textarea></label>`;
const check = (name, text, required = false) =>
  `<label class="pk-check"><input type="checkbox" name="${name}" ${required ? 'required' : ''}><span>${text}</span></label>`;

function visible(el) {
  const dlg = el?.closest('dialog');
  return el?.isConnected && (!dlg || dlg.open);
}

async function afterSave(row, el, message) {
  // A failed reload must not encourage resending a mutation already committed.
  if (visible(el)) {
    if (row) showDetail(row);
    else closeModal();
  }
  toast(message);
  try {
    await refresh();
  } catch {
    toast('Saqlandi. Ro‘yxatni yangilash uchun sahifani qayta oching.', 'error');
  }
}

const act = (r, action, fields = {}) =>
  post(`/pickups/${r.id}/action`, { action, revision: r.revision, ...fields });

export async function detail(id) {
  modal(
    'Ariza tafsilotlari',
    '<div class="pk-modal pk-status-load" role="status">Ariza yuklanmoqda…</div>',
  );
  const wait = formId().querySelector('.pk-status-load');
  try {
    let { row } = await api(`/pickups/${Number(id)}`);
    if (!visible(wait)) return;
    if (unread(row)) {
      const read = await act(row, 'read');
      if (!visible(wait)) return;
      row = { ...read.row, photo: row.photo };
      refresh().catch(() => toast('Ro‘yxatni yangilashda xatolik yuz berdi.', 'error'));
    }
    showDetail(row);
  } catch (err) {
    if (visible(wait)) wait.textContent = errMsg(err);
    else toast(errMsg(err), 'error');
  }
}

const facts = (pairs) =>
  `<dl class="pk-facts">${pairs
    .map(([name, val]) => `<dt>${name}</dt><dd>${esc(val)}</dd>`)
    .join('')}</dl>`;

function options(r) {
  const choices = [];
  if (op()) {
    if (r.status === 'agreed') choices.push(button('complete', 'Olib ketildi', 'PackageCheck'));
    if (r.pu && ['waiting', 'agreed', 'proposed'].includes(r.status)) {
      choices.push(
        button(
          'propose',
          r.proposal ? 'Vaqtni o‘zgartirish' : 'Vaqt taklif qilish',
          'CalendarClock',
          choices.length ? 'secondary' : '',
        ),
      );
    }
    if (r.status === 'waiting')
      choices.push(
        button(
          'clarify',
          r.pu ? 'Savol berish' : 'Tarkibni aniqlashtirish',
          'MessageCircle',
          r.pu ? 'secondary' : '',
        ),
      );
    if (active(r) && r.unit === 'qop') choices.push(button('weigh', 'Taxminiy vazn', 'Scale', 'secondary'));
  } else {
    if (r.status === 'proposed' && !expired(r)) choices.push(button('agree', 'Vaqtni tasdiqlash', 'Check'));
    if (['agreed', 'proposed'].includes(r.status))
      choices.push(button('reschedule', 'Boshqa vaqt so‘rash', 'CalendarDays', 'secondary'));
    if (r.status === 'clarify') choices.push(button('reply', 'Savolga javob berish', 'Send'));
    if (r.status === 'agreed') choices.push(button('profile', 'Telegram sozlamalari', 'Bell', 'secondary'));
  }
  if (r.status === 'done') choices.push(button('receipt', 'Dalolatnomani ko‘rish', 'FileCheck2'));
  return choices.length ? `<div class="pk-actions">${choices.join('')}</div>` : '';
}

function showDetail(r) {
  const factsList = [
    ['Korxona', r.profile.name],
    ['Mas’ul xodim', r.profile.person + ' · ' + r.profile.phone],
    ['Manzil', r.profile.address],
    ...(r.profile.xy ? [['Koordinatalar',coords(r.profile.xy)]]:[]),
    ['So‘ralgan vaqt', dateLabel(r.d) + ', ' + r.slot],
  ];
  if (r.note) factsList.push(['Izoh', r.note]);
  if (r.unit === 'qop' && r.weight) factsList.push(['Taxminiy vazn', fmt(r.weight) + ' kg']);
  const bubble = (m) => `<div class="pk-bubble ${m.op === op() ? 'pk-self' : ''}">
    <small>${m.op === op() ? 'Siz' : m.op ? 'LP operatori' : esc(r.profile.name)}<time>${stamp(m.at)}</time></small>
    <p>${esc(m.text)}</p></div>`;
  const last = r.log.at(-1);
  const proposal =
    r.status === 'done'
      ? `<div class="pk-confirm"><b>${fmt(r.actual)} kg yuk olib ketildi</b><small>${dateLabel(r.finished)} · Xizmat bepul</small></div>`
      : r.proposal && active(r)
        ? `<div class="pk-confirm"><small>${r.status === 'agreed' ? 'Kelishilgan vaqt' : 'Taklif etilgan vaqt'}</small><b>${when(r)}</b></div>`
        : '';
  modal(
    'Ariza tafsilotlari',
    `<section class="pk-modal pk-stack" id="pk-detail">
    <div class="pk-bar"><b>LP-${r.id} ${sample(r)}</b>${badge(r)}</div>
    <div class="pk-who">${square(r)}<div><h3>${materials[r.type]}</h3>
    <small>${amount(r)} · ${r.pu ? 'Poliuretan bor' : 'Tarkibni aniqlash kerak'}</small></div></div>
    ${proposal}
    ${expired(r) ? warn(op() ? 'Taklif muddati o‘tgan. Yangi vaqt taklif qiling.' : 'Taklif muddati o‘tgan. Boshqa vaqt so‘rang.') : ''}
    ${last ? bubble(last) : ''}
    ${options(r)}
    ${facts(factsList)}
    ${
      active(r)
        ? `<div class="pk-actions">
      ${button('pin', r.profile.xy ? 'Nuqtani o‘zgartirish' : 'Joyni belgilash', 'MapPin', 'secondary small')}
      ${r.profile.xy ? button('map', 'Xarita', 'Map', 'ghost small') : ''}
    </div>`
        : ''
    }
    ${
      r.photo && /^data:image\/(?:png|jpeg);base64,/.test(r.photo)
        ? `<img class="pk-photo" alt="Arizaga biriktirilgan qirqim surati" src="${esc(r.photo)}">`
        : r.hasPhoto
          ? button('reload-detail', 'Qirqim suratini ko‘rish', 'Camera', 'secondary')
          : ''
    }
    ${
      r.log.length > 1
        ? `<details class="pk-more"><summary>${icon('MessageSquareText', 18)} Oldingi xabarlar (${r.log.length - 1})</summary>
      <div class="pk-stack">${r.log.slice(0, -1).reverse().map(bubble).join('')}</div></details>`
        : ''
    }
    <div class="pk-bar">${active(r) ? button('message', 'Xabar yozish', 'Send', 'secondary') : ''}
    ${button('reload-detail', 'Yangilash', 'RefreshCw', 'ghost small')}</div>
    ${active(r) ? button('cancel', op() ? 'Arizani rad etish' : 'Arizani bekor qilish', '', 'ghost pk-reject') : ''}
  </section>`,
  );
  const panel = formId().querySelector('#pk-detail');
  panel.onclick = (e) => {
    const btn = e.target.closest('[data-pk]');
    if (!btn) return;
    const action = btn.dataset.pk;
    if (action === 'map' || action === 'profile') return go(action);
    if (action === 'receipt') return showReceipt(r);
    if (action === 'reload-detail') return detail(r.id);
    if (action === 'agree')
      return run(btn, async () => {
        const { row } = await act(r, action);
        await afterSave(row, panel, 'Vaqt tasdiqlandi.');
      });
    actionForm(action, r);
  };
}

function actionForm(action, r) {
  const ref = `<div class="pk-confirm"><b>LP-${r.id} · ${esc(r.profile.name)}</b><small>${materials[r.type]} · ${amount(r)}</small><small>${when(r)}</small></div>`;
  const start = (title, fields, submit, parse) =>
    editor(
      title,
      ref + fields,
      submit,
      async (v, form) => {
        const { row } = await act(r, action, parse(v, form));
        await afterSave(row, form, action === 'complete' ? 'Ariza yakunlandi. Dalolatnoma tayyor.' : 'Ariza yangilandi.');
      },
      () => showDetail(r),
      action === 'cancel',
    );
  if (action === 'propose') {
    const d = r.proposal?.d || r.d;
    const from = r.proposal?.from || r.slot.slice(0, 5);
    const to = r.proposal?.to || String(+from.slice(0, 2) + 1).padStart(2, '0') + ':00';
    const future = Date.parse(d + 'T' + from + ':00+05:00') > Date.now();
    return start(
      'Vaqt taklif qilish',
      `${dateInput(future ? d : today(1), 'Olib ketish sanasi')}
      <div class="pk-pair">
        <label>Boshlanishi<input name="from" required type="time" value="${esc(from)}"></label>
        <label>Tugashi<input name="to" required type="time" value="${esc(to)}"></label>
      </div>${noteInput('Izoh (ixtiyoriy)', '', false)}
      ${warn('Korxona vaqtni tasdiqlagach, arizani reysga qo‘shishingiz mumkin. Vaqt Toshkent bo‘yicha.')}`,
      'Taklifni yuborish',
      (v) => {
        if (v.from >= v.to) throw Error('Tugash vaqti boshlanishidan keyin bo‘lishi kerak.');
        return v;
      },
    );
  }
  if (action === 'reschedule')
    return start('Boshqa vaqt so‘rash', timeFields(r.slot), 'So‘rovni yuborish', (v) => v);
  if (action === 'pin') {
    start('Olib ketish nuqtasi', locator(r.profile.xy), 'Saqlash', (v, f) => {
      const xy = readPoint(f);
      if (!xy && !r.profile.xy) throw Error('Xaritada yuk olinadigan nuqtani belgilang.');
      return { xy };
    });
    formId().querySelector('.locator').open = true;
    return;
  }
  if (action === 'weigh')
    return start(
      'Taxminiy vazn',
      inputQty('Qoplarning jami vazni (kg)', 'weight', r.weight || ''),
      'Saqlash',
      (v) => ({ weight: decimal(v.weight) }),
    );
  if (action === 'complete') {
    start(
      'Olib ketishni qayd etish',
      inputQty('Haqiqiy vazn (kg)', 'actual') +
        costFields() +
        warn('Dalolatnoma uchun vazn va narxlarni tekshiring. Yopilgan arizani qayta tahrirlab bo‘lmaydi.') +
        check('delivered', 'Yuk olib ketilganini tasdiqlayman.', true),
      'Yakunlash',
      (v, form) => ({ actual: decimal(v.actual), costs: readCosts(form) }),
    );
    return bindCosts(formId().querySelector('#pk-editor'));
  }
  if (action === 'cancel') {
    const title = op() ? 'Arizani rad etish' : 'Arizani bekor qilish';
    return start(
      title,
      noteInput('Sabab') + warn('Sabab yozishmalarda saqlanadi. Bu ariza yopiladi.'),
      title,
      (v) => v,
    );
  }
  if (action === 'clarify')
    return start(
      'Savol berish',
      noteInput(
        'Savolingiz',
        r.pu
          ? ''
          : 'Qirqimlarda poliuretan (PU) borligini mahsulot yorlig‘i yoki hujjati orqali tekshira olasizmi?',
      ),
      'Yuborish',
      (v) => v,
    );
  if (action === 'reply')
    return start(
      'Operatorga javob',
      noteInput('Javobingiz') +
        (r.pu ? '' : check('verified', 'Yorliq yoki hujjatda poliuretan borligi ko‘rsatilgan.')),
      'Javobni yuborish',
      (v) => ({ text: v.text, verified: Boolean(v.verified) }),
    );
  if (action === 'message') start('Yangi xabar', noteInput('Xabaringiz'), 'Yuborish', (v) => v);
}


function drawReport(wrapper) {
  const start = view.range==='custom' ? view.from : view.range==='all' ? '' : today(1-Number(view.range));
  const end = view.range==='custom' ? view.to : today();
  const inside = d=>!!d && (!start||d>=start) && d<=end;
  const created = r=>(r.createdAt || r.log[0]?.at || r.d).slice(0,10);
  const applications=state.rows.filter(r=>inside(created(r)));
  const rows=completed().filter(r=>inside(r.finished));
  const kg=sum(rows);
  const bills=rows.map(totals);
  const known=bills.filter(b=>b.total!==null);
  const confirmed=known.filter(b=>!b.estimated);
  const estimates=known.filter(b=>b.estimated);
  const cost=values=>values.length ? values.reduce((a,b)=>a+BigInt(b.total),0n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' so‘m' : 'Kiritilmagan';
  const savings = rate=>fmt(Math.round((kg * rate) / 1000));
  const card=(name,label,value,note)=>`<article class="pk-box pk-stat"><div class="pk-inline">${icon(name,18)}${label}</div><strong>${value}</strong><small>${note}</small></article>`;
  const bars = materials.map((type,i)=>{
    const weight=sum(rows.filter(r=>r.type===i));
    return `<div class="pk-meter"><div class="pk-bar"><span>${type}</span><b>${fmt(weight)} kg</b></div>
      <progress value="${weight}" max="${kg||1}" aria-label="${type}"></progress></div>`;
  }).join('');
  const sourceCounts=rows.filter(r=>r.demo).length;
  const timeline = new Map();
  const firstDay=start || applications.map(created).sort()[0] || today();
  const days = Math.round((Date.parse(end)-Date.parse(firstDay))/86400000)+1;
  const span=Math.max(1,Math.ceil(days/10));
  for(let i=0;i<days;i+=span) {
    const iso=new Date(Date.parse(firstDay)+i*86400000).toISOString().slice(0,10);
    timeline.set(iso,0);
  }
  const bins=[...timeline.keys()];
  applications.forEach(r=>{
    const idx=Math.floor((Date.parse(created(r))-Date.parse(firstDay))/86400000/span);
    const k=bins[idx];
    if(k)timeline.set(k,timeline.get(k)+1);
  });
  const maximum=Math.max(...timeline.values(),1);
  const chart=bins.map(d=>{
    const value=timeline.get(d);
    const last=new Date(Math.min(Date.parse(end),Date.parse(d)+86400000*(span-1))).toISOString().slice(0,10);
    const desc=dateLabel(d)+(last===d?'':' – '+dateLabel(last));
    return `<div class="timeCol" tabindex="0" title="${desc} · ${value} ta" aria-label="${desc}, ${value} ta ariza">
    <div style="height:${Math.round(100*value/maximum)}px"><b>${value}</b></div><small>${d.slice(8)}.${d.slice(5,7)}</small></div>`;
  }).join('');
  wrapper.innerHTML=`
    <div class="pk-header"><div><h1>Statistika</h1><small>Ariza berilgan sana bo‘yicha</small></div>
    ${choice('range',[['7','7 kun'],['30','30 kun'],['all','Jami']],view.range,'Hisobot davri')}</div>
    <form class="dateFilter" id="rangeForm">
      <label>Boshlanishi<input id="fromDay" type="date" required max="${today()}" value="${start||firstDay}"></label>
      <label>Tugashi<input id="toDay" type="date" required max="${today()}" value="${end}"></label>
      <button id="setRange" type="submit" class="btn secondary">${icon('CalendarCheck',17)} Qo‘llash</button></form>
    ${metrics(applications,true)}
    <section class="pk-box trend"><h3>Arizalar soni</h3><small>${span>1?span+' kunlik guruhlar · davrning birinchi kuni ko‘rsatilgan':'Kunlar bo‘yicha'}</small>
    ${applications.length?`<div class="timeline">${chart}</div>`:'<p class="muted">Bu davrda yangi ariza kelib tushmagan.</p>'}</section>
    <div class="reportTitle"><h2>Yuk va xarajatlar</h2><small>Olib ketilgan sana bo‘yicha · ${rows.length} ta dalolatnoma${sourceCounts?' · '+sourceCounts+' tasi namuna':''}</small></div>
    <div class="pk-stats">
      ${card('Scale','Olib ketilgan yuk',fmt(kg)+' kg',op()?new Set(rows.map(r=>r.company)).size+' ta korxona':'Qabul paytida o‘lchangan vazn')}
      ${card('Coins','Taxminiy summa',cost(estimates),estimates.length+' ta taxminiy hisob')}
      ${card('FileCheck2','Tasdiqlangan summa',cost(confirmed),confirmed.length+' ta to‘liq hisob · '+(rows.length-known.length)+' ta hisob to‘liq emas')}
    </div>
    <div class="pk-report">
      <section class="pk-box pk-stack"><h3>Materiallar bo‘yicha vazn</h3>
        ${rows.length ? bars : empty('ChartColumn', 'Bu davrda yuk olinmagan', 'Yuk topshirilgach, uning vazni va turi shu yerda ko‘rinadi.', button('list', 'Arizalarga o‘tish', 'ArrowRight', 'secondary'))}
      </section>
      <section class="pk-box pk-stack"><h3>Tashishdagi taxminiy tejam</h3>
        <p class="pk-dim">Bepul olib ketish xizmatini avvalgi tashish xarajatingiz bilan taqqoslang. Boshlang‘ich tarif misol tariqasida berilgan.</p>
        <label>Avvalgi tashish narxi (so‘m/tonna)
          <input id="pk-rate" type="number" min="0" max="1000000000" step="1" inputmode="numeric" value="${esc(view.rate)}" required></label>
        <div class="pk-confirm"><small>${fmt(kg)} kg uchun taxminiy tejam</small><output class="pk-result" for="pk-rate"></output></div>
        ${button('docs', 'Dalolatnomalarni ochish', 'FileCheck2', 'secondary')}
      </section>
    </div>`;
  const rate=wrapper.querySelector('#pk-rate');
  const recalc=()=>{
    view.rate=rate.value;
    wrapper.querySelector('output').textContent=rate.validity.valid?savings(Number(rate.value))+' so‘m':'0 dan 1 000 000 000 gacha butun son kiriting.';
  };
  rate.oninput=recalc;
  recalc();
  wrapper.querySelector('#rangeForm').onsubmit=e=>{
    e.preventDefault();
    const from=wrapper.querySelector('#fromDay').value, to=wrapper.querySelector('#toDay').value;
    if(from>to)return toast('Boshlanish sanasi tugash sanasidan keyin bo‘la olmaydi.','error');
    Object.assign(view,{range:'custom',from,to});
    renderPickups('stats');
  };
}

function receiptData(r) {
  const kind = materials[r.type];
  const unknown = 'Kiritilmagan';
  const operator = [r.operator?.person || r.operator?.name, r.operator?.phone].filter(Boolean).join(' · ');
  const time = (r.finishedAt || r.log?.find((m) => m.action === 'complete')?.at)?.slice(11, 16);
  return {
    id: r.id,
    number: r.receiptNumber || `LP-${r.id}/${r.finished.slice(0, 4)}`,
    company: r.profile.name,
    person: r.profile.person,
    address: r.profile.address,
    demo: Boolean(r.demo),
    phone: r.profile.phone || unknown,
    operator: operator || unknown,
    point: r.profile.xy ? coords(r.profile.xy) : 'Belgilanmagan',
    date: dateLabel(r.finished) + (time ? ', ' + time : ''),
    type: kind,
    estimate: fmt(r.q) + ' ' + r.unit,
    actual: fmt(r.actual) + ' kg',
    fee: '0 so‘m',
    work: r.costs?.work || 'Yuk qabul qilindi va olib ketildi.',
    note: [r.note && 'Korxona — ' + r.note, r.costs?.note && 'Operator — ' + r.costs.note].filter(Boolean).join('  /  '),
    ...costSummary(r, kind),
  };
}

function docRow(r) {
  const doc = receiptData(r);
  return `<div class="pk-doc">
    <button type="button" class="pk-who" data-pk="receipt" data-id="${r.id}">
      <span class="pk-sq">${icon('FileCheck2')}</span><span><strong>${esc(doc.number)}${doc.demo ? ' · Demo' : ''}</strong><small>${esc(doc.date)}</small></span>
    </button>
    <span class="pk-company">${esc(doc.company)}<small>${doc.type}</small></span>
    <strong class="pk-quantity">${doc.actual}</strong>
    ${button('pdf', 'PDF', 'Download', 'secondary small', r.id)}
  </div>`;
}

function showReceipt(r) {
  if (!r || r.status !== 'done') return;
  const doc = receiptData(r);
  modal(
    'Qabul qilish dalolatnomasi',
    `<div class="pk-modal pk-stack" id="pk-receipt">
    <div class="pk-confirm"><b>${doc.demo ? 'Demo · ' : ''}${esc(doc.number)}</b><small>LP-${esc(doc.id)} · ${esc(doc.date)} · Toshkent vaqti</small></div>
    ${facts([
      ['Topshiruvchi', doc.company],
      ['Mas’ul xodim', doc.person + ' · ' + doc.phone],
      ['Olib ketish manzili', doc.address],
      ['Koordinatalar', doc.point],
      ['Qabul qiluvchi', 'MED-AKSON · LP'],
      ['Operator', doc.operator],
      ['Bajarilgan ishlar', doc.work],
      ['Taxminiy miqdor', doc.estimate],
      ['Haqiqiy vazn', doc.actual],
      ['Xizmat haqi', doc.fee],
    ])}
    <div class="lp-receipt-lines">
      <h3>Materiallar</h3>
      <small>${esc(doc.kind)} · so‘m</small>
      ${doc.items.map(([name, qty, price, value]) => `<div>
        <span>${esc(name)}<small>${esc(qty)} × ${esc(price)}</small></span><b>${esc(value)}</b>
      </div>`).join('')}
    </div>
    ${facts(doc.summary)}
    ${doc.info ? warn(esc(doc.info)) : ''}
    ${doc.note ? facts([['Izoh', doc.note]]) : ''}
    <small>Imzolash uchun PDFni ochib, chop etish buyrug‘ini tanlang. Elektron imzo qo‘yilmagan.</small>
    <div class="pk-actions">${button('pdf', 'PDF yuklash', 'Download')}${button('print', 'Chop etish', 'FileCheck2', 'secondary')}${button('detail', 'Arizani ko‘rish', 'ClipboardList', 'ghost')}</div>
  </div>`,
  );
  const panel = formId().querySelector('#pk-receipt');
  panel.querySelector('[data-pk=detail]').onclick = () => detail(r.id);
  panel.querySelector('[data-pk=pdf]').onclick = (e) => downloadPdf(r.id, e.currentTarget, r);
  panel.querySelector('[data-pk=print]').onclick = (e) => run(e.currentTarget, async () => {
    // Reserve the window during the click so asynchronous font loading does not block it.
    const viewer = window.open('about:blank', '_blank');
    if (!viewer) {
      toast('Brauzer yangi oynani blokladi. Chop etish uchun PDF yuklanadi.');
      return downloadPdf(r.id, panel.querySelector('[data-pk=pdf]'), r);
    }
    viewer.opener = null;
    try {
      const { makeReceiptPDF } = await import('./receipt.js');
      const url = URL.createObjectURL(await makeReceiptPDF(doc));
      viewer.location.replace(url);
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch (err) {
      viewer.close();
      throw err;
    }
  });
}

function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  (document.querySelector('dialog[open]') || document.body).append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function downloadPdf(id, btn, r = state.rows.find((x) => Number(x.id) === Number(id))) {
  return run(btn, async () => {
    const { makeReceiptPDF } = await import('./receipt.js');
    if (r?.status !== 'done') throw Error('Bu ariza uchun dalolatnoma mavjud emas.');
    const blob = await makeReceiptPDF(receiptData(r));
    download(blob, `LP-${r.id}_dalolatnoma.pdf`);
  });
}

function exportCsv() {
  // Treat formula prefixes as plain text in spreadsheet readers.
  const quote = (value) =>
    '"' +
    String(value ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/^[\s\u200b-\u200f\ufeff]*[=+@\-＝＋－＠]/u, (m) => "'" + m)
      .replaceAll('"', '""') +
    '"';
  const rows = currentDocs.map((r) => {
    const doc = receiptData(r);
    const t = totals(r);
    return [doc.demo ? 'Demo' : 'Ariza', doc.number, 'LP-' + doc.id, r.finishedAt || r.finished,
      doc.company, doc.type, r.q, r.unit, r.actual, 0, doc.kind, r.costs?.price, t.subtotal,
      t.extra, t.estimated ? t.total : null, t.estimated ? null : t.total, doc.point, doc.operator,
      doc.work, doc.note];
  });
  rows.unshift([
    'Manba',
    'Dalolatnoma',
    'Ariza raqami',
    'Sana (Toshkent)',
    'Korxona',
    'Chiqindi turi',
    'Taxminiy miqdor',
    'Birlik',
    'Haqiqiy vazn (kg)',
    'Xizmat haqi (so‘m)',
    'Narx holati',
    'Qirqim narxi (so‘m/kg)',
    'Materiallar qiymati (so‘m)',
    'Qo‘shimcha xarajat (so‘m)',
    'Taxminiy jami (so‘m)',
    'Yakuniy jami (so‘m)',
    'Koordinatalar',
    'Operator',
    'Bajarilgan ishlar',
    'Izoh',
  ]);
  const csv = rows.map((row) => row.map(quote).join(';')).join('\r\n');
  download(
    new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }),
    `LP_dalolatnomalar_${today()}.csv`,
  );
}
