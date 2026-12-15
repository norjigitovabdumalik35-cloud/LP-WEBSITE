import icons from './icons.js';
import { request as storeRequest } from './store.js';

export const state = { user: null, rows: [], page: 'list', csrf: null };
export const $ = (s) => document.querySelector(s);
export const icon = (name, size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || ''}</svg>`;
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const fmt = (n) =>
  Number(n)
    .toLocaleString('fr-FR', { maximumFractionDigits: 3 })
    .replace(/[\u202f\u00a0]/g, ' ');
export const today = (n = 0) => new Date(Date.now() + 18000000 + n * 86400000).toISOString().slice(0, 10);
const months = 'yanvar fevral mart aprel may iyun iyul avgust sentabr oktabr noyabr dekabr'.split(' ');
export function dateLabel(iso) {
  if (!iso) return '—';
  const [year, m, d] = iso.slice(0, 10).split('-');
  return Number(d) + '-' + months[m - 1] + ' ' + year;
}
let timer,
  sending = 0,
  serial = 0;
export function toast(msg, type = 'ok') {
  const el = $('#toast');
  const dialog = $('#dialog');
  (dialog.open ? dialog : document.body).append(el);
  el.className = type;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (el.hidden = true), 4100);
}
export async function api(url, options = {}) {
  const owner = state.user?.id;
  sending++;
  $('.loadbar').hidden = false;
  try {
    const result = await storeRequest(url, options);
    if (owner !== state.user?.id && owner != null) throw Error('Hisob o‘zgardi. Sahifani yangilang.');
    return result;
  } catch (err) {
    if (err.status === 401 && state.user && url !== '/auth/login') {
      document.dispatchEvent(new Event('expired'));
    }
    throw err;
  } finally {
    sending--;
    if (!sending) $('.loadbar').hidden = true;
  }
}
export function go(page) {
  closeModal();
  if (location.hash === '#' + page) document.dispatchEvent(new Event('view'));
  else location.hash = page;
}
try {state.hideSamples = localStorage.getItem('lp_hide_samples')==='1'} catch {}
export function selectRows(rows){
  state.hasSamples=rows.some(r=>r.demo);
  return state.hideSamples?rows.filter(r=>!r.demo):rows;
}
export async function refresh() {
  const id = ++serial;
  const { rows } = await api('/pickups');
  if (id !== serial) return;
  state.rows = selectRows(rows);
  document.dispatchEvent(new Event('view'));
}
export function modal(title, bodyHtml) {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = bodyHtml;
  const dialog = $('#dialog');
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
export function closeModal() {
  const dialog = $('#dialog');
  if (dialog.open) dialog.close();
}
$('#closeModal').innerHTML = icon('X');
$('#closeModal').onclick = closeModal;
$('#dialog').addEventListener('close', () => {
  if (!$('#dialog').open) {
    $('#modalBody').replaceChildren();
    document.body.append($('#toast'));
  }
});
$('#dialog').addEventListener('click', (ev) => {
  if (ev.target !== $('#dialog')) return;
  const r = ev.target.getBoundingClientRect();
  if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom)
    closeModal();
});
import { locationField } from './geo.js';
export { credit, pos, coords, readPoint } from './geo.js';
export const locator = xy => locationField(icon, xy);

export async function busy(button, task) {
  if (button?.disabled) return;
  if (button) {
    button.disabled = true;
    button.classList.add('loading');
  }
  try {
    return await task();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (button) {
      button.disabled = false;
      button.classList.remove('loading');
    }
  }
}
