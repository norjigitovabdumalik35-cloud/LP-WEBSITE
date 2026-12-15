// The original data model and road graph use a linear 2000 × 1050 grid.
// Keep that storage format. Only the online tiles use Web Mercator pixels.
import { CONFIG } from './config.js';

const west = 67.19, east = 67.355, north = 37.264, south = 37.195;
const width = 2000, height = 1050;
const tileSource = CONFIG.MAP_TILES ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const searchSource = CONFIG.MAP_PHOTON ?? 'https://photon.komoot.io';
const center = [995, 426];
const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
const round = n => Math.round(n * 10000) / 10000;
const valid = p => Array.isArray(p) && p.length === 2 && p.every((v, i) =>
  Number.isFinite(v) && v >= 0 && v <= (i ? height : width));
const grid = (lat, lon) => [
  round(width * (lon - west) / (east - west)),
  round(height * (north - lat) / (north - south)),
];
const latLon = ([x, y]) => [north - y * (north - south) / height, west + x * (east - west) / width];
export const coords = p => valid(p) ? latLon(p).map(n => n.toFixed(6)).join(', ') : 'Nuqta tanlanmagan';
const tileY = lat => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2;
const tileX = lon => (lon + 180) / 360;
const x0 = tileX(west), y0 = tileY(north);
const spanX = tileX(east) - x0, spanY = tileY(south) - y0;
const fromGrid = ([x, y]) => [x / width, (tileY(latLon([x, y])[0]) - y0) / spanY];
export const pos = pt => valid(pt) ? `left:${pt[0] / 20}%;top:${fromGrid(pt)[1] * 100}%` : 'display:none';
const toGrid = ([u, v]) => grid(Math.atan(Math.sinh(Math.PI * (1 - 2 * (y0 + v * spanY)))) * 180 / Math.PI, west + u * (east - west));

