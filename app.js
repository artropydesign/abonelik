/* Abonelik Takip — vanilla JS, veriler localStorage'da. */
(() => {
  'use strict';

  const STORAGE_KEY = 'abonelik.v1';
  const CURRENCIES = ['TRY', 'USD', 'EUR', 'GBP'];
  const COLORS = ['#14532d', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#0d9488', '#475569', '#111827'];
  const CYCLES = {
    weekly:     { label: 'Haftalık', short: 'hafta', perMonth: 52 / 12, days: 7 },
    monthly:    { label: 'Aylık',    short: 'ay',    perMonth: 1,  months: 1 },
    quarterly:  { label: '3 aylık',  short: '3 ay',  perMonth: 1 / 3,  months: 3 },
    semiannual: { label: '6 aylık',  short: '6 ay',  perMonth: 1 / 6,  months: 6 },
    yearly:     { label: 'Yıllık',   short: 'yıl',   perMonth: 1 / 12, months: 12 },
  };
  const DEFAULT_CATEGORIES = ['Eğlence', 'Müzik', 'Yazılım', 'Bulut', 'Oyun', 'Spor', 'Haber', 'Eğitim', 'Faturalar', 'Diğer'];
  const SUGGESTIONS = [
    ['Netflix', 'Eğlence'], ['Spotify', 'Müzik'], ['YouTube Premium', 'Eğlence'], ['Disney+', 'Eğlence'],
    ['Amazon Prime', 'Eğlence'], ['Apple Music', 'Müzik'], ['iCloud+', 'Bulut'], ['Google One', 'Bulut'],
    ['ChatGPT Plus', 'Yazılım'], ['Claude Pro', 'Yazılım'], ['Microsoft 365', 'Yazılım'], ['Adobe Creative Cloud', 'Yazılım'],
    ['Xbox Game Pass', 'Oyun'], ['PlayStation Plus', 'Oyun'], ['Exxen', 'Eğlence'], ['BluTV', 'Eğlence'],
    ['Spor salonu', 'Spor'], ['İnternet', 'Faturalar'], ['Mobil hat', 'Faturalar'],
  ];
  const DOW = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  /* ---------------- State ---------------- */
  const defaultState = () => ({
    subs: [],
    settings: { currency: 'TRY', days: 7, theme: 'system', lastNotified: '' },
  });

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (raw && Array.isArray(raw.subs)) {
        return { subs: raw.subs.map(normalizeSub).filter(Boolean), settings: { ...defaultState().settings, ...raw.settings } };
      }
    } catch (_) { /* bozuk veri: sıfırdan başla */ }
    return defaultState();
  }
  const state = load();
  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  function normalizeSub(s) {
    if (!s || typeof s !== 'object' || !s.name) return null;
    const price = Number(s.price);
    return {
      id: String(s.id || uid()),
      name: String(s.name).slice(0, 60),
      price: Number.isFinite(price) && price >= 0 ? price : 0,
      currency: CURRENCIES.includes(s.currency) ? s.currency : 'TRY',
      cycle: CYCLES[s.cycle] ? s.cycle : 'monthly',
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(s.startDate) ? s.startDate : toISO(today()),
      category: String(s.category || 'Diğer').slice(0, 30),
      payment: String(s.payment || '').slice(0, 40),
      color: /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : COLORS[0],
      notes: String(s.notes || '').slice(0, 300),
      active: s.active !== false,
      createdAt: s.createdAt || new Date().toISOString(),
    };
  }

  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  /* ---------------- Dates ---------------- */
  function today() { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  function toISO(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  const daysBetween = (a, b) => Math.round((b - a) / 86400000);

  /** anchor tarihine k periyot ekler; ay sonu taşmalarını (31 → 28/30) korur. */
  function addCycles(anchor, cycle, k) {
    const c = CYCLES[cycle];
    if (c.days) return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + c.days * k);
    const totalMonths = anchor.getMonth() + c.months * k;
    const y = anchor.getFullYear() + Math.floor(totalMonths / 12);
    const m = ((totalMonths % 12) + 12) % 12;
    const last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(anchor.getDate(), last));
  }

  /** from tarihinde veya sonrasındaki ilk ödeme tarihi. */
  function nextDue(sub, from = today()) {
    const anchor = parseISO(sub.startDate);
    if (anchor >= from) return anchor;
    const c = CYCLES[sub.cycle];
    let k = c.days
      ? Math.floor(daysBetween(anchor, from) / c.days)
      : Math.floor(((from.getFullYear() - anchor.getFullYear()) * 12 + from.getMonth() - anchor.getMonth()) / c.months);
    k = Math.max(0, k - 1);
    let d = addCycles(anchor, sub.cycle, k);
    while (d < from) d = addCycles(anchor, sub.cycle, ++k);
    return d;
  }

  /** [start, end] aralığındaki tüm ödeme tarihleri. */
  function occurrences(sub, start, end) {
    const out = [];
    const anchor = parseISO(sub.startDate);
    let d = nextDue(sub, start);
    // nextDue'nun döndürdüğü tarihten k'yı yeniden bulmak yerine ileri yürü
    let guard = 0;
    while (d <= end && guard++ < 400) {
      out.push(d);
      d = nextDue(sub, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
    }
    return out.filter((x) => x >= anchor);
  }

  /* ---------------- Money ---------------- */
  const fmtCache = {};
  function money(amount, currency) {
    const f = fmtCache[currency] || (fmtCache[currency] = new Intl.NumberFormat('tr-TR', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    return f.format(amount);
  }
  const monthlyOf = (s) => s.price * CYCLES[s.cycle].perMonth;

  /** {TRY: 100, USD: 5} → "₺100,00 + $5,00"; varsayılan para birimi önce. */
  function moneyMulti(map) {
    const keys = Object.keys(map).filter((k) => map[k] > 0.004);
    if (!keys.length) return money(0, state.settings.currency);
    keys.sort((a, b) => (a === state.settings.currency ? -1 : b === state.settings.currency ? 1 : a.localeCompare(b)));
    return keys.map((k) => money(map[k], k)).join(' + ');
  }
  function sumBy(subs, fn) {
    const map = {};
    for (const s of subs) map[s.currency] = (map[s.currency] || 0) + fn(s);
    return map;
  }

  /* ---------------- Helpers ---------------- */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' });
  const dateFmtLong = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const monthFmt = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' });
  const monShort = new Intl.DateTimeFormat('tr-TR', { month: 'short' });

  function relDays(n) {
    if (n === 0) return 'Bugün';
    if (n === 1) return 'Yarın';
    return `${n} gün sonra`;
  }
  const activeSubs = () => state.subs.filter((s) => s.active);
  const categories = () => [...new Set([...DEFAULT_CATEGORIES, ...state.subs.map((s) => s.category)])];
  const initial = (name) => esc((name.trim()[0] || '?').toLocaleUpperCase('tr-TR'));

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ---------------- Views ---------------- */
  const VIEWS = ['dashboard', 'list', 'calendar', 'settings'];
  function currentView() {
    const v = location.hash.slice(1);
    return VIEWS.includes(v) ? v : 'dashboard';
  }
  function showView() {
    const v = currentView();
    for (const name of VIEWS) $(`#view-${name}`).hidden = name !== v;
    $$('.tab').forEach((t) => (t.dataset.view === v ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current')));
    render();
    window.scrollTo(0, 0);
  }

  function render() {
    const v = currentView();
    if (v === 'dashboard') renderDashboard();
    if (v === 'list') renderList();
    if (v === 'calendar') renderCalendar();
    if (v === 'settings') renderSettings();
  }

  function emptyState(text) {
    return `<div class="empty"><p>${text}</p><button class="btn btn-primary" data-action="add">+ Abonelik ekle</button></div>`;
  }

  /* ---- Dashboard ---- */
  function renderDashboard() {
    const t = today();
    $('#today-label').textContent = dateFmtLong.format(t);
    const subs = activeSubs();
    const monthly = sumBy(subs, monthlyOf);
    const yearly = Object.fromEntries(Object.entries(monthly).map(([k, v]) => [k, v * 12]));
    const endOfMonth = new Date(t.getFullYear(), t.getMonth() + 1, 0);
    const remaining = sumBy(subs, (s) => occurrences(s, t, endOfMonth).length * s.price);

    $('#stats').innerHTML = [
      ['Aylık toplam', moneyMulti(monthly), 'hero'],
      ['Yıllık toplam', moneyMulti(yearly)],
      ['Bu ay kalan ödeme', moneyMulti(remaining)],
      ['Aktif abonelik', `${subs.length}<small>${state.subs.length - subs.length} durdurulmuş</small>`],
    ].map(([l, v, cls = '']) => `<div class="card stat ${cls}"><div class="stat-label">${l}</div><div class="stat-value">${v}</div></div>`).join('');

    // Yaklaşan (30 gün)
    const horizon = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 30);
    const upcoming = subs
      .map((s) => ({ s, d: nextDue(s, t) }))
      .filter((x) => x.d <= horizon)
      .sort((a, b) => a.d - b.d);
    $('#upcoming').innerHTML = !state.subs.length
      ? emptyState('Henüz abonelik eklemediniz.')
      : !upcoming.length
        ? '<li class="empty">Önümüzdeki 30 günde ödeme yok.</li>'
        : upcoming.slice(0, 8).map(({ s, d }) => {
          const n = daysBetween(t, d);
          return `<li data-edit="${esc(s.id)}">
            <div class="date-chip ${n <= state.settings.days ? 'soon' : ''}"><b>${d.getDate()}</b><span>${monShort.format(d)}</span></div>
            <div><div class="u-name">${esc(s.name)}</div><div class="u-meta">${relDays(n)} · ${esc(s.category)}</div></div>
            <div class="u-price">${money(s.price, s.currency)}</div>
          </li>`;
        }).join('');

    // Kategoriler (varsayılan para biriminde)
    const cur = state.settings.currency;
    const inCur = subs.filter((s) => s.currency === cur);
    const byCat = {};
    for (const s of inCur) byCat[s.category] = (byCat[s.category] || 0) + monthlyOf(s);
    const rows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const max = rows.length ? rows[0][1] : 1;
    const other = subs.length - inCur.length;
    $('#categories').innerHTML = rows.length
      ? rows.map(([c, v]) => `<li><div class="bar-head"><span>${esc(c)}</span><span>${money(v, cur)}</span></div><div class="bar"><i style="width:${Math.max(3, (v / max) * 100)}%"></i></div></li>`).join('') +
        (other ? `<li class="muted" style="font-size:.8rem">${other} abonelik farklı para biriminde olduğu için dahil değil.</li>` : '')
      : '<li class="empty">Gösterilecek veri yok.</li>';
  }

  /* ---- List ---- */
  function renderList() {
    const catSel = $('#filter-category');
    const prev = catSel.value || 'all';
    const usedCats = [...new Set(state.subs.map((s) => s.category))].sort((a, b) => a.localeCompare(b, 'tr'));
    catSel.innerHTML = `<option value="all">Tüm kategoriler</option>` + usedCats.map((c) => `<option>${esc(c)}</option>`).join('');
    catSel.value = usedCats.includes(prev) ? prev : 'all';

    const q = $('#search').value.trim().toLocaleLowerCase('tr-TR');
    const status = $('#filter-status').value;
    const sort = $('#sort').value;
    const t = today();

    let list = state.subs.filter((s) =>
      (status === 'all' || (status === 'active') === s.active) &&
      (catSel.value === 'all' || s.category === catSel.value) &&
      (!q || `${s.name} ${s.category} ${s.notes} ${s.payment}`.toLocaleLowerCase('tr-TR').includes(q)));

    const withNext = list.map((s) => ({ s, d: nextDue(s, t) }));
    const sorters = {
      next: (a, b) => a.d - b.d,
      'price-desc': (a, b) => monthlyOf(b.s) - monthlyOf(a.s),
      'price-asc': (a, b) => monthlyOf(a.s) - monthlyOf(b.s),
      name: (a, b) => a.s.name.localeCompare(b.s.name, 'tr'),
    };
    withNext.sort(sorters[sort]);

    $('#sub-list').innerHTML = !state.subs.length
      ? `<li>${emptyState('Takip etmek istediğiniz ilk aboneliği ekleyin.')}</li>`
      : !withNext.length
        ? '<li class="empty">Filtreye uyan abonelik yok.</li>'
        : withNext.map(({ s, d }) => {
          const n = daysBetween(t, d);
          const soon = s.active && n <= state.settings.days;
          const c = CYCLES[s.cycle];
          return `<li><button class="sub ${s.active ? '' : 'paused'}" data-edit="${esc(s.id)}">
            <span class="avatar" style="background:${s.color}">${initial(s.name)}</span>
            <span>
              <span class="sub-name">${esc(s.name)}${s.active ? '' : '<span class="pill">Durduruldu</span>'}${soon ? `<span class="pill warn">${relDays(n)}</span>` : ''}</span>
              <span class="sub-meta">${esc(s.category)} · ${s.active ? `Sonraki: ${dateFmt.format(d)}` : c.label}${s.payment ? ` · ${esc(s.payment)}` : ''}</span>
            </span>
            <span class="sub-price">${money(s.price, s.currency)}<small>/ ${c.short}${s.cycle !== 'monthly' ? ` · ${money(monthlyOf(s), s.currency)}/ay` : ''}</small></span>
          </button></li>`;
        }).join('');
  }

  /* ---- Calendar ---- */
  let calMonth = new Date(today().getFullYear(), today().getMonth(), 1);
  function renderCalendar() {
    const y = calMonth.getFullYear(), m = calMonth.getMonth();
    $('#cal-title').textContent = monthFmt.format(calMonth);
    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);
    const offset = (first.getDay() + 6) % 7; // Pazartesi başlangıç
    const gridStart = new Date(y, m, 1 - offset);
    const cells = Math.ceil((offset + last.getDate()) / 7) * 7;
    const gridEnd = new Date(y, m, 1 - offset + cells - 1);

    const events = {};
    const totals = {};
    for (const s of activeSubs()) {
      for (const d of occurrences(s, gridStart, gridEnd)) {
        (events[toISO(d)] ||= []).push(s);
        if (d.getMonth() === m) totals[s.currency] = (totals[s.currency] || 0) + s.price;
      }
    }
    const tISO = toISO(today());
    let html = DOW.map((d) => `<div class="cal-dow">${d}</div>`).join('');
    for (let i = 0; i < cells; i++) {
      const d = new Date(y, m, 1 - offset + i);
      const iso = toISO(d);
      const evs = events[iso] || [];
      html += `<div class="cal-day ${d.getMonth() !== m ? 'out' : ''} ${iso === tISO ? 'today' : ''}">
        <span class="d">${d.getDate()}</span>
        <span class="evs">${evs.map((s) => `<button class="cal-ev" style="background:${s.color}" data-edit="${esc(s.id)}" title="${esc(s.name)} · ${money(s.price, s.currency)}">${esc(s.name)}</button>`).join('')}</span>
      </div>`;
    }
    $('#cal-grid').innerHTML = html;
    $('#cal-total').textContent = `Bu ayki ödemeler: ${moneyMulti(totals)}`;
  }

  /* ---- Settings ---- */
  function renderSettings() {
    const st = state.settings;
    $('#set-currency').value = st.currency;
    $('#set-days').value = st.days;
    $('#set-theme').value = st.theme;
    const btn = $('#set-notify');
    if (!('Notification' in window)) { btn.disabled = true; btn.textContent = 'Bu tarayıcı desteklemiyor'; }
    else if (Notification.permission === 'granted') { btn.disabled = true; btn.textContent = 'Bildirimler açık ✓'; }
    else if (Notification.permission === 'denied') { btn.disabled = true; btn.textContent = 'Tarayıcı ayarlarından engellenmiş'; }
  }

  function applyTheme() {
    const t = state.settings.theme;
    const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('meta[name="theme-color"]').content = dark ? '#121411' : '#14532d';
  }

  /* ---------------- Form ---------------- */
  const dialog = $('#sub-dialog');
  const form = $('#sub-form');
  let editingId = null;
  let chosenColor = COLORS[0];

  function renderSwatches() {
    $('#swatches').innerHTML = COLORS.map((c) =>
      `<button type="button" class="swatch" role="radio" aria-label="Renk ${c}" aria-checked="${c === chosenColor}" style="background:${c}" data-color="${c}"></button>`).join('');
  }

  function openForm(id = null) {
    editingId = id;
    const s = id ? state.subs.find((x) => x.id === id) : null;
    form.reset();
    $('#form-title').textContent = s ? 'Aboneliği düzenle' : 'Yeni abonelik';
    $('#delete-btn').hidden = !s;
    $('#cat-suggest').innerHTML = categories().map((c) => `<option value="${esc(c)}">`).join('');
    $('#name-suggest').innerHTML = SUGGESTIONS.map(([n]) => `<option value="${esc(n)}">`).join('');
    const f = form.elements;
    f.name.value = s?.name ?? '';
    f.price.value = s ? s.price : '';
    f.currency.value = s?.currency ?? state.settings.currency;
    f.cycle.value = s?.cycle ?? 'monthly';
    f.startDate.value = s?.startDate ?? toISO(today());
    f.category.value = s?.category ?? '';
    f.payment.value = s?.payment ?? '';
    f.notes.value = s?.notes ?? '';
    f.active.checked = s ? s.active : true;
    chosenColor = s?.color ?? COLORS[state.subs.length % COLORS.length];
    renderSwatches();
    dialog.showModal();
    if (!s && matchMedia('(pointer: fine)').matches) f.name.focus();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const price = parseFloat(String(f.price.value).replace(',', '.'));
    if (!f.name.value.trim() || !Number.isFinite(price) || price < 0 || !f.startDate.value) {
      form.reportValidity();
      return;
    }
    const data = normalizeSub({
      id: editingId || uid(),
      name: f.name.value.trim(),
      price,
      currency: f.currency.value,
      cycle: f.cycle.value,
      startDate: f.startDate.value,
      category: f.category.value.trim() || 'Diğer',
      payment: f.payment.value.trim(),
      color: chosenColor,
      notes: f.notes.value.trim(),
      active: f.active.checked,
      createdAt: editingId ? state.subs.find((x) => x.id === editingId)?.createdAt : undefined,
    });
    if (editingId) state.subs = state.subs.map((x) => (x.id === editingId ? data : x));
    else state.subs.push(data);
    save();
    dialog.close();
    render();
    toast(editingId ? 'Güncellendi' : `${data.name} eklendi`);
  });

  // İsim önerisi seçilince kategoriyi doldur
  form.elements.name.addEventListener('change', (e) => {
    const hit = SUGGESTIONS.find(([n]) => n.toLocaleLowerCase('tr-TR') === e.target.value.trim().toLocaleLowerCase('tr-TR'));
    if (hit && !form.elements.category.value) form.elements.category.value = hit[1];
  });

  $('#delete-btn').addEventListener('click', () => {
    const s = state.subs.find((x) => x.id === editingId);
    if (!s || !confirm(`“${s.name}” silinsin mi?`)) return;
    const idx = state.subs.indexOf(s);
    state.subs.splice(idx, 1);
    save();
    dialog.close();
    render();
    toast(`${s.name} silindi`);
  });

  $('#swatches').addEventListener('click', (e) => {
    const b = e.target.closest('[data-color]');
    if (!b) return;
    chosenColor = b.dataset.color;
    renderSwatches();
  });
  $$('[data-close]', dialog).forEach((b) => b.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // arka plana tıklama

  /* ---------------- Global events ---------------- */
  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-action="add"]');
    if (add) return openForm();
    const ed = e.target.closest('[data-edit]');
    if (ed) return openForm(ed.dataset.edit);
    const tab = e.target.closest('.tab');
    if (tab) location.hash = tab.dataset.view;
  });
  window.addEventListener('hashchange', showView);
  ['#search', '#filter-category', '#filter-status', '#sort'].forEach((s) => $(s).addEventListener('input', renderList));

  $('#cal-prev').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCalendar(); });
  $('#cal-next').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCalendar(); });
  $('#cal-today').addEventListener('click', () => { calMonth = new Date(today().getFullYear(), today().getMonth(), 1); renderCalendar(); });

  // Ayarlar
  const curOpts = CURRENCIES.map((c) => `<option value="${c}">${c}</option>`).join('');
  $('#set-currency').innerHTML = curOpts;
  form.elements.currency.innerHTML = curOpts;
  $('#set-currency').addEventListener('change', (e) => { state.settings.currency = e.target.value; save(); toast('Kaydedildi'); });
  $('#set-days').addEventListener('change', (e) => {
    state.settings.days = Math.min(90, Math.max(1, parseInt(e.target.value, 10) || 7));
    e.target.value = state.settings.days;
    save(); toast('Kaydedildi');
  });
  $('#set-theme').addEventListener('change', (e) => { state.settings.theme = e.target.value; save(); applyTheme(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  $('#set-notify').addEventListener('click', async () => {
    const p = await Notification.requestPermission();
    renderSettings();
    if (p === 'granted') { state.settings.lastNotified = ''; notifyUpcoming(); }
  });

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $('#export-json').addEventListener('click', () => {
    download(`abonelikler-${toISO(today())}.json`, JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), subs: state.subs }, null, 2), 'application/json');
  });
  $('#export-csv').addEventListener('click', () => {
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const head = ['Ad', 'Tutar', 'Para birimi', 'Periyot', 'Aylık karşılık', 'Sonraki ödeme', 'Kategori', 'Ödeme yöntemi', 'Durum', 'Not'];
    const rows = state.subs.map((s) => [s.name, s.price.toFixed(2), s.currency, CYCLES[s.cycle].label, monthlyOf(s).toFixed(2), toISO(nextDue(s)), s.category, s.payment, s.active ? 'Aktif' : 'Durduruldu', s.notes].map(q).join(';'));
    download(`abonelikler-${toISO(today())}.csv`, '﻿' + [head.map(q).join(';'), ...rows].join('\r\n'), 'text/csv');
  });
  $('#import-json').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const incoming = (Array.isArray(data) ? data : data.subs || []).map(normalizeSub).filter(Boolean);
      if (!incoming.length) throw new Error('empty');
      const replace = state.subs.length && confirm(`${incoming.length} abonelik bulundu.\n\nTamam: mevcut verilerin yerine geçsin\nİptal: mevcutlara eklensin`);
      if (replace) state.subs = incoming;
      else {
        const ids = new Set(state.subs.map((s) => s.id));
        state.subs.push(...incoming.map((s) => (ids.has(s.id) ? { ...s, id: uid() } : s)));
      }
      save(); render();
      toast(`${incoming.length} abonelik içe aktarıldı`);
    } catch (_) {
      toast('Dosya okunamadı — geçerli bir JSON dışa aktarımı seçin');
    }
  });
  $('#load-demo').addEventListener('click', () => {
    if (state.subs.length && !confirm('Örnek veriler mevcut aboneliklerinize eklensin mi?')) return;
    const t = today();
    const day = (n) => toISO(new Date(t.getFullYear(), t.getMonth(), t.getDate() + n));
    const demo = [
      ['Netflix', 229.99, 'TRY', 'monthly', day(-27), 'Eğlence', COLORS[4]],
      ['Spotify', 99, 'TRY', 'monthly', day(-12), 'Müzik', COLORS[0]],
      ['YouTube Premium', 79.99, 'TRY', 'monthly', day(-2), 'Eğlence', COLORS[4]],
      ['iCloud+ 200 GB', 129.99, 'TRY', 'monthly', day(-20), 'Bulut', COLORS[1]],
      ['Claude Pro', 20, 'USD', 'monthly', day(-25), 'Yazılım', COLORS[5]],
      ['Microsoft 365', 1199, 'TRY', 'yearly', day(-300), 'Yazılım', COLORS[1]],
      ['Spor salonu', 4500, 'TRY', 'quarterly', day(-60), 'Spor', COLORS[7]],
      ['Xbox Game Pass', 349, 'TRY', 'monthly', day(-40), 'Oyun', COLORS[0], false],
    ];
    state.subs.push(...demo.map(([name, price, currency, cycle, startDate, category, color, active]) =>
      normalizeSub({ name, price, currency, cycle, startDate, category, color, active })));
    save(); toast('Örnek veriler yüklendi');
    location.hash = 'dashboard'; render();
  });
  $('#clear-all').addEventListener('click', () => {
    if (!state.subs.length) return toast('Silinecek veri yok');
    if (!confirm('Tüm abonelikler kalıcı olarak silinsin mi? Bu işlem geri alınamaz.')) return;
    state.subs = []; save(); render(); toast('Tüm veriler silindi');
  });

  /* ---------------- Notifications ---------------- */
  async function notifyUpcoming() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const t = today();
    const tISO = toISO(t);
    if (state.settings.lastNotified === tISO) return; // günde bir kez
    const due = activeSubs()
      .map((s) => ({ s, n: daysBetween(t, nextDue(s, t)) }))
      .filter((x) => x.n <= state.settings.days)
      .sort((a, b) => a.n - b.n);
    if (!due.length) return;
    const body = due.slice(0, 5).map(({ s, n }) => `${s.name}: ${money(s.price, s.currency)} — ${relDays(n).toLocaleLowerCase('tr-TR')}`).join('\n');
    const title = due.length === 1 ? 'Yaklaşan ödeme' : `${due.length} yaklaşan ödeme`;
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(title, { body, icon: 'icons/icon-192.png', tag: 'upcoming' });
      else new Notification(title, { body, icon: 'icons/icon-192.png' });
      state.settings.lastNotified = tISO;
      save();
    } catch (_) { /* bildirim gösterilemedi */ }
  }

  /* ---------------- Boot ---------------- */
  applyTheme();
  showView();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then(() => notifyUpcoming()).catch(() => notifyUpcoming());
  } else {
    notifyUpcoming();
  }
  // Gün değişirse (uygulama açık kalırsa) yeniden çiz
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); notifyUpcoming(); } });

  // Test/geliştirme için iç fonksiyonları dışa aç
  window.__abonelik = { addCycles, nextDue, occurrences, parseISO, toISO, monthlyOf };
})();
