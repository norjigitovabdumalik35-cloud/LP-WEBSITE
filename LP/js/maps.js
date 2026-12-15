import {
  $,
  state,
  api,
  esc,
  icon as ic,
  toast,
  modal,
  fmt,
  today,
  dateLabel,
  pos,
  busy,
} from './ui.js';
import { detail } from './pickups.js';
import { mapBox as renderMapBox } from './geo.js';

function mapBox(markerHtml = '', route = '') {
  return renderMapBox(ic, route + markerHtml);
}
function marker(pt, key, n, label, activeFlag = false, style = '') {
  return `<button class="mark ${activeFlag ? 'isFocus' : ''} ${style}" style="${pos(pt)}" data-a="mark" data-id="${key}" title="${esc(label)}" aria-label="${esc(label)}"><span>${n}</span></button>`;
}
function mountMap(locations) {
  const map = document.querySelector('#routes lp-geo');
  if (map) map.locations = locations;
}

const hhmm = (m) =>
  String(Math.floor((m % 1440) / 60)).padStart(2, '0') +
  ':' +
  String(m % 60).padStart(2, '0') +
  (m >= 1440 ? ' (+1 kun)' : '');
const isOp = () => state.user.role === 'operator';
let draftDay = '',
  cap = 1500,
  selectedTrip = 0;
const button = (label, attr, ico, css = 'secondary') =>
  `<button class="btn ${css}" ${attr}>${ic(ico, 18)}${label}</button>`;
const byId = (id) => state.rows.find((r) => r.id === Number(id));
const entry = (r, index, info) =>
  `<button class="stopLine" data-stop="${r.id}"><span class="ord">${index}</span><span><b>${esc(r.profile.name)}</b><small>${r.demo ? '<em class="map-sample">Namuna</em> ' : ''}LP-${r.id} · ${fmt(r.q)} ${esc(r.unit)}</small><small>${esc(r.profile.address)}</small></span><strong>${info}</strong>${ic('ChevronRight', 15)}</button>`;