// Label positions from the included OpenFreeMap vector map. These are approximate landmarks only.
const places = [
  ['Qahramon', 748, 37.2], ['Kattagarma', 818.4, 242.2], ['Mehridaryo', 826.9, 627.8],
  ['Istiqlol', 961.5, 702.2], ['Termiz', 1129.1, 300.7], ['Islom Karimov', 1374.9, 420.2],
  ['Termiz porti', 1346, 1004], ['Manguzar', 1639.8, 213.6],
];
const norm = text => text.toLowerCase().replace(/[‘’ʻʼ']/g, '').replace(/termez/g, 'termiz');
const localSearch = q => places.filter(([name]) => norm(name).includes(norm(q)))
  .map(([name, x, y]) => ({ point: [x, y], name: name === 'Termiz' ? name : 'Termiz, ' + name, approximate: true }));
const cache = new Map();
async function photon(path, params, signal) {
  const url = searchSource + '/' + path + '?' + new URLSearchParams(params);
  if (cache.has(url)) return cache.get(url);
  if (!navigator.onLine || !searchSource) throw Error('offline');
  const res = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin' });
  if (!res.ok) throw Error('service');
  const data = await res.json();
  const results = [];
  for (const feature of data.features || []) {
    const [lon, lat] = feature.geometry?.coordinates || [];
    const p = feature.properties || {};
    const point = grid(lat, lon);
    if (!valid(point) || (p.countrycode && p.countrycode.toUpperCase() !== 'UZ')) continue;
    const street = [p.street, p.housenumber].filter(Boolean).join(' ');
    const name = [...new Set([p.city || 'Termiz', p.district, p.locality, street, p.name].filter(Boolean))]
      .join(', ').slice(0, 240);
    if (name && !results.some(r => r.name === name)) results.push({ name, point });
  }
  if (cache.size >= 64) cache.delete(cache.keys().next().value);
  cache.set(url, results);
  return results;
}

export const credit = `<div class="credit"><a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></div>`;
export function mapBox(icon, overlay = '', picker = false) {
  const tool = (key, label, glyph) => `<button type="button" data-geo="${key}" title="${label}" aria-label="${label}">${icon(glyph, 19)}</button>`;
  return `<lp-geo class="mapwrap">
    <div class="geo-stage${picker ? ' pick' : ''}" tabindex="0" role="group" aria-label="Termiz xaritasi. Yo‘nalish tugmalari bilan siljiting. Plus yoki minus bilan masshtabni o‘zgartiring.${picker ? ' Markazni tanlash uchun Enter tugmasini bosing.' : ''}">
      <div class="geo-sheet">
        <img class="geo-local" alt="Termiz shahri" draggable="false" loading="${picker ? 'lazy' : 'eager'}" src="assets/maps/termez.svg">
        <div class="geo-tiles"></div>
        ${overlay}
      </div>
    </div>
    <div class="mapTools">
      ${tool('in', 'Yaqinlashtirish', 'Plus')}${tool('out', 'Uzoqlashtirish', 'Minus')}
      ${tool('center', 'Xaritani markazlash', 'LocateFixed')}
      ${picker ? tool('gps', 'Joylashuvimni aniqlash', 'Navigation') : ''}
    </div>
    <button type="button" class="geo-offline" data-geo="retry" hidden></button>
    ${credit}
  </lp-geo>`;
}

export function locationField(icon, xy) {
  const point = valid(xy) ? xy : null;
  return `<details class="locator full">
    <summary>${icon('MapPin', 17)} Termiz xaritasida belgilash <small>${point ? 'Belgilangan' : 'Ixtiyoriy'}</small></summary>
    <p class="muted">Joyni bosing yoki izlang. Qidiruv va tanlangan nuqta Photon xizmatiga yuboriladi.</p>
    <div class="geo-search">
      <input class="geo-query" type="search" autocomplete="off" maxlength="140" placeholder="Ko‘cha yoki koordinata" aria-label="Termizdan manzil izlash" enterkeyhint="search">
      <button type="button" class="btn" data-geo="search" aria-label="Manzilni izlash">${icon('Search', 19)}</button>
    </div>
    <div class="geo-results"></div>
    ${mapBox(icon, `<span class="dotpin" style="${pos(point)}"></span>`, true)}
    <div class="geo-readout"><span class="coords">${coords(point)}</span><button class="btn small ghost" type="button" data-geo="clear" data-clearpin ${point ? '' : 'hidden'}>O‘chirish</button></div>
    <div class="geo-note" role="status"></div>
    <div class="geo-buttons">
      <button type="button" class="btn small secondary" data-geo="apply" hidden>Manzilni almashtirish</button>
      <button type="button" class="btn small" data-geo="confirm" ${point ? '' : 'hidden'}>${icon('Check', 17)} Nuqtani tasdiqlash</button>
    </div>
    <input type="hidden" name="point" value="${point ? point.join(',') : ''}"></details>`;
}
export function readPoint(form) {
  const raw = form.querySelector('[name=point]')?.value;
  const p = raw ? raw.split(',').map(Number) : null;
  return valid(p) ? p : null;
}
function notify(field, value) {
  field.value = value;
  for (const name of ['input', 'change']) field.dispatchEvent(new Event(name, { bubbles: true }));
}

// Each map owns its observers, requests and listeners. Dialog rerenders detach them.
class GeoMap extends HTMLElement {
  connectedCallback() {
    queueMicrotask(() => {
      if (!this.isConnected || this.stop) return;
      this.stop = new AbortController();
      const { signal } = this.stop;
      this.stage = this.querySelector('.geo-stage');
      this.sheet = this.querySelector('.geo-sheet');
      this.tiles = this.querySelector('.geo-tiles');
      this.badge = this.querySelector('.geo-offline');
      this.field = this.closest('.locator');
      this.pointerEvents(signal);
      if (this.field) this.bindField(signal);
      this.localError = false;
      const img = this.querySelector('.geo-local');
      img.onerror = () => { this.localError = true; this.status(); };
      if (img.complete && !img.naturalWidth) img.onerror();
      this.blocked = !navigator.onLine || !tileSource;
      const react = () => this.resetLayer();
      window.addEventListener('online', react, { signal });
      window.addEventListener('offline', react, { signal });
      (this.field || this).addEventListener('click', e => {
        const key = e.target.closest('[data-geo]')?.dataset.geo;
        if (key) this.action(key);
      }, { signal });
      this.observer = new ResizeObserver(() => {
        if (!this.stage.clientWidth || !this.stage.clientHeight) return;
        if (!this.zoom) this.resetView();
        else this.draw();
      });
      this.observer.observe(this.stage);
    });
  }
  disconnectedCallback() {
    this.stop?.abort();
    this.stop = null;
    this.observer?.disconnect();
    this.cancelSearch();
    clearTimeout(this.drawTimer);
    clearTimeout(this.tileTimer);
    cancelAnimationFrame(this.frame);
  }
  resetView() {
    const pts = this.field && this.pin ? [this.pin] : (this.locations || []).filter(valid);
    if (!pts.length) return this.moveTo(center, 14);
    let left = width, top = height, right = 0, bottom = 0;
    for (const [x, y] of pts) {
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    const fitX = Math.max(1, this.stage.clientWidth - 120) * width / Math.max(1, right - left) / spanX;
    const fitY = Math.max(1, this.stage.clientHeight - 130) * height / Math.max(1, bottom - top) / spanY;
    this.moveTo([(right + left) / 2, (bottom + top) / 2], Math.min(16, Math.floor(Math.log2(Math.min(fitX, fitY) / 256))));
  }
  moveTo(pt, zoom = 16) {
    this.mid = fromGrid(pt);
    this.zoom = clamp(zoom, 11, 19);
    this.draw();
  }
  draw() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    if (!w || !h || (this.field && !this.field.open)) return;
    if (!this.mid || !this.zoom) return this.resetView();
    this.minZoom = clamp(Math.log2(Math.min(Math.max(1, w - 75) / spanX, Math.max(1, h - 95) / spanY) / 256), 11, 14);
    this.zoom = Math.max(this.zoom, this.minZoom);
    const scale = 256 * 2 ** this.zoom;
    this.w = spanX * scale;
    this.h = spanY * scale;
    // Leave a margin for edge markers, especially under the controls.
    const clip = (c, size, view) => {
      const limit = Math.max(0, (view / 2 - 58) / size);
      return limit >= .5 ? .5 : clamp(c, limit, 1 - limit);
    };
    this.mid = [clip(this.mid[0], this.w, w), clip(this.mid[1], this.h, h)];
    this.x = w / 2 - this.mid[0] * this.w;
    this.y = h / 2 - this.mid[1] * this.h;
    this.sheet.style.width = this.w + 'px';
    this.sheet.style.height = this.h + 'px';
    this.sheet.style.transform = `translate3d(${this.x}px,${this.y}px,0)`;
    this.querySelector('[data-geo=in]').disabled = this.zoom >= 19;
    this.querySelector('[data-geo=out]').disabled = this.zoom <= this.minZoom;
    this.status();
    clearTimeout(this.drawTimer);
    this.drawTimer = setTimeout(() => this.paintTiles(), 135);
  }
  status() {
    this.badge.hidden = !this.blocked;
    this.badge.disabled = !tileSource && !this.localError;
    if (this.badge.disabled) {
      this.badge.textContent = 'Mahalliy xarita';
      return;
    }
    this.badge.textContent = this.localError
      ? 'Xarita yuklanmadi. Qayta urinish'
      : 'Onlayn xarita ochilmadi. Mahalliy xarita · Qayta urinish';
  }
  resetLayer() {
    this.blocked = !navigator.onLine || !tileSource;
    if (this.localError && navigator.onLine) {
      const img = this.querySelector('.geo-local');
      img.onload = () => { this.localError = false; this.status(); };
      img.src = 'assets/maps/termez.svg';
    }
    this.tiles.replaceChildren();
    this.draw();
  }
  paintTiles() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    if (this.blocked || !w || !h || !this.isConnected || (this.field && !this.field.open)) return;
    const z = Math.round(this.zoom), n = 2 ** z, size = 256 * 2 ** (this.zoom - z);
    const ox = x0 * n, oy = y0 * n;
    const firstX = Math.floor(ox + Math.max(0, -this.x) / size);
    const firstY = Math.floor(oy + Math.max(0, -this.y) / size);
    const lastX = Math.ceil(ox + Math.min(this.w, w - this.x) / size);
    const lastY = Math.ceil(oy + Math.min(this.h, h - this.y) / size);
    const old = new Map([...this.tiles.children].map(img => [img.dataset.key, img]));
    const fail = () => {
      if (!this.isConnected) return;
      this.blocked = true;
      this.tiles.replaceChildren();
      this.status();
    };
    for (let x = firstX; x < lastX; x++) {
      for (let y = firstY; y < lastY; y++) {
        const key = [z, x, y].join('/');
        let img = old.get(key);
        if (!img) {
          img = new Image();
          img.alt = '';
          img.dataset.key = key;
          img.referrerPolicy = 'strict-origin-when-cross-origin';
          img.onerror = () => { if (img.isConnected) fail(); };
          img.src = tileSource.replace('{z}', z).replace('{x}', x).replace('{y}', y);
          this.tiles.append(img);
        }
        old.delete(key);
        img.style.left = (x - ox) * size + 'px';
        img.style.top = (y - oy) * size + 'px';
        img.style.width = img.style.height = (size + .35) + 'px';
      }
    }
    old.forEach(img => img.remove());
    clearTimeout(this.tileTimer);
    this.tileTimer = setTimeout(() => {
      if ([...this.tiles.children].some(img => !img.complete)) fail();
    }, 6500);
  }
  pointerEvents(signal) {
    const stage = this.stage;
    const pointers = new Map();
    const position = e => {
      const r = stage.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const gesture = () => {
      const [a, b] = pointers.values();
      if (!b) return { x: a[0], y: a[1], span: 1 };
      return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, span: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) };
    };
    let start, moved;
    const begin = () => {
      const g = gesture();
      start = { ...g, u: (g.x - this.x) / this.w, v: (g.y - this.y) / this.h, z: this.zoom };
    };
    const transform = (u, v, x, y, z) => {
      this.zoom = clamp(z, this.minZoom || 11, 19);
      const scale = 256 * 2 ** this.zoom;
      this.mid = [u + (stage.clientWidth / 2 - x) / (scale * spanX), v + (stage.clientHeight / 2 - y) / (scale * spanY)];
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => this.draw());
    };
    stage.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('button') || !this.w || pointers.size >= 2) return;
      pointers.set(e.pointerId, position(e));
      stage.setPointerCapture(e.pointerId);
      moved = pointers.size > 1;
      begin();
    }, { signal });
    stage.addEventListener('pointermove', e => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, position(e));
      const g = gesture();
      moved ||= Math.hypot(g.x - start.x, g.y - start.y) > 5;
      if (moved) transform(start.u, start.v, g.x, g.y, start.z + Math.log2(g.span / start.span));
    }, { signal });
    const finish = e => {
      if (!pointers.delete(e.pointerId)) return;
      if (pointers.size) return begin();
      if (moved || e.type !== 'pointerup' || !this.field) return;
      const [x, y] = position(e);
      const pt = toGrid([(x - this.x) / this.w, (y - this.y) / this.h]);
      if (valid(pt)) this.selectPoint(pt);
      else this.note.textContent = 'Termiz xaritasi ichidan joy tanlang.';
    };
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(name, finish, { signal });
    stage.addEventListener('wheel', e => {
      if (e.ctrlKey || !this.w || !stage.matches(':focus')) return;
      e.preventDefault();
      const [x, y] = position(e);
      transform((x - this.x) / this.w, (y - this.y) / this.h, x, y, Math.round(this.zoom) - Math.sign(e.deltaY));
    }, { passive: false, signal });
    stage.addEventListener('keydown', e => {
      if (e.target !== stage) return;
      const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const move = offsets[e.key];
      if (move) {
        this.mid = [this.mid[0] + move[0] * 55 / this.w, this.mid[1] + move[1] * 55 / this.h];
        this.draw();
      } else if (e.key === '+' || e.key === '=') this.action('in');
      else if (e.key === '-') this.action('out');
      else if (e.key === 'Enter' && this.field) this.selectPoint(toGrid(this.mid));
      else return;
      e.preventDefault();
    }, { signal });
  }
  action(key) {
    if (key === 'center') return this.resetView();
    if (key === 'retry') return this.resetLayer();
    if (key === 'in' || key === 'out') {
      this.zoom = clamp(Math.round(this.zoom) + (key === 'in' ? 1 : -1), 11, 19);
      return this.draw();
    }
    if (!this.field) return;
    if (key === 'gps') this.gps();
    if (key === 'clear') this.selectPoint(null);
    if (key === 'search') this.search();
    if (key === 'apply' && this.suggestion) this.applyAddress();
    if (key === 'confirm' && this.pin) {
      // A lookup still in progress can fill a blank address. Never replace a manual entry.
      if (this.address?.value.trim() || !this.address) this.cancelSearch();
      this.note.textContent = 'Nuqta biriktirildi. Manzilni tekshiring.';
      this.field.open = false;
      this.field.querySelector('summary').focus({ preventScroll: true });
    }
  }
  bindField(signal) {
    const find = selector => this.field.querySelector(selector);
    this.input = find('[name=point]');
    this.address = this.field.closest('form')?.querySelector('[name=address]');
    this.pin = readPoint(this.field);
    this.dot = find('.dotpin');
    this.query = find('.geo-query');
    this.results = find('.geo-results');
    this.note = find('.geo-note');
    this.apply = find('[data-geo=apply]');
    this.query.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      this.search();
    }, { signal });
    this.query.addEventListener('input', () => {
      this.cancelSearch();
      this.results.replaceChildren();
      this.note.textContent = '';
    }, { signal });
    this.field.addEventListener('toggle', () => {
      if (this.field.open && this.stage.clientWidth) this.resetView();
    }, { signal });
  }
  cancelSearch() {
    this.ticket = (this.ticket || 0) + 1;
    clearTimeout(this.searchTimer);
    clearTimeout(this.expiry);
    this.lookup?.abort();
    this.query?.removeAttribute('aria-busy');
    return this.ticket;
  }
  async lookupPlaces(path, params) {
    this.lookup = new AbortController();
    const current = this.lookup;
    this.expiry = setTimeout(() => current.abort(), 5500);
    try {
      return await photon(path, params, current.signal);
    } finally {
      if (current === this.lookup) clearTimeout(this.expiry);
    }
  }
  async search() {
    const q = this.query.value.trim();
    const ticket = this.cancelSearch();
    this.apply.hidden = true;
    this.results.replaceChildren();
    if (q.length < 2) {
      this.note.textContent = 'Manzil yoki 37.23, 67.27 ko‘rinishida koordinata kiriting.';
      this.query.focus();
      return;
    }
    const pair = q.match(/^(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)$/);
    if (pair) {
      const point = grid(Number(pair[1]), Number(pair[2]));
      if (!valid(point)) {
        this.note.textContent = 'Bu koordinata xarita chegarasidan tashqarida.';
        return;
      }
      this.moveTo(point);
      return this.selectPoint(point);
    }
    this.note.textContent = 'Manzil izlanmoqda…';
    this.query.setAttribute('aria-busy', 'true');
    const local = localSearch(q);
    const show = options => {
      this.results.replaceChildren();
      for (const place of options.slice(0, 6)) {
        const item = document.createElement('button');
        item.type = 'button';
        item.textContent = place.name + (place.approximate ? ' · taxminiy mo‘ljal' : '');
        item.onclick = () => {
          this.query.value = place.name;
          this.moveTo(place.point);
          this.selectPoint(place.point, place.name, place.approximate);
        };
        this.results.append(item);
      }
    };
    show(local);
    let options = [], failed = false;
    try {
      options = await this.lookupPlaces('api', { q, bbox: [west, south, east, north].join(','), limit: 6 });
    } catch {
      failed = true;
    }
    if (ticket !== this.ticket) return;
    this.query.removeAttribute('aria-busy');
    show([...options, ...local.filter(p => !options.some(o => o.name === p.name))]);
    this.note.textContent = failed
      ? 'Onlayn qidiruv ishlamadi. Mahalliy mo‘ljal, koordinata yoki xaritadan foydalaning.'
      : this.results.children.length ? 'Natijadan joyni tanlang.' : 'Manzil topilmadi. Xaritaga belgi qo‘ying.';
  }
  gps() {
    const ticket = this.cancelSearch();
    const error = () => {
      if (ticket === this.ticket) this.note.textContent = 'Joylashuv aniqlanmadi. HTTPS va joylashuv ruxsatini tekshiring yoki nuqtani qo‘lda belgilang.';
    };
    if (!navigator.geolocation || !window.isSecureContext) return error();
    this.note.textContent = 'Joylashuv aniqlanmoqda…';
    navigator.geolocation.getCurrentPosition(({ coords: c }) => {
      if (this.ticket !== ticket) return;
      const point = grid(c.latitude, c.longitude);
      if (!valid(point)) {
        this.note.textContent = 'Joylashuvingiz Termiz xaritasi chegarasidan tashqarida.';
        return;
      }
      this.moveTo(point);
      this.selectPoint(point);
    }, error, { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 });
  }
  selectPoint(point, name, approximate = false) {
    const ticket = this.cancelSearch();
    this.pin = point;
    this.dot.style.cssText = pos(point);
    this.field.querySelector('.coords').textContent = coords(point);
    this.field.querySelector('summary small').textContent = point ? 'Belgilangan' : 'Ixtiyoriy';
    for (const btn of this.field.querySelectorAll('[data-geo=confirm],[data-geo=clear]')) btn.hidden = !point;
    this.results.replaceChildren();
    this.suggestion = '';
    this.apply.hidden = true;
    this.note.textContent = '';
    if (this.autoAddress && this.address?.value === this.autoAddress) notify(this.address, '');
    this.autoAddress = '';
    notify(this.input, point ? point.join(',') : '');
    if (!point) return;
    if (name) return this.suggest(name, approximate);
    this.note.textContent = 'Nuqta biriktirildi. Manzil aniqlanmoqda…';
    const [lat, lon] = latLon(point).map(n => n.toFixed(6));
    this.searchTimer = setTimeout(async () => {
      let match;
      try {
        [match] = await this.lookupPlaces('reverse', { lat, lon, radius: 0.25, limit: 1 });
      } catch { /* Coordinates remain usable without a geocoding service. */ }
      if (ticket !== this.ticket) return;
      if (match) this.suggest(match.name, true);
      else this.note.textContent = this.address
        ? 'Nuqta biriktirildi. Manzil aniqlanmadi, uni qo‘lda kiriting.'
        : 'Nuqta biriktirildi. Saqlashdan oldin joyni tekshiring.';
    }, 450);
  }
  suggest(name, approximate) {
    this.suggestion = name;
    this.note.textContent = (approximate ? 'Taxminiy manzil · ' : 'Manzil · ') + name;
    if (!this.address) return;
    if (!this.address.value.trim()) this.applyAddress();
    else this.apply.hidden = this.address.value === name;
  }
  applyAddress() {
    this.autoAddress = this.suggestion;
    notify(this.address, this.suggestion);
    this.apply.hidden = true;
    this.note.textContent = 'Taxminiy manzil · ' + this.suggestion + '. Bino va mo‘ljalni tekshiring.';
  }
}
if (!customElements.get('lp-geo')) customElements.define('lp-geo', GeoMap);
