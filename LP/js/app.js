import {
  $, modal, today, dateLabel, selectRows,
  state,
  api,
  go,
  refresh,
  esc,
  icon,
  toast,
  closeModal,
  locator,
  readPoint,
  busy,
} from './ui.js';
import { useSupabase } from './store.js';
import { renderPickups } from './pickups.js';
import { renderMaps } from './maps.js';

const shell = $('#shell');
const sessions = window.BroadcastChannel ? new window.BroadcastChannel('lp-account-change') : null;
if (sessions) sessions.onmessage = () => location.reload();
const brand = `<div class="brand"><img alt="LP" width="53" src="assets/images/logo.png" decoding="async"><div>MED-AKSON<small>Ekologistika</small></div></div>`;
const contactFields = (
  u = {},
) => `<label>Korxona nomi<input name="name" value="${esc(u.name)}" autocomplete="organization" required minlength="2" maxlength="120" placeholder="Korxona yoki sex nomi"></label>
<label>Mas’ul shaxs<input name="person" value="${esc(u.person)}" autocomplete="name" required minlength="2" maxlength="120" placeholder="Ism va familiya"></label>
<label>Telefon<input name="phone" type="tel" autocomplete="tel" value="${esc(u.phone)}" required minlength="7" maxlength="32" placeholder="+998 90 123 45 67"></label>
<label class="full">Olib ketish manzili<input name="address" value="${esc(u.address)}" required autocomplete="street-address" minlength="3" maxlength="240" placeholder="Shahar, ko‘cha, bino yoki mo‘ljal"></label>
${locator(u.xy)}`;
const secretInput = (text = 'Parol', key = 'password', isNew = false) =>
  `<label>${text}<span class="secret"><input name="${key}" type="password" autocomplete="${isNew ? 'new-password' : 'current-password'}" minlength="${isNew ? 10 : 1}" required maxlength="72" placeholder="${isNew ? 'Kamida 10 belgi' : 'Parolingiz'}"><button type="button" aria-label="Parolni ko‘rsatish" data-eye>${icon('Eye', 19)}</button></span></label>`;