export function renderMaps(page) {
  const plan = page === 'trips';
  $('#content').innerHTML = `<section id="maps">
   <div class="sectionTitle"><div><div class="eyebrow">Termiz · ${isOp() ? 'LP operatori' : 'Korxona'}</div>
    <h1>${plan ? 'Reyslarni rejalash' : 'Chiqindi xaritasi'}</h1></div>
   <div class="actions">${plan ? button('Saqlangan reyslar', 'data-history', 'History') : isOp() ? button('Reys tuzish', 'data-view="trips"', 'Route', '') : button('Arizalarim', 'data-view="list"', 'ClipboardList')}</div></div>
   <div id="planner"></div><div id="routes"></div></section>`;
  const el = $('#maps');
  el.onclick = (e) => {
    const stop = e.target.closest('[data-stop],.mark');
    if (stop) {
      const id = +(stop.dataset.stop ?? stop.dataset.id);
      if (!id) return toast('LP bazasi. Mashina shu yerdan jo‘naydi va qaytadi.');
      if (stop.classList.contains('mark') && !plan) {
        const cards = el.querySelectorAll('[data-location="' + id + '"]');
        el.querySelectorAll('.chosen').forEach((n) => n.classList.remove('chosen'));
        cards.forEach((n) => n.classList.add('chosen'));
        cards[0]?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      } else detail(id);
    }
    const item = e.target.closest('[data-history]');
    if (item) busy(item, historyDialog);
  };
  if (plan) planner(el);
  else sites();
}
function sites() {
  const active = state.rows.filter((r) => !['cancelled', 'done'].includes(r.status));
  const groups = new Map(),
    missing = [];
  for (const r of active) {
    const p = r.profile.xy;
    if (!p) {
      missing.push(r);
      continue;
    }
    const key = p.join(',');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const g = [...groups.values()];
  const pins = g.map(([r], i) => marker(r.profile.xy, r.id, i + 1, r.profile.name)).join('');
  const list = g
    .map(
      (group, i) =>
        `<div data-location="${group[0].id}">${group.map((r) => entry(r, i + 1, r.status === 'agreed' ? esc(r.proposal.from) : '')).join('')}</div>`,
    )
    .join('');
  $('#routes').innerHTML = `<div class="mapgrid">${mapBox(pins)}<aside class="card listbox">
    <div class="mapsection"><h3>Yuk olish manzillari</h3><p class="muted">${g.length} ta nuqta · ${active.length} ta faol ariza</p></div>
    <div class="stoplist">${list}${missing.length ? '<div class="mapsection muted">Xaritada belgilanmagan</div>' + missing.map((r) => entry(r, '?', ic('MapPin', 16))).join('') : ''}
    ${active.length ? '' : '<div class="empty">Faol arizalar yo‘q. Nuqtalar ariza berilganda shu yerda ko‘rinadi.</div>'}</div>
    </aside></div><p class="mapNote">Xarita Termiz shahrini qamrab oladi. Joyni aniqlashtirish uchun arizani ochib, nuqtani belgilang.</p>`;
  mountMap(g.map(([r]) => r.profile.xy));
}
function planner(el) {
  const days = [
    ...new Set(
      state.rows.filter((r) => r.status === 'agreed' && r.proposal.d >= today()).map((r) => r.proposal.d),
    ),
  ].sort();
  if (!days.includes(draftDay)) draftDay = days[0] || today();
  $('#planner').innerHTML =
    `<form id="planForm" class="card"><label>Reys kuni<input type="date" name="d" required min="${today()}" value="${draftDay}"></label><label>Mashina sig‘imi (kg)<input type="number" min="1" max="100000" step="1" name="cap" required value="${cap}"></label>
  <button class="btn" type="submit">${ic('Route', 18)} Hisoblash</button>
  ${days.length ? `<label>Kelishilgan kunlar<select id="days"><option value="">Sanani tanlang</option>${days.map((day) => `<option value="${day}">${dateLabel(day)}</option>`).join('')}</select></label>` : ''}</form>`;
  const form = $('#planForm');
  if ($('#days'))
    $('#days').onchange = (e) => {
      if (e.target.value) {
        form.elements.d.value = e.target.value;
        form.requestSubmit();
      }
    };
  form.oninput = () => {
    $('#routes').innerHTML = '<p class="muted">Yangi reja olish uchun «Hisoblash»ni bosing.</p>';
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = form.elements.d.value,
      capacity = Number(form.elements.cap.value);
    draftDay = d;
    cap = capacity;
    selectedTrip = 0;
    busy(form.querySelector('button'), async () => {
      const data = await api('/trips/plan', { method: 'POST', body: { d, capacity } });
      if (!el.isConnected || d !== form.elements.d.value || capacity !== Number(form.elements.cap.value))
        return;
      if (data.trips.some((t) => t.steps.some((s) => !byId(s.id)))) {
        toast('Arizalar o‘zgardi. Ro‘yxatni yangilang.', 'error');
        $('#routes').innerHTML = button('Arizalar', 'data-view="list"', 'ClipboardList');
        return;
      }
      draw(data, d, capacity);
    });
  };
  form.requestSubmit();
}
function draw(data, d, capacity) {
  const { depot, trips, skipped } = data,
    t = trips[selectedTrip];
  const menu =
    trips.length > 1
      ? `<div class="actions choose">${trips.map((v, i) => button(i + 1 + '-reys · ' + fmt(v.kg) + ' kg', 'data-journey="' + i + '"', 'Truck', i === selectedTrip ? 'small' : 'small secondary')).join('')}</div>`
      : '';
  const skip = skipped.length
    ? `<div class="card skipped"><h3>Reysga qo‘shilmagan arizalar</h3>${skipped.map((r) => `<button data-stop="${r.id}">LP-${r.id} · ${esc(r.reason)} ${ic('ChevronRight', 16)}</button>`).join('')}</div>`
    : '';
  const routes = $('#routes');
  if (!t) {
    routes.innerHTML = `<div class="card empty"><h3>Reys uchun mos ariza yo‘q</h3><p>${dateLabel(d)} kuni uchun vaqt kelishilgan, vazni va joyi ko‘rsatilgan arizalar kerak.</p>${button('Arizalarni ko‘rish', 'data-view="list"', 'ClipboardList')}</div>${skip}`;
    return;
  }
  const lines = `<svg viewBox="0 0 2000 1050" class="routeart" aria-hidden="true">${t.parts
    .map((seg) => {
      const pts = seg.points.map((p) => p.join(',')).join(' ');
      return `<polyline points="${pts}" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><polyline points="${pts}" fill="none" stroke="${seg.direct ? '#b77314' : '#147769'}" stroke-width="4.5" ${seg.direct ? 'stroke-dasharray="6 6"' : ''} stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
    })
    .join('')}</svg>`;
  const pins =
    t.steps.map((s, i) => marker(byId(s.id).profile.xy, s.id, i + 1, byId(s.id).profile.name)).join('') +
    marker(depot, 0, ic('Warehouse', 17), 'LP bazasi', false, 'depot');
  routes.innerHTML = `${menu}<div class="mapgrid">${mapBox(pins, lines)}
  <aside class="card listbox">
   <div class="mapsection">
    <h3>${selectedTrip + 1}-reys · ${fmt(t.km.toFixed(1))} km</h3>
    <p>${fmt(t.kg)} / ${fmt(capacity)} kg</p>
    <progress max="${capacity}" value="${t.kg}"></progress>
    <small>LP bazasi · ${hhmm(t.start)} da jo‘nash, ${hhmm(t.end)} da qaytish</small></div>
   <div class="stoplist">${t.steps.map((s, i) => entry(byId(s.id), i + 1, hhmm(s.arrive))).join('')}</div>
   <div class="mapsection">${button('Reysni saqlash', 'id="saveTrip"', 'Save', '')}</div></aside></div>
   ${skip}<p class="mapNote">Taxminiy hisob har bir manzilda 15 daqiqa va yo‘lda 25 km/soatga asoslanadi. Tirbandlik va yuk mashinasi cheklovlari hisobga olinmagan. Vaqti ustma-ust kelgan reyslarga alohida mashina kerak. ${t.parts.some((a) => a.direct) ? 'Punktir chiziq ikki nuqta orasidagi to‘g‘ri masofani bildiradi.' : ''}</p>`;
  mountMap([depot, ...t.parts.flatMap((s) => s.points)]);
  routes.querySelectorAll('[data-journey]').forEach(
    (btn) =>
      (btn.onclick = () => {
        selectedTrip = +btn.dataset.journey;
        draw(data, d, capacity);
      }),
  );
  $('#saveTrip').onclick = (e) => {
    const btn = e.currentTarget;
    busy(btn, async () => {
      const result = await api('/trips', {
        method: 'POST',
        body: { d, capacity, index: selectedTrip, ids: t.steps.map((s) => s.id) },
      });
      toast(result.existed ? 'Bu reys avval saqlangan.' : 'Reys saqlandi.');
      if (btn.isConnected) btn.outerHTML = button('Tarixni ochish', 'data-history', 'History', 'secondary');
    });
  };
}
async function historyDialog() {
  const { trips } = await api('/trips');
  if (state.page !== 'trips') return;
  modal(
    'Saqlangan reyslar',
    `<div class="stack">${
      trips.length
        ? trips
            .map(
              (
                t,
              ) => `<details class="tripLog"><summary>№ ${t.id} · ${dateLabel(t.d)} · ${fmt(t.kg)} kg</summary>
  <p>${hhmm(t.start)} – ${hhmm(t.end)} · ${fmt(t.km.toFixed(1))} km</p>
  ${t.changed ? '<p class="validation">Ariza o‘zgargan. Yo‘lga chiqishdan oldin reysni qayta hisoblang.</p>' : ''}
  ${t.rows.map((r, i) => `<p>${i + 1}. ${esc(r.time)} · LP-${r.id} · ${esc(r.name)} · ${fmt(r.kg)} kg<br><small>${esc(r.address)}</small></p>`).join('')}</details>`,
            )
            .join('')
        : '<p class="muted">Hali reys saqlanmagan.</p>'
    }</div>`,
  );
}