const notes = `<small class="muted full">Parol kamida 10 belgidan iborat bo‘lsin. Eng ko‘p hajm 72 bayt.</small>`;
const warning = `<div role="alert" class="validation full" hidden></div>`;
function bindForm(selector, submit) {
  const form = $(selector);
  form.addEventListener(
    'invalid',
    (e) => {
      const field = e.target;
      const msg = field.validity.typeMismatch
        ? 'Email manzilini to‘g‘ri kiriting.'
        : field.validity.tooShort
          ? 'Kamida ' + field.minLength + ' ta belgi kiriting.'
          : 'Bu maydonni to‘ldiring.';
      if (field.validity.valueMissing || field.validity.typeMismatch || field.validity.tooShort)
        field.setCustomValidity(msg);
    },
    true,
  );
  form.addEventListener('input', (e) => e.target.setCustomValidity?.(''));
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = form.querySelector('[type=submit]'),
      box = form.querySelector('.validation');
    if (btn.disabled) return;
    const data = Object.fromEntries(new FormData(form));
    box.hidden = true;
    btn.disabled = true;
    btn.classList.add('loading');
    try {
      if ('repeat' in data && data.repeat !== data.password)
        throw Error('Kiritilgan parollar bir xil emas.');
      delete data.repeat;
      if (form.querySelector('.locator')) data.xy = readPoint(form);
      await submit(data, form);
    } catch (err) {
      box.textContent = err.message;
      box.hidden = false;
    } finally {
      btn.classList.remove('loading');
      btn.disabled = false;
    }
  };
}
function login(isNew = false) {
  document.title = (isNew ? 'Ro‘yxatdan o‘tish' : 'Kirish') + ' · LP';
  const email = `<label>Email<input name="email" type="email" autocomplete="username" required maxlength="254" placeholder="nom@korxona.uz"></label>`;
  shell.innerHTML = `<main class="gate v2-enter ${isNew ? 'signup' : ''}">
   <section class="story">
    ${brand}
    <div class="pitch"><div class="tagline">${icon('MapPin', 16)} Termiz</div>
    <h1>Qirqimlarni<br><em>bepul olib ketamiz.</em></h1>
    <p>Poliuretanli sun’iy charm va boshqa poliuretan qoldiqlarini topshirish uchun ariza bering. Olib ketish vaqtini birga kelishamiz.</p></div>
    <img class="truck" src="assets/images/truck.png" alt="LP yuk mashinasi" decoding="async">
    <div class="perks"><span>${icon('Route', 18)} Reysni rejalash</span><span>${icon('FileCheck2', 18)} PDF dalolatnoma</span></div>
   </section>
   <section class="entry"><div class="login-wrap">
    <div class="login-icon">${icon(isNew ? 'Building2' : 'LogIn', 25)}</div>
    <h2>${isNew ? 'Korxonani ro‘yxatdan o‘tkazish' : 'Hisobga kirish'}</h2>
    <p class="muted">${isNew ? 'Bu ma’lumotlar arizalaringizga avtomatik qo‘shiladi.' : 'Arizalaringiz va xabarlaringizni bir joyda kuzating.'}</p>
    <form id="loginForm" class="${isNew ? 'form-grid' : 'stack'}">
      ${isNew ? email + contactFields() + secretInput('Parol', 'password', true) + secretInput('Parolni takrorlang', 'repeat', true) + notes : email + secretInput()}
      ${warning}
      <button class="btn full primary-submit" type="submit">${isNew ? 'Hisob yaratish' : 'Kirish'} ${icon('ArrowRight', 19)}</button>
    </form>
    <div class="gateAlt">${isNew ? 'Hisobingiz bormi?' : 'Korxonangiz hali ro‘yxatdan o‘tmaganmi?'} <button type="button" class="textBtn" data-auth>${isNew ? 'Kirish' : 'Ro‘yxatdan o‘tish'}</button></div>
    <div class="gateAlt"><button type="button" class="textBtn" data-quick-enter>Mehmon sifatida davom etish →</button></div>
   </div></section></main>`;
  $('[data-auth]').onclick = () => {
    login(!isNew);
    window.scrollTo(0, 0);
  };
  $('[data-quick-enter]').onclick = (e) =>
    busy(e.currentTarget, async () => {
      const response = await api('/auth/guest', { method: 'POST' });
      history.replaceState(null, '', '#list');
      await enter(response);
    });
  bindForm('#loginForm', async (data) => {
    const response = await api('/auth/' + (isNew ? 'register' : 'login'), { method: 'POST', body: data });
    sessions?.postMessage('change');
    history.replaceState(null, '', '#list');
    await enter(response);
  });
}
const titles = {
  list: 'Arizalar',
  map: 'Xarita',
  trips: 'Reyslar',
  stats: 'Statistika',
  docs: 'Dalolatnomalar',
  messages: 'Xabarlar',
  profile: 'Profil',
};
const marks = {
  list: 'ClipboardList',
  map: 'Map',
  trips: 'Route',
  stats: 'ChartColumn',
  docs: 'FileCheck2',
  messages: 'MessageCircle',
};
const isOp = () => state.user.role === 'operator';
const skeleton = '<div class="skeleton" role="status" aria-label="Yuklanmoqda"><i></i><i></i><i></i><i></i></div>';
const shortcut = (key, title, mark, count = 0) =>
  `<button type="button" data-view="${key}" aria-current="${state.page === key ? 'page' : 'false'}">${icon(mark,20)}<span>${title}</span>${count ? '<b>'+count+'</b>' : ''}</button>`;
function nav() {
  const pages = ['list', 'map', ...(isOp() ? ['trips'] : []), 'stats', 'docs', 'messages'];
  const count = state.rows.filter((r) => isOp() ? r.oNew : r.cNew).length;
  const u=state.user;
  $('#nav').innerHTML = pages.map(k => shortcut(k,titles[k],marks[k],k==='messages'?count:0)).join('');
  $('#navExtra').innerHTML = shortcut('profile','Profil','Settings') +
    '<button type="button" data-qr>'+icon('QrCode')+'QR orqali kirish</button>';
  $('#mobileNav').innerHTML = ['list','map',isOp()?'trips':'stats','messages'].map(k =>
    shortcut(k,titles[k],marks[k],k==='messages'?count:0)).join('')+
    `<button type="button" data-menu aria-current="${['profile','docs',...(isOp()?['stats']:[])].includes(state.page)?'page':'false'}">${icon('Menu')}<span>Yana</span></button>`;
  document.querySelectorAll('[data-role]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.role === u.role));
  });
  $('.roleSwitch').hidden = !!u.cloud;
  $('#activeRole').textContent = u.cloud ? (isOp() ? 'Operator' : 'Korxona') : '';
  $('#activeRole').hidden = !u.cloud;
  $('#notice').innerHTML = icon('Bell',21)+(count?'<i></i>':'');
  $('#notice').setAttribute('aria-label',count?'O‘qilmagan xabarlar · '+count:'Xabarlar');
  const guest = u.guest && !isOp();
  const label = guest?'Mehmon':isOp()?'Operator':u.name;
  $('#account').innerHTML = `<span class="avatar">${u.guest?icon(isOp()?'UserRound':'CircleUserRound',22):esc(u.name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase())}</span><span>${esc(label)}</span>${icon('ChevronRight',15)}`;
  $('#account').setAttribute('aria-current',state.page==='profile'?'page':'false');
  const action = guest?'Kirish':'Chiqish';
  $('#logout').setAttribute('aria-label',action);
  $('#logout').innerHTML = icon(guest?'LogIn':'LogOut',18)+action;
  $('#storage').innerHTML = `<span>${icon(u.cloud?'ShieldCheck':'Smartphone',16)}${u.cloud?'Supabase':u.temporary?'Vaqtinchalik rejim':'Mahalliy rejim'}</span><small>${u.cloud?'Hisobingiz bulutga ulangan.':u.temporary?'Sahifa yopilguncha ishlaydi.':isOp()?'Sinov uchun shu hisobdagi arizalar ko‘rinadi.':'Ma’lumotlar shu brauzerda saqlanadi.'}</small>`;
  $('#demoToggle').hidden = !state.hasSamples;
  $('#demoToggle input').checked = !state.hideSamples;
  showConnection();
}

function showConnection(){
  if(!$('#connection'))return;
  if (state.user?.temporary){
    $('#connection').hidden=false;
    $('#connection').textContent='Vaqtinchalik rejim. Sahifa yangilansa, ma’lumotlar o‘chadi.';
    return;
  }
  $('#connection').hidden = navigator.onLine;
  $('#connection').textContent = state.user?.cloud?'Internet uzildi. Serverga ulanish uchun tarmoqni tekshiring.':'Oflayn rejim · Arizalar shu brauzerda saqlanadi.';
}
window.addEventListener('online', showConnection);
window.addEventListener('offline', showConnection);

function animateView(el) {
  el.classList.remove('v2-enter');
  void el.offsetWidth;
  el.classList.add('v2-enter');
}
function view() {
  if (!state.user || !$('#content')) return;
  const key = location.hash.slice(1);
  state.page = Object.hasOwn(titles, key) && (key !== 'trips' || isOp()) ? key : 'list';
  nav();
  document.title = titles[state.page] + ' · LP';
  const content = $('#content');
  const changed = content.dataset.page !== state.page || content.dataset.roleName !== state.user.role;
  content.dataset.page = state.page;
  content.dataset.roleName = state.user.role;
  if (state.page === 'profile') profile();
  else if (['map', 'trips'].includes(state.page)) renderMaps(state.page);
  else renderPickups(state.page);
  if (changed) animateView(content);
}
function leave(signUp = false) {
  closeModal();
  state.user = null;
  state.csrf = null;
  state.rows = [];
  state.page = 'list';
  history.replaceState(null, '', location.pathname);
  login(signUp);
  window.scrollTo(0, 0);
}
function moreMenu(){
  modal('Barcha bo‘limlar',`<nav class="moreMenu">${$('#nav').innerHTML}${$('#navExtra').innerHTML}
    <label class="sampleChoice" ${state.hasSamples?'':'hidden'}><input type="checkbox" data-sample ${state.hideSamples?'':'checked'}>Namuna arizalar</label>
    ${document.fullscreenEnabled ? '<button data-full>'+icon('Smartphone')+(document.fullscreenElement?'To‘liq ekrandan chiqish':'To‘liq ekran')+'</button>' : ''}<button data-end>${$('#logout').innerHTML}</button></nav><div class="modeNote">${$('#storage').innerHTML}</div>`);
}
async function enter(data) {
  if (!data?.user) return login();
  Object.assign(state, data, {rows: [],hasSamples:false});
  shell.innerHTML = `<div class="appGrid">
    <aside class="sidebar">
      ${brand}
      <div class="sideLabel">Boshqaruv</div>
      <nav id="nav" aria-label="Asosiy bo‘limlar"></nav>
      <div class="sideLabel">Sozlamalar</div>
      <nav id="navExtra" aria-label="Qo‘shimcha bo‘limlar"></nav>
      <div class="sideBottom">
        <label class="sampleChoice" id="demoToggle" hidden><input type="checkbox" data-sample>Namuna arizalar</label>
        <div class="modeNote" id="storage"></div>
        <button id="logout"></button>
      </div>
    </aside>
    <div class="surface">
      <header class="top">
        <button class="mobileBrand" data-view="list" aria-label="Asosiy sahifa"><img src="assets/images/logo.png" alt="LP" width="48"></button>
        <div class="place">${icon('MapPin',18)} <span>Termiz</span><i></i>${icon('CalendarDays',17)} <span>${dateLabel(today())}</span></div>
        <div class="roleSwitch" role="group" aria-label="Rejimni tanlash">
          <button type="button" data-role="company">${icon('Building2',16)}Korxona</button>
          <button type="button" data-role="operator">${icon('Truck',17)}Operator</button>
        </div><strong id="activeRole" hidden></strong>
        <button id="notice" class="iconButton" data-view="messages"></button>
        <button id="account" data-view="profile" aria-label="Profil"></button>
      </header>
      <div id="connection" role="status" hidden></div>
      <main class="main" id="content">${skeleton}</main>
      <footer class="bottom"><span>LP · MED-AKSON</span><span>Vaqtlar Toshkent vaqti bilan</span></footer>
    </div>
    <nav id="mobileNav" aria-label="Mobil menyu"></nav>
  </div>`;
  $('#logout').onclick=e=>busy(e.currentTarget,async()=>{
    if(state.user.guest && !isOp()) return leave();
    const logout=await api('/auth/logout',{method:'POST'});
    history.replaceState(null,'',location.pathname);
    sessions?.postMessage('change');
    await enter(await api('/auth/session'));
    toast(logout.localOnly?'Brauzerdan chiqdingiz. Server sessiyasi tugaguncha faol qolishi mumkin.':'Hisobdan chiqdingiz.');
  });
  document.querySelectorAll('[data-role]').forEach((btn) => {
    btn.onclick = () => {
      const role = btn.dataset.role;
      if (state.user?.role === role) return;
      busy(btn,async()=>{
        const res=await api('/auth/switch-role',{method:'POST',body:{role}});
        Object.assign(state,res,{rows:[]});
        if (state.page==='trips' && role!=='operator') history.replaceState(null,'','#list');
        await refresh();
        sessions?.postMessage('role');
        window.scrollTo({top:0,behavior:'instant'});
      });
    };
  });
  nav();
  try {
    await refresh();
  } catch (e) {
    if ($('#content'))
      $('#content').innerHTML =
        `<div class="card empty"><p>${esc(e.message)}</p><button class="btn" id="retry">Yangilash</button></div>`;
    if ($('#retry')) $('#retry').onclick = () => location.reload();
  }
}
function profile() {
  const u = state.user;
  const invitation = `<section class="card panel entryInvite stack"><h2>${icon('UserRoundPlus')}Mehmon rejimi</h2>
    <p class="muted">Ariza berish uchun hisob shart emas. ${useSupabase()?'Mehmon arizalari shu brauzerda qoladi. Serverga yuborish uchun hisobga kiring.':'Hisob ochsangiz, ushbu brauzerdagi shaxsiy arizalaringiz hisobga biriktiriladi.'}</p>
    <button class="btn" data-auth-open="signup">Ro‘yxatdan o‘tish</button><button class="btn secondary" data-auth-open="login">Hisobga kirish</button></section>`;
  if (u.demo && isOp()){
    $('#content').innerHTML=`<section class="panel card stack"><h1>Mahalliy operator</h1><p class="muted">Bu sinov rejimida faqat joriy hisobning arizalari ko‘rinadi. Profilni tahrirlash uchun Korxona rejimiga qayting.</p><div><button class="btn" data-view="trips">Reyslarni rejalash</button></div></section>`;
    return;
  }
  $('#content').innerHTML =
    `<div class="sectionTitle"><div><div class="eyebrow">${isOp() ? 'LP operatori' : 'Korxona'}</div><h1>Profil sozlamalari</h1></div></div>
   <div class="profileCols">
   <section class="card panel"><h2>${icon('Building2')} Aloqa ma’lumotlari</h2>
    <p class="muted">O‘zgarishlar yangi arizalarda aks etadi.</p>
    <form class="form-grid" id="contactForm">${u.guest?'':'<label>Kirish emaili<input value="'+esc(u.email)+'" readonly></label>'}${contactFields(u.guest && u.name==='Mehmon'?{...u,name:''}:u)}${warning}<div class="full"><button class="btn" type="submit">${icon('Save')} Saqlash</button></div></form>
   </section>
   <div class="stack">
    ${u.guest ? invitation : ''}
    ${isOp() ? '' : '<section id="telegram" class="card panel">Telegram holati tekshirilmoqda…</section>'}
    <section class="card panel" ${u.guest?'hidden':''}><h2>${icon('KeyRound')} Parolni o‘zgartirish</h2>
    <form class="stack" id="passwordForm">${secretInput('Amaldagi parol', 'current') + secretInput('Yangi parol', 'password', true) + secretInput('Yangi parolni takrorlang', 'repeat', true) + notes + warning}
    <button class="btn secondary" type="submit">Parolni yangilash</button></form></section>
   </div></div>`;
  bindForm('#contactForm', async (data) => {
    const result = await api('/auth/profile', { method: 'PATCH', body: data });
    state.user = result.user;
    nav();
    toast('Profil saqlandi.');
  });
  if (!u.guest) bindForm('#passwordForm', async (data, form) => {
    Object.assign(state, await api('/auth/password', { method: 'PATCH', body: data }));
    sessions?.postMessage('change');
    form.reset();
    toast('Parol yangilandi.');
  });
  if (!isOp()) telegram();
}
async function telegram(result) {
  const el = $('#telegram');
  if (!el) return;
  try {
    const t = result || (await api('/telegram'));
    if (!el.isConnected) return;
    el.innerHTML = `<h2>${icon('Send')} Telegram eslatmalari</h2>
      <p class="muted">${!t.enabled ? 'Eslatma vaqtini saqlashingiz mumkin. Bot alohida server ulanganda faollashadi.' : t.linked ? 'Telegram ulangan. Mashina kelishidan oldin xabar olasiz.' : 'Kelishilgan vaqt yaqinlashganda Telegram orqali xabar oling.'}</p>
      <label>Eslatma vaqti<select id="lead">${[15, 30, 60].map((n) => `<option value="${n}" ${t.lead === n ? 'selected' : ''}>${n} daqiqa oldin</option>`).join('')}</select></label>
      <div class="actions">${t.linked ? '<button class="btn secondary" id="unlink">Ulanishni uzish</button>' : t.url ? `<a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(t.url)}">Telegramda ochish ${icon('ExternalLink', 16)}</a>` : t.enabled ? '<button class="btn" id="link">Botni ulash</button>' : ''}
      <button class="btn ghost small" id="recheck">${icon('RefreshCw', 16)} Holatni tekshirish</button></div>`;
    $('#lead').onchange = (e) =>
      busy(e.target, async () => {
        const value = await api('/telegram', { method: 'PATCH', body: { lead: Number(e.target.value) } });
        await telegram({ ...value, url: t.url });
        toast('Eslatma vaqti saqlandi.');
      });
    $('#recheck').onclick = () => telegram();
    if ($('#link'))
      $('#link').onclick = (e) =>
        busy(e.currentTarget, async () => telegram(await api('/telegram/link', { method: 'POST' })));
    if ($('#unlink'))
      $('#unlink').onclick = (e) =>
        busy(e.currentTarget, async () => telegram(await api('/telegram', { method: 'DELETE' })));
  } catch (e) {
    el.textContent = e.message;
  }
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-view]'),
    eye = e.target.closest('[data-eye]');
  if (btn) return go(btn.dataset.view);
  if (e.target.closest('[data-menu]')) return moreMenu();
  if (e.target.closest('[data-qr]')) return busy(e.target.closest('[data-qr]'),async()=> (await import('./access.js')).openQr());
  if (e.target.closest('[data-full]')) return busy(e.target.closest('[data-full]'),async()=>{ closeModal(); await (await import('./access.js')).fullscreen(); });
  if (e.target.closest('[data-end]')) {closeModal();$('#logout').click();return;}
  const auth = e.target.closest('[data-auth-open]');
  if(auth)return leave(auth.dataset.authOpen==='signup');
  if (eye) {
    const inp = eye.previousElementSibling;
    const open = inp.type === 'password';
    inp.type = open ? 'text' : 'password';
    eye.innerHTML = icon(open ? 'EyeOff' : 'Eye', 19);
    eye.setAttribute('aria-label', open ? 'Parolni yashirish' : 'Parolni ko‘rsatish');
  }
});
document.addEventListener('change',async(e)=>{
  if(!e.target.matches('[data-sample]'))return;
  state.hideSamples=!e.target.checked;
  try {localStorage.setItem('lp_hide_samples',state.hideSamples?'1':'0')} catch{}
  closeModal();
  try{await refresh()}catch(err){toast(err.message,'error')}
});
document.addEventListener('view', view);
document.addEventListener('expired', () => {
  leave();
  toast('Hisobga qayta kiring.', 'error');
});
window.addEventListener('hashchange', () => {
  closeModal();
  view();
  window.scrollTo(0, 0);
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
let syncing = false;
async function sync() {
  if (!state.user?.cloud || syncing || !state.user || document.hidden || $('#dialog').open) return;
  syncing = true;
  try {
    const user = state.user;
    const { rows } = await api('/pickups');
    if (user !== state.user || $('#dialog').open) return;
    const visible=selectRows(rows);
    if (JSON.stringify(visible) !== JSON.stringify(state.rows)) {
      state.rows = visible;
      nav();
      if (
        ['messages', 'list', 'docs', 'stats', 'map'].includes(state.page) &&
        !document.activeElement.matches('input,textarea,select')
      )
        view();
      const unread=visible.filter(r=>isOp()?r.oNew:r.cNew).length;
      toast(unread?unread+' ta arizada yangi xabar bor.':'Ma’lumotlar yangilandi.');
    }
  } catch {
    /* Next poll retries quietly. */
  } finally {
    syncing = false;
  }
}
if (useSupabase()) {
  setInterval(sync, 25000);
  document.addEventListener('visibilitychange', sync);
}
api('/auth/session')
  .then(enter)
  .catch((e) => {
    shell.innerHTML = `<div class="boot"><p>${esc(e.message)}</p><button class="btn">Qayta urinish</button></div>`;
    $('.boot button').onclick = () => location.reload();
    if (useSupabase()){
      const guest=document.createElement('button');
      guest.className='btn secondary';
      guest.textContent='Mehmon sifatida davom etish';
      guest.onclick=()=>busy(guest,async()=>enter(await api('/auth/guest',{method:'POST'})));
      $('.boot').append(guest);
    }
  });

// Only public, same-origin assets are available offline. Cloud changes must reach the server.
if ('serviceWorker' in navigator && isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    if(!navigator.onLine) toast('Oflayn nusxani yangilab bo‘lmadi.','error');
  });
}
